import assert from 'node:assert/strict'
import { once } from 'node:events'
import fs from 'node:fs/promises'
import { createServer } from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'

import { apply, inject } from '../index.js'
import { createNotesStore } from '../../notes/lib/store.js'

async function createApp(options = {}) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'auraf-alignment-'))
  const workspaceDir = path.join(dir, 'workspace')
  const handlers = new Map()
  const calls = []
  const searches = []
  const sessionReads = []
  const sessionWrites = []
  const ctx = {
    effect(callback) { callback() },
    webServer: {
      register(route) {
        handlers.set(route.path, route.handler)
        return () => {}
      },
    },
    workspaceRegistry: {
      get(id) {
        if (options.missingWorkspace) return undefined
        return { id, defaultEnvironmentId: 'env-test' }
      },
      environments: {
        mainDirectory(environmentId) {
          assert.equal(environmentId, 'env-test')
          return workspaceDir
        },

      },
    },
    sessions: options.noSessions ? undefined : {
      get(id) {
        if (options.sessionMissing) return undefined
        const entry = options.sessionMessages?.[id]
        return {
          deriveMessages() {
            sessionReads.push(id)
            if (entry?.error) throw entry.error
            return entry?.messages ?? []
          },
          append() {
            sessionWrites.push(id)
          },
        }
      },
    },
    agentDefaultModel: {
      currentSelection: () => options.defaultSelection === undefined
        ? { provider: 'test-provider', model: 'test-model', reasoningEffort: 'high' }
        : options.defaultSelection,
    },
    web: {
      async search(request) {
        searches.push(request)
        if (options.searchError) throw options.searchError
        const urls = Array.isArray(options.searchUrls) ? options.searchUrls : ['https://example.test/a']
        return {
          content: '检索摘要',
          sources: urls.map((url, index) => ({ url, title: `示例来源 ${index + 1}`, snippet: '示例摘要' })),
          truncated: false,
        }
      },
    },
    llm: {
      async *stream(request) {
        const callIndex = calls.length
        calls.push(request)
        const marker = new RegExp('<<<AURAF_ALIGNMENT_[0-9a-f]+_(START|END)>>>', 'g')
        const markers = request.system.match(marker)
        assert.equal(markers?.length, 2)
        const [open, close] = markers
        const reply = await options.reply(callIndex, { open, close, request })
        assert.equal(typeof reply, 'string')
        for (const piece of [reply.slice(0, 23), reply.slice(23)]) yield { type: 'text-delta', index: 0, text: piece }
        yield { type: 'finish', reason: { kind: 'stop' } }
      },
    },
  }
  apply(ctx)
  const handler = handlers.get('/auraf-alignment')
  const server = createServer((req, res) => {
    const route = handlers.get(new URL(req.url ?? '/', 'http://127.0.0.1').pathname)
    if (!route) { res.writeHead(404); res.end(); return }
    void route(req, res)
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const base = `http://127.0.0.1:${server.address().port}`
  return {
    dir,
    workspaceDir,
    calls,
    searches,
    sessionReads,
    sessionWrites,
    async request(body) {
      const response = await fetch(`${base}/auraf-alignment`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      })
      return { status: response.status, body: await response.json() }
    },
    async close() {
      server.closeAllConnections()
      server.close()
      await fs.rm(dir, { recursive: true, force: true })
    },
  }
}

function wrap(obj, open, close) {
  return `${open}\n${JSON.stringify(obj)}\n${close}`
}

const text = (value) => [{ type: 'text', text: value }]

test('alignment host declares the web server, llm, default model, sessions, web and workspace registry dependencies', () => {
  assert.deepEqual(inject, ['webServer', 'llm', 'agentDefaultModel', 'sessions', 'web', 'workspaceRegistry'])
})

