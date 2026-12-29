// Validation for the alignment model's structured decisions. Model output is
// treated as untrusted JSON: unknown fields are dropped, text is bounded, and
// source URLs must match a URL actually returned by the Host's web search.

export const ALIGNMENT_LIMITS = Object.freeze({
  draft: 12000,
  message: 2000,
  stageText: 1200,
  listItems: 16,
  factText: 1200,
  termName: 160,
  termText: 4000,
  termAliases: 16,
  sourceUrl: 2000,
  sourceText: 600,
  termsPerUpdate: 10,
  questionTitle: 600,
  questionWhy: 1200,
  optionLabel: 500,
  optionDetail: 1200,
  finalDraft: 30000,
})

export const ALIGNMENT_STAGES = Object.freeze([
  { id: 'domain', label: '领域测绘' },
  { id: 'terms', label: '术语提炼' },
  { id: 'reframe', label: '问题重构' },
  { id: 'reverse', label: '反向对齐' },
  { id: 'finalize', label: '成稿收敛' },
])
const STAGE_IDS = new Set(ALIGNMENT_STAGES.map((stage) => stage.id))

export function protocolError(message) {
  const error = new Error(message)
  error.outputProtocol = true
  return error
}

function text(value, max, field, { optional = false } = {}) {
  if (value === undefined || value === null) {
    if (optional) return ''
    throw protocolError(`${field} 不能为空`)
  }
  if (typeof value !== 'string') throw protocolError(`${field} 必须是字符串`)
  const trimmed = value.trim()
  if (!optional && !trimmed) throw protocolError(`${field} 不能为空`)
  if (trimmed.length > max) throw protocolError(`${field} 超过长度上限`)
  return trimmed
}

function stringList(value, field, maxItems = ALIGNMENT_LIMITS.listItems, maxLength = ALIGNMENT_LIMITS.stageText) {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) throw protocolError(`${field} 必须是数组`)
  if (value.length > maxItems) throw protocolError(`${field} 数量超过上限`)
  return value.map((item, index) => text(item, maxLength, `${field}[${index}]`)).filter(Boolean)
}

function sanitizeSources(value, knownSources, nowDate, field) {
  if (value === undefined || value === null) return []
  if (!Array.isArray(value)) throw protocolError(`${field} 必须是数组`)
  const sources = []
  for (let index = 0; index < value.length && sources.length < 24; index += 1) {
    const item = value[index]
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue
    const url = typeof item.url === 'string' ? item.url.trim() : ''
    if (!url || !knownSources.has(url)) continue
    const known = knownSources.get(url)
    sources.push({
      url,
      title: text(item.title, ALIGNMENT_LIMITS.sourceText, `${field}[${index}].title`, { optional: true })
        || text(known?.title, ALIGNMENT_LIMITS.sourceText, `${field}[${index}].title`, { optional: true }),
      publisher: text(item.publisher, ALIGNMENT_LIMITS.sourceText, `${field}[${index}].publisher`, { optional: true }),
      accessedAt: nowDate,
      supports: text(item.supports, ALIGNMENT_LIMITS.sourceText, `${field}[${index}].supports`, { optional: true }),
      status: '外部来源',
    })
  }
  return sources
}

function validateTerm(item, index, knownSources, nowDate) {
  if (!item || typeof item !== 'object' || Array.isArray(item)) throw protocolError(`terms[${index}] 格式无效`)
  const sources = sanitizeSources(item.sources, knownSources, nowDate, `terms[${index}].sources`)
  const aliases = stringList(item.aliases, `terms[${index}].aliases`, ALIGNMENT_LIMITS.termAliases, ALIGNMENT_LIMITS.termName)
  let status = text(item.status, 120, `terms[${index}].status`, { optional: true })
  if (!status) status = sources.length > 0 ? '外部来源' : '模型知识，未核实'
  if (sources.length === 0 && !/未核实|模型知识/.test(status)) status = '模型知识，未核实'
  return {
    canonicalName: text(item.canonicalName, ALIGNMENT_LIMITS.termName, `terms[${index}].canonicalName`),
    aliases,
    definition: text(item.definition, ALIGNMENT_LIMITS.termText, `terms[${index}].definition`, { optional: true }),
    scope: text(item.scope, 300, `terms[${index}].scope`, { optional: true }),
    status,
    whyNeeded: text(item.whyNeeded, ALIGNMENT_LIMITS.termText, `terms[${index}].whyNeeded`, { optional: true }),
    sources,
  }
}

function validateDomain(value, knownSources, nowDate) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw protocolError('domain 格式无效')
  const factsRaw = value.facts === undefined || value.facts === null ? [] : value.facts
  if (!Array.isArray(factsRaw)) throw protocolError('domain.facts 必须是数组')
  const facts = factsRaw.slice(0, 20).map((fact, index) => {
    if (!fact || typeof fact !== 'object' || Array.isArray(fact)) throw protocolError(`domain.facts[${index}] 格式无效`)
    const sources = sanitizeSources(fact.sources, knownSources, nowDate, `domain.facts[${index}].sources`)
    const status = fact.status === 'verified' && sources.length > 0 ? 'verified' : 'unverified'
    return {
      text: text(fact.text, ALIGNMENT_LIMITS.factText, `domain.facts[${index}].text`),
      status,
      sources,
    }
  })
  return {
    hypotheses: stringList(value.hypotheses, 'domain.hypotheses'),
    dimensions: stringList(value.dimensions, 'domain.dimensions'),
    facts,
    unverified: stringList(value.unverified, 'domain.unverified'),
  }
}

