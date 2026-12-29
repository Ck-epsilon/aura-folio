import { createNotesStore, workspaceDirectoryFromRegistry } from './lib/store.js'
import { XMIND_CONTENT_TYPE, exportXmind } from './lib/xmind.js'

export const inject = ['webServer', 'workspaceRegistry']

const ROUTE = '/auraf-notes'
const XMIND_ROUTE = '/auraf-notes/xmind'
const MAX_BODY = 4 * 1024 * 1024

function sendJson(res, status, value) {
  if (res.headersSent) return
  const body = JSON.stringify(value)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body),
  })
  res.end(body)
}

async function readBody(req, limit = MAX_BODY) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > limit) {
      const error = new Error('请求过大')
      error.statusCode = 413
      throw error
    }
    chunks.push(chunk)
  }
  return Buffer.concat(chunks).toString('utf8')
}

function errorMessage(error) {
  const message = error instanceof Error ? error.message : String(error)
  return message.length > 500 ? `${message.slice(0, 500)}…` : message
}

function requestUrl(req) {
  try {
    return new URL(req.url ?? '/', 'http://127.0.0.1')
  } catch {
    return null
  }
}

function workspaceIdOf(value) {
  if (typeof value !== 'string' || !value || value.length > 96 || !/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(value)) {
    throw new Error('工作区标识无效')
  }
  return value
}

function hasWorkspace(ctx, workspaceId) {
  const registry = ctx.workspaceRegistry ?? (typeof ctx.get === 'function' ? ctx.get('workspaceRegistry') : undefined)
  if (!registry || typeof registry.get !== 'function') return true
  return Boolean(registry.get(workspaceId))
}

function xmindFilename(title) {
  const base = String(title || '笔记')
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_')
    .replace(/[. ]+$/g, '')
    .trim()
    .slice(0, 60) || '笔记'
  return `${base}.xmind`
}

function encodeRfc5987(value) {
  return encodeURIComponent(value).replace(/['()*]/g, (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`)
}

export function apply(ctx, config = {}) {
  const registryOf = () => ctx.workspaceRegistry ?? (typeof ctx.get === 'function' ? ctx.get('workspaceRegistry') : undefined)
  const store = createNotesStore({
    workspaceDir: (workspaceId) => workspaceDirectoryFromRegistry(registryOf(), workspaceId),
  })

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: ROUTE,
    async handler(req, res) {
      const url = requestUrl(req)
      if (!url) {
        sendJson(res, 400, { error: '请求地址无效' })
        return
      }

      if (req.method === 'GET') {
        try {
          const workspaceId = workspaceIdOf(url.searchParams.get('workspaceId'))
          if (!hasWorkspace(ctx, workspaceId)) {
            sendJson(res, 404, { error: '工作区不存在' })
            return
          }
          const notes = await store.list(workspaceId)
          sendJson(res, 200, { workspaceId, notes })
        } catch (error) {
          sendJson(res, 400, { error: errorMessage(error) })
        }
        return
      }

      if (req.method !== 'POST') {
        res.setHeader('Allow', 'GET, POST')
        sendJson(res, 405, { error: '仅支持 GET 或 POST' })
        return
      }

      let body
      try {
        body = JSON.parse(await readBody(req))
        if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('请求体格式无效')
      } catch (error) {
        sendJson(res, error.statusCode ?? 400, { error: errorMessage(error) })
        return
      }

      try {
        const workspaceId = workspaceIdOf(body.workspaceId)
        if (!hasWorkspace(ctx, workspaceId)) {
          sendJson(res, 404, { error: '工作区不存在' })
          return
        }
        switch (body.action) {
          case 'create': {
            const note = await store.create(workspaceId, { title: body.title })
            sendJson(res, 200, { note })
            return
          }
          case 'save': {
            const note = await store.save(workspaceId, body.note)
            sendJson(res, 200, { note })
            return
          }
          case 'delete': {
            if (typeof body.noteId !== 'string' || !body.noteId) throw new Error('缺少笔记标识')
            const deleted = await store.remove(workspaceId, body.noteId)
            sendJson(res, 200, { deleted })
            return
          }
          case 'addTerms': {
            const result = await store.addTerms(workspaceId, body.terms, {
              noteId: body.noteId,
              ...(typeof body.title === 'string' && body.title ? { title: body.title } : {}),
            })
            sendJson(res, 200, { note: result.note, added: result.added.map((node) => node.id) })
            return
          }
          default:
            throw new Error('不支持的笔记操作')
        }
      } catch (error) {
        const status = /不存在/.test(errorMessage(error)) ? 404 : 400
        sendJson(res, status, { error: errorMessage(error) })
      }
    },
  }), 'aurafolio-notes: workspace notes API')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: XMIND_ROUTE,
    async handler(req, res) {
      const url = requestUrl(req)
      if (!url) {
        sendJson(res, 400, { error: '请求地址无效' })
        return
      }

      if (req.method === 'GET') {
        try {
          const workspaceId = workspaceIdOf(url.searchParams.get('workspaceId'))
          if (!hasWorkspace(ctx, workspaceId)) {
            sendJson(res, 404, { error: '工作区不存在' })
            return
          }
          const noteId = url.searchParams.get('noteId')
          if (typeof noteId !== 'string' || !noteId) throw new Error('缺少笔记标识')
          const note = await store.get(workspaceId, noteId)
          if (!note) {
            sendJson(res, 404, { error: '笔记不存在' })
            return
          }
          const buffer = exportXmind(note)
          const filename = xmindFilename(note.title)
          res.writeHead(200, {
            'Content-Type': XMIND_CONTENT_TYPE,
            'Content-Disposition': `attachment; filename="aurafolio-note.xmind"; filename*=UTF-8''${encodeRfc5987(filename)}`,
            'Content-Length': buffer.length,
            'Cache-Control': 'no-store',
          })
          res.end(buffer)
        } catch (error) {
          const status = /不存在/.test(errorMessage(error)) ? 404 : 400
          sendJson(res, status, { error: errorMessage(error) })
        }
        return
      }

      res.setHeader('Allow', 'GET')
      sendJson(res, 405, { error: '仅支持 GET；首版只提供 .xmind 导出' })
    },
  }), 'aurafolio-notes: xmind export')
}
