import assert from 'node:assert/strict'
import { test } from 'node:test'

let definition
const storage = new Map()
const previousWindow = globalThis.window
globalThis.window = {
  __ModuleLoader__: { load(value) { definition = value } },
  localStorage: {
    getItem(key) { return storage.has(key) ? storage.get(key) : null },
    setItem(key, value) { storage.set(key, String(value)) },
    removeItem(key) { storage.delete(key) },
  },
  confirm: () => true,
}
await import('../client.js')
if (previousWindow === undefined) delete globalThis.window
else globalThis.window = previousWindow

const client = definition.factory(() => ({}))
const {
  buildLayout, addNode, removeNode, addRelation, removeRelation, termRows,
  moveNode, moveNodeRelative, duplicateNode, searchNodes, NotesPanel,
} = client.__test

const now = '2026-12-29T12:00:00.000Z'
function sampleNote() {
  return {
    id: 'note-a',
    title: '输入层对齐',
    version: 1,
    createdAt: now,
    updatedAt: now,
    nodes: [
      { id: 'node-root', parentId: null, order: 0, kind: 'topic', title: 'Folio 输入层', body: '', sources: [], createdAt: now, updatedAt: now },
      { id: 'node-align', parentId: 'node-root', order: 0, kind: 'claim', title: '对齐', body: '', sources: [], createdAt: now, updatedAt: now },
      { id: 'node-term', parentId: 'node-root', order: 1, kind: 'term', title: '术语节点', body: '', sources: [], term: { canonicalName: '术语节点', aliases: [], definition: '', scope: '', status: '', whyNeeded: '', sources: [] }, createdAt: now, updatedAt: now },
      { id: 'node-child', parentId: 'node-align', order: 0, kind: 'note', title: '反向对齐', body: '', sources: [], createdAt: now, updatedAt: now },
    ],
    relations: [{ id: 'rel-1', from: 'node-term', to: 'node-align', type: 'relates', label: '' }],
  }
}

test('layout places a tree by depth/order and hides folded descendants', () => {
  const note = sampleNote()
  const full = buildLayout(note, [])
  assert.equal(full.nodes.length, 4)
  const root = full.nodes.find((item) => item.id === 'node-root')
  const child = full.nodes.find((item) => item.id === 'node-child')
  assert.equal(root.depth, 0)
  assert.equal(child.depth, 2)
  assert.ok(child.x > root.x)
  assert.equal(full.edges.length, 3)
  assert.equal(full.relations.length, 1)

  const folded = buildLayout(note, ['node-root'])
  assert.deepEqual(folded.nodes.map((item) => item.id), ['node-root'])
  assert.equal(folded.edges.length, 0)
  assert.equal(folded.relations.length, 0)
})

test('addNode creates stable ids and sibling order, and removeNode removes descendants and relations', () => {
  const note = sampleNote()
  const added = addNode(note, { parentId: 'node-root', title: '预填', kind: 'topic' })
  assert.equal(added.node.kind, 'topic')
  assert.equal(added.node.parentId, 'node-root')
  assert.equal(added.node.order, 2)
  assert.equal(note.nodes.length, 4, 'input note must not be mutated')
  assert.equal(added.note.nodes.length, 5)

  const term = addNode(note, { parentId: null, title: '新术语', kind: 'term' })
  assert.equal(term.node.term.canonicalName, '新术语')
  assert.equal(term.node.order, 1)
  const without = removeNode(note, 'node-align')
  assert.deepEqual(without.nodes.map((item) => item.id).sort(), ['node-root', 'node-term'])
  assert.equal(without.relations.length, 0)
})

test('relations validate endpoints and can be removed', () => {
  const note = sampleNote()
  const next = addRelation(note, { from: 'node-root', to: 'node-term', label: '包含' })
  assert.equal(next.relations.length, 2)
  assert.match(next.relations[1].id, /^rel-/)
  assert.throws(() => addRelation(note, { from: 'node-root', to: 'node-missing' }), /两个节点/)
  assert.throws(() => addRelation(note, { from: 'node-root', to: 'node-root' }), /节点自身/)
  assert.equal(removeRelation(next, 'rel-1').relations.length, 1)
})

test('termRows returns only term nodes', () => {
  assert.deepEqual(termRows(sampleNote()).map((node) => node.id), ['node-term'])
  assert.deepEqual(termRows({ nodes: [] }), [])
})

