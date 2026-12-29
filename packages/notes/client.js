/**
 * AuraFolio workspace notes panel.
 *
 * One workspace-level panel with a note list, tree outline, simple mind-map
 * canvas, node/term/source detail editor and a term table. View state (folded
 * nodes, selected note/node) stays in browser storage and is never saved into
 * the note's content model.
 */
window.__ModuleLoader__.load({
  id: '@aurafolio/notes',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const ROUTE = '/auraf-notes'
    const PANEL_ID = 'auraf-notes'
    const VIEW_PREFIX = 'auraf.notes.view.'
    const WS_PREFIX = 'auraf.notes.workspace'

    const CSS = `
.auraf-notes { box-sizing:border-box; min-height:100%; display:flex; flex-direction:column; color:var(--dsw-alias-label-primary); background:var(--dsw-alias-bg-base); }
.auraf-notes *, .auraf-notes *::before, .auraf-notes *::after { box-sizing:border-box; }
.auraf-notes-top { display:flex; align-items:flex-start; justify-content:space-between; gap:14px; flex-wrap:wrap; padding:14px 18px 11px; border-bottom:1px solid var(--dsw-alias-border-l2); background:var(--dsw-alias-bg-layer-1); }
.auraf-notes-kicker { color:var(--auraf-accent-text, var(--dsw-alias-brand-primary)); font:700 10px/1.5 ui-monospace,Consolas,monospace; letter-spacing:.1em; text-transform:uppercase; }
.auraf-notes-title { margin:0; font-family:var(--auraf-heading-font, "Bahnschrift", "Microsoft YaHei UI", sans-serif); font-size:28px; line-height:1.05; font-weight:700; letter-spacing:.01em; }
.auraf-notes-sub { margin:5px 0 0; color:var(--dsw-alias-label-secondary); font-size:11.5px; }
.auraf-notes-actions { display:flex; align-items:center; gap:6px; flex-wrap:wrap; }
.auraf-notes-btn { min-height:30px; padding:4px 10px; border:1px solid var(--dsw-alias-border-l2); border-radius:var(--auraf-r-control, 6px); background:transparent; color:var(--dsw-alias-label-primary); font:inherit; font-size:12px; cursor:pointer; }
.auraf-notes-btn:hover:not(:disabled) { border-color:var(--auraf-accent, var(--dsw-alias-brand-primary)); color:var(--auraf-accent-text, var(--auraf-accent, var(--dsw-alias-brand-primary))); }
.auraf-notes-btn.primary { border-color:var(--auraf-accent, var(--dsw-alias-brand-primary)); color:var(--auraf-accent-text, var(--auraf-accent, var(--dsw-alias-brand-primary))); font-weight:600; }
.auraf-notes-btn.danger:hover:not(:disabled) { border-color:var(--dsw-alias-state-error-primary, #b2271d); color:var(--dsw-alias-state-error-primary, #b2271d); }
.auraf-notes-btn:disabled { opacity:.45; cursor:not-allowed; }
.auraf-notes-btn:focus-visible, .auraf-notes-select:focus-visible, .auraf-notes-input:focus-visible, .auraf-notes-tab:focus-visible { outline:2px solid var(--auraf-focus, var(--auraf-accent, var(--dsw-alias-brand-primary))); outline-offset:2px; }
.auraf-notes-select, .auraf-notes-input { width:100%; min-height:30px; padding:5px 7px; border:1px solid var(--dsw-alias-border-l2); border-radius:var(--auraf-r-control, 6px); background:var(--dsw-alias-bg-base); color:var(--dsw-alias-label-primary); font:inherit; font-size:12px; }
textarea.auraf-notes-input { resize:vertical; line-height:1.55; }
.auraf-notes-select { width:auto; max-width:100%; }
.auraf-notes-status { flex-basis:100%; color:var(--dsw-alias-label-secondary); font-size:11.5px; }
.auraf-notes-status.error { color:var(--dsw-alias-state-error-primary, #b2271d); }
.auraf-notes-tabs { display:flex; border-bottom:1px solid var(--dsw-alias-border-l1); padding:0 18px; background:var(--dsw-alias-bg-base); }
.auraf-notes-tab { padding:9px 12px; border:0; border-bottom:2px solid transparent; background:transparent; color:var(--dsw-alias-label-secondary); font:inherit; font-size:12px; cursor:pointer; }
.auraf-notes-tab[aria-selected="true"] { color:var(--dsw-alias-label-primary); border-bottom-color:var(--auraf-accent, var(--dsw-alias-brand-primary)); }
.auraf-notes-grid { flex:1; min-height:0; display:grid; grid-template-columns:206px 170px minmax(0,1fr) 318px; }
.auraf-notes-col { min-width:0; padding:10px; border-right:1px solid var(--dsw-alias-border-l1); overflow:auto; }
.auraf-notes-col:last-child { border-right:0; }
.auraf-notes-col h2 { margin:0 0 7px; color:var(--auraf-accent-text, var(--dsw-alias-brand-primary)); font:700 10px/1.5 ui-monospace,Consolas,monospace; letter-spacing:.08em; text-transform:uppercase; }
.auraf-notes-note-row { display:flex; align-items:center; justify-content:space-between; gap:6px; width:100%; text-align:left; padding:7px 8px; margin-bottom:4px; border:1px solid transparent; border-left:3px solid transparent; border-radius:var(--auraf-r-control, 6px); background:transparent; color:var(--dsw-alias-label-secondary); font:inherit; font-size:12px; cursor:pointer; }
.auraf-notes-note-row:hover { background:var(--dsw-alias-bg-layer-2); color:var(--dsw-alias-label-primary); }
.auraf-notes-note-row.active { background:var(--dsw-alias-bg-layer-2); border-color:var(--dsw-alias-border-l1); border-left-color:var(--auraf-accent, var(--dsw-alias-brand-primary)); color:var(--dsw-alias-label-primary); }
.auraf-notes-note-row small { flex:none; color:var(--dsw-alias-label-tertiary); font:10px/1.4 ui-monospace,Consolas,monospace; }
.auraf-notes-outline { list-style:none; margin:0; padding:0; font-size:12px; }
.auraf-notes-outline ul { list-style:none; margin:0; padding-left:14px; border-left:1px solid var(--dsw-alias-border-l1); }
.auraf-notes-outline li { margin:1px 0; }
.auraf-notes-outline-row { display:flex; align-items:center; gap:4px; }
.auraf-notes-outline-row > button:first-child { flex:1; min-width:0; display:flex; align-items:center; gap:4px; padding:4px 3px; border:0; border-radius:var(--auraf-r-control, 5px); background:transparent; color:var(--dsw-alias-label-secondary); text-align:left; font:inherit; font-size:11.5px; cursor:pointer; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.auraf-notes-outline-row > button:first-child:hover { background:var(--dsw-alias-bg-layer-2); color:var(--dsw-alias-label-primary); }
.auraf-notes-outline-row > button:first-child[aria-current="true"] { background:var(--dsw-alias-bg-layer-2); color:var(--dsw-alias-label-primary); }
.auraf-notes-twist { flex:none; width:16px; height:20px; border:0; background:transparent; color:var(--dsw-alias-label-tertiary); font:10px/1 ui-monospace,Consolas,monospace; cursor:pointer; }
.auraf-notes-dot { flex:none; width:6px; height:6px; background:var(--dsw-alias-border-l3); }
.auraf-notes-dot.term { background:var(--auraf-accent, var(--dsw-alias-brand-primary)); }
.auraf-notes-dot.claim { background:var(--dsw-alias-state-warning-primary, #b69a62); }
.auraf-notes-canvas-wrap { min-width:0; min-height:420px; overflow:auto; border-right:1px solid var(--dsw-alias-border-l1); background:var(--dsw-alias-bg-layer-1); }
.auraf-notes-canvas { position:relative; }
.auraf-notes-canvas svg { position:absolute; inset:0; width:100%; height:100%; pointer-events:none; }
.auraf-notes-canvas svg path { fill:none; stroke:var(--dsw-alias-border-l3); stroke-width:1.5; }
.auraf-notes-canvas svg path.relation { stroke:var(--auraf-accent, var(--dsw-alias-brand-primary)); stroke-dasharray:4 4; }
.auraf-notes-node { position:absolute; width:166px; min-height:42px; padding:6px 8px; border:1px solid var(--dsw-alias-border-l2); border-left:3px solid var(--dsw-alias-border-l3); border-radius:var(--auraf-r-control, 6px); background:var(--dsw-alias-bg-base); color:var(--dsw-alias-label-primary); text-align:left; font:inherit; font-size:11.5px; line-height:1.4; cursor:pointer; overflow:hidden; }
.auraf-notes-node:hover { border-color:var(--auraf-accent, var(--dsw-alias-brand-primary)); }
.auraf-notes-node.selected { outline:2px solid var(--auraf-accent, var(--dsw-alias-brand-primary)); outline-offset:2px; }
.auraf-notes-node.term { border-left-color:var(--auraf-accent, var(--dsw-alias-brand-primary)); }
.auraf-notes-node-kind { display:block; margin-bottom:1px; color:var(--dsw-alias-label-tertiary); font:700 8.5px/1.4 ui-monospace,Consolas,monospace; letter-spacing:.06em; text-transform:uppercase; }
.auraf-notes-node.term .auraf-notes-node-kind { color:var(--auraf-accent-text, var(--dsw-alias-brand-primary)); }
.auraf-notes-node-title { display:block; overflow-wrap:anywhere; }
.auraf-notes-node-fold { position:absolute; right:3px; bottom:3px; width:16px; height:16px; padding:0; border:1px solid var(--dsw-alias-border-l2); border-radius:3px; background:var(--dsw-alias-bg-layer-1); color:var(--dsw-alias-label-secondary); font:700 10px/1 ui-monospace,Consolas,monospace; cursor:pointer; }
.auraf-notes-detail { padding:10px 12px; overflow:auto; }
.auraf-notes-detail h2 { margin:0 0 8px; }
.auraf-notes-field { margin:0 0 9px; }
.auraf-notes-field > label, .auraf-notes-field > span.auraf-notes-label { display:block; margin-bottom:3px; color:var(--dsw-alias-label-secondary); font:700 9.5px/1.5 ui-monospace,Consolas,monospace; letter-spacing:.05em; text-transform:uppercase; }
.auraf-notes-hint { margin:4px 0 0; color:var(--dsw-alias-label-tertiary); font-size:11px; line-height:1.55; }
.auraf-notes-search { margin:7px 0 9px; max-height:220px; overflow:auto; }
.auraf-notes-outline-row.drop-before { box-shadow:inset 0 2px 0 var(--auraf-accent, var(--dsw-alias-brand-primary)); }
.auraf-notes-outline-row.drop-after { box-shadow:inset 0 -2px 0 var(--auraf-accent, var(--dsw-alias-brand-primary)); }
.auraf-notes-outline-row.drop-child { background:var(--auraf-accent-soft, var(--dsw-alias-bg-layer-2)); }
.auraf-notes-outline-row.dragging, .auraf-notes-node.dragging { opacity:.55; }
.auraf-notes-node.drop-child { outline:2px dashed var(--auraf-accent, var(--dsw-alias-brand-primary)); outline-offset:2px; }
.auraf-notes-menu { position:fixed; z-index:80; min-width:176px; padding:4px; border:1px solid var(--dsw-alias-border-l2); border-radius:var(--auraf-r-control, 6px); background:var(--dsw-alias-bg-layer-1); color:var(--dsw-alias-label-primary); box-shadow:0 10px 28px rgba(0,0,0,.28); display:flex; flex-direction:column; }
.auraf-notes-menu button { text-align:left; padding:6px 8px; border:0; border-radius:4px; background:transparent; color:inherit; font:inherit; font-size:12px; cursor:pointer; }
.auraf-notes-menu button:hover:not(:disabled) { background:var(--dsw-alias-bg-layer-2); }
.auraf-notes-menu button:disabled { opacity:.4; cursor:not-allowed; }
.auraf-notes-menu button.danger { color:var(--dsw-alias-state-error-primary, #b2271d); }
.auraf-notes-menu .sep { height:1px; margin:3px 0; background:var(--dsw-alias-border-l1); }
.auraf-notes-source { margin:0 0 7px; padding:8px; border:1px solid var(--dsw-alias-border-l1); border-left:2px solid var(--auraf-accent, var(--dsw-alias-brand-primary)); border-radius:var(--auraf-r-control, 5px); background:var(--dsw-alias-bg-layer-1); }
.auraf-notes-source .auraf-notes-field { margin-bottom:5px; }
.auraf-notes-source-head { display:flex; align-items:center; justify-content:space-between; gap:6px; margin-bottom:4px; color:var(--dsw-alias-label-secondary); font-size:11px; }
.auraf-notes-relation { display:flex; align-items:center; justify-content:space-between; gap:6px; padding:5px 6px; margin-bottom:4px; border:1px solid var(--dsw-alias-border-l1); border-radius:var(--auraf-r-control, 5px); font-size:11px; }
.auraf-notes-relation span { min-width:0; overflow-wrap:anywhere; }
.auraf-notes-row { display:flex; gap:6px; align-items:center; flex-wrap:wrap; }
.auraf-notes-row > .auraf-notes-select { flex:1; min-width:0; }
.auraf-notes-empty { padding:24px 14px; color:var(--dsw-alias-label-secondary); font-size:12px; line-height:1.7; }
.auraf-notes-term-table { width:100%; border-collapse:collapse; font-size:11.5px; }
.auraf-notes-term-table th, .auraf-notes-term-table td { padding:7px 8px; border-bottom:1px solid var(--dsw-alias-border-l1); text-align:left; vertical-align:top; }
.auraf-notes-term-table th { color:var(--auraf-accent-text, var(--dsw-alias-brand-primary)); font:700 9.5px/1.4 ui-monospace,Consolas,monospace; letter-spacing:.05em; text-transform:uppercase; }
.auraf-notes-term-table tr { cursor:pointer; }
.auraf-notes-term-table tbody tr:hover { background:var(--dsw-alias-bg-layer-2); }
.auraf-notes-terms { padding:12px 16px 24px; overflow:auto; }
.auraf-notes-terms .auraf-notes-field { max-width:900px; }
@media (max-width: 1100px) { .auraf-notes-grid { grid-template-columns:190px 160px minmax(0,1fr); } .auraf-notes-detail { grid-column:1 / -1; border-top:1px solid var(--dsw-alias-border-l1); } }
@media (max-width: 760px) { .auraf-notes-grid { grid-template-columns:1fr; } .auraf-notes-col { border-right:0; border-bottom:1px solid var(--dsw-alias-border-l1); } .auraf-notes-canvas-wrap { min-height:360px; } .auraf-notes-term-table { display:block; overflow-x:auto; } }
@media (prefers-reduced-motion: reduce) { .auraf-notes * { transition:none !important; animation:none !important; } }
`

    function requestJson(url, options) {
      return fetch(url, { credentials: 'same-origin', ...options }).then(async (response) => {
        let data = null
        try { data = await response.json() } catch {}
        if (!response.ok) {
          const message = typeof data?.error === 'string' && data.error ? data.error : `本地服务返回 ${response.status}`
          throw new Error(message)
        }
        return data
      })
    }

    function loadNotes(workspaceId) {
      return requestJson(ROUTE + '?workspaceId=' + encodeURIComponent(workspaceId), { method: 'GET' })
        .then((data) => Array.isArray(data?.notes) ? data.notes : [])
    }

    function postNotes(body) {
      return requestJson(ROUTE, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
    }

    function clone(value) {
      return JSON.parse(JSON.stringify(value))
    }

    function nowIso() {
      return new Date().toISOString()
    }

    function makeId(prefix, taken) {
      for (let attempt = 0; attempt < 8; attempt += 1) {
        let suffix
        try {
          suffix = globalThis.crypto?.randomUUID?.().replace(/-/g, '').slice(0, 12)
        } catch {}
        if (!suffix) suffix = Math.random().toString(16).slice(2, 14).padEnd(12, '0')
        const id = `${prefix}-${suffix}`
        if (!taken.has(id)) {
          taken.add(id)
          return id
        }
      }
      return `${prefix}-${Date.now().toString(16)}${Math.random().toString(16).slice(2, 6)}`
    }

    function childrenByParent(note) {
      const map = new Map()
      for (const node of Array.isArray(note?.nodes) ? note.nodes : []) {
        const key = node.parentId ?? null
        const list = map.get(key) ?? []
        list.push(node)
        map.set(key, list)
      }
      for (const list of map.values()) {
        list.sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0) || String(a.id).localeCompare(String(b.id)))
      }
      return map
    }

    function buildLayout(note, foldedSet) {
      const children = childrenByParent(note)
      const folded = foldedSet instanceof Set ? foldedSet : new Set(Array.isArray(foldedSet) ? foldedSet : [])
      const placed = []
      let row = 0
      const visit = (node, depth) => {
        const position = { id: node.id, depth, row, x: 22 + depth * 204, y: 20 + row * 62 }
        placed.push(position)
        row += 1
        if (folded.has(node.id)) return
        for (const child of children.get(node.id) ?? []) visit(child, depth + 1)
      }
      for (const root of children.get(null) ?? []) visit(root, 0)
      const byId = new Map(placed.map((item) => [item.id, item]))
      const edges = []
      for (const node of Array.isArray(note?.nodes) ? note.nodes : []) {
        if (node.parentId && byId.has(node.id) && byId.has(node.parentId)) {
          edges.push({ from: node.parentId, to: node.id })
        }
      }
      const relations = (Array.isArray(note?.relations) ? note.relations : [])
        .filter((relation) => byId.has(relation.from) && byId.has(relation.to))
      const maxDepth = placed.reduce((max, item) => Math.max(max, item.depth), 0)
      return {
        nodes: placed,
        edges,
        relations,
        width: Math.max(520, 22 + (maxDepth + 1) * 204 + 170 + 16),
        height: Math.max(360, 20 + row * 62 + 50),
      }
    }

    function addNode(noteInput, { parentId = null, title = '新节点', kind = 'topic' } = {}) {
      const note = clone(noteInput)
      const taken = new Set(note.nodes.map((node) => node.id))
      const siblings = note.nodes.filter((node) => (node.parentId ?? null) === parentId)
      const order = siblings.reduce((max, node) => Math.max(max, Number(node.order) || 0), -1) + 1
      const now = nowIso()
      const node = {
        id: makeId('node', taken),
        parentId,
        order,
        kind,
        title: title || '新节点',
        body: '',
        sources: [],
        createdAt: now,
        updatedAt: now,
      }
      if (kind === 'term') {
        node.term = {
          canonicalName: node.title,
          aliases: [],
          definition: '',
          scope: '',
          status: '模型知识，未核实',
          whyNeeded: '',
          sources: [],
        }
      }
      note.nodes.push(node)
      note.updatedAt = now
      return { note, node }
    }

    function removeNode(noteInput, nodeId) {
      const note = clone(noteInput)
      const children = childrenByParent(note)
      const doomed = new Set([nodeId])
      const stack = [nodeId]
      while (stack.length > 0) {
        const current = stack.pop()
        for (const child of children.get(current) ?? []) {
          if (!doomed.has(child.id)) {
            doomed.add(child.id)
            stack.push(child.id)
          }
        }
      }
      note.nodes = note.nodes.filter((node) => !doomed.has(node.id))
      note.relations = note.relations.filter((relation) => !doomed.has(relation.from) && !doomed.has(relation.to))
      note.updatedAt = nowIso()
      return note
    }

    function collectDescendants(note, nodeId) {
      const children = childrenByParent(note)
      const result = new Set([nodeId])
      const stack = [nodeId]
      while (stack.length > 0) {
        const current = stack.pop()
        for (const child of children.get(current) ?? []) {
          if (!result.has(child.id)) {
            result.add(child.id)
            stack.push(child.id)
          }
        }
      }
      return result
    }

    function nodeAncestors(note, nodeId) {
      const byId = new Map((note?.nodes ?? []).map((node) => [node.id, node]))
      const ancestors = []
      const seen = new Set()
      let current = byId.get(nodeId)
      while (current && current.parentId && !seen.has(current.parentId)) {
        seen.add(current.parentId)
        current = byId.get(current.parentId)
        if (!current) break
        ancestors.push(current.id)
      }
      return ancestors
    }

    function nodePath(note, nodeId) {
      const byId = new Map((note?.nodes ?? []).map((node) => [node.id, node]))
      const parts = []
      let current = byId.get(nodeId)
      let guard = 0
      while (current && current.parentId && guard < 200) {
        const parent = byId.get(current.parentId)
        if (!parent) break
        parts.unshift(parent.title || parent.id)
        current = parent
        guard += 1
      }
      return parts.join(' / ')
    }

    function orderedSiblings(note, parentId) {
      return note.nodes
        .filter((node) => (node.parentId ?? null) === parentId)
        .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0) || String(a.id).localeCompare(String(b.id)))
    }

    function moveNode(noteInput, nodeId, { parentId = null, index = null } = {}) {
      const note = clone(noteInput)
      const node = note.nodes.find((item) => item.id === nodeId)
      if (!node) throw new Error('要移动的节点不存在')
      const targetParentId = parentId === undefined ? null : parentId
      if (targetParentId !== null) {
        if (!note.nodes.some((item) => item.id === targetParentId)) throw new Error('目标父节点不存在')
        if (collectDescendants(note, nodeId).has(targetParentId)) throw new Error('不能把节点移动到它自己或其子节点下')
      }
      const previousParentId = node.parentId ?? null
      node.parentId = targetParentId
      orderedSiblings(note, previousParentId).forEach((item, position) => { item.order = position })
      const siblings = orderedSiblings(note, targetParentId).filter((item) => item.id !== nodeId)
      const requested = index === null || index === undefined ? siblings.length : Number(index)
      const position = Number.isFinite(requested)
        ? Math.max(0, Math.min(siblings.length, Math.floor(requested)))
        : siblings.length
      siblings.splice(position, 0, node)
      siblings.forEach((item, order) => { item.order = order })
      node.updatedAt = nowIso()
      note.updatedAt = node.updatedAt
      return note
    }

    function moveNodeRelative(noteInput, nodeId, targetId, position) {
      if (nodeId === targetId) return clone(noteInput)
      const note = clone(noteInput)
      const target = note.nodes.find((node) => node.id === targetId)
      if (!target) throw new Error('目标节点不存在')
      if (position === 'child') return moveNode(note, nodeId, { parentId: targetId, index: null })
      const siblings = orderedSiblings(note, target.parentId ?? null).filter((node) => node.id !== nodeId)
      const targetIndex = siblings.findIndex((node) => node.id === targetId)
      if (targetIndex < 0) throw new Error('目标节点不存在')
      return moveNode(note, nodeId, {
        parentId: target.parentId ?? null,
        index: position === 'after' ? targetIndex + 1 : targetIndex,
      })
    }

    function duplicateNode(noteInput, nodeId) {
      const note = clone(noteInput)
      const source = note.nodes.find((item) => item.id === nodeId)
      if (!source) throw new Error('要复制的节点不存在')
      const subtree = collectDescendants(note, nodeId)
      const taken = new Set(note.nodes.map((noteNode) => noteNode.id))
      const idMap = new Map()
      for (const noteNode of note.nodes) {
        if (subtree.has(noteNode.id)) idMap.set(noteNode.id, makeId('node', taken))
      }
      const now = nowIso()
      const copies = []
      for (const noteNode of note.nodes) {
        if (!subtree.has(noteNode.id)) continue
        const copy = clone(noteNode)
        copy.id = idMap.get(noteNode.id)
        copy.parentId = noteNode.id === nodeId
          ? (source.parentId ?? null)
          : (idMap.get(noteNode.parentId) ?? (source.parentId ?? null))
        copy.createdAt = now
        copy.updatedAt = now
        copies.push(copy)
      }
      const takenRelations = new Set(note.relations.map((relation) => relation.id))
      for (const relation of note.relations) {
        if (!subtree.has(relation.from) || !subtree.has(relation.to)) continue
        note.relations.push({
          ...clone(relation),
          id: makeId('rel', takenRelations),
          from: idMap.get(relation.from),
          to: idMap.get(relation.to),
          createdAt: now,
        })
      }
      note.nodes.push(...copies)
      const parentId = source.parentId ?? null
      const rootCopy = copies.find((copy) => copy.id === idMap.get(nodeId))
      const siblings = orderedSiblings(note, parentId).filter((item) => item.id !== rootCopy.id)
      const sourceIndex = siblings.findIndex((item) => item.id === nodeId)
      siblings.splice(sourceIndex < 0 ? siblings.length : sourceIndex + 1, 0, rootCopy)
      siblings.forEach((item, order) => { item.order = order })
      note.updatedAt = now
      return { note, nodeId: rootCopy.id, nodeCount: copies.length }
    }

    function searchNodes(noteInput, query) {
      const needle = String(query ?? '').trim().toLowerCase()
      if (!needle) return []
      const nodes = Array.isArray(noteInput?.nodes) ? noteInput.nodes : []
      return nodes.filter((node) => {
        const values = [
          node.title,
          node.body,
          node.term?.canonicalName,
          ...(node.term?.aliases ?? []),
          node.term?.definition,
          node.term?.scope,
          node.term?.status,
          node.term?.whyNeeded,
          ...(node.sources ?? []).flatMap((source) => [source?.url, source?.title, source?.publisher, source?.supports, source?.status]),
          ...(node.term?.sources ?? []).flatMap((source) => [source?.url, source?.title, source?.publisher, source?.supports, source?.status]),
        ]
        return values.some((value) => typeof value === 'string' && value.toLowerCase().includes(needle))
      })
    }

    function addRelation(noteInput, { from, to, type = 'relates', label = '' } = {}) {
      const note = clone(noteInput)
      const ids = new Set(note.nodes.map((node) => node.id))
      if (!ids.has(from) || !ids.has(to)) throw new Error('关系必须连接笔记中的两个节点')
      if (from === to) throw new Error('关系不能连接节点自身')
      const taken = new Set(note.relations.map((relation) => relation.id))
      note.relations.push({
        id: makeId('rel', taken),
        from,
        to,
        type: String(type || 'relates').trim() || 'relates',
        label: String(label || '').trim(),
        createdAt: nowIso(),
      })
      note.updatedAt = nowIso()
      return note
    }

    function removeRelation(noteInput, relationId) {
      const note = clone(noteInput)
      note.relations = note.relations.filter((relation) => relation.id !== relationId)
      note.updatedAt = nowIso()
      return note
    }

    function termRows(note) {
      return (Array.isArray(note?.nodes) ? note.nodes : [])
        .filter((node) => node.kind === 'term')
        .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0) || String(a.title).localeCompare(String(b.title), 'zh'))
    }

    function readViewState(workspaceId) {
      try {
        const raw = window.localStorage.getItem(VIEW_PREFIX + workspaceId)
        const parsed = raw ? JSON.parse(raw) : null
        if (parsed && typeof parsed === 'object') {
          return {
            noteId: typeof parsed.noteId === 'string' ? parsed.noteId : '',
            nodeId: typeof parsed.nodeId === 'string' ? parsed.nodeId : '',
            folded: Array.isArray(parsed.folded) ? parsed.folded.filter((id) => typeof id === 'string') : [],
          }
        }
      } catch {}
      return { noteId: '', nodeId: '', folded: [] }
    }

    function writeViewState(workspaceId, value) {
      try { window.localStorage.setItem(VIEW_PREFIX + workspaceId, JSON.stringify(value)) } catch {}
    }

    function NotesIcon() {
      return h('svg', { viewBox: '0 0 24 24', width: 18, height: 18, 'aria-hidden': true, style: { display: 'block' } },
        h('path', { d: 'M5 3h11l3 3v15H5z', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinejoin: 'round' }),
        h('path', { d: 'M8 9h8M8 12h8M8 15h5', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' }),
      )
    }

    function NotesPanel(props) {
      const useWorkspaces = props && props.useWorkspaces
      const wsState = typeof useWorkspaces === 'function' ? useWorkspaces((state) => state?.items) || [] : []
      const workspaces = wsState
        .map((workspace) => ({
          id: String(workspace?.workspaceId || workspace?.id || ''),
          title: String(workspace?.title || workspace?.path || '项目'),
          path: String(workspace?.path || ''),
        }))
        .filter((workspace) => workspace.id)

      const [wsId, setWsId] = React.useState('')
      const [loading, setLoading] = React.useState(false)
      const [busy, setBusy] = React.useState(false)
      const [error, setError] = React.useState('')
      const [status, setStatus] = React.useState('')
      const [notes, setNotes] = React.useState([])
      const [selectedNoteId, setSelectedNoteId] = React.useState('')
      const [draft, setDraft] = React.useState(null)
      const [savedJson, setSavedJson] = React.useState('')
      const [selectedNodeId, setSelectedNodeId] = React.useState('')
      const [foldedIds, setFoldedIds] = React.useState([])
      const [tab, setTab] = React.useState('map')
      const [searchQuery, setSearchQuery] = React.useState('')
      const [draggingNodeId, setDraggingNodeId] = React.useState('')
      const [dropHint, setDropHint] = React.useState(null)
      const [contextMenu, setContextMenu] = React.useState(null)
      const [relationDraft, setRelationDraft] = React.useState({ from: '', to: '', type: 'relates', label: '' })
      const sequenceRef = React.useRef(0)
      const loadedWorkspaceRef = React.useRef('')
      const dirtyRef = React.useRef(false)
      const savedJsonRef = React.useRef('')
      const saveRef = React.useRef(null)

      const currentWs = workspaces.find((workspace) => workspace.id === wsId) || null
      const dirty = Boolean(draft) && JSON.stringify(draft) !== savedJson
      dirtyRef.current = dirty
      savedJsonRef.current = savedJson
      const selectedNode = draft && selectedNodeId ? draft.nodes.find((node) => node.id === selectedNodeId) || null : null
      const foldedSet = new Set(foldedIds)

      React.useEffect(() => {
        if (wsId && workspaces.some((workspace) => workspace.id === wsId)) return
        if (workspaces.length === 0) {
          if (wsId) setWsId('')
          return
        }
        let remembered = ''
        try { remembered = window.localStorage.getItem(WS_PREFIX) || '' } catch {}
        const next = workspaces.some((workspace) => workspace.id === remembered) ? remembered : workspaces[0].id
        if (next !== wsId) setWsId(next)
      }, [workspaces.map((workspace) => workspace.id).join('|'), wsId])

      function confirmDiscard() {
        return !dirty || window.confirm('当前笔记有未保存的修改。可按 Ctrl+S 保存；继续将丢弃这些修改，确定吗？')
      }

      function pickWorkspace(nextWsId) {
        if (!nextWsId || nextWsId === wsId) return
        if (!confirmDiscard()) return
        try { window.localStorage.setItem(WS_PREFIX, nextWsId) } catch {}
        setWsId(nextWsId)
      }

      React.useEffect(() => {
        if (!wsId) {
          loadedWorkspaceRef.current = ''
          setNotes([])
          setSelectedNoteId('')
          setDraft(null)
          setSavedJson('')
          setSelectedNodeId('')
          setFoldedIds([])
          setError('')
          setStatus('')
          return undefined
        }
        const seq = ++sequenceRef.current
        loadedWorkspaceRef.current = ''
        setLoading(true)
        setError('')
        setStatus('')
        setTab('map')
        loadNotes(wsId).then((loaded) => {
          if (seq !== sequenceRef.current) return
          loadedWorkspaceRef.current = wsId
          setNotes(loaded)
          const view = readViewState(wsId)
          const selected = loaded.find((note) => note.id === view.noteId) || loaded[0] || null
          setSelectedNoteId(selected ? selected.id : '')
          setDraft(selected ? clone(selected) : null)
          setSavedJson(selected ? JSON.stringify(selected) : '')
          setSelectedNodeId(selected && selected.nodes.some((node) => node.id === view.nodeId) ? view.nodeId : '')
          setFoldedIds(selected ? view.folded.filter((id) => selected.nodes.some((node) => node.id === id)) : [])
        }).catch((failure) => {
          if (seq !== sequenceRef.current) return
          setError(String(failure?.message || failure))
          setNotes([])
          setSelectedNoteId('')
          setDraft(null)
          setSavedJson('')
        }).finally(() => {
          if (seq === sequenceRef.current) setLoading(false)
        })
        return () => {}
      }, [wsId])

      React.useEffect(() => {
        if (!wsId || loadedWorkspaceRef.current !== wsId) return
        writeViewState(wsId, { noteId: selectedNoteId, nodeId: selectedNodeId, folded: foldedIds })
      }, [wsId, selectedNoteId, selectedNodeId, foldedIds.join('|')])

      function selectNote(noteId) {
        if (noteId === selectedNoteId) return
        if (!confirmDiscard()) return
        const chosen = notes.find((note) => note.id === noteId) || null
        setSelectedNoteId(noteId)
        setDraft(chosen ? clone(chosen) : null)
        setSavedJson(chosen ? JSON.stringify(chosen) : '')
        setSelectedNodeId('')
        const view = readViewState(wsId)
        setFoldedIds(chosen ? view.folded.filter((id) => chosen.nodes.some((node) => node.id === id)) : [])
        setTab('map')
        setStatus('')
        setError('')
      }

      function updateDraft(mutator) {
        setDraft((current) => {
          if (!current) return current
          const next = typeof mutator === 'function' ? mutator(clone(current)) : clone(mutator)
          next.updatedAt = nowIso()
          return next
        })
        setStatus('')
      }

      async function saveCurrent() {
        if (!draft || !wsId || busy || !dirty) return
        setBusy(true)
        setError('')
        setStatus('正在保存…')
        try {
          const result = await postNotes({ workspaceId: wsId, action: 'save', note: draft })
          const saved = result.note
          setNotes((current) => current.map((note) => note.id === saved.id ? saved : note))
          setDraft(clone(saved))
          setSavedJson(JSON.stringify(saved))
          setSelectedNoteId(saved.id)
          setStatus('已保存')
        } catch (failure) {
          setStatus('')
          setError(String(failure?.message || failure))
        } finally {
          setBusy(false)
        }
      }
      saveRef.current = saveCurrent

      React.useEffect(() => {
        const navigationControl = (target) => {
          if (!target || typeof target.closest !== 'function') return null
          if (target.closest('[data-auraf-notes]')) return null
          const control = target.closest('button, a[href]')
          if (control) {
            const className = typeof control.className === 'string' ? control.className : ''
            const label = typeof control.getAttribute === 'function' ? (control.getAttribute('aria-label') || '') : ''
            const isNavigation = /panelRow|newSession|sessionRow|sessionItem|sessionLink/i.test(className)
              || label.includes('新建会话')
              || ['笔记', '项目栈', '返回项目栈', '手机远程', '交接', '插件', '自动化任务'].includes(label)
            return isNavigation ? control : null
          }
          // DSH session rows and search results are clickable role=treeitem
          // elements rather than buttons or links.
          return target.closest('[role="treeitem"]')
        }
        const discardDirtyDraft = () => {
          dirtyRef.current = false
          try {
            const saved = JSON.parse(savedJsonRef.current || 'null')
            setDraft(saved ? clone(saved) : null)
          } catch {}
        }
        const guardLeave = (event, target) => {
          if (!dirtyRef.current) return
          if (!navigationControl(target)) return
          const proceed = window.confirm('当前笔记有未保存的修改。点「取消」留在笔记并按 Ctrl+S 保存；点「确定」丢弃修改并离开。')
          if (!proceed) {
            event.preventDefault()
            event.stopPropagation()
            event.stopImmediatePropagation?.()
            return
          }
          discardDirtyDraft()
        }
        const onKeyDown = (event) => {
          if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && (event.key === 's' || event.key === 'S')) {
            event.preventDefault()
            event.stopPropagation()
            if (dirtyRef.current) void saveRef.current?.()
            return
          }
          if ((event.key !== 'Enter' && event.key !== ' ') || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
          if (!dirtyRef.current) return
          const target = event.target
          if (!target || typeof target.closest !== 'function') return
          if (target.closest('[data-auraf-notes]')) return
          // Buttons and links synthesize a click on Enter; the click guard handles them.
          if (target.closest('button, a[href]')) return
          const row = target.closest('[role="treeitem"]')
          // DSH rows only open from a key event whose target is the row itself.
          if (!row || row !== target) return
          guardLeave(event, target)
        }
        const onSidebarClick = (event) => {
          guardLeave(event, event.target)
        }
        const onBeforeUnload = (event) => {
          if (!dirtyRef.current) return
          event.preventDefault()
          event.returnValue = ''
        }
        if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
          document.addEventListener('keydown', onKeyDown, true)
          document.addEventListener('click', onSidebarClick, true)
        }
        if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
          window.addEventListener('beforeunload', onBeforeUnload)
        }
        return () => {
          if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
            document.removeEventListener('keydown', onKeyDown, true)
            document.removeEventListener('click', onSidebarClick, true)
          }
          if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
            window.removeEventListener('beforeunload', onBeforeUnload)
          }
        }
      }, [])

      async function createNote() {
        if (!wsId || busy) return
        if (!confirmDiscard()) return
        setBusy(true)
        setError('')
        try {
          const result = await postNotes({ workspaceId: wsId, action: 'create', title: '未命名笔记' })
          const note = result.note
          setNotes((current) => [...current, note])
          setSelectedNoteId(note.id)
          setDraft(clone(note))
          setSavedJson(JSON.stringify(note))
          setSelectedNodeId('')
          setFoldedIds([])
          setTab('map')
          setStatus('已新建笔记')
        } catch (failure) {
          setError(String(failure?.message || failure))
        } finally {
          setBusy(false)
        }
      }

      async function deleteCurrentNote() {
        if (!draft || !wsId || busy) return
        if (!window.confirm('删除笔记「' + (draft.title || '未命名笔记') + '」及其全部节点？该操作不可撤销。')) return
        setBusy(true)
        setError('')
        try {
          await postNotes({ workspaceId: wsId, action: 'delete', noteId: draft.id })
          const remaining = notes.filter((note) => note.id !== draft.id)
          setNotes(remaining)
          const next = remaining[0] || null
          setSelectedNoteId(next ? next.id : '')
          setDraft(next ? clone(next) : null)
          setSavedJson(next ? JSON.stringify(next) : '')
          setSelectedNodeId('')
          setFoldedIds([])
          setStatus('已删除笔记')
        } catch (failure) {
          setError(String(failure?.message || failure))
        } finally {
          setBusy(false)
        }
      }

      async function exportXmindCurrent() {
        if (!draft || !wsId || busy || dirty) return
        setBusy(true)
        setError('')
        setStatus('正在导出 .xmind…')
        try {
          const response = await fetch(ROUTE + '/xmind?workspaceId=' + encodeURIComponent(wsId) + '&noteId=' + encodeURIComponent(draft.id), {
            method: 'GET',
            credentials: 'same-origin',
          })
          if (!response.ok) {
            let message = '导出失败（' + response.status + '）'
            try {
              const failure = await response.json()
              if (typeof failure?.error === 'string' && failure.error) message = failure.error
            } catch {}
            throw new Error(message)
          }
          const blob = await response.blob()
          const disposition = response.headers.get('Content-Disposition') || ''
          const encoded = /filename\*=UTF-8''([^;]+)/i.exec(disposition)
          let filename = (draft.title || '笔记') + '.xmind'
          if (encoded) {
            try { filename = decodeURIComponent(encoded[1].trim()) } catch {}
          }
          const objectUrl = URL.createObjectURL(blob)
          try {
            const link = document.createElement('a')
            link.href = objectUrl
            link.download = filename
            link.style.display = 'none'
            document.body.appendChild(link)
            link.click()
            link.remove()
          } finally {
            setTimeout(() => URL.revokeObjectURL(objectUrl), 1000)
          }
          setStatus('已导出 .xmind')
        } catch (failure) {
          setStatus('')
          setError(String(failure?.message || failure))
        } finally {
          setBusy(false)
        }
      }

      function toggleFold(nodeId) {
        setFoldedIds((current) => current.includes(nodeId) ? current.filter((id) => id !== nodeId) : [...current, nodeId])
      }

      function addTopLevel() {
        if (!draft) return
        const result = addNode(draft, { parentId: null, title: '新节点', kind: 'topic' })
        updateDraft(result.note)
        setSelectedNodeId(result.node.id)
      }

      function addChild() {
        if (!draft || !selectedNode) return
        const result = addNode(draft, { parentId: selectedNode.id, title: '新节点', kind: 'topic' })
        updateDraft(result.note)
        setSelectedNodeId(result.node.id)
        setFoldedIds((current) => current.filter((id) => id !== selectedNode.id))
      }

      function deleteSelectedNode() {
        if (!draft || !selectedNode) return
        if (!window.confirm('删除节点「' + selectedNode.title + '」及其所有子节点？')) return
        const next = removeNode(draft, selectedNode.id)
        updateDraft(next)
        setSelectedNodeId('')
      }

      function syncTermSources(node) {
        if (node && node.kind === 'term' && node.term) {
          node.term.sources = (Array.isArray(node.sources) ? node.sources : []).map((source) => ({ ...source }))
        }
      }

      function patchSelectedNode(patch) {
        if (!selectedNode) return
        updateDraft((note) => {
          const node = note.nodes.find((item) => item.id === selectedNode.id)
          if (!node) return note
          Object.assign(node, patch)
          if (patch.kind === 'term' && !node.term) {
            node.term = {
              canonicalName: node.title, aliases: [], definition: '', scope: '', status: '模型知识，未核实', whyNeeded: '',
              sources: (Array.isArray(node.sources) ? node.sources : []).map((source) => ({ ...source })),
            }
          }
          if (node.kind === 'term' && node.term) {
            if (patch.title !== undefined) node.term.canonicalName = patch.title
          }
          node.updatedAt = nowIso()
          return note
        })
      }

      function patchSelectedTerm(patch) {
        if (!selectedNode || selectedNode.kind !== 'term') return
        updateDraft((note) => {
          const node = note.nodes.find((item) => item.id === selectedNode.id)
          if (!node) return note
          if (!node.term) node.term = { canonicalName: node.title, aliases: [], definition: '', scope: '', status: '', whyNeeded: '', sources: [] }
          Object.assign(node.term, patch)
          if (patch.canonicalName !== undefined && patch.canonicalName.trim()) node.title = patch.canonicalName
          node.updatedAt = nowIso()
          return note
        })
      }

      function patchSource(index, patch) {
        if (!selectedNode) return
        updateDraft((note) => {
          const node = note.nodes.find((item) => item.id === selectedNode.id)
          if (!node) return note
          if (!Array.isArray(node.sources)) node.sources = []
          node.sources[index] = { ...(node.sources[index] || {}), ...patch }
          syncTermSources(node)
          node.updatedAt = nowIso()
          return note
        })
      }

      function addSource() {
        if (!selectedNode) return
        updateDraft((note) => {
          const node = note.nodes.find((item) => item.id === selectedNode.id)
          if (!node) return note
          if (!Array.isArray(node.sources)) node.sources = []
          node.sources.push({ url: '', title: '', publisher: '', accessedAt: '', supports: '', status: '模型知识，未核实' })
          syncTermSources(node)
          node.updatedAt = nowIso()
          return note
        })
      }

      function removeSource(index) {
        if (!selectedNode) return
        updateDraft((note) => {
          const node = note.nodes.find((item) => item.id === selectedNode.id)
          if (!node) return note
          node.sources = (node.sources || []).filter((_source, i) => i !== index)
          syncTermSources(node)
          node.updatedAt = nowIso()
          return note
        })
      }

      function submitRelation() {
        if (!draft) return
        try {
          const next = addRelation(draft, relationDraft)
          updateDraft(next)
          setRelationDraft({ from: '', to: '', type: 'relates', label: '' })
          setStatus('已添加关系（尚未保存）')
        } catch (failure) {
          setError(String(failure?.message || failure))
        }
      }

      function deleteRelation(id) {
        if (!draft) return
        updateDraft(removeRelation(draft, id))
      }

      function selectNode(nodeId) {
        setSelectedNodeId(nodeId)
        if (nodeId && foldedIds.includes(nodeId)) setFoldedIds((current) => current.filter((id) => id !== nodeId))
      }

      function revealNode(nodeId) {
        if (!draft || !nodeById.has(nodeId)) return
        const ancestors = nodeAncestors(draft, nodeId)
        setSelectedNodeId(nodeId)
        setFoldedIds((current) => current.filter((id) => id !== nodeId && !ancestors.includes(id)))
        setTab('map')
      }

      function moveSelectedBranch(parentId) {
        if (!draft || !selectedNode) return
        try {
          const next = moveNode(draft, selectedNode.id, { parentId: parentId || null, index: null })
          updateDraft(next)
          if (parentId) setFoldedIds((current) => current.filter((id) => id !== parentId))
          setStatus('已移动分支（尚未保存）')
        } catch (failure) {
          setError(String(failure?.message || failure))
        }
      }

      function moveSelectedSibling(delta) {
        if (!draft || !selectedNode) return
        const siblings = orderedSiblings(draft, selectedNode.parentId ?? null)
        const index = siblings.findIndex((item) => item.id === selectedNode.id)
        const target = index + delta
        if (index < 0 || target < 0 || target >= siblings.length) return
        updateDraft(moveNode(draft, selectedNode.id, { parentId: selectedNode.parentId ?? null, index: target }))
        setStatus('已移动分支（尚未保存）')
      }

      function duplicateSelectedBranch() {
        if (!draft || !selectedNode) return
        const result = duplicateNode(draft, selectedNode.id)
        updateDraft(result.note)
        setSelectedNodeId(result.nodeId)
        setStatus('已复制节点（' + result.nodeCount + ' 个节点，尚未保存）')
      }

      function beginNodeDrag(nodeId, event) {
        if (event?.dataTransfer) {
          try { event.dataTransfer.setData('text/auraf-node', nodeId) } catch {}
          event.dataTransfer.effectAllowed = 'move'
        }
        setDraggingNodeId(nodeId)
        setDropHint(null)
      }

      function endNodeDrag() {
        setDraggingNodeId('')
        setDropHint(null)
      }

      function dropPositionFor(event, fallback = 'child') {
        const rect = event?.currentTarget?.getBoundingClientRect?.()
        const clientY = Number(event?.clientY)
        if (!rect || !(rect.height > 0) || !Number.isFinite(clientY)) return fallback
        const ratio = (clientY - rect.top) / rect.height
        if (ratio < 0.3) return 'before'
        if (ratio > 0.7) return 'after'
        return 'child'
      }

      function handleNodeDragOver(nodeId, event, fallback = 'child') {
        if (!draggingNodeId || draggingNodeId === nodeId) return
        event.preventDefault?.()
        if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
        const position = dropPositionFor(event, fallback)
        if (!dropHint || dropHint.nodeId !== nodeId || dropHint.position !== position) {
          setDropHint({ nodeId, position })
        }
      }

      function handleNodeDrop(nodeId, event, fallback = 'child') {
        if (!draft) return
        event.preventDefault?.()
        event.stopPropagation?.()
        const dragId = draggingNodeId || event.dataTransfer?.getData?.('text/auraf-node') || ''
        const position = dropHint?.nodeId === nodeId ? dropHint.position : dropPositionFor(event, fallback)
        setDraggingNodeId('')
        setDropHint(null)
        if (!dragId || dragId === nodeId) return
        try {
          const next = moveNodeRelative(draft, dragId, nodeId, position)
          updateDraft(next)
          setSelectedNodeId(dragId)
          if (position === 'child') setFoldedIds((current) => current.filter((id) => id !== nodeId))
          setStatus('已移动分支（尚未保存）')
        } catch (failure) {
          setError(String(failure?.message || failure))
        }
      }

      function openNodeMenu(nodeId, event) {
        event.preventDefault?.()
        event.stopPropagation?.()
        setSelectedNodeId(nodeId)
        setContextMenu({ nodeId, x: Number(event.clientX) || 0, y: Number(event.clientY) || 0 })
      }

      function closeNodeMenu() {
        setContextMenu(null)
      }

      function addChildToNode(nodeId) {
        if (!draft || !nodeById.has(nodeId)) return
        const result = addNode(draft, { parentId: nodeId, title: '新节点', kind: 'topic' })
        updateDraft(result.note)
        setSelectedNodeId(result.node.id)
        setFoldedIds((current) => current.filter((id) => id !== nodeId))
        setContextMenu(null)
      }

      function duplicateNodeById(nodeId) {
        if (!draft || !nodeById.has(nodeId)) return
        const result = duplicateNode(draft, nodeId)
        updateDraft(result.note)
        setSelectedNodeId(result.nodeId)
        setContextMenu(null)
        setStatus('已复制节点（' + result.nodeCount + ' 个节点，尚未保存）')
      }

      function moveNodeSiblingById(nodeId, delta) {
        if (!draft) return
        const node = nodeById.get(nodeId)
        if (!node) return
        const siblings = orderedSiblings(draft, node.parentId ?? null)
        const index = siblings.findIndex((item) => item.id === nodeId)
        const target = index + delta
        if (index < 0 || target < 0 || target >= siblings.length) return
        updateDraft(moveNode(draft, nodeId, { parentId: node.parentId ?? null, index: target }))
        setContextMenu(null)
        setStatus('已移动分支（尚未保存）')
      }

      function deleteNodeById(nodeId) {
        if (!draft) return
        const node = nodeById.get(nodeId)
        if (!node) return
        if (!window.confirm('删除节点「' + node.title + '」及其所有子节点？')) return
        updateDraft(removeNode(draft, nodeId))
        setSelectedNodeId((current) => current === nodeId ? '' : current)
        setContextMenu(null)
      }

      React.useEffect(() => {
        if (!contextMenu) return undefined
        const close = () => setContextMenu(null)
        const onKeyDown = (event) => { if (event.key === 'Escape') close() }
        if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
          document.addEventListener('mousedown', close)
          document.addEventListener('keydown', onKeyDown)
        }
        return () => {
          if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
            document.removeEventListener('mousedown', close)
            document.removeEventListener('keydown', onKeyDown)
          }
        }
      }, [contextMenu])

      const layout = draft ? buildLayout(draft, foldedSet) : null
      const nodePosition = new Map((layout?.nodes ?? []).map((item) => [item.id, item]))
      const nodeById = new Map((draft?.nodes ?? []).map((node) => [node.id, node]))
      const searchResults = draft && searchQuery.trim() ? searchNodes(draft, searchQuery) : []
      const movableParents = draft && selectedNode
        ? draft.nodes.filter((node) => !collectDescendants(draft, selectedNode.id).has(node.id))
        : []
      const selectedSiblings = draft && selectedNode ? orderedSiblings(draft, selectedNode.parentId ?? null) : []
      const selectedSiblingIndex = selectedSiblings.findIndex((node) => node.id === selectedNode?.id)

      function renderOutline(parentId, depth) {
        const children = childrenByParent(draft).get(parentId) ?? []
        if (children.length === 0) return null
        return h('ul', { role: depth === 0 ? 'tree' : 'group' },
          children.map((node) => {
            const expanded = !foldedSet.has(node.id)
            const childList = (draft.nodes ?? []).some((item) => item.parentId === node.id) ? childrenByParent(draft).get(node.id) ?? [] : []
            return h('li', { key: node.id, role: 'treeitem', 'aria-expanded': childList.length > 0 ? expanded : undefined },
              h('div', {
                className: 'auraf-notes-outline-row'
                  + (dropHint && dropHint.nodeId === node.id ? ' drop-' + dropHint.position : '')
                  + (draggingNodeId === node.id ? ' dragging' : ''),
                onDragOver: (event) => handleNodeDragOver(node.id, event),
                onDrop: (event) => handleNodeDrop(node.id, event),
              },
                h('button', {
                  type: 'button',
                  'aria-current': node.id === selectedNodeId ? 'true' : undefined,
                  title: node.title,
                  draggable: true,
                  onDragStart: (event) => beginNodeDrag(node.id, event),
                  onDragEnd: endNodeDrag,
                  onContextMenu: (event) => openNodeMenu(node.id, event),
                  onClick: () => selectNode(node.id),
                },
                  h('span', { className: 'auraf-notes-dot ' + (node.kind === 'term' ? 'term' : node.kind === 'claim' ? 'claim' : '') }),
                  node.title || '未命名节点',
                ),
                childList.length > 0
                  ? h('button', {
                      type: 'button', className: 'auraf-notes-twist',
                      'aria-label': (expanded ? '折叠 ' : '展开 ') + (node.title || '节点'),
                      onClick: () => toggleFold(node.id),
                    }, expanded ? '▾' : '▸')
                  : null,
              ),
              childList.length > 0 && expanded ? renderOutline(node.id, depth + 1) : null,
            )
          }))
      }

      const termList = draft ? termRows(draft) : []
      const dirtyNote = dirty
      const busyOrLoading = busy || loading

      if (props && props.disabled) {
        // Keep this component mounted so an unsaved draft survives the switch
        // being turned off and can be continued after turning it back on.
        return h('section', {
          className: 'auraf-notes',
          'data-auraf-notes': '1',
          'data-auraf-notes-disabled': '1',
          style: { padding: '28px', color: 'var(--dsw-alias-label-secondary)', fontSize: '13px', lineHeight: 1.7 },
        }, '工作区笔记已在 AuraFolio 设置中关闭。重新打开后可继续编辑当前草稿；关闭期间离开此面板或刷新仍会丢失未保存修改，已保存内容不受影响。')
      }

      return h('section', { className: 'auraf-notes', 'data-auraf-notes': '1' },
        h('style', { 'data-auraf-notes-style': '' }, CSS),
        h('header', { className: 'auraf-notes-top' },
          h('div', null,
            h('div', { className: 'auraf-notes-kicker' }, 'AuraFolio · Workspace notes'),
            h('h1', { className: 'auraf-notes-title' }, '笔记'),
            h('p', { className: 'auraf-notes-sub' }, '工作区级笔记 · 不自动进入 DSH 主 Agent · 可在会话之间保留'),
          ),
          h('div', { className: 'auraf-notes-actions' },
            h('label', { className: 'auraf-notes-hint', htmlFor: 'auraf-notes-workspace' }, '工作区'),
            h('select', {
              id: 'auraf-notes-workspace', className: 'auraf-notes-select',
              value: wsId, onChange: (event) => pickWorkspace(event.target.value),
              disabled: workspaces.length === 0 || busy,
            }, workspaces.map((workspace) => h('option', { key: workspace.id, value: workspace.id }, workspace.title))),
            h('button', { type: 'button', className: 'auraf-notes-btn', disabled: !wsId || busyOrLoading, onClick: createNote }, '＋ 新建笔记'),
            h('button', {
              type: 'button', className: 'auraf-notes-btn primary',
              disabled: !dirtyNote || busy || !draft, title: '保存当前笔记（Ctrl+S）', onClick: saveCurrent,
            }, dirtyNote ? '保存笔记（Ctrl+S）' : '已保存'),
            h('button', {
              type: 'button', className: 'auraf-notes-btn', disabled: !draft || dirty || busy,
              title: dirty ? '请先保存当前修改，再导出' : '把当前笔记导出为 .xmind', onClick: exportXmindCurrent,
            }, '导出 .xmind'),
            h('button', { type: 'button', className: 'auraf-notes-btn danger', disabled: !draft || busy, onClick: deleteCurrentNote }, '删除笔记'),
          ),
          error ? h('div', { className: 'auraf-notes-status error', role: 'alert' }, error) : null,
          status ? h('div', { className: 'auraf-notes-status', role: 'status' }, status) : null,
          status === '' && dirty && !error ? h('div', { className: 'auraf-notes-status' }, '有未保存的修改') : null,
        ),
        h('div', { className: 'auraf-notes-tabs', role: 'tablist', 'aria-label': '笔记视图' },
          h('button', {
            type: 'button', className: 'auraf-notes-tab', role: 'tab', 'aria-selected': tab === 'map' ? 'true' : 'false',
            onClick: () => setTab('map'),
          }, '导图'),
          h('button', {
            type: 'button', className: 'auraf-notes-tab', role: 'tab', 'aria-selected': tab === 'terms' ? 'true' : 'false',
            onClick: () => setTab('terms'),
          }, '术语表 ' + termList.length),
        ),
        loading
          ? h('div', { className: 'auraf-notes-empty' }, '正在读取这个工作区的笔记…')
          : workspaces.length === 0
            ? h('div', { className: 'auraf-notes-empty' }, '当前没有可用工作区。请先在侧栏添加或打开一个工作区。')
            : !draft
              ? h('div', { className: 'auraf-notes-empty' }, '这个工作区还没有笔记。点击「＋ 新建笔记」开始一张新的树形笔记。')
              : tab === 'terms'
                ? h('div', { className: 'auraf-notes-terms', role: 'tabpanel', 'aria-label': '术语表' },
                    h('p', { className: 'auraf-notes-hint' }, '术语表只是笔记中的术语节点集合，不是另一套独立存储。点击一行回到导图并编辑该节点。'),
                    termList.length === 0
                      ? h('div', { className: 'auraf-notes-empty' }, '当前笔记还没有术语节点。把节点类型改为「术语」，或在节点类型为术语后保存。')
                      : h('table', { className: 'auraf-notes-term-table' },
                          h('thead', null, h('tr', null,
                            ['规范名称', '别名', '一句话工作定义', '适用范围', '来源与状态', '为何需要它'].map((title) => h('th', { key: title }, title)),
                          )),
                          h('tbody', null, termList.map((node) => h('tr', {
                            key: node.id,
                            tabIndex: 0,
                            onClick: () => { selectNode(node.id); setTab('map') },
                            onKeyDown: (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); selectNode(node.id); setTab('map') } },
                          },
                            h('td', null, h('strong', null, node.term?.canonicalName || node.title)),
                            h('td', null, (node.term?.aliases || []).join('、') || '—'),
                            h('td', null, node.term?.definition || '—'),
                            h('td', null, node.term?.scope || '—'),
                            h('td', null, node.term?.status || '—'),
                            h('td', null, node.term?.whyNeeded || '—'),
                          ))),
                        ),
                  )
                : h('div', { className: 'auraf-notes-grid' },
                    h('div', { className: 'auraf-notes-col', 'aria-label': '笔记列表' },
                      h('h2', null, '笔记'),
                      notes.map((note) => h('button', {
                        key: note.id, type: 'button',
                        className: 'auraf-notes-note-row' + (note.id === selectedNoteId ? ' active' : ''),
                        onClick: () => selectNote(note.id),
                      },
                        h('span', null, note.title || '未命名笔记'),
                        h('small', null, (note.nodes?.length ?? 0) + ' 节点'),
                      )),
                      h('p', { className: 'auraf-notes-hint' }, '示例：一个工作区可有多张笔记；名称在右侧标题栏编辑并保存。'),
                    ),
                    h('div', { className: 'auraf-notes-col', 'aria-label': '树形大纲' },
                      h('h2', null, '大纲'),
                      h('input', {
                        className: 'auraf-notes-input', type: 'search',
                        placeholder: '搜索标题、正文、术语、来源…', 'aria-label': '搜索当前笔记节点',
                        value: searchQuery, onChange: (event) => setSearchQuery(event.target.value),
                      }),
                      searchQuery.trim()
                        ? h('div', { className: 'auraf-notes-search', 'aria-label': '搜索结果' },
                            searchResults.length === 0
                              ? h('p', { className: 'auraf-notes-hint' }, '没有匹配的节点')
                              : searchResults.map((node) => h('button', {
                                  key: node.id, type: 'button', className: 'auraf-notes-note-row',
                                  onClick: () => revealNode(node.id),
                                },
                                  h('span', null, node.title || '未命名节点'),
                                  h('small', null, nodePath(draft, node.id) || '顶层'),
                                )),
                            h('p', { className: 'auraf-notes-hint' }, '命中当前笔记的标题、正文、术语字段与来源；点击定位到该节点。'),
                          )
                        : null,
                      draft.nodes.length === 0
                        ? h('div', { className: 'auraf-notes-empty' }, '还没有节点。点击「＋ 顶层节点」或选择节点后「＋ 子节点」。')
                        : renderOutline(null, 0),
                      h('p', { className: 'auraf-notes-hint' }, '可折叠导航；与画布共享同一份节点内容，不另存一份。点击节点选中，底部「＋ 子节点」。'),
                      h('div', { className: 'auraf-notes-row', style: { marginTop: '10px' } },
                        h('button', { type: 'button', className: 'auraf-notes-btn', onClick: addTopLevel }, '＋ 顶层节点'),
                        h('button', { type: 'button', className: 'auraf-notes-btn', onClick: addChild, disabled: !selectedNode }, '＋ 子节点'),
                      ),
                    ),
                    h('div', { className: 'auraf-notes-canvas-wrap', 'aria-label': '思维导图画布' },
                      h('div', { className: 'auraf-notes-canvas', style: { width: layout.width + 'px', height: layout.height + 'px' } },
                        h('svg', { viewBox: `0 0 ${layout.width} ${layout.height}`, 'aria-hidden': true },
                          layout.edges.map((edge) => {
                            const from = nodePosition.get(edge.from)
                            const to = nodePosition.get(edge.to)
                            if (!from || !to) return null
                            const x1 = from.x + 166
                            const y1 = from.y + 21
                            const x2 = to.x
                            const y2 = to.y + 21
                            const mid = (x1 + x2) / 2
                            return h('path', { key: 'e-' + edge.from + '-' + edge.to, d: `M ${x1} ${y1} C ${mid} ${y1} ${mid} ${y2} ${x2} ${y2}` })
                          }),
                          layout.relations.map((relation) => {
                            const from = nodePosition.get(relation.from)
                            const to = nodePosition.get(relation.to)
                            if (!from || !to) return null
                            const x1 = from.x + 166
                            const y1 = from.y + 21
                            const x2 = to.x
                            const y2 = to.y + 21
                            return h('path', {
                              key: 'r-' + relation.id,
                              className: 'relation',
                              d: `M ${x1} ${y1} C ${x1 + 60} ${y1} ${x2 - 60} ${y2} ${x2} ${y2}`,
                            })
                          }),
                        ),
                        layout.nodes.map((position) => {
                          const node = nodeById.get(position.id)
                          if (!node) return null
                          const hasChildren = (draft.nodes ?? []).some((item) => item.parentId === node.id)
                          const expanded = !foldedSet.has(node.id)
                          return h('button', {
                            key: node.id,
                            type: 'button',
                            className: 'auraf-notes-node' + (node.kind === 'term' ? ' term' : '')
                              + (node.id === selectedNodeId ? ' selected' : '')
                              + (dropHint && dropHint.nodeId === node.id && dropHint.position === 'child' ? ' drop-child' : '')
                              + (draggingNodeId === node.id ? ' dragging' : ''),
                            style: { left: position.x + 'px', top: position.y + 'px' },
                            'aria-pressed': node.id === selectedNodeId ? 'true' : 'false',
                            title: node.title,
                            draggable: true,
                            onDragStart: (event) => beginNodeDrag(node.id, event),
                            onDragEnd: endNodeDrag,
                            onDragOver: (event) => handleNodeDragOver(node.id, event),
                            onDrop: (event) => handleNodeDrop(node.id, event),
                            onContextMenu: (event) => openNodeMenu(node.id, event),
                            onClick: () => selectNode(node.id),
                          },
                            h('span', { className: 'auraf-notes-node-kind' }, node.kind || 'topic'),
                            h('span', { className: 'auraf-notes-node-title' }, node.title || '未命名节点'),
                            hasChildren
                              ? h('span', {
                                  className: 'auraf-notes-node-fold',
                                  role: 'button',
                                  tabIndex: 0,
                                  'aria-label': (expanded ? '折叠 ' : '展开 ') + (node.title || '节点'),
                                  onClick: (event) => { event.stopPropagation(); toggleFold(node.id) },
                                  onKeyDown: (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); event.stopPropagation(); toggleFold(node.id) } },
                                }, expanded ? '−' : '+')
                              : null,
                          )
                        }),
                      ),
                    ),
                    h('div', { className: 'auraf-notes-detail', 'aria-label': '节点详情' },
                      h('h2', null, '笔记详情'),
                      h('div', { className: 'auraf-notes-field' },
                        h('label', { htmlFor: 'auraf-notes-note-title' }, '笔记标题'),
                        h('input', {
                          id: 'auraf-notes-note-title', className: 'auraf-notes-input',
                          value: draft.title || '',
                          onChange: (event) => updateDraft((note) => { note.title = event.target.value; return note }),
                        }),
                      ),
                      h('h2', { style: { marginTop: '14px' } }, '节点详情'),
                      !draft.nodes.length
                        ? h('div', { className: 'auraf-notes-empty' }, '添加节点后，在这里编辑标题、类型、正文、来源与术语字段。')
                        : !selectedNode
                          ? h('div', { className: 'auraf-notes-empty' }, '在导图、大纲或术语表中点击一个节点开始编辑。')
                          : h(React.Fragment, null,
                              h('div', { className: 'auraf-notes-field' },
                                h('label', { htmlFor: 'auraf-notes-node-title' }, '节点标题'),
                                h('input', {
                                  id: 'auraf-notes-node-title', className: 'auraf-notes-input',
                                  value: selectedNode.title || '',
                                  onChange: (event) => patchSelectedNode({ title: event.target.value }),
                                }),
                              ),
                              h('div', { className: 'auraf-notes-field' },
                                h('label', { htmlFor: 'auraf-notes-node-kind' }, '节点类型'),
                                h('select', {
                                  id: 'auraf-notes-node-kind', className: 'auraf-notes-input',
                                  value: selectedNode.kind || 'topic',
                                  onChange: (event) => patchSelectedNode({ kind: event.target.value }),
                                }, ['topic', 'term', 'claim', 'source', 'question', 'note'].map((kind) => h('option', { key: kind, value: kind }, kind))),
                              ),
                              h('div', { className: 'auraf-notes-field' },
                                h('label', { htmlFor: 'auraf-notes-node-body' }, '正文'),
                                h('textarea', {
                                  id: 'auraf-notes-node-body', className: 'auraf-notes-input', rows: 4,
                                  value: selectedNode.body || '',
                                  onChange: (event) => patchSelectedNode({ body: event.target.value }),
                                }),
                              ),
                              h('div', { className: 'auraf-notes-field' },
                                h('label', { htmlFor: 'auraf-notes-node-parent' }, '移动分支'),
                                h('select', {
                                  id: 'auraf-notes-node-parent', className: 'auraf-notes-input',
                                  value: selectedNode.parentId || '',
                                  onChange: (event) => moveSelectedBranch(event.target.value || null),
                                },
                                  h('option', { value: '' }, '顶层'),
                                  movableParents.map((node) => h('option', { key: node.id, value: node.id },
                                    (nodePath(draft, node.id) ? nodePath(draft, node.id) + ' / ' : '') + (node.title || node.id))),
                                ),
                                h('div', { className: 'auraf-notes-row', style: { marginTop: '5px' } },
                                  h('button', {
                                    type: 'button', className: 'auraf-notes-btn',
                                    disabled: selectedSiblingIndex <= 0, onClick: () => moveSelectedSibling(-1),
                                  }, '上移'),
                                  h('button', {
                                    type: 'button', className: 'auraf-notes-btn',
                                    disabled: selectedSiblingIndex < 0 || selectedSiblingIndex >= selectedSiblings.length - 1,
                                    onClick: () => moveSelectedSibling(1),
                                  }, '下移'),
                                  h('button', { type: 'button', className: 'auraf-notes-btn', onClick: duplicateSelectedBranch }, '复制节点及子节点'),
                                ),
                                h('p', { className: 'auraf-notes-hint' }, '选择新的父节点即可移动整个分支；不能移动到自身或子节点下。'),
                              ),
                              selectedNode.kind === 'term'
                                ? h(React.Fragment, null,
                                    h('h2', { style: { marginTop: '14px' } }, '术语字段'),
                                    h('div', { className: 'auraf-notes-field' },
                                      h('label', { htmlFor: 'auraf-notes-term-name' }, '规范名称'),
                                      h('input', {
                                        id: 'auraf-notes-term-name', className: 'auraf-notes-input',
                                        value: selectedNode.term?.canonicalName || selectedNode.title || '',
                                        onChange: (event) => patchSelectedTerm({ canonicalName: event.target.value }),
                                      }),
                                    ),
                                    h('div', { className: 'auraf-notes-field' },
                                      h('label', { htmlFor: 'auraf-notes-term-alias' }, '别名（用逗号分隔）'),
                                      h('input', {
                                        id: 'auraf-notes-term-alias', className: 'auraf-notes-input',
                                        value: (selectedNode.term?.aliases || []).join(', '),
                                        onChange: (event) => patchSelectedTerm({ aliases: event.target.value.split(/[,，]/).map((item) => item.trim()).filter(Boolean) }),
                                      }),
                                    ),
                                    h('div', { className: 'auraf-notes-field' },
                                      h('label', { htmlFor: 'auraf-notes-term-definition' }, '一句话工作定义'),
                                      h('textarea', {
                                        id: 'auraf-notes-term-definition', className: 'auraf-notes-input', rows: 2,
                                        value: selectedNode.term?.definition || '',
                                        onChange: (event) => patchSelectedTerm({ definition: event.target.value }),
                                      }),
                                    ),
                                    h('div', { className: 'auraf-notes-field' },
                                      h('label', { htmlFor: 'auraf-notes-term-scope' }, '适用范围'),
                                      h('input', {
                                        id: 'auraf-notes-term-scope', className: 'auraf-notes-input',
                                        value: selectedNode.term?.scope || '',
                                        onChange: (event) => patchSelectedTerm({ scope: event.target.value }),
                                      }),
                                    ),
                                    h('div', { className: 'auraf-notes-field' },
                                      h('label', { htmlFor: 'auraf-notes-term-status' }, '来源与状态'),
                                      h('input', {
                                        id: 'auraf-notes-term-status', className: 'auraf-notes-input',
                                        value: selectedNode.term?.status || '',
                                        onChange: (event) => patchSelectedTerm({ status: event.target.value }),
                                      }),
                                    ),
                                    h('div', { className: 'auraf-notes-field' },
                                      h('label', { htmlFor: 'auraf-notes-term-why' }, '为何需要它'),
                                      h('textarea', {
                                        id: 'auraf-notes-term-why', className: 'auraf-notes-input', rows: 2,
                                        value: selectedNode.term?.whyNeeded || '',
                                        onChange: (event) => patchSelectedTerm({ whyNeeded: event.target.value }),
                                      }),
                                    ),
                                  )
                                : null,
                              h('div', { className: 'auraf-notes-field' },
                                h('span', { className: 'auraf-notes-label' }, '外部依据'),
                                (selectedNode.sources || []).map((source, index) => h('div', { className: 'auraf-notes-source', key: index },
                                  h('div', { className: 'auraf-notes-source-head' },
                                    h('span', null, '来源 ' + (index + 1)),
                                    h('button', { type: 'button', className: 'auraf-notes-btn danger', onClick: () => removeSource(index) }, '移除'),
                                  ),
                                  h('div', { className: 'auraf-notes-field' },
                                    h('label', null, '链接 URL'),
                                    h('input', { className: 'auraf-notes-input', value: source.url || '', onChange: (event) => patchSource(index, { url: event.target.value }) }),
                                  ),
                                  h('div', { className: 'auraf-notes-field' },
                                    h('label', null, '标题'),
                                    h('input', { className: 'auraf-notes-input', value: source.title || '', onChange: (event) => patchSource(index, { title: event.target.value }) }),
                                  ),
                                  h('div', { className: 'auraf-notes-field' },
                                    h('label', null, '发布者'),
                                    h('input', { className: 'auraf-notes-input', value: source.publisher || '', onChange: (event) => patchSource(index, { publisher: event.target.value }) }),
                                  ),
                                  h('div', { className: 'auraf-notes-field' },
                                    h('label', null, '访问时间'),
                                    h('input', { className: 'auraf-notes-input', value: source.accessedAt || '', onChange: (event) => patchSource(index, { accessedAt: event.target.value }) }),
                                  ),
                                  h('div', { className: 'auraf-notes-field' },
                                    h('label', null, '支持的具体说法'),
                                    h('input', { className: 'auraf-notes-input', value: source.supports || '', onChange: (event) => patchSource(index, { supports: event.target.value }) }),
                                  ),
                                  h('div', { className: 'auraf-notes-field' },
                                    h('label', null, '状态'),
                                    h('input', { className: 'auraf-notes-input', value: source.status || '', onChange: (event) => patchSource(index, { status: event.target.value }) }),
                                  ),
                                )),
                                h('button', { type: 'button', className: 'auraf-notes-btn', onClick: addSource }, '＋ 添加来源'),
                              ),
                              h('div', { className: 'auraf-notes-field' },
                                h('span', { className: 'auraf-notes-label' }, '跨分支关系'),
                                (draft.relations || []).map((relation) => h('div', { className: 'auraf-notes-relation', key: relation.id },
                                  h('span', null, (nodeById.get(relation.from)?.title || relation.from) + ' → ' + (nodeById.get(relation.to)?.title || relation.to) + (relation.label ? ' · ' + relation.label : '')),
                                  h('button', { type: 'button', className: 'auraf-notes-btn danger', onClick: () => deleteRelation(relation.id) }, '删除'),
                                )),
                                h('div', { className: 'auraf-notes-row' },
                                  h('select', {
                                    className: 'auraf-notes-select', 'aria-label': '关系起点', value: relationDraft.from,
                                    onChange: (event) => setRelationDraft((current) => ({ ...current, from: event.target.value })),
                                  }, h('option', { value: '' }, '起点…'), draft.nodes.map((node) => h('option', { key: node.id, value: node.id }, node.title || node.id))),
                                  h('select', {
                                    className: 'auraf-notes-select', 'aria-label': '关系终点', value: relationDraft.to,
                                    onChange: (event) => setRelationDraft((current) => ({ ...current, to: event.target.value })),
                                  }, h('option', { value: '' }, '终点…'), draft.nodes.map((node) => h('option', { key: node.id, value: node.id }, node.title || node.id))),
                                ),
                                h('div', { className: 'auraf-notes-row', style: { marginTop: '5px' } },
                                  h('input', {
                                    className: 'auraf-notes-input', placeholder: '关系类型（默认 relates）', 'aria-label': '关系类型',
                                    value: relationDraft.type, onChange: (event) => setRelationDraft((current) => ({ ...current, type: event.target.value })),
                                  }),
                                  h('input', {
                                    className: 'auraf-notes-input', placeholder: '标签（可选）', 'aria-label': '关系标签',
                                    value: relationDraft.label, onChange: (event) => setRelationDraft((current) => ({ ...current, label: event.target.value })),
                                  }),
                                  h('button', { type: 'button', className: 'auraf-notes-btn', disabled: !relationDraft.from || !relationDraft.to, onClick: submitRelation }, '添加关系'),
                                ),
                              ),
                              h('div', { className: 'auraf-notes-row', style: { marginTop: '12px' } },
                                h('button', { type: 'button', className: 'auraf-notes-btn', onClick: addChild }, '＋ 子节点'),
                                h('button', { type: 'button', className: 'auraf-notes-btn danger', onClick: deleteSelectedNode }, '删除节点及子节点'),
                              ),
                              h('p', { className: 'auraf-notes-hint' }, '支持导出 .xmind（首版只提供导出，导入放到后续版本）。可在导图/大纲中拖拽节点：拖到目标上部/下部插入同级前后，拖到中部成为其子节点；也可用「移动分支」父节点选择与上移/下移；右键节点有快捷菜单。Ctrl+S 保存；关闭或离开时有未保存修改会提醒，并可选择丢弃。视图状态（折叠与选择）与笔记内容分开保存在本机浏览器。'),
                            ),
                    ),
                  ),
        contextMenu ? h('div', {
          className: 'auraf-notes-menu',
          role: 'menu',
          style: {
            left: Math.max(4, Math.min(contextMenu.x, (typeof window !== 'undefined' && Number.isFinite(window.innerWidth) ? window.innerWidth - 184 : contextMenu.x))),
            top: Math.max(4, Math.min(contextMenu.y, (typeof window !== 'undefined' && Number.isFinite(window.innerHeight) ? window.innerHeight - 220 : contextMenu.y))),
          },
          onMouseDown: (event) => event.stopPropagation(),
        }, (() => {
          const menuNode = draft ? nodeById.get(contextMenu.nodeId) : null
          if (!menuNode) return null
          const siblings = orderedSiblings(draft, menuNode.parentId ?? null)
          const index = siblings.findIndex((item) => item.id === menuNode.id)
          return [
            h('button', { key: 'child', type: 'button', role: 'menuitem', onClick: () => addChildToNode(menuNode.id) }, '添加子节点'),
            h('button', { key: 'duplicate', type: 'button', role: 'menuitem', onClick: () => duplicateNodeById(menuNode.id) }, '复制节点及子节点'),
            h('button', { key: 'up', type: 'button', role: 'menuitem', disabled: index <= 0, onClick: () => moveNodeSiblingById(menuNode.id, -1) }, '上移'),
            h('button', { key: 'down', type: 'button', role: 'menuitem', disabled: index < 0 || index >= siblings.length - 1, onClick: () => moveNodeSiblingById(menuNode.id, 1) }, '下移'),
            h('div', { key: 'sep', className: 'sep' }),
            h('button', { key: 'delete', type: 'button', role: 'menuitem', className: 'danger', onClick: () => deleteNodeById(menuNode.id) }, '删除节点及子节点'),
          ]
        })()) : null,
      )
    }

    return {
      inject: ['slots', 'aurafolio', 'layout'],
      apply(ctx) {
        const prefs = ctx.aurafolio?.prefs
        const layout = ctx.layout ?? (typeof ctx.get === 'function' ? ctx.get('layout') : undefined)
        function NotesPanelGated(props) {
          const [prefsState, setPrefsState] = React.useState(() => (prefs && typeof prefs.get === 'function' ? prefs.get() : {}))
          React.useEffect(() => (
            prefs && typeof prefs.subscribe === 'function' ? prefs.subscribe(setPrefsState) : undefined
          ), [prefs])
          return h(NotesPanel, { ...props, disabled: Boolean(prefsState && prefsState.notesEnabled === false) })
        }
        function NotesHeaderAction() {
          return h('button', {
            type: 'button',
            'aria-label': '笔记',
            title: '打开工作区笔记',
            'data-auraf-notes-entry': '1',
            onClick: () => {
              try { layout?.selectPanel?.(PANEL_ID) } catch {}
            },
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
            h('path', {
              d: 'M4 2.5h5.2L12.5 5.8v7.7H4z M9.2 2.5v3.3h3.3 M6.2 8h4.1 M6.2 10.3h4.1',
              stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round', strokeLinejoin: 'round',
            })))
        }
        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: PANEL_ID,
        }, NotesPanelGated))
        let iconDispose = null
        let headerDispose = null
        let sidebarReady = false
        let headerReady = false
        const notesEnabled = () => !prefs || typeof prefs.get !== 'function' || prefs.get().notesEnabled !== false
        function syncSidebarEntry() {
          if (sidebarReady) {
            if (notesEnabled() && !iconDispose) {
              iconDispose = ctx.slots.register({
                name: 'sidebar.panellist',
                id: PANEL_ID,
                order: 34,
                label: () => '笔记',
              }, NotesIcon)
            } else if (!notesEnabled() && iconDispose) {
              try { iconDispose() } catch {}
              iconDispose = null
            }
          }
          if (headerReady) {
            if (notesEnabled() && !headerDispose) {
              headerDispose = ctx.slots.register({
                name: 'sidebar.workspaces.header.action',
                id: PANEL_ID,
                order: 20,
                label: () => '笔记',
              }, NotesHeaderAction)
            } else if (!notesEnabled() && headerDispose) {
              try { headerDispose() } catch {}
              headerDispose = null
            }
          }
        }
        ctx.slots.inject('sidebar.panellist', () => {
          sidebarReady = true
          syncSidebarEntry()
          return () => {
            sidebarReady = false
            if (iconDispose) {
              try { iconDispose() } catch {}
              iconDispose = null
            }
          }
        })
        ctx.slots.inject('sidebar.workspaces.header.action', () => {
          headerReady = true
          syncSidebarEntry()
          return () => {
            headerReady = false
            if (headerDispose) {
              try { headerDispose() } catch {}
              headerDispose = null
            }
          }
        })
        if (prefs && typeof prefs.subscribe === 'function') {
          ctx.effect(() => prefs.subscribe(syncSidebarEntry), 'aurafolio-notes: feature switch')
        }
      },
      __test: {
        buildLayout,
        addNode,
        removeNode,
        moveNode,
        moveNodeRelative,
        duplicateNode,
        searchNodes,
        nodeAncestors,
        orderedSiblings,
        addRelation,
        removeRelation,
        termRows,
        childrenByParent,
        NotesPanel,
      },
    }
  },
})
