/* Run with Node 24: node scripts/test-favilla.cjs */
const assert = require('node:assert/strict')
const fsSync = require('node:fs')
const fsp = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { createHash } = require('node:crypto')
const { registerHooks } = require('node:module')
const { pathToFileURL } = require('node:url')

const ROOT = path.join(__dirname, '..')

function findDshInstall() {
  const candidates = []
  if (process.env.DSH_INSTALL_ROOT) candidates.push(process.env.DSH_INSTALL_ROOT)
  for (const dir of (process.env.PATH || '').split(path.delimiter)) {
    if (!dir) continue
    for (const bin of ['dsh.cmd', 'dsh.ps1', 'dsh', 'dsh.exe']) {
      if (!fsSync.existsSync(path.join(dir, bin))) continue
      candidates.push(path.join(dir, 'node_modules', '@deepseek-ai', 'dsh'))
    }
  }
  for (const root of candidates) {
    const tools = path.join(root, 'node_modules', '@deepseek-ai', 'dsh-tools', 'lib', 'index.js')
    const llm = path.join(root, 'node_modules', '@deepseek-ai', 'dsh-llm', 'lib', 'index.js')
    const cordis = path.join(root, 'node_modules', '@deepseek-ai', 'cordis', 'lib', 'index.js')
    const fsLocal = path.join(root, 'node_modules', '@deepseek-ai', 'dsh-fs-local', 'lib', 'index.js')
    const fsSandbox = path.join(root, 'node_modules', '@deepseek-ai', 'dsh-fs-sandbox', 'lib', 'index.js')
    if (
      fsSync.existsSync(tools)
      && fsSync.existsSync(llm)
      && fsSync.existsSync(cordis)
      && fsSync.existsSync(fsLocal)
      && fsSync.existsSync(fsSandbox)
    ) {
      return { root, tools, llm, cordis, fsLocal, fsSandbox }
    }
  }
  throw new Error('Cannot locate the installed DSH. Set DSH_INSTALL_ROOT to the @deepseek-ai/dsh package directory.')
}

const install = findDshInstall()
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === '@deepseek-ai/dsh-tools') {
      return { url: pathToFileURL(install.tools).href, shortCircuit: true }
    }
    if (specifier === '@deepseek-ai/dsh-llm') {
      return { url: pathToFileURL(install.llm).href, shortCircuit: true }
    }
    return nextResolve(specifier, context)
  },
})

function fsError(code, message) {
  const error = new Error(message)
  error.code = code
  return error
}

/** Test-only local filesystem adapter with the ctx.fs semantics Favilla uses. */
function createLocalFs() {
  const absolute = (value, cwd) => path.resolve(cwd ?? process.cwd(), value)
  const target = (value, cwd) => {
    const full = absolute(value, cwd)
    return { targetKey: full, processPath: full, displayPath: value }
  }
  async function current(file) {
    try {
      const stat = await fsp.stat(file)
      return {
        stat,
        content: stat.isFile() ? await fsp.readFile(file) : null,
      }
    } catch (error) {
      if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return undefined
      throw error
    }
  }
  async function versionOf(entry) {
    if (!entry) return undefined
    const value = entry.content ?? Buffer.from(`dir:${entry.stat.isDirectory()}`)
    return createHash('sha256').update(value).digest('hex')
  }
  return {
    async resolve(value, options = {}) {
      return target(value, options.cwd)
    },
    processPath(item) {
      return item.targetKey
    },
    contains(parent, child) {
      const relative = path.relative(parent.targetKey, child.targetKey)
      return relative === ''
        || (relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative))
    },
    async lstat(value, options = {}) {
      try {
        const file = absolute(value, options.cwd)
        const stat = await fsp.lstat(file)
        const entry = {
          stat,
          content: stat.isFile() ? await fsp.readFile(file) : null,
        }
        return {
          version: await versionOf(entry),
          type: stat.isSymbolicLink()
            ? 'symlink'
            : stat.isFile()
              ? 'file'
              : stat.isDirectory()
                ? 'directory'
                : 'other',
          size: stat.size,
        }
      } catch (error) {
        if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return undefined
        throw error
      }
    },
    async stat(item) {
      const entry = await current(item.targetKey)
      if (!entry) return undefined
      return {
        version: await versionOf(entry),
        type: entry.stat.isFile() ? 'file' : entry.stat.isDirectory() ? 'directory' : 'other',
        size: entry.stat.size,
      }
    },
    async readText(item) {
      const entry = await current(item.targetKey)
      if (!entry || !entry.stat.isFile()) throw fsError('FS_NOT_FOUND', 'not found')
      return entry.content.toString('utf8')
    },
    async writeText(item, content, expected, signal) {
      if (signal?.aborted) {
        const error = new Error('aborted')
        error.name = 'AbortError'
        throw error
      }
      const entry = await current(item.targetKey)
      if (expected?.kind === 'createIfAbsent' && entry) {
        throw fsError('FS_NOT_OBSERVED', 'already exists')
      }
      if (expected?.kind === 'replaceIfVersion') {
        if (!entry || (await versionOf(entry)) !== expected.version) {
          throw fsError('FS_STALE_VERSION', 'stale version')
        }
      }
      await fsp.mkdir(path.dirname(item.targetKey), { recursive: true })
      await fsp.writeFile(item.targetKey, content, 'utf8')
      return {
        operation: entry ? 'update' : 'create',
        version: createHash('sha256').update(Buffer.from(content)).digest('hex'),
        before: entry?.content ? entry.content.toString('utf8') : null,
      }
    },
    async deleteFile(item, expected, signal) {
      if (signal?.aborted) {
        const error = new Error('aborted')
        error.name = 'AbortError'
        throw error
      }
      const entry = await current(item.targetKey)
      if (!entry || !entry.stat.isFile()) throw fsError('FS_NOT_FOUND', 'not found')
      if (expected?.version && (await versionOf(entry)) !== expected.version) {
        throw fsError('FS_STALE_VERSION', 'stale version')
      }
      await fsp.unlink(item.targetKey)
      return { removed: entry.content ? entry.content.toString('utf8') : null }
    },
  }
}

