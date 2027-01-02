// Complete visible prior conversation for the terminology flow. Session history
// is read-only context: it is selected in the Host and always wrapped in random
// input boundaries before it reaches the model.

export const HISTORY_LIMITS = Object.freeze({
  maxTurns: 200,
  maxChars: 12000,
  maxMessageChars: 2000,
  maxSummaryChars: 4000,
  maxImages: 4,
})

const TURN_OVERHEAD = 96
const SUMMARY_OVERHEAD = 64
const ORDER_NOTE_OVERHEAD = 180
const IMAGE_NOTE_OVERHEAD = 220
const REMINDER_BLOCK = /^<system-reminder(?:\s[^>]*)?>[\s\S]*<\/system-reminder>$/i
const COMPACT_CHECKPOINT_KIND = 'compact-checkpoint'

// DSH's compaction-basic treats these user-role sources as dialogue input.
// Keep the same set so answers to questions, IM, agent, schedule and goal
// prompts survive while context injections remain excluded.
const DIALOGUE_SOURCE_KINDS = new Set([
  'user', 'user-question-reply', 'im', 'agent-message', 'team-message', 'goal', 'schedule', 'webhook',
])
// Non-dialogue user messages are normally injected notices/tool context inside
// a turn and must stay transparent. Only sources known to start a fresh
// autonomous turn end the previous turn.
const NON_DIALOGUE_TURN_KINDS = new Set(['session-auto-resume'])

function textBlocks(message) {
  const content = Array.isArray(message?.content) ? message.content : []
  const parts = []
  for (const block of content) {
    if (block?.type === 'text' && typeof block.text === 'string' && block.text.trim()) {
      parts.push(block.text.trim())
    }
  }
  return parts.join('\n')
}

function recentMessagesFrom(text, preferLast = false) {
  if (typeof text !== 'string' || !text) return ''
  const openTag = '<recent-messages>'
  const closeTag = '</recent-messages>'
  const openAt = preferLast ? text.lastIndexOf(openTag) : text.indexOf(openTag)
  if (openAt < 0) return ''
  const closeAt = preferLast
    ? text.lastIndexOf(closeTag)
    : text.indexOf(closeTag, openAt + openTag.length)
  if (closeAt <= openAt) return ''
  return text.slice(openAt + openTag.length, closeAt).trim()
}

function composeCheckpointText(summary, recent) {
  const parts = []
  if (summary) parts.push(summary)
  if (recent) parts.push(`（压缩记录中保留的较早对话）\n${recent}`)
  return parts.join('\n\n')
}

function checkpointSummaryText(message) {
  const blocks = (Array.isArray(message?.content) ? message.content : [])
    .filter((block) => block?.type === 'text' && typeof block.text === 'string')
    .map((block) => block.text)
  if (blocks.length === 0) return ''
  const openTag = '<compacted-summary>'
  const closeTag = '</compacted-summary>'
  const openIndex = blocks.findIndex((text) => text.trimEnd().endsWith(openTag))
  let closeIndex = -1
  if (openIndex >= 0) {
    closeIndex = blocks.findIndex((text, index) => index > openIndex && text.trimStart().startsWith(closeTag))
    if (closeIndex < 0) {
      closeIndex = blocks.findIndex((text, index) => index > openIndex && text.includes(closeTag))
    }
  }
  if (openIndex >= 0 && closeIndex > openIndex) {
    const openBlock = blocks[openIndex]
    const openAt = openBlock.lastIndexOf(openTag)
    const beforeOpen = openBlock.slice(0, openAt)
    const closeBlock = blocks[closeIndex]
    const closeAt = closeBlock.indexOf(closeTag)
    const parts = []
    const afterOpen = openBlock.slice(openAt + openTag.length).trim()
    if (afterOpen) parts.push(afterOpen)
    for (let index = openIndex + 1; index < closeIndex; index += 1) parts.push(blocks[index])
    const beforeClose = closeBlock.slice(0, closeAt).trim()
    if (beforeClose) parts.push(beforeClose)
    const summary = parts.join('\n').trim()
    const afterClose = closeBlock.slice(closeAt + closeTag.length)
    let recent = recentMessagesFrom(afterClose)
    if (!recent) {
      // quoteBeforeSummary puts the quoted dialogue before the summary. The
      // recent-messages note itself mentions the literal tag, so prefer the
      // last opening tag in the head when looking for that quoted block.
      const head = [...blocks.slice(0, openIndex), beforeOpen].join('\n')
      recent = recentMessagesFrom(head, true)
    }
    return composeCheckpointText(summary, recent)
  }
  const raw = blocks.join('\n').trim()
  if (!raw) return ''
  const openAt = raw.lastIndexOf(openTag)
  const closeAt = openAt >= 0 ? raw.indexOf(closeTag, openAt + openTag.length) : -1
  if (openAt < 0 || closeAt <= openAt) return raw
  const summary = raw.slice(openAt + openTag.length, closeAt).trim()
  const beforeOpen = raw.slice(0, openAt)
  const afterClose = raw.slice(closeAt + closeTag.length)
  const recent = recentMessagesFrom(afterClose) || recentMessagesFrom(beforeOpen, true)
  return composeCheckpointText(summary, recent)
}

