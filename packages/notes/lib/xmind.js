// XMind exchange for workspace notes.
//
// Native notes stay the source of truth. This module converts one note to an
// XMind workbook (ZIP with content.json) and back. Mapping:
//   - topic tree / sibling order        <-> node parentId / order
//   - topic title                       <-> node title
//   - topic notes.plain.content         <-> node body
//   - topic labels + custom `auraf`     <-> node kind
//   - topic.href + `auraf.sources`      <-> node sources
//   - `auraf.term`                      <-> term node metadata
//   - sheet relationships               <-> cross-branch relations
// A synthetic root topic titled with the note title holds the top-level nodes
// and is marked `auraf.role = "note-root"` so a Folio round trip drops it
// again. XMind may drop unknown `auraf` fields when it rewrites a workbook;
// titles, tree structure, body, kind labels and relationships remain standard
// XMind fields and still import correctly afterwards.

import { randomBytes } from 'node:crypto'
import { deflateRawSync, inflateRawSync } from 'node:zlib'

import { NODE_KINDS, NOTE_LIMITS, normalizeNote } from './model.js'

export const XMIND_CONTENT_TYPE = 'application/vnd.xmind.workbook'
const MAX_ZIP_ENTRIES = 2048
const MAX_UNCOMPRESSED = 32 * 1024 * 1024
const MAX_SHEETS = 50
const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{2,95}$/
const KIND_LABELS = Object.freeze({ term: '术语', claim: '论断', source: '来源', question: '问题', note: '笔记' })
const LABEL_KINDS = new Map(Object.entries(KIND_LABELS).map(([kind, label]) => [label, kind]))

// ---------------------------------------------------------------------------
// Minimal ZIP reader/writer (deflate + stored). Enough for .xmind workbooks;
// it deliberately ignores image resources and refuses encrypted or oversized
// entries.

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n += 1) {
    let value = n
    for (let k = 0; k < 8; k += 1) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1
    table[n] = value >>> 0
  }
  return table
})()

