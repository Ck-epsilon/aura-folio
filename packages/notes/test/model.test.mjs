import assert from 'node:assert/strict'
import { test } from 'node:test'

import { NOTE_LIMITS, addTermNodes, createNote, normalizeNote } from '../lib/model.js'

const now = '2026-12-29T12:00:00.000Z'

test('creates an empty native note with stable ids and timestamps', () => {
  const note = createNote({ now })
  assert.match(note.id, /^note-[0-9a-f]{12}$/)
  assert.equal(note.title, '未命名笔记')
  assert.equal(note.version, 1)
  assert.deepEqual(note.nodes, [])
  assert.deepEqual(note.relations, [])
  assert.equal(note.createdAt, now)
})

test('normalizes tree nodes, term metadata and cross-branch relations', () => {
  const note = normalizeNote({
    id: 'note-fixed',
    title: 'Folio 输入层',
    createdAt: '2026-12-28T00:00:00.000Z',
    updatedAt: '2026-12-29T00:00:00.000Z',
    nodes: [
      { id: 'node-root', parentId: null, order: 0, kind: 'topic', title: 'Folio 输入层' },
      { id: 'node-align', parentId: 'node-root', order: 0, kind: 'claim', title: '对齐' },
      {
        id: 'node-term',
        parentId: 'node-root',
        order: 1,
        kind: 'term',
        title: '术语节点',
        term: {
          canonicalName: '术语节点',
          aliases: ['术语'],
          definition: '工作区笔记中的一种节点类型。',
          scope: 'Folio 工作区笔记',
          status: '模型知识，未核实',
          whyNeeded: '让术语有稳定位置。',
          sources: [{ url: 'https://example.test/a', title: '示例', publisher: '示例发布者', accessedAt: '2026-12-29', supports: '术语可以有来源。', status: '外部来源' }],
        },
      },
      { id: 'node-other', parentId: 'node-term', order: 0, kind: 'note', title: '来源与状态' },
    ],
    relations: [{ id: 'rel-1', from: 'node-term', to: 'node-align', type: 'relates', label: '关联' }],
  }, { now })
  assert.equal(note.id, 'note-fixed')
  assert.equal(note.nodes.length, 4)
  assert.equal(note.nodes[2].kind, 'term')
  assert.equal(note.nodes[2].term.canonicalName, '术语节点')
  assert.deepEqual(note.nodes[2].term.aliases, ['术语'])
  assert.equal(note.relations[0].from, 'node-term')
  assert.equal(note.relations[0].to, 'node-align')
})

test('rejects missing parents, cycles, missing relation targets and self relations', () => {
  assert.throws(() => normalizeNote({ id: 'note-a', nodes: [{ id: 'node-a', parentId: 'node-missing', title: 'x' }] }), /父节点不存在/)
  assert.throws(() => normalizeNote({
    id: 'note-a',
    nodes: [
      { id: 'node-a', parentId: 'node-b', title: 'A' },
      { id: 'node-b', parentId: 'node-a', title: 'B' },
    ],
  }), /循环/)
  assert.throws(() => normalizeNote({
    id: 'note-a',
    nodes: [{ id: 'node-a', title: 'A' }],
    relations: [{ from: 'node-a', to: 'node-missing' }],
  }), /不存在的节点/)
  assert.throws(() => normalizeNote({
    id: 'note-a',
    nodes: [{ id: 'node-a', title: 'A' }],
    relations: [{ from: 'node-a', to: 'node-a' }],
  }), /节点自身/)
})