test('start searches, writes terms to notes, asks one question, then reply produces a final draft', async () => {
  const replies = [
    (_index, { open, close }) => wrap({ action: 'search', queries: ['Folio 输入层 对齐 术语 笔记'] }, open, close),
    (_index, { open, close }) => wrap({
      action: 'update',
      stage: 'terms',
      message: '已测绘领域并把术语写入笔记；请确认首版范围。',
      domain: {
        hypotheses: ['输入层交互设计', '结构化笔记'],
        dimensions: ['范围', '验收'],
        facts: [{
          text: 'Folio 当前存在输入层工具栏。',
          status: 'verified',
          sources: [{ url: 'https://example.test/a', supports: '说明输入层工具栏的存在' }],
        }],
        unverified: ['是否存在其他同类工具的内部实现约定'],
      },
      terms: [
        { canonicalName: '对齐', definition: '工作区级多轮收敛流程', scope: '输入层', status: '外部来源', sources: [{ url: 'https://example.test/a', supports: '术语来源示例' }], whyNeeded: '区分于整理' },
        { canonicalName: '术语节点', definition: '工作区笔记中的术语节点', scope: '工作区笔记', whyNeeded: '让术语可编辑' },
      ],
      framework: { recommended: '先做输入层最小闭环', alternatives: ['先做笔记编辑器'], scope: '输入层与笔记', nonGoals: ['XMind 双向实时编辑'] },
      question: {
        id: 'q-1',
        title: '这一轮最想先收敛哪一项？',
        why: '决定首版边界',
        options: [
          { id: 'A', label: '输入层最小闭环', detail: '尽快验收', recommended: true },
          { id: 'B', label: '先把笔记编辑器做完整', detail: '推迟对齐' },
        ],
        allowOther: true,
        allowUnknown: true,
        allowInvestigate: true,
      },
    }, open, close),
    (_index, { open, close }) => wrap({
      action: 'update',
      stage: 'finalize',
      message: '已生成最终输入稿。',
      framework: { recommended: '先做输入层最小闭环', alternatives: ['先做笔记编辑器'], scope: '输入层与笔记', nonGoals: ['XMind 双向实时编辑'] },
      confirmations: [
        { key: 'goal', label: '目标', value: '输入层最小闭环', state: 'confirmed' },
        { key: 'authorization', label: '授权', value: '对齐可写工作区笔记', state: 'assumed' },
      ],
      finalDraft: '在 Folio 输入层实现对齐：范围、约束、验收条件与已知假设……',
      question: null,
    }, open, close),
  ]
  const app = await createApp({ reply: (index, helper) => replies[index](index, helper) })
  try {
    const started = await app.request({ action: 'start', workspaceId: 'ws-a', draft: '给 Folio 加一个对齐流程，从一句话开始。' })
    assert.equal(started.status, 200)
    const snapshot = started.body
    assert.match(snapshot.alignmentId, /^align-[0-9a-f]{16}$/)
    assert.deepEqual(snapshot.sessionContext, { read: false, messageCount: 0, truncated: false })
    assert.equal(snapshot.status, 'active')
    assert.equal(snapshot.stage, 'terms')
    assert.deepEqual(snapshot.stages.map((stage) => stage.state), ['done', 'current', 'pending', 'pending', 'pending'])
    assert.equal(snapshot.artifacts.domain.facts[0].status, 'verified')
    assert.equal(snapshot.artifacts.domain.facts[0].sources[0].url, 'https://example.test/a')
    assert.equal(snapshot.artifacts.terms.length, 2)
    assert.equal(snapshot.artifacts.notes.termCount, 2)
    assert.equal(snapshot.question.id, 'q-1')
    assert.equal(snapshot.question.options[0].recommended, true)
    assert.match(snapshot.message, /已测绘领域/)
    assert.equal(app.searches.length, 1)
    assert.equal(app.searches[0].query, 'Folio 输入层 对齐 术语 笔记')
    assert.equal(app.searches[0].llmProvider, 'test-provider')
    assert.equal(app.calls.length, 2)
    assert.equal(app.calls[0].provider, 'test-provider')
    assert.equal(app.calls[0].model, 'test-model')
    assert.equal(app.calls[0].reasoningEffort, 'high')
    assert.match(app.calls[1].messages[0].content[0].text, /检索结果/)
    assert.ok(app.calls[1].messages[0].content[0].text.includes('https://example.test/a'))

    const notes = await createNotesStore({ workspaceDir: () => app.workspaceDir }).list('ws-a')
    assert.equal(notes.length, 1)
    assert.equal(notes[0].title, '对齐术语')
    assert.equal(notes[0].nodes.filter((node) => node.kind === 'term').length, 2)

    const replied = await app.request({ action: 'reply', alignmentId: snapshot.alignmentId, questionId: 'q-1', answerType: 'option', optionId: 'A' })
    assert.equal(replied.status, 200)
    const final = replied.body
    assert.equal(final.status, 'final')
    assert.equal(final.stage, 'finalize')
    assert.equal(final.question, null)
    assert.deepEqual(final.stages.map((stage) => stage.state), ['done', 'done', 'done', 'done', 'done'])
    assert.equal(final.artifacts.finalDraft, '在 Folio 输入层实现对齐：范围、约束、验收条件与已知假设……')
    assert.equal(final.artifacts.confirmations.length, 2)
    assert.equal(app.calls.length, 3)
    const replyContext = app.calls[2].messages[0].content[0].text
    assert.ok(replyContext.includes('输入层最小闭环'))
    assert.match(replyContext, /关于「这一轮最想先收敛哪一项？」/)

    const stopped = await app.request({ action: 'stop', alignmentId: snapshot.alignmentId })
    assert.deepEqual(stopped.body, { ok: true, existed: true })
    const gone = await app.request({ action: 'snapshot', alignmentId: snapshot.alignmentId })
    assert.equal(gone.status, 404)
  } finally {
    await app.close()
  }
})

