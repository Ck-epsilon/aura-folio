const rect = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right), bottom: Math.round(r.bottom) } }
const host = document.querySelector('[data-bunny]')
const input = document.querySelector('[contenteditable="true"]') || document.querySelector('textarea')
const send = Array.from(document.querySelectorAll('button')).find((b) => (b.getAttribute('aria-label') || '') === '发送消息') || null
const overlap = (a, b) => !!a && !!b && a.x < b.right && a.right > b.x && a.y < b.bottom && a.bottom > b.y
const style = host ? getComputedStyle(host) : null
const bunny = typeof window.__aurafBunny === 'function' ? window.__aurafBunny() : null
const cssText = (() => { const node = document.getElementById('auraf-bunny-style'); return node ? node.textContent.length : 0 })()
return {
  bunny,
  nodes: document.querySelectorAll('[data-bunny]').length,
  hostId: !!document.getElementById('auraf-bunny-host'),
  styleNode: !!document.getElementById('auraf-bunny-style'),
  cssChars: cssText,
  attrs: host ? { state: host.getAttribute('data-bunny-state'), theme: host.getAttribute('data-bunny-theme'), visible: host.getAttribute('data-bunny-visible'), hover: host.getAttribute('data-bunny-hover'), blink: host.getAttribute('data-blink') } : null,
  rect: rect(host),
  input: rect(input),
  send: rect(send),
  overlapsInput: overlap(rect(host), rect(input)),
  overlapsSend: overlap(rect(host), rect(send)),
  computed: style ? { position: style.position, zIndex: style.zIndex, pointerEvents: style.pointerEvents, opacity: style.opacity, width: style.width, height: style.height, overflow: style.overflow } : null,
  svg: host ? { width: host.querySelector('svg') ? Math.round(host.querySelector('svg').getBoundingClientRect().width) : 0, ears: host.querySelectorAll('.auraf-bunny-ear').length, paws: host.querySelectorAll('.auraf-bunny-paw').length, eyes: host.querySelectorAll('.auraf-bunny-eye').length, blush: host.querySelectorAll('.auraf-bunny-blush').length } : null,
  build: window.__aurafolioBuild,
  settingsBuild: null,
  reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
  narrowLayout: typeof window.__aurafBunnyLayout === 'function' ? {
    wide: window.__aurafBunnyLayout({ right: 1272, bottom: 691 }, { right: 1130 }).hidden === false,
    small: window.__aurafBunnyLayout({ right: 1272, bottom: 691 }, { right: 1190 }).width || 'hidden',
    narrow: window.__aurafBunnyLayout({ right: 1272, bottom: 691 }, { right: 1215 }).reason || 'shown',
  } : null,
}
