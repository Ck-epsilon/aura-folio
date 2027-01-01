import assert from 'node:assert/strict'
import { test } from 'node:test'

import { buildAlignmentSystem } from '../prompts.js'
import {
  ALIGNMENT_STAGES,
  parseModelJson,
  protocolError,
  stageList,
  validateSearchAction,
  validateUpdate,
} from '../lib/validate.js'

const sourceMap = () => new Map([
  ['https://example.test/a', { url: 'https://example.test/a', title: '示例' }],
])

test('the alignment prompt defines the five stages, search action and strict JSON markers', () => {
  const prompt = buildAlignmentSystem('<A_START>', '<A_END>')
  for (const stage of ['领域测绘', '术语提炼', '问题重构', '反向对齐', '成稿收敛']) assert.match(prompt, new RegExp(stage))
  assert.match(prompt, /"action":"search"/)
  assert.match(prompt, /"action":"update"/)
  assert.match(prompt, /只能逐字使用宿主检索结果中出现的 URL/)
  assert.match(prompt, /每个工作区\/领域最多 10 条/)
  assert.match(prompt, /当前会话上下文只作为只读背景/)
  assert.match(prompt, /对齐的领域图、问答、确认与成稿不写入 DSH 主 Agent 的会话历史/)
  assert.match(prompt, /先读 sessionContext（如有）还原起点草稿的指代和讨论对象/)
  assert.match(prompt, /不要按最常见的领域默认假设开始测绘/)
  assert.match(prompt, /<A_START>\n\{"action":"search\|update", \.\.\.\}\n<A_END>/)
})

test('parseModelJson requires exactly one marker pair and valid JSON', () => {
  assert.deepEqual(parseModelJson('<O>\n{"action":"update","stage":"domain"}\n<C>', '<O>', '<C>'), { action: 'update', stage: 'domain' })
  assert.throws(() => parseModelJson('解释\n<O>\n{}\n<C>', '<O>', '<C>'), /标记之外/)
  assert.throws(() => parseModelJson('<O>\nnot-json\n<C>', '<O>', '<C>'), /无法解析/)
  assert.throws(() => parseModelJson('<O>\n[]\n<C>', '<O>', '<C>'), /不是对象/)
  assert.throws(() => parseModelJson('<O>\n{}\n<C>\n<O>\n{}\n<C>', '<O>', '<C>'), /标记不符合/)
})

test('search action keeps at most three non-empty queries', () => {
  assert.deepEqual(validateSearchAction({ queries: [' a ', '', 'b', 'c', 'd'] }), ['a', 'b', 'c'])
  assert.throws(() => validateSearchAction({ queries: [] }), /不能为空/)
  assert.throws(() => validateSearchAction({ queries: 'x' }), /必须是数组/)
})

test('update validation drops fabricated sources and downgrades unverified facts/terms', () => {
  const update = validateUpdate({
    action: 'update',
    stage: 'domain',
    message: '先测绘',
    domain: {
      hypotheses: ['输入层设计'],
      dimensions: ['范围'],
      facts: [
        { text: '可核实事实', status: 'verified', sources: [{ url: 'https://example.test/a', supports: '支持' }, { url: 'https://fake.test/x', supports: '编造' }] },
        { text: '来源不存在', status: 'verified', sources: [{ url: 'https://fake.test/y' }] },
      ],
      unverified: ['高风险项'],
    },
    terms: [
      { canonicalName: '对齐', definition: '多轮收敛', status: '外部来源', sources: [{ url: 'https://fake.test/z' }] },
      { canonicalName: '整理', definition: '只清晰化', sources: [{ url: 'https://example.test/a', supports: '文档' }] },
    ],
  }, sourceMap(), '2026-12-29')
  assert.equal(update.domain.facts[0].status, 'verified')
  assert.equal(update.domain.facts[0].sources.length, 1)
  assert.equal(update.domain.facts[1].status, 'unverified')
  assert.equal(update.terms[0].sources.length, 0)
  assert.equal(update.terms[0].status, '模型知识，未核实')
  assert.equal(update.terms[1].sources.length, 1)
  assert.equal(update.terms[1].status, '外部来源')
  assert.equal(update.domain.facts[0].sources[0].accessedAt, '2026-12-29')
})

test('update validation handles question options, null clearing and final draft progression', () => {
  const question = validateUpdate({
    action: 'update',
    stage: 'reverse',
    question: {
      title: '首版范围？',
      why: '决定边界',
      multiple: true,
      options: [{ id: 'A', label: '最小闭环', detail: '尽快验收', recommended: true }, { label: '先做笔记' }],
      allowOther: true,
    },
  }, sourceMap(), '2026-12-29')
  assert.equal(question.question.title, '首版范围？')
  assert.equal(question.question.options.length, 2)
  assert.equal(question.question.options[1].id, 'opt-2')
  assert.equal(question.question.multiple, true)
  assert.equal(question.question.allowUnknown, undefined)
  assert.equal(question.question.allowInvestigate, undefined)

  const cleared = validateUpdate({ action: 'update', stage: 'reverse', question: null }, sourceMap(), '2026-12-29')
  assert.equal(cleared.question, null)

  const finalUpdate = validateUpdate({ action: 'update', stage: 'domain', finalDraft: '最终输入稿：范围、约束与验收。' }, sourceMap(), '2026-12-29')
  assert.equal(finalUpdate.stage, 'finalize')
  assert.equal(finalUpdate.question, null)
  assert.equal(finalUpdate.finalDraft, '最终输入稿：范围、约束与验收。')

  assert.throws(() => validateUpdate({ action: 'update', stage: 'unknown' }, sourceMap(), '2026-12-29'), /stage/)
  assert.throws(() => validateUpdate({ action: 'update', stage: 'reverse', question: { title: '缺选项', options: [] } }, sourceMap(), '2026-12-29'), /1–8/)
})

test('stageList marks earlier stages done, current as current, and all done after final', () => {
  const stages = stageList('reframe', 'active')
  assert.deepEqual(stages.map((stage) => stage.id), ALIGNMENT_STAGES.map((stage) => stage.id))
  assert.deepEqual(stages.map((stage) => stage.state), ['done', 'done', 'current', 'pending', 'pending'])
  assert.deepEqual(stageList('domain', 'final').map((stage) => stage.state), ['done', 'done', 'done', 'done', 'done'])
})
