import assert from 'node:assert/strict'
import { test } from 'node:test'

import { PREFILL_LIMITS, clipText, extractLastTurn, turnFingerprint } from '../last-turn.js'

const text = (value) => [{ type: 'text', text: value }]

test('extracts only the last completed user/assistant exchange', () => {
  const messages = [
    { role: 'user', source: { kind: 'user' }, content: text('第一问：旧问题') },
    { role: 'assistant', content: text('旧回答') },
    { role: 'user', source: { kind: 'user' }, content: text('最新问题：下一步怎么验证？') },
    { role: 'assistant', content: text('中间过程') },
    { role: 'tool', content: text('工具输出') },
    { role: 'assistant', content: text('最新回答：先在 390px 宽度检查横向溢出。') },
  ]
  assert.deepEqual(extractLastTurn(messages), {
    userText: '最新问题：下一步怎么验证？',
    assistantText: '最新回答：先在 390px 宽度检查横向溢出。',
  })
})

test('ignores injected user-role context and reminder-only blocks but keeps dialogue sources', () => {
  const messages = [
    { role: 'user', source: { kind: 'user' }, content: text('帮我检查设置页面。') },
    { role: 'user', source: { kind: 'runtime-context' }, content: text('运行期注入不应成为用户问题') },
    { role: 'assistant', content: text('我会检查设置页面。') },
    { role: 'user', source: { kind: 'user-question-reply' }, content: text('只检查移动端。') },
    { role: 'assistant', content: [...text('<system-reminder>内部提醒</system-reminder>')] },
    { role: 'assistant', content: text('移动端已检查：390px 无横向溢出。') },
  ]
  assert.deepEqual(extractLastTurn(messages), {
    userText: '只检查移动端。',
    assistantText: '移动端已检查：390px 无横向溢出。',
  })
})

test('does not fall back when the latest user message has no assistant answer', () => {
  const messages = [
    { role: 'user', source: { kind: 'user' }, content: text('上一问') },
    { role: 'assistant', content: text('上一答') },
    { role: 'user', source: { kind: 'user' }, content: text('正在进行的新问题') },
  ]
  assert.equal(extractLastTurn(messages), null)
})

test('ignores compaction checkpoints and returns null when there is no complete exchange', () => {
  const messages = [
    { role: 'user', source: { kind: 'compact-checkpoint' }, content: text('很早的摘要') },
    { role: 'assistant', content: text('检查点后的回复') },
    { role: 'user', content: text('进行中的问题') },
  ]
  assert.equal(extractLastTurn(messages), null)
})

test('clips long text for the model prompt and folds the suggestion limit', () => {
  const long = '一'.repeat(20) + '中间内容' + '二'.repeat(20)
  const clipped = clipText(long, 12)
  assert.ok(Array.from(clipped).length <= 12)
  assert.match(clipped, /…/)
  assert.equal(clipText('短文本', 12), '短文本')
  assert.equal(PREFILL_LIMITS.maxSuggestionChars, 240)

  const turn = { userText: '问', assistantText: '答' }
  assert.match(turnFingerprint('session-a', turn), /^[0-9a-f]{16}$/)
  assert.notEqual(turnFingerprint('session-a', turn), turnFingerprint('session-b', turn))
  assert.notEqual(
    turnFingerprint('session-a', turn),
    turnFingerprint('session-a', { userText: '问2', assistantText: '答' }),
  )
})
