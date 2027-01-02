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
        const previous = effects[effect.index]
        if (previous && typeof previous.cleanup === 'function') previous.cleanup()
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

function findAllNodes(node, predicate, matches = []) {
  if (!node || typeof node !== 'object') return matches
  if (Array.isArray(node)) {
    for (const child of node) findAllNodes(child, predicate, matches)
    return matches
  }
  if (predicate(node)) matches.push(node)
  for (const child of node.children ?? []) findAllNodes(child, predicate, matches)
  return matches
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
    return streamJson({ suggestions: ['  下一句建议？  ', '先补充一条验收标准。'], turnKey: 'abc123' })
  }
  try {
    assert.deepEqual(
      await requestPrefill('session-a', new AbortController().signal),
      { suggestions: ['下一句建议？', '先补充一条验收标准。'], turnKey: 'abc123' },
    )
    assert.deepEqual(requests[0], {
      url: '/auraf-prefill',
      method: 'POST',
      body: { sessionId: 'session-a' },
    })
    globalThis.fetch = async () => streamJson({ suggestions: null, turnKey: 'abc123' })
    assert.deepEqual(
      await requestPrefill('session-a', new AbortController().signal),
      { suggestions: null, turnKey: 'abc123' },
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

function createFakeDocument() {
  const listeners = new Map()
  return {
    addEventListener(type, listener) {
      if (!listeners.has(type)) listeners.set(type, new Set())
      listeners.get(type).add(listener)
    },
    removeEventListener(type, listener) {
      listeners.get(type)?.delete(listener)
    },
    listenerCount(type) {
      return listeners.get(type)?.size ?? 0
    },
    dispatchKeydown(init = {}) {
      const event = {
        key: 'Tab',
        shiftKey: false,
        ctrlKey: false,
        altKey: false,
        metaKey: false,
        isComposing: false,
        target: null,
        defaultPrevented: false,
        propagationStopped: false,
        preventDefault() { this.defaultPrevented = true },
        stopPropagation() { this.propagationStopped = true },
        ...init,
      }
      for (const listener of [...(listeners.get('keydown') ?? [])]) listener(event)
      return event
    },
    querySelector: () => null,
  }
}

const composerTarget = {
  closest(selector) {
    return selector === '[data-composer-input]' ? composerTarget : null
  },
}

const outsideTarget = {
  closest: () => null,
}

test('prefill registers its hint row in the full-width dock above the composer card', () => {
  const registered = []
  const injected = []
  const ctx = {
    aurafolio: { prefs: createPrefs({ prefillEnabled: true }) },
    slots: {
      inject(name, callback) {
        injected.push(name)
        callback()
      },
      register(options, component) {
        registered.push({ options, component })
        return () => {}
      },
    },
  }
  client.apply(ctx)
  assert.ok(injected.includes('conversation.input.dock'))
  assert.ok(!injected.includes('conversation.composer.dock'))
  const entry = registered.find((item) => item.options.name === 'conversation.input.dock')
  assert.ok(entry)
  assert.equal(entry.options.id, 'auraf-prefill')
  assert.equal(entry.options.order, 30)
  assert.equal(entry.component, PrefillDock)
})

test('prefill stays silent and never fetches while the Folio setting is off', async () => {
  const originalFetch = globalThis.fetch
  const originalDocument = globalThis.document
  let fetched = 0
  const fakeDocument = createFakeDocument()
  globalThis.document = fakeDocument
  globalThis.fetch = async () => { fetched += 1; return streamJson({ suggestions: ['不应出现', '也不应出现'], turnKey: 'k' }) }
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
    assert.equal(fakeDocument.listenerCount('keydown'), 0)
  } finally {
    globalThis.fetch = originalFetch
    if (originalDocument === undefined) delete globalThis.document
    else globalThis.document = originalDocument
  }
})

test('enabled prefill shows two selectable suggestions above the composer, hides on typing and returns when cleared', async () => {
  const originalFetch = globalThis.fetch
  const originalDocument = globalThis.document
  let fetched = 0
  const fakeDocument = createFakeDocument()
  globalThis.fetch = async () => {
    fetched += 1
    return streamJson({ suggestions: ['下一句建议：先验证 390px 宽度？', '先补充一条验收标准再继续。'], turnKey: 'k1' })
  }
  globalThis.document = fakeDocument
  const hooks = createHookRuntime()
  const tested = definition.factory((name) => name === 'react' ? hooks.React : {})
  const prefs = createPrefs({ prefillEnabled: true })
  const sessionState = { openState: 'open', running: false, blank: false, awaitingFirstTurn: false }
  const inputState = { phase: 'plain', draft: '', draftRev: 1, attachmentIds: [], occurrences: [] }
  const calls = []
  const props = {
    prefs,
    sessionId: 'session-a',
    useSession: (selector) => selector(sessionState),
    useInput: (selector) => selector(inputState),
    inputActions: {
      setDraft: (value) => calls.push(['setDraft', value]),
      submit: () => calls.push(['submit']),
    },
  }
  try {
    hooks.mount(() => tested.__test.PrefillDock(props))
    await new Promise((resolve) => setTimeout(resolve, 20))
    assert.equal(fetched, 1)
    const text = treeText(hooks.latest())
    assert.match(text, /下一句建议：先验证 390px 宽度？/)
    assert.match(text, /先补充一条验收标准再继续。/)
    assert.doesNotMatch(text, /模型推测|Tab 直接发送|直接发送/)
    assert.doesNotMatch(text, /你可能想接着问/)
    const hint = findNode(hooks.latest(), (node) => node.props && 'data-auraf-prefill' in node.props)
    assert.ok(hint)
    assert.equal(hint.props['aria-label'], '预填建议')
    assert.equal(hint.children.filter((node) => node && typeof node === 'object' && node.type !== 'style').length, 2)
    const items = findAllNodes(hooks.latest(), (node) => node.props && node.props['data-auraf-prefill-item'] !== undefined)
    assert.equal(items.length, 2)
    assert.equal(items[0].props['data-selected'], 'true')
    assert.equal(items[1].props['data-selected'], 'false')
    assert.equal(treeText(items[0]), '下一句建议：先验证 390px 宽度？')
    assert.equal(treeText(items[1]), '先补充一条验收标准再继续。')
    const sendButton = findNode(hooks.latest(), (node) => node.props && node.props['data-auraf-prefill-send'] !== undefined)
    assert.ok(sendButton)
    assert.equal(sendButton.type, 'button')
    assert.equal(treeText(sendButton), '↑')
    assert.equal(sendButton.props['aria-label'], '发送选中的预填建议')
    assert.equal(findNode(hooks.latest(), (node) => node.props && node.props.className === 'auraf-prefill-text'), null)
    assert.equal(findNode(hooks.latest(), (node) => node.props && /auraf-prefill-(tag|tab)/.test(node.props.className || '')), null)
    assert.equal(findNode(hooks.latest(), (node) => node.props && 'data-auraf-prefill-action' in node.props), null)
    assert.equal(fakeDocument.listenerCount('keydown'), 1)
    assert.deepEqual(calls, [])

    // A non-empty draft hides the stored hint; clearing shows it again without
    // another model call. The hint must not touch the draft by itself.
    inputState.draft = '用户已经写了一点'
    hooks.rerender()
    assert.equal(treeText(hooks.latest()), '')
    assert.equal(fakeDocument.listenerCount('keydown'), 0)
    inputState.draft = ''
    hooks.rerender()
    assert.equal(fetched, 1, 'clearing a draft must not re-request the same idle window')
    assert.match(treeText(hooks.latest()), /下一句建议：先验证 390px 宽度？/)
    assert.match(treeText(hooks.latest()), /先补充一条验收标准再继续。/)
    assert.deepEqual(calls, [], 'showing the hint must not write or submit the draft')
  } finally {
    globalThis.fetch = originalFetch
    if (originalDocument === undefined) delete globalThis.document
    else globalThis.document = originalDocument
  }
})

test('prefill requests as soon as the previous turn ends even if the user is already typing', async () => {
  const originalFetch = globalThis.fetch
  const originalDocument = globalThis.document
  const fakeDocument = createFakeDocument()
  globalThis.document = fakeDocument
  let fetched = 0
  globalThis.fetch = async () => {
    fetched += 1
    return streamJson({ suggestions: ['先补一个回归测试。', '再确认这个场景的预期行为。'], turnKey: 'k1' })
  }
  const hooks = createHookRuntime()
  const tested = definition.factory((name) => name === 'react' ? hooks.React : {})
  const prefs = createPrefs({ prefillEnabled: true })
  const sessionState = {
    openState: 'open', running: true, blank: false, awaitingFirstTurn: false, pendingSubmissions: [],
  }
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
    assert.equal(fetched, 0, 'no prefill while the previous turn is still running')

    // The user starts typing before the turn ends. The turn then finishes: the
    // hint is fetched anyway, even though the draft is not empty.
    inputState.draft = '我已经在输入自己的下一句了'
    sessionState.running = false
    hooks.rerender()
    await new Promise((resolve) => setTimeout(resolve, 20))
    assert.equal(fetched, 1)
    assert.equal(treeText(hooks.latest()), '', 'hint stays hidden while the draft has text')

    // Clearing the draft reveals the suggestion fetched at turn end; it does
    // not wait for a submission gap to request anything.
    inputState.draft = ''
    hooks.rerender()
    await new Promise((resolve) => setTimeout(resolve, 10))
    assert.equal(fetched, 1)
    assert.match(treeText(hooks.latest()), /先补一个回归测试。/)
  } finally {
    globalThis.fetch = originalFetch
    if (originalDocument === undefined) delete globalThis.document
    else globalThis.document = originalDocument
  }
})

