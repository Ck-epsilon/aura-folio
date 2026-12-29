import assert from 'node:assert/strict'
import { test } from 'node:test'

let definition
const previousWindow = globalThis.window
globalThis.window = {
  __ModuleLoader__: {
    load(value) { definition = value },
  },
}
await import('../client.js')
if (previousWindow === undefined) delete globalThis.window
else globalThis.window = previousWindow

const client = definition.factory(() => ({}))
const { inputAllowsSuggestion, PrefillDock, requestPrefill } = client.__test

function streamJson(payload, init = { status: 200 }) {
  return new Response(JSON.stringify(payload), {
    status: init.status,
    headers: { 'content-type': 'application/json' },
  })
}

function createHookRuntime() {
  let states = []
  let refs = []
  let effects = []
  let stateIndex = 0
  let refIndex = 0
  let effectIndex = 0
  let queuedEffects = []
  let inEffects = false
  let dirty = false
  let active = null
  let tree = null

  function render() {
    if (inEffects) {
      dirty = true
      return tree
    }
    stateIndex = 0
    refIndex = 0
    effectIndex = 0
    queuedEffects = []
    tree = active()
    const toRun = queuedEffects
    queuedEffects = []
    inEffects = true
    try {
      for (const effect of toRun) {
        const cleanup = effect.fn()
        effects[effect.index] = {
          deps: effect.deps,
          cleanup: typeof cleanup === 'function' ? cleanup : undefined,
        }
      }
    } finally {
      inEffects = false
    }
    if (dirty) {
      dirty = false
      return render()
    }
    return tree
  }

  return {
    React: {
      createElement(type, props, ...children) {
        return { type, props: props || {}, children: children.flat(Infinity) }
      },
      useState(initial) {
        const index = stateIndex++
        if (!(index in states)) states[index] = typeof initial === 'function' ? initial() : initial
        const setState = (value) => {
          const next = typeof value === 'function' ? value(states[index]) : value
          if (Object.is(next, states[index])) return
          states[index] = next
          if (inEffects) dirty = true
          else render()
        }
        return [states[index], setState]
      },
      useRef(initial) {
        const index = refIndex++
        if (!(index in refs)) refs[index] = { current: initial }
        return refs[index]
      },
      useEffect(fn, deps) {
        const index = effectIndex++
        const previous = effects[index]
        const changed = !previous
          || deps === undefined
          || previous.deps === undefined
          || previous.deps.length !== deps.length
          || deps.some((dep, position) => !Object.is(dep, previous.deps[position]))
        if (changed) queuedEffects.push({ index, fn, deps })
      },
    },
    mount(component) {
      active = component
      return render()
    },
    rerender() {
      return render()
    },
    latest() {
      return tree
    },
  }
}

function treeText(node) {
  if (node === null || node === undefined || node === false) return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(treeText).join('')
  if (typeof node === 'object') return (node.children ?? []).map(treeText).join('')
  return ''
}

function findNode(node, predicate) {
  if (!node || typeof node !== 'object') return null
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findNode(child, predicate)
      if (found) return found
    }
    return null
  }
  if (predicate(node)) return node
  for (const child of node.children ?? []) {
    const found = findNode(child, predicate)
    if (found) return found
  }
  return null
}

test('prefill only offers on a plain empty draft without claims, attachments or references', () => {
  const base = { phase: 'plain', draft: '', attachmentIds: [], occurrences: [] }
  assert.equal(inputAllowsSuggestion(base), true)
  assert.equal(inputAllowsSuggestion({ ...base, draft: '请继续。' }), false)
  assert.equal(inputAllowsSuggestion({ ...base, draft: '   ' }), true)
  assert.equal(inputAllowsSuggestion({ ...base, phase: 'sending' }), false)
  assert.equal(inputAllowsSuggestion({ ...base, claim: { name: 'x' } }), false)
  assert.equal(inputAllowsSuggestion({ ...base, attachmentIds: ['a'] }), false)
  assert.equal(inputAllowsSuggestion({ ...base, occurrences: [{ id: 'x' }] }), false)
  assert.equal(inputAllowsSuggestion(null), false)
})

