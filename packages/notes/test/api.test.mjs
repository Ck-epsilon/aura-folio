import assert from 'node:assert/strict'
import { once } from 'node:events'
import fs from 'node:fs/promises'
import { createServer } from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'

import { apply, inject } from '../index.js'
import { importXmind } from '../lib/xmind.js'

async function createApp(options = {}) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'auraf-notes-api-'))
  const workspaceDir = path.join(dir, 'workspace')
  const handlers = new Map()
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
  }
  apply(ctx)
  const server = createServer((req, res) => {
    const handler = handlers.get(new URL(req.url ?? '/', 'http://127.0.0.1').pathname)
    if (!handler) { res.writeHead(404); res.end(); return }
    void handler(req, res)
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const base = `http://127.0.0.1:${server.address().port}`
  return {
    dir,
    workspaceDir,
    base,
    handlers,
    async request(method, pathname, body) {
      const response = await fetch(`${base}${pathname}`, {
        method,
        ...(body === undefined ? {} : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
      })
      return { status: response.status, body: await response.json(), headers: response.headers }
    },
    async close() {
      server.closeAllConnections()
      server.close()
      await fs.rm(dir, { recursive: true, force: true })
    },
  }
}

test('notes host declares the web server and workspace registry dependencies', () => {
  assert.deepEqual(inject, ['webServer', 'workspaceRegistry'])
})

test('GET and POST manage notes, terms and deletion for one workspace', async () => {
  const app = await createApp()
  try {
    const empty = await app.request('GET', '/auraf-notes?workspaceId=ws-a')
    assert.equal(empty.status, 200)
    assert.deepEqual(empty.body, { workspaceId: 'ws-a', notes: [] })

    const created = await app.request('POST', '/auraf-notes', { workspaceId: 'ws-a', action: 'create', title: 'Folio 输入层' })
    assert.equal(created.status, 200)
    assert.equal(created.body.note.title, 'Folio 输入层')
    const noteId = created.body.note.id

    const saved = await app.request('POST', '/auraf-notes', {
      workspaceId: 'ws-a',
      action: 'save',
      note: {
        ...created.body.note,
        nodes: [
          { id: 'node-root', parentId: null, order: 0, kind: 'topic', title: 'Folio 输入层' },
          { id: 'node-align', parentId: 'node-root', order: 0, kind: 'claim', title: '对齐' },
        ],
        relations: [{ id: 'rel-1', from: 'node-align', to: 'node-root', type: 'relates' }],
      },
    })
    assert.equal(saved.status, 200)
    assert.equal(saved.body.note.nodes.length, 2)
    assert.equal(saved.body.note.relations.length, 1)

    const added = await app.request('POST', '/auraf-notes', {
      workspaceId: 'ws-a',
      action: 'addTerms',
      terms: [{ canonicalName: '整理', definition: '只清晰化已有草稿。', status: '本次对齐 · 已确认' }],
    })
    assert.equal(added.status, 200)
    assert.equal(added.body.note.title, '对齐术语')
    assert.equal(added.body.added.length, 1)

    const list = await app.request('GET', '/auraf-notes?workspaceId=ws-a')
    assert.equal(list.status, 200)
    assert.equal(list.body.notes.length, 2)
    assert.equal(list.body.notes.some((note) => note.id === noteId), true)
    const onDisk = JSON.parse(await fs.readFile(path.join(app.workspaceDir, '.aurafolio', 'notes.json'), 'utf8'))
    assert.equal(onDisk.workspaceId, 'ws-a')
    assert.equal(onDisk.notes.length, 2)

    const removed = await app.request('POST', '/auraf-notes', { workspaceId: 'ws-a', action: 'delete', noteId })
    assert.deepEqual(removed.body, { deleted: true })
  } finally {
    await app.close()
  }
})

test('rejects invalid workspace, unknown action, oversized body and unsupported methods', async () => {
  const app = await createApp()
  try {
    const missing = await app.request('GET', '/auraf-notes')
    assert.equal(missing.status, 400)
    const invalid = await app.request('GET', '/auraf-notes?workspaceId=bad%2Fid')
    assert.equal(invalid.status, 400)
    const unknown = await app.request('POST', '/auraf-notes', { workspaceId: 'ws-a', action: 'unknown' })
    assert.equal(unknown.status, 400)
    const method = await app.request('DELETE', '/auraf-notes')
    assert.equal(method.status, 405)
    const huge = await app.request('POST', '/auraf-notes', { workspaceId: 'ws-a', action: 'save', note: { id: 'note-x', title: 'x', nodes: [], relations: [], body: 'x'.repeat(5 * 1024 * 1024) } })
    assert.equal(huge.status, 413)
  } finally {
    await app.close()
  }

  const missingWorkspace = await createApp({ missingWorkspace: true })
  try {
    const response = await missingWorkspace.request('GET', '/auraf-notes?workspaceId=ws-a')
    assert.equal(response.status, 404)
    assert.equal(response.body.error, '工作区不存在')
  } finally {
    await missingWorkspace.close()
  }
})

test('xmind route exports a note as a workbook and does not expose import in the first release', async () => {
  const app = await createApp()
  try {
    const created = await app.request('POST', '/auraf-notes', { workspaceId: 'ws-a', action: 'create', title: '输入层笔记' })
    const noteId = created.body.note.id
    await app.request('POST', '/auraf-notes', {
      workspaceId: 'ws-a',
      action: 'save',
      note: {
        ...created.body.note,
        nodes: [
          { id: 'node-root', parentId: null, order: 0, kind: 'topic', title: '对齐', body: '正文' },
          { id: 'node-term', parentId: 'node-root', order: 0, kind: 'term', title: '预填', term: { canonicalName: '预填', definition: '输入框下方的模型推测。' } },
        ],
      },
    })

    const exported = await fetch(`${app.base}/auraf-notes/xmind?workspaceId=ws-a&noteId=${encodeURIComponent(noteId)}`)
    assert.equal(exported.status, 200)
    assert.equal(exported.headers.get('content-type'), 'application/vnd.xmind.workbook')
    assert.match(exported.headers.get('content-disposition'), /filename\*=UTF-8''/)
    const buffer = Buffer.from(await exported.arrayBuffer())
    const parsed = importXmind(buffer)
    assert.equal(parsed.notes[0].title, '输入层笔记')
    assert.equal(parsed.notes[0].nodes.length, 2)

    const imported = await app.request('POST', '/auraf-notes/xmind', {
      workspaceId: 'ws-a',
      data: buffer.toString('base64'),
      filename: 'input.xmind',
    })
    assert.equal(imported.status, 405)
    assert.match(imported.body.error, /只提供 \.xmind 导出/)

    const list = await app.request('GET', '/auraf-notes?workspaceId=ws-a')
    assert.equal(list.body.notes.length, 1)

    const missingNote = await fetch(`${app.base}/auraf-notes/xmind?workspaceId=ws-a&noteId=note-missing`)
    assert.equal(missingNote.status, 404)
    const badMethod = await app.request('DELETE', '/auraf-notes/xmind')
    assert.equal(badMethod.status, 405)
  } finally {
    await app.close()
  }
})
