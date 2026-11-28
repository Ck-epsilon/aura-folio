const rect = (el) => el ? { x: Math.round(el.getBoundingClientRect().x), y: Math.round(el.getBoundingClientRect().y), w: Math.round(el.getBoundingClientRect().width), h: Math.round(el.getBoundingClientRect().height) } : null
const input = document.querySelector('[contenteditable="true"]') || document.querySelector('textarea')
let scroller = null
for (let node = input, depth = 0; node && depth < 12; depth += 1) {
  node = node && node.parentElement
  if (!node || node === document.body) break
  const style = getComputedStyle(node)
  if ((/(auto|scroll)/.test(style.overflowY) || node.scrollHeight > node.clientHeight + 80) && node.clientHeight > 240) { scroller = node; break }
}
const composer = input && input.closest('[class*="composer"], form, [data-composer]')
const sendCandidates = Array.from(document.querySelectorAll('button')).filter((b) => {
  const r = b.getBoundingClientRect()
  return r.top > innerHeight - 220 && r.left > innerWidth * 0.5 && r.width < 80 && r.height < 80
}).map((b) => ({ label: (b.getAttribute('aria-label') || b.title || b.textContent || '').slice(0, 16), r: rect(b) }))
const html = document.documentElement
const tokens = ['--dsw-alias-bg-base', '--dsw-alias-label-primary', '--auraf-paper', '--dsw-specific-sidebar-fill'].map((name) => [name, getComputedStyle(html).getPropertyValue(name).trim()])
const dataAttrs = Array.from(document.querySelectorAll('[data-session-id], [data-panel], [data-conversation], [data-slot]')).slice(0, 40).map((el) => ({
  tag: el.tagName, id: el.id || '', attrs: Array.from(el.attributes).filter((a) => a.name.indexOf('data-') === 0).slice(0, 4).map((a) => a.name + '=' + String(a.value).slice(0, 40)).join(','),
}))
const classHint = document.querySelectorAll('*')
const mainCandidates = Array.from(classHint).filter((el) => { const r = el.getBoundingClientRect(); return r.height > innerHeight * 0.6 && r.width > innerWidth * 0.4 }).slice(0, 8).map((el) => el.tagName + '.' + String(el.className).slice(0, 60))
return {
  theme: { attr: html.getAttribute('data-theme'), className: html.className, dark: matchMedia('(prefers-color-scheme: dark)').matches, tokens },
  viewport: { w: innerWidth, h: innerHeight },
  input: rect(input), scroller: rect(scroller), composer: rect(composer), send: sendCandidates,
  htmlStyleTheme: html.style.getPropertyValue('color-scheme'),
  dataAttrs, mainCandidates,
  globals: Object.keys(window).filter((k) => /^(__|dsh|DSH|auraf|aura)/i.test(k)).slice(0, 40),
}
