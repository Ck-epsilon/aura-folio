import { stat as hostStat } from 'node:fs/promises'
import { DAY_MS, STALE_AFTER_DAYS, STORE_DIR } from './constants.js'
import { fail, favillaError } from './errors.js'
import {
  assertSlug,
  assertType,
  deriveLinks,
  normalizeBody,
  normalizeDescription,
  parseFact,
  serializeFact,
} from './frontmatter.js'

const MAX_TRACKED_SESSIONS = 256

function isAbort(error) {
  return (
    error?.name === 'AbortError'
    || error?.code === 'ABORTED'
    || error?.code === 'ABORTED_BEFORE_DISPATCH'
    || error?.code === 'FS_ABORTED'
  )
}

function mapFsError(error, action) {
  if (isAbort(error)) return error
  switch (error?.code) {
    case 'FS_NOT_OBSERVED':
      return favillaError('FAVILLA_EXISTS', `${action}: a fact with this name already exists; use favilla_update instead`)
    case 'FS_STALE_VERSION':
      return favillaError('FAVILLA_STALE', `${action}: the fact changed before the write; re-read it and retry`)
    case 'FS_NOT_FOUND':
    case 'ENOENT':
      return favillaError('FAVILLA_NOT_FOUND', `${action}: the fact does not exist`)
    default:
      if (error?.name === 'HarnessError' || error?.name === 'FsError') return error
      if (typeof error?.code === 'string' && error.code.startsWith('FS_')) return error
      return favillaError('FAVILLA_IO', `${action} failed: ${error?.message ?? String(error)}`)
  }
}

/**
 * Workspace fact store. All content I/O goes through ctx.fs; the host mtime
 * is read only for the staleness hint.
 */
