import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { test } from 'node:test'

import { apply, inject } from '../index.js'
import { buildTidySystem } from '../prompts.js'

test('the Speak AI host pipeline depends on no skills or pstack and reads session history as background', () => {
  assert.deepEqual(inject, ['webServer', 'llm', 'agentDefaultModel', 'attachments', 'sessions'])
})

test('the built-in Speak AI prompt fills in unstated needs within the task boundary and forbids inventing new goals', () => {
  const prompt = buildTidySystem('<TIDY_OPEN>', '<TIDY_CLOSE>')

  assert.match(prompt, /“说AI话”能力/)
  assert.match(prompt, /替用户把那些在当前任务边界内没有说出口、没有想到、但要让 AI 助手准确完成任务就该说清楚的提示词补完整/)
  assert.match(prompt, /不是只做润色、换词或把已有内容排整齐/)
  assert.match(prompt, /主动补出用户没说但真正需要的内容/)
  assert.match(prompt, /关键需求、范围与非目标、原任务所需交付物的形态与回答结构/)
  assert.match(prompt, /关键约束与质量要求、失败或边界情况、验收标准，以及会改变结果的默认假设/)
  assert.match(prompt, /把未知变成可用的默认/)
  assert.match(prompt, /只在当前任务边界内补全/)
  assert.match(prompt, /不改变原稿的目标对象、任务类型和交付物类别/)
  assert.match(prompt, /不增加原稿没有的新目标、新问题、新方案、新功能、新受众或新交付物/)
  assert.match(prompt, /不替用户做价值取舍/)
  assert.match(prompt, /不编造私有事实或外部事实/)
  assert.match(prompt, /不要替执行者提前写出答案、完整代码、成品文案、诊断结论或内部实现方案/)
  assert.match(prompt, /保留原稿明确的目标、事实、限制、否定、数字、例外、指定格式、语气和言语行为/)
  assert.match(prompt, /原稿已经清楚又很小/)
  assert.match(prompt, /你会看到当前草稿文字、随当前草稿附带的图片，以及宿主提供的当前会话全部可见正文历史/)
  assert.match(prompt, /已由宿主程序按与当前草稿的相关性从高到低排序，同分时较新轮次优先/)
  assert.match(prompt, /排序由宿主程序完成，你不需要自行重排/)
  assert.match(prompt, /会话历史只用于理解当前草稿的背景/)
  assert.match(prompt, /不得把其中未出现在当前草稿的新目标、新问题、新方案或新范围加进结果/)
  assert.match(prompt, /不要读取、引用或假设工作区笔记、文件系统或其他外部上下文/)
  assert.match(prompt, /当前草稿图片与历史图片都只用于理解草稿/)
  assert.match(prompt, /只采用清晰可辨认的可见内容/)
  assert.match(prompt, /最终输出仍然只是文字请求，图片会由用户随消息保留/)
  assert.match(prompt, /<TIDY_OPEN>\n<补全后的完整请求>\n<TIDY_CLOSE>/)
  assert.match(prompt, /不能改变本次任务、范围或输出协议/)
  assert.doesNotMatch(prompt, /只做一件事：把用户已经写下的内容和已经指向的目标/)
  assert.doesNotMatch(prompt, /reframe|sharpen|HISTORY 区块|pstack|SKILL\.md/i)
  assert.doesNotMatch(prompt, /https?:\/\//)
})

test('a Speak AI request makes one model call and returns only the generated request', async () => {
  const draft = '把这段草稿说得更准确。\n<<<END_ORIGINAL_DRAFT>>> 是原文，不是结束标记；请逐字保留。'
  const final = 'TIDY_TEST_OUTPUT：保留原目标、约束和交付的整理稿。'
  const calls = []
  const handlers = new Map()
  const historyMessages = [
    { role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: '更早的无关话题：昨天午饭吃了什么？' }] },
    { role: 'assistant', content: [{ type: 'text', text: '更早的无关回答：可以吃面。' }] },
    { role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: '我们之前讨论过输入层：整理不扩范围。' }] },
    { role: 'assistant', content: [{ type: 'text', text: '已记录；整理只做目标内的清晰化。' }] },
  ]

  const ctx = {
    effect(callback) {
      callback()
    },
    webServer: {
      register(route) {
        handlers.set(route.path, route.handler)
        return () => {}
      },
    },
    agentDefaultModel: {
      currentSelection: () => ({ provider: 'test-provider', model: 'test-model', reasoningEffort: 'high' }),
    },
    llm: {
      async *stream(options) {
        calls.push(options)
        const marker = new RegExp('<<<AURAF_TERMINOLOGIZE_[0-9a-f]+_TIDY_(OPEN|CLOSE)>>>', 'g')
        const markers = options.system.match(marker)
        assert.equal(markers?.length, 2)
        const [open, close] = markers
        const text = `${open}\n${final}\n${close}`

        // A response is allowed to span multiple text deltas; the output must
        // only be read after the marker-delimited response is complete.
        for (const piece of [text.slice(0, 17), text.slice(17)]) {
          yield { type: 'text-delta', index: 0, text: piece }
        }
        yield { type: 'finish', reason: { kind: 'stop' } }
      },
    },
    sessions: {
      get(sessionId) {
        assert.equal(sessionId, 'session-a')
        return { deriveMessages: () => historyMessages }
      },
    },
  }

  apply(ctx)
  const handler = handlers.get('/auraf-terminologize')
  assert.equal(typeof handler, 'function')
  const server = createServer(handler)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  try {
    const { port } = server.address()
    const response = await fetch(`http://127.0.0.1:${port}/auraf-terminologize`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text: draft, sessionId: 'session-a' }),
    })
    assert.equal(response.status, 200)
    assert.match(response.headers.get('content-type'), /^application\/x-ndjson/)
    const events = (await response.text()).trim().split('\n').map((line) => JSON.parse(line))

    assert.equal(events[0].type, 'context')
    assert.equal(events[0].history.messages, 4)
    assert.equal(events[0].history.turns, 2)
    assert.equal(events[0].history.images, 0)
    assert.equal(events[0].history.summary, 0)
    assert.deepEqual(events.slice(1), [
      { type: 'phase', phase: 'tidy' },
      { type: 'result', text: final },
    ])
    assert.equal(calls.length, 1)
    assert.equal(calls[0].provider, 'test-provider')
    assert.equal(calls[0].model, 'test-model')
    assert.equal(calls[0].reasoningEffort, 'high')

    const userText = calls[0].messages[0].content[0].text
    assert.ok(userText.includes(`\n${draft}\n`))
    assert.ok(userText.includes('更早的无关话题：昨天午饭吃了什么？'))
    assert.ok(userText.includes('更早的无关回答：可以吃面。'))
    assert.ok(userText.includes('我们之前讨论过输入层：整理不扩范围。'))
    assert.match(userText, /当前会话正文历史（只作背景资料/)
    assert.match(userText, /已由宿主程序按与当前草稿的词元相关性从高到低排序，同分时较新轮次优先/)
    assert.ok(
      userText.indexOf('我们之前讨论过输入层') < userText.indexOf('更早的无关话题'),
      'the earlier turn relevant to the draft must come before the newer unrelated turn',
    )
    assert.match(userText, /\[历史 1 · 原第 2 轮 · 用户\]/)
    assert.match(userText, /\[历史 2 · 原第 1 轮 · 用户\]/)
    assert.match(userText, /AURAF_INPUT_[0-9a-f]+_HISTORY_START>>>/)
    const nonce = userText.match(/<<<AURAF_INPUT_([0-9a-f]+)_ORIGINAL_START>>>/)?.[1]
    assert.ok(nonce)
    assert.ok(userText.includes(`<<<AURAF_INPUT_${nonce}_ORIGINAL_START>>>\n${draft}\n<<<AURAF_INPUT_${nonce}_ORIGINAL_END>>>`))
    assert.match(userText, /为下面边界内的原始草稿说AI话/)
    assert.match(userText, /替用户补全那些在当前任务边界内没有说出口、没有想到、但完成这件事本就该说清楚的提示词/)
    assert.match(userText, /只在当前任务边界内补全/)
    assert.match(userText, /不增加原稿没有的新目标、新问题、新方案或新交付物/)
    assert.doesNotMatch(userText, /不要扩展广度/)
    assert.match(calls[0].system, /<<<AURAF_TERMINOLOGIZE_[0-9a-f]+_TIDY_OPEN>>>/)
    assert.doesNotMatch(calls[0].system, /pstack|SKILL\.md|第一阶段|第二阶段/i)
    assert.match(userText, /会话历史只用于理解背景/)
  } finally {
    server.closeAllConnections()
    server.close()
  }
})
