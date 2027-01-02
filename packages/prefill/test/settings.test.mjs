import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer } from 'node:http'
import { test } from 'node:test'

import { apply } from '../index.js'

const defaultSelection = {
  provider: 'default-provider',
  model: 'base',
  reasoningEffort: 'high',
}

function modelInfo(provider, model) {
  const known = {
    'default-provider/base': {
      name: 'Base Model',
      reasoning: { efforts: [{ id: 'low', name: 'Low' }, { id: 'high', name: 'High' }], defaultEffort: 'high' },
    },
    'vision-provider/flash': {
      name: 'Flash Model',
      reasoning: {
        efforts: [{ id: 'low', name: 'Low' }, { id: 'high', name: 'High' }, { id: 'max', name: 'Max' }],
        defaultEffort: 'high',
      },
    },
    'vision-provider/other': {
      name: 'Other Model',
      reasoning: { efforts: [{ id: 'high', name: 'High' }] },
    },
  }
  const found = known[`${provider}/${model}`]
  if (!found) throw new Error(`unknown model ${provider}/${model}`)
  return { provider, id: model, ...found }
}

async function createApp(config, options = {}) {
  const handlers = new Map()
  const editorCalls = []
  const streamCalls = []
  const state = { config: structuredClone(config ?? {}) }
  const editor = {
    async edit(_entry, change) {
      const next = await change(structuredClone(state.config), {})
      state.config = structuredClone(next)
      editorCalls.push(state.config)
    },
  }
  const ctx = {
    effect(callback) { callback() },
    get(name) {
      if (name === 'configEditor') return options.writable === false ? undefined : editor
      return undefined
    },
    fiber: options.writable === false ? undefined : { entry: { options: { id: 'auraf-prefill' } } },
    agentDefaultModel: {
      currentSelection: () => options.defaultSelection === undefined
        ? { ...defaultSelection }
        : options.defaultSelection === null ? null : { ...options.defaultSelection },
    },
    webServer: {
      register(route) {
        handlers.set(route.path, route.handler)
        return () => {}
      },
    },
    sessions: {
      get(id) {
        if (id !== 'session-a') return undefined
        return {
          deriveMessages: () => [
            { role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: '移动端设置页要检查什么？' }] },
            { role: 'assistant', content: [{ type: 'text', text: '检查 390px 宽度是否横向溢出。' }] },
          ],
        }
      },
    },
    llm: {
      listProviders: () => [
        { id: 'default-provider', name: 'Default Provider' },
        { id: 'vision-provider', name: 'Vision Provider' },
        { id: 'broken-provider', name: 'Broken Provider' },
      ],
      async listModels(provider) {
        if (provider === 'broken-provider') throw new Error('provider listing failed')
        if (provider === 'default-provider') return [{ id: 'base', name: 'Base Model' }]
        if (provider === 'vision-provider') {
          return [{ id: 'flash', name: 'Flash Model' }, { id: 'other', name: 'Other Model' }]
        }
        return []
      },
      async resolveModelInfo(provider, model) {
        return modelInfo(provider, model)
      },
      async *stream(request) {
        const callIndex = streamCalls.length
        streamCalls.push(request)
        const marker = new RegExp('<<<AURAF_PREFILL_[0-9a-f]+_(OPEN|CLOSE)>>>', 'g')
        const markers = request.system.match(marker)
        assert.equal(markers?.length, 2)
        const [open, close] = markers
        const suggestions = callIndex === 0
          ? ['下一步先验证 390px 宽度？', '先核对设置保存后的模型显示？']
          : ['再核对设置保存后的模型显示？', '最后确认推理强度显示？']
        const reply = `${open}\n${suggestions.join('\n')}\n${close}`
        yield { type: 'text-delta', index: 0, text: reply }
        yield { type: 'finish', reason: { kind: 'stop' } }
      },
    },
  }
  apply(ctx, config)
  const server = createServer((req, res) => {
    const handler = handlers.get(new URL(req.url ?? '/', 'http://127.0.0.1').pathname)
    if (!handler) {
      res.writeHead(404)
      res.end()
      return
    }
    void handler(req, res)
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const { port } = server.address()
  const base = `http://127.0.0.1:${port}`

  async function jsonRequest(method, path, body, rawBody) {
    const response = await fetch(`${base}${path}`, {
      method,
      ...(rawBody !== undefined
        ? { headers: { 'content-type': 'application/json' }, body: rawBody }
        : body === undefined ? {} : {
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
        }),
    })
    const text = await response.text()
    let json = null
    try { json = JSON.parse(text) } catch {}
    return { status: response.status, body: json, text, allow: response.headers.get('allow') }
  }

  return {
    state,
    editorCalls,
    streamCalls,
    settingsGet: () => jsonRequest('GET', '/auraf-prefill/settings'),
    settingsPost: (body) => jsonRequest('POST', '/auraf-prefill/settings', body),
    settingsRawPost: (rawBody) => jsonRequest('POST', '/auraf-prefill/settings', undefined, rawBody),
    settingsRequest: (method) => jsonRequest(method, '/auraf-prefill/settings'),
    prefill: (body) => jsonRequest('POST', '/auraf-prefill', body),
    close: () => {
      server.closeAllConnections()
      server.close()
    },
  }
}

test('prefill settings expose the shared default, available models, efforts, and degraded providers', async () => {
  const app = await createApp({})
  try {
    const response = await app.settingsGet()
    assert.equal(response.status, 200)
    assert.deepEqual(response.body.saved, { model: null, reasoningEffort: null })
    assert.deepEqual(response.body.default, defaultSelection)
    assert.deepEqual(response.body.effective, defaultSelection)
    assert.equal(response.body.writable, true)
    assert.deepEqual(response.body.groups.map((group) => group.id), ['default-provider', 'vision-provider'])
    const flash = response.body.groups[1].models.find((model) => model.id === 'flash')
    assert.deepEqual(flash.reasoning.efforts.map((effort) => effort.id), ['low', 'high', 'max'])
    assert.equal(response.body.failures.some((failure) => failure.provider === 'broken-provider'), true)
  } finally {
    app.close()
  }
})

test('saving a prefill model and effort persists it and the next suggestion uses that selection', async () => {
  const app = await createApp({})
  let restarted
  try {
    const saved = await app.settingsPost({
      model: { provider: 'vision-provider', model: 'flash' },
      reasoningEffort: 'max',
    })
    assert.equal(saved.status, 200)
    assert.deepEqual(saved.body.saved, {
      model: { provider: 'vision-provider', model: 'flash' },
      reasoningEffort: 'max',
    })
    assert.deepEqual(saved.body.effective, {
      provider: 'vision-provider',
      model: 'flash',
      reasoningEffort: 'max',
    })
    assert.deepEqual(app.state.config, {
      model: { provider: 'vision-provider', model: 'flash' },
      reasoningEffort: 'max',
    })
    assert.equal(app.editorCalls.length, 1)

    // The real configEditor persists and reconciles through the Loader, which
    // re-applies the plugin with the new config; a fresh instance models that.
    restarted = await createApp(app.state.config)
    const suggestion = await restarted.prefill({ sessionId: 'session-a' })
    assert.equal(suggestion.status, 200)
    assert.deepEqual(suggestion.body.suggestions, ['下一步先验证 390px 宽度？', '先核对设置保存后的模型显示？'])
    assert.equal(restarted.streamCalls.length, 1)
    assert.equal(restarted.streamCalls[0].provider, 'vision-provider')
    assert.equal(restarted.streamCalls[0].model, 'flash')
    assert.equal(restarted.streamCalls[0].reasoningEffort, 'max')
  } finally {
    app.close()
    restarted?.close()
  }
})

test('unsupported efforts and unknown models are rejected before editing; clearing restores defaults', async () => {
  const app = await createApp({ model: { provider: 'vision-provider', model: 'flash' }, reasoningEffort: 'max' })
  try {
    const unsupported = await app.settingsPost({
      model: { provider: 'vision-provider', model: 'other' },
      reasoningEffort: 'max',
    })
    assert.equal(unsupported.status, 400)
    assert.match(unsupported.body.error, /不支持推理强度“max”/)
    assert.equal(app.editorCalls.length, 0)

    const unknown = await app.settingsPost({
      model: { provider: 'vision-provider', model: 'missing' },
      reasoningEffort: 'max',
    })
    assert.equal(unknown.status, 400)
    assert.match(unknown.body.error, /不可用/)
    assert.equal(app.editorCalls.length, 0)

    const cleared = await app.settingsPost({ model: null, reasoningEffort: null })
    assert.equal(cleared.status, 200)
    assert.deepEqual(cleared.body.saved, { model: null, reasoningEffort: null })
    assert.deepEqual(cleared.body.effective, defaultSelection)
    assert.deepEqual(app.state.config, {})
  } finally {
    app.close()
  }
})

test('a reasoning-only override keeps the shared default route and reaches the prefill call', async () => {
  const app = await createApp({ reasoningEffort: 'low' })
  try {
    const settings = await app.settingsGet()
    assert.deepEqual(settings.body.effective, { ...defaultSelection, reasoningEffort: 'low' })
    const removed = await app.settingsPost({ model: null, reasoningEffort: 'low' })
    assert.equal(removed.status, 200)
    assert.deepEqual(removed.body.effective, { ...defaultSelection, reasoningEffort: 'low' })
    assert.deepEqual(app.state.config, { reasoningEffort: 'low' })

    const suggestion = await app.prefill({ sessionId: 'session-a' })
    assert.equal(suggestion.status, 200)
    assert.equal(app.streamCalls[0].provider, 'default-provider')
    assert.equal(app.streamCalls[0].model, 'base')
    assert.equal(app.streamCalls[0].reasoningEffort, 'low')

    const invalid = await app.settingsPost({ model: null, reasoningEffort: 'max' })
    assert.equal(invalid.status, 400)
    assert.match(invalid.body.error, /不支持推理强度“max”/)
    assert.deepEqual(app.state.config, { reasoningEffort: 'low' })
  } finally {
    app.close()
  }
})

test('the host cache serves one suggestion pair per turn; refresh bypasses it and asks for a different pair', async () => {
  const app = await createApp({})
  try {
    const first = await app.prefill({ sessionId: 'session-a' })
    assert.equal(first.status, 200)
    assert.deepEqual(first.body.suggestions, ['下一步先验证 390px 宽度？', '先核对设置保存后的模型显示？'])
    assert.equal(app.streamCalls.length, 1)
    assert.ok(!app.streamCalls[0].messages[0].content[0].text.includes('上一次已经给过这两条建议'))

    const cached = await app.prefill({ sessionId: 'session-a' })
    assert.equal(cached.status, 200)
    assert.deepEqual(cached.body.suggestions, first.body.suggestions)
    assert.equal(cached.body.turnKey, first.body.turnKey)
    assert.equal(app.streamCalls.length, 1)

    const refreshed = await app.prefill({ sessionId: 'session-a', refresh: true })
    assert.equal(refreshed.status, 200)
    assert.deepEqual(refreshed.body.suggestions, ['再核对设置保存后的模型显示？', '最后确认推理强度显示？'])
    assert.equal(refreshed.body.turnKey, first.body.turnKey)
    assert.equal(app.streamCalls.length, 2)
    const refreshText = app.streamCalls[1].messages[0].content[0].text
    assert.match(refreshText, /上一次已经给过这两条建议/)
    assert.match(refreshText, /下一步先验证 390px 宽度？/)
    assert.match(refreshText, /请输出两条与上一次不同的建议/)
  } finally {
    app.close()
  }
})

test('prefill settings are read-only without a config editor and invalid saved config fails closed', async () => {
  const readOnly = await createApp({}, { writable: false })
  try {
    const response = await readOnly.settingsGet()
    assert.equal(response.status, 200)
    assert.equal(response.body.writable, false)
    const save = await readOnly.settingsPost({ model: null, reasoningEffort: null })
    assert.equal(save.status, 503)
    assert.match(save.body.error, /不支持保存预填设置/)
  } finally {
    readOnly.close()
  }

  const invalid = await createApp({ model: { provider: 'vision-provider' } })
  try {
    const settings = await invalid.settingsGet()
    assert.equal(settings.status, 200)
    assert.match(settings.body.configError, /provider 和 model/)
    assert.deepEqual(settings.body.saved, null)
    const suggestion = await invalid.prefill({ sessionId: 'session-a' })
    assert.equal(suggestion.status, 409)
    assert.match(suggestion.body.error, /预填模型配置无效/)
    assert.equal(invalid.streamCalls.length, 0)
  } finally {
    invalid.close()
  }
})

test('prefill settings reject unsupported methods, malformed JSON, and malformed model shapes', async () => {
  const app = await createApp({})
  try {
    const put = await app.settingsRequest('PUT')
    assert.equal(put.status, 405)
    assert.equal(put.allow, 'GET, POST')
    assert.equal(put.body.error, '仅支持 GET 或 POST')

    const malformed = await app.settingsRawPost('{')
    assert.equal(malformed.status, 400)
    assert.equal(app.editorCalls.length, 0)

    const wrongShape = await app.settingsPost({ model: 'vision-provider/flash' })
    assert.equal(wrongShape.status, 400)
    assert.match(wrongShape.body.error, /预填模型配置无效/)
    assert.equal(app.editorCalls.length, 0)

    const emptyEffort = await app.settingsPost({ model: null, reasoningEffort: '   ' })
    assert.equal(emptyEffort.status, 400)
    assert.match(emptyEffort.body.error, /预填推理强度配置无效/)
    assert.equal(app.editorCalls.length, 0)
  } finally {
    app.close()
  }
})
