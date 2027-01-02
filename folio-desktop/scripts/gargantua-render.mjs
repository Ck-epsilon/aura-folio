// Re-renders the Canvas2D fallback `src/assets/gargantua.png` from the exact
// Gargantua shader and camera in `src/gargantua.js`, using a local headless
// Chromium (Chrome or Edge) WebGL2 context. The WebGL2 startup path renders
// the live shader and never reads this PNG; rebuild the PNG whenever the
// shader, camera or aspect changes.
//
// Usage: node scripts/gargantua-render.mjs [output]
// Environment: CHROME_PATH (browser executable), FOLIO_TMP (temp directory).
//
// The shader is derived from HinaAyanami/gargantua-webgl (MIT); see
// `THIRD_PARTY_NOTICES.md`.

import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  GARGANTUA_ASPECT,
  GARGANTUA_CAMERA,
  GARGANTUA_DISK_BRIGHT,
  GARGANTUA_DISK_IN,
  GARGANTUA_DISK_OUT,
  GARGANTUA_EXPOSURE,
  GARGANTUA_FRAGMENT_SHADER,
  GARGANTUA_HEIGHT_CSS,
  GARGANTUA_STEPS,
  GARGANTUA_VERTEX_SHADER,
} from '../src/gargantua.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const output = process.argv[2]
  ? path.resolve(process.argv[2])
  : path.join(root, 'src', 'assets', 'gargantua.png');

// Four pixels per CSS pixel: the fallback is 384 px tall (the emblem is drawn
// 96 DIP high, so this stays sharp at the 2x maximum device pixel ratio).
const SAMPLE_SCALE = 4;
const width = Math.round(GARGANTUA_HEIGHT_CSS * SAMPLE_SCALE * GARGANTUA_ASPECT);
const height = Math.round(GARGANTUA_HEIGHT_CSS * SAMPLE_SCALE);

