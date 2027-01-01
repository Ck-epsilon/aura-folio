// Extract a bounded, read-only recent dialogue window from DSH's derived
// messages. Alignment uses the current session as background for the user's
// draft, but never appends to it: this module only projects messages that
// already exist when the alignment starts.

export const SESSION_CONTEXT_LIMITS = Object.freeze({
  maxMessages: 8,
  maxUserChars: 4000,
  maxAssistantChars: 6000,
  maxTotalChars: 16000,
})

const DIALOGUE_SOURCE_KINDS = new Set([
  'user', 'user-question-reply', 'im', 'agent-message', 'team-message', 'goal', 'schedule', 'webhook',
])
const REMINDER_BLOCK = /^<system-reminder(?:\s[^>]*)?>[\s\S]*<\/system-reminder>$/i

function clipText(text, maxChars) {
  const chars = Array.from(String(text ?? ''))
  if (chars.length <= maxChars) return chars.join('')
  const head = Math.max(1, Math.floor(maxChars * 0.7))
  const tail = Math.max(1, maxChars - head - 1)
  return `${chars.slice(0, head).join('')}…${chars.slice(-tail).join('')}`
}

function textBlocks(message) {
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

function isDialogueUser(message) {
  const kind = message?.source?.kind
  return kind === undefined || DIALOGUE_SOURCE_KINDS.has(kind)
}

/**
 * Keep only visible user/assistant text from the most recent messages. System
 * prompts, tool traffic, runtime-injected context, reminders and older turns
 * never enter the alignment context.
 */
export function extractSessionContext(messages) {
  const dialogue = []
  for (const message of Array.isArray(messages) ? messages : []) {
    if (message?.role === 'user') {
      if (!isDialogueUser(message)) continue
      const text = textBlocks(message)
      if (text) dialogue.push({ role: 'user', text })
    } else if (message?.role === 'assistant') {
      const text = textBlocks(message)
      if (text) dialogue.push({ role: 'assistant', text })
    }
  }
  if (dialogue.length === 0) return { messages: [], truncated: false }

  const windowed = dialogue.slice(-SESSION_CONTEXT_LIMITS.maxMessages)
  let truncated = windowed.length < dialogue.length
  const items = windowed.map((message) => {
    const limit = message.role === 'user'
      ? SESSION_CONTEXT_LIMITS.maxUserChars
      : SESSION_CONTEXT_LIMITS.maxAssistantChars
    const text = clipText(message.text, limit)
    if (text !== message.text) truncated = true
    return { role: message.role, text }
  })

  const totalChars = () => items.reduce((sum, item) => sum + item.text.length, 0)
  while (items.length > 1 && totalChars() > SESSION_CONTEXT_LIMITS.maxTotalChars) {
    items.shift()
    truncated = true
  }
  return { messages: items, truncated }
}
