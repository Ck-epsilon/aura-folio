import assert from 'node:assert/strict'
import { test } from 'node:test'

let definition
const previousWindow = globalThis.window
globalThis.window = {
  __ModuleLoader__: { load(value) { definition = value } },
  confirm: () => true,
}
await import('../client.js')
if (previousWindow === undefined) delete globalThis.window
else globalThis.window = previousWindow

const client = definition.factory(() => ({}))
const { resolveWorkspaceId, shouldConsumeAutoOpen, requestAlignment } = client.__test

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

function collectNodes(node, predicate, out = []) {
  if (!node || typeof node !== 'object') return out
  if (Array.isArray(node)) {
    for (const item of node) collectNodes(item, predicate, out)
    return out
  }
  if (predicate(node)) out.push(node)
  for (const child of node.children ?? []) collectNodes(child, predicate, out)
  return out
}

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: { 'content-type': 'application/json' } })
}

const STAGES = [
  { id: 'domain', label: '领域测绘', state: 'done' },
  { id: 'terms', label: '术语提炼', state: 'done' },
  { id: 'reframe', label: '问题重构', state: 'current' },
  { id: 'reverse', label: '反向对齐', state: 'pending' },
  { id: 'finalize', label: '成稿收敛', state: 'pending' },
]

function activeSnapshot() {
  return {
    alignmentId: 'align-a',
    workspaceId: 'ws-a',
    status: 'active',
    stage: 'reframe',
    stages: STAGES,
    message: '正在确认首版范围。',
    turn: 1,
    artifacts: {
      domain: {
        hypotheses: ['输入层设计'],
        dimensions: ['范围'],
        facts: [{ text: '示例事实', status: 'verified', sources: [{ url: 'https://example.test/a', title: '示例来源', status: '外部来源' }] }],
        unverified: ['待核实项'],
      },
      terms: [{ canonicalName: '对齐', definition: '多轮收敛', status: '外部来源' }],
      framework: { recommended: '先做最小闭环', alternatives: ['先做笔记'], scope: '输入层', nonGoals: ['XMind 双向实时编辑'] },
      confirmations: [{ key: 'goal', label: '目标', value: '最小闭环', state: 'confirmed' }],
      finalDraft: null,
      notes: { noteId: 'note-a', termCount: 1 },
    },
    question: {
      id: 'q-1',
      title: '首版最想先收敛哪一项？',
      why: '决定范围',
      options: [
        { id: 'A', label: '输入层最小闭环', detail: '尽快验收', recommended: true },
        { id: 'B', label: '先做笔记编辑器', detail: '推迟对齐', recommended: false },
      ],
      multiple: false,
    },
    history: [],
    sessionContext: { read: true, messageCount: 2, truncated: false },
  }
}

function finalSnapshot() {
  return {
    ...activeSnapshot(),
    status: 'final',
    stage: 'finalize',
    stages: STAGES.map((stage) => ({ ...stage, state: 'done' })),
    question: null,
    message: '已生成最终输入稿。',
    turn: 2,
    artifacts: {
      ...activeSnapshot().artifacts,
      finalDraft: '最终输入稿：范围、约束、验收条件与已知假设。',
    },
  }
}

test('workspace resolution prefers the workspace accounting this session and falls back to a unique cwd match', () => {
  const workspaces = [
    { workspaceId: 'ws-a', id: 'ws-a', sessionIds: ['session-x'], path: 'E:\\Work\\Alpha' },
    { workspaceId: 'ws-b', id: 'ws-b', sessionIds: ['session-y'], path: 'E:\\Work\\Beta' },
    { workspaceId: 'ws-c', id: 'ws-c', sessionIds: [], path: 'C:\\Shared' },
    { workspaceId: 'ws-d', id: 'ws-d', sessionIds: [], path: 'C:\\Shared' },
  ]
  assert.equal(resolveWorkspaceId(workspaces, 'session-y', { workspaceId: 'ws-a', cwd: 'E:\\Work\\Alpha' }), 'ws-b')
  assert.equal(resolveWorkspaceId(workspaces, 'session-missing', { cwd: 'E:\\Work\\Alpha' }), 'ws-a')
  assert.equal(resolveWorkspaceId(workspaces, 'session-missing', { cwd: 'e:/work/beta/' }), 'ws-b')
  assert.equal(resolveWorkspaceId(workspaces, 'session-missing', { cwd: 'C:\\Shared' }), '', 'two workspaces sharing one folder are ambiguous')
  assert.equal(resolveWorkspaceId(workspaces, 'session-missing', { workspaceId: 'ws-a' }), '', 'a workspaceId not present on the real SessionSummary is not trusted')
  assert.equal(resolveWorkspaceId(workspaces, 'session-missing', null), '')
})

