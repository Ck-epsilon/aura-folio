// Pure native note model. Notes are workspace-level structured documents:
// stable ids, parent/order tree, cross-branch relations, typed nodes and
// term/source metadata. View state (folding, selection, canvas position) is
// intentionally not part of this content model.

import { randomBytes } from 'node:crypto'

export const NOTE_VERSION = 1
export const NOTE_LIMITS = Object.freeze({
  title: 120,
  nodeTitle: 500,
  nodeBody: 20000,
  termName: 160,
  termDefinition: 4000,
  termScope: 300,
  termAliases: 16,
  termSources: 24,
  sourceUrl: 2000,
  sourceText: 600,
  nodes: 2000,
  relations: 5000,
})

export const NODE_KINDS = Object.freeze(['topic', 'term', 'claim', 'source', 'question', 'note'])
const NODE_KIND_SET = new Set(NODE_KINDS)
const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{2,95}$/

function text(value, max, field, { optional = false } = {}) {
  if (value === undefined || value === null) {
    if (optional) return ''
    throw new Error(`${field} 不能为空`)
  }
  if (typeof value !== 'string') throw new Error(`${field} 必须是字符串`)
  const valueTrimmed = value.trim()
  if (!optional && !valueTrimmed) throw new Error(`${field} 不能为空`)
  if (valueTrimmed.length > max) throw new Error(`${field} 超过长度上限（${max}）`)
  return valueTrimmed
}

function isoText(value, fallback) {
  if (typeof value === 'string' && value.trim()) {
    const time = Date.parse(value)
    if (Number.isFinite(time)) return new Date(time).toISOString()
  }
  return fallback
}

function newId(prefix, taken) {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const id = `${prefix}-${randomBytes(6).toString('hex')}`
    if (!taken.has(id)) {
      taken.add(id)
      return id
    }
  }
  throw new Error('无法生成唯一标识')
}

function validId(value, prefix, taken) {
  if (typeof value !== 'string' || !ID_PATTERN.test(value)) return newId(prefix, taken)
  if (taken.has(value)) return newId(prefix, taken)
  taken.add(value)
  return value
}

function normalizeSource(input, index, field) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error(`${field}[${index}] 格式无效`)
  return {
    url: text(input.url, NOTE_LIMITS.sourceUrl, `${field}[${index}].url`, { optional: true }),
    title: text(input.title, NOTE_LIMITS.sourceText, `${field}[${index}].title`, { optional: true }),
    publisher: text(input.publisher, NOTE_LIMITS.sourceText, `${field}[${index}].publisher`, { optional: true }),
    accessedAt: text(input.accessedAt, 80, `${field}[${index}].accessedAt`, { optional: true }),
    supports: text(input.supports, NOTE_LIMITS.sourceText, `${field}[${index}].supports`, { optional: true }),
    status: text(input.status, 120, `${field}[${index}].status`, { optional: true }),
  }
}

function normalizeSources(value, field) {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) throw new Error(`${field} 必须是数组`)
  if (value.length > NOTE_LIMITS.termSources) throw new Error(`${field} 数量超过上限`)
  return value.map((item, index) => normalizeSource(item, index, field))
}

