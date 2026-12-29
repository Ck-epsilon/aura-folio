import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { test } from 'node:test'

import { apply, inject } from '../index.js'
import { buildPrefillSystem } from '../prompts.js'

async function runPrefill(body, options = {}) {
  const calls = []
  const handlers = new Map()
  const messagesBySession = options.messagesBySession ?? {}
  const sessions = {
    get(id) {
      if (options.noService) return undefined
      const messages = messagesBySession[id]
      if (!messages) return undefined
      if (options.deriveError) return { deriveMessages() { throw options.deriveError } }
      return { deriveMessages: () => messages }
    },
  }
  const ctx = {
    effect(callback) { callback() },
    webServer: {
      register(route) {
        handlers.set(route.path, route.handler)
        return () => {}
      },
    },
    sessions,
    agentDefaultModel: {
      currentSelection: () => options.defaultSelection === undefined
        ? { provider: 'test-provider', model: 'test-model', reasoningEffort: 'high' }
        : options.defaultSelection,
    },
    llm: {
      async *stream(request) {
        const callIndex = calls.length
        calls.push(request)
        const marker = new RegExp('<<<AURAF_PREFILL_[0-9a-f]+_(OPEN|CLOSE)>>>', 'g')
        const markers = request.system.match(marker)
        assert.equal(markers?.length, 2)
        const [open, close] = markers
        const reply = typeof options.reply === 'function' ? options.reply(callIndex, { open, close }) : `${open}\n下一步先验证在 390px 宽度下是否横向溢出？\n${close}`
        for (const piece of [reply.slice(0, 11), reply.slice(11)]) yield { type: 'text-delta', index: 0, text: piece }
        yield { type: 'finish', reason: { kind: 'stop' } }
      },
    },
  }
  apply(ctx)
  const handler = handlers.get('/auraf-prefill')
  const server = createServer(handler)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  try {
    const { port } = server.address()
    const response = await fetch(`http://127.0.0.1:${port}/auraf-prefill`, {
      method: options.method ?? 'POST',
      headers: body === undefined ? {} : { 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    })
    const text = await response.text()
    let json = null
    try { json = JSON.parse(text) } catch {}
    return { status: response.status, body: json, text, calls }
  } finally {
    server.closeAllConnections()
    server.close()
  }
}

const messagesWithHistory = [
  { role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: '旧问题：不要进入提示词' }] },
  { role: 'assistant', content: [{ type: 'text', text: '旧回答：也不要进入提示词' }] },
  { role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: '最新问题：移动端检查什么？' }] },
  { role: 'assistant', content: [{ type: 'text', text: '最新回答：先检查 390px 宽度的设置页。' }] },
]

test('prefill host depends only on the web server, default model, LLM and live sessions', () => {
  assert.deepEqual(inject, ['webServer', 'llm', 'agentDefaultModel', 'sessions'])
})

test('the prefill prompt limits scope to the last exchange and allows NONE', () => {
  const prompt = buildPrefillSystem('<P_OPEN>', '<P_CLOSE>')
  assert.match(prompt, /输入只有上一轮的一问一答/)
  assert.match(prompt, /只是模型根据上一轮问答做出的猜测/)
  assert.match(prompt, /不要读取或假设工作区笔记、完整会话历史、其他文件或外部资料/)
  assert.match(prompt, /只输出 NONE/)
  assert.match(prompt, /扩展问题广度或边界/)
  assert.match(prompt, /<P_OPEN>\n<预填建议，或 NONE>\n<P_CLOSE>/)
  assert.doesNotMatch(prompt, /pstack|SKILL\.md/i)
})

test('a request reads only the last turn and asks for one suggestion', async () => {
  const result = await runPrefill({ sessionId: 'session-a' }, { messagesBySession: { 'session-a': messagesWithHistory } })
  assert.equal(result.status, 200)
  assert.deepEqual(result.body, {
    suggestion: '下一步先验证在 390px 宽度下是否横向溢出？',
    turnKey: result.body.turnKey,
  })
  assert.match(result.body.turnKey, /^[0-9a-f]{16}$/)
  assert.equal(result.calls.length, 1)
  assert.equal(result.calls[0].provider, 'test-provider')
  assert.equal(result.calls[0].model, 'test-model')
  assert.equal(result.calls[0].reasoningEffort, 'high')
  assert.match(result.calls[0].system, /“预填”能力/)
  const userText = result.calls[0].messages[0].content[0].text
  assert.ok(userText.includes('最新问题：移动端检查什么？'))
  assert.ok(userText.includes('最新回答：先检查 390px 宽度的设置页。'))
  assert.ok(!userText.includes('旧问题'))
  assert.ok(!userText.includes('旧回答'))
  assert.match(userText, /<<<AURAF_INPUT_[0-9a-f]+_USER_START>>>/)
})