test('start reads the current session as read-only background and keeps it across turns without writing', async () => {
  const sessionMessages = [
    { role: 'system', content: text('SYSTEM_PROMPT_SHOULD_NOT_LEAK') },
    { role: 'user', source: { kind: 'runtime-context' }, content: text('RUNTIME_CONTEXT_SHOULD_NOT_LEAK') },
    { role: 'user', source: { kind: 'user' }, content: text('我们刚才在修 Folio 桌面应用的开屏动画。') },
    { role: 'assistant', content: text('已确认：Folio 的开屏动画是桌面启动过渡，不是移动端启动页。') },
    { role: 'tool', content: text('TOOL_RESULT_SHOULD_NOT_LEAK') },
    { role: 'assistant', content: text('<system-reminder>内部提醒</system-reminder>') },
    { role: 'user', source: { kind: 'user' }, content: text('三处都改好了吗？') },
    { role: 'assistant', content: text('已改好：时机、尺寸、卡冈图雅抠图。') },
  ]
  const replies = [
    (_index, { open, close }) => wrap({
      action: 'update',
      stage: 'domain',
      message: '已结合当前会话理解领域。',
      domain: { hypotheses: ['Folio 桌面应用启动过渡动画'], dimensions: ['时机', '尺寸', '素材'], facts: [], unverified: [] },
      question: { id: 'q-1', title: '这次对齐要覆盖哪些内容？', options: [{ id: 'A', label: '三处修正' }, { id: 'B', label: '新增建议' }] },
    }, open, close),
    (_index, { open, close }) => wrap({
      action: 'update',
      stage: 'finalize',
      message: '已生成最终输入稿。',
      finalDraft: '针对 Folio 桌面应用开屏动画的最终建议稿。',
    }, open, close),
  ]
  const app = await createApp({
    sessionMessages: { 'session-x': { messages: sessionMessages } },
    reply: (index, helper) => replies[index](index, helper),
  })
  try {
    const started = await app.request({
      action: 'start', workspaceId: 'ws-a', sessionId: 'session-x', draft: '关于开屏动画你还有什么好的建议？',
    })
    assert.equal(started.status, 200)
    const snapshot = started.body
    assert.deepEqual(snapshot.sessionContext, { read: true, messageCount: 4, truncated: false })
    const firstInput = app.calls[0].messages[0].content[0].text
    assert.ok(firstInput.includes('Folio 桌面应用的开屏动画'))
    assert.ok(firstInput.includes('桌面启动过渡'))
    assert.ok(firstInput.includes('关于开屏动画你还有什么好的建议？'))
    assert.doesNotMatch(firstInput, /SYSTEM_PROMPT_SHOULD_NOT_LEAK|RUNTIME_CONTEXT_SHOULD_NOT_LEAK|TOOL_RESULT_SHOULD_NOT_LEAK|内部提醒/)
    assert.equal(app.sessionReads.length, 1)
    assert.equal(app.sessionWrites.length, 0)
    assert.equal(sessionMessages.length, 8)
    assert.deepEqual(snapshot.history, [{ role: 'model', text: '已结合当前会话理解领域。' }])

    const replied = await app.request({
      action: 'reply', alignmentId: snapshot.alignmentId, questionId: 'q-1', answerType: 'option', optionId: 'A',
    })
    assert.equal(replied.status, 200)
    assert.equal(replied.body.status, 'final')
    assert.ok(app.calls[1].messages[0].content[0].text.includes('Folio 桌面应用的开屏动画'))
    assert.equal(app.sessionReads.length, 1, 'context is read once and remains the fixed background for later turns')
    assert.equal(app.sessionWrites.length, 0, 'alignment never writes its process into the session')
    assert.equal(sessionMessages.length, 8)
    assert.ok(replied.body.history.every((entry) => !entry.text.includes('桌面启动过渡')))
  } finally {
    await app.close()
  }
})

