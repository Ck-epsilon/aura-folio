import { FACT_TYPES, SLUG_MAX_LENGTH } from './constants.js'
import { fail } from './errors.js'

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const REQUIRED_FIELDS = ['name', 'description', 'type', 'created', 'modified']
const KNOWN_FIELDS = new Set([
  ...REQUIRED_FIELDS,
  'source_session',
  'links',
])
const CONTROL_CHARACTERS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/
const LINE_SEPARATORS = /[\r\n\u2028\u2029]/

export function isSlug(value) {
  return (
    typeof value === 'string'
    && value.length > 0
    && value.length <= SLUG_MAX_LENGTH
    && SLUG_PATTERN.test(value)
  )
}

export function assertSlug(value, label = 'name') {
  if (!isSlug(value)) {
    fail(
      'FAVILLA_INVALID_NAME',
      `${label} must be a lowercase kebab-case slug (1-${SLUG_MAX_LENGTH} characters: a-z, 0-9, single hyphens)`,
    )
  }
  return value
}

export function assertType(value) {
  if (!FACT_TYPES.includes(value)) {
    fail('FAVILLA_INVALID_TYPE', `type must be one of: ${FACT_TYPES.join(', ')}`)
  }
  return value
}

function assertTimestamp(value, label, code = 'FAVILLA_INVALID_FILE') {
  if (
    typeof value !== 'string'
    || !value.includes('T')
    || !Number.isFinite(Date.parse(value))
  ) {
    fail(code, `${label} must be an ISO 8601 timestamp`)
  }
  return value
}

export function normalizeDescription(value) {
  if (typeof value !== 'string') {
    fail('FAVILLA_INVALID_INPUT', 'description must be a string')
  }
  if (LINE_SEPARATORS.test(value)) {
    fail('FAVILLA_INVALID_INPUT', 'description must be a single line')
  }
  if (CONTROL_CHARACTERS.test(value)) {
    fail('FAVILLA_INVALID_INPUT', 'description must not contain control characters')
  }
  const description = value.trim()
  if (!description) {
    fail('FAVILLA_INVALID_INPUT', 'description must not be empty')
  }
  return description
}

export function normalizeBody(value) {
  if (typeof value !== 'string') {
    fail('FAVILLA_INVALID_INPUT', 'content must be a string')
  }
  const body = value.replace(/\r\n?/g, '\n').trim()
  if (!body) {
    fail('FAVILLA_INVALID_INPUT', 'content must not be empty')
  }
  return body
}

function unquote(raw, label) {
  const value = raw.trim()
  if (value.startsWith('"')) {
    try {
      const parsed = JSON.parse(value)
      if (typeof parsed !== 'string') throw new Error('not a string')
      return parsed
    } catch {
      fail('FAVILLA_INVALID_FILE', `${label} is not a valid quoted string`)
    }
  }
  if (value.startsWith("'")) {
    if (value.length < 2 || !value.endsWith("'")) {
      fail('FAVILLA_INVALID_FILE', `${label} has an unterminated single-quoted string`)
    }
    return value.slice(1, -1).replace(/''/g, "'")
  }
  return value
}

function parseLinks(raw) {
  const value = raw.trim()
  if (!value.startsWith('[') || !value.endsWith(']')) {
    fail('FAVILLA_INVALID_FILE', 'links must be an inline array like [name-one, name-two]')
  }
  const inner = value.slice(1, -1).trim()
  if (!inner) return []
  const links = []
  for (const part of inner.split(',')) {
    const link = unquote(part, 'links entry')
    assertSlug(link, 'links entry')
    if (!links.includes(link)) links.push(link)
  }
  return links
}

/** Slugs referenced as `[[slug]]` in a fact body, in first-appearance order. */
export function extractLinks(body) {
  const links = []
  const pattern = /\[\[([^\[\]\n]+)\]\]/g
  let match
  while ((match = pattern.exec(body)) !== null) {
    const candidate = match[1].trim()
    if (isSlug(candidate) && !links.includes(candidate)) links.push(candidate)
  }
  return links
}

/** Union of body-derived `[[slug]]` links and optional explicit link slugs. */
export function deriveLinks(body, extra = []) {
  if (extra !== undefined && !Array.isArray(extra)) {
    fail('FAVILLA_INVALID_INPUT', 'links must be an array of slugs')
  }
  const links = extractLinks(body)
  for (const item of extra ?? []) {
    const slug = assertSlug(item, 'links entry')
    if (!links.includes(slug)) links.push(slug)
  }
  return links
}

