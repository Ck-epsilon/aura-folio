/**
 * Cardea's persistent call ledger, process log, pricing and CSV export.
 *
 * State is kept under the DSH data directory as one atomically replaced JSON
 * document. Calls are deduplicated by Session id plus their durable event seq;
 * inherited fork history is never charged to the child Session. Monetary
 * amounts stay as integer nanounits of the source currency and, when priced,
 * of CNY; only presentation rounds to two decimals.
 */
import { randomUUID } from 'node:crypto'
import {
	appendFileSync, closeSync, copyFileSync, existsSync, mkdirSync, openSync, readFileSync, readSync,
	readdirSync, renameSync, rmSync, statSync, unlinkSync, writeFileSync,
} from 'node:fs'
import path from 'node:path'
import {
	OFFICIAL_DEEPSEEK_PROVIDERS, convertToCnyNanos, formatCurrency2, loadPriceBookFile,
	loadPricingConfig, parseDecimalToScaled, priceBookFile, pricingPeriod, refreshPriceBookFile,
} from './pricing.js'

export const LEDGER_SCHEMA_VERSION = 1
export const DEFAULT_PRICE_TTL_MS = 6 * 60 * 60 * 1000
export const DEFAULT_SNAPSHOT_INTERVAL_MS = 60_000
export const DEFAULT_SNAPSHOT_MAX_OPS = 1000
export const DEFAULT_PROCESS_INFO_PER_SESSION = 50
export const DEFAULT_PROBLEM_RETENTION_DAYS = 90
export const DEFAULT_CALL_RETENTION_DAYS = 365
export const DEFAULT_IDLE_SESSION_CLEANUP_DAYS = 7
export const WAL_DIRECTORY_NAME = 'ledger-wal'
export const ARCHIVE_DIRECTORY_NAME = 'archive'
const DAY_MS = 24 * 60 * 60 * 1000
const WAL_CHUNK_OPS = 200

const EMPTY_STATE = () => ({
	schemaVersion: LEDGER_SCHEMA_VERSION,
	updatedAt: null,
	calls: {},
	process: [],
	sessions: {},
	archived: { calls: {}, errors: {} },
})

function atomicWrite(file, text) {
	mkdirSync(path.dirname(file), { recursive: true })
	const temporary = `${file}.${process.pid}.tmp`
	writeFileSync(temporary, text)
	renameSync(temporary, file)
}

function acquireSnapshotLock(lockFile, waitMs = 0) {
	const started = Date.now()
	mkdirSync(path.dirname(lockFile), { recursive: true })
	while (true) {
		let descriptor = null
		try {
			descriptor = openSync(lockFile, 'wx')
			writeFileSync(descriptor, `${process.pid}\n`)
			closeSync(descriptor)
			descriptor = null
			return () => { try { unlinkSync(lockFile) } catch { /* already gone */ } }
		} catch (error) {
			if (descriptor !== null) {
				try { closeSync(descriptor) } catch { /* ignore */ }
			}
			if (error?.code !== 'EEXIST') throw error
			try {
				if (Date.now() - statSync(lockFile).mtimeMs > 30_000) {
					unlinkSync(lockFile)
					continue
				}
			} catch {
				/* another Host released or replaced the lock; retry */
			}
			if (Date.now() - started >= waitMs) return null
			Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10)
		}
	}
}

function loadSnapshotFile(file) {
	let text
	try {
		text = readFileSync(file, 'utf8')
	} catch (error) {
		if (error.code === 'ENOENT') return { state: EMPTY_STATE(), checkpoints: {} }
		throw error
	}
	let snapshot
	try {
		snapshot = JSON.parse(text)
	} catch {
		const backup = `${file}.corrupt-${Date.now()}`
		renameSync(file, backup)
		return { state: EMPTY_STATE(), checkpoints: {} }
	}
	if (snapshot?.schemaVersion !== LEDGER_SCHEMA_VERSION) {
		throw new Error(`cardea ledger schema ${String(snapshot?.schemaVersion)} is not supported`)
	}
	if (!snapshot.calls || typeof snapshot.calls !== 'object' || !Array.isArray(snapshot.process) || !snapshot.sessions || typeof snapshot.sessions !== 'object') {
		throw new Error('cardea ledger has an unsupported shape')
	}
	const state = {
		schemaVersion: snapshot.schemaVersion,
		updatedAt: typeof snapshot.updatedAt === 'string' ? snapshot.updatedAt : null,
		calls: snapshot.calls,
		process: snapshot.process,
		sessions: snapshot.sessions,
		archived: snapshot.archived && typeof snapshot.archived === 'object' ? snapshot.archived : {},
	}
	state.archived.calls = state.archived.calls && typeof state.archived.calls === 'object' ? state.archived.calls : {}
	state.archived.errors = state.archived.errors && typeof state.archived.errors === 'object' ? state.archived.errors : {}
	const included = snapshot.checkpoints?.includedThrough
	const checkpoints = {}
	if (included && typeof included === 'object') {
		for (const [writer, seq] of Object.entries(included)) {
			if (typeof writer === 'string' && writer !== '' && Number.isInteger(seq) && seq >= 0) checkpoints[writer] = seq
		}
	}
	return { state, checkpoints }
}

function parseLedgerSection(configFile, overrides) {
	const options = {
		snapshotIntervalMs: DEFAULT_SNAPSHOT_INTERVAL_MS,
		snapshotMaxOps: DEFAULT_SNAPSHOT_MAX_OPS,
		processInfoPerSession: DEFAULT_PROCESS_INFO_PER_SESSION,
		problemRetentionDays: DEFAULT_PROBLEM_RETENTION_DAYS,
		callRetentionDays: DEFAULT_CALL_RETENTION_DAYS,
		idleSessionCleanupDays: DEFAULT_IDLE_SESSION_CLEANUP_DAYS,
		archiveDir: ARCHIVE_DIRECTORY_NAME,
	}
	try {
		const parsed = JSON.parse(readFileSync(configFile, 'utf8'))
		const section = parsed?.ledger
		if (section && typeof section === 'object' && !Array.isArray(section)) {
			if (Number.isFinite(section.snapshotIntervalSeconds) && section.snapshotIntervalSeconds >= 1) {
				options.snapshotIntervalMs = Math.round(section.snapshotIntervalSeconds * 1000)
			}
			if (Number.isInteger(section.snapshotMaxOps) && section.snapshotMaxOps >= 1) options.snapshotMaxOps = section.snapshotMaxOps
			if (Number.isInteger(section.processInfoPerSession) && section.processInfoPerSession >= 0) options.processInfoPerSession = section.processInfoPerSession
			if (Number.isFinite(section.processProblemRetentionDays) && section.processProblemRetentionDays >= 0) options.problemRetentionDays = section.processProblemRetentionDays
			if (Number.isFinite(section.callRetentionDays) && section.callRetentionDays >= 0) options.callRetentionDays = section.callRetentionDays
			if (Number.isFinite(section.idleSessionCleanupDays) && section.idleSessionCleanupDays >= 0) options.idleSessionCleanupDays = section.idleSessionCleanupDays
			if (typeof section.archiveDir === 'string' && /^[A-Za-z0-9._-]+$/.test(section.archiveDir) && section.archiveDir !== '.' && section.archiveDir !== '..') options.archiveDir = section.archiveDir
		}
	} catch {
		/* no config yet or invalid JSON: defaults apply; pricing reports its own config errors */
	}
	if (overrides && typeof overrides === 'object') {
		if (Number.isFinite(overrides.snapshotIntervalMs) && overrides.snapshotIntervalMs >= 1000) options.snapshotIntervalMs = Math.round(overrides.snapshotIntervalMs)
		if (Number.isInteger(overrides.snapshotMaxOps) && overrides.snapshotMaxOps >= 1) options.snapshotMaxOps = overrides.snapshotMaxOps
		if (Number.isInteger(overrides.processInfoPerSession) && overrides.processInfoPerSession >= 0) options.processInfoPerSession = overrides.processInfoPerSession
		if (Number.isFinite(overrides.problemRetentionDays) && overrides.problemRetentionDays >= 0) options.problemRetentionDays = overrides.problemRetentionDays
		if (Number.isFinite(overrides.callRetentionDays) && overrides.callRetentionDays >= 0) options.callRetentionDays = overrides.callRetentionDays
		if (Number.isFinite(overrides.idleSessionCleanupDays) && overrides.idleSessionCleanupDays >= 0) options.idleSessionCleanupDays = overrides.idleSessionCleanupDays
		if (typeof overrides.archiveDir === 'string' && /^[A-Za-z0-9._-]+$/.test(overrides.archiveDir) && overrides.archiveDir !== '.' && overrides.archiveDir !== '..') options.archiveDir = overrides.archiveDir
	}
	return options
}

/** Read the explicit CNY-per-unit exchange rates. No default rate is supplied. */
export function loadFxConfig(file) {
	let raw
	try {
		raw = readFileSync(file, 'utf8')
	} catch (error) {
		if (error.code === 'ENOENT') return { rates: {}, source: null, asOf: null, file }
		throw error
	}
	let parsed
	try {
		parsed = JSON.parse(raw)
	} catch {
		return { rates: {}, source: null, asOf: null, file }
	}
	const fx = parsed?.fx
	if (!fx || typeof fx !== 'object' || fx.baseCurrency !== 'CNY' || !fx.rates || typeof fx.rates !== 'object') {
		return { rates: {}, source: null, asOf: null, file }
	}
	return {
		rates: fx.rates,
		source: typeof fx.source === 'string' ? fx.source : null,
		asOf: typeof fx.asOf === 'string' ? fx.asOf : null,
		file,
	}
}

function validTokens(value, optional = false) {
	if (value === undefined || value === null) return optional ? 0 : null
	return typeof value === 'number' && Number.isFinite(value) && value >= 0 && Number.isInteger(value) ? value : null
}

function usageOf(value) {
	if (value === null || typeof value !== 'object' || Array.isArray(value)) return null
	const inputTokens = validTokens(value.inputTokens)
	const outputTokens = validTokens(value.outputTokens)
	const cacheReadTokens = validTokens(value.cacheReadTokens, true)
	const cacheWriteTokens = validTokens(value.cacheWriteTokens, true)
	const reasoningTokens = value.reasoningTokens === undefined || value.reasoningTokens === null ? undefined : validTokens(value.reasoningTokens)
	const totalTokens = value.totalTokens === undefined || value.totalTokens === null ? undefined : validTokens(value.totalTokens)
	if (inputTokens === null || outputTokens === null || cacheReadTokens === null || cacheWriteTokens === null) return null
	if (reasoningTokens === null || totalTokens === null) return null
	return {
		inputTokens, outputTokens, cacheReadTokens, cacheWriteTokens,
		...(reasoningTokens === undefined ? {} : { reasoningTokens }),
		...(totalTokens === undefined ? {} : { totalTokens }),
	}
}

function extractStream(stream) {
	let usage
	let finish
	if (!Array.isArray(stream)) return { usage: undefined, finish: undefined }
	for (const record of stream) {
		if (record?.type !== 'chunk' || !record.chunk) continue
		if (record.chunk.type === 'usage' && usage === undefined) usage = record.chunk.usage
		if (record.chunk.type === 'finish') finish = record.chunk
	}
	return { usage, finish }
}

