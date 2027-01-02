/**
 * AuraFolio prefill — an optional hint row above the composer card.
 *
 * It reads only the previous assistant body text through the Host route and
 * shows two candidate next utterances as light text. The request starts as
 * soon as a turn finishes, independent of whether the user has already begun
 * typing; the rows are only visible while the composer is empty and idle.
 * Nothing is read or generated while the Folio setting is off; Up/Down in the
 * focused empty composer selects a candidate, and Tab or the up-arrow button
 * sends the selected candidate directly without leaving it in the draft.
 */
window.__ModuleLoader__.load({
  id: '@aurafolio/prefill',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const ROUTE = '/auraf-prefill'
    const SETTINGS_ROUTE = ROUTE + '/settings'

    const CSS = `
.auraf-prefill { box-sizing:border-box; display:flex; align-items:flex-start; gap:8px; width:calc(100% - var(--dsh-composer-side-clearance, 16px) - var(--dsh-composer-side-clearance, 16px)); max-width:var(--dsh-composer-card-max-width, 912px); margin:0 auto; padding:0 14px; color:var(--dsw-alias-label-secondary); font-size:12px; line-height:18px; min-width:0; }
.auraf-prefill-list { flex:1 1 auto; min-width:0; display:flex; flex-direction:column; gap:2px; }
.auraf-prefill-item { appearance:none; display:block; width:100%; margin:0; padding:1px 6px; border:0; border-left:2px solid transparent; border-radius:4px; background:transparent; color:var(--dsw-alias-label-secondary); font:inherit; font-size:12px; line-height:18px; text-align:left; overflow-wrap:anywhere; cursor:pointer; }
.auraf-prefill-item[data-selected="true"] { border-left-color:var(--dsw-alias-label-primary); background:var(--dsw-alias-bg-layer-1, transparent); color:var(--dsw-alias-label-primary); }
.auraf-prefill-item:hover { color:var(--dsw-alias-label-primary); }
.auraf-prefill-item:focus-visible, .auraf-prefill-send:focus-visible { outline:2px solid var(--dsw-alias-brand-primary); outline-offset:2px; }
.auraf-prefill-send { appearance:none; flex:0 0 auto; width:24px; height:24px; padding:0; margin-top:1px; border:1px solid var(--dsw-alias-border-l1); border-radius:50%; background:transparent; color:var(--dsw-alias-label-secondary); font:inherit; font-size:13px; line-height:1; cursor:pointer; }
.auraf-prefill-send:hover { border-color:var(--dsw-alias-label-primary); color:var(--dsw-alias-label-primary); }
@media (max-width: 560px) { .auraf-prefill { padding:0 8px; } }
`

    function inputAllowsSuggestion(input) {
      if (!input || input.phase !== 'plain' || input.claim) return false
      if (typeof input.draft === 'string' && input.draft.trim()) return false
      if ((input.attachmentIds?.length ?? 0) > 0) return false
      if ((input.occurrences?.length ?? 0) > 0) return false
      return true
    }

    async function requestPrefill(sessionId, signal) {
      const response = await fetch(ROUTE, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ sessionId }),
        signal,
      })
      if (!response.ok) {
        let detail = ''
        try {
          const value = await response.json()
          if (typeof value?.error === 'string') detail = value.error
        } catch {}
        throw new Error(detail || `本地服务返回 ${response.status}`)
      }
      const value = await response.json()
      const suggestions = Array.isArray(value?.suggestions)
        ? value.suggestions
          .filter((item) => typeof item === 'string' && item.trim())
          .map((item) => item.trim())
          .slice(0, 2)
        : []
      return {
        suggestions: suggestions.length > 0 ? suggestions : null,
        turnKey: typeof value?.turnKey === 'string' ? value.turnKey : null,
      }
    }

    function errorText(error) {
      return error instanceof Error ? error.message : String(error)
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
      if (!payload || typeof payload !== 'object') throw new Error('本地服务没有返回预填设置')
      return payload
    }

    async function requestPrefillSettings(signal) {
      const response = await fetch(SETTINGS_ROUTE, {
        method: 'GET', credentials: 'same-origin', cache: 'no-store', signal,
      })
      return readSettingsResponse(response)
    }

    async function savePrefillSettings(selection, signal) {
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

    function PrefillSettingsPage() {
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
          const next = await requestPrefillSettings()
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
          const result = await savePrefillSettings({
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
          setNotice('已保存；后续预填请求会使用这里的模型与推理强度。')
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

      return h('div', { className: 'auraf-term-settings', 'data-auraf-prefill-settings': '' },
        h('style', { 'data-auraf-prefill-settings-style': '' }, SETTINGS_CSS),
        h('header', { className: 'auraf-term-settings-head' },
          h('div', { className: 'auraf-term-settings-kicker' }, 'AURAFOLIO · 预填'),
          h('h1', { className: 'auraf-term-settings-title' }, '预填'),
          h('p', { className: 'auraf-term-settings-lede' },
            '为「预填」单独选择模型和推理强度。默认跟随共享默认模型；这里的设置不改变主对话、当前会话或新建会话的默认模型。')),
        loading && !view
          ? h('p', { className: 'auraf-term-settings-status', role: 'status' }, '正在读取预填模型设置…')
          : !view
            ? h('div', null,
                h('p', { className: 'auraf-term-settings-alert', role: 'alert' }, error || '无法读取预填模型设置'),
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
                      `已保存的预填模型配置无效：${view.configError}。重新保存会清除无效字段。`)
                  : null,
                h('div', { className: 'auraf-term-settings-row' },
                  h('label', { className: 'auraf-term-settings-label', htmlFor: 'auraf-prefill-settings-model' }, '预填模型'),
                  h('span', { className: 'auraf-term-settings-hint' },
                    '选择「跟随共享默认」时，预填继续使用 DSH 的共享默认模型。模型列表来自本机当前可用的提供方目录。'),
                  h('select', {
                    id: 'auraf-prefill-settings-model', className: 'auraf-term-settings-select',
                    'data-auraf-prefill-model': '', value: draft.modelKey,
                    disabled: saving || !view.writable, onChange: changeModel,
                  }, modelOptions)),
                h('div', { className: 'auraf-term-settings-row' },
                  h('label', { className: 'auraf-term-settings-label', htmlFor: 'auraf-prefill-settings-reasoning' }, '推理强度'),
                  h('span', { className: 'auraf-term-settings-hint' },
                    draft.modelKey
                      ? '只作用于预填。选择「模型默认」时使用该模型提供方的默认强度。'
                      : '未单独指定时跟随共享默认模型的推理强度；也可以只覆盖预填的推理强度。'),
                  h('select', {
                    id: 'auraf-prefill-settings-reasoning', className: 'auraf-term-settings-select',
                    'data-auraf-prefill-reasoning': '', value: draft.reasoningEffort,
                    disabled: saving || !view.writable || (draft.modelKey && efforts.length === 0),
                    onChange: (event) => { setDraft((previous) => ({ ...previous, reasoningEffort: event.target.value })); setNotice(''); setError('') },
                  }, effortOptions)),
                view.writable
                  ? null
                  : h('p', { className: 'auraf-term-settings-status' }, '当前环境没有可用的配置编辑器，只能查看预填模型设置。'),
                h('div', { className: 'auraf-term-settings-actions' },
                  h('button', {
                    type: 'submit', className: 'auraf-term-settings-button primary',
                    disabled: saving || !view.writable || (!dirty && !view.configError),
                    'data-auraf-prefill-save': '',
                  }, saving ? '正在保存…' : '保存'),
                  notice ? h('p', { className: 'auraf-term-settings-status', role: 'status' }, notice) : null),
                error ? h('p', { className: 'auraf-term-settings-alert', role: 'alert' }, error) : null))
    }

    function PrefillDock(props) {
      const { prefs, sessionId, useSession, useInput, inputActions } = props
      const [prefsState, setPrefsState] = React.useState(() => prefs.get())
      React.useEffect(() => prefs.subscribe(setPrefsState), [prefs])
      const enabled = prefsState.prefillEnabled !== false
      const session = typeof useSession === 'function' ? useSession((state) => state || null) : null
      const input = typeof useInput === 'function' ? useInput((state) => state || null) : null
      const [view, setView] = React.useState({ suggestions: null, turnKey: null, loading: false, selectedIndex: 0 })
      const requestRef = React.useRef({ seq: 0, controller: null, attempted: '' })
      const sendingRef = React.useRef(false)

      const emptyDraft = inputAllowsSuggestion(input)
      const noPendingSubmissions = (session?.pendingSubmissions?.length ?? 0) === 0
      const sessionReady = Boolean(sessionId)
        && Boolean(session)
        && session.openState === 'open'
        && session.running === false
        && session.blank !== true
        && session.awaitingFirstTurn !== true
        && noPendingSubmissions

      React.useEffect(() => {
        const request = requestRef.current
        request.seq += 1
        if (request.controller) {
          try { request.controller.abort() } catch {}
          request.controller = null
        }
        request.attempted = ''
        sendingRef.current = false
        setView((current) => (
          current.suggestions === null && current.turnKey === null && current.loading === false && current.selectedIndex === 0
            ? current
            : { suggestions: null, turnKey: null, loading: false, selectedIndex: 0 }
        ))
      }, [enabled, sessionId, session?.running, session?.openState, session?.pendingSubmissions?.length])

      React.useEffect(() => {
        if (!enabled || !sessionReady) return undefined
        if (view.suggestions || view.loading) return undefined
        const request = requestRef.current
        if (request.attempted === sessionId) return undefined
        request.attempted = sessionId
        sendingRef.current = false
        const seq = ++request.seq
        const controller = new AbortController()
        request.controller = controller
        setView((current) => ({ ...current, loading: true }))
        requestPrefill(sessionId, controller.signal).then((result) => {
          if (seq !== requestRef.current.seq) return
          requestRef.current.controller = null
          setView({ suggestions: result.suggestions, turnKey: result.turnKey, loading: false, selectedIndex: 0 })
        }).catch(() => {
          if (seq !== requestRef.current.seq || controller.signal.aborted) return
          requestRef.current.controller = null
          setView((current) => ({ ...current, loading: false }))
        })
        return undefined
      }, [enabled, sessionReady, sessionId, view.suggestions, view.loading])

      React.useEffect(() => () => {
        const request = requestRef.current
        request.seq += 1
        if (request.controller) {
          try { request.controller.abort() } catch {}
          request.controller = null
        }
      }, [])

      function sendSuggestion() {
        const suggestion = Array.isArray(view.suggestions) ? view.suggestions[view.selectedIndex] : null
        if (!suggestion || !enabled || !sessionReady || !emptyDraft || sendingRef.current) return
        if (!inputActions || typeof inputActions.setDraft !== 'function' || typeof inputActions.submit !== 'function') return
        sendingRef.current = true
        try {
          inputActions.setDraft(suggestion)
          inputActions.submit()
        } catch {
          sendingRef.current = false
          try { inputActions.setDraft('') } catch {}
          return
        }
        setView({ suggestions: null, turnKey: null, loading: false, selectedIndex: 0 })
      }

      React.useEffect(() => {
        if (!enabled || !sessionReady || !emptyDraft || !Array.isArray(view.suggestions)
          || view.suggestions.length === 0 || session?.running) return undefined
        const doc = globalThis.document
        if (!doc || typeof doc.addEventListener !== 'function') return undefined
        function onKeyDown(event) {
          if (event.ctrlKey || event.altKey || event.metaKey || event.isComposing || event.keyCode === 229) return
          const target = event.target
          if (!target || typeof target.closest !== 'function' || !target.closest('[data-composer-input]')) return
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            if (event.shiftKey || view.suggestions.length < 2) return
            event.preventDefault?.()
            // The host composer also listens for ArrowUp to recall its message
            // history. It still handles that key after preventDefault, so keep
            // the handled arrow event from reaching the composer at all.
            event.stopPropagation?.()
            setView((current) => {
              if (!Array.isArray(current.suggestions) || current.suggestions.length < 2) return current
              const delta = event.key === 'ArrowDown' ? 1 : -1
              const next = Math.min(current.suggestions.length - 1, Math.max(0, current.selectedIndex + delta))
              return next === current.selectedIndex ? current : { ...current, selectedIndex: next }
            })
            return
          }
          if (event.key === 'Tab' && !event.shiftKey) {
            event.preventDefault?.()
            event.stopPropagation?.()
            sendSuggestion()
          }
        }
        doc.addEventListener('keydown', onKeyDown, true)
        return () => { doc.removeEventListener('keydown', onKeyDown, true) }
      }, [enabled, sessionReady, emptyDraft, view.suggestions, view.selectedIndex, sessionId, session?.running, inputActions])

      if (!enabled || !sessionReady || !emptyDraft || !Array.isArray(view.suggestions) || view.suggestions.length === 0) return null
      const selectedIndex = Math.min(view.selectedIndex, view.suggestions.length - 1)

      return h('div', {
        className: 'auraf-prefill',
        'data-auraf-prefill': '',
        role: 'group',
        'aria-label': '预填建议',
      },
        h('style', { 'data-auraf-prefill-style': '' }, CSS),
        h('div', { className: 'auraf-prefill-list' },
          view.suggestions.map((suggestion, index) => h('button', {
            key: index,
            type: 'button',
            className: 'auraf-prefill-item',
            'data-auraf-prefill-item': index,
            'data-selected': index === selectedIndex ? 'true' : 'false',
            'aria-pressed': index === selectedIndex,
            tabIndex: -1,
            title: '点击选择这条预填建议，按 Tab 发送',
            onMouseDown: (event) => event.preventDefault?.(),
            onClick: () => setView((current) => (
              Array.isArray(current.suggestions) && current.suggestions[index] !== undefined
                ? { ...current, selectedIndex: index }
                : current
            )),
          }, suggestion))),
        h('button', {
          type: 'button',
          className: 'auraf-prefill-send',
          'data-auraf-prefill-send': '',
          'aria-label': '发送选中的预填建议',
          title: '发送选中的预填建议（Tab）',
          tabIndex: -1,
          onMouseDown: (event) => event.preventDefault?.(),
          onClick: sendSuggestion,
        }, '↑'),
      )
    }

    return {
      inject: ['slots', 'aurafolio'],
      apply(ctx) {
        const prefs = ctx.aurafolio?.prefs
        if (prefs) {
          ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
            name: 'conversation.input.dock',
            id: 'auraf-prefill',
            order: 30,
            label: () => '预填',
            inject: () => ({ prefs }),
          }, PrefillDock))
        }
        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section',
          id: 'aurafolio-prefill',
          order: 43,
          label: () => '预填',
        }, PrefillSettingsPage))
      },
      __test: {
        inputAllowsSuggestion,
        requestPrefill,
        PrefillDock,
        PrefillSettingsPage,
        requestPrefillSettings,
        savePrefillSettings,
      },
    }
  },
})
