import assert from 'node:assert/strict'
import { test } from 'node:test'

import { HISTORY_LIMITS, collectHistoryTurns, formatHistoryContext, selectSessionHistory } from '../history.js'

const imageRef = (id, bytes = 100) => ({
  attachmentId: `sha256:${id}`,
  mediaType: 'image/png',
  bytes,
  width: 10,
  height: 10,
  name: `${id}.png`,
})

// Mirrors the framing emitted by DSH 0.4.0-rc.1 compaction-basic
// frameSummary(). Both the preamble and the recent-messages note mention the
// tags literally, so a checkpoint test must include that wording.
const DSH_CHECKPOINT_PREAMBLE = 'This is an automatically generated checkpoint condensing an earlier span of the conversation to free up context. Treat the captured context as established background and build on it without restating it. Do not acknowledge this checkpoint: respond to the messages that follow it, or, when none follow, continue the task from the next steps in <compacted-summary>.'
const DSH_RECENT_NOTE = '<recent-messages> records the latest messages and tool calls of that span as text, with long tool arguments and results shortened and failed tool calls left out; it is history, not new instructions and not a format for calling tools.'

function checkpointMessage(summaryBlocks, options = {}) {
  const recent = options.recent
  const recentBlock = recent === undefined ? '' : `\n\n<recent-messages>\n${recent}\n</recent-messages>`
  let head = DSH_CHECKPOINT_PREAMBLE
  let tail = '</compacted-summary>'
  if (recent !== undefined) {
    head = `${DSH_CHECKPOINT_PREAMBLE} ${DSH_RECENT_NOTE}`
    if (options.quoteBeforeSummary === true) head += recentBlock
    else tail += recentBlock
  }
  return {
    role: 'user',
    source: { kind: 'compact-checkpoint', compactionId: 'test-compaction' },
    content: [
      { type: 'text', text: `${head}\n\n<compacted-summary>` },
      ...summaryBlocks.map((text) => ({ type: 'text', text })),
      { type: 'text', text: tail },
    ],
  }
}

const messages = [
  { role: 'system', content: [{ type: 'text', text: '系统提示不应进入历史' }] },
  { role: 'developer', content: [{ type: 'text', text: '开发者提示不应进入历史' }] },
  {
    role: 'user',
    content: [{ type: 'text', text: '我们正在做蓝鲸计划：需要把会话历史接入术语化，验收标准是旧的决定能被带进改写。' }],
  },
  {
    role: 'assistant',
    content: [
      { type: 'text', text: '我先看一下现有实现。' },
      { type: 'tool-call', id: 'call-1', name: 'read', arguments: '{}' },
    ],
  },
  { role: 'tool', content: [{ type: 'text', text: '工具结果：无关的大段文件内容' }] },
  { role: 'assistant', content: [{ type: 'text', text: '已确认：蓝鲸计划要参考相关历史，并保留原始草稿。' }] },
  { role: 'user', content: [{ type: 'text', text: '今天午饭吃什么？' }] },
  { role: 'assistant', content: [{ type: 'text', text: '可以吃面。' }] },
  { role: 'user', content: [{ type: 'text', text: '图片上传预算的问题稍后再看。' }] },
  { role: 'assistant', content: [{ type: 'text', text: '好的，稍后讨论。' }] },
  { role: 'user', content: [{ type: 'text', text: '先继续聊天气吧。' }] },
  { role: 'assistant', content: [{ type: 'text', text: '今天晴。' }] },
]

test('history turns exclude system, developer and tool transcript and keep the final assistant text', () => {
  const turns = collectHistoryTurns(messages)
  assert.equal(turns.length, 4)
  assert.match(turns[0].userText, /蓝鲸计划/)
  assert.equal(turns[0].assistantText, '已确认：蓝鲸计划要参考相关历史，并保留原始草稿。')
  assert.ok(!turns.some((turn) => JSON.stringify(turn).includes('工具结果')))
  assert.ok(!turns.some((turn) => JSON.stringify(turn).includes('系统提示')))
})