test('auto-open requests only target the matching new or reused session and expire', () => {
  const pending = { sessionId: 'session-new', at: 1000 }
  assert.equal(shouldConsumeAutoOpen(pending, 'session-new', 500, 2000), true, 'a reused blank mounted before the request still matches by session id')
  assert.equal(shouldConsumeAutoOpen(pending, 'session-old', 500, 2000), false)
  const generic = { sessionId: '', at: 1000 }
  assert.equal(shouldConsumeAutoOpen(generic, 'session-new', 1500, 2000), true)
  assert.equal(shouldConsumeAutoOpen(generic, 'session-old', 500, 2000), false, 'a session mounted before a target-less request must not steal it')
  assert.equal(shouldConsumeAutoOpen(pending, 'session-new', 500, 1000 + 15001), false, 'expired requests are ignored')
  assert.equal(shouldConsumeAutoOpen(null, 'session-new', 500), false)
})

test('requestAlignment posts JSON and surfaces server errors', async () => {
  const originalFetch = globalThis.fetch
  const calls = []
  globalThis.fetch = async (url, init) => {
    calls.push({ url, method: init.method, body: JSON.parse(init.body) })
    if (calls.length === 1) return jsonResponse({ ok: true })
    return jsonResponse({ error: '模型不可用' }, 502)
  }
  try {
    assert.deepEqual(await requestAlignment({ action: 'start', workspaceId: 'ws-a' }), { ok: true })
    assert.deepEqual(calls[0], { url: '/auraf-alignment', method: 'POST', body: { action: 'start', workspaceId: 'ws-a' } })
    await assert.rejects(requestAlignment({ action: 'reply' }), /模型不可用/)
  } finally {
    globalThis.fetch = originalFetch
  }
})

