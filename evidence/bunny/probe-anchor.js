const host = document.querySelector('[data-bunny]')
const input = document.querySelector('[contenteditable="true"]') || document.querySelector('textarea')
const rect = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right), bottom: Math.round(r.bottom) } }
let scroller = null
for (let node = input, depth = 0; node && depth < 12; depth += 1) {
  node = node && node.parentElement
  if (!node || node === document.body) break
  const st = getComputedStyle(node)
  const scrollable = /(auto|scroll)/.test(st.overflowY) || node.scrollHeight > node.clientHeight + 80
  if (scrollable && node.clientHeight > 240) { scroller = node; break }
}
let card = null
for (let node = input, depth = 0; node && depth < 8; depth += 1) {
  node = node.parentElement
  if (!node || node === document.body) break
  const st = getComputedStyle(node)
  const radius = parseFloat(st.borderTopLeftRadius || '0')
  const m = String(st.backgroundColor).match(/rgba?\(([^)]+)\)/)
  const alpha = m && m[1].split(',')[3] !== undefined ? parseFloat(m[1].split(',')[3]) : 0
  if (radius >= 8 && alpha > 0.05 && node.getBoundingClientRect().height >= 40) { card = node; break }
}
return {
  hidden: document.hidden,
  visibility: document.visibilityState,
  focus: document.hasFocus(),
  viewport: { w: innerWidth, h: innerHeight },
  input: rect(input),
  scroller: rect(scroller),
  card: rect(card),
  layout: typeof window.__aurafBunnyLayout === 'function' ? window.__aurafBunnyLayout(scroller ? scroller.getBoundingClientRect() : null, card ? card.getBoundingClientRect() : null) : 'no-hook',
  host: rect(host),
  hostVisible: host ? host.getAttribute('data-bunny-visible') : null,
  styleLeft: host ? host.style.left : null,
  styleTop: host ? host.style.top : null,
  reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
  reducedQueries: ['(prefers-reduced-motion: reduce)', '(prefers-reduced-motion: no-preference)'].map((q) => [q, matchMedia(q).matches]),
}
