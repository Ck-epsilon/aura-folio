(function () {
  'use strict';

  // This script is injected into the main WebView, but it only runs in the
  // official loopback Host document. Folio's local launcher shell and the
  // dedicated update window do not get this entry.
  var hostname = window.location.hostname;
  if (hostname === 'tauri.localhost' || hostname === 'tauri' || window.location.port === '1420') return;
  if (window.top !== window) return;
  if (hostname !== '127.0.0.1' && hostname !== 'localhost' && hostname !== '::1' && hostname !== '[::1]') return;

  var cssText = __FOLIO_UPDATE_ENTRY_CSS__;
  var TIP_ID = 'folio-update-entry-tip';
  var NOTES_ID = 'folio-update-entry-notes';
  var REFRESH_MS = 5000;
  var OPEN_DELAY = 140;
  var CLOSE_DELAY = 190;
  var MAX_VERSION_LENGTH = 64;
  var MAX_NOTES_LENGTH = 600;
  var FALLBACK_NOTES = '本次更新没有附带文字说明。点击打开更新窗查看详情。';

  var state = {
    available: false,
    version: '',
    notes: '',
    mounted: false,
    tipOpen: false,
    openTimer: 0,
    closeTimer: 0,
    refreshing: false
  };
  var ui = { host: null, button: null, tip: null, version: null, notes: null, notice: null };

  function invoke(command) {
    var api = window.__TAURI_INTERNALS__;
    if (!api || typeof api.invoke !== 'function') {
      return Promise.reject(new Error('update entry unavailable'));
    }
    try {
      return api.invoke(command);
    } catch (error) {
      return Promise.reject(error);
    }
  }

  function make(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function normalizedStatus(raw) {
    if (!raw || raw.available !== true || typeof raw.version !== 'string') {
      return { available: false, version: '', notes: '' };
    }
    var version = raw.version.trim().slice(0, MAX_VERSION_LENGTH);
    if (!version) return { available: false, version: '', notes: '' };
    var notes = typeof raw.notes === 'string' ? raw.notes.trim().slice(0, MAX_NOTES_LENGTH) : '';
    return { available: true, version: version, notes: notes };
  }

  function clearOpenTimer() {
    if (!state.openTimer) return;
    window.clearTimeout(state.openTimer);
    state.openTimer = 0;
  }

  function clearCloseTimer() {
    if (!state.closeTimer) return;
    window.clearTimeout(state.closeTimer);
    state.closeTimer = 0;
  }

  function cancelTimers() {
    clearOpenTimer();
    clearCloseTimer();
  }

  function openTip() {
    cancelTimers();
    if (!state.mounted || !state.available || !ui.tip) return;
    ui.tip.hidden = false;
    state.tipOpen = true;
  }

  function closeTip() {
    cancelTimers();
    state.tipOpen = false;
    if (ui.tip) ui.tip.hidden = true;
  }

  function scheduleOpen() {
    cancelTimers();
    if (!state.available) return;
    state.openTimer = window.setTimeout(openTip, OPEN_DELAY);
  }

  function scheduleClose() {
    clearOpenTimer();
    clearCloseTimer();
    state.closeTimer = window.setTimeout(closeTip, CLOSE_DELAY);
  }

  function cancelClose() {
    clearCloseTimer();
  }

  function showNotice(message) {
    if (!ui.notice) return;
    ui.notice.textContent = message;
    ui.notice.hidden = !message;
  }

  function render() {
    if (!state.mounted) return;
    ui.host.hidden = !state.available;
    if (!state.available) {
      closeTip();
      showNotice('');
      return;
    }
    ui.version.textContent = 'v' + state.version;
    ui.notes.textContent = state.notes || FALLBACK_NOTES;
  }

  function applyStatus(raw) {
    var next = normalizedStatus(raw);
    var versionChanged = next.version !== state.version;
    if (!next.available || versionChanged) showNotice('');
    state.available = next.available;
    state.version = next.version;
    state.notes = next.notes;
    render();
  }

  function refresh() {
    if (!state.mounted || state.refreshing || document.hidden) return;
    state.refreshing = true;
    invoke('update_entry_status')
      .then(function (raw) {
        if (state.mounted) applyStatus(raw);
      })
      .catch(function () {})
      .then(function () { state.refreshing = false; });
  }

  function openUpdater() {
    closeTip();
    showNotice('');
    invoke('update_entry_open').then(function () {
      // The existing flow re-checks the signed feed. Refresh shortly afterwards
      // so an up-to-date result can remove the stale entry without a reload.
      window.setTimeout(refresh, 1800);
    }, function () {
      showNotice('无法打开更新窗，请从托盘“检查更新…”重试。');
      openTip();
    });
  }

  function mount() {
    if (state.mounted || !document.body) return;
    if (document.getElementById('folio-update-entry')) {
      state.mounted = true;
      return;
    }

    var host = document.createElement('div');
    host.id = 'folio-update-entry';
    host.setAttribute('data-folio-update-entry', '');
    host.hidden = true;
    var shadow = host.attachShadow({ mode: 'open' });

    var style = document.createElement('style');
    style.textContent = cssText;
    shadow.appendChild(style);

    var tip = make('div', 'tip');
    tip.id = TIP_ID;
    tip.setAttribute('role', 'tooltip');
    tip.hidden = true;
    tip.appendChild(make('span', 'tip-bridge')).setAttribute('aria-hidden', 'true');

    var head = make('div', 'tip-head');
    head.appendChild(make('span', 'tip-kicker', '发现新版本'));
    var version = make('span', 'tip-version', '');
    head.appendChild(version);
    tip.appendChild(head);

    var notes = make('p', 'tip-notes', FALLBACK_NOTES);
    notes.id = NOTES_ID;
    tip.appendChild(notes);

    var notice = make('p', 'tip-notice', '');
    notice.setAttribute('role', 'status');
    notice.hidden = true;
    tip.appendChild(notice);

    var foot = make('div', 'tip-foot');
    foot.appendChild(make('span', 'tip-action', '点击打开更新窗'));
    foot.appendChild(make('span', 'tip-safe', '验签后确认安装'));
    tip.appendChild(foot);

    var button = make('button', 'entry');
    button.type = 'button';
    button.setAttribute('aria-describedby', TIP_ID);
    var glyph = make('span', 'entry-glyph', '↑');
    glyph.setAttribute('aria-hidden', 'true');
    button.appendChild(glyph);
    button.appendChild(make('span', 'entry-label', '新版本'));

    shadow.appendChild(tip);
    shadow.appendChild(button);
    document.body.appendChild(host);

    ui.host = host;
    ui.button = button;
    ui.tip = tip;
    ui.version = version;
    ui.notes = notes;
    ui.notice = notice;
    state.mounted = true;

    button.addEventListener('mouseenter', scheduleOpen);
    button.addEventListener('mouseleave', scheduleClose);
    button.addEventListener('focus', openTip);
    button.addEventListener('blur', scheduleClose);
    button.addEventListener('click', function (event) {
      event.preventDefault();
      event.stopPropagation();
      openUpdater();
    });
    tip.addEventListener('mouseenter', cancelClose);
    tip.addEventListener('mouseleave', scheduleClose);

    document.addEventListener('pointerdown', function (event) {
      if (!state.tipOpen) return;
      var path = typeof event.composedPath === 'function' ? event.composedPath() : [];
      if (path.indexOf(host) === -1) closeTip();
    }, true);
    document.addEventListener('keydown', function (event) {
      if (event.key !== 'Escape' || !state.tipOpen) return;
      event.preventDefault();
      event.stopPropagation();
      closeTip();
    }, true);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) refresh();
    });

    render();
    refresh();
    window.setInterval(refresh, REFRESH_MS);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount, { once: true });
  } else {
    mount();
  }
})();
