import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'

const ROOT = path.resolve(import.meta.dirname, '..')
const CHROME_CANDIDATES = [
  process.env.FOLIO_TEST_CHROME,
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
].filter(Boolean)
const chromePath = CHROME_CANDIDATES.find((candidate) => existsSync(candidate))

const CHROME_CSS = readFileSync(path.join(ROOT, 'src-tauri/src/window_chrome/chrome.css'), 'utf8')
const CHROME_JS = readFileSync(path.join(ROOT, 'src-tauri/src/window_chrome/chrome.js'), 'utf8')
  .replace('__FOLIO_CHROME_CSS__', JSON.stringify(CHROME_CSS))

const STUB = `
  window.__TAURI_INTERNALS__ = {
    metadata: { currentWindow: { label: 'main' } },
    invoke: function () { return Promise.resolve(false) }
  };
`

function page(scenario) {
  const header = scenario === 'no-header' ? '' : scenario === 'short-header'
    ? `<header id="page-header" style="height:48px;display:flex;justify-content:space-between;align-items:center;padding:0 18px;box-sizing:border-box"><span>会话</span><button id="new-note">新建</button></header>`
    : `<header id="page-header" style="height:92px;display:flex;justify-content:space-between;align-items:flex-start;padding:14px 18px 11px;box-sizing:border-box"><div><div>kicker</div><h1 style="margin:0;font-size:28px;line-height:1.05">笔记</h1><p style="margin:5px 0 0;font-size:11.5px">工作区级笔记</p></div><div class="actions" style="display:flex;align-items:center;gap:6px"><button id="new-note" style="min-height:30px">＋ 新建笔记</button></div></header>`
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    html,body{margin:0;height:100%;} body{font-family:"Microsoft YaHei UI",sans-serif;font-size:13px;line-height:1.5;}
    .frame{display:grid;grid-template-columns:300px minmax(0,1fr);height:100vh;}
    .main{display:flex;flex-direction:column;min-width:0;min-height:0;overflow:hidden;}
  </style><script>${STUB}</script></head><body>
    <div class="frame"><div class="sidebar"></div><div class="main">${header}<div>正文</div></div></div>
    <script>${CHROME_JS}</script>
    <script>
      document.addEventListener('DOMContentLoaded', function () {
        var header = document.getElementById('page-header');
        var button = document.getElementById('new-note');
        var fallback = document.getElementById('folio-shell-drag-fallback');
        var chrome = document.getElementById('folio-shell-window-chrome');
        var hr = header ? header.getBoundingClientRect() : null;
        var br = button ? button.getBoundingClientRect() : null;
        var fr = fallback.getBoundingClientRect();
        var cr = chrome.getBoundingClientRect();
        var hit = null;
        if (button) {
          var x = br.left + br.width / 2;
          var top = document.elementFromPoint(x, br.top + br.height / 2);
          var bottom = document.elementFromPoint(x, br.bottom - 2);
          hit = { center: top && top.id, bottom: bottom && bottom.id };
        }
        var result = {
          noHeaderFlag: document.documentElement.hasAttribute('data-folio-window-no-header'),
          header: header ? {
            height: hr.height,
            reserve: header.getAttribute('data-folio-window-reserve'),
            drag: header.getAttribute('data-tauri-drag-region'),
            paddingRight: getComputedStyle(header).paddingRight
          } : null,
          button: button ? { left: br.left, right: br.right, top: br.top, bottom: br.bottom } : null,
          fallback: { display: getComputedStyle(fallback).display, top: fr.top, bottom: fr.bottom, left: fr.left, right: fr.right },
          chrome: { left: cr.left, right: cr.right, top: cr.top, bottom: cr.bottom },
          hit: hit,
          viewportWidth: innerWidth
        };
        var pre = document.createElement('pre');
        pre.id = 'result';
        pre.textContent = 'RESULT=' + encodeURIComponent(JSON.stringify(result));
        document.body.appendChild(pre);
      });
    </script>
  </body></html>`
}

async function inspect(scenario) {
  const server = createServer((request, response) => {
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    response.end(page(scenario))
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const profile = mkdtempSync(path.join(tmpdir(), 'folio-window-chrome-'))
  try {
    const port = server.address().port
    const out = await new Promise((resolve) => {
      const child = spawn(chromePath, [
        '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--no-default-browser-check',
        '--user-data-dir=' + profile, '--window-size=1400,900', '--virtual-time-budget=2000',
        '--dump-dom', `http://127.0.0.1:${port}/`,
      ], { stdio: ['ignore', 'pipe', 'pipe'] })
      let stdout = ''
      let stderr = ''
      child.stdout.setEncoding('utf8').on('data', (chunk) => { stdout += chunk })
      child.stderr.setEncoding('utf8').on('data', (chunk) => { stderr += chunk })
      child.on('close', (status) => resolve({ status, stdout, stderr }))
    })
    assert.equal(out.status, 0, out.stderr.slice(-1000))
    const match = /<pre id="result">RESULT=([^<]+)<\/pre>/.exec(out.stdout)
    assert.ok(match, 'the fixture must report its measurements')
    return JSON.parse(decodeURIComponent(match[1]))
  } finally {
    server.close()
    rmSync(profile, { recursive: true, force: true })
  }
}

test('a tall top header still owns the window-control gutter and keeps its buttons clickable', { skip: chromePath ? false : 'No Chromium/Chrome/Edge executable found' }, async () => {
  const result = await inspect('tall-header')
  assert.ok(result.header, 'header exists')
  assert.ok(result.header.height > 80, 'fixture header is taller than the old 80px cutoff')
  assert.equal(result.noHeaderFlag, false)
  assert.equal(result.fallback.display, 'none')
  assert.equal(result.header.reserve, 'gutter')
  assert.equal(result.header.drag, 'deep')
  assert.equal(result.header.paddingRight, '160px')
  assert.deepEqual(result.hit, { center: 'new-note', bottom: 'new-note' })
  assert.ok(result.button.right <= result.viewportWidth - 160, 'action buttons stay left of the window controls')
  assert.ok(result.button.right < result.chrome.left, 'button does not sit under the window controls')
})

test('a short top header keeps its existing behavior', { skip: chromePath ? false : 'No Chromium/Chrome/Edge executable found' }, async () => {
  const result = await inspect('short-header')
  assert.equal(result.noHeaderFlag, false)
  assert.equal(result.fallback.display, 'none')
  assert.equal(result.header.reserve, 'gutter')
  assert.equal(result.header.drag, 'deep')
  assert.deepEqual(result.hit, { center: 'new-note', bottom: 'new-note' })
})

test('a page without any top header still gets the fallback drag rail', { skip: chromePath ? false : 'No Chromium/Chrome/Edge executable found' }, async () => {
  const result = await inspect('no-header')
  assert.equal(result.noHeaderFlag, true)
  assert.equal(result.header, null)
  assert.equal(result.fallback.display, 'block')
  assert.equal(result.fallback.top, 0)
  assert.equal(result.fallback.bottom, 38)
})