test('the previous hint is hidden while sending or pending and never flashes before the next turn ends', async () => {
  const originalFetch = globalThis.fetch
  const originalDocument = globalThis.document
  const fakeDocument = createFakeDocument()
  globalThis.document = fakeDocument
  let fetched = 0
  globalThis.fetch = async () => {
    fetched += 1
    return streamJson({ suggestions: [`建议 ${fetched}`, `备选 ${fetched}`], turnKey: `k${fetched}` })
  }
  const hooks = createHookRuntime()
  const tested = definition.factory((name) => name === 'react' ? hooks.React : {})
  const prefs = createPrefs({ prefillEnabled: true })
  const sessionState = {
    openState: 'open', running: false, blank: false, awaitingFirstTurn: false, pendingSubmissions: [],
  }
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
    assert.equal(fetched, 1)
    assert.match(treeText(hooks.latest()), /建议 1/)

    // The user typed and pressed Enter: the composer is submitting and the
    // draft is already empty, but the old hint must not flash back.
    inputState.phase = 'sending'
    inputState.draft = ''
    hooks.rerender()
    await new Promise((resolve) => setTimeout(resolve, 10))
    assert.equal(treeText(hooks.latest()), '')
    assert.equal(fetched, 1)

    // The Host accepted the message, but the new turn has not started yet:
    // the pending submission keeps the idle suggestion suppressed and asks
    // for nothing.
    inputState.phase = 'plain'
    sessionState.pendingSubmissions = [{ requestId: 'r1', text: '用户的新消息' }]
    hooks.rerender()
    await new Promise((resolve) => setTimeout(resolve, 20))
    assert.equal(treeText(hooks.latest()), '')
    assert.equal(fetched, 1)

    sessionState.running = true
    sessionState.pendingSubmissions = []
    hooks.rerender()
    await new Promise((resolve) => setTimeout(resolve, 20))
    assert.equal(treeText(hooks.latest()), '')
    assert.equal(fetched, 1)

    // Only a completed new turn requests and shows the next suggestion.
    sessionState.running = false
    hooks.rerender()
    await new Promise((resolve) => setTimeout(resolve, 20))
    assert.equal(fetched, 2)
    assert.match(treeText(hooks.latest()), /建议 2/)
    assert.match(treeText(hooks.latest()), /备选 2/)
    assert.doesNotMatch(treeText(hooks.latest()), /建议 1|备选 1/)
  } finally {
    globalThis.fetch = originalFetch
    if (originalDocument === undefined) delete globalThis.document
    else globalThis.document = originalDocument
  }
})