test('requestPrefill posts only the session id and normalizes the response', async () => {
  const requests = []
  const originalFetch = globalThis.fetch
  globalThis.fetch = async (url, init) => {
    requests.push({ url, method: init.method, body: JSON.parse(init.body) })
    return streamJson({ suggestion: '  下一句建议？  ', turnKey: 'abc123' })
  }
  try {
    assert.deepEqual(
      await requestPrefill('session-a', new AbortController().signal),
      { suggestion: '下一句建议？', turnKey: 'abc123' },
    )
    assert.deepEqual(requests[0], {
      url: '/auraf-prefill',
      method: 'POST',
      body: { sessionId: 'session-a' },
    })
    globalThis.fetch = async () => streamJson({ suggestion: null, turnKey: 'abc123' })
    assert.deepEqual(
      await requestPrefill('session-a', new AbortController().signal),
      { suggestion: null, turnKey: 'abc123' },
    )
    globalThis.fetch = async () => streamJson({ error: '模型失败' }, { status: 502 })
    await assert.rejects(requestPrefill('session-a', new AbortController().signal), /模型失败/)
  } finally {
    globalThis.fetch = originalFetch
  }
})

function createPrefs(initial) {
  let value = { ...initial }
  const listeners = new Set()
  return {
    get: () => ({ ...value }),
    set: (patch) => {
      value = { ...value, ...patch }
      for (const listener of listeners) listener({ ...value })
    },
    subscribe: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

test('prefill stays silent and never fetches while the Folio setting is off', async () => {
  const originalFetch = globalThis.fetch
  let fetched = 0
  globalThis.fetch = async () => { fetched += 1; return streamJson({ suggestion: '不应出现', turnKey: 'k' }) }
  const hooks = createHookRuntime()
  const tested = definition.factory((name) => name === 'react' ? hooks.React : {})
  const prefs = createPrefs({ prefillEnabled: false })
  const sessionState = { openState: 'open', running: false, blank: false, awaitingFirstTurn: false }
  const inputState = { phase: 'plain', draft: '', attachmentIds: [], occurrences: [] }
  try {
    hooks.mount(() => tested.__test.PrefillDock({
      prefs,
      sessionId: 'session-a',
      useSession: (selector) => selector(sessionState),
      useInput: (selector) => selector(inputState),
      inputActions: { setDraft: () => {}, submit: () => {} },
    }))
    await new Promise((resolve) => setTimeout(resolve, 20))
    assert.equal(fetched, 0)
    assert.doesNotMatch(treeText(hooks.latest()), /模型推测/)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('enabled prefill fetches once, hides on typing, and accept only fills the draft', async () => {
  const originalFetch = globalThis.fetch
  const originalDocument = globalThis.document
  let fetched = 0
  globalThis.fetch = async () => {
    fetched += 1
    return streamJson({ suggestion: '下一句建议：先验证 390px 宽度？', turnKey: 'k1' })
  }
  globalThis.document = { querySelector: () => null }
  const hooks = createHookRuntime()
  const tested = definition.factory((name) => name === 'react' ? hooks.React : {})
  const prefs = createPrefs({ prefillEnabled: true })
  const sessionState = { openState: 'open', running: false, blank: false, awaitingFirstTurn: false }
  const inputState = { phase: 'plain', draft: '', draftRev: 1, attachmentIds: [], occurrences: [] }
  const setDraft = []
  const submitted = []
  const props = {
    prefs,
    sessionId: 'session-a',
    useSession: (selector) => selector(sessionState),
    useInput: (selector) => selector(inputState),
    inputActions: { setDraft: (value) => setDraft.push(value), submit: () => submitted.push('submit') },
  }
  try {
    hooks.mount(() => tested.__test.PrefillDock(props))
    await new Promise((resolve) => setTimeout(resolve, 20))
    assert.equal(fetched, 1)
    const text = treeText(hooks.latest())
    assert.match(text, /模型推测/)
    assert.match(text, /下一句建议：先验证 390px 宽度？/)
    assert.doesNotMatch(text, /你可能想接着问/)
    const accept = findNode(hooks.latest(), (node) => node.props && node.props['data-auraf-prefill-action'] === 'accept')
    assert.ok(accept)
    assert.equal(treeText(accept), '↑')
    assert.equal(accept.props['aria-label'], '接受预填')
    const refresh = findNode(hooks.latest(), (node) => node.props && node.props['data-auraf-prefill-action'] === 'refresh')
    assert.ok(refresh)
    assert.equal(treeText(refresh), '↻')
    assert.equal(refresh.props['aria-label'], '换一条')
    const dismiss = findNode(hooks.latest(), (node) => node.props && node.props['data-auraf-prefill-action'] === 'dismiss')
    assert.ok(dismiss)
    assert.equal(treeText(dismiss), '×')
    assert.equal(dismiss.props['aria-label'], '忽略预填')
    accept.props.onClick()
    assert.deepEqual(setDraft, ['下一句建议：先验证 390px 宽度？'])
    assert.deepEqual(submitted, [])
    assert.doesNotMatch(treeText(hooks.latest()), /模型推测/)

    // Rerender with a non-empty draft hides the stored suggestion; clearing
    // shows it again without another model call.
    inputState.draft = '用户已经写了一点'
    hooks.rerender()
    assert.doesNotMatch(treeText(hooks.latest()), /模型推测/)
    inputState.draft = ''
    hooks.rerender()
    assert.equal(fetched, 1, 'clearing a draft must not re-request the same idle window')
  } finally {
    globalThis.fetch = originalFetch
    if (originalDocument === undefined) delete globalThis.document
    else globalThis.document = originalDocument
  }
})

test('ignore hides the suggestion for the idle window and a new turn can request again', async () => {
  const originalFetch = globalThis.fetch
  let fetched = 0
  globalThis.fetch = async () => {
    fetched += 1
    return streamJson({ suggestion: `建议 ${fetched}`, turnKey: `k${fetched}` })
  }
  const hooks = createHookRuntime()
  const tested = definition.factory((name) => name === 'react' ? hooks.React : {})
  const prefs = createPrefs({ prefillEnabled: true })
  const sessionState = { openState: 'open', running: false, blank: false, awaitingFirstTurn: false }
  const inputState = { phase: 'plain', draft: '', attachmentIds: [], occurrences: [] }
  const props = {
    prefs,
    sessionId: 'session-a',
    useSession: (selector) => selector(sessionState),
    useInput: (selector) => selector(inputState),
    inputActions: { setDraft: () => {}, submit: () => {} },
  }
  try {
    hooks.mount(() => tested.__test.PrefillDock(props))
    await new Promise((resolve) => setTimeout(resolve, 20))
    assert.equal(fetched, 1)
    const dismiss = findNode(hooks.latest(), (node) => node.props && node.props['data-auraf-prefill-action'] === 'dismiss')
    assert.ok(dismiss)
    dismiss.props.onClick()
    assert.doesNotMatch(treeText(hooks.latest()), /模型推测/)
    hooks.rerender()
    assert.equal(fetched, 1)
    // A new turn starts and ends: suggestions are allowed again.
    sessionState.running = true
    hooks.rerender()
    sessionState.running = false
    hooks.rerender()
    await new Promise((resolve) => setTimeout(resolve, 20))
    assert.equal(fetched, 2)
    assert.match(treeText(hooks.latest()), /建议 2/)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('refresh asks for another suggestion for the same idle window and replaces the shown text', async () => {
  const originalFetch = globalThis.fetch
  const originalDocument = globalThis.document
  globalThis.document = { querySelector: () => null }
  const calls = []
  globalThis.fetch = async (_url, init) => {
    calls.push(JSON.parse(init.body))
    return streamJson({ suggestion: calls.length === 1 ? '第一条建议' : '换过的建议', turnKey: 'k1' })
  }
  const hooks = createHookRuntime()
  const tested = definition.factory((name) => name === 'react' ? hooks.React : {})
  const prefs = createPrefs({ prefillEnabled: true })
  const sessionState = { openState: 'open', running: false, blank: false, awaitingFirstTurn: false }
  const inputState = { phase: 'plain', draft: '', attachmentIds: [], occurrences: [] }
  const setDraft = []
  try {
    hooks.mount(() => tested.__test.PrefillDock({
      prefs,
      sessionId: 'session-a',
      useSession: (selector) => selector(sessionState),
      useInput: (selector) => selector(inputState),
      inputActions: { setDraft: (value) => setDraft.push(value), submit: () => {} },
    }))
    await new Promise((resolve) => setTimeout(resolve, 20))
    assert.equal(calls.length, 1)
    assert.equal(calls[0].refresh, undefined)
    const refresh = findNode(hooks.latest(), (node) => node.props && node.props['data-auraf-prefill-action'] === 'refresh')
    assert.ok(refresh)
    refresh.props.onClick()
    await new Promise((resolve) => setTimeout(resolve, 20))
    assert.equal(calls.length, 2)
    assert.equal(calls[1].refresh, true)
    const text = treeText(hooks.latest())
    assert.match(text, /换过的建议/)
    assert.doesNotMatch(text, /第一条建议/)
    const accept = findNode(hooks.latest(), (node) => node.props && node.props['data-auraf-prefill-action'] === 'accept')
    accept.props.onClick()
    assert.deepEqual(setDraft, ['换过的建议'])
  } finally {
    globalThis.fetch = originalFetch
    if (originalDocument === undefined) delete globalThis.document
    else globalThis.document = originalDocument
  }
})
