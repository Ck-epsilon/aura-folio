import { lstatSync, readdirSync, readFileSync, realpathSync } from 'node:fs'
import path from 'node:path'
import { INDEX_CHAR_BUDGET, STORE_DIR, TYPE_ORDER } from './constants.js'
import { parseFact } from './frontmatter.js'

const HEADING = '## Favilla index (.favilla/)'

function safeName(name) {
  return name.replace(/[^A-Za-z0-9._-]/g, '_')
}

function fitBudget(lines, limit) {
  if (lines.length === 0) return ''
  const full = [HEADING, ...lines].join('\n')
  if (full.length <= limit) return full
  for (let keep = lines.length - 1; keep >= 0; keep -= 1) {
    const omitted = lines.length - keep
    const notice = `(${omitted} more not shown; inspect .favilla/*.md)`
    const candidate = [HEADING, ...lines.slice(0, keep), notice].join('\n')
    if (candidate.length <= limit) return candidate
  }
  return '(Favilla index truncated)'.slice(0, limit)
}

/**
 * Render the thin index synchronously from `<cwd>/.favilla/*.md` frontmatter.
 *
 * The system-prompt section text callback is synchronous, so this read-only
 * view uses the host filesystem directly; all mutations still go through
 * `ctx.fs` with create/version guards. A missing directory means "no facts".
 */
export function renderIndex(cwd, { budget = INDEX_CHAR_BUDGET } = {}) {
  if (typeof cwd !== 'string' || !cwd.trim()) return ''
  const limit = Number.isFinite(budget) && budget > 0
    ? Math.floor(budget)
    : INDEX_CHAR_BUDGET
  const root = path.join(cwd, STORE_DIR)
  const unavailable = (reason) => `(Favilla index unavailable: ${reason})`.slice(0, limit)

  let rootInfo
  try {
    rootInfo = lstatSync(root)
  } catch (error) {
    if (error?.code === 'ENOENT') return ''
    return unavailable(error?.code ?? 'read error')
  }
  if (!rootInfo.isDirectory() || rootInfo.isSymbolicLink()) {
    return unavailable('.favilla is not a real directory')
  }
  try {
    const realCwd = realpathSync(cwd)
    const realRoot = realpathSync(root)
    const fromWorkspace = path.relative(realCwd, realRoot)
    if (
      fromWorkspace === '..'
      || fromWorkspace.startsWith(`..${path.sep}`)
      || path.isAbsolute(fromWorkspace)
    ) {
      return unavailable('.favilla is outside the workspace')
    }
  } catch (error) {
    return unavailable(error?.code ?? 'read error')
  }

  let entries
  try {
    entries = readdirSync(root, { withFileTypes: true })
  } catch (error) {
    return unavailable(error?.code ?? 'read error')
  }

  const facts = []
  const warnings = []
  for (const entry of entries.sort((left, right) => left.name.localeCompare(right.name))) {
    if (!entry.name.endsWith('.md')) continue
    const display = safeName(entry.name)
    if (!entry.isFile()) {
      warnings.push(`- ⚠ .favilla/${display}: not a regular file`)
      continue
    }
    let text
    try {
      text = readFileSync(path.join(root, entry.name), 'utf8')
    } catch (error) {
      if (error?.code === 'ENOENT') continue
      warnings.push(`- ⚠ .favilla/${display}: unreadable`)
      continue
    }
    let meta
    try {
      const parsed = parseFact(text)
      if (`${parsed.meta.name}.md` !== entry.name) throw new Error('file name does not match fact name')
      meta = parsed.meta
    } catch {
      warnings.push(`- ⚠ .favilla/${display}: malformed fact`)
      continue
    }
    facts.push(meta)
  }

  facts.sort((left, right) => (
    (TYPE_ORDER[left.type] ?? Number.MAX_SAFE_INTEGER)
      - (TYPE_ORDER[right.type] ?? Number.MAX_SAFE_INTEGER)
    || Date.parse(right.modified) - Date.parse(left.modified)
    || left.name.localeCompare(right.name)
  ))

  const lines = facts
    .map((meta) => `- [${meta.name}](.favilla/${meta.name}.md) — ${meta.description}`)
    .concat(warnings)
  return fitBudget(lines, limit)
}