test('addTermNodes appends term nodes and merges an existing canonical term', () => {
  const base = normalizeNote({
    id: 'note-terms',
    title: '对齐术语',
    nodes: [{ id: 'node-root', parentId: null, order: 0, kind: 'topic', title: '输入层' }],
  }, { now })
  const first = addTermNodes(base, [
    { canonicalName: '整理', definition: '只清晰化已有草稿。', scope: '输入层', status: '本次对齐 · 已确认' },
    { canonicalName: '对齐', definition: '工作区级多轮收敛流程。', sources: [{ url: 'https://example.test/a', supports: '说明' }] },
  ], { now: '2026-12-29T13:00:00.000Z' })
  assert.equal(first.added.length, 2)
  assert.equal(first.note.nodes.length, 3)
  assert.equal(first.note.nodes[1].kind, 'term')
  assert.equal(first.note.nodes[1].parentId, null)
  assert.equal(first.note.nodes[1].order, 1)
  assert.equal(first.note.nodes[2].term.canonicalName, '对齐')

  const second = addTermNodes(first.note, [
    { canonicalName: '整理', definition: '更新后的定义。', status: '用户确认' },
  ], { now: '2026-12-29T14:00:00.000Z' })
  assert.equal(second.added.length, 1)
  assert.equal(second.note.nodes.length, 3)
  const updated = second.note.nodes.find((node) => node.term?.canonicalName === '整理')
  assert.equal(updated.id, first.note.nodes[1].id)
  assert.equal(updated.term.definition, '更新后的定义。')
  assert.equal(updated.term.status, '用户确认')
})

test('repeated terms keep user details and merge sources across node and term fields', () => {
  const now = '2026-12-29T12:00:00.000Z'
  const base = normalizeNote({
    id: 'note-terms',
    title: '对齐术语',
    nodes: [
      { id: 'node-root', parentId: null, order: 0, kind: 'topic', title: '输入层' },
      {
        id: 'node-align', parentId: null, order: 1, kind: 'term', title: '对齐（自定义标题）',
        sources: [{ url: 'https://example.test/a', title: '旧来源', supports: '已核实说法', status: '外部来源' }],
        term: {
          canonicalName: '对齐',
          aliases: ['界面收敛'],
          definition: '用户写下的定义。',
          scope: '输入层',
          status: '外部来源',
          whyNeeded: '区分整理',
          sources: [{ url: 'https://example.test/a', title: '旧来源', supports: '已核实说法', status: '外部来源' }],
        },
      },
    ],
  }, { now })

  const merged = addTermNodes(base, [
    { canonicalName: '对齐', definition: '', scope: '', status: '模型知识，未核实', sources: [] },
    {
      canonicalName: '对齐',
      aliases: ['alignment'],
      status: '模型知识，未核实',
      sources: [{ url: 'https://example.test/b', title: '新来源', supports: '补充依据', status: '外部来源' }],
    },
  ], { now: '2026-12-29T15:00:00.000Z' })

  assert.equal(merged.added.length, 2)
  assert.equal(merged.note.nodes.length, 2)
  const node = merged.note.nodes.find((item) => item.kind === 'term')
  assert.equal(node.id, 'node-align')
  assert.equal(node.title, '对齐（自定义标题）', 'a user-edited node title is preserved')
  assert.equal(node.term.definition, '用户写下的定义。', 'placeholder fields do not erase a definition')
  assert.equal(node.term.scope, '输入层')
  assert.equal(node.term.whyNeeded, '区分整理')
  assert.equal(node.term.status, '外部来源', 'the placeholder status does not downgrade a verified term')
  assert.deepEqual(node.term.aliases, ['界面收敛', 'alignment'])
  assert.deepEqual(node.term.sources.map((source) => source.url), ['https://example.test/a', 'https://example.test/b'])
  assert.deepEqual(node.sources.map((source) => source.url), ['https://example.test/a', 'https://example.test/b'])
  assert.equal(node.sources[1].title, '新来源')
  assert.equal(node.sources[1].supports, '补充依据')
})

test('rejects over-limit text and non-array input', () => {
  assert.throws(() => createNote({ title: 'x'.repeat(NOTE_LIMITS.title + 1) }), /长度上限/)
  assert.throws(() => normalizeNote({ id: 'note-a', nodes: 'not-array' }), /必须是数组/)
  assert.throws(() => normalizeNote({ id: 'note-a', nodes: [{ id: 'node-a', title: 'x' }], relations: [{ from: 'node-a', to: 'node-a' }] }), /节点自身/)
})