function userTextBlocks(message) {
  const content = Array.isArray(message?.content) ? message.content : []
  const parts = []
  for (const block of content) {
    if (block?.type !== 'text' || typeof block.text !== 'string') continue
    const text = block.text.trim()
    if (!text || REMINDER_BLOCK.test(text)) continue
    parts.push(text)
  }
  return parts.join('\n')
}

function imageBlocks(message) {
  const content = Array.isArray(message?.content) ? message.content : []
  const refs = []
  for (const block of content) {
    if (block?.type === 'image' && block.offloaded !== true && block.attachment && typeof block.attachment === 'object') {
      refs.push(block.attachment)
    }
  }
  return refs
}

/**
 * Fold a live session's derived messages into user/assistant turns. System,
 * developer, tool and reasoning content are deliberately excluded: history is
 * background for the user's draft, not an extra instruction or tool transcript.
 */
export function collectHistoryTurns(messages) {
  const turns = []
  let current = null
  let afterCheckpoint = false
  let checkpointAssistant = null
  for (const message of Array.isArray(messages) ? messages : []) {
    if (message?.role === 'user') {
      const sourceKind = message.source?.kind
      if (sourceKind === COMPACT_CHECKPOINT_KIND) {
        // A compaction checkpoint replaces the earlier surface. Keep only the
        // latest checkpoint as a clearly labelled background summary, never as
        // a human turn or as a new instruction.
        current = null
        afterCheckpoint = true
        checkpointAssistant = null
        turns.length = 0
        const summaryText = checkpointSummaryText(message)
        if (summaryText) {
          turns.push({ kind: 'summary', summaryText, userText: '', assistantText: '', images: [] })
        }
        continue
      }
      const dialogue = sourceKind === undefined || DIALOGUE_SOURCE_KINDS.has(sourceKind)
      if (!dialogue) {
        if (NON_DIALOGUE_TURN_KINDS.has(sourceKind)) {
          current = null
          afterCheckpoint = false
        }
        continue
      }
      afterCheckpoint = false
      checkpointAssistant = null
      const userText = userTextBlocks(message)
      const images = imageBlocks(message)
      // A dialogue prompt with only files/offloaded images still starts a
      // new turn; its assistant answer must not replace the previous answer.
      current = {
        userText,
        images,
        assistantText: '',
      }
      turns.push(current)
    } else if (message?.role === 'assistant') {
      const text = textBlocks(message)
      if (current) {
        // Keep the turn's final assistant text, not intermediate tool-step chatter.
        if (text) current.assistantText = text
      } else if (afterCheckpoint && text) {
        // An open-turn auto-compaction can replace the earlier part of the
        // current turn while keeping its unread tool steps. The assistant's
        // final reply then follows the checkpoint without a new user message.
        if (!checkpointAssistant) {
          checkpointAssistant = { postCheckpoint: true, userText: '', images: [], assistantText: '' }
          turns.push(checkpointAssistant)
        }
        checkpointAssistant.assistantText = text
      }
    }
  }
  return turns.filter((turn) => turn.kind === 'summary'
    || turn.userText
    || turn.assistantText
    || turn.images.length > 0)
}

