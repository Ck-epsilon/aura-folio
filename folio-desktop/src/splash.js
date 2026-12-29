// Independent startup overlay. This document is loaded in `splash-overlay`
// and only consumes authoritative snapshots from Rust; it never decides that
// the homepage is ready and never advances the Rust phase by itself.

import gargantuaUrl from './assets/gargantua.png';

const invoke = window.__TAURI_INTERNALS__ && window.__TAURI_INTERNALS__.invoke
  ? window.__TAURI_INTERNALS__.invoke.bind(window.__TAURI_INTERNALS__)
  : null;

const maskCanvas = document.getElementById('splash-mask');
const glCanvas = document.getElementById('splash-gl');
const hole2dCanvas = document.getElementById('splash-hole2d');
const maskCtx = maskCanvas.getContext('2d');
const hole2dCtx = hole2dCanvas.getContext('2d');

const COLLAPSE_MS = 340;
const SINGULARITY_MS = 200;
const REVEAL_MS = 240;
const BREATH_PERIOD_MS = 2800;
const FALLBACK_FADE_MS = 180;
const UNIT = 36; // CSS px; base radius for a 72 DIP black hole.
const MAX_DPR = 2;
// The supplied Gargantua frame is 1238×646. Rendering it at 96 DIP high keeps
// its bright ring at roughly the specified 72 DIP visual diameter while
// preserving the reference pixels 1:1 inside the textured region.
const GARGANTUA_HEIGHT_CSS = 96;
const GARGANTUA_DEFAULT_ASPECT = 1238 / 646;

const gargantuaImage = new Image();
let gargantuaReady = false;
gargantuaImage.decoding = 'async';
gargantuaImage.onload = () => {
  gargantuaReady = true;
  if (renderer) renderer.uploadTexture();
  kickLoop();
};
gargantuaImage.src = gargantuaUrl;

function gargantuaAspect() {
  if (gargantuaReady && gargantuaImage.naturalHeight > 0) {
    return gargantuaImage.naturalWidth / gargantuaImage.naturalHeight;
  }
  return GARGANTUA_DEFAULT_ASPECT;
}

const reducedMedia = (() => {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)');
  } catch (_) {
    return null;
  }
})();

let latest = null;
let visual = freshVisual();
let pollTimer = 0;
let loopFrame = 0;
let renderer = null;
let lastDrawnPhase = '';
let reportedCollapse = false;
let reportedSingularity = false;
let reportedReveal = false;
let reportedFallbackClear = false;
let bodyOpacity = 1;
let width = 1;
let height = 1;
let dpr = 1;
let resizeTimer = 0;

const perf = {
  sessionId: 0,
  phase: '',
  started: 0,
  prev: 0,
  last: 0,
  deltas: [],
  longTasks: 0,
};
try {
  if (typeof PerformanceObserver === 'function') {
    new PerformanceObserver((list) => {
      if (perf.phase) perf.longTasks += list.getEntries().length;
    }).observe({ entryTypes: ['longtask'] });
  }
} catch (_) {
  /* longtask observation is optional */
}

function nowMs() {
  return performance.now();
}

function freshVisual() {
  return {
    sessionId: 0,
    phase: 'Preflight',
    phaseStart: nowMs(),
    burstStart: null,
    fadeStart: null,
    fading: false,
    mainPresentedSeen: false,
  };
}