test('alignment control opens the drawer, asks a question and fills only the final draft', async () => {
  const originalFetch = globalThis.fetch
  const originalDocument = globalThis.document
  const originalWindow = globalThis.window
  const hooks = createHookRuntime()
  const tested = definition.factory((name) => {
    if (name === 'react') return hooks.React
    if (name === 'react-dom') return { createPortal: (node) => node }
    if (name === '@deepseek-ai/dsh-client-ui-primitives/client') return { Button: 'button' }
    return {}
  })
  globalThis.document = {
    body: {},
    querySelector: () => null,
    addEventListener: () => {},
    removeEventListener: () => {},
  }
  globalThis.window = { confirm: () => true }
  const fetches = []
  const setDraft = []
  const submitted = []
  globalThis.fetch = async (url, init) => {
    const body = JSON.parse(init.body)
    fetches.push(body)
    if (body.action === 'start') return jsonResponse(activeSnapshot())
    if (body.action === 'reply') return jsonResponse(finalSnapshot())
    return jsonResponse({ ok: true })
  }
  try {
    hooks.mount(() => tested.__test.AlignmentControl({
      sessionId: 'session-x',
      useInput: (selector) => selector({ draft: '给 Folio 加一个对齐流程', draftRev: 1, phase: 'plain', attachmentIds: [], occurrences: [] }),
      inputActions: { setDraft: (value) => setDraft.push(value), submit: () => submitted.push('submit') },
      useWorkspaces: (selector) => selector({ items: [{ workspaceId: 'ws-a', id: 'ws-a', title: 'aura-folio', sessionIds: ['session-x'] }] }),
      useSessions: (selector) => selector({ byId: {} }),
    }))
    const trigger = findNode(hooks.latest(), (node) => node.props && node.props['data-auraf-alignment-button'] !== undefined)
    assert.ok(trigger)
    assert.equal(treeText(trigger), '对齐')
    trigger.props.onClick()
    await new Promise((resolve) => setTimeout(resolve, 30))
    assert.equal(fetches[0].action, 'start')
    assert.equal(fetches[0].workspaceId, 'ws-a')
    assert.equal(fetches[0].draft, '给 Folio 加一个对齐流程')
    assert.equal(fetches[0].sessionId, 'session-x')
    const startChip = findNode(hooks.latest(), (node) => node.props && node.props['data-auraf-align-start'] !== undefined)
    assert.ok(startChip, 'the drawer shows which draft started the alignment')
    assert.match(treeText(startChip), /起点草稿：给 Folio 加一个对齐流程/)
    const contextChip = findNode(hooks.latest(), (node) => node.props && node.props['data-auraf-align-session-context'] !== undefined)
    assert.ok(contextChip, 'the drawer shows how much current-session context was read')
    assert.match(treeText(contextChip), /当前会话上下文：最近 2 条对话/)
    assert.match(treeText(hooks.latest()), /只读取当前会话，不写入 DSH 会话历史/)
    assert.ok(findNode(hooks.latest(), (node) => node.type === 'button' && node.props && node.props['data-auraf-align-empty-start'] !== undefined))
    const stageButton = (label) => findNode(hooks.latest(), (node) => node.type === 'button'
      && node.props && typeof node.props.className === 'string'
      && node.props.className.includes('auraf-align-stage') && treeText(node).includes(label))
    assert.ok(findNode(hooks.latest(), (node) => node.props && node.props.className === 'auraf-align-resizer'))
    assert.ok(stageButton('术语提炼'))
    stageButton('术语提炼').props.onClick()
    assert.match(treeText(hooks.latest()), /术语已写入工作区笔记/)
    stageButton('领域测绘').props.onClick()
    assert.match(treeText(hooks.latest()), /领域假设/)
    stageButton('反向对齐').props.onClick()
    assert.match(treeText(hooks.latest()), /反向对齐 · 临时确认清单/)
    const fullscreenButton = findNode(hooks.latest(), (node) => node.type === 'button' && node.props && node.props['aria-label'] === '全屏')
    assert.ok(fullscreenButton)
    fullscreenButton.props.onClick()
    const fullDrawer = findNode(hooks.latest(), (node) => node.props && node.props['data-auraf-alignment-drawer'] !== undefined)
    assert.match(fullDrawer.props.className, /fullscreen/)
    assert.ok(findNode(hooks.latest(), (node) => node.props && node.props['aria-label'] === '退出全屏'))
    stageButton('问题重构').props.onClick()
    const text = treeText(hooks.latest())
    assert.match(text, /首版最想先收敛哪一项？/)
    assert.match(text, /输入层最小闭环/)
    assert.match(text, /推荐/)
    assert.doesNotMatch(text, /不知道，先调查/)
    const drawer = findNode(hooks.latest(), (node) => node.props && node.props['data-auraf-alignment-drawer'] !== undefined)
    assert.ok(drawer)

    const radio = findNode(hooks.latest(), (node) => node.type === 'input' && node.props && node.props.type === 'radio')
    assert.ok(radio)
    radio.props.onChange()
    hooks.rerender()
    const submit = findNode(hooks.latest(), (node) => node.type === 'button' && treeText(node) === '提交这一答')
    assert.ok(submit)
    assert.equal(submit.props.disabled, false)
    submit.props.onClick()
    await new Promise((resolve) => setTimeout(resolve, 30))
    assert.equal(fetches[1].action, 'reply')
    assert.equal(fetches[1].answerType, 'option')
    assert.equal(fetches[1].optionId, 'A')

    const finalInput = findNode(hooks.latest(), (node) => node.type === 'textarea' && node.props && node.props['aria-label'] === '最终输入稿')
    assert.ok(finalInput)
    assert.equal(finalInput.props.value, '最终输入稿：范围、约束、验收条件与已知假设。')
    const fill = findNode(hooks.latest(), (node) => node.type === 'button' && treeText(node) === '填入输入框')
    assert.ok(fill)
    fill.props.onClick()
    assert.deepEqual(setDraft, ['最终输入稿：范围、约束、验收条件与已知假设。'])
    assert.deepEqual(submitted, [])
  } finally {
    globalThis.fetch = originalFetch
    if (originalDocument === undefined) delete globalThis.document
    else globalThis.document = originalDocument
    if (originalWindow === undefined) delete globalThis.window
    else globalThis.window = originalWindow
  }
})