test('moveNode reparents branches, reorders siblings and rejects cycles', () => {
  const note = sampleNote()
  const movedTop = moveNode(note, 'node-child', { parentId: null, index: 0 })
  const top = movedTop.nodes.filter((node) => node.parentId === null).sort((a, b) => a.order - b.order)
  assert.deepEqual(top.map((node) => node.id), ['node-child', 'node-root'])
  assert.equal(movedTop.nodes.filter((node) => node.parentId === 'node-align').length, 0)

  assert.throws(() => moveNode(note, 'node-root', { parentId: 'node-align' }), /它自己或其子节点/)
  assert.throws(() => moveNode(note, 'node-missing'), /不存在/)
  assert.throws(() => moveNode(note, 'node-child', { parentId: 'node-missing' }), /目标父节点不存在/)

  const movedBranch = moveNode(note, 'node-align', { parentId: 'node-term', index: 0 })
  assert.equal(movedBranch.nodes.find((node) => node.id === 'node-align').parentId, 'node-term')
  assert.equal(movedBranch.nodes.find((node) => node.id === 'node-child').parentId, 'node-align')
  assert.equal(movedBranch.nodes.find((node) => node.id === 'node-child').order, 0)

  const withSecond = addNode(note, { parentId: null, title: '第二个顶层' }).note
  const reordered = moveNode(withSecond, 'node-root', { parentId: null, index: 1 })
  const tops = reordered.nodes.filter((node) => node.parentId === null).sort((a, b) => a.order - b.order)
  assert.deepEqual(tops.map((node) => node.title), ['第二个顶层', 'Folio 输入层'])
  assert.equal(tops[1].id, 'node-root')
  assert.equal(note.nodes.length, 4, 'input note must not be mutated')
})

test('duplicateNode copies the whole subtree, internal relations and inserts after the source', () => {
  const note = sampleNote()
  const result = duplicateNode(note, 'node-root')
  assert.equal(result.nodeCount, 4)
  const newNodes = result.note.nodes.filter((node) => !note.nodes.some((original) => original.id === node.id))
  assert.equal(newNodes.length, 4)
  const copyRoot = result.note.nodes.find((node) => node.id === result.nodeId)
  assert.equal(copyRoot.title, 'Folio 输入层')
  assert.equal(copyRoot.parentId, null)
  assert.equal(copyRoot.order, 1)
  assert.equal(newNodes.find((node) => node.title === '反向对齐').parentId, newNodes.find((node) => node.title === '对齐').id)
  assert.equal(result.note.relations.length, 2, 'the relation inside the subtree is copied')
  const copiedRelation = result.note.relations.find((relation) => relation.id !== 'rel-1')
  assert.equal(copiedRelation.from, newNodes.find((node) => node.title === '术语节点').id)
  assert.equal(copiedRelation.to, newNodes.find((node) => node.title === '对齐').id)
  assert.equal(result.note.nodes.filter((node) => node.id === 'node-root').length, 1)
  assert.equal(note.nodes.length, 4, 'input note must not be mutated')

  const leaf = duplicateNode(note, 'node-child')
  assert.equal(leaf.note.nodes.length, 5)
  assert.equal(leaf.note.relations.length, 1)
  const alignKids = leaf.note.nodes.filter((node) => node.parentId === 'node-align').sort((a, b) => a.order - b.order)
  assert.equal(alignKids[0].id, 'node-child')
  assert.equal(alignKids[1].id, leaf.nodeId)
  assert.throws(() => duplicateNode(note, 'node-missing'), /不存在/)
})

test('moveNodeRelative drops before, after or as a child of the target and rejects cycles', () => {
  const note = sampleNote()
  const withSecond = addNode(note, { parentId: null, title: '第二顶层' }).note
  const secondId = withSecond.nodes.find((node) => node.title === '第二顶层').id
  const before = moveNodeRelative(withSecond, secondId, 'node-root', 'before')
  assert.deepEqual(
    before.nodes.filter((node) => node.parentId === null).sort((a, b) => a.order - b.order).map((node) => node.title),
    ['第二顶层', 'Folio 输入层'],
  )
  const after = moveNodeRelative(withSecond, secondId, 'node-root', 'after')
  assert.deepEqual(
    after.nodes.filter((node) => node.parentId === null).sort((a, b) => a.order - b.order).map((node) => node.title),
    ['Folio 输入层', '第二顶层'],
  )
  const child = moveNodeRelative(withSecond, secondId, 'node-term', 'child')
  assert.equal(child.nodes.find((node) => node.id === secondId).parentId, 'node-term')
  assert.throws(() => moveNodeRelative(note, 'node-root', 'node-child', 'child'), /它自己或其子节点/)
  assert.throws(() => moveNodeRelative(note, 'node-root', 'node-missing', 'before'), /目标节点不存在/)
})

