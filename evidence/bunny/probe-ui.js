const buttons = Array.from(document.querySelectorAll('button, [role="button"]')).map((b) => {
  const r = b.getBoundingClientRect()
  return { text: (b.getAttribute('aria-label') || b.title || b.textContent || '').trim().slice(0, 24), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }
}).filter((b) => b.text.length > 0)
const pref = (() => { try { return localStorage.getItem('aurafolio.prefs') } catch (e) { return String(e) } })()
const loader = window.__ModuleLoader__
const boot = window.__DSH_BOOT__
return {
  prefs: pref,
  loaderKeys: loader ? Object.keys(loader) : null,
  bootKeys: boot ? Object.keys(boot) : null,
  bootEntrySample: boot && boot.entries ? Object.keys(boot.entries).slice(-5).map((k) => { const e = boot.entries[k]; return k + ':' + (e && (e.id || e.name || e.url) || '') }) : null,
  settingsButtons: buttons.filter((b) => /设置|偏好|设置|theme|主题/i.test(b.text)),
  topRight: buttons.filter((b) => b.x > innerWidth * 0.8 && b.y < 80),
  bottoms: buttons.filter((b) => b.y > innerHeight - 90 && b.x < 260).slice(0, 12),
  colorScheme: getComputedStyle(document.documentElement).colorScheme,
}