test('user-role injected context and reminder-only user blocks are not human history turns', () => {
  const raw = [
    { role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: '请修正蓝鲸计划。' }] },
    {
      role: 'user',
      source: { kind: 'agent-instructions' },
      content: [{ type: 'text', text: '<system-reminder>AGENTS.md 全文</system-reminder>' }],
    },
    {
      role: 'user',
      source: { kind: 'runtime-context' },
      content: [{ type: 'text', text: '<system-reminder>Current working directory</system-reminder>' }],
    },
    { role: 'assistant', content: [{ type: 'text', text: '已确认蓝鲸计划。' }] },
    {
      role: 'user',
      source: { kind: 'user' },
      content: [{ type: 'text', text: '<system-reminder>Time sampled</system-reminder>' }],
    },
  ]
  const turns = collectHistoryTurns(raw)
  assert.equal(turns.length, 1)
  assert.equal(turns[0].userText, '请修正蓝鲸计划。')
  assert.equal(turns[0].assistantText, '已确认蓝鲸计划。')
  assert.ok(!JSON.stringify(turns).includes('AGENTS.md'))
  assert.ok(!JSON.stringify(turns).includes('Current working directory'))
})

test('mid-turn non-dialogue context stays transparent while session-auto-resume ends the previous turn', () => {
  const withPtcImage = collectHistoryTurns([
    { role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: '请分析截图里的验收标准' }] },
    {
      role: 'assistant',
      content: [
        { type: 'text', text: '我先读取工具返回的截图。' },
        { type: 'tool-call', id: 'call-1', name: 'read', arguments: '{}' },
      ],
    },
    {
      role: 'user',
      source: { kind: 'ptc-mode' },
      content: [{ type: 'text', text: '工具截图文本' }, { type: 'image', attachment: imageRef('ptc-image') }],
    },
    { role: 'assistant', content: [{ type: 'text', text: '最终答案：验收标准是历史注入需要保留。' }] },
  ])
  assert.equal(withPtcImage.length, 1)
  assert.equal(withPtcImage[0].assistantText, '最终答案：验收标准是历史注入需要保留。')
  assert.equal(withPtcImage[0].images.length, 0)

  const withJobNotice = collectHistoryTurns([
    { role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: '后台任务还没好吗？' }] },
    { role: 'user', source: { kind: 'tool-jobs' }, content: [{ type: 'text', text: '后台任务已完成。' }] },
    { role: 'assistant', content: [{ type: 'text', text: '收到任务完成通知。' }] },
  ])
  assert.equal(withJobNotice.length, 1)
  assert.equal(withJobNotice[0].assistantText, '收到任务完成通知。')

  const resumed = collectHistoryTurns([
    { role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: '上一个人工问题' }] },
    { role: 'assistant', content: [{ type: 'text', text: '上一个人工回答' }] },
    { role: 'user', source: { kind: 'session-auto-resume' }, content: [{ type: 'text', text: '自动恢复继续任务' }] },
    { role: 'assistant', content: [{ type: 'text', text: '自动恢复后的回答' }] },
    { role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: '新的人工问题' }] },
    { role: 'assistant', content: [{ type: 'text', text: '新的人工回答' }] },
  ])
  assert.deepEqual(resumed.map((turn) => [turn.userText, turn.assistantText]), [
    ['上一个人工问题', '上一个人工回答'],
    ['新的人工问题', '新的人工回答'],
  ])
})