/**
 * Price one model call from the supplied official snapshot and explicit FX
 * configuration. Unknown usage, models, currencies or routes are never zero.
 */
export function priceCall(book, fxConfig, {
	provider, model, timeMs, startTimeMs, endTimeMs, usage, bookStale = false, sourceConfigured = true,
}) {
	const tokens = usageOf(usage)
	const endMs = Number.isFinite(endTimeMs) ? endTimeMs : Number.isFinite(timeMs) ? timeMs : Date.now()
	const base = {
		billingStatus: 'pending',
		reason: null,
		pricing: null,
		sourceAmountNanos: null,
		amountNanos: null,
		fx: null,
		computedAt: new Date(endMs).toISOString(),
	}
	if (tokens === null) return { ...base, billingStatus: 'unbillable', reason: 'USAGE_NOT_REPORTED' }
	if (tokens.cacheWriteTokens > 0) return { ...base, billingStatus: 'unbillable', reason: 'CACHE_WRITE_RATE_UNAVAILABLE' }
	if (!OFFICIAL_DEEPSEEK_PROVIDERS.has(provider)) return { ...base, billingStatus: 'unbillable', reason: 'PROVIDER_NOT_OFFICIALLY_PRICED' }
	if (!book?.pricing?.models) return { ...base, reason: 'PRICING_UNAVAILABLE' }
	const requestedModel = typeof model === 'string' ? model : null
	const aliasTarget = requestedModel !== null ? book.pricing.aliases?.[requestedModel] : undefined
	const entry = requestedModel !== null ? book.pricing.models[aliasTarget ?? requestedModel] : undefined
	if (!entry) return { ...base, reason: 'MODEL_NOT_IN_PRICE_BOOK' }
	const startMs = Number.isFinite(startTimeMs) ? startTimeMs : null
	const startPeriod = startMs === null ? null : pricingPeriod(book, startMs)
	const endPeriod = startMs === null ? null : pricingPeriod(book, endMs)
	const currency = typeof entry.currency === 'string' ? entry.currency : book.pricing.currency
	const unitTokens = Number.isInteger(entry.unitTokens) && entry.unitTokens > 0 ? entry.unitTokens : book.pricing.unitTokens
	const pricing = {
		model: entry.id,
		requestedModel,
		aliasOf: aliasTarget ?? null,
		modelVersion: entry.version ?? null,
		currency,
		unitTokens,
		period: null,
		periodLocalTime: startPeriod?.local?.local ?? null,
		periodEndLocalTime: endPeriod?.local?.local ?? null,
		billingWindow: startMs === null ? null : {
			startMs,
			endMs,
			startLocalTime: startPeriod?.local?.local ?? null,
			endLocalTime: endPeriod?.local?.local ?? null,
		},
		rates: entry.prices ?? null,
		sourceUrl: book.pricing.source?.url ?? null,
		sourceTitle: book.pricing.source?.title ?? null,
		sourceSha256: book.pricing.source?.sha256 ?? null,
		fetchedAt: book.pricing.source?.fetchedAt ?? book.refreshedAt ?? null,
		sourceConfigured: sourceConfigured === true,
	}
	let withPricing = { ...base, pricing }
	if (bookStale === true) return { ...withPricing, reason: 'PRICE_SNAPSHOT_STALE' }
	if (startMs === null) return { ...withPricing, reason: 'REQUEST_START_TIME_UNAVAILABLE' }
	if (startPeriod.period === null || endPeriod.period === null) {
		return { ...withPricing, reason: startPeriod.reason ?? endPeriod.reason ?? 'HOLIDAY_CALENDAR_UNAVAILABLE' }
	}
	if (startPeriod.period !== endPeriod.period) return { ...withPricing, reason: 'REQUEST_SPAN_PEAK_BOUNDARY' }
	const period = startPeriod.period
	withPricing = { ...withPricing, pricing: { ...pricing, period } }
	const prices = entry.prices
	try {
		const components = [
			[BigInt(tokens.inputTokens), prices.cacheMiss[period]],
			[BigInt(tokens.cacheReadTokens), prices.cacheHit[period]],
			[BigInt(tokens.outputTokens), prices.output[period]],
		]
		let numerator = 0n
		for (const [count, price] of components) {
			if (price === undefined) throw new TypeError('price missing')
			numerator += count * parseDecimalToScaled(price, 9)
		}
		const divisor = BigInt(unitTokens)
		const sourceAmountNanos = ((numerator + divisor / 2n) / divisor).toString()
		if (currency === 'CNY') {
			return { ...withPricing, billingStatus: 'priced', sourceAmountNanos, amountNanos: sourceAmountNanos }
		}
		const rate = fxConfig?.rates?.[currency]
		let rateScaled
		try {
			rateScaled = rate === undefined || rate === null ? null : parseDecimalToScaled(rate, 12)
		} catch {
			rateScaled = null
		}
		if (rateScaled === null || rateScaled <= 0n) {
			return { ...withPricing, billingStatus: 'pending', reason: 'FX_RATE_MISSING', sourceAmountNanos }
		}
		const amountNanos = convertToCnyNanos(sourceAmountNanos, rate).toString()
		return {
			...withPricing,
			billingStatus: 'priced',
			sourceAmountNanos,
			amountNanos,
			fx: {
				from: currency,
				to: 'CNY',
				rate: String(rate),
				source: fxConfig?.source ?? fxConfig?.file ?? null,
				asOf: fxConfig?.asOf ?? null,
			},
		}
	} catch {
		return { ...withPricing, billingStatus: 'unbillable', reason: 'PRICE_CALCULATION_FAILED' }
	}
}

