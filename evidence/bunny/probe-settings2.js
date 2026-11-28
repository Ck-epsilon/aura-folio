const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const findClickable = (text) => {
  const nodes = Array.from(document.querySelectorAll('button, [role="tab"], [role="menuitem"], a, [role="option"], li, div'))
  return nodes.find((el) => el.children.length === 0 && (el.textContent || '').trim() === text) || null
}
let aura = null
for (const el of Array.from(document.querySelectorAll('button, [role="tab"], a, [role="option"], div, span'))) {
  if ((el.textContent || '').trim() === 'AuraFolio' && el.children.length === 0) { aura = el; break }
}
if (aura) aura.click()
await sleep(600)
const choiceButtons = Array.from(document.querySelectorAll('button[aria-pressed]')).map((el) => ({ text: (el.textContent || '').trim().slice(0, 12), pressed: el.getAttribute('aria-pressed') })).filter((x) => x.text)
const switches = Array.from(document.querySelectorAll('[role="switch"]')).map((el) => ({ label: el.getAttribute('aria-label'), checked: el.getAttribute('aria-checked') }))
const panelText = (() => {
  const el = Array.from(document.querySelectorAll('h1,h2,h3,section,div')).find((node) => (node.textContent || '').indexOf('会话小兔') >= 0 && (node.textContent || '').length < 2000)
  return el ? (el.textContent || '').replace(/\s+/g, ' ').slice(0, 900) : null
})()
const diag = Array.from(document.querySelectorAll('div')).filter((el) => el.children.length === 0 && /build:|当前主题|功能:/.test(el.textContent || '')).map((el) => (el.textContent || '').trim()).slice(0, 10)
return { auraClicked: !!aura, choiceButtons, switches, panelText, diag }