test('Tab in the focused empty composer sends the suggestion once without leaving it in the draft', async () => {
  const originalFetch = globalThis.fetch
  const originalDocument = globalThis.document
  const fakeDocument = createFakeDocument()
  globalThis.document = fakeDocument
  globalThis.fetch = async () => streamJson({ suggestions: ['把这一步写成测试再继续。', '先补一条验收标准再继续。'], turnKey: 'k1' })
  const hooks = createHookRuntime()
  const tested = definition.factory((name) => name === 'react' ? hooks.React : {})
  const prefs = createPrefs({ prefillEnabled: true })
  const sessionState = { openState: 'open', running: false, blank: false, awaitingFirstTurn: false }
  const inputState = { phase: 'plain', draft: '', attachmentIds: [], occurrences: [] }
  const calls = []
  try {
    hooks.mount(() => tested.__test.PrefillDock({
      prefs,
      sessionId: 'session-a',
      useSession: (selector) => selector(sessionState),
      useInput: (selector) => selector(inputState),
      inputActions: {
        setDraft: (value) => calls.push(['setDraft', value]),
        submit: () => calls.push(['submit']),
      },
    }))
    await new Promise((resolve) => setTimeout(resolve, 20))
    assert.match(treeText(hooks.latest()), /把这一步写成测试再继续。/)

    const outside = fakeDocument.dispatchKeydown({ target: outsideTarget })
    assert.equal(outside.defaultPrevented, false)
    const shifted = fakeDocument.dispatchKeydown({ target: composerTarget, shiftKey: true })
    assert.equal(shifted.defaultPrevented, false)
    const modified = fakeDocument.dispatchKeydown({ target: composerTarget, ctrlKey: true })
    assert.equal(modified.defaultPrevented, false)
    const enter = fakeDocument.dispatchKeydown({ target: composerTarget, key: 'Enter' })
    assert.equal(enter.defaultPrevented, false)
    const composing = fakeDocument.dispatchKeydown({ target: composerTarget, isComposing: true })
    assert.equal(composing.defaultPrevented, false)
    const composingLegacy = fakeDocument.dispatchKeydown({ target: composerTarget, keyCode: 229 })
    assert.equal(composingLegacy.defaultPrevented, false)
    assert.deepEqual(calls, [])

    const sent = fakeDocument.dispatchKeydown({ target: composerTarget })
    assert.equal(sent.defaultPrevented, true)
    assert.deepEqual(calls, [
      ['setDraft', '把这一步写成测试再继续。'],
      ['submit'],
    ])
    assert.equal(treeText(hooks.latest()), '')
    assert.equal(fakeDocument.listenerCount('keydown'), 0)

    // A second Tab cannot send again while no hint is shown.
    const again = fakeDocument.dispatchKeydown({ target: composerTarget })
    assert.equal(again.defaultPrevented, false)
    assert.deepEqual(calls, [
      ['setDraft', '把这一步写成测试再继续。'],
      ['submit'],
    ])
  } finally {
    globalThis.fetch = originalFetch
    if (originalDocument === undefined) delete globalThis.document
    else globalThis.document = originalDocument
  }
})

