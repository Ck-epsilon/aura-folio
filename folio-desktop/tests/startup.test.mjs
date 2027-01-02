import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import zlib from 'node:zlib';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (...parts) => readFileSync(path.join(root, ...parts), 'utf8');

test('the splash entry is an independent overlay document with transparent canvases', () => {
  const html = read('splash.html');
  const vite = read('vite.config.js');
  assert.match(html, /id="splash-hole2d"/);
  assert.match(html, /id="splash-gl"/);
  assert.match(html, /id="splash-mask"/);
  assert.match(html, /background:\s*transparent/);
  assert.match(html, /src="\/src\/splash\.js"/);
  assert.match(vite, /splash:\s*resolve\(projectRoot,\s*'splash\.html'\)/);
  assert.match(vite, /\.\*\.tmpdir/);
});

test('overlay timings and rendering fallbacks match the startup contract', () => {
  const splash = read('src', 'splash.js');
  assert.match(splash, /const COLLAPSE_MS = 340;/);
  assert.match(splash, /const SINGULARITY_MS = 200;/);
  assert.match(splash, /const REVEAL_MS = 240;/);
  assert.match(splash, /const BREATH_PERIOD_MS = 5600;/);
  assert.match(splash, /const BREATH_AMPLITUDE = 0\.04;/);
  assert.match(splash, /const scale = 1 \+ BREATH_AMPLITUDE \* breath;/);
  assert.match(splash, /const brightness = 1 \+ BREATH_AMPLITUDE \* Math\.sin\(/);
  assert.match(splash, /const FALLBACK_FADE_MS = 180;/);
  assert.match(splash, /const UNIT = 36;/);
  assert.match(splash, /getContext\('webgl2'/);
  assert.match(splash, /webglcontextlost/);
  assert.match(splash, /draw2d\(/);
  assert.match(splash, /prefers-reduced-motion: reduce/);
  assert.match(splash, /Math\.sin\(/);
  // The WebGL2 path renders the adapted HinaAyanami shader at any DPR; the PNG
  // is only the Canvas2D fallback.
  assert.match(splash, /import gargantuaUrl from '\.\/assets\/gargantua\.png'/);
  assert.match(splash, /import \{[\s\S]*?GARGANTUA_FRAGMENT_SHADER[\s\S]*?\} from '\.\/gargantua\.js'/);
  assert.match(splash, /gargantuaImage/);
  assert.match(splash, /drawImage\(gargantuaImage/);
  assert.match(splash, /GARGANTUA_FRAGMENT_SHADER/);
  assert.doesNotMatch(splash, /texImage2D|createTexture|uTexture/);
  assert.doesNotMatch(splash, /uRing|float hash\(vec2 p\)/);
  // The shader's own alpha is the silhouette: no rectangular plate or edge fade.
  assert.doesNotMatch(splash, /destination-in/);
  assert.doesNotMatch(splash, /float edge = smoothstep/);
  assert.ok(existsSync(path.join(root, 'src', 'assets', 'gargantua.png')));
  assert.ok(existsSync(path.join(root, 'scripts', 'gargantua-render.mjs')));
  assert.ok(existsSync(path.join(root, 'THIRD_PARTY_NOTICES.md')));

  const shader = read('src', 'gargantua.js');
  assert.match(shader, /HinaAyanami\/gargantua-webgl/);
  assert.match(shader, /Copyright \(c\) 2026 HinaAyanami/);
  assert.match(shader, /export const GARGANTUA_HEIGHT_CSS = 96;/);
  assert.match(shader, /export const GARGANTUA_ASPECT = 3\.0;/);
  assert.match(shader, /#version 300 es/);
  assert.match(shader, /float hash13\(vec3 p3\)/);
  assert.match(shader, /uTime/);
  // The star field is gone; the sky stays transparent.
  assert.doesNotMatch(shader, /starLayer\(|uStarBright|uDiskOn|sampler2D/);
  const notice = read('THIRD_PARTY_NOTICES.md');
  assert.match(notice, /HinaAyanami\/gargantua-webgl/);
  assert.match(notice, /MIT License/);
  assert.match(notice, /Copyright \(c\) 2026 HinaAyanami/);
  const bundle = JSON.parse(read('src-tauri', 'tauri.conf.json')).bundle;
  assert.ok(
    Object.values(bundle.resources || {}).includes('THIRD_PARTY_NOTICES.md'),
    'the MIT notice ships with the installed app resources',
  );
  const renderer = read('scripts', 'gargantua-render.mjs');
  assert.match(renderer, /from '\.\.\/src\/gargantua\.js'/);
  assert.match(renderer, /getContext\('webgl2'/);
  assert.match(renderer, /readPixels/);
  assert.doesNotMatch(splash, /backdrop-filter|html2canvas|set_size\(/);
  // The overlay consumes snapshots and reports its own visual milestones; it
  // must never be able to adjudicate home readiness itself.
  assert.doesNotMatch(splash, /report_home_ready/);
  assert.match(splash, /report_phase_complete/);
  assert.match(splash, /report_reveal_complete/);
  assert.match(splash, /startup_overlay_ready/);
  // The aperture cannot start until Rust says the main window presented its
  // first frame.
  assert.match(splash, /if \(!latest\.main_presented\)[\s\S]{0,120}drawBlackField\(\)/);
  assert.match(splash, /report_overlay_cleared/);
  assert.match(splash, /report_metrics/);
  assert.match(splash, /longtask/);
});

test('the Gargantua fallback asset carries the shader emblem with a transparent sky', () => {
  const buffer = readFileSync(path.join(root, 'src', 'assets', 'gargantua.png'));
  assert.equal(buffer.toString('ascii', 1, 4), 'PNG');
  let pos = 8;
  let width = 0;
  let height = 0;
  let colorType = 0;
  let bitDepth = 0;
  const idat = [];
  while (pos < buffer.length) {
    const length = buffer.readUInt32BE(pos);
    const type = buffer.toString('ascii', pos + 4, pos + 8);
    const data = buffer.subarray(pos + 8, pos + 8 + length);
    pos += 12 + length;
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === 'IDAT') {
      idat.push(data);
    } else if (type === 'IEND') {
      break;
    }
  }
  assert.equal(width, 1152);
  assert.equal(height, 384);
  assert.equal(bitDepth, 8);
  assert.equal(colorType, 6, 'the fallback must carry an alpha channel');

  const channels = 4;
  const stride = width * channels;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  let prev = Buffer.alloc(stride);
  let offset = 0;
  let transparent = 0;
  let opaque = 0;
  let partial = 0;
  const cornerAlpha = [];
  for (let y = 0; y < height; y++) {
    const filter = raw[offset++];
    const line = raw.subarray(offset, offset + stride);
    offset += stride;
    const row = Buffer.alloc(stride);
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? row[x - channels] : 0;
      const b = prev[x];
      const c = x >= channels ? prev[x - channels] : 0;
      let value = line[x];
      if (filter === 1) value = (value + a) & 0xff;
      else if (filter === 2) value = (value + b) & 0xff;
      else if (filter === 3) value = (value + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        value = (value + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 0xff;
      }
      row[x] = value;
    }
    for (let x = 0; x < width; x++) {
      const alpha = row[x * 4 + 3];
      if (alpha === 0) transparent += 1;
      else if (alpha === 255) opaque += 1;
      else partial += 1;
      if ((x === 0 || x === width - 1) && (y === 0 || y === height - 1)) {
        cornerAlpha.push(alpha);
      }
    }
    prev = row;
  }
  const total = width * height;
  // The transparent sky surrounds the emblem; the shadow is opaque and the
  // emissive disk and lensed arc keep a broad, soft alpha ramp.
  assert.ok(transparent / total > 0.5, `transparent sky ${(transparent / total * 100).toFixed(1)}%`);
  assert.ok(opaque / total > 0.12, `opaque body ${(opaque / total * 100).toFixed(1)}%`);
  assert.ok(partial / total > 0.2, `soft glow ${(partial / total * 100).toFixed(1)}%`);
  // The frame corners belong to the sky, not to the emblem.
  assert.equal(cornerAlpha.length, 4);
  assert.deepEqual(cornerAlpha, [0, 0, 0, 0]);
});

test('home readiness probe uses observable official boot markers and cleanup-safe CRT', () => {
  const probe = read('src-tauri', 'src', 'startup', 'probe.js');
  assert.match(probe, /data-dsh-boot/);
  assert.match(probe, /#root/);
  assert.match(probe, /document\.fonts/);
  assert.match(probe, /document\.readyState/);
  assert.match(probe, /window\.location\.pathname === '\/'/);
  assert.match(probe, /report_home_ready/);
  assert.match(probe, /route: signals\.route/);
  assert.match(probe, /hydration_complete: signals\.hydration_complete/);
  assert.match(probe, /critical_assets_ready: signals\.critical_assets_ready/);
  assert.match(probe, /report_main_presented/);
  assert.match(probe, /report_crt_armed/);
  assert.match(probe, /report_crt_complete/);
  assert.match(probe, /report_metrics/);
  assert.match(probe, /frameDeltas/);
  assert.match(probe, /longtask/);
  assert.match(probe, /requestAnimationFrame/);
  // CRT is applied to the real root DOM plus an independent layer, and the
  // cleanup path removes every effect/input gate.
  assert.match(probe, /grayscale\(1\)/);
  assert.match(probe, /folio-crt-scan/);
  assert.match(probe, /folio-crt-noise/);
  assert.match(probe, /folio-crt-roll/);
  assert.match(probe, /folio-crt-vignette/);
  assert.match(probe, /folio-crt-glow/);
  assert.match(probe, /root\.inert = true/);
  assert.match(probe, /root\.inert = state\.previous\.inert/);
  assert.match(probe, /folio-startup-crt/);
  assert.match(probe, /transition.*100ms/);
  assert.doesNotMatch(probe, /backdrop-filter|html2canvas/);
  assert.doesNotMatch(probe, /report_phase_complete/);
});

test('app command ACL is complete and startup reports stay window/origin scoped', () => {
  const lib = read('src-tauri', 'src', 'lib.rs');
  const handlerMatch = lib.match(/invoke_handler\(tauri::generate_handler!\[([\s\S]*?)\]\)/);
  assert.ok(handlerMatch, 'invoke handler exists');
  const registered = handlerMatch[1]
    .split('\n')
    .map((line) => line.trim().replace(/,$/, ''))
    .filter(Boolean)
    .map((name) => name.split('::').pop());
  assert.ok(registered.length >= 35, `parsed ${registered.length} commands`);
  const build = read('src-tauri', 'build.rs');
  for (const command of registered) {
    assert.match(build, new RegExp(`"${command}"`), `${command} must be declared in the app ACL manifest`);
  }
  assert.match(lib, /require_startup_window\(&window, &\[startup::OVERLAY_WINDOW\]\)\?;/);

  const official = JSON.parse(read('src-tauri', 'capabilities', 'official-window-controls.json'));
  assert.deepEqual(official.windows, ['main']);
  assert.equal(official.local, false);
  assert.deepEqual(official.remote.urls, ['http://127.0.0.1:*/*']);
  for (const permission of [
    'allow-get-startup-snapshot',
    'allow-report-home-ready',
    'allow-report-main-presented',
    'allow-report-crt-armed',
    'allow-report-crt-complete',
    'allow-report-metrics',
    'allow-update-entry-status',
    'allow-update-entry-open',
  ]) {
    assert.ok(official.permissions.includes(permission), `official page needs ${permission}`);
  }
  for (const forbidden of [
    'allow-report-phase-complete',
    'allow-report-reveal-complete',
    'allow-report-overlay-cleared',
    'allow-startup-overlay-ready',
    'allow-updater-state',
    'allow-updater-action',
    'allow-launcher-start-upgrade',
  ]) {
    assert.ok(!official.permissions.includes(forbidden), `official page must not have ${forbidden}`);
  }

  const overlay = JSON.parse(read('src-tauri', 'capabilities', 'startup-overlay.json'));
  assert.deepEqual(overlay.windows, ['splash-overlay']);
  assert.equal(overlay.local, true);
  assert.match(overlay.remote.urls.join(' '), /127\.0\.0\.1:1420/);
  for (const forbidden of [
    'allow-report-home-ready',
    'allow-report-main-presented',
    'allow-report-crt-armed',
    'allow-report-crt-complete',
  ]) {
    assert.ok(!overlay.permissions.includes(forbidden), `overlay must not have ${forbidden}`);
  }
  assert.ok(overlay.permissions.includes('allow-startup-overlay-ready'));
  assert.ok(overlay.permissions.includes('allow-report-phase-complete'));
  assert.ok(overlay.permissions.includes('allow-report-reveal-complete'));
  assert.ok(overlay.permissions.includes('allow-report-metrics'));

  const localMain = JSON.parse(read('src-tauri', 'capabilities', 'default.json'));
  for (const permission of [
    'allow-launcher-status',
    'allow-launcher-shell-ready',
    'allow-launcher-retry',
    'allow-launcher-start-upgrade',
    'allow-launcher-open-existing',
  ]) {
    assert.ok(localMain.permissions.includes(permission), `local shell needs ${permission}`);
  }
  assert.ok(!localMain.permissions.includes('allow-report-home-ready'));

  const updater = JSON.parse(read('src-tauri', 'capabilities', 'folio-updater.json'));
  assert.ok(updater.permissions.includes('allow-updater-state'));
  assert.ok(updater.permissions.includes('allow-updater-action'));

  const pet = JSON.parse(read('src-tauri', 'capabilities', 'dafeiyu.json'));
  assert.ok(pet.permissions.includes('allow-dafeiyu-state'));
  assert.ok(pet.permissions.includes('allow-dafeiyu-speak'));
});

test('startup registry has the required Rust authority and harness-only fixture', () => {
  const rust = read('src-tauri', 'src', 'startup.rs');
  assert.match(rust, /pub const HOME_ROUTE: &str = "\/";/);
  assert.match(rust, /home_timeout_ms: 20_000/);
  assert.match(rust, /min_dwell_ms: 400/);
  assert.match(rust, /enum StartupPhase/);
  assert.match(rust, /CrtPostProcess/);
  assert.match(rust, /reduced_motion/);
  assert.match(rust, /#\[cfg\(feature = "folio-test-harness"\)\]\s*pub fn start_test_fixture_if_requested/);
  assert.match(rust, /cfg!\(feature = "folio-test-harness"\)/);
  assert.match(rust, /FOLIO_TEST_STARTUP_FIXTURE/);
  // The fixture serves only a loopback page and never launches/reaches for an
  // official Host or the real DSH home.
  assert.doesNotMatch(rust, /Command::new\(|\.dsh/);
});

test('the overlay is shown only after the three checks and matches the Folio window', () => {
  const rust = read('src-tauri', 'src', 'startup.rs');
  const lib = read('src-tauri', 'src', 'lib.rs');
  // Preflight: the local three-check shell stays visible in the main window.
  assert.match(rust, /self\.show_main_for_preflight\(\);/);
  assert.match(rust, /self\.hide_overlay\(\);\s*let weak = Arc::downgrade\(self\);/);
  // The animation starts when the checks pass, covering the main window.
  assert.match(rust, /if start_animation \{[\s\S]{0,200}?self\.show_overlay_covering_main\(\);/);
  assert.match(rust, /fn show_overlay_covering_main\(&self\)/);
  assert.match(rust, /let before = machine\.phase\(\);/);
  // Overlay readiness during Preflight must not reveal it early.
  assert.match(rust, /\.map\(\|phase\| phase\.presents_overlay\(\)\)/);
  assert.match(rust, /pub fn presents_overlay\(self\) -> bool/);
  // Same rectangle as the Folio window, never the monitor work area.
  assert.match(rust, /main\.outer_position\(\),\s*main\.outer_size\(\)/);
  assert.match(rust, /overlay\.set_position\(position\);/);
  assert.match(rust, /overlay\.set_size\(size\);/);
  assert.doesNotMatch(rust, /work_area\(\)/);
  assert.doesNotMatch(lib, /work_area\(\)/);
  assert.match(lib, /startup::sync_overlay_bounds\(app\.handle\(\), &overlay\);/);
});
