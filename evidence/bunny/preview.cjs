// Render the real bunny SVG/CSS (extracted from packages/rail/client.js) into a
// standalone preview page. Dev-only: not shipped, no dependencies beyond the
// system Edge/Chrome binary the caller passes in. Run with node.
const fs = require('node:fs')
const path = require('node:path')

const root = path.resolve(__dirname, '..', '..')
const source = fs.readFileSync(path.join(root, 'packages', 'rail', 'client.js'), 'utf8')

function grabArray(name) {
  const start = source.indexOf('const ' + name + ' = [')
  if (start < 0) throw new Error(name + ' not found')
  const header = 'const ' + name + ' = '
  const end = source.indexOf("].join('')", start)
  if (end < 0) throw new Error(name + ' literal end not found')
  const literal = source.slice(start + header.length, end + 1)
  return new Function('return ' + literal)().join('')
}

const svg = grabArray('BUNNY_SVG')
const css = grabArray('BUNNY_CSS')

const host = (theme, state, extra) => `<div class="spot"${extra || ''}><div class="auraf-bunny-host" data-bunny="1" data-bunny-theme="${theme}" data-bunny-state="${state}" data-bunny-visible="1" style="--auraf-bunny-w:64px;--auraf-bunny-h:76px">${svg}<div class="auraf-bunny-edge"></div></div></div>`

const stage = (theme, state, label, extra) => `<div class="cell"><b>${label}</b><div class="stage"><div class="fakecomposer"></div>${host(theme, state, extra)}</div></div>`

const zoom = (theme, state, label) => `<div class="cell zalign"><b>${label}</b><div class="zoom"><div class="spot zoomspot"><div class="auraf-bunny-host" data-bunny="1" data-bunny-theme="${theme}" data-bunny-state="${state}" data-bunny-visible="1" style="--auraf-bunny-w:64px;--auraf-bunny-h:76px">${svg}<div class="auraf-bunny-edge"></div></div></div></div></div>`

const page = `<!doctype html>
<meta charset="utf-8">
<title>bunny preview</title>
<style>
  html, body { margin: 0; }
  body { background: #f7f4ee; font: 12px/1.4 "Segoe UI", sans-serif; color: #2a2622; }
  body[data-theme="dark"] { background: #141416; color: #ece8e2; }
  .wrap { padding: 16px; }
  h1 { font-size: 13px; font-weight: 600; margin: 0 0 2px; }
  p { margin: 0 0 12px; opacity: .65; }
  .grid { display: flex; flex-wrap: wrap; gap: 14px; align-items: flex-end; }
  .cell { min-width: 130px; }
  .cell b { display: block; font-size: 11px; font-weight: 500; opacity: .6; margin-bottom: 6px; }
  .stage {
    position: relative; width: 150px; height: 96px; border-radius: 12px;
    overflow: hidden; background: linear-gradient(to bottom, rgba(0,0,0,0) 88%, rgba(0,0,0,.06));
  }
  body[data-theme="dark"] .stage { background: linear-gradient(to bottom, rgba(255,255,255,0) 88%, rgba(0,0,0,.35)); }
  .stage .fakecomposer {
    position: absolute; left: 10px; top: 52px; width: 88px; height: 40px; border-radius: 16px;
    background: #fffdf8; box-shadow: 0 1px 4px rgba(0,0,0,.14); border: 1px solid #e8e2d6;
  }
  body[data-theme="dark"] .stage .fakecomposer { background: #2c2c2e; border-color: #3a3b44; box-shadow: 0 1px 6px rgba(0,0,0,.5); }
  .stage .spot { position: absolute; right: 10px; bottom: 0; }
  .zrow { display: flex; gap: 18px; margin-top: 16px; align-items: flex-end; }
  .zoom { position: relative; width: 192px; height: 228px; border-radius: 12px; overflow: hidden; background: rgba(0,0,0,.035); }
  body[data-theme="dark"] .zoom { background: rgba(255,255,255,.05); }
  .zoom .spot { position: absolute; right: 0; bottom: 0; transform: scale(3); transform-origin: 100% 100%; }
  /* The real host is position:fixed for the app; in the preview it must flow. */
  .spot .auraf-bunny-host { position: static !important; left: auto !important; top: auto !important; }
</style>
<body data-theme="__THEME__">
<div class="wrap">
  <h1>会话小兔 · __THEME__</h1>
  <p>Real SVG + CSS from packages/rail/client.js. __NOTE__</p>
  <div class="grid">
    ${stage('__THEME__', 'idle', 'idle')}
    ${stage('__THEME__', 'running', 'running')}
    ${stage('__THEME__', 'attention', 'attention')}
    ${stage('__THEME__', 'idle', 'hover', ' data-bunny-hover="1"')}
    ${stage('__THEME__', 'running', 'running · small', '')}
  </div>
  <div class="zrow">
    ${zoom('__THEME__', 'idle', 'idle 3x')}
    ${zoom('__THEME__', 'running', 'running 3x')}
    ${zoom('__THEME__', 'attention', 'attention 3x')}
  </div>
</div>
<style>${css}</style>
</body>`

const note = process.argv[2] || ''
function write(theme, file) {
  const html = page
    .replaceAll('__THEME__', theme)
    .replaceAll('__NOTE__', note)
  fs.writeFileSync(path.join(__dirname, file), html)
}

write('light', 'preview-light.html')
write('dark', 'preview-dark.html')
console.log('preview written:', path.join(__dirname, 'preview-light.html'), path.join(__dirname, 'preview-dark.html'))