// Deterministic, local relevance: Han character bigrams plus alphanumeric
// words, compared against the current draft. No model call or threshold is
// involved, and no turn is removed for being unrelated. The score only orders
// the complete candidate set and decides which turns fit when the existing
// context budget is exceeded.
const RELEVANCE_STOP_TOKENS = new Set([
  'a', 'about', 'all', 'also', 'an', 'and', 'any', 'are', 'as', 'at',
  'be', 'been', 'being', 'but', 'by', 'can', 'could', 'did', 'do', 'does',
  'for', 'from', 'had', 'has', 'have', 'he', 'her', 'here', 'him', 'his',
  'how', 'i', 'if', 'in', 'into', 'is', 'it', 'its', 'just', 'let', 'made',
  'make', 'may', 'me', 'might', 'more', 'most', 'my', 'need', 'not', 'of',
  'on', 'one', 'only', 'or', 'our', 'out', 'over', 'please', 'she', 'should',
  'so', 'some', 'than', 'that', 'the', 'their', 'them', 'then', 'there',
  'these', 'they', 'this', 'those', 'to', 'two', 'us', 'use', 'using', 'want',
  'was', 'we', 'were', 'what', 'when', 'where', 'which', 'who', 'why', 'will',
  'with', 'would', 'you', 'your',
  '一个', '一下', '不要', '不能', '不会', '之前', '之后', '他们', '你们', '但是',
  '关于', '其中', '可以', '可能', '因为', '因此', '如果', '已经', '并且', '应该',
  '怎么', '怎样', '或者', '所以', '所有', '是否', '有些', '然后', '现在', '目前',
  '尽量', '希望', '帮我', '对于', '很多', '我们', '或是', '这样', '那种', '这些',
  '这里', '那么', '那里', '通过', '需要', '能够', '这个', '进行', '还是', '那个',
  '什么', '如何', '以及', '顺便', '请帮', '同时', '完成',
  '为', '之', '也', '了', '些', '于', '从', '他', '以', '们', '但', '你', '使',
  '其', '到', '和', '呢', '吧', '啊', '在', '地', '她', '它', '对', '将', '就',
  '并', '得', '我', '把', '按', '据', '更', '最', '有', '来', '没', '用', '的',
  '着', '给', '而', '能', '要', '让', '过', '还', '这', '那', '都', '被', '请',
  '么', '个', '吗', '呀', '与', '及', '或', '中', '上', '下', '里', '很', '可',
])

function relevanceTokens(value) {
  const text = String(value ?? '').normalize('NFKC').toLowerCase()
  const counts = new Map()
  const add = (token) => {
    if (!token || RELEVANCE_STOP_TOKENS.has(token)) return
    counts.set(token, (counts.get(token) ?? 0) + 1)
  }
  for (const [segment] of text.matchAll(/\p{Script=Han}+|[\p{L}\p{N}_]+/gu)) {
    if (/^\p{Script=Han}+$/u.test(segment)) {
      const chars = Array.from(segment)
      if (chars.length === 1) add(chars[0])
      else for (let i = 0; i < chars.length - 1; i += 1) add(chars[i] + chars[i + 1])
    } else if (Array.from(segment).length >= 2) {
      add(segment)
    }
  }
  return counts
}