test('start accepts a blank current session and reports zero context messages', async () => {
  const app = await createApp({
    reply: (_index, { open, close }) => wrap({ action: 'update', stage: 'domain', message: 'ok' }, open, close),
  })
  try {
    const started = await app.request({
      action: 'start', workspaceId: 'ws-a', sessionId: 'session-empty', draft: '关于开屏动画你还有什么好的建议？',
    })
    assert.equal(started.status, 200)
    assert.deepEqual(started.body.sessionContext, { read: true, messageCount: 0, truncated: false })
    assert.equal(app.sessionReads.length, 1)
    assert.equal(app.sessionWrites.length, 0)
  } finally {
    await app.close()
  }
})

test('start fails closed when a supplied session cannot be read', async () => {
  const reply = (_index, { open, close }) => wrap({ action: 'update', stage: 'domain', message: 'ok' }, open, close)
  const noService = await createApp({ noSessions: true, reply })
  try {
    const response = await noService.request({ action: 'start', workspaceId: 'ws-a', sessionId: 'session-x', draft: '一个方向' })
    assert.equal(response.status, 503)
    assert.match(response.body.error, /没有会话服务/)
    assert.equal(noService.calls.length, 0)
  } finally {
    await noService.close()
  }

  const missing = await createApp({ sessionMissing: true, reply })
  try {
    const response = await missing.request({ action: 'start', workspaceId: 'ws-a', sessionId: 'session-x', draft: '一个方向' })
    assert.equal(response.status, 404)
    assert.match(response.body.error, /尚未就绪或已经关闭/)
    assert.equal(missing.calls.length, 0)
  } finally {
    await missing.close()
  }

  const invalid = await createApp({ reply })
  try {
    const response = await invalid.request({ action: 'start', workspaceId: 'ws-a', sessionId: 'bad session', draft: '一个方向' })
    assert.equal(response.status, 400)
    assert.match(response.body.error, /会话标识无效/)
    assert.equal(invalid.calls.length, 0)
  } finally {
    await invalid.close()
  }

  const broken = await createApp({
    sessionMessages: { 'session-x': { error: new Error('日志损坏') } },
    reply,
  })
  try {
    const response = await broken.request({ action: 'start', workspaceId: 'ws-a', sessionId: 'session-x', draft: '一个方向' })
    assert.equal(response.status, 409)
    assert.match(response.body.error, /无法读取当前会话上下文：日志损坏/)
    assert.equal(broken.calls.length, 0)
  } finally {
    await broken.close()
  }
})