function validateFramework(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw protocolError('framework 格式无效')
  return {
    recommended: text(value.recommended, ALIGNMENT_LIMITS.stageText, 'framework.recommended'),
    alternatives: stringList(value.alternatives, 'framework.alternatives'),
    scope: text(value.scope, ALIGNMENT_LIMITS.stageText, 'framework.scope', { optional: true }),
    nonGoals: stringList(value.nonGoals, 'framework.nonGoals'),
  }
}

function validateConfirmations(value) {
  if (!Array.isArray(value)) throw protocolError('confirmations 必须是数组')
  if (value.length > 12) throw protocolError('confirmations 数量超过上限')
  const states = new Set(['confirmed', 'assumed', 'pending'])
  return value.map((item, index) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw protocolError(`confirmations[${index}] 格式无效`)
    const state = states.has(item.state) ? item.state : 'pending'
    return {
      key: text(item.key, 60, `confirmations[${index}].key`),
      label: text(item.label, 160, `confirmations[${index}].label`),
      value: text(item.value, 1000, `confirmations[${index}].value`, { optional: true }),
      state,
    }
  })
}

function validateQuestion(value) {
  if (value === null) return null
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw protocolError('question 格式无效')
  const optionsRaw = Array.isArray(value.options) ? value.options : []
  if (optionsRaw.length < 1 || optionsRaw.length > 8) throw protocolError('question.options 需要 1–8 个选项')
  const taken = new Set()
  const options = optionsRaw.map((option, index) => {
    if (!option || typeof option !== 'object' || Array.isArray(option)) throw protocolError(`question.options[${index}] 格式无效`)
    let id = text(option.id, 80, `question.options[${index}].id`, { optional: true }) || `opt-${index + 1}`
    if (taken.has(id)) id = `${id}-${index + 1}`
    taken.add(id)
    return {
      id,
      label: text(option.label, ALIGNMENT_LIMITS.optionLabel, `question.options[${index}].label`),
      detail: text(option.detail, ALIGNMENT_LIMITS.optionDetail, `question.options[${index}].detail`, { optional: true }),
      recommended: option.recommended === true,
    }
  })
  let id = text(value.id, 80, 'question.id', { optional: true })
  if (!id) id = `q-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
  return {
    id,
    multiple: value.multiple === true,
    title: text(value.title, ALIGNMENT_LIMITS.questionTitle, 'question.title'),
    why: text(value.why, ALIGNMENT_LIMITS.questionWhy, 'question.why', { optional: true }),
    options,
  }
}

export function parseModelJson(textValue, open, close) {
  const count = (haystack, needle) => haystack.split(needle).length - 1
  if (count(textValue, open) !== 1 || count(textValue, close) !== 1) throw protocolError('模型输出标记不符合约定')
  const start = textValue.indexOf(open)
  const end = textValue.indexOf(close, start + open.length)
  if (start < 0 || end < start + open.length) throw protocolError('模型输出不完整')
  if (textValue.slice(0, start).trim() || textValue.slice(end + close.length).trim()) {
    throw protocolError('模型在标记之外输出了文字')
  }
  const raw = textValue.slice(start + open.length, end).trim()
  let parsed
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw protocolError('模型输出的 JSON 无法解析')
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw protocolError('模型输出的 JSON 不是对象')
  return parsed
}

export function validateSearchAction(obj) {
  if (!Array.isArray(obj.queries)) throw protocolError('search.queries 必须是数组')
  const queries = obj.queries
    .map((query) => (typeof query === 'string' ? query.trim() : ''))
    .filter(Boolean)
    .slice(0, 3)
  if (queries.length === 0) throw protocolError('search.queries 不能为空')
  return queries.map((query) => query.slice(0, 200))
}

export function validateUpdate(obj, knownSources, nowDate) {
  if (!STAGE_IDS.has(obj.stage)) throw protocolError('stage 必须是 domain / terms / reframe / reverse / finalize 之一')
  const result = {
    stage: obj.stage,
    message: text(obj.message, ALIGNMENT_LIMITS.message, 'message', { optional: true }),
  }
  if (Object.prototype.hasOwnProperty.call(obj, 'domain') && obj.domain !== null) {
    result.domain = validateDomain(obj.domain, knownSources, nowDate)
  }
  if (Array.isArray(obj.terms) && obj.terms.length > 0) {
    if (obj.terms.length > ALIGNMENT_LIMITS.termsPerUpdate) throw protocolError('terms 数量超过上限')
    result.terms = obj.terms.map((term, index) => validateTerm(term, index, knownSources, nowDate))
  }
  if (Object.prototype.hasOwnProperty.call(obj, 'framework') && obj.framework !== null) {
    result.framework = validateFramework(obj.framework)
  }
  if (Object.prototype.hasOwnProperty.call(obj, 'confirmations') && obj.confirmations !== null) {
    result.confirmations = validateConfirmations(obj.confirmations)
  }
  const finalDraft = typeof obj.finalDraft === 'string' ? obj.finalDraft.trim() : ''
  if (finalDraft) {
    if (finalDraft.length > ALIGNMENT_LIMITS.finalDraft) throw protocolError('finalDraft 超过长度上限')
    result.finalDraft = finalDraft
    result.stage = 'finalize'
    result.question = null
  } else if (Object.prototype.hasOwnProperty.call(obj, 'question')) {
    result.question = validateQuestion(obj.question)
  } else if (Object.prototype.hasOwnProperty.call(obj, 'finalDraft') && obj.finalDraft === null) {
    result.question = null
  }
  return result
}

export function stageList(stage, status) {
  const current = Math.max(0, ALIGNMENT_STAGES.findIndex((item) => item.id === stage))
  return ALIGNMENT_STAGES.map((item, index) => ({
    ...item,
    state: status === 'final' ? 'done' : index < current ? 'done' : index === current ? 'current' : 'pending',
  }))
}
