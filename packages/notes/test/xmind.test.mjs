import assert from 'node:assert/strict'
import { test } from 'node:test'

import { normalizeNote } from '../lib/model.js'
import { exportXmind, importXmind, readZip, writeZip } from '../lib/xmind.js'

const NOW = '2026-12-29T12:00:00.000Z'

function sampleNote() {
  return normalizeNote({
    id: 'note-native-1',
    title: '输入层对齐',
    createdAt: NOW,
    updatedAt: NOW,
    nodes: [
      {
        id: 'node-root', parentId: null, order: 1, kind: 'topic', title: 'Folio 输入层', body: '主分支正文',
        sources: [{ url: 'https://example.test/a', title: '来源 A', publisher: '发布者', accessedAt: '2026-12-29', supports: '支持主分支', status: '已核实' }],
        createdAt: NOW, updatedAt: NOW,
      },
      { id: 'node-align', parentId: 'node-root', order: 0, kind: 'claim', title: '对齐', body: '对齐正文', sources: [], createdAt: NOW, updatedAt: NOW },
      {
        id: 'node-term', parentId: 'node-root', order: 1, kind: 'term', title: '稳定 ID', body: '', sources: [],
        term: {
          canonicalName: '稳定 ID', aliases: ['stable id'],
          definition: '节点和关系使用不会随视图改变的标识。', scope: '工作区笔记', status: '已核实',
          whyNeeded: '导入导出和关系需要稳定引用。',
          sources: [{ url: 'https://example.test/term', title: '术语来源', supports: '术语定义' }],
        },
        createdAt: NOW, updatedAt: NOW,
      },
      { id: 'node-child', parentId: 'node-align', order: 0, kind: 'note', title: '反向对齐', body: '', sources: [], createdAt: NOW, updatedAt: NOW },
      { id: 'node-second', parentId: null, order: 0, kind: 'question', title: '第二个顶层', body: '顶层正文', sources: [], createdAt: NOW, updatedAt: NOW },
    ],
    relations: [{ id: 'rel-1', from: 'node-term', to: 'node-align', type: 'supports', label: '支持对齐判断' }],
  }, { now: NOW })
}

function contentOf(buffer) {
  const zip = readZip(buffer)
  const sheet = JSON.parse(zip.read('content.json').toString('utf8'))[0]
  return { zip, sheet }
}

function foreignWorkbook(sheets) {
  return writeZip([{ name: 'content.json', data: Buffer.from(JSON.stringify(sheets), 'utf8') }])
}

test('exportXmind writes a standard XMind workbook with sheet, root, topics and relationships', () => {
  const note = sampleNote()
  const buffer = exportXmind(note)
  assert.ok(Buffer.isBuffer(buffer))
  const { zip, sheet } = contentOf(buffer)
  assert.deepEqual(zip.names.sort(), ['content.json', 'manifest.json', 'metadata.json'])
  assert.equal(sheet.class, 'sheet')
  assert.equal(sheet.title, '输入层对齐')
  assert.equal(sheet.rootTopic.title, '输入层对齐')
  assert.equal(sheet.rootTopic.auraf.role, 'note-root')
  const top = sheet.rootTopic.children.attached
  assert.deepEqual(top.map((topic) => topic.title), ['第二个顶层', 'Folio 输入层'], 'top-level nodes keep sibling order')
  const folio = top[1]
  assert.equal(folio.id, 'node-root')
  assert.equal(folio.notes.plain.content, '主分支正文')
  assert.equal(folio.href, 'https://example.test/a')
  assert.deepEqual(folio.auraf.sources.map((source) => source.url), ['https://example.test/a'])
  assert.deepEqual(folio.children.attached.map((topic) => topic.title), ['对齐', '稳定 ID'])
  const claim = folio.children.attached[0]
  assert.deepEqual(claim.labels, ['论断'])
  assert.equal(claim.notes.plain.content, '对齐正文')
  const term = folio.children.attached[1]
  assert.deepEqual(term.labels, ['术语'])
  assert.equal(term.auraf.term.definition, '节点和关系使用不会随视图改变的标识。')
  assert.deepEqual(term.auraf.term.aliases, ['stable id'])
  assert.equal(sheet.relationships.length, 1)
  assert.equal(sheet.relationships[0].end1Id, 'node-term')
  assert.equal(sheet.relationships[0].end2Id, 'node-align')
  assert.equal(sheet.relationships[0].title, '支持对齐判断')
  assert.equal(sheet.relationships[0].auraf.type, 'supports')
  const metadata = JSON.parse(zip.read('metadata.json').toString('utf8'))
  assert.equal(metadata.activeSheetId, sheet.id)
  assert.equal(metadata.creator.name, 'AuraFolio')
})