function normalizeTerm(value, field) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${field} 格式无效`)
  const aliases = value.aliases === undefined || value.aliases === null
    ? []
    : Array.isArray(value.aliases) ? value.aliases : (() => { throw new Error(`${field}.aliases 必须是数组`) })()
  if (aliases.length > NOTE_LIMITS.termAliases) throw new Error(`${field}.aliases 数量超过上限`)
  return {
    canonicalName: text(value.canonicalName, NOTE_LIMITS.termName, `${field}.canonicalName`),
    aliases: aliases.map((alias, index) => text(alias, NOTE_LIMITS.termName, `${field}.aliases[${index}]`)),
    definition: text(value.definition, NOTE_LIMITS.termDefinition, `${field}.definition`, { optional: true }),
    scope: text(value.scope, NOTE_LIMITS.termScope, `${field}.scope`, { optional: true }),
    status: text(value.status, 120, `${field}.status`, { optional: true }),
    whyNeeded: text(value.whyNeeded, NOTE_LIMITS.termDefinition, `${field}.whyNeeded`, { optional: true }),
    sources: normalizeSources(value.sources, `${field}.sources`),
  }
}

function normalizeNode(input, index, now, taken) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error(`nodes[${index}] 格式无效`)
  const kind = typeof input.kind === 'string' && NODE_KIND_SET.has(input.kind) ? input.kind : 'topic'
  const id = validId(input.id, 'node', taken)
  const parentId = input.parentId === undefined || input.parentId === null || input.parentId === ''
    ? null
    : text(input.parentId, 96, `nodes[${index}].parentId`)
  const orderNumber = Number(input.order)
  const order = Number.isFinite(orderNumber) && orderNumber >= 0 ? Math.floor(orderNumber) : index
  const node = {
    id,
    parentId,
    order,
    kind,
    title: text(input.title, NOTE_LIMITS.nodeTitle, `nodes[${index}].title`),
    body: text(input.body, NOTE_LIMITS.nodeBody, `nodes[${index}].body`, { optional: true }),
    sources: normalizeSources(input.sources, `nodes[${index}].sources`),
    createdAt: isoText(input.createdAt, now),
    updatedAt: isoText(input.updatedAt, now),
  }
  if (kind === 'term' && (input.term || input.title)) {
    const term = input.term && typeof input.term === 'object'
      ? normalizeTerm(input.term, `nodes[${index}].term`)
      : normalizeTerm({ canonicalName: node.title }, `nodes[${index}].term`)
    node.term = { ...term, canonicalName: term.canonicalName || node.title }
    if (!node.title) node.title = node.term.canonicalName
  }
  return node
}

function normalizeRelation(input, index, now, taken, nodeIds) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error(`relations[${index}] 格式无效`)
  const from = text(input.from, 96, `relations[${index}].from`)
  const to = text(input.to, 96, `relations[${index}].to`)
  if (!nodeIds.has(from) || !nodeIds.has(to)) throw new Error(`relations[${index}] 引用了不存在的节点`)
  if (from === to) throw new Error(`relations[${index}] 不能连接节点自身`)
  return {
    id: validId(input.id, 'rel', taken),
    from,
    to,
    type: text(input.type, 60, `relations[${index}].type`, { optional: true }) || 'relates',
    label: text(input.label, 300, `relations[${index}].label`, { optional: true }),
    createdAt: isoText(input.createdAt, now),
  }
}

function assertTree(nodes) {
  const byId = new Map(nodes.map((node) => [node.id, node]))
  for (const node of nodes) {
    if (node.parentId !== null && !byId.has(node.parentId)) throw new Error(`节点 ${node.id} 的父节点不存在`)
    const seen = new Set()
    let cursor = node
    while (cursor) {
      if (seen.has(cursor.id)) throw new Error('节点父子关系存在循环')
      seen.add(cursor.id)
      cursor = cursor.parentId === null ? null : byId.get(cursor.parentId) ?? null
    }
  }
}

export function normalizeNote(input, { now = new Date().toISOString() } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('笔记格式无效')
  const taken = new Set()
  const id = typeof input.id === 'string' && ID_PATTERN.test(input.id) ? input.id : newId('note', taken)
  if (id !== input.id) taken.add(id)
  else taken.add(id)
  const rawNodes = input.nodes === undefined || input.nodes === null ? [] : input.nodes
  if (!Array.isArray(rawNodes)) throw new Error('nodes 必须是数组')
  if (rawNodes.length > NOTE_LIMITS.nodes) throw new Error('节点数量超过上限')
  const nodeIds = new Set()
  const nodes = rawNodes.map((node, index) => {
    const normalized = normalizeNode(node, index, now, nodeIds)
    return normalized
  })
  assertTree(nodes)
  const rawRelations = input.relations === undefined || input.relations === null ? [] : input.relations
  if (!Array.isArray(rawRelations)) throw new Error('relations 必须是数组')
  if (rawRelations.length > NOTE_LIMITS.relations) throw new Error('关系数量超过上限')
  const relationIds = new Set()
  const nodeIdSet = new Set(nodes.map((node) => node.id))
  const relations = rawRelations.map((relation, index) => normalizeRelation(relation, index, now, relationIds, nodeIdSet))
  const title = text(input.title, NOTE_LIMITS.title, 'title', { optional: true }) || '未命名笔记'
  const createdAt = isoText(input.createdAt, now)
  const updatedAt = isoText(input.updatedAt, now)
  return {
    id,
    title,
    version: NOTE_VERSION,
    createdAt,
    updatedAt: updatedAt < createdAt ? createdAt : updatedAt,
    nodes,
    relations,
  }
}

export function createNote({ title, now = new Date().toISOString() } = {}) {
  return normalizeNote({
    title: title ?? '未命名笔记',
    createdAt: now,
    updatedAt: now,
    nodes: [],
    relations: [],
  }, { now })
}

function mergeSourceLists(...lists) {
  const merged = []
  const indexByUrl = new Map()
  for (const list of lists) {
    for (const source of Array.isArray(list) ? list : []) {
      if (!source || typeof source !== 'object' || Array.isArray(source)) continue
      const url = typeof source.url === 'string' ? source.url.trim() : ''
      if (!url) {
        merged.push({ ...source })
        continue
      }
      const key = url.toLowerCase()
      if (indexByUrl.has(key)) {
        const index = indexByUrl.get(key)
        const next = { ...merged[index] }
        for (const [field, value] of Object.entries(source)) {
          if (value === undefined || value === null || value === '') continue
          next[field] = value
        }
        merged[index] = next
      } else {
        indexByUrl.set(key, merged.length)
        merged.push({ ...source })
      }
    }
  }
  return merged
}

export function addTermNodes(noteInput, termsInput, { now = new Date().toISOString() } = {}) {
  const note = normalizeNote(noteInput, { now })
  if (!Array.isArray(termsInput)) throw new Error('terms 必须是数组')
  const takenNodeIds = new Set(note.nodes.map((node) => node.id))
  let maxOrder = -1
  for (const node of note.nodes) if (node.parentId === null) maxOrder = Math.max(maxOrder, node.order)
  const added = []
  for (const raw of termsInput) {
    const term = normalizeTerm(raw, 'terms[]')
    let existing = note.nodes.find((node) => node.kind === 'term' && node.term?.canonicalName === term.canonicalName)
    if (existing) {
      const previous = existing.term
      const previousAliases = Array.isArray(previous.aliases) ? previous.aliases : []
      const aliases = [...new Set([...previousAliases, ...term.aliases])]
      const sources = mergeSourceLists(existing.sources, previous.sources, term.sources)
      // A repeated term often arrives with only its canonical name and the
      // placeholder "模型知识，未核实" status. Never let those defaults erase
      // definitions, aliases, sources or a status the user already has.
      const incomingStatus = term.status || ''
      const status = !incomingStatus || incomingStatus === '模型知识，未核实'
        ? (previous.status || incomingStatus)
        : incomingStatus
      existing.term = {
        ...previous,
        canonicalName: term.canonicalName,
        aliases,
        definition: term.definition || previous.definition || '',
        scope: term.scope || previous.scope || '',
        status,
        whyNeeded: term.whyNeeded || previous.whyNeeded || '',
        sources: sources.map((source) => ({ ...source })),
      }
      existing.sources = sources.map((source) => ({ ...source }))
      if (!existing.title) existing.title = term.canonicalName
      existing.updatedAt = now
      added.push(existing)
      continue
    }
    maxOrder += 1
    const node = {
      id: newId('node', takenNodeIds),
      parentId: null,
      order: maxOrder,
      kind: 'term',
      title: term.canonicalName,
      body: '',
      sources: term.sources.map((source) => ({ ...source })),
      term: { ...term, sources: term.sources.map((source) => ({ ...source })) },
      createdAt: now,
      updatedAt: now,
    }
    note.nodes.push(node)
    added.push(node)
  }
  note.updatedAt = now
  return { note, added }
}