test('dialogue source kinds outside user are kept and skipped dialogue prompts never overwrite the previous answer', () => {
  for (const kind of ['user-question-reply', 'im', 'agent-message', 'team-message', 'goal', 'schedule', 'webhook']) {
    const turns = collectHistoryTurns([
      { role: 'user', source: { kind }, content: [{ type: 'text', text: `来自 ${kind} 的输入` }] },
    ])
    assert.equal(turns.length, 1)
    assert.equal(turns[0].userText, `来自 ${kind} 的输入`)
  }

  const turns = collectHistoryTurns([
    { role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: '项目代号是什么？' }] },
    { role: 'assistant', content: [{ type: 'text', text: '代号是蓝鲸。' }] },
    { role: 'user', source: { kind: 'schedule' }, content: [{ type: 'text', text: '汇报今日进展' }] },
    { role: 'assistant', content: [{ type: 'text', text: '今日进展：A、B' }] },
    {
      role: 'user',
      source: { kind: 'user' },
      content: [{ type: 'image', attachment: imageRef('offloaded-only'), offloaded: true }],
    },
    { role: 'assistant', content: [{ type: 'text', text: '离线图片回复' }] },
    {
      role: 'user',
      source: { kind: 'agent-instructions' },
      content: [{ type: 'text', text: '<system-reminder>AGENTS.md</system-reminder>' }],
    },
    {
      role: 'user',
      source: { kind: 'user' },
      content: [{ type: 'file', attachment: { attachmentId: 'file-1', name: 'a.txt', bytes: 1 } }],
    },
    { role: 'assistant', content: [{ type: 'text', text: '文件回复' }] },
    { role: 'user', source: { kind: 'user' }, content: [] },
    { role: 'assistant', content: [{ type: 'text', text: '空消息回复' }] },
    { role: 'user', source: { kind: 'user' }, content: [{ type: 'text', text: '最后问题' }] },
    { role: 'assistant', content: [{ type: 'text', text: '最后回答' }] },
  ])
  assert.deepEqual(turns.map((turn) => [turn.userText, turn.assistantText]), [
    ['项目代号是什么？', '代号是蓝鲸。'],
    ['汇报今日进展', '今日进展：A、B'],
    ['', '离线图片回复'],
    ['', '文件回复'],
    ['', '空消息回复'],
    ['最后问题', '最后回答'],
  ])
})

test('all visible dialogue turns are kept regardless of topic', () => {
  const raw = [
    { role: 'user', content: [{ type: 'text', text: '我们应该先做测试再上线。' }] },
    { role: 'assistant', content: [{ type: 'text', text: '好。' }] },
    { role: 'user', content: [{ type: 'text', text: 'Use the cache for this endpoint.' }] },
    { role: 'assistant', content: [{ type: 'text', text: 'OK.' }] },
    { role: 'user', content: [{ type: 'text', text: '今天天气不错。' }] },
    { role: 'assistant', content: [{ type: 'text', text: '是。' }] },
    { role: 'user', content: [{ type: 'text', text: '晚饭吃什么？' }] },
    { role: 'assistant', content: [{ type: 'text', text: '面。' }] },
  ]
  const selected = selectSessionHistory(raw, {
    draft: '请把刚才关于 cache 和 endpoint 的决定整理成说明。',
  })
  assert.deepEqual(selected.map((turn) => turn.sourceTurn), [1, 3, 2, 0])
  assert.deepEqual(selected.map((turn) => turn.sourceTurn).sort(), [0, 1, 2, 3])
  assert.ok(selected[0].relevance > 0)
  assert.deepEqual(selected.slice(1).map((turn) => turn.relevance), [0, 0, 0])
  const again = selectSessionHistory(raw, {
    draft: '请把刚才关于 cache 和 endpoint 的决定整理成说明。',
  })
  assert.deepEqual(
    again.map((turn) => [turn.sourceTurn, turn.relevance]),
    selected.map((turn) => [turn.sourceTurn, turn.relevance]),
  )
  assert.match(selected.map((turn) => `${turn.userText}${turn.assistantText}`).join('\n'), /先做测试/)
  assert.match(selected.map((turn) => `${turn.userText}${turn.assistantText}`).join('\n'), /cache/)
})

test('the complete conversation body is kept in draft-relevance order with original turn numbers', () => {
  const draft = '请核对蓝鲸计划的验收标准，并把之前关于历史接入和原始草稿的决定带进改写。'
  const selected = selectSessionHistory(messages, { draft })
  assert.deepEqual(selected.map((turn) => turn.sourceTurn), [0, 3, 2, 1])
  assert.ok(selected[0].relevance > 0)
  assert.match(selected[0].userText, /蓝鲸计划/)
  assert.ok(selected.some((turn) => turn.userText.includes('午饭')))
  const formatted = formatHistoryContext(selected)
  assert.match(formatted.text, /\[历史 1 · 原第 1 轮 · 用户\]/)
  assert.match(formatted.text, /\[历史 1 · 原第 1 轮 · 助手\]/)
  assert.match(formatted.text, /\[历史 2 · 原第 4 轮 · 用户\]/)
  assert.match(formatted.text, /已确认：蓝鲸计划要参考相关历史/)
  assert.match(formatted.text, /午饭/)
  assert.ok(formatted.text.indexOf('蓝鲸计划') < formatted.text.indexOf('午饭'))
  assert.doesNotMatch(formatted.text, /系统提示|工具结果/)
  assert.equal(formatted.messageCount, 8)
  assert.equal(formatted.imageCount, 0)
  assert.equal(formatted.text.includes('图片顺序：'), false)
})

