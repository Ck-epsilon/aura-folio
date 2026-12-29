// Durable workspace-note store. One JSON document per workspace lives inside
// that workspace at <workspace>/.aurafolio/notes.json (annotation C8). Writes
// are serialized per workspace and use a same-directory temp file + atomic
// rename.

import { randomBytes } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'

import { NOTE_VERSION, addTermNodes, createNote, normalizeNote } from './model.js'

const WORKSPACE_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,95}$/
export const NOTES_DIRECTORY = '.aurafolio'
export const NOTES_FILENAME = 'notes.json'

export function workspaceNotesFile(workspaceDir) {
  if (typeof workspaceDir !== 'string' || !workspaceDir.trim()) throw new Error('无法确定工作区目录')
  return path.join(path.resolve(workspaceDir), NOTES_DIRECTORY, NOTES_FILENAME)
}

/**
 * Resolve a workspace's main directory from the DSH workspace registry.
 * `environments.mainDirectory(defaultEnvironmentId)` is the documented read API;
 * `workspace.path` is accepted only as a compatibility fallback for simpler
 * registries.
 */
export function workspaceDirectoryFromRegistry(registry, workspaceId) {
  if (!registry || typeof registry.get !== 'function') throw new Error('当前环境无法解析工作区目录')
  let workspace
  try {
    workspace = registry.get(workspaceId)
  } catch (error) {
    throw new Error(`无法读取工作区：${error instanceof Error ? error.message : String(error)}`)
  }
  if (!workspace) {
    const error = new Error('工作区不存在')
    error.statusCode = 404
    throw error
  }
  const environments = registry.environments
  if (environments && typeof environments.mainDirectory === 'function'
    && typeof workspace.defaultEnvironmentId === 'string' && workspace.defaultEnvironmentId) {
    let directory
    try {
      directory = environments.mainDirectory(workspace.defaultEnvironmentId)
    } catch (error) {
      throw new Error(`无法解析工作区目录：${error instanceof Error ? error.message : String(error)}`)
    }
    if (typeof directory === 'string' && directory) return directory
  }
  if (typeof workspace.path === 'string' && workspace.path) return workspace.path
  throw new Error('无法解析工作区目录')
}

function assertWorkspaceId(workspaceId) {
  if (typeof workspaceId !== 'string' || !WORKSPACE_ID_PATTERN.test(workspaceId)) {
    throw new Error('工作区标识无效')
  }
  return workspaceId
}

function emptyFile(workspaceId) {
  return { version: NOTE_VERSION, workspaceId, notes: [] }
}

function normalizeFile(value, workspaceId) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('笔记文件格式无效')
  if (value.workspaceId !== workspaceId) throw new Error('笔记文件与工作区不匹配')
  const notes = value.notes === undefined ? [] : value.notes
  if (!Array.isArray(notes)) throw new Error('笔记文件中的 notes 必须是数组')
  return {
    version: NOTE_VERSION,
    workspaceId,
    notes: notes.map((note) => normalizeNote(note)),
  }
}

/**
 * @param {object} options
 * @param {(workspaceId: string) => string | Promise<string>} options.workspaceDir
 *   Resolves the workspace root directory that receives `.aurafolio/notes.json`.
 */
