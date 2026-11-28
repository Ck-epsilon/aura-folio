const loader = window.__ModuleLoader__
const boot = window.__DSH_BOOT__
const info = {
  loader: loader ? Object.keys(loader) : null,
  boot: boot ? Object.keys(boot) : null,
  bootRev: boot && boot.rev,
  bootEntries: boot && Array.isArray(boot.entries) ? boot.entries.length : null,
  globals: Object.keys(window).filter((k) => /auraf|theme|store|session/i.test(k)).slice(0, 60),
}
// try to find a cordis context exposed anywhere obvious
const cand = []
for (const key of Object.keys(window)) {
  if (!/^(__|dsh|DSH)/.test(key)) continue
  try {
    const value = window[key]
    if (value && typeof value === 'object' && (value.fork || value.root || value.plugin || value.ctx || value.slots)) cand.push(key)
  } catch (_e) {}
}
info.ctxCandidates = cand
info.localTheme = (() => { try { return Object.keys(localStorage).filter((k) => /auraf|theme/i.test(k)).map((k) => k + '=' + String(localStorage.getItem(k)).slice(0, 60)) } catch (e) { return String(e) } })()
return info