function crc32(buffer) {
  let crc = 0xffffffff
  for (let index = 0; index < buffer.length; index += 1) crc = CRC_TABLE[(crc ^ buffer[index]) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

function dosDateTime(now = new Date()) {
  const year = Math.max(1980, now.getFullYear())
  return {
    time: (now.getHours() << 11) | (now.getMinutes() << 5) | Math.floor(now.getSeconds() / 2),
    date: ((year - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate(),
  }
}

export function writeZip(entries) {
  if (!Array.isArray(entries)) throw new Error('ZIP 条目无效')
  const stamp = dosDateTime()
  const localParts = []
  const centralParts = []
  let offset = 0
  for (const entry of entries) {
    if (!entry || typeof entry.name !== 'string' || !entry.name) throw new Error('ZIP 条目缺少文件名')
    const name = Buffer.from(entry.name, 'utf8')
    const raw = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data ?? '')
    const store = entry.store === true
    const method = store ? 0 : 8
    const data = store ? raw : deflateRawSync(raw)
    const checksum = crc32(raw)

    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(0x0800, 6)
    local.writeUInt16LE(method, 8)
    local.writeUInt16LE(stamp.time, 10)
    local.writeUInt16LE(stamp.date, 12)
    local.writeUInt32LE(checksum, 14)
    local.writeUInt32LE(data.length, 18)
    local.writeUInt32LE(raw.length, 22)
    local.writeUInt16LE(name.length, 26)
    local.writeUInt16LE(0, 28)
    localParts.push(local, name, data)

    const central = Buffer.alloc(46)
    central.writeUInt32LE(0x02014b50, 0)
    central.writeUInt16LE(20, 4)
    central.writeUInt16LE(20, 6)
    central.writeUInt16LE(0x0800, 8)
    central.writeUInt16LE(method, 10)
    central.writeUInt16LE(stamp.time, 12)
    central.writeUInt16LE(stamp.date, 14)
    central.writeUInt32LE(checksum, 16)
    central.writeUInt32LE(data.length, 20)
    central.writeUInt32LE(raw.length, 24)
    central.writeUInt16LE(name.length, 28)
    central.writeUInt16LE(0, 30)
    central.writeUInt16LE(0, 32)
    central.writeUInt16LE(0, 34)
    central.writeUInt16LE(0, 36)
    central.writeUInt32LE(0, 38)
    central.writeUInt32LE(offset, 42)
    centralParts.push(central, name)

    offset += local.length + name.length + data.length
  }
  const central = Buffer.concat(centralParts)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0)
  eocd.writeUInt16LE(0, 4)
  eocd.writeUInt16LE(0, 6)
  eocd.writeUInt16LE(entries.length, 8)
  eocd.writeUInt16LE(entries.length, 10)
  eocd.writeUInt32LE(central.length, 12)
  eocd.writeUInt32LE(offset, 16)
  eocd.writeUInt16LE(0, 20)
  return Buffer.concat([...localParts, central, eocd])
}

function findEndOfCentralDirectory(buffer) {
  if (buffer.length < 22) return -1
  const lowest = Math.max(0, buffer.length - 22 - 0xffff)
  let loose = -1
  for (let index = buffer.length - 22; index >= lowest; index -= 1) {
    if (buffer.readUInt32LE(index) !== 0x06054b50) continue
    if (index + 22 + buffer.readUInt16LE(index + 20) === buffer.length) return index
    if (loose < 0) loose = index
  }
  return loose
}

function readZip64Extra(extra, sizes) {
  let pointer = 0
  while (pointer + 4 <= extra.length) {
    const id = extra.readUInt16LE(pointer)
    const size = extra.readUInt16LE(pointer + 2)
    const body = pointer + 4
    if (body + size > extra.length) break
    if (id === 0x0001) {
      let cursor = body
      if (sizes.compSize === 0xffffffff && cursor + 8 <= body + size) { sizes.compSize = Number(extra.readBigUInt64LE(cursor)); cursor += 8 }
      if (sizes.uncompSize === 0xffffffff && cursor + 8 <= body + size) { sizes.uncompSize = Number(extra.readBigUInt64LE(cursor)); cursor += 8 }
      if (sizes.localOffset === 0xffffffff && cursor + 8 <= body + size) { sizes.localOffset = Number(extra.readBigUInt64LE(cursor)); cursor += 8 }
      return
    }
    pointer = body + size
  }
}

export function readZip(input) {
  const buffer = Buffer.isBuffer(input) ? input : Buffer.from(input)
  if (buffer.length > 64 * 1024 * 1024) throw new Error('.xmind 文件过大')
  const eocd = findEndOfCentralDirectory(buffer)
  if (eocd < 0) throw new Error('不是有效的 .xmind 文件（缺少 ZIP 目录）')
  let total = buffer.readUInt16LE(eocd + 10)
  let centralSize = buffer.readUInt32LE(eocd + 12)
  let centralOffset = buffer.readUInt32LE(eocd + 16)
  if (total === 0xffff || centralSize === 0xffffffff || centralOffset === 0xffffffff) {
    const locator = eocd - 20
    if (locator < 0 || buffer.readUInt32LE(locator) !== 0x07064b50) throw new Error('.xmind 文件缺少 ZIP64 目录')
    const zip64 = Number(buffer.readBigUInt64LE(locator + 8))
    if (zip64 + 56 > buffer.length || buffer.readUInt32LE(zip64) !== 0x06064b50) throw new Error('.xmind 文件 ZIP64 目录无效')
    total = Number(buffer.readBigUInt64LE(zip64 + 32))
    centralSize = Number(buffer.readBigUInt64LE(zip64 + 40))
    centralOffset = Number(buffer.readBigUInt64LE(zip64 + 48))
  }
  if (total > MAX_ZIP_ENTRIES) throw new Error('.xmind 文件条目过多')
  if (centralOffset < 0 || centralOffset + centralSize > buffer.length) throw new Error('.xmind 文件目录越界')

  const entries = new Map()
  let pointer = centralOffset
  for (let index = 0; index < total; index += 1) {
    if (pointer + 46 > buffer.length || buffer.readUInt32LE(pointer) !== 0x02014b50) throw new Error('.xmind 文件目录损坏')
    const flags = buffer.readUInt16LE(pointer + 8)
    const method = buffer.readUInt16LE(pointer + 10)
    const checksum = buffer.readUInt32LE(pointer + 16)
    const sizes = {
      compSize: buffer.readUInt32LE(pointer + 20),
      uncompSize: buffer.readUInt32LE(pointer + 24),
      localOffset: buffer.readUInt32LE(pointer + 42),
    }
    const nameLength = buffer.readUInt16LE(pointer + 28)
    const extraLength = buffer.readUInt16LE(pointer + 30)
    const commentLength = buffer.readUInt16LE(pointer + 32)
    const nameStart = pointer + 46
    const extraStart = nameStart + nameLength
    const next = extraStart + extraLength + commentLength
    if (next > buffer.length) throw new Error('.xmind 文件目录损坏')
    if (sizes.compSize === 0xffffffff || sizes.uncompSize === 0xffffffff || sizes.localOffset === 0xffffffff) {
      readZip64Extra(buffer.subarray(extraStart, extraStart + extraLength), sizes)
    }
    if (flags & 0x1) throw new Error('不支持加密的 .xmind 文件')
    const name = buffer.subarray(nameStart, extraStart).toString('utf8')
    if (!name) throw new Error('.xmind 文件条目缺少名称')
    if (sizes.uncompSize > MAX_UNCOMPRESSED) throw new Error('.xmind 内容条目过大')
    entries.set(name, { name, method, checksum, flags, ...sizes })
    pointer = next
  }

  function read(name) {
    const entry = entries.get(name)
    if (!entry) return null
    const local = entry.localOffset
    if (local + 30 > buffer.length || buffer.readUInt32LE(local) !== 0x04034b50) throw new Error('.xmind 文件条目损坏')
    const nameLength = buffer.readUInt16LE(local + 26)
    const extraLength = buffer.readUInt16LE(local + 28)
    const start = local + 30 + nameLength + extraLength
    if (start + entry.compSize > buffer.length) throw new Error('.xmind 文件条目越界')
    const compressed = buffer.subarray(start, start + entry.compSize)
    let output
    if (entry.method === 0) output = Buffer.from(compressed)
    else if (entry.method === 8) {
      try {
        output = inflateRawSync(compressed, { maxOutputLength: MAX_UNCOMPRESSED })
      } catch {
        throw new Error('.xmind 文件解压失败')
      }
    } else {
      throw new Error('.xmind 使用了不支持的压缩方式')
    }
    if (output.length !== entry.uncompSize) throw new Error('.xmind 条目长度不符')
    if (crc32(output) !== entry.checksum) throw new Error('.xmind 条目校验失败')
    return output
  }

  return { names: [...entries.keys()], read }
}

// ---------------------------------------------------------------------------
// Native note -> XMind

function clampText(value, max) {
  if (typeof value !== 'string') return ''
  const trimmed = value.trim()
  if (trimmed.length <= max) return trimmed
  return trimmed.slice(0, Math.max(0, max - 1)) + '…'
}

function clampOptional(value, max) {
  const text = clampText(value, max)
  return text
}

function cleanSource(source) {
  return {
    url: clampText(source?.url, NOTE_LIMITS.sourceUrl),
    title: clampText(source?.title, NOTE_LIMITS.sourceText),
    publisher: clampText(source?.publisher, NOTE_LIMITS.sourceText),
    accessedAt: clampText(source?.accessedAt, 80),
    supports: clampText(source?.supports, NOTE_LIMITS.sourceText),
    status: clampText(source?.status, 120),
  }
}

function cleanSources(value) {
  if (!Array.isArray(value)) return []
  return value.slice(0, NOTE_LIMITS.termSources).map(cleanSource)
}

function cleanTerm(term) {
  if (!term || typeof term !== 'object') return null
  return {
    canonicalName: clampText(term.canonicalName, NOTE_LIMITS.termName),
    aliases: Array.isArray(term.aliases)
      ? term.aliases.slice(0, NOTE_LIMITS.termAliases).map((alias) => clampText(alias, NOTE_LIMITS.termName)).filter(Boolean)
      : [],
    definition: clampOptional(term.definition, NOTE_LIMITS.termDefinition),
    scope: clampOptional(term.scope, NOTE_LIMITS.termScope),
    status: clampOptional(term.status, 120),
    whyNeeded: clampOptional(term.whyNeeded, NOTE_LIMITS.termDefinition),
    sources: cleanSources(term.sources),
  }
}

function topicFor(node, childTopics) {
  const topic = { id: node.id, class: 'topic', title: node.title }
  if (node.body) topic.notes = { plain: { content: node.body } }
  const label = KIND_LABELS[node.kind]
  if (label) topic.labels = [label]
  const firstUrl = (node.sources || []).find((source) => source.url)?.url
  if (firstUrl) topic.href = firstUrl
  if (childTopics.length > 0) topic.children = { attached: childTopics }
  topic.auraf = {
    version: 1,
    kind: node.kind,
    sources: cleanSources(node.sources),
    term: node.kind === 'term' ? cleanTerm(node.term) : null,
  }
  return topic
}

export function noteToXmindSheet(noteInput, { now = new Date().toISOString() } = {}) {
  const note = normalizeNote(noteInput, { now })
  const children = new Map()
  for (const node of note.nodes) {
    const key = node.parentId ?? ''
    if (!children.has(key)) children.set(key, [])
    children.get(key).push(node)
  }
  for (const list of children.values()) list.sort((left, right) => left.order - right.order || left.id.localeCompare(right.id))
  const seen = new Set()

  function build(node) {
    if (seen.has(node.id)) return null
    seen.add(node.id)
    const kids = (children.get(node.id) ?? []).map(build).filter(Boolean)
    return topicFor(node, kids)
  }

  const topLevel = (children.get('') ?? []).map(build).filter(Boolean)
  const rootTopic = {
    id: `root-${randomBytes(6).toString('hex')}`,
    class: 'topic',
    title: note.title,
    structureClass: 'org.xmind.ui.logic.right',
    auraf: { version: 1, role: 'note-root' },
  }
  if (topLevel.length > 0) rootTopic.children = { attached: topLevel }
  const relationships = note.relations.map((relation) => ({
    id: relation.id,
    class: 'relationship',
    end1Id: relation.from,
    end2Id: relation.to,
    title: relation.label || '',
    auraf: { type: relation.type, label: relation.label || '' },
  }))
  return {
    id: `sheet-${randomBytes(6).toString('hex')}`,
    class: 'sheet',
    title: note.title,
    rootTopic,
    relationships,
    auraf: { version: 1, noteId: note.id, noteVersion: note.version },
  }
}

export function exportXmind(noteInput, options = {}) {
  const note = normalizeNote(noteInput, options)
  const sheet = noteToXmindSheet(note, options)
  const content = Buffer.from(JSON.stringify([sheet]), 'utf8')
  const metadata = Buffer.from(JSON.stringify({
    dataStructureVersion: '2',
    creator: { name: 'AuraFolio', version: '0.1.0' },
    activeSheetId: sheet.id,
  }), 'utf8')
  const manifest = Buffer.from(JSON.stringify({
    'file-entries': { 'content.json': {}, 'metadata.json': {} },
  }), 'utf8')
  return writeZip([
    { name: 'content.json', data: content },
    { name: 'metadata.json', data: metadata },
    { name: 'manifest.json', data: manifest },
  ])
}

// ---------------------------------------------------------------------------
// XMind -> native note

function stripHtml(value) {
  return value
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&amp;/gi, '&')
}

function notesText(topic) {
  const notes = topic?.notes
  if (!notes || typeof notes !== 'object') return ''
  if (notes.plain) {
    if (typeof notes.plain === 'string') return notes.plain
    if (typeof notes.plain.content === 'string') return notes.plain.content
  }
  for (const key of ['realHTML', 'html']) {
    const value = notes[key]
    if (value && typeof value === 'object' && typeof value.content === 'string') return stripHtml(value.content)
    if (typeof value === 'string') return stripHtml(value)
  }
  return ''
}

function kindOf(topic, auraf) {
  if (typeof auraf?.kind === 'string' && NODE_KINDS.includes(auraf.kind)) return auraf.kind
  const labels = Array.isArray(topic?.labels) ? topic.labels : []
  for (const label of labels) {
    if (typeof label !== 'string') continue
    const text = label.trim()
    if (LABEL_KINDS.has(text)) return LABEL_KINDS.get(text)
    const match = /^(?:auraf|folio):kind[=:]([a-z]+)$/i.exec(text)
    if (match && NODE_KINDS.includes(match[1])) return match[1]
  }
  return 'topic'
}

function childTopics(topic) {
  const children = topic?.children
  if (!children || typeof children !== 'object') return []
  const list = []
  if (Array.isArray(children.attached)) list.push(...children.attached)
  // Detached topics are still children semantically; the native model has no
  // floating position, so they follow the attached ones in tree order.
  if (Array.isArray(children.detached)) list.push(...children.detached)
  return list.filter((child) => child && typeof child === 'object')
}

function topicsFromUnknown(input) {
  let data
  try {
    data = JSON.parse(input.toString('utf8').replace(/^\uFEFF/, ''))
  } catch {
    throw new Error('XMind 的 content.json 无法解析')
  }
  if (Array.isArray(data)) return data
  if (data && typeof data === 'object' && Array.isArray(data.sheets)) return data.sheets
  throw new Error('XMind 的 content.json 不是工作表数组')
}

function importWorkbookSheets(sheets, { now }) {
  if (!Array.isArray(sheets) || sheets.length === 0) throw new Error('XMind 文件没有可导入的工作表')
  if (sheets.length > MAX_SHEETS) throw new Error(`XMind 工作表过多（上限 ${MAX_SHEETS}）`)

  const warnings = []
  const notes = []

  for (const rawSheet of sheets) {
    if (!rawSheet || typeof rawSheet !== 'object' || Array.isArray(rawSheet)) {
      warnings.push('忽略了一个格式无效的工作表')
      continue
    }
    const root = rawSheet.rootTopic
    if (!root || typeof root !== 'object') throw new Error('XMind 工作表缺少根主题')
    const rawTitle = typeof rawSheet.title === 'string' && rawSheet.title.trim()
      ? rawSheet.title
      : (typeof root.title === 'string' && root.title.trim() ? root.title : '导入的笔记')
    const title = clampText(rawTitle, NOTE_LIMITS.title) || '导入的笔记'

    const taken = new Set()
    const sourceToNode = new Map()
    const nodes = []
    let truncated = false

    function allocateId(raw, prefix) {
      let id = typeof raw === 'string' && ID_PATTERN.test(raw) && !taken.has(raw)
        ? raw
        : `${prefix}-${randomBytes(6).toString('hex')}`
      while (taken.has(id)) id = `${prefix}-${randomBytes(6).toString('hex')}`
      taken.add(id)
      return id
    }

    function importSources(list) {
      if (!Array.isArray(list)) return []
      const sources = []
      for (const item of list) {
        if (sources.length >= NOTE_LIMITS.termSources) break
        if (typeof item === 'string') {
          if (item.trim()) sources.push(cleanSource({ url: item }))
          continue
        }
        if (!item || typeof item !== 'object') continue
        const source = cleanSource(item)
        if (source.url || source.title || source.publisher || source.supports) sources.push(source)
      }
      return sources
    }

    function importTerm(raw, fallbackName) {
      const value = raw && typeof raw === 'object' ? raw : {}
      const canonicalName = clampText(typeof value.canonicalName === 'string' ? value.canonicalName : fallbackName, NOTE_LIMITS.termName) || fallbackName
      return {
        canonicalName,
        aliases: Array.isArray(value.aliases)
          ? value.aliases.slice(0, NOTE_LIMITS.termAliases).map((alias) => clampText(typeof alias === 'string' ? alias : '', NOTE_LIMITS.termName)).filter(Boolean)
          : [],
        definition: clampText(value.definition, NOTE_LIMITS.termDefinition),
        scope: clampText(value.scope, NOTE_LIMITS.termScope),
        status: clampText(value.status, 120),
        whyNeeded: clampText(value.whyNeeded, NOTE_LIMITS.termDefinition),
        sources: importSources(value.sources),
      }
    }

    function importTopic(topic, parentId, order) {
      if (nodes.length >= NOTE_LIMITS.nodes) {
        truncated = true
        return
      }
      const auraf = topic.auraf && typeof topic.auraf === 'object' && !Array.isArray(topic.auraf) ? topic.auraf : {}
      const id = allocateId(topic.id, 'node')
      if (typeof topic.id === 'string' && topic.id && !sourceToNode.has(topic.id)) sourceToNode.set(topic.id, id)
      const kind = kindOf(topic, auraf)
      const nodeTitle = clampText(typeof topic.title === 'string' ? topic.title : '', NOTE_LIMITS.nodeTitle) || '未命名节点'
      let sources = importSources(auraf.sources)
      if (sources.length === 0 && typeof topic.href === 'string' && topic.href.trim()) {
        sources = [cleanSource({ url: topic.href, title: nodeTitle })]
      }
      const node = {
        id,
        parentId,
        order,
        kind,
        title: nodeTitle,
        body: clampText(notesText(topic), NOTE_LIMITS.nodeBody),
        sources,
        createdAt: now,
        updatedAt: now,
      }
      if (kind === 'term') node.term = importTerm(auraf.term, nodeTitle)
      nodes.push(node)
      const children = childTopics(topic)
      children.forEach((child, index) => importTopic(child, id, index))
    }

    const rootAuf = root.auraf && typeof root.auraf === 'object' ? root.auraf : {}
    if (rootAuf.role === 'note-root') {
      if (typeof root.id === 'string' && root.id) sourceToNode.set(root.id, allocateId(undefined, 'node'))
      childTopics(root).forEach((child, index) => importTopic(child, null, index))
    } else {
      importTopic(root, null, 0)
    }

    const relations = []
    const rawRelations = Array.isArray(rawSheet.relationships) ? rawSheet.relationships : []
    for (const raw of rawRelations) {
      if (!raw || typeof raw !== 'object') continue
      const from = sourceToNode.get(raw.end1Id)
      const to = sourceToNode.get(raw.end2Id)
      if (!from || !to || from === to) {
        warnings.push('忽略了一条端点不存在或指向自身的关系')
        continue
      }
      if (relations.length >= NOTE_LIMITS.relations) {
        warnings.push('关系数量超过上限，已截断')
        break
      }
      const relationAuf = raw.auraf && typeof raw.auraf === 'object' ? raw.auraf : {}
      relations.push({
        id: allocateId(raw.id, 'rel'),
        from,
        to,
        type: clampText(typeof relationAuf.type === 'string' && relationAuf.type ? relationAuf.type : 'relates', 60) || 'relates',
        label: clampText(typeof raw.title === 'string' && raw.title ? raw.title : (typeof relationAuf.label === 'string' ? relationAuf.label : ''), 300),
        createdAt: now,
      })
    }
    if (truncated) warnings.push(`工作表「${title}」节点数超过上限，已截断到 ${NOTE_LIMITS.nodes} 个`)

    let note
    try {
      note = normalizeNote({ title, nodes, relations, createdAt: now, updatedAt: now }, { now })
    } catch (error) {
      throw new Error(`工作表「${title}」无法导入：${error instanceof Error ? error.message : String(error)}`)
    }
    notes.push(note)
  }

  if (notes.length === 0) throw new Error('XMind 文件没有可导入的工作表')
  return { notes, warnings }
}

// ---------------------------------------------------------------------------
// Legacy XMind 8 content.xml

function decodeXmlEntities(value) {
  return value.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[A-Za-z][A-Za-z0-9]*);/g, (match, entity) => {
    if (entity === 'amp') return '&'
    if (entity === 'lt') return '<'
    if (entity === 'gt') return '>'
    if (entity === 'quot') return '"'
    if (entity === 'apos') return "'"
    let code = Number.NaN
    if (entity.startsWith('#x') || entity.startsWith('#X')) code = Number.parseInt(entity.slice(2), 16)
    else if (entity.startsWith('#')) code = Number.parseInt(entity.slice(1), 10)
    // Unknown named entities (including DTD-defined ones) stay literal; they
    // are never expanded, so entity-expansion bombs have no effect.
    if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) return match
    return String.fromCodePoint(code)
  })
}