test('Up/Down in the focused empty composer selects which suggestion Tab sends', async () => {
  const originalFetch = globalThis.fetch
  const originalDocument = globalThis.document
  const fakeDocument = createFakeDocument()
  globalThis.document = fakeDocument
  globalThis.fetch = async () => streamJson({ suggestions: ['第一条建议。', '第二条建议。'], turnKey: 'k1' })
  const hooks = createHookRuntime()
  const tested = definition.factory((name) => name === 'react' ? hooks.React : {})
  const prefs = createPrefs({ prefillEnabled: true })
  const sessionState = { openState: 'open', running: false, blank: false, awaitingFirstTurn: false }
  const inputState = { phase: 'plain', draft: '', attachmentIds: [], occurrences: [] }
  const calls = []
  const items = () => findAllNodes(hooks.latest(), (node) => node.props && node.props['data-auraf-prefill-item'] !== undefined)
  try {
    hooks.mount(() => tested.__test.PrefillDock({
      prefs,
      sessionId: 'session-a',
      useSession: (selector) => selector(sessionState),
      useInput: (selector) => selector(inputState),
      inputActions: {
        setDraft: (value) => calls.push(['setDraft', value]),
        submit: () => calls.push(['submit']),
      },
    }))
    await new Promise((resolve) => setTimeout(resolve, 20))
    assert.deepEqual(items().map((node) => node.props['data-selected']), ['true', 'false'])

    const down = fakeDocument.dispatchKeydown({ key: 'ArrowDown', target: composerTarget })
    assert.equal(down.defaultPrevented, true)
    assert.equal(down.propagationStopped, true, 'handled ArrowDown must not reach the host history recall')
    assert.deepEqual(items().map((node) => node.props['data-selected']), ['false', 'true'])

    const downAgain = fakeDocument.dispatchKeydown({ key: 'ArrowDown', target: composerTarget })
    assert.equal(downAgain.defaultPrevented, true)
    assert.equal(downAgain.propagationStopped, true)
    assert.deepEqual(items().map((node) => node.props['data-selected']), ['false', 'true'])

    const shifted = fakeDocument.dispatchKeydown({ key: 'ArrowUp', shiftKey: true, target: composerTarget })
    assert.equal(shifted.defaultPrevented, false)
    assert.equal(shifted.propagationStopped, false)
    assert.deepEqual(items().map((node) => node.props['data-selected']), ['false', 'true'])

    const up = fakeDocument.dispatchKeydown({ key: 'ArrowUp', target: composerTarget })
    assert.equal(up.defaultPrevented, true)
    assert.equal(up.propagationStopped, true, 'handled ArrowUp must not recall the host composer history')
    assert.deepEqual(items().map((node) => node.props['data-selected']), ['true', 'false'])

    const outside = fakeDocument.dispatchKeydown({ key: 'ArrowDown', target: outsideTarget })
    assert.equal(outside.defaultPrevented, false)
    assert.equal(outside.propagationStopped, false)
    assert.deepEqual(items().map((node) => node.props['data-selected']), ['true', 'false'])

    fakeDocument.dispatchKeydown({ key: 'ArrowDown', target: composerTarget })
    assert.deepEqual(items().map((node) => node.props['data-selected']), ['false', 'true'])
    assert.deepEqual(calls, [])

    const sent = fakeDocument.dispatchKeydown({ target: composerTarget })
    assert.equal(sent.defaultPrevented, true)
    assert.equal(sent.propagationStopped, true)
    assert.deepEqual(calls, [
      ['setDraft', '第二条建议。'],
      ['submit'],
    ])
    assert.equal(treeText(hooks.latest()), '')
  } finally {
    globalThis.fetch = originalFetch
    if (originalDocument === undefined) delete globalThis.document
    else globalThis.document = originalDocument
  }
})