function findBrowser() {
  const programFiles = process.env.ProgramFiles || 'C:\\Program Files';
  const localAppData = process.env.LOCALAPPDATA || '';
  const candidates = [
    process.env.CHROME_PATH,
    path.join(programFiles, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(programFiles, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    path.join(programFiles, '(x86)', 'Google', 'Chrome', 'Application', 'chrome.exe'),
    path.join(programFiles, '(x86)', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    localAppData && path.join(localAppData, 'Google', 'Chrome', 'Application', 'chrome.exe'),
    localAppData && path.join(localAppData, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean);
  return candidates.find((candidate) => existsSync(candidate));
}

const browser = findBrowser();
if (!browser) {
  console.error('No Chrome or Edge found. Set CHROME_PATH to a Chromium executable.');
  process.exit(1);
}

const page = `<!doctype html>
<html><head><meta charset="utf-8"><title>gargantua</title></head>
<body>
<pre id="out"></pre>
<script>
(function () {
  var out = document.getElementById('out');
  var WIDTH = ${width};
  var HEIGHT = ${height};
  var VERT = ${JSON.stringify(GARGANTUA_VERTEX_SHADER)};
  var FRAG = ${JSON.stringify(GARGANTUA_FRAGMENT_SHADER)};
  var CAMERA = ${JSON.stringify(GARGANTUA_CAMERA)};
  var canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  var gl = canvas.getContext('webgl2', {
    alpha: true, antialias: false, premultipliedAlpha: true,
    preserveDrawingBuffer: true, powerPreference: 'high-performance'
  });
  if (!gl) { out.textContent = 'NO_WEBGL2'; return; }
  function compile(type, source) {
    var shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      out.textContent = 'COMPILE_ERROR ' + (gl.getShaderInfoLog(shader) || '');
      throw new Error('compile');
    }
    return shader;
  }
  var program = gl.createProgram();
  try {
    var vs = compile(gl.VERTEX_SHADER, VERT);
    var fs = compile(gl.FRAGMENT_SHADER, FRAG);
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      out.textContent = 'LINK_ERROR ' + (gl.getProgramInfoLog(program) || '');
      return;
    }
    gl.useProgram(program);
    var buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(program, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    function uniform(name) { return gl.getUniformLocation(program, name); }
    gl.viewport(0, 0, WIDTH, HEIGHT);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(uniform('uResolution'), WIDTH, HEIGHT);
    gl.uniform1f(uniform('uDpr'), 1);
    gl.uniform1f(uniform('uScale'), 1);
    gl.uniform1f(uniform('uBright'), 1);
    gl.uniform1f(uniform('uAspect'), ${GARGANTUA_ASPECT});
    gl.uniform1f(uniform('uImageHeight'), HEIGHT);
    gl.uniform1f(uniform('uTime'), 0);
    gl.uniform3f(uniform('uCamPos'), CAMERA.pos[0], CAMERA.pos[1], CAMERA.pos[2]);
    gl.uniform3f(uniform('uCamFwd'), CAMERA.fwd[0], CAMERA.fwd[1], CAMERA.fwd[2]);
    gl.uniform3f(uniform('uCamRight'), CAMERA.right[0], CAMERA.right[1], CAMERA.right[2]);
    gl.uniform3f(uniform('uCamUp'), CAMERA.up[0], CAMERA.up[1], CAMERA.up[2]);
    gl.uniform1f(uniform('uTanHalf'), CAMERA.tanHalf);
    gl.uniform1i(uniform('uSteps'), ${GARGANTUA_STEPS});
    gl.uniform1f(uniform('uDiskIn'), ${GARGANTUA_DISK_IN});
    gl.uniform1f(uniform('uDiskOut'), ${GARGANTUA_DISK_OUT});
    gl.uniform1f(uniform('uExposure'), ${GARGANTUA_EXPOSURE});
    gl.uniform1f(uniform('uDiskBright'), ${GARGANTUA_DISK_BRIGHT});
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    var pixels = new Uint8Array(WIDTH * HEIGHT * 4);
    gl.readPixels(0, 0, WIDTH, HEIGHT, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    // WebGL's origin is bottom-left and the shader writes premultiplied color.
    // Un-premultiply into a straight-alpha 2D canvas so the PNG composites
    // through ordinary Canvas2D drawImage with the same result as WebGL.
    var flat = document.createElement('canvas');
    flat.width = WIDTH;
    flat.height = HEIGHT;
    var context = flat.getContext('2d');
    var image = context.createImageData(WIDTH, HEIGHT);
    for (var y = 0; y < HEIGHT; y++) {
      var source = (HEIGHT - 1 - y) * WIDTH * 4;
      var target = y * WIDTH * 4;
      for (var x = 0; x < WIDTH * 4; x += 4) {
        var alpha = pixels[source + x + 3];
        if (alpha === 0) continue;
        image.data[target + x] = Math.min(255, Math.round((pixels[source + x] * 255) / alpha));
        image.data[target + x + 1] = Math.min(255, Math.round((pixels[source + x + 1] * 255) / alpha));
        image.data[target + x + 2] = Math.min(255, Math.round((pixels[source + x + 2] * 255) / alpha));
        image.data[target + x + 3] = alpha;
      }
    }
    context.putImageData(image, 0, 0);
    out.textContent = flat.toDataURL('image/png');
  } catch (error) {
    if (!out.textContent) out.textContent = 'ERROR ' + error;
  }
})();
</script>
</body></html>`;

const work = mkdtempSync(path.join(process.env.FOLIO_TMP || os.tmpdir(), 'folio-gargantua-'));
try {
  const pagePath = path.join(work, 'render.html');
  writeFileSync(pagePath, page);
  const result = spawnSync(
    browser,
    [
      '--headless=new',
      '--disable-extensions',
      '--no-first-run',
      '--hide-scrollbars',
      '--mute-audio',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      `--user-data-dir=${path.join(work, 'profile')}`,
      '--virtual-time-budget=10000',
      '--dump-dom',
      pathToFileURL(pagePath).href,
    ],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 120000 },
  );
  if (result.error) throw result.error;
  const stdout = result.stdout || '';
  const match = stdout.match(/data:image\/png;base64,([A-Za-z0-9+/=]+)/);
  if (!match) {
    const failure = stdout.match(/(NO_WEBGL2|COMPILE_ERROR[^<]*|LINK_ERROR[^<]*|ERROR[^<]*)/);
    throw new Error(
      (failure ? failure[1] : 'no PNG returned') + '\n' + (result.stderr || '').slice(-2000),
    );
  }
  const png = Buffer.from(match[1], 'base64');
  if (png.toString('ascii', 1, 4) !== 'PNG') throw new Error('renderer returned a non-PNG payload');
  const pngWidth = png.readUInt32BE(16);
  const pngHeight = png.readUInt32BE(20);
  if (pngWidth !== width || pngHeight !== height) {
    throw new Error(`unexpected PNG size ${pngWidth}x${pngHeight}, wanted ${width}x${height}`);
  }
  writeFileSync(output, png);
  console.log(`wrote ${output} (${width}x${height}, ${png.length} bytes)`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
