/**
 * AuraFolio alignment toolbar entry + workspace-level right drawer.
 *
 * The drawer is rendered as a portal from the session composer row so it has
 * access to the current session's inputActions. Alignment state itself lives
 * only in the Host process for this run; closing/refresh discards it. Core
 * terms are written into workspace notes by the Host when the model returns
 * them.
 */
window.__ModuleLoader__.load({
  id: '@aurafolio/alignment',
  factory(require) {
    const React = require('react')
    const ReactDOM = require('react-dom')
    const primitives = require('@deepseek-ai/dsh-client-ui-primitives/client')
    const Button = primitives.Button || 'button'
    const h = React.createElement
    const ROUTE = '/auraf-alignment'
    const SETTINGS_ROUTE = ROUTE + '/settings'

    const CSS = `
.auraf-align-backdrop { position:fixed; inset:0; z-index:65; background:rgba(4,4,3,.45); }
.auraf-align-drawer { position:fixed; top:0; right:0; bottom:0; z-index:66; width:min(570px, 100vw); display:flex; flex-direction:column; background:var(--dsw-alias-bg-base); color:var(--dsw-alias-label-primary); border-left:1px solid var(--dsw-alias-border-l2); box-shadow:-18px 0 48px rgba(0,0,0,.35); box-sizing:border-box; }
.auraf-align-drawer.fullscreen { width:100vw !important; max-width:100vw; }
.auraf-align-resizer { position:absolute; left:-3px; top:0; bottom:0; width:7px; cursor:col-resize; touch-action:none; z-index:2; }
.auraf-align-resizer::after { content:""; position:absolute; left:3px; top:50%; width:1px; height:44px; transform:translateY(-50%); background:var(--dsw-alias-border-l2); }
.auraf-align-resizer:hover::after { background:var(--auraf-accent, var(--dsw-alias-brand-primary)); }
.auraf-align-drawer * { box-sizing:border-box; }
.auraf-align-head { padding:14px 16px 11px; border-bottom:1px solid var(--dsw-alias-border-l1); background:var(--dsw-alias-bg-layer-1); }
.auraf-align-kicker { color:var(--auraf-accent-text, var(--dsw-alias-brand-primary)); font:700 10px/1.5 ui-monospace,Consolas,monospace; letter-spacing:.1em; text-transform:uppercase; }
.auraf-align-title-row { display:flex; align-items:center; justify-content:space-between; gap:10px; margin-top:3px; }
.auraf-align-title { margin:0; font-family:var(--auraf-heading-font, "Bahnschrift", "Microsoft YaHei UI", sans-serif); font-size:26px; line-height:1.05; font-weight:700; }
.auraf-align-sub { margin:5px 0 0; color:var(--dsw-alias-label-secondary); font-size:11.5px; line-height:1.55; }
.auraf-align-origin { display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-top:7px; }
.auraf-align-chip { display:inline-block; max-width:100%; padding:2px 8px; border:1px solid var(--dsw-alias-border-l2); border-radius:999px; background:var(--dsw-alias-bg-base); color:var(--dsw-alias-label-secondary); font-size:11px; line-height:1.55; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.auraf-align-chip.empty { font-style:italic; }
.auraf-align-link { border:0; background:transparent; padding:0; color:var(--auraf-accent-text, var(--dsw-alias-brand-primary)); font:inherit; font-size:11px; line-height:1.55; text-decoration:underline; cursor:pointer; }
.auraf-align-close { min-height:28px; padding:2px 8px; border:1px solid var(--dsw-alias-border-l2); border-radius:var(--auraf-r-control, 6px); background:transparent; color:var(--dsw-alias-label-secondary); font:inherit; font-size:12px; cursor:pointer; }
.auraf-align-close:hover { border-color:var(--auraf-accent, var(--dsw-alias-brand-primary)); color:var(--auraf-accent-text, var(--dsw-alias-brand-primary)); }
.auraf-align-stages { display:grid; grid-template-columns:repeat(5, minmax(0,1fr)); gap:3px; padding:9px 16px; border-bottom:1px solid var(--dsw-alias-border-l1); }
.auraf-align-stage { padding:5px 4px; border:0; border-top:2px solid var(--dsw-alias-border-l2); background:transparent; color:var(--dsw-alias-label-tertiary); font:inherit; font-size:10.5px; line-height:1.35; text-align:left; cursor:pointer; }
.auraf-align-stage.done { border-top-color:var(--auraf-accent, var(--dsw-alias-brand-primary)); color:var(--dsw-alias-label-secondary); }
.auraf-align-stage.current { border-top-color:var(--auraf-accent, var(--dsw-alias-brand-primary)); color:var(--dsw-alias-label-primary); background:var(--dsw-alias-bg-layer-2); }
.auraf-align-stage.viewing { background:var(--dsw-alias-bg-layer-2); color:var(--dsw-alias-label-primary); box-shadow:inset 0 0 0 1px var(--dsw-alias-border-l2); }
.auraf-align-stage .num { display:block; color:var(--dsw-alias-label-tertiary); font:700 9.5px/1.4 ui-monospace,Consolas,monospace; }
.auraf-align-scroll { flex:1; min-height:0; overflow:auto; padding:12px 16px 18px; display:flex; flex-direction:column; gap:10px; }
.auraf-align-block { padding:10px 11px; border:1px solid var(--dsw-alias-border-l1); border-radius:var(--auraf-r-control, 6px); background:var(--dsw-alias-bg-layer-1); }
.auraf-align-block h3 { display:flex; align-items:center; gap:6px; margin:0 0 5px; font-size:12.5px; line-height:1.4; }
.auraf-align-block h3::before { content:""; width:6px; height:6px; background:var(--auraf-accent, var(--dsw-alias-brand-primary)); flex:none; }
.auraf-align-block p { margin:0; color:var(--dsw-alias-label-secondary); font-size:12px; line-height:1.65; }
.auraf-align-block ul { margin:5px 0 0; padding-left:18px; color:var(--dsw-alias-label-secondary); font-size:12px; line-height:1.65; }
.auraf-align-block li + li { margin-top:2px; }
.auraf-align-source { display:flex; align-items:baseline; gap:7px; padding:5px 7px; margin-top:5px; border:1px solid var(--dsw-alias-border-l1); border-radius:var(--auraf-r-control, 5px); background:var(--dsw-alias-bg-base); font-size:11px; }
.auraf-align-source a { color:var(--dsw-alias-label-secondary); text-decoration:underline; text-underline-offset:2px; overflow-wrap:anywhere; }
.auraf-align-source .tag { margin-left:auto; flex:none; color:var(--auraf-accent-text, var(--dsw-alias-brand-primary)); font:700 9px/1.5 ui-monospace,Consolas,monospace; }
.auraf-align-question { padding:11px 12px; border:1px solid var(--dsw-alias-border-l2); border-left:3px solid var(--auraf-accent, var(--dsw-alias-brand-primary)); border-radius:var(--auraf-r-control, 6px); background:var(--dsw-alias-bg-layer-1); }
.auraf-align-question h3 { margin:0 0 3px; font-size:13px; line-height:1.45; }
.auraf-align-why { margin:0 0 8px; color:var(--dsw-alias-label-secondary); font-size:11.5px; line-height:1.55; }
.auraf-align-option { display:grid; grid-template-columns:20px minmax(0,1fr); gap:7px; padding:7px 8px; margin-bottom:5px; border:1px solid var(--dsw-alias-border-l1); border-radius:var(--auraf-r-control, 5px); background:var(--dsw-alias-bg-base); cursor:pointer; }
.auraf-align-option:hover { border-color:var(--auraf-accent, var(--dsw-alias-brand-primary)); }
.auraf-align-option input { margin:3px 0 0; accent-color:var(--auraf-accent, var(--dsw-alias-brand-primary)); }
.auraf-align-option strong { display:block; font-size:12px; font-weight:600; }
.auraf-align-option span { display:block; margin-top:2px; color:var(--dsw-alias-label-secondary); font-size:11px; line-height:1.5; }
.auraf-align-rec { display:inline-block; margin-left:5px; padding:0 4px; border:1px solid var(--auraf-accent, var(--dsw-alias-brand-primary)); color:var(--auraf-accent-text, var(--dsw-alias-brand-primary)); font:700 9px/1.5 ui-monospace,Consolas,monospace; vertical-align:1px; }
.auraf-align-input { width:100%; min-height:32px; margin-top:6px; padding:6px 8px; border:1px solid var(--dsw-alias-border-l2); border-radius:var(--auraf-r-control, 5px); background:var(--dsw-alias-bg-base); color:var(--dsw-alias-label-primary); font:inherit; font-size:12px; }
textarea.auraf-align-input { resize:vertical; line-height:1.6; }
.auraf-align-row { display:flex; gap:6px; flex-wrap:wrap; align-items:center; margin-top:8px; }
.auraf-align-btn { min-height:30px; padding:4px 10px; border:1px solid var(--dsw-alias-border-l2); border-radius:var(--auraf-r-control, 6px); background:transparent; color:var(--dsw-alias-label-primary); font:inherit; font-size:12px; cursor:pointer; }
.auraf-align-btn:hover:not(:disabled) { border-color:var(--auraf-accent, var(--dsw-alias-brand-primary)); color:var(--auraf-accent-text, var(--dsw-alias-brand-primary)); }
.auraf-align-btn.primary { border-color:var(--auraf-accent, var(--dsw-alias-brand-primary)); color:var(--auraf-accent-text, var(--auraf-accent, var(--dsw-alias-brand-primary))); font-weight:600; }
.auraf-align-btn.danger:hover:not(:disabled) { border-color:var(--dsw-alias-state-error-primary, #b2271d); color:var(--dsw-alias-state-error-primary, #b2271d); }
.auraf-align-btn:disabled { opacity:.45; cursor:not-allowed; }
.auraf-align-btn:focus-visible, .auraf-align-close:focus-visible, .auraf-align-input:focus-visible, .auraf-align-option input:focus-visible { outline:2px solid var(--auraf-focus, var(--auraf-accent, var(--dsw-alias-brand-primary))); outline-offset:2px; }
.auraf-align-layout { display:grid; grid-template-columns:repeat(2, minmax(0,1fr)); gap:5px; margin-top:6px; }
.auraf-align-confirm { display:flex; align-items:center; justify-content:space-between; gap:6px; padding:5px 7px; border:1px solid var(--dsw-alias-border-l1); border-radius:var(--auraf-r-control, 5px); background:var(--dsw-alias-bg-base); font-size:11px; }
.auraf-align-confirm .flag { flex:none; color:var(--auraf-accent-text, var(--dsw-alias-brand-primary)); font:700 9px/1.4 ui-monospace,Consolas,monospace; }
.auraf-align-confirm.pending .flag { color:var(--dsw-alias-label-tertiary); }
.auraf-align-term-list { list-style:none; margin:6px 0 0; padding:0; display:flex; flex-direction:column; gap:4px; }
.auraf-align-term-list li { display:flex; gap:6px; align-items:baseline; padding:5px 7px; border-left:2px solid var(--auraf-accent, var(--dsw-alias-brand-primary)); background:var(--dsw-alias-bg-base); font-size:11.5px; }
.auraf-align-term-list b { color:var(--dsw-alias-label-primary); }
.auraf-align-term-list code { margin-left:auto; color:var(--dsw-alias-label-tertiary); font:9.5px/1.4 ui-monospace,Consolas,monospace; }
.auraf-align-final { padding:10px 11px; border:1px solid var(--dsw-alias-border-l2); border-top:3px solid var(--dsw-alias-label-primary); border-radius:var(--auraf-r-control, 6px); background:var(--dsw-alias-bg-base); }
.auraf-align-final h3 { margin:0 0 5px; color:var(--auraf-accent-text, var(--dsw-alias-brand-primary)); font:700 10px/1.4 ui-monospace,Consolas,monospace; letter-spacing:.06em; text-transform:uppercase; }
.auraf-align-foot { padding:10px 16px 12px; border-top:1px solid var(--dsw-alias-border-l1); background:var(--dsw-alias-bg-layer-1); display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap; }
.auraf-align-foot .hint { flex:1; min-width:160px; color:var(--dsw-alias-label-secondary); font-size:11px; line-height:1.5; }
.auraf-align-alert { padding:8px 10px; border:1px solid var(--dsw-alias-state-error-primary, #b2271d); border-left:3px solid var(--dsw-alias-state-error-primary, #b2271d); border-radius:var(--auraf-r-control, 5px); background:var(--dsw-alias-bg-layer-2); color:var(--dsw-alias-label-primary); font-size:12px; line-height:1.55; }
.auraf-align-empty { padding:16px 4px; color:var(--dsw-alias-label-secondary); font-size:12px; line-height:1.7; }
.auraf-align-status { color:var(--dsw-alias-label-secondary); font-size:11.5px; line-height:1.55; }
@media (max-width: 640px) { .auraf-align-layout { grid-template-columns:1fr; } .auraf-align-stages { grid-template-columns:repeat(3, minmax(0,1fr)); } }
@media (prefers-reduced-motion: reduce) { .auraf-align-drawer * { transition:none !important; animation:none !important; } }
`

    const AUTO_OPEN_TTL = 15000
    let lastActiveWorkspaceId = ''
    let activeAlignmentControls = 0
    let pendingAutoOpen = null

    function normalizeDirectory(value) {
      return typeof value === 'string'
        ? value.trim().replace(/\\+/g, '/').replace(/\/+$/g, '').toLowerCase()
        : ''
    }

    function resolveWorkspaceId(workspaces, sessionId, sessionSummary) {
      const items = Array.isArray(workspaces) ? workspaces : []
      const bySession = items.find((workspace) => Array.isArray(workspace?.sessionIds) && workspace.sessionIds.includes(sessionId))
      if (bySession) return String(bySession.workspaceId || bySession.id || '')
      // Real DSH SessionSummary has `cwd`, not workspaceId. Several workspaces
      // may share a folder, so only a unique match is safe.
      const cwd = normalizeDirectory(sessionSummary?.cwd)
      if (!cwd) return ''
      const matches = items.filter((workspace) => normalizeDirectory(workspace?.path) === cwd)
      return matches.length === 1 ? String(matches[0].workspaceId || matches[0].id || '') : ''
    }

    function shouldConsumeAutoOpen(pending, sessionId, mountedAt, now = Date.now()) {
      if (!pending || !Number.isFinite(pending.at)) return false
      const age = now - pending.at
      if (age < 0 || age > AUTO_OPEN_TTL) return false
      if (pending.sessionId) return String(pending.sessionId) === String(sessionId || '')
      return Number.isFinite(mountedAt) && mountedAt >= pending.at
    }

    async function requestAlignment(body, signal) {
      const response = await fetch(ROUTE, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(body),
        signal,
      })
      let data = null
      try { data = await response.json() } catch {}
      if (!response.ok) {
        throw new Error(typeof data?.error === 'string' && data.error ? data.error : `本地服务返回 ${response.status}`)
      }
      return data
    }

    function readStoredDrawerWidth() {
      try {
        const value = Number(window.localStorage?.getItem('auraf.alignment.drawerWidth'))
        return Number.isFinite(value) && value >= 380 ? Math.min(value, 1600) : 570
      } catch {
        return 570
      }
    }

    function errorText(error) {
      return error && typeof error.message === 'string' && error.message.trim() ? error.message : String(error || '未知错误')
    }

    function modelKeyFor(route) {
      return route?.provider && route?.model ? JSON.stringify([route.provider, route.model]) : ''
    }

    function parseModelKey(value) {
      if (typeof value !== 'string' || !value) return null
      try {
        const parsed = JSON.parse(value)
        if (Array.isArray(parsed) && parsed.length === 2
          && typeof parsed[0] === 'string' && parsed[0]
          && typeof parsed[1] === 'string' && parsed[1]) {
          return { provider: parsed[0], model: parsed[1] }
        }
      } catch {}
      return null
    }

    function findModelOption(groups, route) {
      if (!route || !Array.isArray(groups)) return null
      for (const group of groups) {
        if (group?.id !== route.provider) continue
        const model = group.models?.find((item) => item?.id === route.model)
        if (model) return { group, model }
      }
      return null
    }

    function modelLabel(route, groups) {
      if (!route?.provider || !route?.model) return ''
      const found = findModelOption(groups, route)
      if (!found) return `${route.model} · ${route.provider}`
      return `${found.model.name || route.model} · ${found.group.name || route.provider}`
    }

    function reasoningEffortsFor(groups, route) {
      return findModelOption(groups, route)?.model?.reasoning?.efforts ?? []
    }

    async function readSettingsResponse(response) {
      let payload = null
      try { payload = await response.json() } catch {}
      if (!response.ok) {
        throw new Error(typeof payload?.error === 'string' && payload.error ? payload.error : `本地服务返回 ${response.status}`)
      }
      if (!payload || typeof payload !== 'object') throw new Error('本地服务没有返回对齐设置')
      return payload
    }

    async function requestAlignmentSettings(signal) {
      const response = await fetch(SETTINGS_ROUTE, {
        method: 'GET', credentials: 'same-origin', cache: 'no-store', signal,
      })
      return readSettingsResponse(response)
    }

    async function saveAlignmentSettings(selection, signal) {
      const response = await fetch(SETTINGS_ROUTE, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(selection),
        signal,
      })
      return readSettingsResponse(response)
    }

    const SETTINGS_CSS = `
.auraf-term-settings { max-width: 760px; padding: 4px 0 28px; color: var(--dsw-alias-label-primary); }
.auraf-term-settings * { box-sizing: border-box; }
.auraf-term-settings-head { margin: 0 0 16px; padding: 0 0 16px; border-bottom: 1px solid var(--dsw-alias-border-l1); }
.auraf-term-settings-kicker { margin-bottom: 6px; color: var(--dsw-alias-brand-primary); font-size: 10px; font-weight: 700; letter-spacing: .18em; }
.auraf-term-settings-title { margin: 0; font-size: 26px; line-height: 1.2; font-weight: 700; }
.auraf-term-settings-lede { margin: 8px 0 0; color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 1.65; }
.auraf-term-settings-card { margin: 0 0 14px; padding: 18px; border: 1px solid var(--dsw-alias-border-l1); border-radius: var(--auraf-r-card, 12px); background: var(--dsw-alias-bg-layer-1); }
.auraf-term-settings-row { display: flex; flex-direction: column; gap: 7px; margin: 0 0 16px; }
.auraf-term-settings-label { font-size: 13px; font-weight: 600; }
.auraf-term-settings-hint { color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.65; }
.auraf-term-settings-select { width: min(100%, 460px); min-height: 38px; padding: 7px 10px; border: 1px solid var(--dsw-alias-border-l2); border-radius: var(--auraf-r-control, 8px); background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px; }
.auraf-term-settings-select:focus-visible, .auraf-term-settings-button:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.auraf-term-settings-select:disabled { opacity: .55; cursor: not-allowed; }
.auraf-term-settings-actions { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.auraf-term-settings-button { min-height: 36px; padding: 5px 15px; border: 1px solid var(--dsw-alias-border-l1); border-radius: var(--auraf-r-control, 8px); background: transparent; color: var(--dsw-alias-label-primary); font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; }
.auraf-term-settings-button:hover:not(:disabled) { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-brand-primary); }
.auraf-term-settings-button.primary { border-color: var(--dsw-alias-button-primary-fill); background: var(--dsw-alias-button-primary-fill); color: var(--auraf-on-accent, var(--dsw-alias-label-primary-inverted)); }
.auraf-term-settings-button:disabled { opacity: .48; cursor: not-allowed; }
.auraf-term-settings-status { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.65; }
.auraf-term-settings-alert { margin: 12px 0 0; padding: 11px 13px; border: 1px solid var(--dsw-alias-border-l1); border-left: 3px solid var(--dsw-alias-state-error-primary); border-radius: var(--auraf-r-control, 8px); background: var(--dsw-alias-bg-layer-3); color: var(--dsw-alias-label-primary); font-size: 12px; line-height: 1.65; }
.auraf-term-settings-effective { margin: 0 0 14px; padding: 11px 13px; border: 1px dashed var(--dsw-alias-border-l2); border-radius: var(--auraf-r-control, 8px); color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.65; }
.auraf-term-settings-effective strong { color: var(--dsw-alias-label-primary); font-weight: 600; }
`

    function AlignmentSettingsPage() {
      const [view, setView] = React.useState(null)
      const [loading, setLoading] = React.useState(true)
      const [saving, setSaving] = React.useState(false)
      const [error, setError] = React.useState('')
      const [notice, setNotice] = React.useState('')
      const [draft, setDraft] = React.useState({ modelKey: '', reasoningEffort: '' })
      const loadSequenceRef = React.useRef(0)

      async function load() {
        const sequence = ++loadSequenceRef.current
        setLoading(true)
        setError('')
        setNotice('')
        try {
          const next = await requestAlignmentSettings()
          if (sequence !== loadSequenceRef.current) return
          setView(next)
          setDraft({
            modelKey: modelKeyFor(next.saved?.model),
            reasoningEffort: next.saved?.reasoningEffort ?? '',
          })
        } catch (loadError) {
          if (sequence === loadSequenceRef.current) setError(errorText(loadError))
        } finally {
          if (sequence === loadSequenceRef.current) setLoading(false)
        }
      }

      React.useEffect(() => {
        void load()
        return () => { loadSequenceRef.current += 1 }
      }, [])

      const groups = view?.groups ?? []
      const defaultRoute = view?.default?.provider && view?.default?.model
        ? { provider: view.default.provider, model: view.default.model }
        : null
      const savedKey = modelKeyFor(view?.saved?.model)
      const savedEffort = view?.saved?.reasoningEffort ?? ''
      const dirty = draft.modelKey !== savedKey || draft.reasoningEffort !== savedEffort
      const selectedRoute = draft.modelKey ? parseModelKey(draft.modelKey) : defaultRoute
      const efforts = reasoningEffortsFor(groups, selectedRoute)
      const selectedMissing = Boolean(draft.modelKey) && !findModelOption(groups, selectedRoute)
      const effortMissing = Boolean(draft.reasoningEffort) && !efforts.some((item) => item.id === draft.reasoningEffort)
      const defaultEffort = defaultRoute ? view?.default?.reasoningEffort : undefined
      const effectiveLabel = view?.effective?.provider && view?.effective?.model
        ? `${modelLabel(view.effective, groups)} · 推理强度 ${view.effective.reasoningEffort ?? '模型默认'}`
        : '尚未选择可用模型'

      function changeModel(event) {
        const modelKey = event.target.value
        const route = modelKey ? parseModelKey(modelKey) : defaultRoute
        const allowed = reasoningEffortsFor(groups, route)
        let reasoningEffort = draft.reasoningEffort
        if (!modelKey) reasoningEffort = ''
        else if (reasoningEffort && !allowed.some((item) => item.id === reasoningEffort)) reasoningEffort = ''
        setDraft({ modelKey, reasoningEffort })
        setNotice('')
        setError('')
      }

      async function save(event) {
        event?.preventDefault?.()
        if (!view?.writable || saving || (!dirty && !view?.configError)) return
        setSaving(true)
        setError('')
        setNotice('')
        try {
          const result = await saveAlignmentSettings({
            model: parseModelKey(draft.modelKey),
            reasoningEffort: draft.reasoningEffort || null,
          })
          setView((previous) => previous ? {
            ...previous,
            saved: result.saved,
            default: result.default ?? previous.default,
            effective: result.effective ?? null,
            configError: null,
          } : previous)
          setDraft({
            modelKey: modelKeyFor(result.saved?.model),
            reasoningEffort: result.saved?.reasoningEffort ?? '',
          })
          setNotice('已保存；后续对齐请求会使用这里的模型与推理强度。')
        } catch (saveError) {
          setError(errorText(saveError))
        } finally {
          setSaving(false)
        }
      }

      const modelOptions = [
        h('option', { key: 'default', value: '' }, `跟随共享默认${defaultRoute ? ` · ${modelLabel(defaultRoute, groups)}` : '模型'}`),
      ]
      if (draft.modelKey && selectedMissing) {
        const missing = parseModelKey(draft.modelKey)
        modelOptions.push(h('option', { key: 'unavailable', value: draft.modelKey, disabled: true },
          `${missing ? `${missing.model} · ${missing.provider}` : draft.modelKey}（不可用）`))
      }
      for (const group of groups) {
        modelOptions.push(h('optgroup', { key: group.id, label: group.name || group.id },
          (group.models ?? []).map((model) => h('option', {
            key: `${group.id}/${model.id}`,
            value: modelKeyFor({ provider: group.id, model: model.id }),
          }, model.name || model.id))))
      }
      const effortOptions = [
        h('option', { key: 'default', value: '' },
          draft.modelKey ? '模型默认' : `跟随共享默认${defaultEffort ? ` · ${defaultEffort}` : ''}`),
      ]
      if (effortMissing) {
        effortOptions.push(h('option', { key: 'unavailable', value: draft.reasoningEffort, disabled: true },
          `${draft.reasoningEffort}（当前模型不可用）`))
      }
      for (const effort of efforts) {
        effortOptions.push(h('option', { key: effort.id, value: effort.id }, effort.name || effort.id))
      }

      return h('div', { className: 'auraf-term-settings', 'data-auraf-alignment-settings': '' },
        h('style', { 'data-auraf-alignment-settings-style': '' }, SETTINGS_CSS),
        h('header', { className: 'auraf-term-settings-head' },
          h('div', { className: 'auraf-term-settings-kicker' }, 'AURAFOLIO · 对齐'),
          h('h1', { className: 'auraf-term-settings-title' }, '对齐'),
          h('p', { className: 'auraf-term-settings-lede' },
            '为「对齐」单独选择模型和推理强度。默认跟随共享默认模型；这里的设置不改变主对话、当前会话或新建会话的默认模型。')),
        loading && !view
          ? h('p', { className: 'auraf-term-settings-status', role: 'status' }, '正在读取对齐模型设置…')
          : !view
            ? h('div', null,
                h('p', { className: 'auraf-term-settings-alert', role: 'alert' }, error || '无法读取对齐模型设置'),
                h('div', { className: 'auraf-term-settings-actions' },
                  h('button', { type: 'button', className: 'auraf-term-settings-button', onClick: () => { void load() } }, '重试')))
            : h('form', { className: 'auraf-term-settings-card', onSubmit: save },
                h('div', { className: 'auraf-term-settings-effective' }, h('strong', null, '当前生效：'), effectiveLabel),
                view.failures?.length
                  ? h('div', { className: 'auraf-term-settings-alert', role: 'status' },
                      h('div', null, '部分提供方或模型的目录读取失败，下拉列表可能不完整：'),
                      h('ul', null, view.failures.slice(0, 5).map((failure, index) => h('li', {
                        key: `${failure.provider}/${failure.model ?? ''}/${index}`,
                      }, `${failure.provider}${failure.model ? ` / ${failure.model}` : ''}：${failure.message}`))))
                  : null,
                view.configError
                  ? h('p', { className: 'auraf-term-settings-alert', role: 'alert' },
                      `已保存的对齐模型配置无效：${view.configError}。重新保存会清除无效字段。`)
                  : null,
                h('div', { className: 'auraf-term-settings-row' },
                  h('label', { className: 'auraf-term-settings-label', htmlFor: 'auraf-alignment-settings-model' }, '对齐模型'),
                  h('span', { className: 'auraf-term-settings-hint' },
                    '选择「跟随共享默认」时，对齐继续使用 DSH 的共享默认模型。模型列表来自本机当前可用的提供方目录。'),
                  h('select', {
                    id: 'auraf-alignment-settings-model', className: 'auraf-term-settings-select',
                    'data-auraf-alignment-model': '', value: draft.modelKey,
                    disabled: saving || !view.writable, onChange: changeModel,
                  }, modelOptions)),
                h('div', { className: 'auraf-term-settings-row' },
                  h('label', { className: 'auraf-term-settings-label', htmlFor: 'auraf-alignment-settings-reasoning' }, '推理强度'),
                  h('span', { className: 'auraf-term-settings-hint' },
                    draft.modelKey
                      ? '只作用于对齐。选择「模型默认」时使用该模型提供方的默认强度。'
                      : '未单独指定时跟随共享默认模型的推理强度；也可以只覆盖对齐的推理强度。'),
                  h('select', {
                    id: 'auraf-alignment-settings-reasoning', className: 'auraf-term-settings-select',
                    'data-auraf-alignment-reasoning': '', value: draft.reasoningEffort,
                    disabled: saving || !view.writable || (draft.modelKey && efforts.length === 0),
                    onChange: (event) => { setDraft((previous) => ({ ...previous, reasoningEffort: event.target.value })); setNotice(''); setError('') },
                  }, effortOptions)),
                view.writable
                  ? null
                  : h('p', { className: 'auraf-term-settings-status' }, '当前环境没有可用的配置编辑器，只能查看对齐模型设置。'),
                h('div', { className: 'auraf-term-settings-actions' },
                  h('button', {
                    type: 'submit', className: 'auraf-term-settings-button primary',
                    disabled: saving || !view.writable || (!dirty && !view.configError),
                    'data-auraf-alignment-save': '',
                  }, saving ? '正在保存…' : '保存'),
                  notice ? h('p', { className: 'auraf-term-settings-status', role: 'status' }, notice) : null),
                error ? h('p', { className: 'auraf-term-settings-alert', role: 'alert' }, error) : null))
    }


    function AlignmentControl(props) {
      const {
        sessionId,
        useInput,
        inputActions,
        useWorkspaces,
        useSessions,
        startSessionWithDraft,
      } = props
      const input = typeof useInput === 'function' ? useInput((state) => state || null) : null
      const wsItems = typeof useWorkspaces === 'function' ? useWorkspaces((state) => state?.items) || [] : []
      const sessionSummary = typeof useSessions === 'function' ? useSessions((state) => state?.byId?.[sessionId] || null) : null
      const workspaceId = resolveWorkspaceId(wsItems, sessionId, sessionSummary)
      const [open, setOpen] = React.useState(false)
      const [snapshot, setSnapshot] = React.useState(null)
      const [loading, setLoading] = React.useState(false)
      const [error, setError] = React.useState('')
      const [startDraft, setStartDraft] = React.useState('')
      const [selectedOptionIds, setSelectedOptionIds] = React.useState([])
      const [otherText, setOtherText] = React.useState('')
      const [finalDraft, setFinalDraft] = React.useState('')
      const [viewStage, setViewStage] = React.useState('')
      const [showAllSources, setShowAllSources] = React.useState(false)
      const [drawerWidth, setDrawerWidth] = React.useState(readStoredDrawerWidth)
      const [fullscreen, setFullscreen] = React.useState(false)
      const requestRef = React.useRef({ seq: 0, controller: null })
      const snapshotRef = React.useRef(null)
      const inputRef = React.useRef(input)
      const actionsRef = React.useRef(inputActions)
      const sessionRef = React.useRef(sessionId)
      const mountedAtRef = React.useRef(Date.now())
      snapshotRef.current = snapshot
      inputRef.current = input
      actionsRef.current = inputActions
      sessionRef.current = sessionId

      React.useEffect(() => {
        activeAlignmentControls += 1
        return () => {
          activeAlignmentControls = Math.max(0, activeAlignmentControls - 1)
        }
      }, [])

      function abortRequest() {
        const request = requestRef.current
        request.seq += 1
        if (request.controller) {
          try { request.controller.abort() } catch {}
          request.controller = null
        }
      }

      function stopRemote(snapshotValue) {
        const current = snapshotValue || snapshotRef.current
        if (!current || !current.alignmentId) return
        fetch(ROUTE, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ action: 'stop', alignmentId: current.alignmentId }),
          keepalive: true,
        }).catch(() => {})
      }

      function closeWithoutConfirm() {
        const current = snapshotRef.current
        abortRequest()
        stopRemote(current)
        setOpen(false)
        setSnapshot(null)
        setLoading(false)
        setError('')
        setSelectedOptionIds([])
        setOtherText('')
        setFinalDraft('')
        setViewStage('')
        setShowAllSources(false)
        setFullscreen(false)
      }

      function closeFlow() {
        const current = snapshotRef.current
        if (current && current.status === 'active' && !window.confirm('关闭将对齐抽屉并丢失本次未完成的领域图、问答与确认状态；已写入笔记的术语会保留。确定关闭吗？')) {
          return
        }
        closeWithoutConfirm()
      }

      function startAlignment(draft) {
        if (!workspaceId) {
          setOpen(true)
          setSnapshot(null)
          setError('无法确定当前会话所属的工作区，暂时不能开始对齐。')
          return
        }
        abortRequest()
        const seq = requestRef.current.seq
        const controller = new AbortController()
        requestRef.current.controller = controller
        setOpen(true)
        setSnapshot(null)
        setError('')
        setLoading(true)
        setStartDraft(typeof draft === 'string' ? draft : '')
        setSelectedOptionIds([])
        setOtherText('')
        setFinalDraft('')
        setViewStage('')
        setShowAllSources(false)
        const activeSessionId = sessionRef.current
        requestAlignment({
          action: 'start',
          workspaceId,
          draft: typeof draft === 'string' ? draft : '',
          ...(typeof activeSessionId === 'string' && activeSessionId ? { sessionId: activeSessionId } : {}),
        }, controller.signal).then((data) => {
          if (seq !== requestRef.current.seq) return
          requestRef.current.controller = null
          setSnapshot(data)
          setFinalDraft(data?.artifacts?.finalDraft || '')
        }).catch((failure) => {
          if (seq !== requestRef.current.seq || controller.signal.aborted) return
          requestRef.current.controller = null
          setError(errorText(failure))
        }).finally(() => {
          if (seq === requestRef.current.seq) setLoading(false)
        })
      }

      function openAlignment() {
        if (open || loading) return
        startAlignment(inputRef.current?.draft || '')
      }

      React.useEffect(() => {
        if (workspaceId) lastActiveWorkspaceId = String(workspaceId)
        if (!workspaceId) return undefined
        const consumePending = () => {
          if (open || loading) return
          if (!shouldConsumeAutoOpen(pendingAutoOpen, sessionId, mountedAtRef.current)) return
          pendingAutoOpen = null
          openAlignment()
        }
        consumePending()
        const onRequest = () => {
          consumePending()
        }
        if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
          window.addEventListener('auraf-align-open', onRequest)
          return () => window.removeEventListener('auraf-align-open', onRequest)
        }
        return undefined
      }, [workspaceId, sessionId, open, loading])

      function reply(body) {
        if (!snapshotRef.current || loading) return
        abortRequest()
        const seq = requestRef.current.seq
        const controller = new AbortController()
        requestRef.current.controller = controller
        setLoading(true)
        setError('')
        requestAlignment({
          action: 'reply',
          alignmentId: snapshotRef.current.alignmentId,
          questionId: snapshotRef.current.question.id,
          ...body,
        }, controller.signal).then((data) => {
          if (seq !== requestRef.current.seq) return
          requestRef.current.controller = null
          setSnapshot(data)
          setFinalDraft(data?.artifacts?.finalDraft || '')
          setSelectedOptionIds([])
          setOtherText('')
          setViewStage('')
          setShowAllSources(false)
        }).catch((failure) => {
          if (seq !== requestRef.current.seq || controller.signal.aborted) return
          requestRef.current.controller = null
          setError(errorText(failure))
        }).finally(() => {
          if (seq === requestRef.current.seq) setLoading(false)
        })
      }

      function submitChoice() {
        if (!snapshot?.question || loading) return
        const question = snapshot.question
        const other = otherText.trim()
        if (selectedOptionIds.length > 0) {
          if (question.multiple === true) {
            reply({ answerType: 'options', optionIds: selectedOptionIds, ...(other ? { otherText: other } : {}) })
          } else {
            reply({ answerType: 'option', optionId: selectedOptionIds[0], ...(other ? { otherText: other } : {}) })
          }
        } else if (other) {
          reply({ answerType: 'other', otherText: other })
        }
      }

      function toggleOption(optionId, multiple) {
        setSelectedOptionIds((current) => {
          if (!multiple) return [optionId]
          return current.includes(optionId) ? current.filter((id) => id !== optionId) : [...current, optionId]
        })
      }

      function beginResize(event) {
        if (fullscreen) return
        event.preventDefault?.()
        const startX = Number(event.clientX) || 0
        const startWidth = drawerWidth
        const move = (moveEvent) => {
          const viewport = typeof window !== 'undefined' && Number.isFinite(window.innerWidth) ? window.innerWidth : startWidth
          const next = Math.max(380, Math.min(Math.max(380, viewport - 24), startWidth + startX - (Number(moveEvent.clientX) || startX)))
          setDrawerWidth(next)
        }
        const stop = () => {
          window.removeEventListener('pointermove', move)
          window.removeEventListener('pointerup', stop)
        }
        window.addEventListener('pointermove', move)
        window.addEventListener('pointerup', stop)
      }

      React.useEffect(() => {
        try { window.localStorage?.setItem('auraf.alignment.drawerWidth', String(Math.round(drawerWidth))) } catch {}
      }, [drawerWidth])

      function fillFinalDraft() {
        const text = finalDraft.trim()
        if (!text) {
          setError('最终输入稿为空，无法填入输入框。')
          return
        }
        const currentInput = inputRef.current
        const hasContent = Boolean(currentInput && (
          (typeof currentInput.draft === 'string' && currentInput.draft.trim())
          || (currentInput.attachmentIds?.length ?? 0) > 0
          || (currentInput.occurrences?.length ?? 0) > 0
        ))
        if (hasContent && !window.confirm('当前输入框已有草稿、附件或引用。用最终输入稿替换文字并关闭对齐？附件会保留，引用芯片会被清除。')) return
        const actions = actionsRef.current
        if (!actions || typeof actions.setDraft !== 'function') {
          if (typeof startSessionWithDraft === 'function' && workspaceId) {
            try {
              startSessionWithDraft(workspaceId, text)
              closeWithoutConfirm()
              return
            } catch (failure) {
              setError(`无法新建会话并填入输入稿：${errorText(failure)}`)
              return
            }
          }
          setError('无法填入输入框：当前输入框不可用')
          return
        }
        try {
          actions.setDraft(text)
        } catch (failure) {
          setError(`无法填入输入框：${errorText(failure)}`)
          return
        }
        closeWithoutConfirm()
        const composer = document.querySelector('[data-composer-input][contenteditable="true"]')
          || document.querySelector('[data-composer-input]')
        if (composer && typeof composer.focus === 'function') composer.focus({ preventScroll: true })
      }

      React.useEffect(() => () => {
        abortRequest()
        stopRemote(snapshotRef.current)
      }, [])

      React.useEffect(() => {
        if (!open) return undefined
        const onKeyDown = (event) => {
          if (event.key === 'Escape' && !event.isComposing) {
            event.preventDefault()
            event.stopPropagation()
            closeFlow()
          }
        }
        document.addEventListener('keydown', onKeyDown, true)
        return () => document.removeEventListener('keydown', onKeyDown, true)
      }, [open, snapshot?.status, loading])

      const canOpen = Boolean(workspaceId) && !open
      const startDraftText = startDraft.trim()
      const trigger = h(Button, {
        variant: 'ghost',
        size: 'sm',
        disabled: !canOpen,
        'aria-label': canOpen ? '对齐' : open ? '对齐抽屉已打开' : '对齐，不可用：无法确定当前工作区',
        'aria-haspopup': 'dialog',
        title: canOpen ? '打开工作区对齐抽屉，读取当前会话与草稿作为起点' : open ? '对齐抽屉已打开' : '无法确定当前会话所属的工作区',
        'data-auraf-alignment-button': '',
        onClick: openAlignment,
        style: {
          gap: 6,
          padding: '0 9px',
          color: canOpen ? 'var(--auraf-accent-text, var(--dsw-alias-label-secondary))' : undefined,
          fontWeight: 500,
        },
      }, '对齐')

      if (!open) return trigger

      const current = snapshot
      const question = current?.question || null
      const domain = current?.artifacts?.domain
      const framework = current?.artifacts?.framework
      const confirmations = current?.artifacts?.confirmations || []
      const terms = current?.artifacts?.terms || []
      const notes = current?.artifacts?.notes || { termCount: 0 }
      const finalReady = current?.status === 'final' && Boolean(finalDraft)
      const viewedStage = viewStage || current?.stage || 'domain'
      const domainSources = []
      if (domain && Array.isArray(domain.facts)) {
        for (const fact of domain.facts) {
          for (const source of (fact.sources || [])) {
            if (source && (source.url || source.title)) domainSources.push(source)
          }
        }
      }
      const visibleDomainSources = showAllSources ? domainSources : domainSources.slice(0, 2)
      const stageHasArtifact = (viewedStage === 'domain' && Boolean(domain))
        || (viewedStage === 'terms' && (terms.length > 0 || notes.termCount > 0))
        || (viewedStage === 'reframe' && Boolean(framework))
        || (viewedStage === 'reverse' && confirmations.length > 0)
        || (viewedStage === 'finalize' && finalReady)

      const body = []
      if (error) {
        body.push(h('div', { className: 'auraf-align-alert', role: 'alert', key: 'error' }, error))
        if (!current && !loading) {
          body.push(h('div', { className: 'auraf-align-row', key: 'retry-row' },
            h('button', { type: 'button', className: 'auraf-align-btn', onClick: () => startAlignment(startDraft) }, '重试'),
          ))
        }
      }
      if (!current && loading) {
        body.push(h('div', { className: 'auraf-align-empty', key: 'loading' }, '模型正在测绘领域并检查公开事实…'))
      }
      if (current) {
        if (current.message) {
          body.push(h('div', { className: 'auraf-align-block', key: 'message' },
            h('h3', null, '当前进展'),
            h('p', null, current.message),
          ))
        }
        if (domain && viewedStage === 'domain') {
          const domainChildren = []
          if (domain.hypotheses?.length) {
            domainChildren.push(h('div', { key: 'hyp' }, h('p', null, '领域假设'), h('ul', null, domain.hypotheses.map((item, index) => h('li', { key: index }, item)))))
          }
          if (domain.dimensions?.length) {
            domainChildren.push(h('div', { key: 'dim' }, h('p', null, '影响决策的关键维度'), h('ul', null, domain.dimensions.map((item, index) => h('li', { key: index }, item)))))
          }
          if (domain.facts?.length) {
            domainChildren.push(h('div', { key: 'facts' }, h('p', null, '已核实的公开事实与来源'),
              domain.facts.map((fact, index) => h('div', { key: index },
                h('p', null, `${fact.status === 'verified' ? '已核实' : '未核实'}：${fact.text}`),
              )),
              domainSources.length
                ? h('div', { key: 'sources' },
                    visibleDomainSources.map((source, sourceIndex) => h('div', { className: 'auraf-align-source', key: sourceIndex },
                      source.url
                        ? h('a', { href: source.url, target: '_blank', rel: 'noreferrer', onClick: (event) => event.stopPropagation() }, source.title || source.url)
                        : h('span', null, source.title || '未命名来源'),
                      h('span', { className: 'tag' }, source.status || '外部来源'),
                    )),
                    domainSources.length > 2
                      ? h('button', {
                          type: 'button', className: 'auraf-align-btn', style: { marginTop: '6px' },
                          onClick: () => setShowAllSources((value) => !value),
                        }, showAllSources ? '收起依据' : `查看全部 ${domainSources.length} 条依据`)
                      : null,
                  )
                : null,
            ))
          }
          if (domain.unverified?.length) {
            domainChildren.push(h('div', { key: 'unverified' }, h('p', null, '尚未核实（不会伪装成用户偏好）'), h('ul', null, domain.unverified.map((item, index) => h('li', { key: index }, item)))))
          }
          if (domainChildren.length) body.push(h('div', { className: 'auraf-align-block', key: 'domain' }, h('h3', null, '领域测绘'), domainChildren))
        }
        if ((terms.length || notes.termCount > 0) && viewedStage === 'terms') {
          body.push(h('div', { className: 'auraf-align-block', key: 'terms' },
            h('h3', null, `术语已写入工作区笔记 · ${notes.termCount || terms.length} 条`),
            h('p', null, '术语是工作区笔记中的术语节点；可在笔记面板继续编辑。'),
            terms.length ? h('ul', { className: 'auraf-align-term-list' }, terms.map((term, index) => h('li', { key: index },
              h('b', null, term.canonicalName || '未命名术语'),
              h('span', null, term.definition || ''),
              h('code', null, term.status || ''),
            ))) : null,
          ))
        }
        if (framework && viewedStage === 'reframe') {
          body.push(h('div', { className: 'auraf-align-block', key: 'framework' },
            h('h3', null, '问题重构'),
            h('p', null, framework.recommended),
            framework.scope ? h('p', null, `范围：${framework.scope}`) : null,
            framework.alternatives?.length ? h('ul', null, framework.alternatives.map((item, index) => h('li', { key: index }, `其他可行框架：${item}`))) : null,
            framework.nonGoals?.length ? h('ul', null, framework.nonGoals.map((item, index) => h('li', { key: index }, `非目标：${item}`))) : null,
          ))
        }
        if (confirmations.length && viewedStage === 'reverse') {
          const labels = { confirmed: '已确认', assumed: '显式假设', pending: '待定' }
          body.push(h('div', { className: 'auraf-align-block', key: 'confirmations' },
            h('h3', null, '反向对齐 · 临时确认清单'),
            h('p', null, '每项区分已确认、显式假设与待定；推荐不等于用户决定。'),
            h('div', { className: 'auraf-align-layout' }, confirmations.map((item, index) => h('div', { key: index, className: 'auraf-align-confirm' + (item.state === 'pending' ? ' pending' : '') },
              h('span', null, `${item.label}：${item.value || '—'}`),
              h('span', { className: 'flag' }, labels[item.state] || '待定'),
            ))),
          ))
        }
        if (current && viewedStage !== current.stage && !stageHasArtifact) {
          body.push(h('div', { className: 'auraf-align-empty', key: 'stage-empty' }, '这个阶段目前还没有可查看的内容。'))
        }
        if (question) {
          const questionOptions = question.options || []
          const multiple = question.multiple === true
          body.push(h('div', { className: 'auraf-align-question', key: 'question' },
            h('h3', null, question.title),
            question.why ? h('p', { className: 'auraf-align-why' }, question.why) : null,
            h('p', { className: 'auraf-align-why' }, multiple ? '可多选；也可以直接填写自由文本。' : '单选；也可以直接填写自由文本。'),
            h('div', { role: multiple ? 'group' : 'radiogroup', 'aria-label': question.title },
              questionOptions.map((option) => h('label', { className: 'auraf-align-option', key: option.id },
                h('input', {
                  type: multiple ? 'checkbox' : 'radio',
                  name: `auraf-align-opt-${question.id}`,
                  checked: selectedOptionIds.includes(option.id),
                  disabled: loading,
                  onChange: () => toggleOption(option.id, multiple),
                }),
                h('span', null,
                  h('strong', null, option.label, option.recommended ? h('span', { className: 'auraf-align-rec' }, '推荐') : null),
                  option.detail ? h('span', null, option.detail) : null,
                ),
              )),
            ),
            h('input', {
              type: 'text',
              className: 'auraf-align-input',
              placeholder: '其他（自由文本）：可直接填写，或与上面的选项一起提交',
              'aria-label': '其他自由文本',
              value: otherText,
              disabled: loading,
              onChange: (event) => setOtherText(event.target.value),
            }),
            h('div', { className: 'auraf-align-row' },
              h('button', {
                type: 'button', className: 'auraf-align-btn primary',
                disabled: loading || (selectedOptionIds.length === 0 && !otherText.trim()),
                onClick: submitChoice,
              }, loading ? '正在处理…' : '提交这一答'),
            ),
          ))
        }
        if (loading) {
          body.push(h('div', { className: 'auraf-align-status', role: 'status', key: 'working' }, '模型正在推进当前阶段…'))
        } else if (!question && current.status !== 'final') {
          body.push(h('div', { className: 'auraf-align-block', key: 'stalled' },
            h('h3', null, '模型暂时没有给出下一个问题'),
            h('p', null, '可以点击「重新开始」用当前输入框草稿重新发起，或停止本次对齐。'),
          ))
        }
        if (finalReady) {
          body.push(h('div', { className: 'auraf-align-final', key: 'final' },
            h('h3', null, '最终输入稿'),
            h('textarea', {
              className: 'auraf-align-input',
              rows: 10,
              value: finalDraft,
              'aria-label': '最终输入稿',
              onChange: (event) => setFinalDraft(event.target.value),
            }),
            h('div', { className: 'auraf-align-row' },
              h('button', { type: 'button', className: 'auraf-align-btn primary', onClick: fillFinalDraft }, '填入输入框'),
            ),
            h('p', { className: 'auraf-align-sub', style: { marginTop: '7px' } }, '填入后关闭对齐抽屉；不会自动发送，仍由你在输入框里编辑和发送。'),
          ))
        }
      }

      const drawer = h(React.Fragment, null,
        h('style', { 'data-auraf-alignment-style': '' }, CSS),
        h('div', { className: 'auraf-align-backdrop', onClick: closeFlow, 'aria-hidden': 'true' }),
        h('aside', {
          className: 'auraf-align-drawer' + (fullscreen ? ' fullscreen' : ''),
          style: fullscreen ? undefined : {
            width: (typeof window !== 'undefined' && Number.isFinite(window.innerWidth)
              ? Math.min(drawerWidth, window.innerWidth)
              : drawerWidth) + 'px',
            maxWidth: '100vw',
          },
          role: 'dialog',
          'aria-modal': 'true',
          'aria-label': '对齐抽屉',
          'data-auraf-alignment-drawer': '',
          'data-status': current?.status || (loading ? 'loading' : 'idle'),
        },
          fullscreen ? null : h('div', {
            className: 'auraf-align-resizer',
            role: 'separator',
            'aria-orientation': 'vertical',
            'aria-label': '拖动调整对齐抽屉宽度',
            title: '拖动调整宽度',
            onPointerDown: beginResize,
          }),
          h('div', { className: 'auraf-align-head' },
            h('div', { className: 'auraf-align-kicker' }, '工作区 · ' + (workspaceId || '未确定') + ' · 临时对齐状态'),
            h('div', { className: 'auraf-align-title-row' },
              h('h2', { className: 'auraf-align-title' }, '对齐'),
              h('div', { className: 'auraf-align-row', style: { marginTop: 0 } },
                h('button', {
                  type: 'button', className: 'auraf-align-close',
                  'aria-label': fullscreen ? '退出全屏' : '全屏',
                  title: fullscreen ? '退出全屏' : '全屏',
                  onClick: () => setFullscreen((value) => !value),
                }, fullscreen ? '还原' : '全屏'),
                h('button', { type: 'button', className: 'auraf-align-close', onClick: closeFlow, 'aria-label': '关闭对齐抽屉' }, '关闭 ×'),
              ),
            ),
            h('p', { className: 'auraf-align-sub' }, '以打开时的输入框草稿（可为空）和当前会话最近对话为起点，模型驱动五阶段收敛；要更换起点请关闭后修改草稿再打开，或点「用空起点」。对齐过程只读取当前会话，不写入 DSH 会话历史；术语会写入工作区笔记。'),
            h('div', { className: 'auraf-align-origin' },
              h('span', {
                className: 'auraf-align-chip' + (startDraftText ? '' : ' empty'),
                title: startDraftText || '空草稿',
                'data-auraf-align-start': '1',
              }, startDraftText
                ? '起点草稿：' + (Array.from(startDraftText).length > 72 ? Array.from(startDraftText).slice(0, 72).join('') + '…' : startDraftText)
                : '起点：空草稿'),
              startDraftText
                ? h('button', {
                    type: 'button', className: 'auraf-align-link', 'data-auraf-align-empty-start': '1',
                    onClick: () => {
                      if (snapshotRef.current && snapshotRef.current.status === 'active'
                        && !window.confirm('改为空起点将重新开始对齐并丢弃当前未完成进度；已写入笔记的术语会保留。确定吗？')) return
                      startAlignment('')
                    },
                  }, '用空起点')
                : null,
              current?.sessionContext
                ? h('span', {
                    className: 'auraf-align-chip',
                    'data-auraf-align-session-context': '1',
                    title: '对齐只读取当前会话最近对话作为背景，不写入会话历史',
                  }, current.sessionContext.read === true
                    ? (current.sessionContext.messageCount > 0
                        ? `当前会话上下文：最近 ${current.sessionContext.messageCount} 条对话${current.sessionContext.truncated ? '（已截断）' : ''}`
                        : '当前会话上下文：暂无对话')
                    : '当前会话上下文：未读取')
                : null,
            ),
          ),
          h('div', { className: 'auraf-align-stages', role: 'list', 'aria-label': '对齐阶段状态' },
            (current?.stages || [
              { id: 'domain', label: '领域测绘', state: 'current' },
              { id: 'terms', label: '术语提炼', state: 'pending' },
              { id: 'reframe', label: '问题重构', state: 'pending' },
              { id: 'reverse', label: '反向对齐', state: 'pending' },
              { id: 'finalize', label: '成稿收敛', state: 'pending' },
            ]).map((stage, index) => h('button', {
              key: stage.id,
              type: 'button',
              className: 'auraf-align-stage ' + (stage.state || 'pending') + (viewedStage === stage.id ? ' viewing' : ''),
              role: 'listitem',
              'aria-pressed': viewedStage === stage.id ? 'true' : 'false',
              title: '查看这一阶段',
              onClick: () => setViewStage(stage.id),
            }, h('span', { className: 'num' }, String(index + 1).padStart(2, '0')), stage.label)),
          ),
          h('div', { className: 'auraf-align-scroll' }, body),
          h('div', { className: 'auraf-align-foot' },
            h('span', { className: 'hint' }, finalReady
              ? '成稿已可填入输入框；填入后仍由你编辑并自行发送。'
              : '阶段由模型推进；只有真正需要私有事实、偏好、授权或取舍时才提问。关闭会丢弃本次未完成进度。'),
            h('div', { className: 'auraf-align-row', style: { marginTop: 0 } },
              h('button', { type: 'button', className: 'auraf-align-btn', disabled: loading, onClick: () => startAlignment(inputRef.current?.draft || '') }, '重新开始'),
              h('button', { type: 'button', className: 'auraf-align-btn danger', disabled: loading && !current, onClick: closeFlow }, '停止对齐'),
            ),
          ),
        ),
      )

      return h(React.Fragment, null, trigger, ReactDOM.createPortal(drawer, document.body))
    }

    return {
      inject: ['slots', 'aurafolio', 'uiWorkspace'],
      apply(ctx) {
        const prefs = ctx.aurafolio?.prefs
        const uiWorkspace = ctx.uiWorkspace ?? (typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : undefined)
        function AlignmentControlGated(props) {
          const [prefsState, setPrefsState] = React.useState(() => (prefs && typeof prefs.get === 'function' ? prefs.get() : {}))
          React.useEffect(() => (
            prefs && typeof prefs.subscribe === 'function' ? prefs.subscribe(setPrefsState) : undefined
          ), [prefs])
          if (prefsState && prefsState.alignmentEnabled === false) return null
          return h(AlignmentControl, props)
        }
        ctx.slots.inject('conversation.input.left', () => ctx.slots.register({
          name: 'conversation.input.left',
          id: 'auraf-alignment',
          order: -4,
          inject: () => ({
            startSessionWithDraft: (workspaceId, text) => {
              if (!uiWorkspace || typeof uiWorkspace.startSession !== 'function') throw new Error('当前环境无法新建会话')
              uiWorkspace.startSession(workspaceId, { prompt: text, whenDraftExists: 'replace' })
            },
          }),
        }, AlignmentControlGated))
        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section',
          id: 'aurafolio-alignment',
          order: 44,
          label: () => '对齐',
        }, AlignmentSettingsPage))
        function AlignmentHeaderAction(ownerProps) {
          const [opening, setOpening] = React.useState(false)
          const openFromHeader = async () => {
            if (opening) return
            setOpening(true)
            const pending = { sessionId: '', at: Date.now() }
            pendingAutoOpen = pending
            setTimeout(() => {
              if (pendingAutoOpen === pending) pendingAutoOpen = null
            }, AUTO_OPEN_TTL + 1000)
            const fire = () => {
              try { window.dispatchEvent(new Event('auraf-align-open')) } catch {}
            }
            try {
              if (activeAlignmentControls > 0 && lastActiveWorkspaceId && typeof uiWorkspace?.openWorkspace === 'function') {
                let targeted = false
                await uiWorkspace.openWorkspace(lastActiveWorkspaceId, (sessionId) => {
                  targeted = true
                  pending.sessionId = String(sessionId)
                  pending.at = Date.now()
                })
                if (!targeted) {
                  if (pendingAutoOpen === pending) pendingAutoOpen = null
                  return
                }
                fire()
              } else if (typeof uiWorkspace?.startSession === 'function') {
                uiWorkspace.startSession(undefined, { whenDraftExists: 'keep' })
                setTimeout(fire, 250)
              } else {
                throw new Error('当前环境无法新建会话')
              }
            } catch (error) {
              if (pendingAutoOpen === pending) pendingAutoOpen = null
              try { window.alert?.(error instanceof Error ? error.message : String(error)) } catch {}
            } finally {
              setOpening(false)
            }
          }
          return h('button', {
            type: 'button',
            'aria-label': '对齐',
            title: '新建或打开空白会话，并开始对齐',
            'data-auraf-alignment-header': '1',
            disabled: Boolean(ownerProps?.busy) || opening,
            onClick: () => { void openFromHeader() },
            style: {
              width: '28px',
              height: '28px',
              flex: 'none',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '0',
              border: 'none',
              borderRadius: 'var(--auraf-r-control, 6px)',
              background: 'transparent',
              color: 'var(--dsw-alias-label-secondary)',
              cursor: 'pointer',
            },
          }, h('svg', {
            width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none',
            'aria-hidden': 'true', focusable: 'false',
          },
            h('circle', { cx: 8, cy: 8, r: 4.2, stroke: 'currentColor', strokeWidth: 1.3 }),
            h('path', {
              d: 'M8 1.5v2.6 M8 11.9v2.6 M1.5 8h2.6 M11.9 8h2.6',
              stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round',
            })))
        }
        let headerDispose = null
        let headerReady = false
        const alignmentEnabled = () => !prefs || typeof prefs.get !== 'function' || prefs.get().alignmentEnabled !== false
        function syncHeaderEntry() {
          if (!headerReady) return
          if (alignmentEnabled() && !headerDispose) {
            headerDispose = ctx.slots.register({
              name: 'sidebar.workspaces.header.action',
              id: 'auraf-alignment',
              order: 10,
              label: () => '对齐',
            }, AlignmentHeaderAction)
          } else if (!alignmentEnabled() && headerDispose) {
            try { headerDispose() } catch {}
            headerDispose = null
          }
        }
        ctx.slots.inject('sidebar.workspaces.header.action', () => {
          headerReady = true
          syncHeaderEntry()
          return () => {
            headerReady = false
            if (headerDispose) {
              try { headerDispose() } catch {}
              headerDispose = null
            }
          }
        })
        if (prefs && typeof prefs.subscribe === 'function') {
          ctx.effect(() => prefs.subscribe(syncHeaderEntry), 'aurafolio-alignment: feature switch')
        }
      },
      __test: {
        resolveWorkspaceId,
        shouldConsumeAutoOpen,
        requestAlignment,
        requestAlignmentSettings,
        saveAlignmentSettings,
        AlignmentControl,
        AlignmentSettingsPage,
      },
    }
  },
})