function parseXmlAttributes(source) {
  const attrs = new Map()
  const pattern = /([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g
  let match
  while ((match = pattern.exec(source)) !== null) {
    attrs.set(match[1], decodeXmlEntities(match[2] ?? match[3] ?? ''))
  }
  return attrs
}

function parseXmlDocument(text) {
  const root = { name: '#document', attrs: new Map(), children: [], text: '' }
  const stack = [root]
  let index = 0
  while (index < text.length) {
    const lt = text.indexOf('<', index)
    if (lt < 0) {
      stack[stack.length - 1].text += decodeXmlEntities(text.slice(index))
      break
    }
    if (lt > index) stack[stack.length - 1].text += decodeXmlEntities(text.slice(index, lt))
    if (text.startsWith('<!--', lt)) {
      const end = text.indexOf('-->', lt + 4)
      if (end < 0) throw new Error('注释未闭合')
      index = end + 3
      continue
    }
    if (text.startsWith('<![CDATA[', lt)) {
      const end = text.indexOf(']]>', lt + 9)
      if (end < 0) throw new Error('CDATA 未闭合')
      stack[stack.length - 1].text += text.slice(lt + 9, end)
      index = end + 3
      continue
    }
    if (text.startsWith('<?', lt)) {
      const end = text.indexOf('?>', lt + 2)
      if (end < 0) throw new Error('处理指令未闭合')
      index = end + 2
      continue
    }
    if (text.startsWith('<!', lt)) {
      // DOCTYPE and other declarations are skipped; no custom entity is ever
      // resolved or expanded.
      let cursor = lt + 2
      let bracketDepth = 0
      while (cursor < text.length) {
        const ch = text[cursor]
        if (ch === '[') bracketDepth += 1
        else if (ch === ']') bracketDepth = Math.max(0, bracketDepth - 1)
        else if (ch === '>' && bracketDepth === 0) break
        cursor += 1
      }
      if (cursor >= text.length) throw new Error('声明未闭合')
      index = cursor + 1
      continue
    }
    let cursor = lt + 1
    let quote = ''
    while (cursor < text.length) {
      const ch = text[cursor]
      if (quote) {
        if (ch === quote) quote = ''
      } else if (ch === '"' || ch === "'") {
        quote = ch
      } else if (ch === '>') {
        break
      }
      cursor += 1
    }
    if (cursor >= text.length) throw new Error('标签未闭合')
    const raw = text.slice(lt + 1, cursor)
    index = cursor + 1
    if (raw.startsWith('/')) {
      const name = raw.slice(1).trim()
      const top = stack.pop()
      if (!top || top.name !== name) throw new Error(`标签不匹配：<${name}> 与 <${top?.name ?? '无'}>`)
      continue
    }
    const selfClosing = raw.trimEnd().endsWith('/')
    const body = (selfClosing ? raw.trimEnd().slice(0, -1) : raw).trim()
    const nameMatch = /^([^\s/>]+)/.exec(body)
    if (!nameMatch) throw new Error('标签无效')
    const name = nameMatch[1]
    const element = { name, attrs: parseXmlAttributes(body.slice(name.length)), children: [], text: '' }
    stack[stack.length - 1].children.push(element)
    if (!selfClosing) stack.push(element)
  }
  if (stack.length !== 1) throw new Error('标签未闭合')
  return root
}

function xmlLocalName(name) {
  const colon = name.lastIndexOf(':')
  return colon >= 0 ? name.slice(colon + 1) : name
}

function xmlChildren(element, localName) {
  return element ? element.children.filter((child) => xmlLocalName(child.name) === localName) : []
}

function xmlChild(element, localName) {
  return xmlChildren(element, localName)[0] || null
}

function xmlDescendant(element, localName) {
  if (!element) return null
  for (const child of element.children) {
    if (xmlLocalName(child.name) === localName) return child
    const found = xmlDescendant(child, localName)
    if (found) return found
  }
  return null
}

function xmlText(element) {
  if (!element) return ''
  return element.text + element.children.map(xmlText).join('')
}

function xmlBlockText(element) {
  if (!element) return ''
  const breaks = new Set(['p', 'div', 'li', 'tr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'br'])
  let text = element.text
  for (const child of element.children) {
    const name = xmlLocalName(child.name)
    if (name === 'br') {
      text += '\n'
      continue
    }
    text += xmlBlockText(child)
    if (breaks.has(name)) text += '\n'
  }
  return text
}

function xmlAttribute(element, ...names) {
  if (!element) return ''
  for (const name of names) {
    if (element.attrs.has(name)) return element.attrs.get(name)
  }
  // Namespaced attributes such as xlink:href match by local name.
  for (const [key, value] of element.attrs) {
    if (names.includes(xmlLocalName(key))) return value
  }
  return ''
}

function legacyTopicFromXml(element) {
  const topic = {
    id: xmlAttribute(element, 'id'),
    title: xmlText(xmlChild(element, 'title')).trim(),
  }
  const notes = xmlChild(element, 'notes')
  if (notes) {
    const plain = xmlDescendant(notes, 'plain')
    if (plain) {
      topic.notes = { plain: { content: xmlText(plain) } }
    } else {
      const html = xmlDescendant(notes, 'html')
      if (html) topic.notes = { realHTML: { content: xmlBlockText(html).trim() } }
    }
  }
  const labels = xmlChild(element, 'labels')
  if (labels) {
    const values = xmlChildren(labels, 'label').map((label) => xmlText(label).trim()).filter(Boolean)
    if (values.length > 0) topic.labels = values
  }
  const hrefText = xmlText(xmlChild(element, 'href')).trim()
  const href = hrefText || xmlAttribute(element, 'href')
  if (href) topic.href = href
  const children = xmlChild(element, 'children')
  if (children) {
    const attached = []
    const detached = []
    for (const group of xmlChildren(children, 'topics')) {
      const bucket = xmlAttribute(group, 'type') === 'detached' ? detached : attached
      for (const child of xmlChildren(group, 'topic')) bucket.push(legacyTopicFromXml(child))
    }
    if (attached.length > 0 || detached.length > 0) {
      topic.children = {}
      if (attached.length > 0) topic.children.attached = attached
      if (detached.length > 0) topic.children.detached = detached
    }
  }
  return topic
}

function legacySheetsFromXml(buffer) {
  const document = parseXmlDocument(buffer.toString('utf8').replace(/^\uFEFF/, ''))
  const content = document.children.find((child) => xmlLocalName(child.name) === 'xmap-content')
  if (!content) throw new Error('缺少 xmap-content 根元素')
  const sheets = []
  for (const sheet of xmlChildren(content, 'sheet')) {
    const rootTopic = xmlChild(sheet, 'topic')
    if (!rootTopic) throw new Error('工作表缺少根主题')
    const relationships = xmlChild(sheet, 'relationships')
    sheets.push({
      id: xmlAttribute(sheet, 'id'),
      title: xmlText(xmlChild(sheet, 'title')).trim(),
      rootTopic: legacyTopicFromXml(rootTopic),
      relationships: xmlChildren(relationships, 'relationship').map((relationship) => ({
        id: xmlAttribute(relationship, 'id'),
        class: 'relationship',
        end1Id: xmlAttribute(relationship, 'end1'),
        end2Id: xmlAttribute(relationship, 'end2'),
        title: xmlText(xmlChild(relationship, 'title')).trim(),
        auraf: { type: xmlAttribute(relationship, 'type') || 'relates' },
      })),
    })
  }
  return sheets
}

export function importXmind(input, { now = new Date().toISOString() } = {}) {
  const zip = readZip(input)
  const content = zip.read('content.json')
  if (content) return importWorkbookSheets(topicsFromUnknown(content), { now })
  const legacy = zip.read('content.xml')
  if (legacy) {
    let sheets
    try {
      sheets = legacySheetsFromXml(legacy)
    } catch (error) {
      throw new Error(`XMind 8 的 content.xml 无法解析：${error instanceof Error ? error.message : String(error)}`)
    }
    return importWorkbookSheets(sheets, { now })
  }
  throw new Error('不是有效的 .xmind 文件：缺少 content.json 或 content.xml')
}