export function createNotesStore({ workspaceDir, now = () => new Date().toISOString() } = {}) {
  if (typeof workspaceDir !== 'function') throw new Error('工作区笔记存储需要工作区目录解析器')
  const queues = new Map()

  async function resolveBaseDir(workspaceId) {
    let directory
    try {
      directory = await workspaceDir(workspaceId)
    } catch (error) {
      throw error instanceof Error ? error : new Error(String(error))
    }
    if (typeof directory !== 'string' || !directory.trim()) throw new Error('无法确定工作区目录')
    return path.resolve(directory)
  }

  function withLock(workspaceId, operation) {
    const key = assertWorkspaceId(workspaceId)
    const previous = queues.get(key) ?? Promise.resolve()
    const run = async () => {
      const baseDirectory = await resolveBaseDir(key)
      return operation(workspaceNotesFile(baseDirectory))
    }
    const next = previous.then(run, run)
    const settled = next.then(() => undefined, () => undefined)
    queues.set(key, settled)
    return next.finally(() => {
      if (queues.get(key) === settled) queues.delete(key)
    })
  }

  async function readFileState(file, workspaceId) {
    let raw
    try {
      raw = await readFile(file, 'utf8')
    } catch (error) {
      if (error?.code === 'ENOENT') return emptyFile(workspaceId)
      throw new Error(`无法读取工作区笔记：${error instanceof Error ? error.message : String(error)}`)
    }
    let parsed
    try {
      parsed = JSON.parse(raw)
    } catch {
      throw new Error('工作区笔记文件已损坏，无法解析')
    }
    return normalizeFile(parsed, workspaceId)
  }

  async function writeFileState(file, state) {
    await mkdir(path.dirname(file), { recursive: true })
    const temp = `${file}.${process.pid}.${randomBytes(6).toString('hex')}.tmp`
    try {
      await writeFile(temp, `${JSON.stringify({ ...state, version: NOTE_VERSION }, null, 2)}\n`, 'utf8')
      await rename(temp, file)
    } catch (error) {
      await rm(temp, { force: true }).catch(() => {})
      throw new Error(`无法保存工作区笔记：${error instanceof Error ? error.message : String(error)}`)
    }
  }

  return {
    async list(workspaceId) {
      return withLock(workspaceId, async (file) => (await readFileState(file, workspaceId)).notes)
    },
    async get(workspaceId, noteId) {
      return withLock(workspaceId, async (file) => {
        const state = await readFileState(file, workspaceId)
        return state.notes.find((note) => note.id === noteId) ?? null
      })
    },
    async create(workspaceId, { title } = {}) {
      return withLock(workspaceId, async (file) => {
        const state = await readFileState(file, workspaceId)
        const note = createNote({ title, now: now() })
        state.notes.push(note)
        await writeFileState(file, state)
        return note
      })
    },
    async save(workspaceId, noteInput) {
      return withLock(workspaceId, async (file) => {
        const state = await readFileState(file, workspaceId)
        const timestamp = now()
        const index = state.notes.findIndex((note) => note.id === noteInput?.id)
        const existing = index >= 0 ? state.notes[index] : null
        const normalized = normalizeNote({
          ...noteInput,
          createdAt: existing?.createdAt ?? noteInput?.createdAt,
          updatedAt: timestamp,
        }, { now: timestamp })
        if (index >= 0) state.notes[index] = normalized
        else state.notes.push(normalized)
        await writeFileState(file, state)
        return normalized
      })
    },
    async remove(workspaceId, noteId) {
      return withLock(workspaceId, async (file) => {
        const state = await readFileState(file, workspaceId)
        const index = state.notes.findIndex((note) => note.id === noteId)
        if (index < 0) return false
        state.notes.splice(index, 1)
        await writeFileState(file, state)
        return true
      })
    },
    async addTerms(workspaceId, terms, { noteId, title = '对齐术语' } = {}) {
      return withLock(workspaceId, async (file) => {
        const state = await readFileState(file, workspaceId)
        const timestamp = now()
        let index = typeof noteId === 'string'
          ? state.notes.findIndex((note) => note.id === noteId)
          : state.notes.findIndex((note) => note.title === title)
        if (typeof noteId === 'string' && index < 0) throw new Error('指定的笔记不存在')
        if (index < 0) {
          state.notes.push(createNote({ title, now: timestamp }))
          index = state.notes.length - 1
        }
        const result = addTermNodes(state.notes[index], terms, { now: timestamp })
        state.notes[index] = result.note
        await writeFileState(file, state)
        return result
      })
    },
    // Kept for a future import release; the first release only exposes export.
    async importNotes(workspaceId, notesInput) {
      if (!Array.isArray(notesInput) || notesInput.length === 0) throw new Error('没有可导入的笔记')
      return withLock(workspaceId, async (file) => {
        const state = await readFileState(file, workspaceId)
        const timestamp = now()
        const taken = new Set(state.notes.map((note) => note.id))
        const imported = []
        for (const input of notesInput) {
          let normalized = normalizeNote({
            ...(input && typeof input === 'object' ? input : {}),
            id: undefined,
            createdAt: timestamp,
            updatedAt: timestamp,
          }, { now: timestamp })
          while (taken.has(normalized.id)) {
            normalized = normalizeNote({ ...normalized, id: undefined }, { now: timestamp })
          }
          taken.add(normalized.id)
          state.notes.push(normalized)
          imported.push(normalized)
        }
        await writeFileState(file, state)
        return imported
      })
    },
  }
}