test('alignment shows only two sources by default, expands all, and supports multi-select plus free text', async () => {
  const originalFetch = globalThis.fetch
  const originalDocument = globalThis.document
  const originalWindow = globalThis.window
  const hooks = createHookRuntime()
  const tested = definition.factory((name) => {
    if (name === 'react') return hooks.React
    if (name === 'react-dom') return { createPortal: (node) => node }
    if (name === '@deepseek-ai/dsh-client-ui-primitives/client') return { Button: 'button' }
    return {}
  })
  globalThis.document = { body: {}, querySelector: () => null, addEventListener: () => {}, removeEventListener: () => {} }
  globalThis.window = { confirm: () => true }
  const fetches = []
  globalThis.fetch = async (url, init) => {
    const body = JSON.parse(init.body)
    fetches.push(body)
    if (body.action === 'start') {
      const snapshot = activeSnapshot()
      snapshot.question = {
        id: 'q-multi',
        title: '这次要覆盖哪些范围？',
        why: '决定边界',
        multiple: true,
        options: [{ id: 'A', label: '整理' }, { id: 'B', label: '预填' }, { id: 'C', label: '对齐' }],
      }
      snapshot.artifacts.domain = {
        hypotheses: ['输入层'],
        dimensions: ['范围'],
        unverified: [],
        facts: [{
          text: '示例事实',
          status: 'verified',
          sources: [
            { url: 'https://example.test/1', title: '来源一', status: '外部来源' },
            { url: 'https://example.test/2', title: '来源二', status: '外部来源' },
            { url: 'https://example.test/3', title: '来源三', status: '外部来源' },
          ],
        }],
      }
      return jsonResponse(snapshot)
    }
    return jsonResponse(finalSnapshot())
  }
  try {
    hooks.mount(() => tested.__test.AlignmentControl({
      sessionId: 'session-x',
      useInput: (selector) => selector({ draft: '', draftRev: 1, phase: 'plain', attachmentIds: [], occurrences: [] }),
      inputActions: { setDraft: () => {}, submit: () => {} },
      useWorkspaces: (selector) => selector({ items: [{ workspaceId: 'ws-a', id: 'ws-a', title: 'aura-folio', sessionIds: ['session-x'] }] }),
      useSessions: (selector) => selector({ byId: {} }),
    }))
    const trigger = findNode(hooks.latest(), (node) => node.props && node.props['data-auraf-alignment-button'] !== undefined)
    trigger.props.onClick()
    await new Promise((resolve) => setTimeout(resolve, 30))

    const stageButton = (label) => findNode(hooks.latest(), (node) => node.type === 'button'
      && node.props && typeof node.props.className === 'string'
      && node.props.className.includes('auraf-align-stage') && treeText(node).includes(label))
    stageButton('领域测绘').props.onClick()
    let text = treeText(hooks.latest())
    assert.match(text, /来源一/)
    assert.match(text, /来源二/)
    assert.doesNotMatch(text, /来源三/)
    const expand = findNode(hooks.latest(), (node) => node.type === 'button' && treeText(node) === '查看全部 3 条依据')
    assert.ok(expand)
    expand.props.onClick()
    text = treeText(hooks.latest())
    assert.match(text, /来源三/)
    assert.match(text, /收起依据/)

    const checkboxes = collectNodes(hooks.latest(), (node) => node.type === 'input' && node.props && node.props.type === 'checkbox')
    assert.equal(checkboxes.length, 3)
    checkboxes[0].props.onChange()
    collectNodes(hooks.latest(), (node) => node.type === 'input' && node.props && node.props.type === 'checkbox')[1].props.onChange()
    const otherInput = findNode(hooks.latest(), (node) => node.type === 'input' && node.props && node.props['aria-label'] === '其他自由文本')
    assert.ok(otherInput)
    otherInput.props.onChange({ target: { value: '并保留设置开关' } })
    hooks.rerender()
    const submit = findNode(hooks.latest(), (node) => node.type === 'button' && treeText(node) === '提交这一答')
    assert.equal(submit.props.disabled, false)
    submit.props.onClick()
    await new Promise((resolve) => setTimeout(resolve, 30))
    assert.equal(fetches[1].answerType, 'options')
    assert.deepEqual(fetches[1].optionIds, ['A', 'B'])
    assert.equal(fetches[1].otherText, '并保留设置开关')
  } finally {
    globalThis.fetch = originalFetch
    if (originalDocument === undefined) delete globalThis.document
    else globalThis.document = originalDocument
    if (originalWindow === undefined) delete globalThis.window
    else globalThis.window = originalWindow
  }
})