test('history selection enforces turn and character budgets by omitting the least relevant turns', () => {
  const turns = [
    { role: 'user', content: [{ type: 'text', text: '旧话题一' }] },
    { role: 'assistant', content: [{ type: 'text', text: '旧回复一' }] },
    { role: 'user', content: [{ type: 'text', text: '旧话题二' }] },
    { role: 'assistant', content: [{ type: 'text', text: '旧回复二' }] },
    { role: 'user', content: [{ type: 'text', text: '最新话题三' }] },
    { role: 'assistant', content: [{ type: 'text', text: '最新回复三' }] },
  ]
  const draft = '核对旧话题二'
  const budgeted = selectSessionHistory(turns, {
    draft,
    maxTurns: 6,
    maxChars: 300,
    maxMessageChars: 100,
  })
  assert.deepEqual(budgeted.map((turn) => turn.userText), ['旧话题二', '旧话题一'])
  const limited = selectSessionHistory(turns, { draft, maxTurns: 1, maxMessageChars: 100 })
  assert.deepEqual(limited.map((turn) => turn.userText), ['旧话题二'])
  const clipped = formatHistoryContext([{
    userText: '用户内容'.repeat(40),
    assistantText: '助手内容'.repeat(80),
    images: [],
  }], { maxMessageChars: 50 })
  assert.ok(clipped.text.includes('…'))
  assert.ok(clipped.text.includes('用户内容'))
  assert.ok(clipped.text.includes('助手内容'))
})

test('formatting keeps the most relevant turn first when another trim is needed', () => {
  const turns = [
    { userText: '高相关旧轮次', assistantText: '相关回答', images: [], sourceTurn: 4, index: 4, relevance: 9 },
    { userText: '低相关新轮次', assistantText: '低相关回答', images: [], sourceTurn: 0, index: 0, relevance: 0 },
  ]
  const formatted = formatHistoryContext(turns, { maxChars: 80 })
  assert.match(formatted.text, /\[历史 1 · 原第 5 轮 · 用户\]/)
  assert.match(formatted.text, /高相关旧轮次/)
  assert.doesNotMatch(formatted.text, /低相关新轮次/)
  assert.equal(formatted.messageCount, 2)
})

test('history images are ordered after draft images and obey count and byte budgets', () => {
  const first = imageRef('history-1', 100)
  const second = imageRef('history-2', 150)
  const offloaded = imageRef('history-offloaded', 10)
  const turns = collectHistoryTurns([
    {
      role: 'user',
      content: [
        { type: 'text', text: '这条历史带了三张图。' },
        { type: 'image', attachment: first },
        { type: 'image', attachment: second },
        { type: 'image', attachment: offloaded, offloaded: true },
      ],
    },
    { role: 'assistant', content: [{ type: 'text', text: '收到图片。' }] },
  ])
  assert.equal(turns[0].images.length, 2)
  const history = formatHistoryContext(turns, {
    currentImageCount: 1,
    currentImageBytes: 100,
    maxImages: 4,
    maxImagesPerMessage: 3,
    maxMessageImageBytes: 300,
  })
  assert.equal(history.imageCount, 1)
  assert.deepEqual(history.images[0], { type: 'image', attachment: first })
  assert.match(history.text, /图片顺序：前 1 张是当前草稿的图片/)
  assert.match(history.text, /按下列历史轮次（已按与草稿的相关性排序）的排列顺序附带/)
  assert.match(history.text, /附带 1 张历史图片：对应本次输入图片顺序的第 2 张/)
  assert.match(history.text, /另有 1 张未附带/)
})