test('export then import round-trips tree, body, kinds, term fields, sources and relations', () => {
  const note = sampleNote()
  const { notes, warnings } = importXmind(exportXmind(note), { now: NOW })
  assert.deepEqual(warnings, [])
  assert.equal(notes.length, 1)
  const [imported] = notes
  assert.equal(imported.title, '输入层对齐')
  assert.notEqual(imported.id, note.id, 'importing must create a new note id')
  assert.equal(imported.nodes.length, 5, 'synthetic root is dropped again')
  const byTitle = new Map(imported.nodes.map((node) => [node.title, node]))
  assert.equal(byTitle.get('对齐').parentId, byTitle.get('Folio 输入层').id)
  assert.equal(byTitle.get('反向对齐').parentId, byTitle.get('对齐').id)
  assert.equal(byTitle.get('稳定 ID').parentId, byTitle.get('Folio 输入层').id)
  assert.equal(byTitle.get('对齐').kind, 'claim')
  assert.equal(byTitle.get('稳定 ID').kind, 'term')
  assert.equal(byTitle.get('Folio 输入层').body, '主分支正文')
  assert.equal(byTitle.get('Folio 输入层').sources[0].title, '来源 A')
  assert.equal(byTitle.get('Folio 输入层').sources[0].supports, '支持主分支')
  const term = byTitle.get('稳定 ID').term
  assert.equal(term.canonicalName, '稳定 ID')
  assert.deepEqual(term.aliases, ['stable id'])
  assert.equal(term.definition, '节点和关系使用不会随视图改变的标识。')
  assert.equal(term.scope, '工作区笔记')
  assert.equal(term.status, '已核实')
  assert.equal(term.whyNeeded, '导入导出和关系需要稳定引用。')
  assert.deepEqual(term.sources.map((source) => source.url), ['https://example.test/term'])
  const topOrder = imported.nodes.filter((node) => node.parentId === null).sort((a, b) => a.order - b.order).map((node) => node.title)
  assert.deepEqual(topOrder, ['第二个顶层', 'Folio 输入层'])
  assert.equal(imported.relations.length, 1)
  assert.equal(imported.relations[0].from, byTitle.get('稳定 ID').id)
  assert.equal(imported.relations[0].to, byTitle.get('对齐').id)
  assert.equal(imported.relations[0].type, 'supports')
  assert.equal(imported.relations[0].label, '支持对齐判断')
})

