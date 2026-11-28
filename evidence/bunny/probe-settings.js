const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const account = Array.from(document.querySelectorAll('[aria-label]')).find((el) => (el.getAttribute('aria-label') || '').indexOf('账号菜单') >= 0)
if (account) account.click()
await sleep(350)
const menus = Array.from(document.querySelectorAll('[role="menu"]'))
let settingsItem = null
for (const menu of menus) {
  for (const el of Array.from(menu.querySelectorAll('*'))) {
    if (el.children.length === 0 && (el.textContent || '').trim().indexOf('设置') === 0) { settingsItem = el; break }
  }
  if (settingsItem) break
}
if (settingsItem) settingsItem.click()
await sleep(700)
const sections = Array.from(document.querySelectorAll('nav button, [role="tab"], [role="navigation"] button')).map((el) => ({ text: (el.textContent || '').trim().slice(0, 20), pressed: el.getAttribute('aria-selected') || el.getAttribute('aria-pressed') })).filter((x) => x.text)
const switches = Array.from(document.querySelectorAll('[role="switch"]')).map((el) => ({ label: el.getAttribute('aria-label'), checked: el.getAttribute('aria-checked') }))
const themeButtons = Array.from(document.querySelectorAll('button[aria-pressed]')).map((el) => ({ text: (el.textContent || '').trim().slice(0, 12), pressed: el.getAttribute('aria-pressed') }))
const bodyText = (document.body.innerText || '').replace(/\s+/g, ' ').slice(0, 1200)
return {
  settingsItemClicked: !!settingsItem,
  settingsItemText: settingsItem ? (settingsItem.textContent || '').trim().slice(0, 20) : null,
  sections: sections.slice(0, 30),
  switches: switches.slice(0, 20),
  themeButtons: themeButtons.slice(0, 20),
  bodyText,
  activePanelHint: document.querySelector('[data-auraf-panel]') ? document.querySelector('[data-auraf-panel]').getAttribute('data-auraf-panel') : null,
}
