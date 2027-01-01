import assert from 'node:assert/strict'
import { test } from 'node:test'

import { SESSION_CONTEXT_LIMITS, extractSessionContext } from '../session-context.js'

const text = (value) => [{ type: 'text', text: value }]

test('extracts only visible user/assistant dialogue and skips injected or tool traffic', () => {
  const messages = [
    { role: 'system', content: text('SYSTEM_PROMPT_SHOULD_NOT_LEAK') },
    { role: 'user', source: { kind: 'runtime-context' }, content: text('RUNTIME_CONTEXT_SHOULD_NOT_LEAK') },
    { role: 'user', source: { kind: 'user' }, content: text('我们刚才在修 Folio 桌面应用的开屏动画。') },
    { role: 'assistant', content: [...text('先检查启动时序。'), { type: 'tool-call', name: 'read' }] },
    { role: 'tool', content: text('TOOL_RESULT_SHOULD_NOT_LEAK') },
    { role: 'assistant', content: text('<system-reminder>内部提醒</system-reminder>') },
    { role: 'user', source: { kind: 'user' }, content: text('<system-reminder>内部提醒</system-reminder>') },
    { role: 'user', source: { kind: 'user-question-reply' }, content: text('三处都改好了吗？') },
    { role: 'assistant', content: text('已改好：时机、尺寸、卡冈图雅抠图。') },
  ]
  assert.deepEqual(extractSessionContext(messages), {
    messages: [
      { role: 'user', text: '我们刚才在修 Folio 桌面应用的开屏动画。' },
      { role: 'assistant', text: '先检查启动时序。' },
      { role: 'user', text: '三处都改好了吗？' },
      { role: 'assistant', text: '已改好：时机、尺寸、卡冈图雅抠图。' },
    ],
    truncated: false,
  })
})

test('returns an empty window when there is no visible dialogue', () => {
  assert.deepEqual(extractSessionContext(null), { messages: [], truncated: false })
  assert.deepEqual(extractSessionContext([
    { role: 'system', content: text('system') },
    { role: 'user', source: { kind: 'runtime-context' }, content: text('runtime') },
    { role: 'tool', content: text('tool') },
  ]), { messages: [], truncated: false })
})

test('keeps only the most recent bounded messages', () => {
  const messages = []
  for (let index = 0; index < SESSION_CONTEXT_LIMITS.maxMessages + 3; index += 1) {
    messages.push({
      role: index % 2 === 0 ? 'user' : 'assistant',
      ...(index % 2 === 0 ? { source: { kind: 'user' } } : {}),
      content: text(`消息 ${index}`),
    })
  }
  const result = extractSessionContext(messages)
  assert.equal(result.truncated, true)
  assert.equal(result.messages.length, SESSION_CONTEXT_LIMITS.maxMessages)
  assert.match(result.messages[0].text, /消息 3$/)
  assert.match(result.messages.at(-1).text, new RegExp(`消息 ${SESSION_CONTEXT_LIMITS.maxMessages + 2}$`))
})

test('clips individual messages and drops the oldest until the total budget fits', () => {
  const messages = []
  for (let index = 0; index < 8; index += 1) {
    messages.push({
      role: index % 2 === 0 ? 'user' : 'assistant',
      ...(index % 2 === 0 ? { source: { kind: 'user' } } : {}),
      content: text(`${index}:` + '字'.repeat(3000)),
    })
  }
  const result = extractSessionContext(messages)
  assert.equal(result.truncated, true)
  assert.ok(result.messages.length < 8)
  const total = result.messages.reduce((sum, message) => sum + message.text.length, 0)
  assert.ok(total <= SESSION_CONTEXT_LIMITS.maxTotalChars)
  assert.match(result.messages.at(-1).text, /^7:/)
  for (const message of result.messages) {
    const limit = message.role === 'user'
      ? SESSION_CONTEXT_LIMITS.maxUserChars
      : SESSION_CONTEXT_LIMITS.maxAssistantChars
    assert.ok(message.text.length <= limit)
  }
})

test('a single oversized message is clipped to its role limit and marked truncated', () => {
  const result = extractSessionContext([
    { role: 'user', source: { kind: 'user' }, content: text('问'.repeat(SESSION_CONTEXT_LIMITS.maxUserChars + 50)) },
    { role: 'assistant', content: text('答'.repeat(SESSION_CONTEXT_LIMITS.maxAssistantChars + 50)) },
  ])
  assert.equal(result.truncated, true)
  assert.ok(Array.from(result.messages[0].text).length <= SESSION_CONTEXT_LIMITS.maxUserChars)
  assert.ok(Array.from(result.messages[1].text).length <= SESSION_CONTEXT_LIMITS.maxAssistantChars)
  assert.match(result.messages[0].text, /…/)
  assert.match(result.messages[1].text, /…/)
})