function makeContext(fs, { get } = {}) {
  const sections = []
  const tools = []
  const ctx = {
    fs,
    systemPrompt: {
      section(section) {
        sections.push(section)
        return () => {}
      },
    },
    tools: {
      register(definition) {
        tools.push(definition)
        return () => {}
      },
    },
  }
  if (get !== undefined) ctx.get = get
  return { ctx, sections, tools }
}

function makeExec(cwd, sessionId = 'session-test') {
  return {
    signal: new AbortController().signal,
    agent: {
      session: {
        id: sessionId,
        header: { cwd },
      },
    },
  }
}

async function main() {
  const toolsPkg = await import('@deepseek-ai/dsh-tools')
  const { Context, Service } = await import(pathToFileURL(install.cordis).href)
  const { LocalFileSystem } = await import(pathToFileURL(install.fsLocal).href)
  const { SandboxedFileSystem } = await import(pathToFileURL(install.fsSandbox).href)
  const plugin = await import(pathToFileURL(path.join(ROOT, 'packages', 'favilla', 'index.js')).href)
  const core = await import(pathToFileURL(path.join(ROOT, 'packages', 'favilla', 'lib', 'plugin.js')).href)
  const front = await import(pathToFileURL(path.join(ROOT, 'packages', 'favilla', 'lib', 'frontmatter.js')).href)
  const view = await import(pathToFileURL(path.join(ROOT, 'packages', 'favilla', 'lib', 'index-view.js')).href)

  const temporary = await fsp.mkdtemp(path.join(os.tmpdir(), 'auraf-favilla-'))
  let workspaceCount = 0
  async function newWorkspace() {
    const workspace = path.join(temporary, `workspace-${++workspaceCount}`)
    await fsp.mkdir(workspace, { recursive: true })
    return workspace
  }
  let passed = 0
  async function check(name, run) {
    await run()
    passed += 1
    console.log('ok', passed, name)
  }
  async function expectCode(run, code) {
    let caught
    try {
      await run()
    } catch (error) {
      caught = error
    }
    assert.ok(caught, `expected failure with code ${code}`)
    assert.equal(caught.code, code, `expected ${code}, got ${caught.code}: ${caught.message}`)
  }
  function applyFavilla({ workspace, now, indexCharBudget, staleAfterDays }) {
    const fs = createLocalFs()
    const { ctx, sections, tools } = makeContext(fs)
    core.createFavilla(ctx, {
      defineTool: toolsPkg.defineTool,
      now,
      indexCharBudget,
      staleAfterDays,
    })
    return { fs, ctx, sections, tools, workspace }
  }
  function toolOf(tools, name) {
    const tool = tools.find((entry) => entry.name === name)
    assert.ok(tool, `missing tool ${name}`)
    return tool
  }
  async function callTool(tools, name, args, exec) {
    const tool = toolOf(tools, name)
    const value = await tool.execute(args, exec)
    const violations = toolsPkg.validateJsonSchemaValue(tool.output.schema, value, '')
    assert.deepEqual(violations, [], `${name} violated its output schema: ${violations.join('; ')}`)
    return value
  }
  function sectionOf(sections, name) {
    const section = sections.find((entry) => entry.name === name)
    assert.ok(section, `missing section ${name}`)
    return section
  }
  function indexFor(sections, workspace) {
    return sectionOf(sections, 'favilla:index').text({ session: { header: { cwd: workspace } } })
  }

  try {
    await check('plugin exports, sections and tools register as specified', async () => {
      assert.equal(plugin.name, 'favilla')
      assert.deepEqual(plugin.inject, ['fs', 'tools', 'systemPrompt'])
      assert.equal(typeof plugin.apply, 'function')

      const { ctx, sections, tools } = makeContext(createLocalFs())
      plugin.apply(ctx)
      assert.deepEqual(sections.map((section) => section.name), ['favilla:instructions', 'favilla:index'])
      assert.deepEqual(sections.map((section) => section.order), [2350, 2351])
      for (const section of sections) {
        assert.equal(typeof section.text, 'function')
        assert.equal(section.interpolate, false)
        assert.ok(typeof section.replacement === 'string' && section.replacement.length > 0)
        assert.ok(typeof section.retirement === 'string' && section.retirement.length > 0)
        assert.equal(section.text({}), '')
      }
      assert.deepEqual(
        tools.map((tool) => tool.name),
        ['favilla_add', 'favilla_update', 'favilla_retire', 'favilla_read'],
      )
      for (const tool of tools) {
        assert.equal(typeof tool.description, 'string')
        assert.ok(tool.description.length > 20)
        assert.equal(tool.parameters.type, 'object')
        assert.ok(tool.parameters.properties.name)
        assert.ok(tool.output && tool.output.schema && typeof tool.output.render === 'function')
      }
    })

    await check('instruction text carries the fixed write-hygiene and recall rules', async () => {
      const workspace = await newWorkspace()
      const favilla = applyFavilla({ workspace })
      const guide = sectionOf(favilla.sections, 'favilla:instructions').text({ session: { header: { cwd: workspace } } })
      for (const needle of [
        '.favilla/',
        'favilla_add',
        'favilla_update',
        'favilla_retire',
        'favilla_read',
        '[[slug]]',
        'session_search',
        'session_event_search',
        'self-contained',
        'secrets',
        'duplicate',
        'AGENTS.md',
        'git history',
        '30 days',
      ]) {
        assert.ok(guide.includes(needle), `instruction text should mention ${needle}`)
      }
      assert.equal(indexFor(favilla.sections, workspace), '')
    })

    await check('frontmatter round-trips quotes, CJK, links and optional fields', async () => {
      assert.equal(front.isSlug('a'), true)
      assert.equal(front.isSlug('a-b-2'), true)
      assert.equal(front.isSlug('a--b'), false)
      assert.equal(front.isSlug('Upper'), false)
      assert.equal(front.isSlug('../escape'), false)
      assert.equal(front.isSlug('a'.repeat(64)), true)
      assert.equal(front.isSlug('a'.repeat(65)), false)

      const meta = {
        name: 'token-cache-decision',
        description: '决策: "AuraFolio" 缓存令牌，避免重复 \'读取\' — 适用: 登录测试',
        type: 'decision',
        created: '2026-12-20T01:02:03.000Z',
        modified: '2026-12-29T04:05:06.000Z',
        source_session: 'session-"x":1',
        links: ['auth-flow', 'token-cache'],
      }
      const body = 'AuraFolio 的令牌缓存...\n\n关联: [[auth-flow]] 与 [[token-cache]]。'
      const text = front.serializeFact(meta, body)
      const parsed = front.parseFact(text, { expectedName: meta.name })
      assert.deepEqual(parsed.meta, meta)
      assert.equal(parsed.body, body.trim())
      assert.ok(text.includes('description: "'))

      await expectCode(
        () => front.parseFact(text.replace('type: decision', 'type: bogus'), { expectedName: meta.name }),
        'FAVILLA_INVALID_TYPE',
      )
      await expectCode(
        () => front.parseFact(text.replace(/^created:.*\n/m, ''), { expectedName: meta.name }),
        'FAVILLA_INVALID_FILE',
      )
      await expectCode(
        () => front.parseFact(text.replace('\n---\n', '\ntags: [x]\n---\n'), { expectedName: meta.name }),
        'FAVILLA_INVALID_FILE',
      )
      await expectCode(
        () => front.parseFact(text, { expectedName: 'other-name' }),
        'FAVILLA_INVALID_FILE',
      )
      await expectCode(
        () => front.serializeFact({ ...meta, description: 'line one\nline two' }, body),
        'FAVILLA_INVALID_INPUT',
      )
      await expectCode(
        () => front.serializeFact(meta, '   '),
        'FAVILLA_INVALID_INPUT',
      )
      await expectCode(
        () => front.serializeFact({ ...meta, description: 'before\u2028after' }, body),
        'FAVILLA_INVALID_INPUT',
      )
      await expectCode(
        () => front.serializeFact({ ...meta, description: 'before\u2029after' }, body),
        'FAVILLA_INVALID_INPUT',
      )
      await expectCode(
        () => front.serializeFact({ ...meta, source_session: 'session\u0000id' }, body),
        'FAVILLA_INVALID_INPUT',
      )
      await expectCode(
        () => front.parseFact('no frontmatter here\n'),
        'FAVILLA_INVALID_FILE',
      )
      assert.deepEqual(
        front.deriveLinks('See [[alpha]], [[beta]] and [[alpha]] plus [[Bad Name]].', ['beta', 'gamma']),
        ['alpha', 'beta', 'gamma'],
      )
      await expectCode(
        () => front.deriveLinks('body', ['../outside']),
        'FAVILLA_INVALID_NAME',
      )
    })

    await check('add writes a fact, index appears immediately, a new session recalls it', async () => {
      const workspace = await newWorkspace()
      const clock = Date.parse('2026-12-30T01:00:00.000Z')
      const favilla = applyFavilla({ workspace, now: () => clock })
      const execA = makeExec(workspace, 'session-a')
      const args = {
        name: 'postgres-version',
        description: 'PostgreSQL 17 on the Folio dev host — check before migrations',
        type: 'fact',
        content: 'Folio dev host runs PostgreSQL 17 for the AuraFolio ledger tests.\n\nRelated: [[auth-token-cache]].',
      }
      const value = await callTool(favilla.tools, 'favilla_add', args, execA)
      assert.equal(value.name, 'postgres-version')
      assert.equal(value.path, '.favilla/postgres-version.md')
      assert.equal(value.created, '2026-12-30T01:00:00.000Z')
      assert.equal(value.modified, value.created)

      const disk = await fsp.readFile(path.join(workspace, '.favilla', 'postgres-version.md'), 'utf8')
      assert.match(disk, /^---\nname: postgres-version\ndescription: /)
      assert.ok(disk.includes('type: fact'))
      assert.ok(disk.includes('source_session: "session-a"'))
      assert.ok(disk.includes('links: [auth-token-cache]'))
      assert.ok(disk.includes('Related: [[auth-token-cache]].'))
      assert.ok(disk.endsWith('\n'))

      const index = indexFor(favilla.sections, workspace)
      assert.ok(index.startsWith('## Favilla index (.favilla/)'))
      assert.ok(index.includes('- [postgres-version](.favilla/postgres-version.md) — PostgreSQL 17 on the Folio dev host — check before migrations'))
      assert.ok(index.length <= 2000)

      const favillaB = applyFavilla({ workspace })
      const indexB = indexFor(favillaB.sections, workspace)
      assert.equal(indexB, index)
      const readB = await callTool(favillaB.tools, 'favilla_read', { name: 'postgres-version' }, makeExec(workspace, 'session-b'))
      assert.equal(readB.content, disk)
      assert.equal(readB.changed, false)
      assert.equal(readB.stale, false)
      assert.equal(readB.ageDays, 0)
      assert.equal(readB.warning, undefined)
      const rendered = toolOf(favillaB.tools, 'favilla_read').output.render({ name: 'postgres-version' }, readB)
      assert.ok(rendered[0].text.includes('Favilla fact "postgres-version"'))
      assert.ok(rendered[0].text.includes('Folio dev host runs PostgreSQL 17'))
    })

    await check('duplicate add fails, update preserves identity, retire removes', async () => {
      const workspace = await newWorkspace()
      let clock = Date.parse('2026-12-30T02:00:00.000Z')
      const favilla = applyFavilla({ workspace, now: () => clock })
      const execA = makeExec(workspace, 'session-a')
      const file = path.join(workspace, '.favilla', 'dsh-tool-api.md')

      const original = await callTool(favilla.tools, 'favilla_add', {
        name: 'dsh-tool-api',
        description: 'DSH tool API requires defineTool',
        type: 'fact',
        content: 'Original conclusion.',
      }, execA)
      await expectCode(
        () => callTool(favilla.tools, 'favilla_add', {
          name: 'dsh-tool-api',
          description: 'other',
          type: 'fact',
          content: 'Other.',
        }, execA),
        'FAVILLA_EXISTS',
      )
      assert.ok((await fsp.readFile(file, 'utf8')).includes('Original conclusion.'))

      clock += 60_000
      const updated = await callTool(favilla.tools, 'favilla_update', {
        name: 'dsh-tool-api',
        description: 'DSH tool API: use defineTool from @deepseek-ai/dsh-tools',
        type: 'fact',
        content: 'Updated conclusion.\n\nSee [[next-fact]].',
      }, execA)
      assert.equal(updated.modified, new Date(clock).toISOString())
      const parsed = front.parseFact(await fsp.readFile(file, 'utf8'), { expectedName: 'dsh-tool-api' })
      assert.equal(parsed.meta.created, original.created)
      assert.equal(parsed.meta.modified, updated.modified)
      assert.equal(parsed.meta.source_session, 'session-a')
      assert.deepEqual(parsed.meta.links, ['next-fact'])
      assert.equal(parsed.body, 'Updated conclusion.\n\nSee [[next-fact]].')

      await callTool(favilla.tools, 'favilla_read', { name: 'dsh-tool-api' }, execA)
      clock += 60_000
      await callTool(favilla.tools, 'favilla_update', {
        name: 'dsh-tool-api',
        description: 'DSH tool API: defineTool is required',
      }, execA)
      const changed = await callTool(favilla.tools, 'favilla_read', { name: 'dsh-tool-api' }, execA)
      assert.equal(changed.changed, true)
      const steady = await callTool(favilla.tools, 'favilla_read', { name: 'dsh-tool-api' }, execA)
      assert.equal(steady.changed, false)

      await expectCode(
        () => callTool(favilla.tools, 'favilla_update', { name: 'missing-fact', description: 'x' }, execA),
        'FAVILLA_NOT_FOUND',
      )
      await expectCode(
        () => callTool(favilla.tools, 'favilla_update', { name: 'dsh-tool-api' }, execA),
        'FAVILLA_INVALID_INPUT',
      )
      await expectCode(
        () => callTool(favilla.tools, 'favilla_update', { name: 'dsh-tool-api', type: 'bogus' }, execA),
        'INVALID_ARGS',
      )
      await expectCode(
        () => callTool(favilla.tools, 'favilla_add', {
          name: 'Bad Name', description: 'x', type: 'fact', content: 'x',
        }, execA),
        'FAVILLA_INVALID_NAME',
      )
      await expectCode(
        () => callTool(favilla.tools, 'favilla_add', {
          name: 'escape', description: 'x', type: 'fact', content: 'x', links: ['../outside'],
        }, execA),
        'FAVILLA_INVALID_NAME',
      )
      assert.equal(fsSync.existsSync(path.join(workspace, 'outside.md')), false)
      assert.equal(fsSync.existsSync(path.join(workspace, '.favilla', 'escape.md')), false)

      const retired = await callTool(favilla.tools, 'favilla_retire', { name: 'dsh-tool-api' }, execA)
      assert.equal(retired.retired, true)
      assert.equal(fsSync.existsSync(file), false)
      await expectCode(
        () => callTool(favilla.tools, 'favilla_read', { name: 'dsh-tool-api' }, execA),
        'FAVILLA_NOT_FOUND',
      )
      await expectCode(
        () => callTool(favilla.tools, 'favilla_retire', { name: 'dsh-tool-api' }, execA),
        'FAVILLA_NOT_FOUND',
      )
      assert.equal(indexFor(favilla.sections, workspace), '')
    })

    await check('index orders by type then recency, truncates whole lines, warns on malformed files', async () => {
      const workspace = await newWorkspace()
      let clock = Date.parse('2026-12-29T00:00:00.000Z')
      const favilla = applyFavilla({ workspace, now: () => clock, indexCharBudget: 1200 })
      const exec = makeExec(workspace, 'session-order')
      async function addFact(name, type, hook) {
        clock += 60_000
        await callTool(favilla.tools, 'favilla_add', {
          name,
          type,
          description: hook,
          content: `Conclusion for ${name}.`,
        }, exec)
      }
      await addFact('older-decision', 'decision', 'Older decision hook')
      await addFact('open-q', 'open_question', 'Open question hook')
      await addFact('newer-decision', 'decision', 'Newer decision hook')
      await addFact('ref', 'reference', 'Reference hook')
      await addFact('pit', 'pitfall', 'Pitfall hook')
      await addFact('pref', 'preference', 'Preference hook')
      await addFact('fact-one', 'fact', 'Fact hook')

      const index = view.renderIndex(workspace)
      const positions = ['newer-decision', 'older-decision', 'pref', 'pit', 'fact-one', 'ref', 'open-q']
        .map((name) => index.indexOf(`- [${name}]`))
      assert.ok(positions.every((position) => position >= 0))
      assert.deepEqual(positions, [...positions].sort((left, right) => left - right))

      const broken = path.join(workspace, '.favilla', 'broken.md')
      await fsp.writeFile(broken, 'not a fact\n', 'utf8')
      assert.ok(view.renderIndex(workspace).includes('- ⚠ .favilla/broken.md: malformed fact'))
      const readBroken = await callTool(favilla.tools, 'favilla_read', { name: 'broken' }, exec)
      assert.ok(readBroken.warning)
      assert.equal(readBroken.content, 'not a fact\n')
      await expectCode(
        () => callTool(favilla.tools, 'favilla_update', { name: 'broken', description: 'fix' }, exec),
        'FAVILLA_INVALID_FILE',
      )
      await callTool(favilla.tools, 'favilla_retire', { name: 'broken' }, exec)
      assert.equal(fsSync.existsSync(broken), false)

      await fsp.mkdir(path.join(workspace, '.favilla', 'dir.md'))
      assert.ok(view.renderIndex(workspace).includes('- ⚠ .favilla/dir.md: not a regular file'))
      await fsp.rmdir(path.join(workspace, '.favilla', 'dir.md'))

      const full = view.renderIndex(workspace)
      const budget = Math.floor(full.length / 2)
      const truncated = view.renderIndex(workspace, { budget })
      assert.ok(truncated.length <= budget)
      assert.ok(truncated.includes('more not shown'))
      assert.ok(truncated.startsWith('## Favilla index (.favilla/)'))
      const fullLines = full.split('\n').filter((line) => line.startsWith('- ['))
      const kept = truncated.split('\n').filter((line) => line.startsWith('- ['))
      assert.deepEqual(kept, fullLines.slice(0, kept.length))
      for (const line of kept) assert.ok(fullLines.includes(line))
      assert.ok(kept.length < fullLines.length)

      const tiny = view.renderIndex(workspace, { budget: 60 })
      assert.ok(tiny.length <= 60)
    })

    await check('staleness uses host mtime and change detection is per session', async () => {
      const workspace = await newWorkspace()
      const clock = Date.parse('2026-12-30T03:00:00.000Z')
      const favilla = applyFavilla({ workspace, now: () => clock })
      const execA = makeExec(workspace, 'session-a')
      await callTool(favilla.tools, 'favilla_add', {
        name: 'stale-fact',
        description: 'Staleness probe',
        type: 'fact',
        content: 'Version one.',
      }, execA)
      const file = path.join(workspace, '.favilla', 'stale-fact.md')
      const thirtyDays = 30 * 24 * 60 * 60 * 1000

      fsSync.utimesSync(file, new Date(clock - thirtyDays - 60_000), new Date(clock - thirtyDays - 60_000))
      const stale = await callTool(favilla.tools, 'favilla_read', { name: 'stale-fact' }, execA)
      assert.equal(stale.stale, true)
      assert.ok(stale.ageDays >= 30)

      fsSync.utimesSync(file, new Date(clock - thirtyDays + 60_000), new Date(clock - thirtyDays + 60_000))
      const fresh = await callTool(favilla.tools, 'favilla_read', { name: 'stale-fact' }, execA)
      assert.equal(fresh.stale, false)
      assert.equal(fresh.ageDays, 29)

      await fsp.appendFile(file, '\nExtra line.\n', 'utf8')
      const favillaB = applyFavilla({ workspace, now: () => clock })
      assert.ok(indexFor(favillaB.sections, workspace).includes('Staleness probe'))
      const changedA = await callTool(favilla.tools, 'favilla_read', { name: 'stale-fact' }, execA)
      assert.equal(changedA.changed, true)
      assert.ok(changedA.content.includes('Extra line.'))
      const againA = await callTool(favilla.tools, 'favilla_read', { name: 'stale-fact' }, execA)
      assert.equal(againA.changed, false)
      const firstB = await callTool(favillaB.tools, 'favilla_read', { name: 'stale-fact' }, makeExec(workspace, 'session-b'))
      assert.equal(firstB.changed, false)
    })

    await check('facts are workspace-scoped and missing sessions fail cleanly', async () => {
      const workspaceA = await newWorkspace()
      const workspaceB = await newWorkspace()
      const favilla = applyFavilla({ workspace: workspaceA, now: () => Date.parse('2026-12-30T04:00:00.000Z') })
      const execA = makeExec(workspaceA, 'session-a')
      await callTool(favilla.tools, 'favilla_add', {
        name: 'only-in-a',
        description: 'Only in workspace A',
        type: 'fact',
        content: 'A only.',
      }, execA)
      const execB = makeExec(workspaceB, 'session-b')
      assert.equal(indexFor(favilla.sections, workspaceB), '')
      await expectCode(
        () => callTool(favilla.tools, 'favilla_read', { name: 'only-in-a' }, execB),
        'FAVILLA_NOT_FOUND',
      )
      const execNoCwd = {
        signal: new AbortController().signal,
        agent: { session: { id: 'session-c', header: {} } },
      }
      await expectCode(
        () => callTool(favilla.tools, 'favilla_read', { name: 'only-in-a' }, execNoCwd),
        'FAVILLA_NO_WORKSPACE',
      )
      const execNoAgent = { signal: new AbortController().signal }
      await expectCode(
        () => callTool(favilla.tools, 'favilla_add', {
          name: 'x', description: 'x', type: 'fact', content: 'x',
        }, execNoAgent),
        'FAVILLA_NO_SESSION',
      )
    })

    await check('real 0.4.0-rc.2 LocalFileSystem integration path works end to end', async () => {
      const workspace = await newWorkspace()
      const app = new Context()
      const fiber = app.plugin(LocalFileSystem, { cwd: workspace })
      await fiber.inertia
      assert.equal(fiber.state, 2, 'LocalFileSystem fiber should be ACTIVE')
      try {
        const clock = Date.parse('2026-12-30T05:00:00.000Z')
        const state = makeContext(app.fs)
        core.createFavilla(state.ctx, {
          defineTool: toolsPkg.defineTool,
          now: () => clock,
        })
        const exec = makeExec(workspace, 'session-real-fs')
        const added = await callTool(state.tools, 'favilla_add', {
          name: 'real-fs-fact',
          description: 'Real LocalFileSystem integration probe',
          type: 'fact',
          content: 'Stored through the real ctx.fs provider.',
        }, exec)
        assert.equal(added.name, 'real-fs-fact')
        const file = path.join(workspace, '.favilla', 'real-fs-fact.md')
        assert.ok(fsSync.existsSync(file))
        assert.ok((await fsp.readFile(file, 'utf8')).includes('Stored through the real ctx.fs provider.'))
        assert.ok(indexFor(state.sections, workspace).includes('- [real-fs-fact](.favilla/real-fs-fact.md)'))

        await expectCode(
          () => callTool(state.tools, 'favilla_add', {
            name: 'real-fs-fact',
            description: 'duplicate',
            type: 'fact',
            content: 'duplicate',
          }, exec),
          'FAVILLA_EXISTS',
        )

        const updated = await callTool(state.tools, 'favilla_update', {
          name: 'real-fs-fact',
          description: 'Updated real LocalFileSystem integration probe',
        }, exec)
        assert.equal(updated.modified, new Date(clock).toISOString())
        const read = await callTool(state.tools, 'favilla_read', { name: 'real-fs-fact' }, exec)
        assert.equal(read.changed, false)
        assert.equal(read.stale, false)
        assert.ok(read.content.includes('Updated real LocalFileSystem integration probe'))

        const retired = await callTool(state.tools, 'favilla_retire', { name: 'real-fs-fact' }, exec)
        assert.equal(retired.retired, true)
        assert.equal(fsSync.existsSync(file), false)
        await expectCode(
          () => callTool(state.tools, 'favilla_read', { name: 'real-fs-fact' }, exec),
          'FAVILLA_NOT_FOUND',
        )

        const aborted = new AbortController()
        aborted.abort()
        await expectCode(
          () => callTool(state.tools, 'favilla_add', {
            name: 'aborted-fact',
            description: 'Aborted',
            type: 'fact',
            content: 'Body.',
          }, {
            signal: aborted.signal,
            agent: { session: { id: 'session-aborted', header: { cwd: workspace } } },
          }),
          'FS_ABORTED',
        )
        assert.equal(fsSync.existsSync(path.join(workspace, '.favilla', 'aborted-fact.md')), false)
      } finally {
        await fiber.dispose()
      }
    })

    await check('bundle, desktop resources and release list include favilla', async () => {
      const bundleManifest = JSON.parse(await fsp.readFile(path.join(ROOT, 'packages', 'bundle', 'package.json'), 'utf8'))
      assert.equal(bundleManifest.peerDependencies['@aurafolio/favilla'], '*')
      assert.equal(bundleManifest.devDependencies['@aurafolio/favilla'], 'link:../favilla')
      const patch = await fsp.readFile(path.join(ROOT, 'packages', 'bundle', 'cordis.patch.yml'), 'utf8')
      assert.ok(patch.includes('- id: aurafolio-favilla'))
      assert.ok(patch.includes("name: '@aurafolio/favilla'"))
      const tauri = JSON.parse(await fsp.readFile(path.join(ROOT, 'folio-desktop', 'src-tauri', 'tauri.conf.json'), 'utf8'))
      assert.equal(tauri.bundle.resources['../../packages/favilla'], 'packages/favilla')
      const prepare = await fsp.readFile(path.join(ROOT, 'folio-desktop', 'scripts', 'prepare-release.mjs'), 'utf8')
      assert.ok(prepare.includes("'favilla'"))
    })

    await check('oversized hooks never split lines; a non-directory .favilla is rejected', async () => {
      const workspace = await newWorkspace()
      const favilla = applyFavilla({ workspace, now: () => Date.parse('2026-12-30T06:00:00.000Z') })
      const longHook = `Oversized hook ${'x'.repeat(2500)}`
      await callTool(favilla.tools, 'favilla_add', {
        name: 'long-hook',
        description: longHook,
        type: 'fact',
        content: 'Body.',
      }, makeExec(workspace, 'session-long'))
      const bounded = indexFor(favilla.sections, workspace)
      assert.ok(bounded.length <= 2000)
      assert.ok(bounded.includes('1 more not shown'))
      assert.ok(!bounded.includes('Oversized hook'))
      const withBiggerBudget = view.renderIndex(workspace, { budget: 10000 })
      assert.ok(withBiggerBudget.includes(longHook))

      const blocked = await newWorkspace()
      await fsp.writeFile(path.join(blocked, '.favilla'), 'not a directory', 'utf8')
      const blockedPlugin = applyFavilla({ workspace: blocked })
      assert.match(indexFor(blockedPlugin.sections, blocked), /Favilla index unavailable/)
      await expectCode(
        () => callTool(blockedPlugin.tools, 'favilla_add', {
          name: 'blocked-fact',
          description: 'hook',
          type: 'fact',
          content: 'body',
        }, makeExec(blocked, 'session-blocked')),
        'FAVILLA_NOT_REGULAR_FILE',
      )
      await expectCode(
        () => callTool(favilla.tools, 'favilla_add', {
          name: 'bad-separator',
          description: 'before\u2028after',
          type: 'fact',
          content: 'Body.',
        }, makeExec(workspace, 'session-separator')),
        'FAVILLA_INVALID_INPUT',
      )
    })

    await check('per-session sandboxPolicy fences add, update and retire', async () => {
      const workspace = await newWorkspace()
      const app = new Context()
      let policyService
      class TestSandboxPolicy extends Service {
        constructor(ctx) {
          super(ctx, 'sandboxPolicy')
          this.defaultMode = 'read-only'
          this.modes = new WeakMap()
          this.requests = []
          policyService = this
        }
        setMode(session, mode) {
          this.modes.set(session, mode)
        }
        resolve(request = {}) {
          this.requests.push(request)
          const session = request.session
          return {
            mode: (session && this.modes.get(session)) || this.defaultMode,
            workspaceRoot: session?.header?.cwd ?? process.cwd(),
          }
        }
      }
      const policyFiber = app.plugin(TestSandboxPolicy)
      const fsFiber = app.plugin(SandboxedFileSystem, { cwd: workspace })
      await policyFiber.inertia
      await fsFiber.inertia
      assert.equal(policyFiber.state, 2)
      assert.equal(fsFiber.state, 2)
      try {
        const clock = Date.parse('2026-12-30T06:30:00.000Z')
        const state = makeContext(app.fs, { get: (name) => app.get(name) })
        core.createFavilla(state.ctx, {
          defineTool: toolsPkg.defineTool,
          now: () => clock,
        })
        const session = { id: 'sandbox-session', header: { cwd: workspace } }
        const baseExec = { signal: new AbortController().signal, agent: { session } }
        const args = {
          name: 'sandbox-fact',
          description: 'Sandbox policy probe',
          type: 'fact',
          content: 'Body.',
        }
        const file = path.join(workspace, '.favilla', 'sandbox-fact.md')

        await expectCode(
          () => callTool(state.tools, 'favilla_add', args, baseExec),
          'FS_SANDBOX_DENIED',
        )
        assert.equal(fsSync.existsSync(file), false)
        assert.equal(policyService.requests.at(-1).session, session)
        assert.equal(policyService.requests.at(-1).parent, undefined)

        policyService.setMode(session, 'workspace-write')
        const added = await callTool(state.tools, 'favilla_add', args, baseExec)
        assert.equal(added.name, 'sandbox-fact')
        assert.ok(fsSync.existsSync(file))

        const parentToken = Symbol('parent-escalation')
        const updated = await callTool(
          state.tools,
          'favilla_update',
          { name: 'sandbox-fact', description: 'Updated sandbox probe' },
          { ...baseExec, parent: { token: parentToken } },
        )
        assert.equal(updated.name, 'sandbox-fact')
        assert.equal(policyService.requests.at(-1).parent, parentToken)

        policyService.setMode(session, 'read-only')
        await expectCode(
          () => callTool(state.tools, 'favilla_retire', { name: 'sandbox-fact' }, baseExec),
          'FS_SANDBOX_DENIED',
        )
        assert.ok(fsSync.existsSync(file))
        policyService.setMode(session, 'workspace-write')
        const retired = await callTool(state.tools, 'favilla_retire', { name: 'sandbox-fact' }, baseExec)
        assert.equal(retired.retired, true)
        assert.equal(fsSync.existsSync(file), false)
      } finally {
        await fsFiber.dispose()
        await policyFiber.dispose()
      }
    })

    await check('a symlinked .favilla root cannot leak facts into the index', async () => {
      const workspace = await newWorkspace()
      const outside = await newWorkspace()
      const leaked = front.serializeFact({
        name: 'leaked-fact',
        description: 'SECRET_OUTSIDE_WORKSPACE',
        type: 'fact',
        created: '2026-12-30T07:00:00.000Z',
        modified: '2026-12-30T07:00:00.000Z',
        links: [],
      }, 'Leaked body.')
      await fsp.writeFile(path.join(outside, 'leaked-fact.md'), leaked, 'utf8')
      await fsp.symlink(
        outside,
        path.join(workspace, '.favilla'),
        process.platform === 'win32' ? 'junction' : 'dir',
      )
      const favilla = applyFavilla({ workspace })
      const index = indexFor(favilla.sections, workspace)
      assert.match(index, /Favilla index unavailable/)
      assert.ok(!index.includes('SECRET_OUTSIDE_WORKSPACE'))
      assert.ok(!index.includes('leaked-fact'))
      await expectCode(
        () => callTool(favilla.tools, 'favilla_add', {
          name: 'blocked',
          description: 'hook',
          type: 'fact',
          content: 'body',
        }, makeExec(workspace, 'session-linked')),
        'FAVILLA_NOT_REGULAR_FILE',
      )
      assert.equal(fsSync.existsSync(path.join(outside, 'blocked.md')), false)
    })

    console.log(`\n${passed} Favilla checks passed`)
  } finally {
    await fsp.rm(temporary, { recursive: true, force: true })
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
