// Extract only the previous assistant body text from DSH's derived messages.
// Prefill is deliberately scoped to the last assistant reply of the latest
// completed exchange: no user message, no full history, no compaction
// checkpoint, no workspace notes, no images.

import { createHash } from 'node:crypto'

export const PREFILL_LIMITS = Object.freeze({
  maxAssistantChars: 6000,
  maxSuggestionChars: 240,
  maxSuggestions: 2,
})

const DIALOGUE_SOURCE_KINDS = new Set([
  'user', 'user-question-reply', 'im', 'agent-message', 'team-message', 'goal', 'schedule', 'webhook',
])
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

export function clipText(text, maxChars) {
  const chars = Array.from(String(text ?? ''))
  if (chars.length <= maxChars) return chars.join('')
  const head = Math.max(1, Math.floor(maxChars * 0.7))
  const tail = Math.max(1, maxChars - head - 1)
  return `${chars.slice(0, head).join('')}…${chars.slice(-tail).join('')}`
}

/** Keep the last completed exchange's assistant body text only. */
export function extractLastReply(messages) {
  let current = null
  for (const message of Array.isArray(messages) ? messages : []) {
    if (message?.role === 'user') {
      const sourceKind = message.source?.kind
      const dialogue = sourceKind === undefined || DIALOGUE_SOURCE_KINDS.has(sourceKind)
      if (!dialogue) continue
      current = { assistantText: '' }
    } else if (message?.role === 'assistant' && current) {
      const text = textBlocks(message)
      if (text) current.assistantText = text
    }
  }
  if (!current || !current.assistantText) return null
  return current
}

export function turnFingerprint(sessionId, reply) {
  return createHash('sha256')
    .update(`${sessionId}\u0000${reply.assistantText}`)
    .digest('hex')
    .slice(0, 16)
}
