const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const base = 'E:/workspaces/deepseekharness'
const bridgeRead = (path) => window.__aurafBridge.enqueue({ op: 'read', path })
const bridgeStat = (path) => window.__aurafBridge.enqueue({ op: 'stat', path })
const findButton = (text) =>
  Array.from(document.querySelectorAll('button, a, [role="button"], [role="menuitem"]')).find(
    (node) => (node.textContent || '').replace(/\s+/g, '').indexOf(text) >= 0,
  ) || null
const markerCount = (text) => (text.match(/<!-- aurafolio:memory -->/g) || []).length
const out = { build: window.__aurafolioBuild || null }

// 1 · Project stack panel and the read-only memory card.
const stackNav = findButton('项目栈')
if (stackNav) {
  stackNav.click()
  await wait(1100)
}
out.stackPanel = !!document.querySelector('[data-auraf-panel="stack"]')
const dossierText = await bridgeRead(base + '/.aurafolio/dossier.md')
const journalText = await bridgeRead(base + '/.aurafolio/journal.md')
const dossierStat = await bridgeStat(base + '/.aurafolio/dossier.md')
const journalStat = await bridgeStat(base + '/.aurafolio/journal.md')
const expected = window.__aurafMemoryDigest(
  dossierText,
  dossierStat && dossierStat.mtimeMs ? dossierStat.mtimeMs : 0,
  journalStat && journalStat.mtimeMs ? journalStat.mtimeMs : 0,
)
const card = document.querySelector('[data-auraf-memory="e3a03f78-8f81-4cc6-9146-9604bad8ade7"]')
out.memoryCard = card
  ? {
      notes: card.getAttribute('data-notes'),
      decisions: card.getAttribute('data-decisions'),
      open: card.getAttribute('data-open'),
      imports: card.getAttribute('data-imports'),
      updated: card.getAttribute('data-updated'),
      controls: card.querySelectorAll('button, input, textarea, select').length,
    }
  : null
out.memoryExpected = {
  notes: String(expected.notes),
  decisions: String(expected.decisions.length),
  open: String(expected.open),
  imports: String(expected.imports),
  updated: window.__aurafMemoryStamp(expected.updatedAt),
}
out.cardMatchesDossier =
  !!card &&
  out.memoryCard.notes === out.memoryExpected.notes &&
  out.memoryCard.decisions === out.memoryExpected.decisions &&
  out.memoryCard.open === out.memoryExpected.open &&
  out.memoryCard.imports === out.memoryExpected.imports &&
  out.memoryCard.updated === out.memoryExpected.updated
out.memoryCardCount = document.querySelectorAll('[data-auraf-memory]').length
out.memorySection = !!document.querySelector('[data-auraf-memory-section]')

// 2 · The project menu no longer offers 技能库 / 带档案新开会话.
const menuButton = document.querySelector('.auraf-menu-btn')
if (menuButton) {
  menuButton.click()
  await wait(250)
  out.menuItems = Array.from(document.querySelectorAll('.auraf-menu-item')).map((node) =>
    (node.textContent || '').trim(),
  )
  document.body.click()
  await wait(150)
} else {
  out.menuItems = []
}
out.skillInMenu = out.menuItems.some((text) => text.indexOf('技能库') >= 0)
out.briefedInMenu = out.menuItems.some((text) => text.indexOf('带档案') >= 0)
out.skillButtonAnywhere = Array.from(document.querySelectorAll('button, a, [role="button"]')).some(
  (node) => (node.textContent || '').indexOf('技能库') >= 0,
)

// 3 · Settings: account menu → AuraFolio section; switches are exactly the five kept.
const account = document.querySelector('button[aria-label="账号菜单"]')
if (account) {
  account.click()
  await wait(350)
}
const settingsItem = Array.from(document.querySelectorAll('[role="menuitem"]')).find(
  (node) => (node.textContent || '').indexOf('设置') >= 0,
)
if (settingsItem) {
  settingsItem.click()
  await wait(900)
}
let dialog = document.querySelector('[data-shortcut-modal="settings"]')
const nav = dialog
  ? Array.from(dialog.querySelectorAll('button, [role="tab"], [role="button"]')).find(
      (node) => (node.textContent || '').replace(/\s+/g, '').indexOf('AuraFolio') >= 0,
    )
  : null
if (nav) {
  nav.click()
  await wait(900)
  dialog = document.querySelector('[data-shortcut-modal="settings"]')
}
out.settingsDialog = !!dialog
out.switches = dialog
  ? Array.from(dialog.querySelectorAll('[role="switch"]')).map((node) => node.getAttribute('aria-label') || '')
  : []
out.switchCount = out.switches.length
out.removedSwitchesAbsent = ['续接卡', '证据回执', '技能库', '计划先行'].every(
  (word) => !dialog || (dialog.textContent || '').indexOf(word) < 0,
)
out.settingsBuild = dialog ? ((dialog.textContent || '').match(/build:\s*(\d+)/) || [])[1] || null : null
const close = dialog
  ? Array.from(dialog.querySelectorAll('button')).find((node) => (node.textContent || '').trim() === '关闭')
  : null
if (close) {
  close.click()
  await wait(500)
}

// 4 · A ＋ click opens an empty composer, never a brief.
const stackAgain = findButton('项目栈')
if (stackAgain) {
  stackAgain.click()
  await wait(700)
}
const plus = document.querySelector('.auraf-new-btn')
if (plus) {
  plus.click()
  await wait(2000)
}
out.composer = Array.from(document.querySelectorAll('[contenteditable="true"]')).map((node) =>
  typeof node.value === 'string' ? node.value : node.textContent || '',
)
out.composerEmpty = out.composer.length > 0 && out.composer.every((value) => value === '')

// 5 · No injection records survive, and AGENTS.md is present exactly once.
out.injectionKeys = Object.keys(localStorage).filter((key) => key.indexOf('auraf.inject.') === 0)
const agents = await bridgeRead(base + '/AGENTS.md')
out.agents = { exists: typeof agents === 'string', markers: typeof agents === 'string' ? markerCount(agents) : 0 }
return out