test('clicking a suggestion selects it and the up-arrow button sends the selected one', async () => {
  const originalFetch = globalThis.fetch
  const originalDocument = globalThis.document
  const fakeDocument = createFakeDocument()
  globalThis.document = fakeDocument
  globalThis.fetch = async () => streamJson({ suggestions: ['第一条建议。', '第二条建议。'], turnKey: 'k1' })
  const hooks = createHookRuntime()
  const tested = definition.factory((name) => name === 'react' ? hooks.React : {})
  const prefs = createPrefs({ prefillEnabled: true })
  const sessionState = { openState: 'open', running: false, blank: false, awaitingFirstTurn: false }
  const inputState = { phase: 'plain', draft: '', attachmentIds: [], occurrences: [] }
  const calls = []
  const items = () => findAllNodes(hooks.latest(), (node) => node.props && node.props['data-auraf-prefill-item'] !== undefined)
  try {
    hooks.mount(() => tested.__test.PrefillDock({
      prefs,
      sessionId: 'session-a',
      useSession: (selector) => selector(sessionState),
      useInput: (selector) => selector(inputState),
      inputActions: {
        setDraft: (value) => calls.push(['setDraft', value]),
        submit: () => calls.push(['submit']),
      },
    }))
    await new Promise((resolve) => setTimeout(resolve, 20))
    let mouseDownPrevented = false
    items()[1].props.onMouseDown({ preventDefault() { mouseDownPrevented = true } })
    assert.equal(mouseDownPrevented, true)
    items()[1].props.onClick()
    assert.deepEqual(items().map((node) => node.props['data-selected']), ['false', 'true'])
    assert.deepEqual(calls, [], 'selecting a suggestion must not send it')

    const sendButton = findNode(hooks.latest(), (node) => node.props && node.props['data-auraf-prefill-send'] !== undefined)
    assert.ok(sendButton)
    assert.equal(treeText(sendButton), '↑')
    sendButton.props.onClick()
    assert.deepEqual(calls, [
      ['setDraft', '第二条建议。'],
      ['submit'],
    ])
    assert.equal(treeText(hooks.latest()), '')
  } finally {
    globalThis.fetch = originalFetch
    if (originalDocument === undefined) delete globalThis.document
    else globalThis.document = originalDocument
  }
})