function clamp01(value) {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeInQuad(t) {
  return t * t;
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

function isReduced(snapshot) {
  if (snapshot && snapshot.reduced_motion) return true;
  return !!(reducedMedia && reducedMedia.matches);
}

function resizeAll() {
  width = Math.max(1, window.innerWidth || 1);
  height = Math.max(1, window.innerHeight || 1);
  dpr = Math.min(MAX_DPR, Math.max(1, window.devicePixelRatio || 1));
  for (const canvas of [maskCanvas, glCanvas, hole2dCanvas]) {
    const pw = Math.max(1, Math.round(width * dpr));
    const ph = Math.max(1, Math.round(height * dpr));
    if (canvas.width !== pw) canvas.width = pw;
    if (canvas.height !== ph) canvas.height = ph;
  }
  if (renderer) renderer.onResize();
}

function clearMask() {
  maskCtx.setTransform(1, 0, 0, 1, 0, 0);
  maskCtx.clearRect(0, 0, maskCanvas.width, maskCanvas.height);
}

function withCssTransform(ctx) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function drawPreflightMask() {
  clearMask();
  withCssTransform(maskCtx);
  const cx = width / 2;
  const cy = height / 2;
  const gradient = maskCtx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(width, height) * 0.7);
  gradient.addColorStop(0, '#0c0b09');
  gradient.addColorStop(0.55, '#080807');
  gradient.addColorStop(1, '#040404');
  maskCtx.fillStyle = gradient;
  maskCtx.fillRect(0, 0, width, height);
  maskCtx.save();
  maskCtx.fillStyle = 'rgba(236, 226, 205, 0.52)';
  maskCtx.textAlign = 'center';
  maskCtx.textBaseline = 'middle';
  maskCtx.font = '600 13px "Segoe UI", system-ui, -apple-system, sans-serif';
  maskCtx.fillText('F O L I O', cx, cy);
  maskCtx.fillStyle = 'rgba(236, 226, 205, 0.14)';
  maskCtx.fillRect(cx - 18, cy + 20, 36, 1);
  maskCtx.restore();
}

function drawCollapse(progress) {
  clearMask();
  withCssTransform(maskCtx);
  const cx = width / 2;
  const cy = height / 2;
  const startRadius = Math.hypot(width / 2, height / 2) + 4;
  const endRadius = UNIT;
  const eased = easeInOutCubic(clamp01(progress));
  const radius = startRadius + (endRadius - startRadius) * eased;
  const gradient = maskCtx.createRadialGradient(cx, cy, radius * 0.15, cx, cy, radius);
  gradient.addColorStop(0, '#020202');
  gradient.addColorStop(0.72, '#090704');
  gradient.addColorStop(0.98, '#16100a');
  gradient.addColorStop(1, '#1b120a');
  maskCtx.beginPath();
  maskCtx.arc(cx, cy, radius, 0, Math.PI * 2);
  maskCtx.fillStyle = gradient;
  maskCtx.fill();

  // The wordmark fades early in the footprint collapse and never rotates.
  const wordAlpha = clamp01(1 - progress * 3.4);
  if (wordAlpha > 0) {
    maskCtx.save();
    maskCtx.globalAlpha = wordAlpha;
    maskCtx.fillStyle = 'rgba(236, 226, 205, 0.5)';
    maskCtx.textAlign = 'center';
    maskCtx.textBaseline = 'middle';
    maskCtx.font = '600 13px "Segoe UI", system-ui, -apple-system, sans-serif';
    maskCtx.fillText('F O L I O', cx, cy);
    maskCtx.restore();
  }
}

function drawBlackField() {
  clearMask();
  withCssTransform(maskCtx);
  maskCtx.fillStyle = '#040404';
  maskCtx.fillRect(0, 0, width, height);
}

const BURST_PARTICLES = (() => {
  const out = [];
  let seed = 0x9e3779b1;
  function rand() {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return ((seed >>> 0) % 100000) / 100000;
  }
  for (let i = 0; i < 96; i++) {
    out.push({
      angle: rand() * Math.PI * 2,
      speed: 0.48 + rand() * 0.95,
      size: 0.5 + rand() * 1.7,
      delay: rand() * 0.22,
      life: 0.6 + rand() * 0.55,
      warm: rand(),
    });
  }
  return out;
})();

function drawReveal(progress) {
  const p = clamp01(progress);
  clearMask();
  withCssTransform(maskCtx);
  const cx = width / 2;
  const cy = height / 2;
  const maxRadius = Math.hypot(width / 2, height / 2) + 4;
  const radius = maxRadius * easeInOutCubic(p);

  maskCtx.fillStyle = '#040404';
  maskCtx.fillRect(0, 0, width, height);

  // Punch the transparent aperture through the black field.
  maskCtx.save();
  maskCtx.globalCompositeOperation = 'destination-out';
  maskCtx.beginPath();
  maskCtx.arc(cx, cy, radius, 0, Math.PI * 2);
  maskCtx.fillStyle = 'rgba(0,0,0,1)';
  maskCtx.fill();
  maskCtx.restore();

  // Transient burst: warm central glow and limited particles, never a
  // full-screen white flash.
  const fade = Math.pow(1 - p, 1.6);
  if (fade > 0.01) {
    maskCtx.save();
    maskCtx.globalCompositeOperation = 'lighter';
    const glowRadius = Math.max(48, Math.max(width, height) * 0.14);
    const glow = maskCtx.createRadialGradient(cx, cy, 0, cx, cy, glowRadius);
    glow.addColorStop(0, `rgba(255, 232, 196, ${(0.38 * fade).toFixed(3)})`);
    glow.addColorStop(0.35, `rgba(255, 168, 92, ${(0.15 * fade).toFixed(3)})`);
    glow.addColorStop(1, 'rgba(255, 120, 60, 0)');
    maskCtx.fillStyle = glow;
    maskCtx.beginPath();
    maskCtx.arc(cx, cy, glowRadius, 0, Math.PI * 2);
    maskCtx.fill();
    for (const particle of BURST_PARTICLES) {
      const local = (p - particle.delay) / particle.life;
      if (local <= 0 || local >= 1) continue;
      const spread = (Math.max(width, height) * 0.12 + radius * 0.55) * particle.speed;
      const distance = spread * easeOutCubic(local);
      const x = cx + Math.cos(particle.angle) * distance;
      const y = cy + Math.sin(particle.angle) * distance;
      const alpha = Math.pow(1 - local, 2) * 0.62 * fade;
      const size = particle.size * (0.7 + local * 0.8);
      maskCtx.fillStyle = particle.warm > 0.5
        ? `rgba(255, 226, 186, ${alpha.toFixed(3)})`
        : `rgba(255, 166, 95, ${alpha.toFixed(3)})`;
      maskCtx.beginPath();
      maskCtx.arc(x, y, size, 0, Math.PI * 2);
      maskCtx.fill();
    }
    maskCtx.restore();
  }
}

// --------------------------------------------------------------------------
// Black hole renderer: WebGL2 primary, Canvas2D fallback.
// --------------------------------------------------------------------------

class BlackHoleRenderer {
  constructor() {
    this.gl = null;
    this.program = null;
    this.buffer = null;
    this.texture = null;
    this.textureReady = false;
    this.uniforms = {};
    this.useGL = false;
    this.contextLost = false;
    this.unavailable = false;
  }

  onResize() {
    if (this.useGL && this.gl) {
      this.gl.viewport(0, 0, glCanvas.width, glCanvas.height);
    }
  }

  ensure() {
    if (this.useGL && this.gl && !this.gl.isContextLost()) return true;
    if (this.unavailable) return false;
    if (!this.gl && !this.contextLost) {
      try {
        const gl = glCanvas.getContext('webgl2', {
          alpha: true,
          antialias: false,
          premultipliedAlpha: true,
          powerPreference: 'high-performance',
        });
        if (!gl) {
          this.unavailable = true;
          this.show2d();
          return false;
        }
        this.gl = gl;
        const vertex = this.compile(gl.VERTEX_SHADER, GARGANTUA_VERTEX_SHADER);
        const fragment = this.compile(gl.FRAGMENT_SHADER, GARGANTUA_FRAGMENT_SHADER);
        if (!vertex || !fragment) {
          this.unavailable = true;
          this.show2d();
          return false;
        }
        const program = gl.createProgram();
        gl.attachShader(program, vertex);
        gl.attachShader(program, fragment);
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
          this.unavailable = true;
          this.show2d();
          return false;
        }
        this.program = program;
        gl.useProgram(program);
        const buffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
        const loc = gl.getAttribLocation(program, 'aPos');
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
        this.buffer = buffer;
        for (const name of ['uResolution', 'uDpr', 'uScale', 'uBright', 'uAspect', 'uImageHeight', 'uTexture']) {
          this.uniforms[name] = gl.getUniformLocation(program, name);
        }
        gl.disable(gl.DEPTH_TEST);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        this.createTexture();
        this.uploadTexture();
        glCanvas.addEventListener('webglcontextlost', (event) => {
          event.preventDefault();
          this.contextLost = true;
          this.useGL = false;
          this.texture = null;
          this.textureReady = false;
          this.clearGL();
          this.show2d();
          // Next animation frame uses Canvas2D; this path is well under 100ms.
          kickLoop();
        }, false);
        if (this.textureReady) {
          this.useGL = true;
          this.showGL();
          return true;
        }
        this.useGL = false;
        this.show2d();
        return false;
      } catch (_) {
        this.unavailable = true;
        this.show2d();
        return false;
      }
    }
    if (this.gl && !this.gl.isContextLost()) {
      if (!this.texture) this.createTexture();
      if (!this.textureReady) this.uploadTexture();
      if (this.textureReady) {
        this.useGL = true;
        this.showGL();
        return true;
      }
    }
    this.useGL = false;
    this.show2d();
    return false;
  }

  createTexture() {
    const gl = this.gl;
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.texture = texture;
    this.textureReady = false;
  }

  uploadTexture() {
    if (!this.gl || this.gl.isContextLost()) return;
    if (!gargantuaReady || gargantuaImage.naturalWidth === 0) return;
    try {
      if (!this.texture) this.createTexture();
      const gl = this.gl;
      gl.bindTexture(gl.TEXTURE_2D, this.texture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        gargantuaImage,
      );
      this.textureReady = true;
    } catch (_) {
      this.textureReady = false;
    }
  }

  compile(type, source) {
    const gl = this.gl;
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  }

  showGL() {
    if (glCanvas.style.display !== 'block') glCanvas.style.display = 'block';
    if (hole2dCanvas.style.display !== 'none') hole2dCanvas.style.display = 'none';
  }

  show2d() {
    if (glCanvas.style.display !== 'none') glCanvas.style.display = 'none';
    if (hole2dCanvas.style.display !== 'block') hole2dCanvas.style.display = 'block';
  }

  clearGL() {
    if (!this.gl) return;
    try {
      this.gl.clearColor(0, 0, 0, 0);
      this.gl.clear(this.gl.COLOR_BUFFER_BIT);
    } catch (_) {
      /* context lost */
    }
  }

  clear2d() {
    hole2dCtx.setTransform(1, 0, 0, 1, 0, 0);
    hole2dCtx.clearRect(0, 0, hole2dCanvas.width, hole2dCanvas.height);
  }

  clearAll() {
    clearMask();
    this.clearGL();
    this.clear2d();
  }

  drawBlackHole(_timeSec, scale, brightness, _ring) {
    if (this.ensure()) {
      const gl = this.gl;
      gl.viewport(0, 0, glCanvas.width, glCanvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(this.program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.texture);
      gl.uniform2f(this.uniforms.uResolution, glCanvas.width, glCanvas.height);
      gl.uniform1f(this.uniforms.uDpr, dpr);
      gl.uniform1f(this.uniforms.uScale, scale);
      gl.uniform1f(this.uniforms.uBright, brightness);
      gl.uniform1f(this.uniforms.uAspect, gargantuaAspect());
      gl.uniform1f(this.uniforms.uImageHeight, GARGANTUA_HEIGHT_CSS);
      gl.uniform1i(this.uniforms.uTexture, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    } else {
      this.draw2d(_timeSec, scale, brightness, _ring);
    }
  }

  draw2d(_timeSec, scale, brightness, _ring) {
    const ctx = hole2dCtx;
    this.clear2d();
    if (!gargantuaReady) return;
    withCssTransform(ctx);
    const aspect = gargantuaAspect();
    const imageHeight = GARGANTUA_HEIGHT_CSS * scale;
    const imageWidth = imageHeight * aspect;
    const x = (width - imageWidth) / 2;
    const y = (height - imageHeight) / 2;
    ctx.save();
    try {
      ctx.filter = `brightness(${brightness.toFixed(3)})`;
    } catch (_) {
      /* Canvas2D filters are optional */
    }
    ctx.drawImage(gargantuaImage, x, y, imageWidth, imageHeight);
    ctx.restore();
    // Soft edge fade matches the shader so the reference’s dark background
    // plate does not leave hard rectangular edges over the desktop.
    ctx.save();
    ctx.globalCompositeOperation = 'destination-in';
    let gradient = ctx.createLinearGradient(x, 0, x + imageWidth, 0);
    gradient.addColorStop(0, 'rgba(0,0,0,0)');
    gradient.addColorStop(0.06, 'rgba(0,0,0,1)');
    gradient.addColorStop(0.94, 'rgba(0,0,0,1)');
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
    gradient = ctx.createLinearGradient(0, y, 0, y + imageHeight);
    gradient.addColorStop(0, 'rgba(0,0,0,0)');
    gradient.addColorStop(0.08, 'rgba(0,0,0,1)');
    gradient.addColorStop(0.92, 'rgba(0,0,0,1)');
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }
}

const GARGANTUA_VERTEX_SHADER = `#version 300 es
in vec2 aPos;
out vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

// Pixel-for-pixel reference frame texture. The supplied 1238×646 image is
// sampled 1:1 inside the textured region; only an outer 6%/8% edge fade,
// breathing brightness and breathing scale touch it. No procedural lensing or
// recolouring is applied to the reference pixels.
const GARGANTUA_FRAGMENT_SHADER = `#version 300 es
precision highp float;
uniform sampler2D uTexture;
uniform vec2 uResolution;
uniform float uDpr;
uniform float uScale;
uniform float uBright;
uniform float uAspect;
uniform float uImageHeight;
out vec4 outColor;
void main() {
  vec2 css = gl_FragCoord.xy / uDpr;
  vec2 center = (uResolution / uDpr) * 0.5;
  float imageHeight = uImageHeight * uScale;
  float imageWidth = imageHeight * uAspect;
  vec2 uv = vec2(
    (css.x - center.x) / imageWidth + 0.5,
    (css.y - center.y) / imageHeight + 0.5
  );
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
    outColor = vec4(0.0);
    return;
  }
  vec4 tex = texture(uTexture, uv);
  float edge = smoothstep(0.0, 0.06, uv.x)
    * (1.0 - smoothstep(0.94, 1.0, uv.x))
    * smoothstep(0.0, 0.08, uv.y)
    * (1.0 - smoothstep(0.92, 1.0, uv.y));
  float alpha = tex.a * edge;
  vec3 rgb = tex.rgb * uBright;
  outColor = vec4(rgb * alpha, alpha);
}`;

// --------------------------------------------------------------------------
// Snapshot-driven presentation loop.
// --------------------------------------------------------------------------

function setBodyOpacity(value) {
  bodyOpacity = clamp01(value);
  document.body.style.opacity = bodyOpacity.toFixed(3);
}

function stopLoop() {
  if (loopFrame) {
    cancelAnimationFrame(loopFrame);
    loopFrame = 0;
  }
}

function phaseNeedsLoop(phase, snapshot) {
  if (!snapshot) return false;
  switch (phase) {
    case 'Preflight':
      return false;
    case 'FootprintCollapse':
      return true;
    case 'BlackHoleBreathing':
      return true;
    case 'SingularityConverge':
      return true;
    case 'BurstReveal':
      return true;
    case 'Fallback':
      return !reportedFallbackClear;
    default:
      return false;
  }
}

function kickLoop() {
  if (loopFrame) return;
  if (!latest) return;
  if (phaseNeedsLoop(visual.phase, latest)) {
    loopFrame = requestAnimationFrame(frame);
  }
}

function resetForSession(snapshot) {
  flushPerf();
  stopLoop();
  if (renderer) renderer.clearAll();
  visual = freshVisual();
  visual.sessionId = snapshot ? snapshot.session_id : 0;
  visual.phase = snapshot ? snapshot.phase : 'Preflight';
  visual.phaseStart = nowMs();
  reportedCollapse = false;
  reportedSingularity = false;
  reportedReveal = false;
  reportedFallbackClear = false;
  lastDrawnPhase = '';
  setBodyOpacity(1);
}

function onSessionEndByFallback() {
  if (visual.fading) return;
  visual.fading = true;
  visual.fadeStart = nowMs();
  kickLoop();
}

function refreshSoon() {
  clearTimeout(pollTimer);
  pollTimer = setTimeout(poll, 0);
}

window.__folioOverlayRefresh = refreshSoon;

function round2(value) {
  return Number(value.toFixed(2));
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * p) - 1));
  return sorted[index];
}

function flushPerf() {
  if (!perf.phase) return;
  const phase = perf.phase;
  const sessionId = perf.sessionId;
  const deltas = perf.deltas;
  const longTasks = perf.longTasks;
  const started = perf.started;
  const last = perf.last;
  perf.phase = '';
  perf.sessionId = 0;
  perf.started = 0;
  perf.prev = 0;
  perf.last = 0;
  perf.deltas = [];
  perf.longTasks = 0;
  if (!invoke || deltas.length === 0) return;
  const sorted = deltas.slice().sort((a, b) => a - b);
  let total = 0;
  let over50 = 0;
  for (const delta of deltas) {
    total += delta;
    if (delta > 50) over50 += 1;
  }
  const metric = {
    session_id: sessionId,
    phase,
    frames: deltas.length,
    duration_ms: round2(Math.max(0, last - started)),
    avg_ms: round2(total / deltas.length),
    p50_ms: round2(percentile(sorted, 0.5)),
    p95_ms: round2(percentile(sorted, 0.95)),
    p99_ms: round2(percentile(sorted, 0.99)),
    max_ms: round2(sorted[sorted.length - 1]),
    over_50ms: over50,
    long_tasks: longTasks,
  };
  invoke('report_metrics', { metric }).catch(() => {});
}

function beginPerf(sessionId, phase, now) {
  if (perf.sessionId === sessionId && perf.phase === phase) return;
  flushPerf();
  if (!phase || !sessionId) return;
  perf.sessionId = sessionId;
  perf.phase = phase;
  perf.started = now;
  perf.prev = 0;
  perf.last = now;
  perf.deltas = [];
  perf.longTasks = 0;
}

function recordPerfFrame(now) {
  if (!perf.phase) return;
  if (perf.prev > 0) perf.deltas.push(Math.max(0, now - perf.prev));
  perf.prev = now;
  perf.last = now;
}

function metricPhaseFor(phase, snapshot) {
  if (!snapshot) return '';
  if (phase === 'FootprintCollapse' || phase === 'BlackHoleBreathing' || phase === 'SingularityConverge') {
    return phase;
  }
  if (phase === 'BurstReveal') {
    return snapshot.main_presented && visual.burstStart !== null ? phase : '';
  }
  return '';
}

function report(command, args) {
  if (!invoke) return Promise.resolve();
  return invoke(command, args).then(() => {
    refreshSoon();
  }).catch(() => {});
}

function frame(now) {
  loopFrame = 0;
  if (!latest) return;
  const reduced = isReduced(latest);
  const phase = visual.phase;
  beginPerf(visual.sessionId, metricPhaseFor(phase, latest), now);
  recordPerfFrame(now);

  if (phase === 'Fallback') {
    const fade = clamp01((now - visual.fadeStart) / FALLBACK_FADE_MS);
    setBodyOpacity(1 - fade);
    if (fade >= 1) {
      stopLoop();
      if (renderer) renderer.clearAll();
      if (!reportedFallbackClear) {
        reportedFallbackClear = true;
        report('report_overlay_cleared', { session_id: visual.sessionId });
      }
      return;
    }
    loopFrame = requestAnimationFrame(frame);
    return;
  }

  if (reduced) {
    if (phase === 'FootprintCollapse') {
      drawPreflightMask();
      if (!reportedCollapse) {
        reportedCollapse = true;
        report('report_phase_complete', {
          session_id: visual.sessionId,
          phase: 'FootprintCollapse',
        });
      }
    } else if (phase === 'BlackHoleBreathing') {
      drawPreflightMask();
    } else if (phase === 'SingularityConverge') {
      drawPreflightMask();
      if (!reportedSingularity) {
        reportedSingularity = true;
        report('report_phase_complete', {
          session_id: visual.sessionId,
          phase: 'SingularityConverge',
        });
      }
    } else if (phase === 'BurstReveal') {
      if (latest.main_presented) {
        // Short fade-in of the real home; no black hole, burst or CRT.
        const elapsed = now - visual.phaseStart;
        const progress = clamp01(elapsed / 180);
        setBodyOpacity(1 - progress);
        if (progress >= 1) {
          if (renderer) renderer.clearAll();
          if (!reportedReveal) {
            reportedReveal = true;
            report('report_reveal_complete', { session_id: visual.sessionId });
          }
          // Keep polling; phase will move to CrtPostProcess/Interactive.
          return;
        }
        loopFrame = requestAnimationFrame(frame);
      } else {
        drawPreflightMask();
        loopFrame = requestAnimationFrame(frame);
      }
    } else if (phase === 'CrtPostProcess' || phase === 'Interactive') {
      if (renderer) renderer.clearAll();
      return;
    }
    return;
  }

  switch (phase) {
    case 'Preflight': {
      drawPreflightMask();
      return;
    }
    case 'FootprintCollapse': {
      const progress = clamp01((now - visual.phaseStart) / COLLAPSE_MS);
      drawCollapse(progress);
      if (progress >= 1 && !reportedCollapse) {
        reportedCollapse = true;
        report('report_phase_complete', {
          session_id: visual.sessionId,
          phase: 'FootprintCollapse',
        });
      }
      if (progress < 1) loopFrame = requestAnimationFrame(frame);
      return;
    }
    case 'BlackHoleBreathing': {
      clearMask();
      const elapsed = now - visual.phaseStart;
      const breath = Math.sin((elapsed / BREATH_PERIOD_MS) * Math.PI * 2);
      const scale = 1 + 0.06 * breath;
      const brightness = 1 + 0.06 * Math.sin((elapsed / BREATH_PERIOD_MS) * Math.PI * 2 + 0.7);
      const ring = 1 + 0.06 * Math.sin((elapsed / BREATH_PERIOD_MS) * Math.PI * 2 + 1.4);
      renderer.drawBlackHole(now / 1000, scale, brightness, ring);
      loopFrame = requestAnimationFrame(frame);
      return;
    }
    case 'SingularityConverge': {
      clearMask();
      const progress = clamp01((now - visual.phaseStart) / SINGULARITY_MS);
      const eased = easeInQuad(progress);
      const scale = Math.max(0.012, 1 - 0.988 * eased);
      const brightness = 1 - 0.62 * progress;
      const ring = 1 + 0.12 * progress;
      renderer.drawBlackHole(now / 1000, scale, brightness, ring);
      if (progress >= 1 && !reportedSingularity) {
        reportedSingularity = true;
        report('report_phase_complete', {
          session_id: visual.sessionId,
          phase: 'SingularityConverge',
        });
      }
      if (progress < 1) loopFrame = requestAnimationFrame(frame);
      return;
    }
    case 'BurstReveal': {
      if (renderer) renderer.clearAll();
      if (!latest.main_presented) {
        drawBlackField();
        loopFrame = requestAnimationFrame(frame);
        return;
      }
      if (visual.burstStart === null) visual.burstStart = now;
      const progress = clamp01((now - visual.burstStart) / REVEAL_MS);
      drawReveal(progress);
      if (progress >= 1) {
        clearMask();
        if (!reportedReveal) {
          reportedReveal = true;
          report('report_reveal_complete', { session_id: visual.sessionId });
        }
        // Do not spin while waiting for Rust to hide the window.
        return;
      }
      loopFrame = requestAnimationFrame(frame);
      return;
    }
    case 'CrtPostProcess':
    case 'Interactive': {
      if (renderer) renderer.clearAll();
      return;
    }
    default: {
      drawPreflightMask();
      return;
    }
  }
}

function onSnapshot(snapshot) {
  if (!snapshot || !snapshot.session_id) return;
  const now = nowMs();
  const isNewSession = visual.sessionId !== snapshot.session_id;
  if (isNewSession) {
    resetForSession(snapshot);
    latest = snapshot;
    if (snapshot.phase === 'Fallback') {
      onSessionEndByFallback();
    } else {
      // Draw the neutral mask synchronously for the new session, then start
      // whichever local animation the authoritative phase calls for.
      drawPreflightMask();
      visual.phaseStart = now;
      lastDrawnPhase = visual.phase;
      if (visual.phase === 'CrtPostProcess' || visual.phase === 'Interactive') {
        clearMask();
        if (renderer) renderer.clearAll();
      } else {
        kickLoop();
      }
    }
    return;
  }
  latest = snapshot;
  if (snapshot.phase !== visual.phase) {
    flushPerf();
    visual.phase = snapshot.phase;
    visual.phaseStart = now;
    visual.burstStart = null;
    lastDrawnPhase = snapshot.phase;
    if (snapshot.phase === 'Fallback') {
      onSessionEndByFallback();
    } else if (snapshot.phase === 'Interactive') {
      stopLoop();
      if (renderer) renderer.clearAll();
      clearMask();
      setBodyOpacity(1);
    } else if (snapshot.phase === 'CrtPostProcess') {
      stopLoop();
      if (renderer) renderer.clearAll();
      clearMask();
    } else if (snapshot.phase === 'Preflight') {
      drawPreflightMask();
    } else {
      kickLoop();
    }
  } else if (snapshot.phase === 'BurstReveal' && snapshot.main_presented) {
    kickLoop();
  } else if (snapshot.session_id && snapshot.phase === 'FootprintCollapse' && reportedCollapse) {
    // The report response may arrive with the same phase while Rust is about
    // to acknowledge; keep polling, no local phase is invented.
  }
}

function poll() {
  if (!invoke) return;
  invoke('get_startup_snapshot').then((snapshot) => {
    onSnapshot(snapshot);
    const terminal = snapshot && (snapshot.phase === 'Interactive' || snapshot.phase === 'Fallback');
    pollTimer = setTimeout(poll, terminal ? 160 : 50);
  }).catch(() => {
    pollTimer = setTimeout(poll, 250);
  });
}

function signalReady() {
  if (!invoke) return;
  invoke('startup_overlay_ready').catch(() => {});
}

window.__folioSplashReset = function resetFromRust() {
  flushPerf();
  stopLoop();
  if (renderer) renderer.clearAll();
  visual = freshVisual();
  reportedCollapse = false;
  reportedSingularity = false;
  reportedReveal = false;
  reportedFallbackClear = false;
  latest = null;
  setBodyOpacity(1);
  drawPreflightMask();
};

function initialize() {
  resizeAll();
  renderer = new BlackHoleRenderer();
  renderer.show2d();
  drawPreflightMask();
  setBodyOpacity(1);
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      resizeAll();
      if (latest) {
        visual.phaseStart = nowMs();
        if (visual.phase === 'Preflight') drawPreflightMask();
        kickLoop();
      }
    }, 80);
  });
  if (reducedMedia && reducedMedia.addEventListener) {
    reducedMedia.addEventListener('change', () => refreshSoon());
  }
  // The neutral mask above was painted synchronously. Signal immediately so
  // the hidden window can be shown without depending on a throttled timer or
  // rAF; the compositor presents the already-drawn canvas on show.
  signalReady();
  poll();
}

initialize();
