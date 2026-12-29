// Extract only the latest completed user/assistant exchange from DSH's derived
// messages. Prefill is deliberately scoped to the last turn: no full history,
// no compaction checkpoint, no workspace notes, no images.

import { createHash } from 'node:crypto'

export const PREFILL_LIMITS = Object.freeze({
  maxUserChars: 3000,
  maxAssistantChars: 6000,
  maxSuggestionChars: 240,
})

const DIALOGUE_SOURCE_KINDS = new Set([
  'user', 'user-question-reply', 'im', 'agent-message', 'team-message', 'goal', 'schedule', 'webhook',
])
const REMINDER_BLOCK = /^<system-reminder(?:\s[^>]*)?>[\s\S]*<\/system-reminder>$/i

function textBlocks(message) {
  const content = Array.isArray(message?.content) ? message.content : []
  const parts = []
  for (const block of content) {
    if (block?.type === 'text' && typeof block.text === 'string' && block.text.trim()) {
      parts.push(block.text.trim())
    }
  }
  return parts.join('\n')
}

function userTextBlocks(message) {
  const content = Array.isArray(message?.content) ? message.content : []
  const parts = []
  for (const block of content) {
    if (block?.type !== 'text' || typeof block.text !== 'string') continue
    const text = block.text.trim()
    if (!text || REMINDER_BLOCK.test(text)) continue
    parts.push(text)
  }
  return parts.join('\n')
}

export function clipText(text, maxChars) {
  const chars = Array.from(String(text ?? ''))
  if (chars.length <= maxChars) return chars.join('')
  const head = Math.max(1, Math.floor(maxChars * 0.7))
  const tail = Math.max(1, maxChars - head - 1)
  return `${chars.slice(0, head).join('')}…${chars.slice(-tail).join('')}`
}

/** Keep the last user/assistant turn only when both sides have visible text. */
export function extractLastTurn(messages) {
  let current = null
  for (const message of Array.isArray(messages) ? messages : []) {
    if (message?.role === 'user') {
      const sourceKind = message.source?.kind
      const dialogue = sourceKind === undefined || DIALOGUE_SOURCE_KINDS.has(sourceKind)
      if (!dialogue) continue
      current = { userText: userTextBlocks(message), assistantText: '' }
    } else if (message?.role === 'assistant' && current) {
      const text = textBlocks(message)
      if (text) current.assistantText = text
    }
  }
  if (!current || !current.userText || !current.assistantText) return null
  return current
}

export function turnFingerprint(sessionId, turn) {
  return createHash('sha256')
    .update(`${sessionId}\u0000${turn.userText}\u0000${turn.assistantText}`)
    .digest('hex')
    .slice(0, 16)
}
