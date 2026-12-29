import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'

import { createNotesStore, workspaceDirectoryFromRegistry, workspaceNotesFile } from '../lib/store.js'

async function tempStore() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'auraf-notes-'))
  const workspaceDir = path.join(dir, 'workspace')
  await fs.mkdir(workspaceDir, { recursive: true })
  const store = createNotesStore({ workspaceDir: () => workspaceDir })
  return { dir, workspaceDir, store }
}

test('stores notes under the workspace at .aurafolio/notes.json and resolves the registry main directory', () => {
  assert.equal(workspaceNotesFile('E:\\work\\demo'), path.join(path.resolve('E:\\work\\demo'), '.aurafolio', 'notes.json'))
  assert.throws(() => workspaceNotesFile(''), /工作区目录/)
  const registry = {
    get(id) {
      if (id === 'ws-a') return { defaultEnvironmentId: 'env-a' }
      if (id === 'ws-fallback') return { path: '/fallback/path' }
      if (id === 'ws-broken') return {}
      return undefined
    },
    environments: {
      mainDirectory(id) {
        assert.equal(id, 'env-a')
        return '/workspace/a'
      },
    },
  }
  assert.equal(workspaceDirectoryFromRegistry(registry, 'ws-a'), '/workspace/a')
  assert.equal(workspaceDirectoryFromRegistry(registry, 'ws-fallback'), '/fallback/path')
  assert.throws(() => workspaceDirectoryFromRegistry(registry, 'ws-missing'), /工作区不存在/)
  assert.throws(() => workspaceDirectoryFromRegistry(registry, 'ws-broken'), /无法解析工作区目录/)
  assert.throws(() => workspaceDirectoryFromRegistry({}, 'ws-a'), /当前环境无法解析工作区目录/)
})

test('creates, saves, lists and removes one workspace document atomically', async () => {
  const { store, dir, workspaceDir } = await tempStore()
  try {
    assert.deepEqual(await store.list('workspace-a'), [])
    const created = await store.create('workspace-a', { title: '输入层对齐' })
    assert.equal(created.title, '输入层对齐')
    assert.equal((await store.list('workspace-a')).length, 1)

    const saved = await store.save('workspace-a', {
      ...created,
      nodes: [
        { id: 'node-root', parentId: null, order: 0, kind: 'topic', title: 'Folio 输入层' },
        { id: 'node-term', parentId: 'node-root', order: 0, kind: 'term', title: '术语节点', term: { canonicalName: '术语节点', definition: '定义', status: '模型知识，未核实' } },
      ],
      relations: [{ id: 'rel-1', from: 'node-term', to: 'node-root', type: 'relates' }],
    })
    assert.equal(saved.id, created.id)
    assert.equal(saved.createdAt, created.createdAt)
    assert.equal(saved.nodes.length, 2)
    assert.equal(saved.relations.length, 1)

    const onDisk = JSON.parse(await fs.readFile(workspaceNotesFile(workspaceDir), 'utf8'))
    assert.equal(onDisk.workspaceId, 'workspace-a')
    assert.equal(onDisk.notes[0].nodes[1].term.canonicalName, '术语节点')

    assert.equal(await store.remove('workspace-a', created.id), true)
    assert.equal(await store.remove('workspace-a', created.id), false)
    assert.deepEqual(await store.list('workspace-a'), [])
  } finally {
    await fs.rm(dir, { recursive: true, force: true })
  }
})

test('addTerms creates or reuses a term note and merges canonical names', async () => {
  const { store, dir, workspaceDir } = await tempStore()
  try {
    const first = await store.addTerms('workspace-a', [
      { canonicalName: '整理', definition: '只清晰化已有草稿。', status: '本次对齐 · 已确认' },
    ])
    assert.equal(first.note.title, '对齐术语')
    assert.equal(first.note.nodes.length, 1)
    assert.equal(first.added.length, 1)

    const second = await store.addTerms('workspace-a', [
      { canonicalName: '整理', definition: '更新定义。', status: '用户确认' },
      { canonicalName: '对齐', definition: '多轮收敛。' },
    ])
    assert.equal(second.note.id, first.note.id)
    assert.equal(second.note.nodes.length, 2)
    assert.equal(second.note.nodes.find((node) => node.term.canonicalName === '整理').term.definition, '更新定义。')
    assert.equal((await store.list('workspace-a')).length, 1)

    await assert.rejects(store.addTerms('workspace-a', [{ canonicalName: 'X', definition: 'Y' }], { noteId: 'note-missing' }), /指定的笔记不存在/)
  } finally {
    await fs.rm(dir, { recursive: true, force: true })
  }
})

test('concurrent writes to one workspace are serialized without losing notes', async () => {
  const { store, dir, workspaceDir } = await tempStore()
  try {
    await Promise.all(Array.from({ length: 12 }, (_, index) => store.create('workspace-a', { title: `笔记 ${index}` })))
    const notes = await store.list('workspace-a')
    assert.equal(notes.length, 12)
    assert.equal(new Set(notes.map((note) => note.id)).size, 12)
  } finally {
    await fs.rm(dir, { recursive: true, force: true })
  }
})

test('importNotes appends imported notes with fresh ids and persists them in one write', async () => {
  const { store, dir } = await tempStore()
  try {
    const existing = await store.create('workspace-a', { title: '已有笔记' })
    const imported = await store.importNotes('workspace-a', [
      {
        id: existing.id,
        title: '导入的笔记',
        nodes: [{ id: 'node-a', parentId: null, order: 0, kind: 'topic', title: '节点' }],
        relations: [],
      },
    ])
    assert.equal(imported.length, 1)
    assert.notEqual(imported[0].id, existing.id, 'import must never overwrite an existing note')
    assert.equal(imported[0].title, '导入的笔记')
    const listed = await store.list('workspace-a')
    assert.equal(listed.length, 2)
    assert.deepEqual(listed.map((note) => note.id).sort(), [existing.id, imported[0].id].sort())
    await assert.rejects(store.importNotes('workspace-a', []), /没有可导入的笔记/)
  } finally {
    await fs.rm(dir, { recursive: true, force: true })
  }
})

test('rejects invalid workspace ids and reports a corrupted workspace file', async () => {
  const { store, dir, workspaceDir } = await tempStore()
  try {
    await assert.rejects(store.list('../escape'), /工作区标识无效/)
    await assert.rejects(store.list('a/b'), /工作区标识无效/)
    const file = workspaceNotesFile(workspaceDir)
    await fs.mkdir(path.dirname(file), { recursive: true })
    await fs.writeFile(file, '{broken', 'utf8')
    await assert.rejects(store.list('workspace-a'), /已损坏/)
  } finally {
    await fs.rm(dir, { recursive: true, force: true })
  }
})
