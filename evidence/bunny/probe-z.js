const host = document.getElementById('auraf-bunny-host')
if (host) host.style.zIndex = '40'
const composer = document.querySelector('[class*="composerSeat"], [class*="composerStack"]')
const chain = []
for (let el = composer; el && el !== document.body; el = el.parentElement) {
  const st = getComputedStyle(el)
  chain.push({ tag: el.tagName, cls: String(el.className).slice(0, 26), pos: st.position, z: st.zIndex })
}
return { zIndex: host ? getComputedStyle(host).zIndex : null, chain }
