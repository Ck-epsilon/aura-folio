import { renderIndex } from './index-view.js'

export const FAVILLA_INSTRUCTIONS = `## Favilla memory (.favilla/)

Favilla keeps settled conclusions from earlier sessions as self-contained Markdown facts: one fact per file under \`.favilla/\` in this workspace. The separate Favilla index section (when facts exist) lists only each fact's name and one-line hook; full facts are not preloaded.

Record a conclusion with \`favilla_add\` when it is settled: the user confirms a decision or preference, corrects an earlier conclusion, or a root cause, command, version, reference, or stable project fact is verified. Check the Favilla index and existing hooks first; if the same fact already exists, update it with \`favilla_update\` instead of creating a duplicate. Use \`favilla_retire\` when a fact is wrong or obsolete. Never record secrets (record only where or how to retrieve one), single-session transient state, or facts the repository already records (code structure, git history, AGENTS.md/CLAUDE.md).

Write each fact self-contained and searchable: name the system, repository, command, version, error text, or path; avoid pronouns; keep terms a future session would search for. \`description\` is the index hook — a one-line "should I read this?" signal with distinguishing topic words and when it applies, not the full conclusion. Put the conclusion first; add root cause, fix, or steps in a later detail section when useful.

When a hook looks relevant, read the fact in full with \`favilla_read\` (or the native read tool). \`favilla_read\` reports the file's last-modified time and flags facts older than 30 days; memory is a time-point observation, not live state, so re-check when it matters. Follow relevant \`[[slug]]\` links inside a fact, transitively when they could matter — links are soft "see also" pointers with no fixed hop limit. If the index is not enough, use the native \`session_search\` or \`session_event_search\` tools when available to recall the original session context.`

function cwdOfSession(session) {
  const cwd = session?.header?.cwd
  return typeof cwd === 'string' && cwd.trim() ? cwd : undefined
}

/** Static write-hygiene guidance; only injected into sessions that have a workspace. */
export function instructionsText(context) {
  return cwdOfSession(context?.session) ? FAVILLA_INSTRUCTIONS : ''
}

/** Dynamic thin index; first render already reflects the files on disk. */
export function indexText(context, { budget } = {}) {
  const cwd = cwdOfSession(context?.session)
  if (!cwd) return ''
  try {
    return renderIndex(cwd, { budget })
  } catch {
    return ''
  }
}
