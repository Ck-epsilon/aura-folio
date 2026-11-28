const base = 'E:/workspaces/deepseekharness'
const agents = base + '/AGENTS.md'
const read = (path) => window.__aurafBridge.enqueue({ op: 'read', path })
const write = (path, data) => window.__aurafBridge.enqueue({ op: 'write', path, data })
const markers = (text) => (text.match(/<!-- aurafolio:memory -->/g) || []).length
const endings = (text) => (text.match(/<!-- \/aurafolio:memory -->/g) || []).length
const out = {}

const before = await read(agents)
out.before = { lines: before.split(/\r?\n/).length, markers: markers(before), endings: endings(before), length: before.length }

// Two more "opens" must not append anything.
out.second = await window.__aurafEnsureAgents(base)
out.third = await window.__aurafEnsureAgents(base)
const after = await read(agents)
out.unchangedByIdempotentCalls = after === before

// Append path: an existing foreign AGENTS.md is preserved, gets the marker block,
// and its old bytes are backed up first.
const custom = '# Custom workspace rules\n\n- keep me\n'
await write(agents, custom)
const appended = await window.__aurafEnsureAgents(base)
out.appendResult = appended
const withBlock = await read(agents)
out.customPreserved = withBlock.indexOf('- keep me') >= 0
out.markerCountAfterAppend = markers(withBlock)
out.endCountAfterAppend = endings(withBlock)
out.backupFile = appended && appended.backup ? appended.backup : null
if (out.backupFile) {
  const backupText = await read(base + '/.aurafolio/backups/' + out.backupFile)
  out.backupMatchesOriginal = backupText === custom
}

// Put the created protocol document back, exactly as the first run left it.
await write(agents, before)
const restored = await read(agents)
out.restoredExactly = restored === before
out.finalMarkers = markers(restored)
out.finalEndings = endings(restored)
out.afterRestore = await window.__aurafEnsureAgents(base)
out.finalUnchanged = (await read(agents)) === before
return out
