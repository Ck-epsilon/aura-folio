import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (...parts) => readFileSync(path.join(root, ...parts), 'utf8');

test('the official page entry uses only the narrow status and open commands', () => {
  const script = read('src-tauri', 'src', 'update_entry', 'entry.js');
  assert.match(script, /invoke\('update_entry_status'\)/);
  assert.match(script, /invoke\('update_entry_open'\)/);
  assert.doesNotMatch(script, /updater_action|updater_state|download_and_install|plugin:updater/);
  assert.match(script, /attachShadow\(\{ mode: 'open' \}\)/);
  assert.match(script, /textContent/);
  assert.doesNotMatch(script, /innerHTML|outerHTML|insertAdjacentHTML|eval\(/);
  assert.match(script, /window\.top !== window/);
  assert.match(script, /tauri\.localhost/);
  assert.match(script, /window\.location\.port === '1420'/);
  assert.match(script, /raw\.available !== true/);
  assert.match(script, /MAX_NOTES_LENGTH = 600/);
  assert.match(script, /window\.setInterval\(refresh, REFRESH_MS\)/);
});

test('the proactive update card opens once per target, can be dismissed, and keeps the trigger', () => {
  const script = read('src-tauri', 'src', 'update_entry', 'entry.js');
  assert.match(script, /state\.promptedVersion = next\.version;/);
  assert.match(script, /state\.pinned = true;/);
  assert.match(script, /if \(state\.available && state\.pinned && !state\.tipOpen\) openTip\(\);/);
  assert.match(script, /function dismissCard\(\)/);
  assert.match(script, /state\.pinned = false;\s*\n\s*state\.promptedVersion = state\.version;/);
  assert.match(script, /if \(state\.pinned\) return;/);
  assert.match(script, /if \(!state\.tipOpen \|\| state\.pinned\) return;/);
  assert.match(script, /setAttribute\('aria-expanded', visible \? 'true' : 'false'\)/);
  assert.match(script, /button\.setAttribute\('aria-controls', TIP_ID\)/);
  assert.match(script, /make\('button', 'tip-close', '×'\)/);
  assert.match(script, /close\.setAttribute\('aria-label', CLOSE_LABEL\)/);
  assert.match(script, /make\('button', 'tip-update', '立即更新'\)/);
  assert.match(script, /state\.pinned = state\.available;/);
});

test('the official page entry hides without an update and does not replace host layout', () => {
  const css = read('src-tauri', 'src', 'update_entry', 'entry.css');
  assert.match(css, /:host\s*\{[^}]*position: fixed;/);
  assert.match(css, /:host\(\[hidden\]\)\s*\{\s*display:\s*none !important;/);
  assert.match(css, /pointer-events:\s*none;/);
  assert.match(css, /\.entry\s*\{[^}]*pointer-events:\s*auto;/);
  assert.match(css, /\.entry:focus-visible/);
  assert.match(css, /\.tip-close\s*\{[^}]*pointer-events:\s*auto;/);
  assert.match(css, /\.tip-update\s*\{[^}]*pointer-events:\s*auto;/);
  assert.match(css, /\.tip-close:focus-visible,\s*\n\.tip-update:focus-visible/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.doesNotMatch(css, /\[data-chat-flow\]|\[data-composer-input\]|--dsh-chat-content-width/);
});

test('the main-window capability grants update status and open without install authority', () => {
  const official = JSON.parse(
    read('src-tauri', 'capabilities', 'official-window-controls.json'),
  );
  assert.deepEqual(official.windows, ['main']);
  assert.equal(official.local, false);
  assert.deepEqual(official.remote.urls, ['http://127.0.0.1:*/*']);
  assert.ok(official.permissions.includes('allow-update-entry-status'));
  assert.ok(official.permissions.includes('allow-update-entry-open'));
  for (const forbidden of [
    'allow-updater-state',
    'allow-updater-action',
    'allow-launcher-start-upgrade',
    'allow-launcher-shell-ready',
  ]) {
    assert.ok(!official.permissions.includes(forbidden), `official page must not have ${forbidden}`);
  }
});

test('the injected entry is limited to the main window and is wired into the app', () => {
  const entry = read('src-tauri', 'src', 'update_entry.rs');
  assert.match(entry, /if window\.label\(\) != "main"/);
  assert.match(entry, /fn update_entry_status/);
  assert.match(entry, /fn update_entry_open/);
  assert.match(entry, /crate::updater::check_for_updates\(app, launcher\.inner\(\)\.clone\(\)\)/);

  const lib = read('src-tauri', 'src', 'lib.rs');
  assert.match(lib, /mod update_entry;/);
  assert.match(lib, /update_entry::initialization_script\(\)/);
  assert.match(lib, /update_entry::update_entry_status/);
  assert.match(lib, /update_entry::update_entry_open/);

  const build = read('src-tauri', 'build.rs');
  assert.match(build, /"update_entry_status"/);
  assert.match(build, /"update_entry_open"/);
});

test('update notes are persisted with the badge and sanitized on both write and read', () => {
  const badge = read('src-tauri', 'src', 'update_badge.rs');
  assert.match(badge, /available_notes: Option<String>/);
  assert.match(badge, /struct UpdateEntryStatus/);
  assert.match(badge, /crate::updater::notes_preview\(notes\)/);
  assert.match(badge, /\.map\(crate::updater::notes_preview\)/);
  assert.match(badge, /"availableNotes": next\.notes/);

  const updater = read('src-tauri', 'src', 'updater.rs');
  assert.match(updater, /pub\(crate\) fn notes_preview/);
  assert.match(
    updater,
    /crate::update_badge::set_available\(app, &update\.version, &notes\)/,
  );
});

test('installed builds refresh the badge from a read-only background check', () => {
  const updater = read('src-tauri', 'src', 'updater.rs');
  const lib = read('src-tauri', 'src', 'lib.rs');
  assert.match(
    lib,
    /launcher\.start\(\);\s*\n\s*updater::start_background_checks\(app\.handle\(\)\.clone\(\)\);/,
  );
  assert.match(
    updater,
    /const BACKGROUND_INITIAL_DELAY: Duration = Duration::from_secs\(5\);/,
  );
  assert.match(
    updater,
    /const BACKGROUND_CHECK_INTERVAL: Duration = Duration::from_secs\(6 \* 60 \* 60\);/,
  );
  assert.match(updater, /pub\(crate\) fn start_background_checks/);
  assert.match(
    updater,
    /if !is_installed\(\) \{[\s\S]*?background update checks disabled for portable build/,
  );
  assert.match(updater, /fn background_result_superseded/);

  const checkStart = updater.indexOf('fn run_background_check(');
  const checkEnd = updater.indexOf('\nfn apply_background_check(', checkStart);
  assert.ok(checkStart >= 0 && checkEnd > checkStart, 'background check function must exist');
  const checkBody = updater.slice(checkStart, checkEnd);
  assert.match(checkBody, /check_via_mirrors\(&updater\)/);
  assert.match(checkBody, /notes_preview\(/);
  assert.doesNotMatch(
    checkBody,
    /download_and_install|\.download\(|\.install\(|update_window::open|decide\(/,
  );

  const applyStart = updater.indexOf('fn apply_background_check(');
  const applyEnd = updater.indexOf('\nfn run_background_cycle(', applyStart);
  assert.ok(applyStart >= 0 && applyEnd > applyStart, 'background apply function must exist');
  const applyBody = updater.slice(applyStart, applyEnd);
  assert.match(applyBody, /background_result_superseded\(/);
  assert.match(applyBody, /crate::update_badge::set_available\(app, &version, &notes\)/);
  assert.match(applyBody, /crate::update_badge::clear\(app, "up-to-date background check"\)/);
  assert.match(applyBody, /BackgroundCheckResult::Failed\(error\)[\s\S]{0,400}return;/);
  assert.match(
    updater,
    /if CHECK_ACTIVE\.swap\(true, Ordering::SeqCst\)[\s\S]{0,1200}USER_CHECK_GENERATION\.fetch_add\(1, Ordering::SeqCst\)/,
  );
});