test('importing a foreign XMind workbook keeps standard fields, detaches, truncates and warns', () => {
  const longTitle = 'A'.repeat(700)
  const longBody = 'B'.repeat(20001)
  const workbook = foreignWorkbook([
    {
      id: 'sheet-1',
      class: 'sheet',
      title: '外部工作簿',
      rootTopic: {
        id: 't-root',
        class: 'topic',
        title: '中心主题',
        children: {
          attached: [
            { id: 't-dup', class: 'topic', title: longTitle, notes: { plain: { content: longBody } }, labels: ['术语'], href: 'https://example.test/foreign' },
            {
              id: 't-second', class: 'topic', title: '另一个',
              children: {
                attached: [{ id: 't-child', class: 'topic', title: '子主题' }],
                detached: [{ id: 't-floating', class: 'topic', title: '浮动主题' }],
              },
            },
            { id: 't-dup', class: 'topic', title: '重复 ID', markers: [{ markerId: 'priority-1' }] },
          ],
          detached: [{ id: 't-detached', class: 'topic', title: '顶层分离' }],
        },
      },
      relationships: [
        { id: 'r-valid', class: 'relationship', end1Id: 't-second', end2Id: 't-dup', title: '相关' },
        { id: 'r-bad', class: 'relationship', end1Id: 't-second', end2Id: 't-missing', title: '坏的' },
        { id: 'r-self', class: 'relationship', end1Id: 't-second', end2Id: 't-second', title: '自连' },
      ],
    },
    {
      id: 'sheet-2',
      class: 'sheet',
      title: '第二页',
      rootTopic: { id: 't-root-2', class: 'topic', title: '第二页根' },
    },
  ])
  const { notes, warnings } = importXmind(workbook, { now: NOW })
  assert.equal(notes.length, 2)
  assert.equal(warnings.length, 2, 'dangling and self relationships are reported; duplicate ids are regenerated silently')
  const [first, second] = notes
  assert.equal(first.title, '外部工作簿')
  assert.equal(second.title, '第二页')
  assert.equal(first.nodes.length, 7)
  assert.equal(new Set(first.nodes.map((node) => node.id)).size, 7, 'duplicate XMind ids must become unique native ids')
  const root = first.nodes.find((node) => node.title === '中心主题')
  assert.equal(root.parentId, null, 'foreign central topic is imported as a top-level node')
  const long = first.nodes.find((node) => node.title.startsWith('AAA'))
  assert.equal(long.title.length, 500)
  assert.ok(long.title.endsWith('…'))
  assert.equal(long.body.length, 20000)
  assert.ok(long.body.endsWith('…'))
  assert.equal(long.kind, 'term')
  assert.equal(long.term.canonicalName.length, 160)
  assert.equal(long.term.canonicalName, long.title.slice(0, 159) + '…')
  assert.deepEqual(long.sources.map((source) => source.url), ['https://example.test/foreign'])
  const second1 = first.nodes.find((node) => node.title === '另一个')
  assert.ok(first.nodes.some((node) => node.title === '子主题' && node.parentId === second1.id))
  assert.ok(first.nodes.some((node) => node.title === '浮动主题' && node.parentId === second1.id))
  assert.ok(first.nodes.some((node) => node.title === '顶层分离' && node.parentId === root.id))
  assert.ok(first.nodes.some((node) => node.title === '重复 ID' && node.parentId === root.id))
  assert.equal(first.relations.length, 1)
  assert.equal(first.relations[0].from, second1.id)
  assert.equal(first.relations[0].to, long.id)
  assert.equal(first.relations[0].label, '相关')
  assert.deepEqual(second.nodes.map((node) => node.title), ['第二页根'])
})

test('stored ZIP entries and standard-only workbooks import correctly', () => {
  const content = Buffer.from(JSON.stringify([{
    id: 'sheet-x', class: 'sheet', title: '仅标准字段',
    rootTopic: { id: 's-root', class: 'topic', title: '根', children: { attached: [{ id: 's-child', class: 'topic', title: '子', notes: { plain: { content: '正文' } } }] } },
  }]), 'utf8')
  const zip = writeZip([{ name: 'content.json', data: content, store: true }])
  const { notes } = importXmind(zip, { now: NOW })
  assert.equal(notes.length, 1)
  assert.equal(notes[0].nodes.length, 2)
  assert.equal(notes[0].nodes.find((node) => node.title === '子').body, '正文')
})

