const parse = (value) => {
  const m = String(value || '').match(/rgba?\(([^)]+)\)/)
  if (!m) return null
  const parts = m[1].split(',').map((x) => parseFloat(x))
  return { r: parts[0], g: parts[1], b: parts[2], a: parts[3] === undefined ? 1 : parts[3] }
}
const bgOf = (el) => { const c = parse(getComputedStyle(el).backgroundColor); return c && c.a > 0.01 ? c : null }
const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4) }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b) }
const walk = []
for (let el = document.querySelector('[contenteditable="true"]'); el; el = el.parentElement) {
  const bg = bgOf(el)
  if (bg) walk.push({ tag: el.tagName, cls: String(el.className).slice(0, 30), bg: 'rgba(' + [bg.r, bg.g, bg.b, bg.a].join(',') + ')', lum: Math.round(lum(bg) * 1000) / 1000 })
  if (el === document.body) break
}
return {
  colorScheme: getComputedStyle(document.documentElement).colorScheme,
  bodyBg: getComputedStyle(document.body).backgroundColor,
  htmlBg: getComputedStyle(document.documentElement).backgroundColor,
  rootBg: (() => { const root = document.querySelector('[data-slot="root"]'); return root ? getComputedStyle(root).backgroundColor : null })(),
  appFrameBg: (() => { const el = document.querySelector('[class*="frame"]'); return el ? getComputedStyle(el).backgroundColor : null })(),
  walk,
  aurafPaper: getComputedStyle(document.documentElement).getPropertyValue('--auraf-paper').trim(),
  bgBaseOnBody: getComputedStyle(document.body).getPropertyValue('--dsw-alias-bg-base').trim(),
}
