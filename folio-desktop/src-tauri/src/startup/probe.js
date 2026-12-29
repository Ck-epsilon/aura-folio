(function () {
  'use strict';

  // Runs in the main WebView on every document. Only the official loopback
  // document is observed; the local Folio shell and dev server are inert.
  if (window.top !== window) return;
  var host = window.location.hostname;
  if (host !== '127.0.0.1' && host !== 'localhost' && host !== '::1' && host !== '[::1]') return;
  if (window.location.port === '1420') return;
  if (host === 'tauri.localhost' || host === 'tauri') return;
  if (window.__folioStartupProbeInstalled) return;
  window.__folioStartupProbeInstalled = true;

  var invoke = null;
  var debugCount = 0;
  var signalDebugCount = 0;
  var homeReportedSession = 0;
  var presentRequestedSession = 0;
  var crtState = null;
  var crtDoneSession = 0;
  var lastSessionId = 0;
  var readyTicks = 0;
  var pollTimer = 0;
  var latestSnapshot = null;
  var shownSession = 0;
  var longTaskTotal = 0;
  try {
    if (typeof PerformanceObserver === 'function') {
      new PerformanceObserver(function (list) {
        longTaskTotal += list.getEntries().length;
      }).observe({ entryTypes: ['longtask'] });
    }
  } catch (_) {
    /* longtask observation is optional */
  }

  function debug(message) {
    var text = String(message).slice(0, 300);
    if (window.__FOLIO_PROBE_DEBUG__) {
      try {
        fetch('/__folio_probe_log?m=' + encodeURIComponent(text), { cache: 'no-store' }).catch(function () {});
      } catch (_) {
        /* debug only */
      }
    }
  }

  function invokeSafe(command, args) {
    return invoke(command, args || {}).catch(function () {});
  }

  function isReduced(snapshot) {
    if (snapshot && snapshot.reduced_motion) return true;
    try {
      return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (_) {
      return false;
    }
  }

  function assetsReady() {
    if (document.readyState !== 'complete') return false;
    if (document.fonts && document.fonts.status !== 'loaded') return false;
    var images = document.images || [];
    for (var i = 0; i < images.length; i++) {
      if (!images[i].complete) return false;
    }
    return true;
  }

  // The official BootPage owns [data-dsh-boot] and its spinner
  // [data-dsh-boot-spinner]. AppWebEntry hands the root to the UI renderer;
  // BootHandoff commits the real app and then removes that boot node. Its
  // removal, together with a populated, interactive root, is the hydration
  // hand-off signal. No selector for an individual homepage widget is needed.
  function readySignals() {
    var root = document.getElementById('root');
    if (!root) {
      if (signalDebugCount < 3) {
        signalDebugCount += 1;
        debug('no root: state=' + document.readyState + ' path=' + window.location.pathname);
      }
      return null;
    }
    var boot = root.querySelector('[data-dsh-boot]');
    var mounted = boot === null && root.childElementCount > 0;
    if (!mounted) {
      if (signalDebugCount < 3) {
        signalDebugCount += 1;
        debug('not mounted: boot=' + (boot !== null) + ' children=' + root.childElementCount + ' state=' + document.readyState + ' visible=' + document.visibilityState);
      }
      return null;
    }
    var interactive = root.querySelector(
      'button, a[href], input, textarea, select, [role="button"], [contenteditable="true"], [tabindex]'
    );
    var assets = assetsReady();
    return {
      route: window.location.pathname,
      mounted: mounted && window.location.pathname === '/',
      hydration_complete: mounted && interactive !== null && assets && document.readyState === 'complete',
      critical_assets_ready: assets,
    };
  }

  function clearCrt() {
    if (!crtState) return;
    var state = crtState;
    crtState = null;
    if (state.frame) cancelAnimationFrame(state.frame);
    if (state.timers) {
      for (var i = 0; i < state.timers.length; i++) clearTimeout(state.timers[i]);
    }
    try {
      if (state.layer && state.layer.parentNode) state.layer.parentNode.removeChild(state.layer);
      if (state.style && state.style.parentNode) state.style.parentNode.removeChild(state.style);
      document.documentElement.classList.remove('folio-startup-crt');
      if (state.root) {
        state.root.inert = state.previous.inert;
        if (!state.previous.hadInert) state.root.removeAttribute('inert');
        state.root.style.filter = state.previous.filter;
        state.root.style.transition = state.previous.transition;
        state.root.style.translate = state.previous.translate;
        state.root.style.pointerEvents = state.previous.pointerEvents;
      }
    } catch (error) {
      // Cleanup must never leave the input gate behind.
      try {
        document.documentElement.classList.remove('folio-startup-crt');
        var stale = document.getElementById('folio-startup-crt');
        if (stale && stale.parentNode) stale.parentNode.removeChild(stale);
        var staleStyle = document.getElementById('folio-startup-crt-style');
        if (staleStyle && staleStyle.parentNode) staleStyle.parentNode.removeChild(staleStyle);
        if (state.root) {
          state.root.inert = false;
          state.root.removeAttribute('inert');
          state.root.style.filter = '';
          state.root.style.pointerEvents = '';
          state.root.style.translate = '';
        }
      } catch (_) {
        /* process teardown */
      }
    }
  }

  function completeCrt(sessionId) {
    crtDoneSession = sessionId;
    invoke('report_crt_complete', { session_id: sessionId }).catch(function () {
      // Rust's bounded CRT timeout remains the recovery path.
    });
  }

  function startReducedCrt(sessionId) {
    if (crtState && crtState.sessionId === sessionId) return;
    crtState = { sessionId: sessionId, reduced: true };
    invoke('report_crt_armed', { session_id: sessionId })
      .then(function () {
        crtState = null;
        crtDoneSession = sessionId;
        return invoke('report_crt_complete', { session_id: sessionId }).catch(function () {});
      })
      .catch(function () {
        if (crtState && crtState.sessionId === sessionId) crtState = null;
      });
  }

  function round2(value) {
    return Number(value.toFixed(2));
  }

  function percentile(sorted, p) {
    if (sorted.length === 0) return 0;
    var index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * p) - 1));
    return sorted[index];
  }

  function reportCrtMetrics(state) {
    var deltas = state.frameDeltas;
    if (!deltas || deltas.length === 0) return;
    var sorted = deltas.slice().sort(function (a, b) { return a - b; });
    var total = 0;
    var over50 = 0;
    for (var i = 0; i < deltas.length; i++) {
      total += deltas[i];
      if (deltas[i] > 50) over50 += 1;
    }
    var metric = {
      session_id: state.sessionId,
      phase: 'CrtPostProcess',
      frames: deltas.length,
      duration_ms: round2(Math.max(0, state.framePrev - state.frameStarted)),
      avg_ms: round2(total / deltas.length),
      p50_ms: round2(percentile(sorted, 0.5)),
      p95_ms: round2(percentile(sorted, 0.95)),
      p99_ms: round2(percentile(sorted, 0.99)),
      max_ms: round2(sorted[sorted.length - 1]),
      over_50ms: over50,
      long_tasks: Math.max(0, longTaskTotal - state.longTaskStart),
    };
    invoke('report_metrics', { metric: metric }).catch(function () {});
  }

  function startCrt(sessionId, reduced) {
    if (crtState && crtState.sessionId === sessionId) return;
    clearCrt();
    if (reduced) {
      startReducedCrt(sessionId);
      return;
    }
    var root = document.getElementById('root');
    if (!root) return;

    var style = document.createElement('style');
    style.id = 'folio-startup-crt-style';
    style.textContent = [
      '#folio-startup-crt{position:fixed;inset:0;z-index:2147482000;pointer-events:none;opacity:1;overflow:hidden;transition:opacity 100ms linear;}',
      '#folio-startup-crt .folio-crt-scan{position:absolute;inset:0;background:repeating-linear-gradient(0deg,rgba(0,0,0,.16) 0,rgba(0,0,0,.16) 1px,transparent 1px,transparent 3px);}',
      '#folio-startup-crt .folio-crt-noise{position:absolute;inset:0;width:100%;height:100%;opacity:.075;image-rendering:pixelated;}',
      '#folio-startup-crt .folio-crt-roll{position:absolute;left:0;right:0;height:22%;top:0;background:linear-gradient(180deg,transparent,rgba(232,240,255,.075),transparent);will-change:transform;}',
      '#folio-startup-crt .folio-crt-vignette{position:absolute;inset:0;background:radial-gradient(ellipse at center,transparent 47%,rgba(0,0,0,.42) 100%);}',
      '#folio-startup-crt .folio-crt-glow{position:absolute;inset:0;box-shadow:inset 0 0 90px rgba(215,230,255,.10);}',
      'html.folio-startup-crt #root{will-change:filter,translate;}',
    ].join('');
    var layer = document.createElement('div');
    layer.id = 'folio-startup-crt';
    layer.setAttribute('aria-hidden', 'true');
    var scan = document.createElement('div');
    scan.className = 'folio-crt-scan';
    var noise = document.createElement('canvas');
    noise.className = 'folio-crt-noise';
    var roll = document.createElement('div');
    roll.className = 'folio-crt-roll';
    var vignette = document.createElement('div');
    vignette.className = 'folio-crt-vignette';
    var glow = document.createElement('div');
    glow.className = 'folio-crt-glow';
    layer.appendChild(scan);
    layer.appendChild(noise);
    layer.appendChild(roll);
    layer.appendChild(vignette);
    layer.appendChild(glow);

    var previous = {
      filter: root.style.filter,
      transition: root.style.transition,
      translate: root.style.translate,
      pointerEvents: root.style.pointerEvents,
      inert: root.inert,
      hadInert: root.hasAttribute('inert'),
    };
    var state = {
      sessionId: sessionId,
      root: root,
      style: style,
      layer: layer,
      previous: previous,
      timers: [],
      frame: 0,
      noiseFrames: [],
      noiseIndex: 0,
      noiseLast: 0,
      jitterEnabled: false,
      frameDeltas: [],
      framePrev: 0,
      frameStarted: 0,
      longTaskStart: 0,
    };
    crtState = state;

    document.head.appendChild(style);
    document.documentElement.classList.add('folio-startup-crt');
    document.body.appendChild(layer);
    try {
      if (document.activeElement && typeof document.activeElement.blur === 'function') {
        document.activeElement.blur();
      }
      root.inert = true;
      root.style.pointerEvents = 'none';
      root.style.transition = 'none';
      root.style.filter = 'grayscale(1) contrast(1.08) brightness(0.97)';

      // Adaptive noise: 4 precomputed frames at low resolution. High scale /
      // large surfaces drop jitter and lower noise refresh cost.
      var vw = Math.max(1, window.innerWidth || 1280);
      var vh = Math.max(1, window.innerHeight || 800);
      var dpr = window.devicePixelRatio || 1;
      var highLoad = vw * vh * dpr * dpr > 4200000 || dpr > 1.6;
      state.jitterEnabled = !highLoad;
      if (layer.querySelector && highLoad) {
        layer.style.opacity = '0.94';
      }
      var nw = highLoad ? 96 : 160;
      var nh = highLoad ? 54 : 90;
      noise.width = nw;
      noise.height = nh;
      var nctx = noise.getContext('2d');
      if (nctx) {
        for (var f = 0; f < 4; f++) {
          var data = nctx.createImageData(nw, nh);
          for (var p = 0; p < data.data.length; p += 4) {
            var v = Math.floor(Math.random() * 255);
            data.data[p] = v;
            data.data[p + 1] = v;
            data.data[p + 2] = v;
            data.data[p + 3] = 255;
          }
          state.noiseFrames.push(data);
        }
        nctx.putImageData(state.noiseFrames[0], 0, 0);
      }

      var start = performance.now();
      state.frameStarted = start;
      state.longTaskStart = longTaskTotal;
      function frame(now) {
        if (!crtState || crtState.sessionId !== sessionId) return;
        if (state.framePrev > 0) state.frameDeltas.push(Math.max(0, now - state.framePrev));
        state.framePrev = now;
        var t = now - start;
        var rollCycle = (t % 1400) / 1400;
        roll.style.transform = 'translateY(' + ((rollCycle * 100 - 22).toFixed(2)) + '%)';
        if (state.jitterEnabled) {
          var jitter = Math.sin(t / 680) * 0.9 + Math.sin(t / 137) * 0.25;
          root.style.translate = jitter.toFixed(2) + 'px 0';
        }
        if (now - state.noiseLast >= (highLoad ? 120 : 64)) {
          state.noiseLast = now;
          if (nctx && state.noiseFrames.length) {
            state.noiseIndex = (state.noiseIndex + 1) % state.noiseFrames.length;
            nctx.putImageData(state.noiseFrames[state.noiseIndex], 0, 0);
          }
        }
        state.frame = requestAnimationFrame(frame);
      }
      state.frame = requestAnimationFrame(frame);

      var arm = invoke('report_crt_armed', { session_id: sessionId });
      arm.then(function () {
        if (!crtState || crtState.sessionId !== sessionId) return;
        var already = performance.now() - start;
        var hold = Math.max(0, 1000 - already);
        state.timers.push(setTimeout(function () {
          if (!crtState || crtState.sessionId !== sessionId) return;
          try {
            if (state.frame) cancelAnimationFrame(state.frame);
            layer.style.opacity = '0';
            root.style.transition = 'filter 100ms linear, translate 100ms linear';
            root.style.filter = 'grayscale(0) contrast(1) brightness(1)';
            root.style.translate = '0px 0px';
          } catch (_) {
            /* cleanup below */
          }
          state.timers.push(setTimeout(function () {
            if (!crtState || crtState.sessionId !== sessionId) return;
            reportCrtMetrics(state);
            clearCrt();
            completeCrt(sessionId);
          }, 100));
        }, hold));
      }).catch(function () {
        if (crtState && crtState.sessionId === sessionId) clearCrt();
      });
    } catch (_) {
      clearCrt();
      // If CRT could not be installed, still release the overlay and skip to
      // Interactive rather than leave an input gate behind.
      invoke('report_crt_armed', { session_id: sessionId }).then(function () {
        crtDoneSession = sessionId;
        return invoke('report_crt_complete', { session_id: sessionId }).catch(function () {});
      }).catch(function () {});
    }
  }

  function presented(sessionId) {
    if (presentRequestedSession === sessionId) return;
    presentRequestedSession = sessionId;
    function waitVisible() {
      if (document.visibilityState !== 'visible') {
        setTimeout(waitVisible, 25);
        return;
      }
      requestAnimationFrame(function () {
        if (document.visibilityState !== 'visible') {
          waitVisible();
          return;
        }
        invoke('report_main_presented', {
          session_id: sessionId,
          first_frame_ts: performance.now(),
        }).catch(function () {
          if (presentRequestedSession === sessionId) presentRequestedSession = 0;
        });
      });
    }
    waitVisible();
  }

  // Rust calls this synchronously right after showing the main window during
  // BurstReveal. Waiting for the next 80ms snapshot poll would make first-frame
  // confirmation miss the two-rAF budget.
  window.__folioMainShown = function (sessionId) {
    if (!sessionId) return;
    shownSession = sessionId;
    presented(sessionId);
  };

  function schedule(delay) {
    clearTimeout(pollTimer);
    pollTimer = setTimeout(poll, delay);
  }

  function poll() {
    invoke('get_startup_snapshot').then(function (snapshot) {
      latestSnapshot = snapshot;
      if (!snapshot || !snapshot.session_id) {
        schedule(200);
        return;
      }
      var sessionId = snapshot.session_id;
      if (lastSessionId !== sessionId) {
        if (lastSessionId !== 0) {
          clearCrt();
          homeReportedSession = 0;
          presentRequestedSession = 0;
          crtDoneSession = 0;
          readyTicks = 0;
        }
        lastSessionId = sessionId;
      }
      if (snapshot.phase === 'Interactive' || snapshot.phase === 'Fallback') {
        clearCrt();
        schedule(300);
        return;
      }

      if (!snapshot.home_ready && homeReportedSession !== sessionId) {
        var signals = readySignals();
        if (signals && signals.mounted && signals.hydration_complete && signals.critical_assets_ready) {
          readyTicks += 1;
          if (readyTicks >= 2) {
            homeReportedSession = sessionId;
            invoke('report_home_ready', {
              session_id: sessionId,
              route: signals.route,
              mounted: signals.mounted,
              hydration_complete: signals.hydration_complete,
              critical_assets_ready: signals.critical_assets_ready,
            }).catch(function () {
              if (homeReportedSession === sessionId) homeReportedSession = 0;
            });
          }
        } else {
          readyTicks = 0;
        }
      }

      if (snapshot.phase === 'BurstReveal' && !snapshot.main_presented && shownSession === sessionId) {
        presented(sessionId);
      }

      if (snapshot.phase === 'CrtPostProcess') {
        if (crtDoneSession !== sessionId) startCrt(sessionId, isReduced(snapshot));
      }

      schedule(80);
    }).catch(function (error) {
      if (debugCount < 5) {
        debugCount += 1;
        debug('snapshot error: ' + (error && error.message ? error.message : String(error)));
      }
      schedule(250);
    });
  }

  // The main window is hidden while the official page loads. Polling must
  // continue because readiness is adjudicated by Rust, not by this script.
  function boot(attempt) {
    if ((attempt || 0) === 0) {
      debug('script entered; path=' + window.location.pathname + ' port=' + window.location.port + ' state=' + document.readyState);
    }
    var internals = window.__TAURI_INTERNALS__;
    if (internals && typeof internals.invoke === 'function') {
      invoke = internals.invoke.bind(internals);
      debug('probe started; url=' + window.location.pathname + ' state=' + document.readyState + ' visible=' + document.visibilityState);
      poll();
      return;
    }
    if ((attempt || 0) < 400) {
      setTimeout(function () { boot((attempt || 0) + 1); }, 50);
    }
  }

  boot(0);
})();
