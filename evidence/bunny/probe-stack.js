const host = document.getElementById('auraf-bunny-host')
const r = host ? host.getBoundingClientRect() : null
const at = (x, y) => document.elementsFromPoint(x, y).slice(0, 5).map((el) => el.tagName + '.' + String(el.className).slice(0, 28) + '|' + (el.id || ''))
const chain = []
for (let el = host; el && el !== document.documentElement; el = el.parentElement) {
  const st = getComputedStyle(el)
  chain.push({ tag: el.tagName, id: el.id, cls: String(el.className).slice(0, 30), pos: st.position, z: st.zIndex, opacity: st.opacity, visibility: st.visibility, display: st.display, overflow: st.overflow })
}
const svg = host ? host.querySelector('svg') : null
const svgStyle = svg ? getComputedStyle(svg) : null
const frame = document.querySelector('[class*="frame"]')
const frameStyle = frame ? getComputedStyle(frame) : null
return {
  host: r ? { x: r.x, y: r.y, w: r.width, h: r.height } : null,
  hostStyles: host ? { opacity: getComputedStyle(host).opacity, visibility: getComputedStyle(host).visibility, display: getComputedStyle(host).display, transform: getComputedStyle(host).transform, zIndex: getComputedStyle(host).zIndex, left: host.style.left, top: host.style.top } : null,
  svg: svgStyle ? { w: svg.getBoundingClientRect().width, h: svg.getBoundingClientRect().height, opacity: svgStyle.opacity, display: svgStyle.display, visibility: svgStyle.visibility, fill: svgStyle.fill } : null,
  atBunny: r ? at(r.x + r.width / 2, r.y + r.height / 2) : null,
  atPaws: r ? at(r.x + r.width / 2, r.y + r.height - 6) : null,
  chain,
  frame: frameStyle ? { pos: frameStyle.position, z: frameStyle.zIndex, bg: frameStyle.backgroundColor } : null,
  bodyChildren: Array.from(document.body.children).map((el) => el.tagName + '#' + el.id + '.' + String(el.className).slice(0, 20)),
  reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
  anim: svgStyle ? svgStyle.animationName : null,
  hostAnim: host ? getComputedStyle(host).animationName : null,
}