test('fabricated sources are dropped and never stored in notes', async () => {
  const app = await createApp({
    reply: (_index, { open, close }) => wrap({
      action: 'update',
      stage: 'domain',
      message: '模型直接给出领域假设。',
      domain: {
        hypotheses: ['输入层'],
        dimensions: [],
        facts: [{ text: '一个需要来源的事实', status: 'verified', sources: [{ url: 'https://fake.test/x', supports: '编造' }] }],
        unverified: [],
      },
      terms: [{ canonicalName: '对齐', definition: '多轮收敛', status: '外部来源', sources: [{ url: 'https://fake.test/y', supports: '编造' }] }],
    }, open, close),
  })
  try {
    const started = await app.request({ action: 'start', workspaceId: 'ws-a', draft: '一个方向' })
    assert.equal(started.status, 200)
    const snapshot = started.body
    assert.equal(snapshot.artifacts.domain.facts[0].status, 'unverified')
    assert.deepEqual(snapshot.artifacts.domain.facts[0].sources, [])
    assert.equal(snapshot.artifacts.terms[0].status, '模型知识，未核实')
    assert.deepEqual(snapshot.artifacts.terms[0].sources, [])
    assert.equal(app.searches.length, 0)
    const notes = await createNotesStore({ workspaceDir: () => app.workspaceDir }).list('ws-a')
    assert.equal(notes[0].nodes.find((node) => node.kind === 'term').term.status, '模型知识，未核实')
  } finally {
    await app.close()
  }
})

test('reply validates the current question and restores it when the model fails', async () => {
  let phase = 'start'
  const app = await createApp({
    reply: (index, { open, close }) => {
      if (phase === 'start') {
        return wrap({
          action: 'update',
          stage: 'reverse',
          message: '请确认边界。',
          question: {
            id: 'q-1',
            title: '首版范围？',
            options: [{ id: 'A', label: '最小闭环' }, { id: 'B', label: '只做对齐' }],
          },
        }, open, close)
      }
      return '不是 JSON'
    },
  })
  try {
    const started = await app.request({ action: 'start', workspaceId: 'ws-a' })
    assert.equal(started.status, 200)
    const id = started.body.alignmentId
    assert.equal(started.body.question.id, 'q-1')

    const stale = await app.request({ action: 'reply', alignmentId: id, questionId: 'q-old', answerType: 'option', optionId: 'A' })
    assert.equal(stale.status, 409)
    assert.match(stale.body.error, /问题已变化/)
    const invalidOption = await app.request({ action: 'reply', alignmentId: id, questionId: 'q-1', answerType: 'option', optionId: 'missing' })
    assert.equal(invalidOption.status, 400)
    const invalidType = await app.request({ action: 'reply', alignmentId: id, questionId: 'q-1', answerType: 'nonsense' })
    assert.equal(invalidType.status, 400)

    phase = 'fail'
    const failed = await app.request({ action: 'reply', alignmentId: id, questionId: 'q-1', answerType: 'option', optionId: 'A' })
    assert.equal(failed.status, 502)
    assert.match(failed.body.error, /JSON 无法解析|输出协议/)
    const stillThere = await app.request({ action: 'snapshot', alignmentId: id })
    assert.equal(stillThere.status, 200)
    assert.equal(stillThere.body.question.id, 'q-1')
    assert.equal(stillThere.body.turn, 1)
    assert.equal(stillThere.body.status, 'active')
  } finally {
    await app.close()
  }
})