test('imports legacy XMind 8 content.xml workbooks with notes, labels, href, detached topics and relationships', () => {
  const legacyXml = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<xmap-content xmlns="urn:xmind:xmap:xmlns:content:2.0" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:xlink="http://www.w3.org/1999/xlink" version="2.0">
  <sheet id="legacy-sheet">
    <topic id="legacy-root" structure-class="org.xmind.ui.map.unbalanced">
      <title>输入层 &amp; 笔记</title>
      <notes><plain>根主题正文 &lt;保留&gt;</plain></notes>
      <children>
        <topics type="attached">
          <topic id="legacy-child" xlink:href="https://example.test/legacy">
            <title>子主题</title>
            <notes><html><xhtml:html><xhtml:body><xhtml:p>第一段</xhtml:p><xhtml:p>第二段</xhtml:p></xhtml:body></xhtml:html></html></notes>
            <labels><label>术语</label></labels>
          </topic>
          <topic id="legacy-cdata"><title><![CDATA[含 <标签> 的标题]]></title></topic>
        </topics>
        <topics type="detached">
          <topic id="legacy-detached"><title>浮动主题</title></topic>
        </topics>
      </children>
    </topic>
    <title>旧版工作表</title>
    <relationships>
      <relationship id="legacy-rel" end1="legacy-child" end2="legacy-root"><title>关联</title></relationship>
      <relationship id="legacy-bad" end1="legacy-child" end2="legacy-missing"><title>坏的</title></relationship>
    </relationships>
  </sheet>
  <sheet id="legacy-sheet-2">
    <topic id="legacy-root-2"><title>第二页根</title></topic>
  </sheet>
</xmap-content>`
  const zip = writeZip([{ name: 'content.xml', data: Buffer.from(legacyXml, 'utf8') }])
  const { notes, warnings } = importXmind(zip, { now: NOW })
  assert.equal(notes.length, 2)
  assert.deepEqual(warnings, ['忽略了一条端点不存在或指向自身的关系'])
  const [first, second] = notes
  assert.equal(first.title, '旧版工作表')
  assert.equal(second.title, '第二页根')
  assert.equal(first.nodes.length, 4)
  const byTitle = new Map(first.nodes.map((node) => [node.title, node]))
  const root = byTitle.get('输入层 & 笔记')
  assert.equal(root.parentId, null)
  assert.equal(root.body, '根主题正文 <保留>')
  const child = byTitle.get('子主题')
  assert.equal(child.parentId, root.id)
  assert.equal(child.body, '第一段\n第二段')
  assert.equal(child.kind, 'term')
  assert.equal(child.term.canonicalName, '子主题')
  assert.deepEqual(child.sources.map((source) => source.url), ['https://example.test/legacy'])
  assert.equal(byTitle.get('含 <标签> 的标题').parentId, root.id)
  assert.equal(byTitle.get('浮动主题').parentId, root.id)
  assert.equal(first.relations.length, 1)
  assert.equal(first.relations[0].from, child.id)
  assert.equal(first.relations[0].to, root.id)
  assert.equal(first.relations[0].label, '关联')
  assert.deepEqual(second.nodes.map((node) => node.title), ['第二页根'])
})

test('the legacy XML reader never expands custom entities and reports malformed XML', () => {
  const bomb = '<!DOCTYPE xmap-content [<!ENTITY x "AAAA"><!ENTITY y "&x;&x;&x;">]><xmap-content><sheet><topic id="t-entity"><title>&y; &amp;</title></topic><title>炸弹</title></sheet></xmap-content>'
  const parsed = importXmind(writeZip([{ name: 'content.xml', data: bomb }]), { now: NOW })
  assert.equal(parsed.notes[0].nodes[0].title, '&y; &')
  assert.throws(() => importXmind(writeZip([{ name: 'content.xml', data: '<xmap-content><sheet>' }])), /content\.xml 无法解析/)
  assert.throws(() => importXmind(writeZip([{ name: 'content.xml', data: '<other-root/>' }])), /content\.xml 无法解析：缺少 xmap-content/)
})

test('importXmind reports malformed, unsupported and unsafe workbooks', () => {
  assert.throws(() => importXmind(Buffer.from('not a zip')), /不是有效的 \.xmind 文件/)
  assert.throws(() => importXmind(writeZip([{ name: 'readme.txt', data: 'hi' }])), /缺少 content\.json/)
  assert.throws(() => importXmind(writeZip([{ name: 'content.xml', data: '<xmap-content/>' }])), /没有可导入的工作表/)
  assert.throws(() => importXmind(writeZip([{ name: 'content.json', data: 'not-json' }])), /无法解析/)
  assert.throws(() => importXmind(writeZip([{ name: 'content.json', data: '{}' }])), /不是工作表数组/)
  assert.throws(() => importXmind(writeZip([{ name: 'content.json', data: '[]' }])), /没有可导入的工作表/)
  assert.throws(() => importXmind(foreignWorkbook([{ id: 'sheet-1', class: 'sheet', title: '坏表' }])), /缺少根主题/)

  const exported = exportXmind(sampleNote())
  const central = exported.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]))
  assert.ok(central > 0)
  const oversized = Buffer.from(exported)
  oversized.writeUInt32LE(60 * 1024 * 1024, central + 24)
  assert.throws(() => importXmind(oversized), /内容条目过大/)

  const stored = writeZip([{ name: 'content.json', data: '[]', store: true }])
  const dataStart = 30 + Buffer.byteLength('content.json')
  const corrupt = Buffer.from(stored)
  corrupt[dataStart] ^= 0xff
  assert.throws(() => readZip(corrupt).read('content.json'), /校验失败/)
})