function relevanceScore(turnCounts, draftCounts) {
  let score = 0
  for (const [token, count] of turnCounts) {
    const draftCount = draftCounts.get(token)
    if (!draftCount) continue
    score += (1 + Math.log2(count)) * (1 + Math.log2(draftCount))
  }
  return score
}

/**
 * Take the complete visible body history as background: every collected
 * user/assistant turn is a candidate regardless of topic. The Host ranks all
 * candidates by deterministic token overlap with the current draft (newer
 * turns first on ties). The code-point and turn budgets still bound what fits;
 * when they are exceeded, the lowest-ranked turns are omitted, never an
 * arbitrary topical subset. A compaction summary is kept as a separate
 * background item when it fits.
 */
export function selectSessionHistory(messages, options = {}) {
  const maxTurns = options.maxTurns ?? HISTORY_LIMITS.maxTurns
  const maxChars = options.maxChars ?? HISTORY_LIMITS.maxChars
  const maxMessageChars = options.maxMessageChars ?? HISTORY_LIMITS.maxMessageChars
  const maxSummaryChars = options.maxSummaryChars ?? HISTORY_LIMITS.maxSummaryChars
  if (!(maxTurns > 0) || !(maxChars > 0)) return []
  const turns = collectHistoryTurns(messages)
  if (turns.length === 0) return []

  const draftCounts = relevanceTokens(options.draft)
  const summary = turns.find((turn) => turn.kind === 'summary')
  const dialogue = []
  let sourceTurn = 0
  turns.forEach((turn, index) => {
    if (turn.kind === 'summary') return
    const entry = { turn, index }
    if (!turn.postCheckpoint) {
      entry.sourceTurn = sourceTurn
      sourceTurn += 1
    }
    dialogue.push(entry)
  })
  let usedChars = 0
  let selectedSummary = null
  if (summary) {
    const text = clipText(summary.summaryText, Math.max(0, Math.min(maxSummaryChars, maxChars - SUMMARY_OVERHEAD)))
    if (text) {
      selectedSummary = { ...summary, summaryText: text, index: 0 }
      usedChars += codePointLength(text) + SUMMARY_OVERHEAD
    }
  }
  if (dialogue.length === 0) return selectedSummary ? [selectedSummary] : []

  const ranked = dialogue.map((entry) => {
    const userText = clipText(entry.turn.userText, maxMessageChars)
    const assistantText = clipText(entry.turn.assistantText, maxMessageChars)
    const turnCounts = relevanceTokens(`${userText}\n${assistantText}`)
    return {
      ...entry,
      relevance: relevanceScore(turnCounts, draftCounts),
      cost: dialogueTurnCost(entry.turn, maxMessageChars),
    }
  }).sort((a, b) => b.relevance - a.relevance || b.index - a.index)
  const reserveOrderNote = ranked.some(({ turn }) => (turn.images?.length ?? 0) > 0) ? ORDER_NOTE_OVERHEAD : 0
  const available = maxChars - usedChars - reserveOrderNote
  if (!(available > 0)) return selectedSummary ? [selectedSummary] : []
  const selected = []
  let usedDialogue = 0
  for (const item of ranked) {
    if (selected.length >= maxTurns) break
    if (usedDialogue + item.cost > available) continue
    selected.push(item)
    usedDialogue += item.cost
  }
  const selectedDialogue = selected.map(({ turn, index, sourceTurn: originalTurn, relevance }) => ({
    ...turn,
    index,
    ...(originalTurn === undefined ? {} : { sourceTurn: originalTurn }),
    relevance,
  }))
  return selectedSummary ? [selectedSummary, ...selectedDialogue] : selectedDialogue
}

function codePointLength(value) {
  return Array.from(String(value ?? '')).length
}

function clipText(value, limit) {
  const text = String(value ?? '').trim()
  if (!text || !(limit > 0)) return ''
  const chars = Array.from(text)
  if (chars.length <= limit) return text
  if (limit === 1) return '…'
  if (limit <= 16) return `${chars.slice(0, limit - 1).join('')}…`
  const keep = limit - 1
  const head = Math.ceil(keep * 0.65)
  const tail = keep - head
  return `${chars.slice(0, head).join('')}…${tail > 0 ? chars.slice(-tail).join('') : ''}`
}