test('searchNodes searches titles, bodies, term fields and sources case-insensitively', () => {
  const note = sampleNote()
  note.nodes[0].body = '带有关键词 Alpha 的正文'
  note.nodes[2].term.definition = '术语 BRAVO 定义'
  note.nodes[1].sources = [{ url: 'https://example.test/charlie', title: '来源', supports: 'DELTA' }]
  assert.deepEqual(searchNodes(note, 'alpha').map((node) => node.id), ['node-root'])
  assert.deepEqual(searchNodes(note, 'BRAVO').map((node) => node.id), ['node-term'])
  assert.deepEqual(searchNodes(note, 'charlie').map((node) => node.id), ['node-align'])
  assert.deepEqual(searchNodes(note, 'delta').map((node) => node.id), ['node-align'])
  assert.deepEqual(searchNodes(note, '   '), [])
  assert.deepEqual(searchNodes(note, '不存在的词'), [])
})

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
  if (node === null || node === undefined || typeof node !== 'object') return null
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findNode(item, predicate)
      if (found) return found
    }
    return null
  }
  if (predicate(node)) return node
  return findNode(node.children ?? [], predicate)
}

test('notes panel loads a workspace note and renders outline, canvas and detail', async () => {
  const originalFetch = globalThis.fetch
  const originalWindow = globalThis.window
  const win = {
    localStorage: {
      getItem(key) { return storage.has(key) ? storage.get(key) : null },
      setItem(key, value) { storage.set(key, String(value)) },
    },
    confirm: () => true,
  }
  globalThis.window = win
  storage.clear()
  globalThis.fetch = async (url, init) => {
    if ((init?.method || 'GET') === 'GET') {
      return new Response(JSON.stringify({ workspaceId: 'ws-a', notes: [sampleNote()] }), { status: 200, headers: { 'content-type': 'application/json' } })
    }
    return new Response(JSON.stringify({ note: sampleNote() }), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  const hooks = createHookRuntime()
  const tested = definition.factory((name) => name === 'react' ? hooks.React : {})
  try {
    hooks.mount(() => tested.__test.NotesPanel({
      useWorkspaces: (selector) => selector({ items: [{ workspaceId: 'ws-a', title: 'aura-folio' }] }),
    }))
    await new Promise((resolve) => setTimeout(resolve, 30))
    const text = treeText(hooks.latest())
    assert.match(text, /AuraFolio · Workspace notes/)
    assert.match(text, /输入层对齐/)
    assert.match(text, /Folio 输入层/)
    assert.match(text, /术语节点/)
    assert.match(text, /节点详情/)
    assert.doesNotMatch(text, /导入 \.xmind/)
    assert.match(text, /导出 \.xmind/)
    const exportButton = findNode(hooks.latest(), (node) => node.type === 'button' && treeText(node) === '导出 .xmind')
    assert.ok(exportButton, 'export button is rendered')
    assert.equal(exportButton.props.disabled, false, 'a clean saved note can be exported')
    assert.match(text, /笔记标题/, 'the note title is editable even before selecting a node')
    const outlineNode = findNode(hooks.latest(), (node) => node.type === 'button' && treeText(node).trim() === 'Folio 输入层')
    assert.ok(outlineNode, 'outline node button is rendered')
    outlineNode.props.onClick()
    const selectedText = treeText(hooks.latest())
    assert.match(selectedText, /移动分支/)
    assert.match(selectedText, /复制节点及子节点/)
    const duplicateButton = findNode(hooks.latest(), (node) => node.type === 'button' && treeText(node) === '复制节点及子节点')
    assert.ok(duplicateButton)
    duplicateButton.props.onClick()
    assert.match(treeText(hooks.latest()), /已复制节点（4 个节点，尚未保存）/)
    const outlineForMenu = findNode(hooks.latest(), (node) => node.type === 'button' && treeText(node).trim() === 'Folio 输入层')
    outlineForMenu.props.onContextMenu({ preventDefault() {}, stopPropagation() {}, clientX: 12, clientY: 18 })
    const menu = findNode(hooks.latest(), (node) => node.props && node.props.role === 'menu')
    assert.ok(menu, 'right-click opens the node menu')
    assert.match(treeText(menu), /添加子节点/)
    assert.match(treeText(menu), /复制节点及子节点/)
    assert.match(treeText(menu), /删除节点及子节点/)
    const addChildItem = findNode(menu, (node) => node.type === 'button' && treeText(node) === '添加子节点')
    addChildItem.props.onClick()
    assert.match(treeText(hooks.latest()), /新节点/)
    assert.doesNotMatch(text, /正在读取这个工作区的笔记/)
  } finally {
    globalThis.fetch = originalFetch
    if (originalWindow === undefined) delete globalThis.window
    else globalThis.window = originalWindow
  }
})

async function mountLoadedPanel(options = {}) {
  const originalFetch = globalThis.fetch
  const originalWindow = globalThis.window
  const originalDocument = globalThis.document
  const listeners = new Map()
  const requests = []
  const state = { confirmCalls: 0, confirmAnswer: options.confirmAnswer === true }
  const win = {
    localStorage: {
      getItem(key) { return storage.has(key) ? storage.get(key) : null },
      setItem(key, value) { storage.set(key, String(value)) },
    },
    confirm: () => {
      state.confirmCalls += 1
      return state.confirmAnswer
    },
  }
  globalThis.window = win
  if (options.document) {
    globalThis.document = {
      addEventListener(type, fn, capture) { if (capture) listeners.set(type, fn) },
      removeEventListener(type) { listeners.delete(type) },
    }
  }
  storage.clear()
  globalThis.fetch = async (url, init) => {
    if ((init?.method || 'GET') === 'GET') {
      return new Response(JSON.stringify({ workspaceId: 'ws-a', notes: [sampleNote()] }), { status: 200, headers: { 'content-type': 'application/json' } })
    }
    const body = JSON.parse(init.body)
    requests.push(body)
    return new Response(JSON.stringify({ note: body.note || sampleNote() }), { status: 200, headers: { 'content-type': 'application/json' } })
  }
  const hooks = createHookRuntime()
  const tested = definition.factory((name) => name === 'react' ? hooks.React : {})
  const componentState = { disabled: false }
  hooks.mount(() => tested.__test.NotesPanel({
    useWorkspaces: (selector) => selector({ items: [{ workspaceId: 'ws-a', title: 'aura-folio' }] }),
    disabled: componentState.disabled,
  }))
  await new Promise((resolve) => setTimeout(resolve, 30))
  return {
    hooks,
    state,
    componentState,
    listeners,
    requests,
    async close() {
      globalThis.fetch = originalFetch
      if (originalWindow === undefined) delete globalThis.window
      else globalThis.window = originalWindow
      if (originalDocument === undefined) delete globalThis.document
      else globalThis.document = originalDocument
    },
  }
}

function makeDraftDirty(hooks) {
  const outlineNode = findNode(hooks.latest(), (node) => node.type === 'button' && treeText(node).trim() === 'Folio 输入层')
  assert.ok(outlineNode)
  outlineNode.props.onContextMenu({ preventDefault() {}, stopPropagation() {}, clientX: 12, clientY: 18 })
  const menu = findNode(hooks.latest(), (node) => node.props && node.props.role === 'menu')
  const addChild = findNode(menu, (node) => node.type === 'button' && treeText(node) === '添加子节点')
  assert.ok(addChild)
  addChild.props.onClick()
  assert.match(treeText(hooks.latest()), /新节点/)
  assert.match(treeText(hooks.latest()), /保存笔记（Ctrl\+S）/)
}

test('notes leave guard covers session tree rows and keyboard Enter', async () => {
  const mounted = await mountLoadedPanel({ document: true })
  try {
    const { hooks, state, listeners } = mounted
    makeDraftDirty(hooks)
    assert.equal(typeof listeners.get('click'), 'function')
    assert.equal(typeof listeners.get('keydown'), 'function')

    // A click on the text inside a DSH session row: a clickable div[role=treeitem],
    // not a button or link.
    const rowTarget = {
      closest(selector) {
        if (selector === '[role="treeitem"]') return rowTarget
        return null
      },
    }
    let prevented = false
    let stopped = false
    listeners.get('click')({
      target: rowTarget,
      preventDefault() { prevented = true },
      stopPropagation() { stopped = true },
      stopImmediatePropagation() {},
    })
    assert.equal(state.confirmCalls, 1)
    assert.equal(prevented, true)
    assert.equal(stopped, true)
    assert.match(treeText(hooks.latest()), /新节点/, 'cancelling keeps the draft')

    state.confirmAnswer = false
    prevented = false
    listeners.get('keydown')({
      key: 'Enter', target: rowTarget, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false,
      preventDefault() { prevented = true },
      stopPropagation() {},
      stopImmediatePropagation() {},
    })
    assert.equal(state.confirmCalls, 2)
    assert.equal(prevented, true)
    assert.match(treeText(hooks.latest()), /新节点/)

    state.confirmAnswer = false
    prevented = false
    listeners.get('keydown')({
      key: ' ', target: rowTarget, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false,
      preventDefault() { prevented = true },
      stopPropagation() {},
      stopImmediatePropagation() {},
    })
    assert.equal(state.confirmCalls, 3)
    assert.equal(prevented, true)

    // A control inside the row that is not a navigation control (for example
    // the row's “more” button) is left alone.
    const moreButton = {
      className: 'sessionMore',
      getAttribute() { return '会话操作' },
      closest(selector) {
        if (selector === 'button, a[href]') return moreButton
        return null
      },
    }
    listeners.get('click')({ target: moreButton, preventDefault() {}, stopPropagation() {} })
    assert.equal(state.confirmCalls, 3)

    // Confirming discards the unsaved edit and lets navigation continue.
    state.confirmAnswer = true
    prevented = false
    listeners.get('click')({ target: rowTarget, preventDefault() { prevented = true }, stopPropagation() {} })
    assert.equal(state.confirmCalls, 4)
    assert.equal(prevented, false)
    assert.doesNotMatch(treeText(hooks.latest()), /新节点/)
    assert.doesNotMatch(treeText(hooks.latest()), /保存笔记/)
  } finally {
    await mounted.close()
  }
})

test('turning the notes switch off keeps a mounted draft and restores it when turned back on', async () => {
  const mounted = await mountLoadedPanel()
  try {
    const { hooks, componentState } = mounted
    makeDraftDirty(hooks)

    componentState.disabled = true
    hooks.rerender()
    let text = treeText(hooks.latest())
    assert.match(text, /工作区笔记已在 AuraFolio 设置中关闭/)
    assert.match(text, /重新打开后可继续编辑当前草稿/)
    assert.doesNotMatch(text, /保存笔记（Ctrl\+S）/)
    assert.doesNotMatch(text, /新节点/)

    componentState.disabled = false
    hooks.rerender()
    text = treeText(hooks.latest())
    assert.match(text, /新节点/, 'the unsaved draft survived the disabled view')
    assert.match(text, /保存笔记（Ctrl\+S）/, 'the draft is still marked dirty')
    assert.doesNotMatch(text, /工作区笔记已在 AuraFolio 设置中关闭/)
  } finally {
    await mounted.close()
  }
})

test('editing external sources on a term node keeps node.sources and term.sources in sync', async () => {
  const mounted = await mountLoadedPanel()
  try {
    const { hooks, requests } = mounted
    const termButton = findNode(hooks.latest(), (node) => node.type === 'button' && treeText(node).trim() === '术语节点')
    assert.ok(termButton)
    termButton.props.onClick()
    const addSource = findNode(hooks.latest(), (node) => node.type === 'button' && treeText(node) === '＋ 添加来源')
    assert.ok(addSource)
    addSource.props.onClick()
    const save = findNode(hooks.latest(), (node) => node.type === 'button' && treeText(node) === '保存笔记（Ctrl+S）')
    assert.ok(save)
    save.props.onClick()
    await new Promise((resolve) => setTimeout(resolve, 30))
    const body = requests.find((request) => request.action === 'save')
    assert.ok(body)
    const node = body.note.nodes.find((item) => item.id === 'node-term')
    assert.equal(node.sources.length, 1)
    assert.equal(node.term.sources.length, 1)
    assert.deepEqual(node.term.sources, node.sources)
  } finally {
    await mounted.close()
  }
})
