const host = document.getElementById('auraf-bunny-host')
const root = document.getElementById('root')
const styles = (el) => { const st = getComputedStyle(el); return { pos: st.position, z: st.zIndex, transform: st.transform, filter: st.filter, isolation: st.isolation, contain: st.contain, willChange: st.willChange, opacity: st.opacity } }
const center = () => { const r = host.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] }
host.style.pointerEvents = 'auto'
const before = document.elementsFromPoint(...center()).slice(0, 4).map((el) => el.tagName + '#' + el.id + '.' + String(el.className).slice(0, 24))
const zBefore = host.style.zIndex
host.style.zIndex = '2147483647'
const after = document.elementsFromPoint(...center()).slice(0, 4).map((el) => el.tagName + '#' + el.id + '.' + String(el.className).slice(0, 24))
const composerRoot = host.style.zIndex = '1'
// Restore pointer events off so the app keeps its own hit testing.
host.style.pointerEvents = 'none'
return {
  root: styles(root),
  html: styles(document.documentElement),
  body: styles(document.body),
  frame: styles(document.querySelector('[class*="frame"]')),
  mainPanel: styles(document.querySelector('[class*="mainPanel"]')),
  center: center(),
  before,
  after,
  zRestored: zBefore,
  hostStyle: host.getAttribute('style'),
}