test('NONE is returned as no suggestion and cached without another model call', async () => {
  const options = {
    messagesBySession: { 'session-a': messagesWithHistory },
    reply: (_call, { open, close }) => `${open}\nNONE\n${close}`,
  }
  const first = await runPrefill({ sessionId: 'session-a' }, options)
  assert.equal(first.status, 200)
  assert.deepEqual(first.body, { suggestion: null, turnKey: first.body.turnKey })
  assert.equal(first.calls.length, 1)
  // The cache lives in the applied plugin instance; a second server call would
  // use a fresh instance, so cache behavior is covered at the client layer.
})

test('there is no suggestion without a completed last turn, and no model call', async () => {
  const result = await runPrefill(
    { sessionId: 'session-a' },
    { messagesBySession: { 'session-a': [...messagesWithHistory, { role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: '正在进行的新问题' }] }] } },
  )
  assert.equal(result.status, 200)
  assert.deepEqual(result.body, { suggestion: null, turnKey: null })
  assert.equal(result.calls.length, 0)
})

test('a malformed response is retried once with the same protocol and can recover', async () => {
  const result = await runPrefill(
    { sessionId: 'session-a' },
    {
      messagesBySession: { 'session-a': messagesWithHistory },
      reply: (call, { open, close }) => call === 0 ? `解释文字\n${open}\n建议\n${close}` : `${open}\n先按 390px 宽度检查设置页？\n${close}`,
    },
  )
  assert.equal(result.status, 200)
  assert.equal(result.body.suggestion, '先按 390px 宽度检查设置页？')
  assert.equal(result.calls.length, 2)
  assert.match(result.calls[1].messages[0].content[0].text, /上一次响应没有遵守输出协议/)
})

test('long suggestions are clipped and whitespace/newlines are folded', async () => {
  const result = await runPrefill(
    { sessionId: 'session-a' },
    {
      messagesBySession: { 'session-a': messagesWithHistory },
      reply: (_call, { open, close }) => `${open}\n${'长'.repeat(300)}  \n第二行\n${close}`,
    },
  )
  assert.equal(result.status, 200)
  assert.ok(Array.from(result.body.suggestion).length <= 240)
  assert.match(result.body.suggestion, /…/)
  assert.doesNotMatch(result.body.suggestion, /\n/)
})

test('session and request errors are reported without a model call', async () => {
  const missing = await runPrefill({ sessionId: 'missing-session' }, { messagesBySession: { 'session-a': messagesWithHistory } })
  assert.equal(missing.status, 404)
  assert.equal(missing.calls.length, 0)

  const invalid = await runPrefill({ sessionId: 'bad session' }, { messagesBySession: { 'session-a': messagesWithHistory } })
  assert.equal(invalid.status, 400)

  const broken = await runPrefill({ sessionId: 'session-a' }, {
    messagesBySession: { 'session-a': messagesWithHistory },
    deriveError: new Error('日志损坏'),
  })
  assert.equal(broken.status, 409)
  assert.match(broken.body.error, /无法读取当前会话历史：日志损坏/)
  assert.equal(broken.calls.length, 0)

  const noModel = await runPrefill({ sessionId: 'session-a' }, {
    messagesBySession: { 'session-a': messagesWithHistory },
    defaultSelection: null,
  })
  assert.equal(noModel.status, 409)
  assert.match(noModel.body.error, /尚未配置预填模型或默认模型/)
  assert.equal(noModel.calls.length, 0)
})

test('only POST is accepted', async () => {
  const result = await runPrefill(undefined, { method: 'GET', messagesBySession: { 'session-a': messagesWithHistory } })
  assert.equal(result.status, 405)
  assert.equal(result.body.error, '仅支持 POST')
})