export function createFactsStore({
  fs,
  now = () => Date.now(),
  staleAfterDays = STALE_AFTER_DAYS,
  sandboxPolicy,
} = {}) {
  if (!fs) throw new TypeError('favilla store requires ctx.fs')
  if (fs.sandboxMode !== undefined && sandboxPolicy === undefined) {
    throw new TypeError('favilla: the mounted filesystem confines but ctx.sandboxPolicy is missing')
  }
  const readVersions = new Map()

  function currentDate() {
    const value = now()
    const date = value instanceof Date ? value : new Date(value)
    if (!Number.isFinite(date.getTime())) {
      throw new TypeError('favilla clock returned an invalid date')
    }
    return date
  }

  function currentIso() {
    return currentDate().toISOString()
  }

  function policyFor(session, parentToken) {
    if (sandboxPolicy === undefined) return undefined
    const request = {}
    if (session !== undefined) request.session = session
    if (parentToken !== undefined) request.parent = parentToken
    return sandboxPolicy.resolve(request)
  }

  async function fsCall(action, run) {
    try {
      return await run()
    } catch (error) {
      throw mapFsError(error, action)
    }
  }

  async function resolveFile(cwd, name, signal) {
    if (typeof cwd !== 'string' || !cwd.trim()) {
      fail('FAVILLA_NO_WORKSPACE', 'the current session has no workspace directory')
    }
    const slug = assertSlug(name)
    const relPath = `${STORE_DIR}/${slug}.md`

    const cwdTarget = await fsCall('resolve workspace', () => fs.resolve(cwd, { signal }))
    const rootTarget = await fsCall('resolve fact directory', () => fs.resolve(STORE_DIR, { cwd, signal }))
    if (typeof fs.contains === 'function' && !fs.contains(cwdTarget, rootTarget)) {
      fail('FAVILLA_OUTSIDE_WORKSPACE', 'the .favilla directory is outside the workspace')
    }
    const rootInfo = await fsCall('inspect fact directory', () => fs.lstat(STORE_DIR, { cwd }, signal))
    if (rootInfo !== undefined && rootInfo.type !== 'directory') {
      fail('FAVILLA_NOT_REGULAR_FILE', '.favilla must be a real directory')
    }

    const target = await fsCall('resolve fact', () => fs.resolve(relPath, { cwd, signal }))
    if (typeof fs.contains === 'function' && !fs.contains(rootTarget, target)) {
      fail('FAVILLA_OUTSIDE_WORKSPACE', 'the fact target is outside .favilla')
    }
    const entryInfo = await fsCall('inspect fact', () => fs.lstat(relPath, { cwd }, signal))
    if (entryInfo !== undefined && entryInfo.type !== 'file') {
      fail('FAVILLA_NOT_REGULAR_FILE', `.favilla/${slug}.md must be a regular file`)
    }
    return { slug, relPath, target }
  }

  async function add({ cwd, sessionId, session, parentToken, signal, input }) {
    const fields = input ?? {}
    const name = assertSlug(fields.name)
    const description = normalizeDescription(fields.description)
    const type = assertType(fields.type)
    const body = normalizeBody(fields.content)
    const links = deriveLinks(body, fields.links)
    const { target, relPath } = await resolveFile(cwd, name, signal)

    const timestamp = currentIso()
    const meta = { name, description, type, created: timestamp, modified: timestamp, links }
    if (typeof sessionId === 'string' && sessionId.trim()) {
      meta.source_session = sessionId.trim()
    }
    const content = serializeFact(meta, body)
    const policy = policyFor(session, parentToken)
    await fsCall('create fact', () => fs.writeText(
      target,
      content,
      { kind: 'createIfAbsent' },
      signal,
      policy,
    ))
    return { name, path: relPath, created: timestamp, modified: timestamp }
  }

  async function update({ cwd, session, parentToken, signal, name, changes }) {
    const slug = assertSlug(name)
    const patch = changes ?? {}
    const keys = ['description', 'type', 'content', 'links'].filter((key) => patch[key] !== undefined)
    if (keys.length === 0) {
      fail('FAVILLA_INVALID_INPUT', 'update needs at least one of description, type, content, or links')
    }
    const nextDescription = patch.description !== undefined
      ? normalizeDescription(patch.description)
      : undefined
    const nextType = patch.type !== undefined ? assertType(patch.type) : undefined
    const nextBody = patch.content !== undefined ? normalizeBody(patch.content) : undefined
    if (patch.links !== undefined) {
      if (!Array.isArray(patch.links)) {
        fail('FAVILLA_INVALID_INPUT', 'links must be an array of slugs')
      }
      for (const item of patch.links) assertSlug(item, 'links entry')
    }

    const { target, relPath } = await resolveFile(cwd, slug, signal)
    const info = await fsCall('inspect fact', () => fs.stat(target, signal))
    if (info === undefined) {
      fail('FAVILLA_NOT_FOUND', `fact "${slug}" does not exist; use favilla_add to create it`)
    }
    if (info.type !== 'file') {
      fail('FAVILLA_NOT_REGULAR_FILE', `.favilla/${slug}.md must be a regular file`)
    }
    const raw = await fsCall('read fact', () => fs.readText(target, signal))
    const parsed = parseFact(raw, { expectedName: slug })
    const body = nextBody ?? parsed.body
    let links
    if (patch.links !== undefined) links = deriveLinks(body, patch.links)
    else if (patch.content !== undefined) links = deriveLinks(body)
    else links = deriveLinks(body, parsed.meta.links)

    const modified = currentIso()
    const meta = {
      ...parsed.meta,
      description: nextDescription ?? parsed.meta.description,
      type: nextType ?? parsed.meta.type,
      modified,
      links,
    }
    const content = serializeFact(meta, body)
    const policy = policyFor(session, parentToken)
    await fsCall('update fact', () => fs.writeText(
      target,
      content,
      { kind: 'replaceIfVersion', version: info.version },
      signal,
      policy,
    ))
    return { name: slug, path: relPath, modified }
  }

  async function retire({ cwd, session, parentToken, signal, name }) {
    const slug = assertSlug(name)
    const { target, relPath } = await resolveFile(cwd, slug, signal)
    const info = await fsCall('inspect fact', () => fs.stat(target, signal))
    if (info === undefined) {
      fail('FAVILLA_NOT_FOUND', `fact "${slug}" does not exist`)
    }
    if (info.type !== 'file') {
      fail('FAVILLA_NOT_REGULAR_FILE', `.favilla/${slug}.md must be a regular file`)
    }
    const policy = policyFor(session, parentToken)
    await fsCall('retire fact', () => fs.deleteFile(
      target,
      { version: info.version },
      signal,
      policy,
    ))
    for (const versions of readVersions.values()) versions.delete(slug)
    return { name: slug, path: relPath, retired: true }
  }

  async function read({ cwd, sessionId, signal, name }) {
    const slug = assertSlug(name)
    const { target, relPath } = await resolveFile(cwd, slug, signal)
    const info = await fsCall('inspect fact', () => fs.stat(target, signal))
    if (info === undefined) {
      fail('FAVILLA_NOT_FOUND', `fact "${slug}" does not exist`)
    }
    if (info.type !== 'file') {
      fail('FAVILLA_NOT_REGULAR_FILE', `.favilla/${slug}.md must be a regular file`)
    }
    const raw = await fsCall('read fact', () => fs.readText(target, signal))

    let parseWarning
    try {
      parseFact(raw, { expectedName: slug })
    } catch (error) {
      if (error?.name !== 'HarnessError') throw error
      parseWarning = error.message
    }

    const latest = await fsCall('inspect fact', () => fs.stat(target, signal))
    const version = latest?.version ?? info.version
    let changed = false
    if (typeof sessionId === 'string' && sessionId) {
      let versions = readVersions.get(sessionId)
      if (versions !== undefined) {
        readVersions.delete(sessionId)
      } else {
        versions = new Map()
        while (readVersions.size >= MAX_TRACKED_SESSIONS) {
          const oldest = readVersions.keys().next().value
          if (oldest === undefined) break
          readVersions.delete(oldest)
        }
      }
      readVersions.set(sessionId, versions)
      const previous = versions.get(slug)
      changed = previous !== undefined && previous !== version
      versions.set(slug, version)
    }

    const processPath = typeof fs.processPath === 'function' ? fs.processPath(target) : undefined
    if (typeof processPath !== 'string' || !processPath) {
      fail('FAVILLA_IO', 'the filesystem provider cannot expose a host path for staleness')
    }
    let fileStat
    try {
      fileStat = await hostStat(processPath)
    } catch (error) {
      throw mapFsError(error, 'read fact mtime')
    }

    const ageMs = Math.max(0, currentDate().getTime() - fileStat.mtimeMs)
    const ageDays = Math.floor(ageMs / DAY_MS)
    const stale = ageMs > staleAfterDays * DAY_MS
    const result = {
      name: slug,
      path: relPath,
      content: raw,
      modifiedAt: new Date(fileStat.mtimeMs).toISOString(),
      ageDays,
      stale,
      changed,
    }
    if (parseWarning !== undefined) result.warning = parseWarning
    return result
  }

  return { add, update, retire, read }
}
