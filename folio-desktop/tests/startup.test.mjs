import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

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
  assert.match(splash, /const BREATH_PERIOD_MS = 2800;/);
  assert.match(splash, /const FALLBACK_FADE_MS = 180;/);
  assert.match(splash, /const UNIT = 36;/);
  assert.match(splash, /getContext\('webgl2'/);
  assert.match(splash, /webglcontextlost/);
  assert.match(splash, /draw2d\(/);
  assert.match(splash, /prefers-reduced-motion: reduce/);
  assert.match(splash, /Math\.sin\(/);
  // The black hole is the supplied reference frame used as a 1:1 texture.
  assert.match(splash, /import gargantuaUrl from '\.\/assets\/gargantua\.png'/);
  assert.match(splash, /const GARGANTUA_HEIGHT_CSS = 96;/);
  assert.match(splash, /gargantuaImage/);
  assert.match(splash, /texImage2D/);
  assert.match(splash, /GARGANTUA_FRAGMENT_SHADER/);
  assert.doesNotMatch(splash, /uRing|float hash\(vec2 p\)/);
  assert.ok(existsSync(path.join(root, 'src', 'assets', 'gargantua.png')));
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
  ]) {
    assert.ok(official.permissions.includes(permission), `official page needs ${permission}`);
  }
  for (const forbidden of [
    'allow-report-phase-complete',
    'allow-report-reveal-complete',
    'allow-report-overlay-cleared',
    'allow-startup-overlay-ready',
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