test('a new completed turn requests a fresh suggestion after the previous hint is sent', async () => {
  const originalFetch = globalThis.fetch
  const originalDocument = globalThis.document
  const fakeDocument = createFakeDocument()
  globalThis.document = fakeDocument
  let fetched = 0
  globalThis.fetch = async () => {
    fetched += 1
    return streamJson({ suggestions: [`建议 ${fetched}`, `备选 ${fetched}`], turnKey: `k${fetched}` })
  }
  const hooks = createHookRuntime()
  const tested = definition.factory((name) => name === 'react' ? hooks.React : {})
  const prefs = createPrefs({ prefillEnabled: true })
  const sessionState = { openState: 'open', running: false, blank: false, awaitingFirstTurn: false }
  const inputState = { phase: 'plain', draft: '', attachmentIds: [], occurrences: [] }
  const calls = []
  const props = {
    prefs,
    sessionId: 'session-a',
    useSession: (selector) => selector(sessionState),
    useInput: (selector) => selector(inputState),
    inputActions: {
      setDraft: (value) => calls.push(['setDraft', value]),
      submit: () => calls.push(['submit']),
    },
  }
  try {
    hooks.mount(() => tested.__test.PrefillDock(props))
    await new Promise((resolve) => setTimeout(resolve, 20))
    assert.equal(fetched, 1)
    const sent = fakeDocument.dispatchKeydown({ target: composerTarget })
    assert.equal(sent.defaultPrevented, true)
    assert.equal(treeText(hooks.latest()), '')
    assert.deepEqual(calls, [
      ['setDraft', '建议 1'],
      ['submit'],
    ])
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
    if (originalDocument === undefined) delete globalThis.document
    else globalThis.document = originalDocument
  }
})
