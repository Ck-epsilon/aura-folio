// Probe: the project stack panel no longer carries the read-only memory card,
// while its real content (cards, search box, workspace columns) still renders.
// Run with: pwsh scripts/probe-aurafolio.ps1 -File evidence/p23-no-memory-card.js
// Result lands in %APPDATA%\aurafolio-launcher\launcher.log as `probe: <json>`.
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const textOf = (node) => (node && node.textContent ? node.textContent : '')
const panelNow = () => document.querySelector('[data-auraf-panel="stack"]')
const findButton = (text) =>
  Array.from(document.querySelectorAll('button, a, [role="button"], [role="menuitem"]')).find(
    (node) => textOf(node).replace(/\s+/g, '').indexOf(text) >= 0,
  ) || null

const out = { build: window.__aurafolioBuild || null }
let panel = panelNow()
out.alreadyOpen = !!panel
if (!panel) {
  const nav = findButton('项目栈')
  out.navFound = !!nav
  if (nav) {
    nav.click()
    await wait(1200)
  }
  panel = panelNow()
}
out.stackPanel = !!panel
if (panel) {
  const text = textOf(panel)
  out.textLength = text.length
  out.title = text.replace(/\s+/g, ' ').slice(0, 24)
  out.forbidden = {
    memoryRead: text.indexOf('记忆（只读）') >= 0,
    decisions: text.indexOf('最近决策') >= 0,
    updated: text.indexOf('最后更新') >= 0,
    counts: /\d+\s*条\s*·\s*未决/.test(text),
  }
  out.memoryNodes = panel.querySelectorAll('[data-auraf-memory], [data-auraf-memory-section]').length
  out.cards = panel.querySelectorAll('.auraf-card').length
  out.groups = panel.querySelectorAll('.auraf-group').length
  const search = panel.querySelector('input[type="search"]')
  out.search = { present: !!search, placeholder: search ? search.getAttribute('placeholder') : null }
  out.workspaceButton = Array.from(panel.querySelectorAll('button')).some(
    (node) => textOf(node).indexOf('工作区') >= 0,
  )
  out.groupLabels = Array.from(panel.querySelectorAll('.auraf-group'))
    .map((node) => node.getAttribute('aria-label'))
    .filter(Boolean)
  out.sampleText = text.replace(/\s+/g, ' ').slice(0, 300)
  out.pass = {
    noMemoryCopy: Object.keys(out.forbidden).every((key) => out.forbidden[key] === false),
    noMemoryNodes: out.memoryNodes === 0,
    cardsRendered: out.cards > 0,
    groupsRendered: out.groups > 0,
    searchPresent: out.search.present,
    workspaceColumn: out.workspaceButton && out.groupLabels.length > 0,
  }
}
out.memoryHooks = {
  digest: typeof window.__aurafMemoryDigest,
  stamp: typeof window.__aurafMemoryStamp,
}
return out