export function sanitizeText(value, max = 600) {
	if (value === undefined || value === null) return ''
	let text = String(value)
		.replace(/\r\n?/g, '\n')
		.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]+/g, ' ')
	const sensitiveHeader = /\b((?:proxy-)?authorization|set-cookie|cookie)["']?\s*[:=]/i
	const lines = text.split('\n')
	for (let index = 0; index < lines.length; index += 1) {
		const match = sensitiveHeader.exec(lines[index])
		if (match === null) continue
		lines[index] = `${lines[index].slice(0, match.index)}${match[1]}: [已隐藏]`
		let continuation = index + 1
		while (continuation < lines.length && /^[ \t]+/.test(lines[continuation])) {
			lines[continuation] = '[已隐藏]'
			continuation += 1
		}
		index = continuation - 1
	}
	return lines.join(' ')
		.replace(/\b(Bearer)\s+[A-Za-z0-9._~+/-]+=*/gi, '$1 [已隐藏]')
		.replace(/((?:api[_-]?key|access[_-]?key(?:[_-]?id)?|secret[_-]?key|aws[_-]?secret[_-]?access[_-]?key|client[_-]?secret|token|secret|password|passwd|session[_-]?id)["']?\s*[:=]\s*)("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|[^\s,;]+)/gi, '$1[已隐藏]')
		.replace(/\bsk-[A-Za-z0-9_-]{6,}/g, '[已隐藏]')
		.replace(/\s+/g, ' ')
		.trim()
		.slice(0, max)
}

function sanitizeContext(context) {
	const output = {}
	for (const [key, value] of Object.entries(context ?? {})) {
		if (typeof value === 'string') output[key] = sanitizeText(value, 240)
		else if (typeof value === 'number' || typeof value === 'boolean' || value === null) output[key] = value
	}
	return output
}

function statusOfAttempt(event, stream) {
	const { usage, finish } = extractStream(stream)
	const reason = finish?.reason ?? null
	const failure = reason?.failure ?? null
	const requestId = finish?.requestId ?? failure?.requestId ?? null
	if (event.type === 'assistant/message') {
		return {
			status: event.data.interrupted === true ? 'interrupted' : 'succeeded',
			usage: usageOf(event.data.usage) ?? usageOf(usage),
			requestId, failure, finishKind: reason?.kind ?? 'stop',
		}
	}
	const kind = reason?.kind === 'aborted' ? 'aborted' : reason?.kind === 'error' ? 'failed' : 'failed'
	return {
		status: kind,
		usage: usageOf(usage),
		requestId, failure, finishKind: reason?.kind ?? 'unknown',
	}
}

function callKey(sessionId, seq) {
	return `${sessionId}:${seq}`
}

function callIdentity(key, record) {
	return typeof record?.sessionId === 'string' && Number.isInteger(record.seq) && record.seq >= 0
		? callKey(record.sessionId, record.seq)
		: key
}

const LIVE_MATCH_WINDOW_MS = 60_000
const USAGE_FIELDS = ['inputTokens', 'outputTokens', 'cacheReadTokens', 'cacheWriteTokens', 'reasoningTokens', 'totalTokens']

function sameUsage(left, right) {
	if (left === right) return true
	if (left === null || right === null || left === undefined || right === undefined) return false
	if (typeof left !== 'object' || typeof right !== 'object') return false
	for (const field of USAGE_FIELDS) {
		if (left[field] !== right[field]) return false
	}
	return true
}

function liveEventDelta(live, event) {
	if (!live || !event || live.seq !== null || live.eventType !== 'llm/stream') return null
	if (live.sessionId !== event.sessionId) return null
	const liveRequestId = typeof live.requestId === 'string' && live.requestId !== '' ? live.requestId : null
	const eventRequestId = typeof event.requestId === 'string' && event.requestId !== '' ? event.requestId : null
	if (eventRequestId !== null && liveRequestId !== eventRequestId) return null
	if ((live.provider ?? null) !== (event.provider ?? null)) return null
	if ((live.model ?? null) !== (event.model ?? null)) return null
	if (!sameUsage(live.usage ?? null, event.usage ?? null)) return null
	if (Number.isInteger(live.afterSeq) && live.afterSeq >= 0
		&& Number.isInteger(event.seq) && event.seq <= live.afterSeq) return null
	const liveEnd = Number.isFinite(live.endedAt) ? live.endedAt : live.epochMs
	const eventEnd = Number.isFinite(event.endedAt) ? event.endedAt : event.epochMs
	if (!Number.isFinite(liveEnd) || !Number.isFinite(eventEnd)) return null
	if (Number.isFinite(live.startedAt) && eventEnd < live.startedAt) return null
	const delta = Math.abs(liveEnd - eventEnd)
	return delta <= LIVE_MATCH_WINDOW_MS ? delta : null
}

/** Choose one live attempt for one durable event; callers mark it linked. */
function pickLiveMatch(candidates, event) {
	let best = null
	let bestDelta = Number.POSITIVE_INFINITY
	for (const live of candidates) {
		const delta = liveEventDelta(live, event)
		if (delta === null) continue
		if (best === null || delta < bestDelta) {
			best = live
			bestDelta = delta
			continue
		}
		if (delta !== bestDelta) continue
		const liveEnd = Number.isFinite(live.endedAt) ? live.endedAt : live.epochMs
		const bestEnd = Number.isFinite(best.endedAt) ? best.endedAt : best.epochMs
		if (liveEnd < bestEnd || (liveEnd === bestEnd && String(live.callId) < String(best.callId))) best = live
	}
	return best
}

function linkLiveRecord(live, event) {
	live.seq = event.seq
	live.turn = event.turn ?? null
	live.step = event.step ?? null
	live.eventType = event.eventType
	live.requestId ??= event.requestId ?? null
}

function demoteUnconfirmedPricing(calls) {
	for (const record of Object.values(calls)) {
		if (record.billingStatus === 'priced' && record.pricing?.sourceConfigured !== true) {
			record.billingStatus = 'pending'
			record.reason = 'PRICING_SOURCE_UNCONFIRMED'
			record.amountNanos = null
		}
	}
}

/**
 * Two Hosts can observe the same logical call from different directions: one
 * from the live stream and one by replaying the durable Session event. They
 * are one billable call once the event seq is known. Prefer the linked record
 * and the live request window, then a deterministic content order.
 */
function preferCallRecord(candidate, current, { preferTie = false } = {}) {
	if (candidate === current) return true
	const candidateLinked = Number.isInteger(candidate?.seq) ? 1 : 0
	const currentLinked = Number.isInteger(current?.seq) ? 1 : 0
	if (candidateLinked !== currentLinked) return candidateLinked > currentLinked
	const candidateLive = Number.isFinite(candidate?.durationMs) ? 1 : 0
	const currentLive = Number.isFinite(current?.durationMs) ? 1 : 0
	if (candidateLive !== currentLive) return candidateLive > currentLive
	const candidateTime = typeof candidate?.computedAt === 'string' ? candidate.computedAt : ''
	const currentTime = typeof current?.computedAt === 'string' ? current.computedAt : ''
	if (candidateTime !== currentTime) return candidateTime > currentTime
	const candidateRepriced = typeof candidate?.repricedAt === 'string' ? candidate.repricedAt : ''
	const currentRepriced = typeof current?.repricedAt === 'string' ? current.repricedAt : ''
	if (candidateRepriced !== currentRepriced) return candidateRepriced > currentRepriced
	const candidateJson = JSON.stringify(candidate)
	const currentJson = JSON.stringify(current)
	if (candidateJson === currentJson) return true
	return preferTie || candidateJson > currentJson
}

/**
 * Create one ledger instance.
 *
 * The in-memory state is the single writer's current view. Every mutation is
 * appended as a small sanitized delta to a per-writer WAL file; full snapshots
 * are written atomically only periodically or explicitly, and WAL lines that a
 * snapshot already contains are dropped. Other Hosts sharing the data
 * directory tail these append-only files incrementally instead of making every
 * event re-read and re-write the whole ledger.
 */
export function createCardeaLedger({
	dataDir,
	configFile = path.join(dataDir, 'config.json'),
	fetchImpl = globalThis.fetch,
	priceUrl,
	holidayUrls,
	now = () => Date.now(),
	priceTtlMs = DEFAULT_PRICE_TTL_MS,
	snapshotIntervalMs,
	snapshotMaxOps,
	processInfoPerSession,
	problemRetentionDays,
	callRetentionDays,
	idleSessionCleanupDays,
	archiveDir,
} = {}) {
	if (typeof dataDir !== 'string' || dataDir.trim() === '') throw new TypeError('Cardea ledger needs a data directory')
	const rootDir = path.resolve(dataDir)
	const ledgerFile = path.join(rootDir, 'ledger.json')
	const walDir = path.join(rootDir, WAL_DIRECTORY_NAME)
	const lockFile = path.join(rootDir, 'ledger.snapshot.lock')
	const backupFile = path.join(rootDir, 'ledger.json.pre-retention.bak')
	const bookFile = priceBookFile(rootDir)
	const options = parseLedgerSection(configFile, {
		snapshotIntervalMs, snapshotMaxOps, processInfoPerSession, problemRetentionDays,
		callRetentionDays, idleSessionCleanupDays, archiveDir,
	})
	const archiveRoot = path.join(rootDir, options.archiveDir)
	const writerId = `${process.pid}-${Date.now().toString(36)}-${randomUUID().slice(0, 8)}`
	let walGeneration = 0
	let ownWalFile = path.join(walDir, `${writerId}-g${walGeneration}.jsonl`)

	const state = EMPTY_STATE()
	let ownSeq = 0
	let lastSeq = new Map()
	let walOffsets = new Map()
	let knownSnapshot = null
	let hasSnapshot = false
	let migrationBackupEligible = false
	let migrationBackupDone = false
	let lastSnapshotAt = now()
	let pendingOps = 0
	let pendingSnapshotTimer = null
	let pendingSnapshotDelay = null
	let batch = null

	const statsBySession = new Map()
	const callsBySession = new Map()
	const callsBySeq = new Map()
	const liveBySession = new Map()
	const unlinkedEventsBySession = new Map()
	const pendingPricing = new Set()
	const pricedIds = new Set()
	let pendingPricingDirty = false
	const processIds = new Set()
	const processById = new Map()
	const errorIdsBySession = new Map()
	const infoIdsBySession = new Map()
	const problemIds = new Set()
	const infoIds = new Set()

	let pricingConfig
	if (priceUrl === undefined) {
		try {
			const resolved = loadPricingConfig(configFile)
			pricingConfig = {
				url: resolved.url, currency: resolved.currency, error: null,
				enforceSource: true, configured: resolved.configured,
			}
		} catch (error) {
			pricingConfig = { url: null, currency: null, error, enforceSource: true, configured: false }
		}
	} else {
		pricingConfig = { url: priceUrl, currency: null, error: null, enforceSource: false, configured: true }
	}
	let priceBook = null
	let priceBookError = null
	if (pricingConfig.error !== null) {
		priceBookError = pricingConfig.error?.message ?? String(pricingConfig.error)
	} else {
		try {
			const book = loadPriceBookFile(bookFile)
			if (book !== null) {
				const source = book.pricing.source ?? {}
				const cachedUrl = source.requestedUrl ?? source.url ?? null
				const sourceMismatch = pricingConfig.enforceSource && pricingConfig.url !== null && cachedUrl !== pricingConfig.url
				const currencyMismatch = pricingConfig.currency !== null && book.pricing.currency !== pricingConfig.currency
				if (sourceMismatch) {
					priceBookError = `cached price book source ${cachedUrl ?? 'unknown'} does not match ${pricingConfig.url}; refresh required`
				} else if (currencyMismatch) {
					priceBookError = `cached price book currency ${book.pricing.currency} does not match ${pricingConfig.currency}; refresh required`
				} else {
					priceBook = book
				}
			}
		} catch (error) {
			priceBookError = error.message
		}
	}
	let refreshPromise = null
	let lastRefreshAttemptAt = Number.NEGATIVE_INFINITY
	let fxCache = null
	let fxDirty = true

	const priceBookFresh = (book = priceBook) => {
		const fetchedAt = book?.pricing?.source?.fetchedAt ?? book?.refreshedAt
		if (typeof fetchedAt !== 'string') return false
		const age = now() - Date.parse(fetchedAt)
		return Number.isFinite(age) && age >= -300_000 && age <= priceTtlMs
	}
	const bookIsStale = () => priceBook !== null && !priceBookFresh(priceBook)

	function addToSetMap(map, key, value) {
		let set = map.get(key)
		if (set === undefined) {
			set = new Set()
			map.set(key, set)
		}
		set.add(value)
	}
	function removeFromSetMap(map, key, value) {
		const set = map.get(key)
		if (set === undefined) return
		set.delete(value)
		if (set.size === 0) map.delete(key)
	}
	function zeroStats() {
		return { totalCalls: 0, pricedCount: 0, pendingCount: 0, unbillableCount: 0, amount: 0n }
	}
	function statsFor(sessionId) {
		let stats = statsBySession.get(sessionId)
		if (stats === undefined) {
			stats = zeroStats()
			statsBySession.set(sessionId, stats)
		}
		return stats
	}
	function recordAmount(record) {
		if (record.billingStatus === 'priced' && record.amountNanos !== null && record.amountNanos !== undefined) return BigInt(record.amountNanos)
		return null
	}
	function addCallContribution(record) {
		const stats = statsFor(record.sessionId)
		stats.totalCalls += 1
		const amount = recordAmount(record)
		if (amount !== null) {
			stats.pricedCount += 1
			stats.amount += amount
		} else if (record.billingStatus === 'unbillable') {
			stats.unbillableCount += 1
		} else {
			stats.pendingCount += 1
		}
	}
	function removeCallContribution(record) {
		const stats = statsFor(record.sessionId)
		stats.totalCalls = Math.max(0, stats.totalCalls - 1)
		const amount = recordAmount(record)
		if (amount !== null) {
			stats.pricedCount = Math.max(0, stats.pricedCount - 1)
			stats.amount -= amount
			if (stats.amount < 0n) stats.amount = 0n
		} else if (record.billingStatus === 'unbillable') {
			stats.unbillableCount = Math.max(0, stats.unbillableCount - 1)
		} else {
			stats.pendingCount = Math.max(0, stats.pendingCount - 1)
		}
	}
	function callFields(record) {
		return {
			sessionId: record.sessionId,
			seq: record.seq,
			durationMs: record.durationMs,
			billingStatus: record.billingStatus,
			amountNanos: record.amountNanos,
		}
	}
	function applyDemotionField(record) {
		if (record.billingStatus === 'priced' && record.pricing?.sourceConfigured !== true) {
			record.billingStatus = 'pending'
			record.reason = 'PRICING_SOURCE_UNCONFIRMED'
			record.amountNanos = null
			return true
		}
		return false
	}
	function indexCall(key, record) {
		const sessionId = record.sessionId
		addToSetMap(callsBySession, sessionId, key)
		if (Number.isInteger(record.seq)) {
			callsBySeq.set(callKey(sessionId, record.seq), key)
			if (!Number.isFinite(record.durationMs)) addToSetMap(unlinkedEventsBySession, sessionId, key)
		} else if (Number.isFinite(record.durationMs)) {
			addToSetMap(liveBySession, sessionId, key)
		}
		if (record.billingStatus === 'pending') {
			if (!pendingPricing.has(key)) pendingPricingDirty = true
			pendingPricing.add(key)
		}
		else pendingPricing.delete(key)
		if (record.billingStatus === 'priced') pricedIds.add(key)
		else pricedIds.delete(key)
		addCallContribution(record)
	}
	function unindexCall(key, before) {
		const sessionId = before.sessionId
		removeFromSetMap(callsBySession, sessionId, key)
		if (Number.isInteger(before.seq)) {
			const identity = callKey(sessionId, before.seq)
			if (callsBySeq.get(identity) === key) callsBySeq.delete(identity)
			if (!Number.isFinite(before.durationMs)) removeFromSetMap(unlinkedEventsBySession, sessionId, key)
		} else if (Number.isFinite(before.durationMs)) {
			removeFromSetMap(liveBySession, sessionId, key)
		}
		pendingPricing.delete(key)
		pricedIds.delete(key)
		removeCallContribution(before)
	}
	function refreshCallIndexes(key, before, after) {
		unindexCall(key, before)
		indexCall(key, after)
	}
	function rebuildProcessIndexes() {
		processIds.clear()
		processById.clear()
		errorIdsBySession.clear()
		infoIdsBySession.clear()
		problemIds.clear()
		infoIds.clear()
		const unique = []
		const seen = new Set()
		for (const record of state.process) {
			if (!record || typeof record.id !== 'string' || seen.has(record.id)) continue
			seen.add(record.id)
			unique.push(record)
			processIds.add(record.id)
			processById.set(record.id, record)
			if (record.severity === 'warn' || record.severity === 'error') {
				problemIds.add(record.id)
				addToSetMap(errorIdsBySession, record.sessionId, record.id)
			} else {
				infoIds.add(record.id)
				addToSetMap(infoIdsBySession, record.sessionId, record.id)
			}
		}
		state.process = unique
	}
	function installState(incoming) {
		state.schemaVersion = LEDGER_SCHEMA_VERSION
		state.updatedAt = typeof incoming.updatedAt === 'string' ? incoming.updatedAt : null
		state.process = Array.isArray(incoming.process) ? incoming.process : []
		state.sessions = incoming.sessions && typeof incoming.sessions === 'object' ? incoming.sessions : {}
		const archived = incoming.archived && typeof incoming.archived === 'object' ? incoming.archived : {}
		state.archived = {
			calls: archived.calls && typeof archived.calls === 'object' ? archived.calls : {},
			errors: archived.errors && typeof archived.errors === 'object' ? archived.errors : {},
		}
		const normalizedCalls = {}
		for (const [rawKey, rawRecord] of Object.entries(incoming.calls ?? {})) {
			if (!rawRecord || typeof rawRecord !== 'object') continue
			const key = typeof rawRecord.callId === 'string' && rawRecord.callId !== '' ? rawRecord.callId : rawKey
			rawRecord.callId = key
			applyDemotionField(rawRecord)
			const existing = normalizedCalls[key]
			if (existing === undefined || preferCallRecord(rawRecord, existing, { preferTie: true })) normalizedCalls[key] = rawRecord
		}
		state.calls = normalizedCalls
		statsBySession.clear()
		callsBySession.clear()
		callsBySeq.clear()
		liveBySession.clear()
		unlinkedEventsBySession.clear()
		pendingPricing.clear()
		pricedIds.clear()
		for (const [key, record] of Object.entries(state.calls)) indexCall(key, record)
		rebuildProcessIndexes()
		reconcileAllSessions()
	}
	function reconcileAllSessions() {
		const sessions = new Set()
		for (const sessionId of liveBySession.keys()) sessions.add(sessionId)
		for (const sessionId of unlinkedEventsBySession.keys()) sessions.add(sessionId)
		for (const sessionId of sessions) reconcileSessionLive(sessionId)
	}
	function assignRecordFields(target, source, key) {
		for (const field of Object.keys(target)) {
			if (!(field in source)) delete target[field]
		}
		Object.assign(target, source)
		target.callId = key
	}
	function upsertCall(candidate, { remote = false, preferTie = false } = {}) {
		if (!candidate || typeof candidate !== 'object') return null
		const key = typeof candidate.callId === 'string' && candidate.callId !== '' ? candidate.callId : null
		if (key === null) return null
		candidate.callId = key
		const existing = state.calls[key]
		if (existing !== undefined && existing !== candidate) {
			if (preferCallRecord(candidate, existing, { preferTie: preferTie || remote })) {
				const before = callFields(existing)
				assignRecordFields(existing, candidate, key)
				applyDemotionField(existing)
				refreshCallIndexes(key, before, existing)
				if (!remote) touchCall(key)
			}
			return existing
		}
		if (existing === candidate) return existing
		if (Number.isInteger(candidate.seq)) {
			const identity = callKey(candidate.sessionId, candidate.seq)
			const holderKey = callsBySeq.get(identity)
			if (holderKey !== undefined && holderKey !== key) {
				const holder = state.calls[holderKey]
				if (holder !== undefined) {
					if (preferCallRecord(candidate, holder, { preferTie: preferTie || remote })) {
						const before = callFields(holder)
						assignRecordFields(holder, candidate, holderKey)
						applyDemotionField(holder)
						refreshCallIndexes(holderKey, before, holder)
						if (!remote) touchCall(holderKey)
					}
					return holder
				}
			}
		}
		applyDemotionField(candidate)
		state.calls[key] = candidate
		indexCall(key, candidate)
		if (!remote) touchCall(key)
		if (Number.isInteger(candidate.seq) || (candidate.seq === null && Number.isFinite(candidate.durationMs))) {
			reconcileSessionLive(candidate.sessionId)
		}
		return state.calls[key] ?? candidate
	}
	function linkLive(live, event) {
		const before = callFields(live)
		linkLiveRecord(live, event)
		refreshCallIndexes(live.callId, before, live)
		touchCall(live.callId)
	}
	function reconcileSessionLive(sessionId) {
		const eventSet = unlinkedEventsBySession.get(sessionId)
		if (eventSet === undefined || eventSet.size === 0) return false
		const events = []
		for (const key of eventSet) {
			const record = state.calls[key]
			if (record === undefined) continue
			const identity = callKey(record.sessionId, record.seq)
			if (callsBySeq.get(identity) !== key) continue
			events.push(record)
		}
		events.sort((left, right) => left.seq - right.seq || String(left.callId).localeCompare(String(right.callId)))
		let changed = false
		for (const event of events) {
			if (state.calls[event.callId] !== event) continue
			const identity = callKey(event.sessionId, event.seq)
			if (callsBySeq.get(identity) !== event.callId) continue
			const liveSet = liveBySession.get(sessionId)
			if (liveSet === undefined || liveSet.size === 0) break
			const candidates = []
			for (const key of liveSet) {
				const record = state.calls[key]
				if (record !== undefined) candidates.push(record)
			}
			const live = pickLiveMatch(candidates, event)
			if (live === null) continue
			linkLive(live, event)
			removeCallInternal(event.callId)
			changed = true
		}
		return changed
	}
	function addLocalCall(record) {
		const key = record.callId
		if (state.calls[key] !== undefined) return upsertCall(record, { remote: false, preferTie: true })
		applyDemotionField(record)
		state.calls[key] = record
		indexCall(key, record)
		touchCall(key)
		if (Number.isInteger(record.seq) || (record.seq === null && Number.isFinite(record.durationMs))) {
			reconcileSessionLive(record.sessionId)
		}
		return key
	}
	function removeCallInternal(key) {
		const record = state.calls[key]
		if (record === undefined) return false
		const before = callFields(record)
		unindexCall(key, before)
		delete state.calls[key]
		return true
	}
	function addProcessRecord(record, { remote = false } = {}) {
		if (!record || typeof record.id !== 'string' || processIds.has(record.id)) return false
		const sanitized = {
			...record,
			message: sanitizeText(record.message),
			context: sanitizeContext(record.context),
		}
		state.process.push(sanitized)
		processIds.add(sanitized.id)
		processById.set(sanitized.id, sanitized)
		if (sanitized.severity === 'warn' || sanitized.severity === 'error') {
			problemIds.add(sanitized.id)
			addToSetMap(errorIdsBySession, sanitized.sessionId, sanitized.id)
		} else {
			infoIds.add(sanitized.id)
			addToSetMap(infoIdsBySession, sanitized.sessionId, sanitized.id)
		}
		if (!remote) touchProcess(sanitized.id)
		return true
	}
	function mergeSessionValue(id, other) {
		if (!other || typeof other !== 'object') return
		const local = state.sessions[id]
		if (local === undefined) {
			state.sessions[id] = other
			return
		}
		const localSeq = local.processedSeq ?? -1
		const otherSeq = other.processedSeq ?? -1
		if (localSeq > otherSeq) return
		if (localSeq < otherSeq) {
			state.sessions[id] = other
			return
		}
		state.sessions[id] = {
			...other,
			...local,
			pendingTools: { ...(other.pendingTools ?? {}), ...(local.pendingTools ?? {}) },
		}
	}
	function touchCall(key) { if (batch !== null) batch.calls.add(key) }
	function touchProcess(id) { if (batch !== null) batch.processes.add(id) }
	function touchSession(id) { if (batch !== null) batch.sessions.add(id) }
	function runBatch(fn) {
		if (batch !== null) return fn()
		const current = { calls: new Set(), processes: new Set(), sessions: new Set() }
		batch = current
		let result
		let failure = null
		try {
			result = fn()
		} catch (error) {
			failure = error
		}
		batch = null
		try {
			commitBatch(current)
		} catch (error) {
			if (failure === null) failure = error
		}
		if (failure !== null) throw failure
		return result
	}
	function commitBatch(current) {
		const ops = []
		for (const key of current.calls) {
			const record = state.calls[key]
			if (record !== undefined) ops.push({ t: 'c', k: key, r: record })
		}
		for (const id of current.processes) {
			const record = processById.get(id)
			if (record !== undefined) ops.push({ t: 'p', r: record })
		}
		for (const id of current.sessions) {
			const session = state.sessions[id]
			if (session !== undefined) ops.push({ t: 's', id, v: session })
		}
		if (ops.length === 0) return
		state.updatedAt = new Date(now()).toISOString()
		writeWal(ops)
		if (!hasSnapshot) snapshotNow({ reason: 'initial', waitMs: 1500, maintenance: true })
	}
	function writeWal(ops) {
		mkdirSync(walDir, { recursive: true })
		for (let index = 0; index < ops.length; index += WAL_CHUNK_OPS) {
			const chunk = ops.slice(index, index + WAL_CHUNK_OPS)
			ownSeq += 1
			const line = `${JSON.stringify({ v: 1, w: writerId, s: ownSeq, t: now(), ops: chunk })}\n`
			appendFileSync(ownWalFile, line, 'utf8')
			const bytes = Buffer.byteLength(line, 'utf8')
			walOffsets.set(path.basename(ownWalFile), (walOffsets.get(path.basename(ownWalFile)) ?? 0) + bytes)
			lastSeq.set(writerId, ownSeq)
			pendingOps += chunk.length
		}
		maybeScheduleSnapshot()
	}
	function maybeScheduleSnapshot() {
		if (pendingOps === 0) return
		const intervalRemaining = options.snapshotIntervalMs - (now() - lastSnapshotAt)
		const delay = pendingOps >= options.snapshotMaxOps
			? 0
			: Math.min(Math.max(0, intervalRemaining), 2_147_483_647)
		if (pendingSnapshotTimer !== null) {
			if (delay === 0 && pendingSnapshotDelay > 0) {
				clearTimeout(pendingSnapshotTimer)
				pendingSnapshotTimer = null
				pendingSnapshotDelay = null
			} else return
		}
		pendingSnapshotDelay = delay
		pendingSnapshotTimer = setTimeout(() => {
			pendingSnapshotTimer = null
			pendingSnapshotDelay = null
			try {
				snapshotNow({ reason: 'auto', waitMs: 0, maintenance: true })
			} catch {
				/* WAL stays durable; the next mutation retries the automatic snapshot */
			}
		}, delay)
		pendingSnapshotTimer.unref?.()
	}
	function parseWalLine(line) {
		if (typeof line !== 'string' || line === '') return null
		try {
			const entry = JSON.parse(line)
			if (!entry || typeof entry.w !== 'string' || !Number.isInteger(entry.s) || !Array.isArray(entry.ops)) return null
			return entry
		} catch {
			return null
		}
	}
	function applyWalOps(ops) {
		for (const op of ops) {
			if (!op || typeof op !== 'object') continue
			if (op.t === 'c' && op.r && typeof op.r === 'object') {
				upsertCall(op.r, { remote: true, preferTie: true })
			} else if (op.t === 'p' && op.r && typeof op.r === 'object') {
				addProcessRecord(op.r, { remote: true })
			} else if (op.t === 's' && typeof op.id === 'string' && op.v && typeof op.v === 'object') {
				mergeSessionValue(op.id, op.v)
			}
		}
	}
	function parseWalFileName(name) {
		if (!name.endsWith('.jsonl')) return null
		const match = /^(.*)-g(\d+)$/.exec(name.slice(0, -'.jsonl'.length))
		if (match === null) return null
		return { writer: match[1], generation: Number(match[2]) }
	}
	function listWalEntries() {
		let entries
		try {
			entries = readdirSync(walDir, { withFileTypes: true })
		} catch {
			return []
		}
		const result = []
		for (const entry of entries) {
			if (!entry.isFile()) continue
			const parsed = parseWalFileName(entry.name)
			if (parsed === null) continue
			result.push({ ...parsed, name: entry.name, file: path.join(walDir, entry.name) })
		}
		// Segments are per-writer with a monotonically increasing generation.
		// Reading older segments first keeps per-writer sequence application in
		// order even if a crash left both a previous and a newer segment behind.
		result.sort((left, right) => left.writer.localeCompare(right.writer) || left.generation - right.generation)
		return result
	}
	function syncWalFiles() {
		const entries = listWalEntries()
		const present = new Set(entries.map((entry) => entry.name))
		for (const name of [...walOffsets.keys()]) {
			if (!present.has(name)) walOffsets.delete(name)
		}
		let changed = false
		for (const entry of entries) {
			const writer = entry.writer
			const file = entry.file
			let size
			try {
				size = statSync(file).size
			} catch {
				continue
			}
			let offset = walOffsets.get(entry.name) ?? 0
			if (size < offset) offset = 0
			if (size === offset) continue
			let text
			try {
				const length = size - offset
				const buffer = Buffer.allocUnsafe(length)
				const descriptor = openSync(file, 'r')
				try {
					const bytesRead = readSync(descriptor, buffer, 0, length, offset)
					text = buffer.subarray(0, bytesRead).toString('utf8')
				} finally {
					closeSync(descriptor)
				}
			} catch {
				continue
			}
			const lastNewline = text.lastIndexOf('\n')
			if (lastNewline < 0) continue
			const complete = text.slice(0, lastNewline + 1)
			const consumed = Buffer.byteLength(complete, 'utf8')
			for (const line of complete.split('\n')) {
				if (line === '') continue
				const entryObject = parseWalLine(line)
				if (entryObject === null || entryObject.w !== writer) continue
				const previous = lastSeq.get(writer) ?? -1
				if (entryObject.s <= previous) continue
				applyWalOps(entryObject.ops)
				lastSeq.set(writer, entryObject.s)
				if (Number.isFinite(entryObject.t)) {
					const iso = new Date(entryObject.t).toISOString()
					if (state.updatedAt === null || iso > state.updatedAt) state.updatedAt = iso
				}
				changed = true
			}
			walOffsets.set(entry.name, offset + consumed)
		}
		return changed
	}
	function snapshotSignature(stat) {
		if (stat === null) return null
		return `${stat.mtimeMs}:${stat.size}:${stat.ctimeMs}`
	}
	function trimOwnWal(threshold = lastSeq.get(writerId) ?? 0) {
		const previousName = path.basename(ownWalFile)
		let text = null
		let kept = 0
		try {
			text = readFileSync(ownWalFile, 'utf8')
		} catch (error) {
			if (error?.code !== 'ENOENT') throw error
		}
		const keep = []
		if (text !== null) {
			for (const line of text.split('\n')) {
				if (line === '') continue
				const entry = parseWalLine(line)
				if (entry === null) continue
				if (entry.s > threshold) {
					keep.push(line)
					kept += entry.ops.length
				}
			}
			try { unlinkSync(ownWalFile) } catch (error) { if (error?.code !== 'ENOENT') throw error }
		}
		// Never rewrite the current segment in place: another Host may have
		// recorded an offset into it. The next segment gets a new name, so
		// readers tail it from byte zero and skip already-applied seq numbers.
		walOffsets.delete(previousName)
		walGeneration += 1
		ownWalFile = path.join(walDir, `${writerId}-g${walGeneration}.jsonl`)
		if (keep.length > 0) {
			const next = `${keep.join('\n')}\n`
			atomicWrite(ownWalFile, next)
			walOffsets.set(path.basename(ownWalFile), Buffer.byteLength(next, 'utf8'))
		}
		return kept
	}
	function pidIsAlive(pid) {
		if (!Number.isInteger(pid) || pid <= 0) return false
		try {
			process.kill(pid, 0)
			return true
		} catch (error) {
			return error?.code === 'EPERM'
		}
	}
	function cleanupPeerWals(checkpoints) {
		for (const entry of listWalEntries()) {
			const writer = entry.writer
			if (writer === writerId) continue
			const pid = Number.parseInt(writer.split('-')[0], 10)
			if (pidIsAlive(pid)) continue
			const file = entry.file
			const threshold = checkpoints[writer] ?? -1
			let text
			try {
				text = readFileSync(file, 'utf8')
			} catch {
				continue
			}
			const keep = []
			for (const line of text.split('\n')) {
				if (line === '') continue
				const parsed = parseWalLine(line)
				if (parsed === null) continue
				if (parsed.s > threshold) keep.push(line)
			}
			if (keep.length === 0) {
				try { unlinkSync(file) } catch { /* already gone */ }
			} else {
				atomicWrite(file, `${keep.join('\n')}\n`)
			}
		}
	}
	function refreshAuthoritativeIfChanged() {
		let stat = null
		try {
			stat = statSync(ledgerFile)
		} catch (error) {
			if (error?.code !== 'ENOENT') return false
		}
		const signature = snapshotSignature(stat)
		if (signature === knownSnapshot) return false
		const loaded = loadSnapshotFile(ledgerFile)
		installState(loaded.state)
		lastSeq = new Map(Object.entries(loaded.checkpoints))
		ownSeq = Math.max(ownSeq, lastSeq.get(writerId) ?? 0)
		walOffsets = new Map()
		knownSnapshot = signature
		hasSnapshot = signature !== null
		syncWalFiles()
		// Only rows already covered by the loaded snapshot may be discarded.
		// Rows replayed from our own WAL above may still be newer than that
		// checkpoint and must survive until a snapshot that includes them is written.
		pendingOps = trimOwnWal(loaded.checkpoints[writerId] ?? -1)
		lastSnapshotAt = now()
		if (pendingOps > 0) maybeScheduleSnapshot()
		return true
	}
	function syncExternal() {
		if (refreshAuthoritativeIfChanged()) return true
		return syncWalFiles()
	}
	function utcDayKey(ms) {
		const date = new Date(Number.isFinite(ms) ? ms : now())
		return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`
	}
	function utcMonthKey(ms) {
		const date = new Date(Number.isFinite(ms) ? ms : now())
		return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`
	}
	function callEpoch(record) {
		if (Number.isFinite(record.epochMs)) return record.epochMs
		if (Number.isFinite(record.startedAt)) return record.startedAt
		if (typeof record.time === 'string') return Date.parse(record.time)
		return Number.NaN
	}
	function appendArchive(file, lines) {
		mkdirSync(path.dirname(file), { recursive: true })
		appendFileSync(file, `${lines.join('\n')}\n`, 'utf8')
	}
	function applyRetention() {
		const nowMs = now()
		const problemCutoff = nowMs - options.problemRetentionDays * DAY_MS
		const callCutoff = nowMs - options.callRetentionDays * DAY_MS
		const archivedAt = new Date(nowMs).toISOString()
		let removedProcess = 0
		let removedCalls = 0
		const evicted = []
		const infoGroups = new Map()
		for (const record of state.process) {
			if (record.severity === 'warn' || record.severity === 'error') {
				if (Number.isFinite(record.epochMs) && record.epochMs < problemCutoff) evicted.push({ record, reason: 'problem-retention' })
			} else {
				let list = infoGroups.get(record.sessionId)
				if (list === undefined) {
					list = []
					infoGroups.set(record.sessionId, list)
				}
				list.push(record)
			}
		}
		for (const list of infoGroups.values()) {
			if (list.length <= options.processInfoPerSession) continue
			list.sort((left, right) => (right.epochMs ?? 0) - (left.epochMs ?? 0) || String(right.id).localeCompare(String(left.id)))
			for (const record of list.slice(options.processInfoPerSession)) evicted.push({ record, reason: 'info-retention' })
		}
		if (evicted.length > 0) {
			const byFile = new Map()
			for (const item of evicted) {
				const file = path.join(archiveRoot, `process-${utcDayKey(item.record.epochMs)}.jsonl`)
				let lines = byFile.get(file)
				if (lines === undefined) {
					lines = []
					byFile.set(file, lines)
				}
				lines.push(JSON.stringify({ archivedAt, reason: item.reason, record: item.record }))
			}
			for (const [file, lines] of byFile) appendArchive(file, lines)
			const evictedIds = new Set()
			for (const { record } of evicted) {
				evictedIds.add(record.id)
				if (record.severity === 'warn' || record.severity === 'error') {
					state.archived.errors[record.sessionId] = (state.archived.errors[record.sessionId] ?? 0) + 1
				}
			}
			state.process = state.process.filter((record) => !evictedIds.has(record.id))
			rebuildProcessIndexes()
			removedProcess = evicted.length
		}
		const evictedCalls = []
		for (const [key, record] of Object.entries(state.calls)) {
			const epoch = callEpoch(record)
			if (Number.isFinite(epoch) && epoch < callCutoff) evictedCalls.push({ key, record, epoch })
		}
		if (evictedCalls.length > 0) {
			const byFile = new Map()
			for (const item of evictedCalls) {
				const file = path.join(archiveRoot, `calls-${utcMonthKey(item.epoch)}.jsonl`)
				let lines = byFile.get(file)
				if (lines === undefined) {
					lines = []
					byFile.set(file, lines)
				}
				lines.push(JSON.stringify({ archivedAt, record: item.record }))
			}
			for (const [file, lines] of byFile) appendArchive(file, lines)
			for (const { key, record } of evictedCalls) {
				let archived = state.archived.calls[record.sessionId]
				if (archived === undefined) {
					archived = { totalCalls: 0, pricedCount: 0, pendingCount: 0, unbillableCount: 0, amountNanos: '0' }
					state.archived.calls[record.sessionId] = archived
				}
				archived.totalCalls += 1
				const amount = recordAmount(record)
				if (amount !== null) {
					archived.pricedCount += 1
					archived.amountNanos = (BigInt(archived.amountNanos ?? '0') + amount).toString()
				} else if (record.billingStatus === 'unbillable') {
					archived.unbillableCount += 1
				} else {
					archived.pendingCount += 1
				}
				removeCallInternal(key)
			}
			removedCalls = evictedCalls.length
		}
		const idleCutoff = nowMs - options.idleSessionCleanupDays * DAY_MS
		for (const session of Object.values(state.sessions)) {
			const updatedMs = typeof session.updatedAt === 'string' ? Date.parse(session.updatedAt) : Number.NaN
			if (!Number.isFinite(updatedMs) || updatedMs >= idleCutoff) continue
			if (session.pendingTools && Object.keys(session.pendingTools).length > 0) session.pendingTools = {}
			if (session.lastCallId !== null || session.lastRequestId !== null || session.route !== null) {
				session.lastCallId = null
				session.lastRequestId = null
				session.route = null
			}
		}
		return { removedProcess, removedCalls }
	}
	function hasRetentionWork() {
		const nowMs = now()
		const problemCutoff = nowMs - options.problemRetentionDays * DAY_MS
		const callCutoff = nowMs - options.callRetentionDays * DAY_MS
		const infoCounts = new Map()
		for (const record of state.process) {
			if (record.severity === 'warn' || record.severity === 'error') {
				if (Number.isFinite(record.epochMs) && record.epochMs < problemCutoff) return true
			} else {
				const count = (infoCounts.get(record.sessionId) ?? 0) + 1
				if (count > options.processInfoPerSession) return true
				infoCounts.set(record.sessionId, count)
			}
		}
		for (const record of Object.values(state.calls)) {
			const epoch = callEpoch(record)
			if (Number.isFinite(epoch) && epoch < callCutoff) return true
		}
		const idleCutoff = nowMs - options.idleSessionCleanupDays * DAY_MS
		for (const session of Object.values(state.sessions)) {
			const updatedMs = typeof session.updatedAt === 'string' ? Date.parse(session.updatedAt) : Number.NaN
			if (!Number.isFinite(updatedMs) || updatedMs >= idleCutoff) continue
			if ((session.pendingTools && Object.keys(session.pendingTools).length > 0)
				|| session.lastCallId !== null || session.lastRequestId !== null || session.route !== null) return true
		}
		return false
	}
	function snapshotNow({ reason = 'manual', waitMs = 1500, maintenance = true } = {}) {
		if (pendingSnapshotTimer !== null) {
			clearTimeout(pendingSnapshotTimer)
			pendingSnapshotTimer = null
			pendingSnapshotDelay = null
		}
		const release = acquireSnapshotLock(lockFile, waitMs)
		if (release === null) return false
		try {
			refreshAuthoritativeIfChanged()
			syncWalFiles()
			let retention = { removedProcess: 0, removedCalls: 0 }
			if (maintenance) retention = applyRetention()
			const removed = retention.removedProcess + retention.removedCalls
			if (removed > 0) {
				if (migrationBackupEligible && !migrationBackupDone && existsSync(ledgerFile) && !existsSync(backupFile)) {
					try {
						copyFileSync(ledgerFile, backupFile)
					} catch {
						/* the archive files already hold every removed record */
					}
				}
				migrationBackupDone = true
			}
			state.updatedAt = new Date(now()).toISOString()
			const includedThrough = {}
			for (const [writer, seq] of lastSeq) includedThrough[writer] = seq
			const snapshot = {
				schemaVersion: LEDGER_SCHEMA_VERSION,
				updatedAt: state.updatedAt,
				calls: state.calls,
				process: state.process,
				sessions: state.sessions,
				archived: state.archived,
				checkpoints: { includedThrough },
			}
			atomicWrite(ledgerFile, `${JSON.stringify(snapshot)}\n`)
			const stat = statSync(ledgerFile)
			knownSnapshot = snapshotSignature(stat)
			hasSnapshot = true
			lastSnapshotAt = now()
			pendingOps = 0
			trimOwnWal()
			cleanupPeerWals(includedThrough)
			return true
		} finally {
			release()
		}
	}
	function persist() {
		return snapshotNow({ reason: 'manual', waitMs: 1500, maintenance: true })
	}
	function close() {
		if (pendingSnapshotTimer !== null) {
			clearTimeout(pendingSnapshotTimer)
			pendingSnapshotTimer = null
			pendingSnapshotDelay = null
		}
		try {
			snapshotNow({ reason: 'close', waitMs: 500, maintenance: true })
		} catch {
			/* the WAL is already durable; recovery replays it */
		}
	}
	function fxSignature() {
		try {
			const stat = statSync(configFile)
			return `${stat.mtimeMs}:${stat.size}`
		} catch (error) {
			if (error?.code === 'ENOENT') return 'missing'
			throw error
		}
	}
	function currentFxConfig() {
		const signature = fxSignature()
		if (fxCache === null || fxCache.signature !== signature) {
			const config = loadFxConfig(configFile)
			fxCache = { signature, config }
			fxDirty = true
		}
		return fxCache.config
	}
	function sessionState(sessionId) {
		state.sessions[sessionId] ??= {
			processedSeq: -1, inheritedEventCount: 0, route: null, turn: null, step: null,
			stepStartedAt: null, requestHeaderTime: null, pendingTools: {}, lastCallId: null,
			lastRequestId: null, latestTurnStatus: null, updatedAt: null,
		}
		if (state.sessions[sessionId].stepStartedAt === undefined) state.sessions[sessionId].stepStartedAt = null
		if (state.sessions[sessionId].requestHeaderTime === undefined) state.sessions[sessionId].requestHeaderTime = null
		return state.sessions[sessionId]
	}
	function processRecord(sessionId, session, event, {
		stepName, action, severity, code = null, message = '', requestId = null, callId = null, context = {},
	}) {
		return {
			id: `${sessionId}:${event.seq}:${stepName}:${action}`,
			time: new Date(Number.isFinite(event.time) ? event.time : now()).toISOString(),
			epochMs: Number.isFinite(event.time) ? event.time : now(),
			sessionId,
			requestId: requestId ?? session.lastRequestId ?? session.lastCallId
				?? `${sessionId}:t${session.turn ?? '-'}.s${session.step ?? '-'}`,
			callId,
			turn: session.turn,
			step: session.step,
			model: session.route?.model ?? null,
			provider: session.route?.provider ?? null,
			stepName,
			action,
			severity,
			code,
			message,
			context: { eventSeq: event.seq, eventType: event.type, ...context },
		}
	}
	function refreshPrices() {
		if (refreshPromise !== null) return refreshPromise
		if (pricingConfig.error !== null) {
			priceBookError = pricingConfig.error?.message ?? String(pricingConfig.error)
			return Promise.reject(pricingConfig.error)
		}
		lastRefreshAttemptAt = now()
		refreshPromise = refreshPriceBookFile(bookFile, {
			fetchImpl, priceUrl: pricingConfig.url, holidayUrls, expectedCurrency: pricingConfig.currency, now: now(),
		})
			.then((book) => {
				priceBook = book
				priceBookError = null
				fxDirty = true
				syncExternal()
				runBatch(() => {
					repriceInternal({ sweepStale: true })
					fxDirty = false
					pendingPricingDirty = false
					return true
				})
				persist()
				return book
			})
			.catch((error) => {
				priceBookError = error?.message ?? String(error)
				try {
					persist()
				} catch (persistError) {
					priceBookError += `; ledger persist failed: ${persistError?.message ?? String(persistError)}`
				}
				throw error
			})
			.finally(() => { refreshPromise = null })
		return refreshPromise
	}
	function refreshPricesIfStale(maxAgeMs = priceTtlMs) {
		const fetchedAt = priceBook?.pricing?.source?.fetchedAt ?? priceBook?.refreshedAt
		const age = fetchedAt ? now() - Date.parse(fetchedAt) : Number.POSITIVE_INFINITY
		if (age <= maxAgeMs) return Promise.resolve(priceBook)
		return refreshPrices().catch(() => null)
	}
	function maintainPricing() {
		syncExternal()
		const signature = fxSignature()
		let fxChanged = false
		if (fxCache === null || fxCache.signature !== signature) {
			currentFxConfig()
			fxChanged = true
		}
		let changed = false
		const canReprice = fxChanged || fxDirty || (pendingPricingDirty && priceBook !== null && !bookIsStale())
		if (canReprice) {
			changed = runBatch(() => {
				const result = repriceInternal({ sweepStale: fxChanged || fxDirty })
				fxDirty = false
				pendingPricingDirty = false
				return result
			})
		}
		const fetchedAt = priceBook?.pricing?.source?.fetchedAt ?? priceBook?.refreshedAt
		const age = typeof fetchedAt === 'string' ? now() - Date.parse(fetchedAt) : Number.POSITIVE_INFINITY
		const needsRefresh = priceBook === null
			? pricingConfig.error === null
			: !(Number.isFinite(age) && age <= priceTtlMs)
		if (!needsRefresh) return Promise.resolve(changed)
		if (now() - lastRefreshAttemptAt < 5 * 60 * 1000) return Promise.resolve(changed)
		return refreshPrices().then(() => true).catch(() => false)
	}
	function ensurePricingState() {
		const signature = fxSignature()
		let fxChanged = false
		if (fxCache === null || fxCache.signature !== signature) {
			currentFxConfig()
			fxChanged = true
		}
		if (fxChanged || fxDirty || (pendingPricingDirty && priceBook !== null && !bookIsStale())) {
			runBatch(() => {
				const changed = repriceInternal({ sweepStale: false })
				fxDirty = false
				pendingPricingDirty = false
				return changed
			})
		}
	}
	function repriceInternal({ sweepStale = false } = {}) {
		const fxConfig = fxCache?.config ?? loadFxConfig(configFile)
		let changed = false
		for (const key of [...pendingPricing]) {
			const record = state.calls[key]
			if (record === undefined || record.billingStatus !== 'pending') {
				pendingPricing.delete(key)
				continue
			}
			if (priceBook === null && record.reason === 'PRICING_SOURCE_UNCONFIRMED') continue
			const priced = priceCall(priceBook, fxConfig, {
				provider: record.provider,
				model: record.model,
				timeMs: record.epochMs,
				startTimeMs: record.startedAt ?? record.pricing?.billingWindow?.startMs ?? null,
				endTimeMs: record.endedAt ?? record.epochMs,
				usage: record.usage,
				bookStale: bookIsStale(),
				sourceConfigured: pricingConfig.configured,
			})
			if (priced.billingStatus === record.billingStatus && priced.reason === record.reason
				&& (priced.amountNanos ?? null) === (record.amountNanos ?? null)) continue
			const before = callFields(record)
			Object.assign(record, {
				billingStatus: priced.billingStatus,
				reason: priced.reason,
				pricing: priced.pricing ?? record.pricing,
				sourceAmountNanos: priced.sourceAmountNanos ?? record.sourceAmountNanos,
				amountNanos: priced.amountNanos,
				fx: priced.fx ?? record.fx,
				computedAt: priced.computedAt,
				repricedAt: new Date(now()).toISOString(),
			})
			refreshCallIndexes(key, before, record)
			touchCall(key)
			changed = true
		}
		if (sweepStale) {
			for (const key of [...pricedIds]) {
				const record = state.calls[key]
				if (record === undefined || record.billingStatus !== 'priced') continue
				const fetchedAt = record.pricing?.fetchedAt
				const stalePriced = fetchedAt !== null && fetchedAt !== undefined && Number.isFinite(record.epochMs)
					&& Number.isFinite(Date.parse(fetchedAt))
					&& record.epochMs - Date.parse(fetchedAt) > priceTtlMs
				const legacyPriced = record.pricing?.sourceConfigured !== true
				if (!stalePriced && !legacyPriced) continue
				const priced = priceCall(priceBook, fxConfig, {
					provider: record.provider,
					model: record.model,
					timeMs: record.epochMs,
					startTimeMs: record.startedAt ?? record.pricing?.billingWindow?.startMs ?? null,
					endTimeMs: record.endedAt ?? record.epochMs,
					usage: record.usage,
					bookStale: bookIsStale(),
					sourceConfigured: pricingConfig.configured,
				})
				const before = callFields(record)
				Object.assign(record, {
					billingStatus: priced.billingStatus,
					reason: priced.reason,
					pricing: priced.pricing ?? record.pricing,
					sourceAmountNanos: priced.sourceAmountNanos ?? record.sourceAmountNanos,
					amountNanos: priced.amountNanos,
					fx: priced.fx ?? record.fx,
					computedAt: priced.computedAt,
					repricedAt: new Date(now()).toISOString(),
				})
				refreshCallIndexes(key, before, record)
				touchCall(key)
				changed = true
			}
		}
		return changed
	}
	function repricePending() {
		syncExternal()
		currentFxConfig()
		return runBatch(() => {
			const changed = repriceInternal({ sweepStale: true })
			fxDirty = false
			pendingPricingDirty = false
			return changed
		})
	}
	function rememberRoute(session, event) {
		if (event.type !== 'request/header') return
		const config = event.data?.header?.config
		if (config && typeof config.provider === 'string' && typeof config.model === 'string') {
			session.route = { provider: config.provider, model: config.model }
		}
	}
	function linkLiveCall(sessionId, session, event, info) {
		const identity = callKey(sessionId, event.seq)
		if (callsBySeq.has(identity)) return true
		const eventRecord = {
			sessionId, seq: event.seq, turn: session.turn, step: session.step, eventType: event.type,
			requestId: info.requestId ?? null, provider: session.route?.provider ?? null,
			model: session.route?.model ?? null, usage: info.usage, endedAt: event.time, epochMs: event.time,
		}
		const liveSet = liveBySession.get(sessionId)
		if (liveSet === undefined || liveSet.size === 0) return false
		const candidates = []
		for (const key of liveSet) {
			const record = state.calls[key]
			if (record !== undefined) candidates.push(record)
		}
		const found = pickLiveMatch(candidates, eventRecord)
		if (found !== null) {
			linkLive(found, eventRecord)
			return true
		}
		return false
	}
	function recordModelCall(sessionId, session, event, inherited, recordCall) {
		const stream = Array.isArray(event.data?.stream) ? event.data.stream : []
		const info = statusOfAttempt(event, stream)
		const caller = callKey(sessionId, event.seq)
		session.lastCallId = caller
		if (info.requestId) session.lastRequestId = info.requestId
		if (inherited) return
		const linked = linkLiveCall(sessionId, session, event, info)
		if (recordCall && !linked && !state.calls[caller]) {
			const fxConfig = currentFxConfig()
			const startedAt = Number.isFinite(session.stepStartedAt)
				? session.stepStartedAt
				: Number.isFinite(session.requestHeaderTime) ? session.requestHeaderTime : null
			const priced = priceCall(priceBook, fxConfig, {
				provider: session.route?.provider ?? null,
				model: session.route?.model ?? null,
				timeMs: event.time,
				startTimeMs: startedAt,
				endTimeMs: event.time,
				usage: info.usage,
				bookStale: bookIsStale(),
				sourceConfigured: pricingConfig.configured,
			})
			addLocalCall({
				callId: caller,
				sessionId,
				requestId: info.requestId ?? null,
				seq: event.seq,
				eventType: event.type,
				epochMs: event.time,
				time: new Date(event.time).toISOString(),
				startedAt,
				endedAt: event.time,
				turn: session.turn,
				step: session.step,
				provider: session.route?.provider ?? null,
				model: session.route?.model ?? null,
				status: info.status,
				usage: info.usage,
				...priced,
			})
		}
		const failure = info.failure
		const failed = info.status !== 'succeeded'
		addProcessRecord(processRecord(sessionId, session, event, {
			stepName: event.type === 'assistant/attempt' ? 'model_attempt' : 'model',
			action: failed ? 'failed' : 'completed',
			severity: info.status === 'interrupted' || info.status === 'aborted' ? 'warn' : failed ? 'error' : 'info',
			code: failure?.code ?? (failed ? `MODEL_${String(info.status).toUpperCase()}` : null),
			message: failed ? failure?.message ?? `模型调用状态：${info.status}` : '模型调用完成',
			requestId: info.requestId ?? null,
			callId: caller,
			context: {
				finishKind: info.finishKind,
				httpStatus: failure?.status ?? null,
				usageReported: info.usage !== null,
				attempt: info.finishKind === 'error' ? 'failed' : info.finishKind,
			},
		}))
	}
	function ingest(sessionId, event, inheritedEventCount = 0, live = false) {
		const session = sessionState(sessionId)
		session.inheritedEventCount = Math.max(session.inheritedEventCount, inheritedEventCount)
		if (!event || typeof event.seq !== 'number' || event.seq <= session.processedSeq) return false
		const inherited = event.seq < inheritedEventCount
		rememberRoute(session, event)
		if (event.type === 'turn/start') {
			session.turn = event.data?.turn ?? null
			session.step = null
			session.lastCallId = null
			session.lastRequestId = null
			session.stepStartedAt = null
			session.requestHeaderTime = null
			session.pendingTools = {}
			session.latestTurnStatus = 'open'
			if (!inherited) {
				addProcessRecord(processRecord(sessionId, session, event, {
					stepName: 'turn', action: 'started', severity: 'info', message: '回合开始',
				}))
			}
		} else if (event.type === 'step/start') {
			session.turn = event.data?.turn ?? session.turn
			session.step = event.data?.step ?? null
			session.lastCallId = null
			session.lastRequestId = null
			session.stepStartedAt = Number.isFinite(event.time) ? event.time : null
			session.requestHeaderTime = null
			session.pendingTools = {}
			if (!inherited) {
				addProcessRecord(processRecord(sessionId, session, event, {
					stepName: 'step', action: 'started', severity: 'info', message: '步骤开始',
				}))
			}
		} else if (event.type === 'step/end') {
			if (!inherited) {
				addProcessRecord(processRecord(sessionId, session, event, {
					stepName: 'step', action: 'ended', severity: 'info', message: '步骤结束',
				}))
			}
		} else if (event.type === 'request/header') {
			session.requestHeaderTime = Number.isFinite(event.time) ? event.time : null
			if (!inherited) {
				addProcessRecord(processRecord(sessionId, session, event, {
					stepName: 'model', action: 'request_ready', severity: 'info',
					message: `模型请求已准备：${session.route?.provider ?? '未知提供方'}/${session.route?.model ?? '未知模型'}`,
				}))
			}
		} else if (event.type === 'assistant/message' || event.type === 'assistant/attempt') {
			recordModelCall(sessionId, session, event, inherited, !live)
		} else if (event.type === 'llm/retry') {
			if (!inherited) {
				const failure = event.data?.failure ?? null
				addProcessRecord(processRecord(sessionId, session, event, {
					stepName: 'retry', action: 'scheduled', severity: 'warn',
					code: failure?.code ?? 'MODEL_RETRY',
					message: failure?.message ?? '模型调用将重试',
					requestId: failure?.requestId ?? null,
					context: {
						retry: event.data?.retry ?? null,
						maxRetries: event.data?.maxRetries ?? null,
						delayMs: event.data?.delayMs ?? null,
						httpStatus: failure?.status ?? null,
					},
				}))
			}
		} else if (event.type === 'tool/call') {
			const callId = typeof event.data?.callId === 'string' ? event.data.callId : null
			const name = typeof event.data?.name === 'string' ? sanitizeText(event.data.name, 120) : 'tool'
			if (callId) session.pendingTools[callId] = { name, turn: session.turn, step: session.step, eventSeq: event.seq }
			if (!inherited) {
				addProcessRecord(processRecord(sessionId, session, event, {
					stepName: 'tool', action: 'started', severity: 'info', message: `工具开始：${name}`,
					context: { toolName: name, toolCallId: callId },
				}))
			}
		} else if (event.type === 'tool/result') {
			const callId = event.data?.message?.toolCallId ?? null
			const known = callId && session.pendingTools[callId] ? session.pendingTools[callId] : null
			if (callId) delete session.pendingTools[callId]
			const name = known?.name ?? 'tool'
			const failure = event.data?.error ?? null
			const isError = event.data?.message?.isError === true || failure !== null
			if (!inherited) {
				addProcessRecord(processRecord(sessionId, session, event, {
					stepName: 'tool', action: isError ? 'failed' : 'completed',
					severity: isError ? 'error' : 'info',
					code: failure?.code ?? failure?.name ?? (isError ? 'TOOL_RESULT_ERROR' : null),
					message: isError ? failure?.reason ?? failure?.name ?? '工具返回错误' : `工具完成：${name}`,
					context: { toolName: name, toolCallId: callId },
				}))
			}
		} else if (event.type === 'turn/end') {
			const reason = event.data?.reason ?? null
			const kind = reason?.kind ?? 'unknown'
			const failure = reason?.error ?? null
			session.latestTurnStatus = kind
			if (!inherited) {
				addProcessRecord(processRecord(sessionId, session, event, {
					stepName: 'turn', action: 'ended',
					severity: kind === 'completed' ? 'info' : kind === 'error' || kind === 'interrupted' ? 'error' : 'warn',
					code: failure?.code ?? (kind !== 'completed' ? `TURN_${String(kind).toUpperCase()}` : null),
					message: kind === 'completed' ? '回合完成' : failure?.message ?? `回合结束：${kind}${reason?.reason?.kind ? `（${sanitizeText(reason.reason.kind, 80)}）` : ''}`,
					requestId: failure?.requestId ?? null,
					context: {
						reasonKind: kind,
						cancelCause: reason?.reason?.kind ?? null,
						httpStatus: failure?.status ?? null,
					},
				}))
				session.pendingTools = {}
				session.lastCallId = null
				session.lastRequestId = null
				session.route = null
			}
		}
		session.processedSeq = event.seq
		session.updatedAt = new Date(now()).toISOString()
		touchSession(sessionId)
		return true
	}
	function ingestEvents(sessionId, events, { inheritedEventCount = 0, live = false } = {}) {
		syncExternal()
		return runBatch(() => {
			const session = sessionState(sessionId)
			session.inheritedEventCount = Math.max(session.inheritedEventCount, inheritedEventCount)
			let changed = false
			for (const event of [...(events ?? [])].sort((a, b) => a.seq - b.seq)) {
				if (ingest(sessionId, event, inheritedEventCount, live)) changed = true
			}
			return changed
		})
	}
	function ingestEvent(sessionId, event, { inheritedEventCount = 0, live = false } = {}) {
		syncExternal()
		return runBatch(() => ingest(sessionId, event, inheritedEventCount, live))
	}
	function recordAuxiliaryCall({
		sessionId, purpose = null, provider = null, model = null, startedAt, endedAt,
		usage = null, status = 'succeeded', requestId = null, failure = null, finishKind = null,
	}) {
		syncExternal()
		return runBatch(() => {
			const startMs = Number.isFinite(startedAt) ? startedAt : now()
			const endMs = Number.isFinite(endedAt) ? Math.max(startMs, endedAt) : Math.max(startMs, now())
			const normalizedSession = typeof sessionId === 'string' && sessionId.trim() !== '' ? sessionId : 'auxiliary'
			const callId = `stream:${randomUUID()}`
			const processedSeq = state.sessions[normalizedSession]?.processedSeq
			const afterSeq = Number.isInteger(processedSeq) && processedSeq >= 0 ? processedSeq : null
			const fxConfig = currentFxConfig()
			const normalizedUsage = usageOf(usage)
			const priced = priceCall(priceBook, fxConfig, {
				provider, model, timeMs: startMs, startTimeMs: startMs, endTimeMs: endMs, usage: normalizedUsage,
				bookStale: bookIsStale(),
				sourceConfigured: pricingConfig.configured,
			})
			addLocalCall({
				callId,
				sessionId: normalizedSession,
				requestId,
				seq: null,
				eventType: 'llm/stream',
				epochMs: startMs,
				time: new Date(startMs).toISOString(),
				startedAt: startMs,
				endedAt: endMs,
				durationMs: endMs - startMs,
				turn: null,
				step: null,
				provider,
				model,
				purpose,
				afterSeq,
				status,
				usage: normalizedUsage,
				...priced,
			})
			const failed = status !== 'succeeded'
			if (purpose !== null || normalizedSession === 'auxiliary') {
				addProcessRecord({
					id: `${callId}:process`,
					time: new Date(endMs).toISOString(),
					epochMs: endMs,
					sessionId: normalizedSession,
					requestId: requestId ?? callId,
					callId,
					turn: null,
					step: null,
					model,
					provider,
					stepName: purpose ?? 'auxiliary',
					action: status === 'succeeded' ? 'completed' : status,
					severity: status === 'failed' ? 'error' : failed ? 'warn' : 'info',
					code: failure?.code ?? (failed ? `MODEL_${String(status).toUpperCase()}` : null),
					message: failed ? failure?.message ?? `模型调用状态：${status}` : '辅助模型调用完成',
					context: {
						eventSeq: null,
						eventType: 'llm/stream',
						purpose,
						finishKind,
						httpStatus: failure?.status ?? null,
						usageReported: normalizedUsage !== null,
						durationMs: endMs - startMs,
					},
				})
			}
			if (priceBook === null && pricingConfig.error === null && now() - lastRefreshAttemptAt >= 5 * 60 * 1000) {
				lastRefreshAttemptAt = now()
				void refreshPrices().catch(() => {})
			}
			return callId
		})
	}
	function summary(sessionId) {
		syncExternal()
		ensurePricingState()
		const stats = statsBySession.get(sessionId)
		const archived = state.archived?.calls?.[sessionId]
		let totalCalls = stats?.totalCalls ?? 0
		let pricedCount = stats?.pricedCount ?? 0
		let pendingCount = stats?.pendingCount ?? 0
		let unbillableCount = stats?.unbillableCount ?? 0
		let amount = stats?.amount ?? 0n
		if (archived !== undefined && archived !== null) {
			totalCalls += archived.totalCalls ?? 0
			pricedCount += archived.pricedCount ?? 0
			pendingCount += archived.pendingCount ?? 0
			unbillableCount += archived.unbillableCount ?? 0
			amount += BigInt(archived.amountNanos ?? '0')
		}
		const session = state.sessions[sessionId] ?? state.archived?.sessions?.[sessionId] ?? null
		const errorCount = (errorIdsBySession.get(sessionId)?.size ?? 0) + (state.archived?.errors?.[sessionId] ?? 0)
		return {
			sessionId,
			currency: 'CNY',
			amountNanos: amount.toString(),
			amountCNY: formatCurrency2(amount),
			totalCalls,
			pricedCount,
			pendingCount,
			unbillableCount,
			incomplete: pendingCount + unbillableCount > 0,
			errorCount,
			latestTurn: session?.turn ?? null,
			latestTurnStatus: session?.latestTurnStatus ?? null,
			priceBook: priceBook ? {
				currency: priceBook.pricing.currency,
				fetchedAt: priceBook.pricing.source?.fetchedAt ?? priceBook.refreshedAt ?? null,
				sourceUrl: priceBook.pricing.source?.url ?? null,
				sourceSha256: priceBook.pricing.source?.sha256 ?? null,
				stale: bookIsStale(),
			} : null,
			priceBookError,
			updatedAt: state.updatedAt,
		}
	}
	function collectErrorMatches({ sessionId, severity = 'problem', step = '', model = '', from = null, to = null } = {}) {
		const wanted = severity === 'problem' || severity === undefined || severity === null
			? new Set(['warn', 'error']) : severity === 'all' ? null : new Set([severity])
		const stepText = String(step ?? '').trim().toLowerCase()
		const modelText = String(model ?? '').trim().toLowerCase()
		const fromMs = from ? Date.parse(from) : null
		const toMs = to ? Date.parse(to) : null
		let ids
		if (wanted === null) {
			if (sessionId) ids = new Set([...(errorIdsBySession.get(sessionId) ?? []), ...(infoIdsBySession.get(sessionId) ?? [])])
			else ids = new Set([...problemIds, ...infoIds])
		} else if (wanted.size === 1 && wanted.has('info')) {
			ids = sessionId ? new Set(infoIdsBySession.get(sessionId) ?? []) : new Set(infoIds)
		} else {
			ids = sessionId ? new Set(errorIdsBySession.get(sessionId) ?? []) : new Set(problemIds)
		}
		const matches = []
		for (const id of ids) {
			const record = processById.get(id)
			if (record === undefined) continue
			if (sessionId && record.sessionId !== sessionId) continue
			if (wanted !== null && !wanted.has(record.severity)) continue
			if (stepText && !String(record.stepName).toLowerCase().includes(stepText)) continue
			if (modelText && !String(record.model ?? '').toLowerCase().includes(modelText)) continue
			if (fromMs !== null && Number.isFinite(fromMs) && record.epochMs < fromMs) continue
			if (toMs !== null && Number.isFinite(toMs) && record.epochMs > toMs) continue
			matches.push(record)
		}
		return matches
	}
	function compareErrorRecords(left, right) {
		return (right.epochMs ?? 0) - (left.epochMs ?? 0)
			|| ((right.context?.eventSeq ?? -1) - (left.context?.eventSeq ?? -1))
			|| String(right.id ?? '').localeCompare(String(left.id ?? ''))
	}
	function selectTopErrors(matches, limit, offset) {
		const total = matches.length
		const skip = Number.isInteger(offset) && offset > 0 ? offset : 0
		const take = Number.isFinite(limit) && limit >= 0 ? Math.floor(limit) : total
		if (take === 0) return { total, items: [] }
		if (total <= skip + take || total <= 1000) {
			matches.sort(compareErrorRecords)
			return { total, items: matches.slice(skip, skip + take) }
		}
		const k = skip + take
		const heap = []
		const worse = (left, right) => compareErrorRecords(left, right) > 0
		for (const record of matches) {
			if (heap.length < k) {
				heap.push(record)
				let index = heap.length - 1
				while (index > 0) {
					const parent = (index - 1) >> 1
					if (!worse(heap[index], heap[parent])) break
					const swap = heap[index]
					heap[index] = heap[parent]
					heap[parent] = swap
					index = parent
				}
			} else if (compareErrorRecords(record, heap[0]) < 0) {
				heap[0] = record
				let index = 0
				for (;;) {
					const left = index * 2 + 1
					const right = left + 1
					let worst = index
					if (left < heap.length && worse(heap[left], heap[worst])) worst = left
					if (right < heap.length && worse(heap[right], heap[worst])) worst = right
					if (worst === index) break
					const swap = heap[index]
					heap[index] = heap[worst]
					heap[worst] = swap
					index = worst
				}
			}
		}
		heap.sort(compareErrorRecords)
		return { total, items: heap.slice(skip, skip + take) }
	}
	function filterErrors(filters = {}) {
		syncExternal()
		return collectErrorMatches(filters).sort(compareErrorRecords)
	}
	function queryErrors(filters = {}, { limit = Number.POSITIVE_INFINITY, offset = 0 } = {}) {
		syncExternal()
		return selectTopErrors(collectErrorMatches(filters), limit, offset)
	}
	function errorsCsv(filters = {}) {
		const rows = filterErrors(filters)
		const headers = ['时间', '会话标识', '请求标识', '调用标识', '轮次', '步骤', '模型', '提供方', '事件', '级别', '错误代码', '错误信息', '上下文']
		const escape = (value) => {
			let text = value === null || value === undefined ? '' : String(value)
			// Neutralize spreadsheet formula cells; Excel/Sheets execute text
			// beginning with these prefixes unless it is forced to a string.
			if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
			return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
		}
		const lines = [headers.join(',')]
		for (const row of rows) {
			lines.push([
				row.time, row.sessionId, row.requestId ?? '', row.callId ?? '', row.turn ?? '', row.stepName,
				row.model ?? '', row.provider ?? '', row.action, row.severity, row.code ?? '', row.message,
				JSON.stringify(row.context ?? {}),
			].map(escape).join(','))
		}
		return `\uFEFF${lines.join('\r\n')}\r\n`
	}

	// Load the snapshot, replay unconsumed WAL, then compact legacy ledgers once
	// if they exceed the configured retention policy.
	const initial = loadSnapshotFile(ledgerFile)
	installState(initial.state)
	lastSeq = new Map(Object.entries(initial.checkpoints))
	try {
		knownSnapshot = snapshotSignature(statSync(ledgerFile))
	} catch (error) {
		if (error?.code !== 'ENOENT') throw error
		knownSnapshot = null
	}
	hasSnapshot = knownSnapshot !== null
	migrationBackupEligible = hasSnapshot
	syncWalFiles()
	trimOwnWal()
	if (hasRetentionWork()) {
		try {
			snapshotNow({ reason: 'startup-maintenance', waitMs: 1500, maintenance: true })
		} catch {
			/* keep the WAL and in-memory state; a later snapshot retries compaction */
		}
	}

	return {
		ledgerFile,
		bookFile,
		configFile,
		get state() { return state },
		refreshPrices,
		refreshPricesIfStale,
		maintainPricing,
		repricePending,
		ingestEvents,
		ingestEvent,
		recordAuxiliaryCall,
		summary,
		queryErrors,
		filterErrors,
		errorsCsv,
		persist,
		syncFromDisk: syncExternal,
		close,
		get priceBook() { return priceBook },
		get priceBookError() { return priceBookError },
	}
}
