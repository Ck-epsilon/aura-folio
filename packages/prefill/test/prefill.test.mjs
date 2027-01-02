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
        const reply = typeof options.reply === 'function'
          ? options.reply(callIndex, { open, close })
          : `${open}\n下一步先验证在 390px 宽度下是否横向溢出？\n先补一条移动端验收标准再继续。\n${close}`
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

test('the prefill prompt offers two next-utterance candidates from only the previous assistant body', () => {
  const prompt = buildPrefillSystem('<P_OPEN>', '<P_CLOSE>')
  assert.match(prompt, /输入只有上一条正文/)
  assert.match(prompt, /帮用户说出下一步想说的话/)
  assert.match(prompt, /不要读取、假设或改写输入框里已有的草稿/)
  assert.match(prompt, /写出两条用户接下来可能、值得发出的下一句候选/)
  assert.match(prompt, /第一条优先写你最推荐、最可能被用户直接发出的下一句/)
  assert.match(prompt, /第二条写另一个同样成立、与第一条方向或落点明显不同的下一步/)
  assert.match(prompt, /追问或要求澄清、回应助手提出的问题、确认或选择方案、补充或修改约束、纠正助手的误解、下达下一步指令、要求继续、要求验证或交付结果/)
  assert.match(prompt, /只是模型根据上一条正文给出的下一句候选/)
  assert.match(prompt, /不要读取或假设用户上一句、输入框草稿、工作区笔记、完整会话历史、其他文件或外部资料/)
  assert.match(prompt, /只输出 NONE/)
  assert.match(prompt, /扩展问题广度或边界/)
  assert.match(prompt, /用户可能真的会发出的下一句话/)
  assert.match(prompt, /正文恰好两行，每行一条/)
  assert.match(prompt, /<P_OPEN>\n<第一条预填建议>\n<第二条预填建议>\n<P_CLOSE>/)
  assert.doesNotMatch(prompt, /上一轮的一问一答|推测用户下一句最可能怎样继续提问/)
  assert.doesNotMatch(prompt, /pstack|SKILL\.md/i)
})

test('a request reads only the previous assistant body and asks for two suggestions', async () => {
  const result = await runPrefill({ sessionId: 'session-a' }, { messagesBySession: { 'session-a': messagesWithHistory } })
  assert.equal(result.status, 200)
  assert.deepEqual(result.body, {
    suggestions: [
      '下一步先验证在 390px 宽度下是否横向溢出？',
      '先补一条移动端验收标准再继续。',
    ],
    turnKey: result.body.turnKey,
  })
  assert.match(result.body.turnKey, /^[0-9a-f]{16}$/)
  assert.equal(result.calls.length, 1)
  assert.equal(result.calls[0].provider, 'test-provider')
  assert.equal(result.calls[0].model, 'test-model')
  assert.equal(result.calls[0].reasoningEffort, 'high')
  assert.match(result.calls[0].system, /“预填”能力/)
  const userText = result.calls[0].messages[0].content[0].text
  assert.ok(userText.includes('最新回答：先检查 390px 宽度的设置页。'))
  assert.ok(!userText.includes('最新问题'))
  assert.ok(!userText.includes('旧问题'))
  assert.ok(!userText.includes('旧回答'))
  assert.match(userText, /<<<AURAF_INPUT_[0-9a-f]+_LAST_REPLY_START>>>/)
  assert.match(userText, /上一条正文如下（助手上一轮最终回答，只用于帮用户说出下一步想说的话/)
  assert.match(userText, /只输出约定标记内两条帮用户说出下一步想说的话的预填建议（每行一条），或 NONE/)
})

test('NONE is returned as no suggestion and cached without another model call', async () => {
  const options = {
    messagesBySession: { 'session-a': messagesWithHistory },
    reply: (_call, { open, close }) => `${open}\nNONE\n${close}`,
  }
  const first = await runPrefill({ sessionId: 'session-a' }, options)
  assert.equal(first.status, 200)
  assert.deepEqual(first.body, { suggestions: null, turnKey: first.body.turnKey })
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
  assert.deepEqual(result.body, { suggestions: null, turnKey: null })
  assert.equal(result.calls.length, 0)
})

test('a malformed response is retried once with the same protocol and can recover', async () => {
  const result = await runPrefill(
    { sessionId: 'session-a' },
    {
      messagesBySession: { 'session-a': messagesWithHistory },
      reply: (call, { open, close }) => call === 0
        ? `解释文字\n${open}\n建议\n${close}`
        : `${open}\n先按 390px 宽度检查设置页？\n再补一条移动端验收标准。\n${close}`,
    },
  )
  assert.equal(result.status, 200)
  assert.deepEqual(result.body.suggestions, ['先按 390px 宽度检查设置页？', '再补一条移动端验收标准。'])
  assert.equal(result.calls.length, 2)
  assert.match(result.calls[1].messages[0].content[0].text, /上一次响应没有遵守输出协议/)
})

test('a single-line reply is retried as malformed and never returned', async () => {
  const result = await runPrefill(
    { sessionId: 'session-a' },
    {
      messagesBySession: { 'session-a': messagesWithHistory },
      reply: (_call, { open, close }) => `${open}\n只有一条建议\n${close}`,
    },
  )
  assert.equal(result.status, 502)
  assert.equal(result.body.suggestions, undefined)
  assert.match(result.body.error, /不是 2 条/)
  assert.equal(result.calls.length, 2)
  assert.match(result.calls[1].messages[0].content[0].text, /上一次响应没有遵守输出协议/)
})

test('duplicate, blank-line and NONE-mixed suggestion pairs are rejected as protocol errors', async () => {
  const messagesBySession = { 'session-a': messagesWithHistory }
  const duplicate = await runPrefill(
    { sessionId: 'session-a' },
    {
      messagesBySession,
      reply: (_call, { open, close }) => `${open}\n同一句建议？\n同一句建议？\n${close}`,
    },
  )
  assert.equal(duplicate.status, 502)
  assert.match(duplicate.body.error, /两条相同的预填建议/)
  assert.equal(duplicate.calls.length, 2)

  const blank = await runPrefill(
    { sessionId: 'session-a' },
    {
      messagesBySession,
      reply: (_call, { open, close }) => `${open}\n第一条建议？\n\n第二条建议？\n${close}`,
    },
  )
  assert.equal(blank.status, 502)
  assert.match(blank.body.error, /不是 2 条/)
  assert.equal(blank.calls.length, 2)

  const mixedNone = await runPrefill(
    { sessionId: 'session-a' },
    {
      messagesBySession,
      reply: (_call, { open, close }) => `${open}\n先补一条验收标准？\nNONE\n${close}`,
    },
  )
  assert.equal(mixedNone.status, 502)
  assert.match(mixedNone.body.error, /把 NONE 与预填建议混在了一起/)
  assert.equal(mixedNone.calls.length, 2)
})

test('long suggestions are clipped per line and whitespace is folded', async () => {
  const result = await runPrefill(
    { sessionId: 'session-a' },
    {
      messagesBySession: { 'session-a': messagesWithHistory },
      reply: (_call, { open, close }) => `${open}\n${'长'.repeat(300)}   中间   内容  \n${'短'.repeat(300)}\n${close}`,
    },
  )
  assert.equal(result.status, 200)
  assert.equal(result.body.suggestions.length, 2)
  for (const suggestion of result.body.suggestions) {
    assert.ok(Array.from(suggestion).length <= 240)
    assert.match(suggestion, /…/)
    assert.doesNotMatch(suggestion, /\n/)
  }
  assert.match(result.body.suggestions[0], /中间 内容/)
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