/** Parse one fact file. Unknown/missing/malformed fields fail with FAVILLA_INVALID_FILE. */
export function parseFact(text, { expectedName } = {}) {
  if (typeof text !== 'string') {
    fail('FAVILLA_INVALID_FILE', 'fact must be text')
  }
  const lines = text.replace(/\r\n?/g, '\n').split('\n')
  if (lines[0] !== '---') {
    fail('FAVILLA_INVALID_FILE', 'fact must start with YAML frontmatter')
  }
  let close = -1
  for (let index = 1; index < lines.length; index += 1) {
    if (lines[index] === '---') {
      close = index
      break
    }
  }
  if (close < 0) {
    fail('FAVILLA_INVALID_FILE', 'frontmatter is not closed')
  }

  const fields = new Map()
  for (let index = 1; index < close; index += 1) {
    const line = lines[index]
    if (!line.trim() || line.trimStart().startsWith('#')) continue
    const match = /^([A-Za-z_][A-Za-z0-9_]*):\s*(.*)$/.exec(line)
    if (!match) {
      fail('FAVILLA_INVALID_FILE', `frontmatter line ${index + 1} is not a key: value pair`)
    }
    const [, key, raw] = match
    if (!KNOWN_FIELDS.has(key)) {
      fail('FAVILLA_INVALID_FILE', `unknown frontmatter field "${key}"`)
    }
    if (fields.has(key)) {
      fail('FAVILLA_INVALID_FILE', `duplicate frontmatter field "${key}"`)
    }
    fields.set(key, raw)
  }
  for (const key of REQUIRED_FIELDS) {
    if (!fields.has(key)) {
      fail('FAVILLA_INVALID_FILE', `missing frontmatter field "${key}"`)
    }
  }

  const meta = {
    name: unquote(fields.get('name'), 'name'),
    description: unquote(fields.get('description'), 'description'),
    type: unquote(fields.get('type'), 'type'),
    created: unquote(fields.get('created'), 'created'),
    modified: unquote(fields.get('modified'), 'modified'),
  }
  assertSlug(meta.name)
  if (expectedName !== undefined && meta.name !== expectedName) {
    fail('FAVILLA_INVALID_FILE', `frontmatter name "${meta.name}" does not match file name "${expectedName}"`)
  }
  meta.description = normalizeDescription(meta.description)
  assertType(meta.type)
  assertTimestamp(meta.created, 'created')
  assertTimestamp(meta.modified, 'modified')
  if (fields.has('source_session')) {
    const sourceSession = unquote(fields.get('source_session'), 'source_session')
    if (
      !sourceSession.trim()
      || LINE_SEPARATORS.test(sourceSession)
      || CONTROL_CHARACTERS.test(sourceSession)
    ) {
      fail('FAVILLA_INVALID_FILE', 'source_session must be a non-empty one-line string')
    }
    meta.source_session = sourceSession.trim()
  }
  meta.links = fields.has('links') ? parseLinks(fields.get('links')) : []

  const body = lines.slice(close + 1).join('\n').trim()
  if (!body) {
    fail('FAVILLA_INVALID_FILE', 'fact body is empty')
  }
  return { meta, body }
}

/** Serialize one fact canonically. Fixed key order: name/description/type/created/modified, optional source_session/links. */
export function serializeFact(meta, body) {
  if (meta === null || typeof meta !== 'object') {
    fail('FAVILLA_INVALID_INPUT', 'fact metadata must be an object')
  }
  const name = assertSlug(meta.name)
  const description = normalizeDescription(meta.description)
  const type = assertType(meta.type)
  assertTimestamp(meta.created, 'created', 'FAVILLA_INVALID_INPUT')
  assertTimestamp(meta.modified, 'modified', 'FAVILLA_INVALID_INPUT')
  const content = normalizeBody(body)

  const links = []
  if (meta.links !== undefined) {
    if (!Array.isArray(meta.links)) {
      fail('FAVILLA_INVALID_INPUT', 'links must be an array of slugs')
    }
    for (const item of meta.links) {
      const slug = assertSlug(item, 'links entry')
      if (!links.includes(slug)) links.push(slug)
    }
  }

  const lines = [
    '---',
    `name: ${name}`,
    `description: ${JSON.stringify(description)}`,
    `type: ${type}`,
    `created: ${meta.created}`,
    `modified: ${meta.modified}`,
  ]
  if (meta.source_session !== undefined) {
    if (
      typeof meta.source_session !== 'string'
      || !meta.source_session.trim()
      || LINE_SEPARATORS.test(meta.source_session)
      || CONTROL_CHARACTERS.test(meta.source_session)
    ) {
      fail('FAVILLA_INVALID_INPUT', 'source_session must be a non-empty one-line string')
    }
    lines.push(`source_session: ${JSON.stringify(meta.source_session.trim())}`)
  }
  if (links.length > 0) lines.push(`links: [${links.join(', ')}]`)
  lines.push('---', '', content, '')
  return lines.join('\n')
}