test('start/reply reject missing workspace, missing model, bad ids and bad actions', async () => {
  const app = await createApp({
    missingWorkspace: true,
    reply: (_index, { open, close }) => wrap({ action: 'update', stage: 'domain', message: 'ok' }, open, close),
  })
  try {
    const missingWorkspace = await app.request({ action: 'start', workspaceId: 'ws-a' })
    assert.equal(missingWorkspace.status, 404)
    const badWorkspace = await app.request({ action: 'start', workspaceId: '../escape' })
    assert.equal(badWorkspace.status, 400)
    const badAction = await app.request({ action: 'other' })
    assert.equal(badAction.status, 400)
    const missingState = await app.request({ action: 'reply', alignmentId: 'align-missing', questionId: 'q', answerType: 'option', optionId: 'A' })
    assert.equal(missingState.status, 404)
    const missingSnapshot = await app.request({ action: 'snapshot', alignmentId: 'align-missing' })
    assert.equal(missingSnapshot.status, 404)
  } finally {
    await app.close()
  }

  const noModel = await createApp({ reply: (_index, { open, close }) => wrap({ action: 'update', stage: 'domain' }, open, close), defaultSelection: null })
  try {
    const response = await noModel.request({ action: 'start', workspaceId: 'ws-a' })
    assert.equal(response.status, 409)
    assert.match(response.body.error, /默认模型/)
  } finally {
    await noModel.close()
  }
})

test('other, unknown and investigate answers are accepted when the question allows them', async () => {
  let replies = 1
  const app = await createApp({
    reply: (_index, { open, close }) => {
      if (replies === 1) {
        replies += 1
        return wrap({
          action: 'update',
          stage: 'reverse',
          question: { id: 'q-1', title: '预算范围？', options: [{ id: 'A', label: '有限' }, { id: 'B', label: '不限' }] },
        }, open, close)
      }
      return wrap({ action: 'update', stage: 'reframe', message: '已更新问题框架。' }, open, close)
    },
  })
  try {
    const started = await app.request({ action: 'start', workspaceId: 'ws-a' })
    const id = started.body.alignmentId
    const answered = await app.request({ action: 'reply', alignmentId: id, questionId: 'q-1', answerType: 'other', otherText: '先按最小成本做原型。', request: '自由文本' })
    assert.equal(answered.status, 200)
    assert.equal(answered.body.stage, 'reframe')
    assert.ok(app.calls[1].messages[0].content[0].text.includes('先按最小成本做原型'))
  } finally {
    await app.close()
  }
})

test('multiple-select questions accept optionIds plus free text, while unknown/investigate answers are gone', async () => {
  let replies = 1
  const app = await createApp({
    reply: (_index, { open, close }) => {
      if (replies === 1) {
        replies += 1
        return wrap({
          action: 'update',
          stage: 'reverse',
          question: {
            id: 'q-multi',
            title: '这次要覆盖哪些范围？',
            multiple: true,
            options: [
              { id: 'A', label: '最小闭环', detail: '先验收核心链路' },
              { id: 'B', label: '完整输入层' },
            ],
          },
        }, open, close)
      }
      return wrap({ action: 'update', stage: 'finalize', finalDraft: '最终输入稿：按所选范围执行。' }, open, close)
    },
  })
  try {
    const started = await app.request({ action: 'start', workspaceId: 'ws-a' })
    assert.equal(started.status, 200)
    assert.equal(started.body.question.multiple, true)
    assert.equal(started.body.question.allowUnknown, undefined)
    assert.equal(started.body.question.allowInvestigate, undefined)

    const unknown = await app.request({ action: 'reply', alignmentId: started.body.alignmentId, questionId: 'q-multi', answerType: 'unknown' })
    assert.equal(unknown.status, 400)
    const single = await app.request({ action: 'reply', alignmentId: started.body.alignmentId, questionId: 'q-multi', answerType: 'option', optionId: 'A' })
    assert.equal(single.status, 400)

    const answered = await app.request({
      action: 'reply', alignmentId: started.body.alignmentId, questionId: 'q-multi',
      answerType: 'options', optionIds: ['A', 'B', 'A'], otherText: '并保留预填开关',
    })
    assert.equal(answered.status, 200)
    assert.equal(answered.body.status, 'final')
    const context = app.calls[1].messages[0].content[0].text
    assert.match(context, /最小闭环/)
    assert.match(context, /完整输入层/)
    assert.match(context, /并保留预填开关/)
    assert.match(context, /多选/)
  } finally {
    await app.close()
  }
})