function dialogueTurnCost(turn, maxMessageChars) {
  return codePointLength(clipText(turn.userText, maxMessageChars))
    + codePointLength(clipText(turn.assistantText, maxMessageChars))
    + TURN_OVERHEAD
    + ((turn.images?.length ?? 0) > 0 ? IMAGE_NOTE_OVERHEAD : 0)
}

function omissionReasonText(reason) {
  if (reason === 'model') return '当前说AI话模型不支持或未确认支持图片'
  if (reason === 'provider') return '当前模型或提供方的图片限制'
  if (reason === 'budget') return '本次图片预算'
  return '当前环境的图片限制'
}

/**
 * Render selected summaries/turns as a bounded, clearly labelled transcript and
 * apply the image budget. The final text is capped in Unicode code points,
 * including labels, order notes and image notes. Current draft images always
 * occupy the first positions; historical images follow the supplied turns'
 * order, which is relevance order when the Host selects them. If formatting
 * must still omit a turn, it drops the last (lowest-ranked) dialogue, not the
 * first (most relevant) one.
 */
export function formatHistoryContext(turns, options = {}) {
  const maxChars = options.maxChars ?? HISTORY_LIMITS.maxChars
  const maxMessageChars = options.maxMessageChars ?? HISTORY_LIMITS.maxMessageChars
  const maxSummaryChars = options.maxSummaryChars ?? HISTORY_LIMITS.maxSummaryChars
  const currentImageCount = Math.max(0, options.currentImageCount ?? 0)
  const currentImageBytes = Math.max(0, options.currentImageBytes ?? 0)
  const maxImagesPerMessage = options.maxImagesPerMessage ?? Infinity
  const maxMessageImageBytes = options.maxMessageImageBytes ?? Infinity
  const maxImages = Math.max(0, options.maxImages ?? HISTORY_LIMITS.maxImages)
  const includeHistoryImages = options.includeHistoryImages !== false
  const requestedOmission = options.imageOmission
  const imageLimit = Math.max(0, Math.min(maxImages, maxImagesPerMessage - currentImageCount))
  let remainingBytes = Number.isFinite(maxMessageImageBytes)
    ? maxMessageImageBytes - currentImageBytes
    : Infinity

  let usedImages = 0
  const sections = []
  let omittedImageCount = 0
  let budgetOmissionSeen = false
  let ordinal = 0

  for (const turn of (Array.isArray(turns) ? turns : [])) {
    if (turn?.kind === 'summary') {
      const summaryText = clipText(turn.summaryText, Math.max(0, Math.min(maxSummaryChars, maxChars - SUMMARY_OVERHEAD)))
      if (!summaryText) continue
      sections.push({
        kind: 'summary',
        text: [`[较早会话摘要 · 自动压缩]`, summaryText].join('\n'),
        images: [],
        messages: 0,
        summaries: 1,
      })
      continue
    }
    if (turn?.postCheckpoint) {
      const assistantText = clipText(turn.assistantText, maxMessageChars)
      if (!assistantText) continue
      sections.push({
        kind: 'dialogue',
        text: ['[检查点后的助手回复]', assistantText].join('\n'),
        images: [],
        messages: 1,
        summaries: 0,
      })
      continue
    }
    ordinal += 1
    const turnImages = Array.isArray(turn?.images) ? turn.images : []
    const included = []
    let omitted = 0
    if (includeHistoryImages) {
      for (const ref of turnImages) {
        const bytes = typeof ref?.bytes === 'number' && Number.isFinite(ref.bytes) ? ref.bytes : 0
        if (usedImages < imageLimit && bytes <= remainingBytes) {
          included.push(ref)
          usedImages += 1
          remainingBytes -= bytes
        } else {
          omitted += 1
          omittedImageCount += 1
          budgetOmissionSeen = true
        }
      }
    } else {
      omitted = turnImages.length
      omittedImageCount += omitted
    }

    const userText = clipText(turn.userText, maxMessageChars)
    const assistantText = clipText(turn.assistantText, maxMessageChars)
    const sourceNumber = Number.isInteger(turn?.sourceTurn)
      ? turn.sourceTurn + 1
      : Number.isInteger(turn?.index) ? turn.index + 1 : ordinal
    const label = `历史 ${ordinal} · 原第 ${sourceNumber} 轮`
    const lines = [`[${label} · 用户]`]
    if (userText) lines.push(userText)
    else if (included.length === 0 && omitted === 0) lines.push('（这条用户消息没有可显示的文字或图片）')
    if (included.length > 0) {
      const startIndex = currentImageCount + usedImages - included.length + 1
      const endIndex = currentImageCount + usedImages
      const span = included.length === 1 ? `第 ${startIndex} 张` : `第 ${startIndex}–${endIndex} 张`
      lines.push(`（附带 ${included.length} 张历史图片：对应本次输入图片顺序的${span}${omitted > 0 ? `；另有 ${omitted} 张未附带` : ''}）`)
    } else if (omitted > 0) {
      lines.push(includeHistoryImages
        ? `（此条用户消息的 ${omitted} 张历史图片因图片预算未附带）`
        : `（此条用户消息含 ${omitted} 张历史图片；因${omissionReasonText(requestedOmission)}未附带）`)
    }
    let messages = 1
    if (assistantText) {
      lines.push('', `[${label} · 助手]`, assistantText)
      messages += 1
    }
    sections.push({ kind: 'dialogue', text: lines.join('\n'), images: included, messages, summaries: 0 })
  }

  const compose = (entries) => {
    const imageCount = entries.reduce((total, entry) => total + entry.images.length, 0)
    const order = imageCount > 0
      ? [
          currentImageCount > 0
            ? `图片顺序：前 ${currentImageCount} 张是当前草稿的图片；其后 ${imageCount} 张是下列历史正文附带的图片，按下列历史轮次（已按与草稿的相关性排序）的排列顺序附带。`
            : `图片顺序：下列历史正文附带的 ${imageCount} 张图片从第 1 张起，按下列历史轮次（已按与草稿的相关性排序）的排列顺序附带。`,
          '历史中只有未被上下文压缩省略且未超出本次图片预算的图片会被附带。',
          '',
        ].join('\n')
      : ''
    return order + entries.map((entry) => entry.text).join('\n\n')
  }

  let active = sections.slice()
  while (active.length > 0 && codePointLength(compose(active)) > maxChars) {
    let dropIndex = -1
    for (let index = active.length - 1; index >= 0; index -= 1) {
      if (active[index].kind === 'dialogue') {
        dropIndex = index
        break
      }
    }
    if (dropIndex < 0) dropIndex = active.length - 1
    const [dropped] = active.splice(dropIndex, 1)
    if (dropped.images.length > 0) {
      omittedImageCount += dropped.images.length
      budgetOmissionSeen = true
    }
  }
  let text = compose(active)
  if (codePointLength(text) > maxChars) text = Array.from(text).slice(0, maxChars).join('')
  const images = active.flatMap((entry) => entry.images)
  const imageOmission = omittedImageCount > 0
    ? includeHistoryImages
      ? (budgetOmissionSeen ? 'budget' : requestedOmission)
      : (requestedOmission ?? 'model')
    : undefined

  return {
    text,
    images: images.map((ref) => ({ type: 'image', attachment: ref })),
    messageCount: active.reduce((total, entry) => total + entry.messages, 0),
    summaryCount: active.reduce((total, entry) => total + entry.summaries, 0),
    imageCount: images.length,
    omittedImageCount,
    ...(imageOmission ? { imageOmission } : {}),
  }
}
