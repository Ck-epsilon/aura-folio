const rect = (el) => { const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } }
const input = document.querySelector('[contenteditable="true"]') || document.querySelector('textarea')
const chain = []
let node = input
for (let i = 0; i < 8 && node; i += 1) {
  const style = getComputedStyle(node)
  chain.push({ tag: node.tagName, cls: String(node.className).slice(0, 40), slot: node.getAttribute && node.getAttribute('data-slot'), r: rect(node), radius: style.borderRadius.slice(0, 22), bg: style.backgroundColor, pos: style.position, z: style.zIndex, overflow: style.overflowY })
  node = node.parentElement
}
const mainSlots = Array.from(document.querySelectorAll('[data-slot="main"], [data-slot="main.conversation"], [data-slot="conversation.view"], [data-slot="root"]')).map((el) => ({ slot: el.getAttribute('data-slot'), cls: String(el.className).slice(0, 30), r: rect(el) }))
const scroller = (() => {
  let cur = input
  for (let d = 0; d < 12 && cur; d += 1) {
    cur = cur.parentElement
    if (!cur || cur === document.body) break
    const st = getComputedStyle(cur)
    if ((/(auto|scroll)/.test(st.overflowY) || cur.scrollHeight > cur.clientHeight + 80) && cur.clientHeight > 240) return cur
  }
  return null
})()
const side = document.querySelector('[data-slot="sidebar"]')
return {
  chain, mainSlots, side: side ? rect(side) : null,
  scroller: scroller ? { r: rect(scroller), scrollbar: scroller.offsetWidth - scroller.clientWidth, cls: String(scroller.className).slice(0, 40), scrollTop: scroller.scrollTop } : null,
  viewport: { w: innerWidth, h: innerHeight, scrollbarW: innerWidth - document.documentElement.clientWidth },
  footerText: (() => { const el = Array.from(document.querySelectorAll('*')).find((e) => e.children.length === 0 && /轮/.test(e.textContent || '') && (e.textContent || '').length < 40); return el ? { text: (el.textContent || '').slice(0, 40), r: rect(el) } : null })(),
}
