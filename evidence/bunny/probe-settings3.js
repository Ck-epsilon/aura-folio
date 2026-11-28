const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const cands = Array.from(document.querySelectorAll('button, [role="tab"], a')).map((el) => ({ text: (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 30), tag: el.tagName, cls: String(el.className).slice(0, 20) })).filter((x) => x.text.indexOf('AuraFolio') >= 0 || x.text.indexOf('通用设置') >= 0 || x.text.indexOf('账号') >= 0)
const target = Array.from(document.querySelectorAll('button, [role="tab"], a')).find((el) => (el.textContent || '').replace(/\s+/g, ' ').trim().indexOf('AuraFolio') >= 0)
const before = document.body.innerText.indexOf('会话小兔') >= 0
if (target) target.click()
await sleep(700)
const switches = Array.from(document.querySelectorAll('[role="switch"]')).map((el) => ({ label: el.getAttribute('aria-label'), checked: el.getAttribute('aria-checked') }))
const choices = Array.from(document.querySelectorAll('button[aria-pressed]')).map((el) => ({ text: (el.textContent || '').trim().slice(0, 12), pressed: el.getAttribute('aria-pressed') })).filter((x) => x.text)
const diag = Array.from(document.querySelectorAll('div')).filter((el) => el.children.length === 0 && /build:|当前主题|功能:/.test(el.textContent || '')).map((el) => (el.textContent || '').trim()).slice(0, 12)
const hint = Array.from(document.querySelectorAll('div')).filter((el) => el.children.length === 0 && (el.textContent || '').indexOf('会话小兔') >= 0).map((el) => (el.textContent || '').trim().slice(0, 200)).slice(0, 5)
return { cands: cands.slice(0, 12), clicked: !!target, switches, choices, diag, hint, hasBunnyText: document.body.innerText.indexOf('会话小兔') >= 0, before }
