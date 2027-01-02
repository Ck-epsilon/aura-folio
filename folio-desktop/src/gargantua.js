// Gargantua emblem shader and fixed camera, shared by src/splash.js and
// scripts/gargantua-render.mjs (the Canvas2D fallback PNG generator).
//
// Derived from HinaAyanami/gargantua-webgl (blackhole.html), MIT License,
// Copyright (c) 2026 HinaAyanami. See THIRD_PARTY_NOTICES.md.
// AuraFolio changes: replace the star field with a transparent sky, restrict
// drawing to a centered emblem box (uImageHeight/uAspect/uScale), drive the
// disk time animation and breathing brightness from uniforms, and emit a
// premultiplied alpha that also carries the emissive glow so the emblem
// composites over any backdrop and into the fallback PNG.
// The geodesic integration, accretion-disk sampling and tone mapping follow
// the upstream shader.

export const GARGANTUA_HEIGHT_CSS = 96;
export const GARGANTUA_ASPECT = 3.0;
export const GARGANTUA_STEPS = 220;
export const GARGANTUA_DISK_IN = 3.0;
export const GARGANTUA_DISK_OUT = 15.0;
export const GARGANTUA_EXPOSURE = 0.85;
export const GARGANTUA_DISK_BRIGHT = 1.0;
export const GARGANTUA_FOV_DEGREES = 42.0;

export const GARGANTUA_CAMERA = (() => {
  const yaw = 0.55;
  const pitch = 0.16;
  const dist = 33.0;
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const pos = [dist * cp * Math.sin(yaw), dist * sp, dist * cp * Math.cos(yaw)];
  const fl = Math.hypot(pos[0], pos[1], pos[2]);
  const fwd = [-pos[0] / fl, -pos[1] / fl, -pos[2] / fl];
  const rl = Math.hypot(fwd[2], fwd[0]);
  const right = [-fwd[2] / rl, 0, fwd[0] / rl];
  const up = [
    right[1] * fwd[2] - right[2] * fwd[1],
    right[2] * fwd[0] - right[0] * fwd[2],
    right[0] * fwd[1] - right[1] * fwd[0],
  ];
  return { pos, fwd, right, up, tanHalf: Math.tan((GARGANTUA_FOV_DEGREES * Math.PI) / 360) };
})();

export const GARGANTUA_VERTEX_SHADER = `#version 300 es
layout(location = 0) in vec2 aPos;
void main(){ gl_Position = vec4(aPos, 0.0, 1.0); }`;

export const GARGANTUA_FRAGMENT_SHADER = `#version 300 es
// Derivative of HinaAyanami/gargantua-webgl (blackhole.html), MIT License.
// Copyright (c) 2026 HinaAyanami. See folio-desktop/THIRD_PARTY_NOTICES.md.
// Changes for AuraFolio: transparent sky instead of starField(), a centered
// emblem box driven by uImageHeight/uAspect/uScale, breathing brightness and
// animated disk time. The geodesic integration and disk sampling are unchanged.
precision highp float;
precision highp int;

out vec4 fragColor;

uniform vec2  uResolution;
uniform float uDpr;
uniform float uScale;
uniform float uBright;
uniform float uAspect;
uniform float uImageHeight;
uniform float uTime;
uniform vec3  uCamPos;
uniform vec3  uCamFwd;
uniform vec3  uCamRight;
uniform vec3  uCamUp;
uniform float uTanHalf;
uniform int   uSteps;
uniform float uDiskIn;
uniform float uDiskOut;
uniform float uExposure;
uniform float uDiskBright;

const float RS      = 1.0;    // Schwarzschild radius (G=c=1, rs=2M)
const float ESCAPE  = 46.0;   // escape radius
const float DISK_Y  = 0.0;    // accretion disk plane y=0

/* ================= noise ================= */
float hash13(vec3 p3){
  p3 = fract(p3 * 0.1031);
  p3 += dot(p3, p3.zyx + 31.32);
  return fract((p3.x + p3.y) * p3.z);
}
vec3 hash33(vec3 p3){
  p3 = fract(p3 * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yxz + 33.33);
  return fract((p3.xxy + p3.yxx) * p3.zyx);
}
float vnoise(vec3 x){
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  float a = mix(mix(hash13(i + vec3(0,0,0)), hash13(i + vec3(1,0,0)), f.x),
                mix(hash13(i + vec3(0,1,0)), hash13(i + vec3(1,1,0)), f.x), f.y);
  float b = mix(mix(hash13(i + vec3(0,0,1)), hash13(i + vec3(1,0,1)), f.x),
                mix(hash13(i + vec3(0,1,1)), hash13(i + vec3(1,1,1)), f.x), f.y);
  return mix(a, b, f.z);
}
float fbm(vec3 p){
  float s = 0.0, a = 0.5, n = 0.0;
  for (int i = 0; i < 4; i++){
    s += a * vnoise(p);
    n += a;
    p = p * 2.03 + 1.7;
    a *= 0.5;
  }
  return s / max(n, 1e-5);
}

/* ================= accretion disk ================= */
// returns rgb = emitted light, a = opacity
vec4 diskSample(vec3 p, vec3 rayDir, float r){
  float phi   = atan(p.z, p.x);
  // Keplerian angular velocity w = sqrt(M)/r^1.5, M = rs/2 = 0.5
  float omega = 0.72 * pow(r, -1.5);
  float ang   = phi - omega * uTime * 1.7;
  float lr    = log(r);
  float ca = cos(ang), sa = sin(ang);

  // anisotropic turbulence: fine radial frequency, low angular frequency
  vec3  nqA  = vec3(ca * 1.70, lr * 4.20, sa * 1.70);
  float n1   = fbm(nqA * 0.80);
  float n2   = fbm(nqA * 2.45 + 17.3);
  float n3   = fbm(nqA * 7.30 + 51.7);
  vec3  nqB  = vec3(ca * 3.10, lr * 18.0, sa * 3.10);
  float fil  = fbm(nqB);
  float turb = 0.34 * n1 + 0.20 * n2 + 0.16 * n3 + 0.62 * fil;
  turb = smoothstep(0.28, 0.78, turb);

  // radial profile: sharp inner edge, fading outer edge
  float edgeIn  = smoothstep(uDiskIn, uDiskIn * 1.05, r);
  float edgeOut = 1.0 - smoothstep(uDiskOut * 0.52, uDiskOut, r);

  float dens = (0.05 + 2.10 * turb) * edgeIn * edgeOut;
  dens = clamp(dens, 0.0, 1.5);

  // radial temperature gradient + ISCO inner-edge brightening
  float rad  = clamp((r - uDiskIn) / max(uDiskOut - uDiskIn, 1e-3), 0.0, 1.0);
  float ring = 1.0 + 1.35 * exp(-pow((r - uDiskIn * 1.08) / (uDiskIn * 0.10), 2.0));
  float I    = pow(uDiskIn / r, 2.1) * (0.50 + 0.95 * n2) * ring;

  vec3 c = mix(vec3(1.00, 0.97, 0.93), vec3(1.00, 0.66, 0.26), smoothstep(0.0, 0.26, rad));
  c = mix(c, vec3(0.94, 0.35, 0.11), smoothstep(0.22, 0.85, rad));
  c = mix(c, vec3(0.52, 0.15, 0.06), smoothstep(0.68, 1.0, rad));
  // turbulence hot spots: dense hotter/whiter, thin darker/redder
  c = mix(c * vec3(0.72, 0.52, 0.44), c, clamp(turb * 1.45, 0.0, 1.0));
  c = mix(c, vec3(1.00, 0.94, 0.82), 0.45 * turb);

  // Doppler + gravitational redshift
  vec3  rhat   = normalize(vec3(p.x, 0.0, p.z));
  vec3  phihat = normalize(cross(rhat, vec3(0.0, 1.0, 0.0)));
  float beta   = min(sqrt(0.5 / max(r, 1.15)), 0.78);
  float gam    = 1.0 / sqrt(max(1.0 - beta * beta, 1e-4));
  float dop    = 1.0 / max(gam * (1.0 + dot(phihat * beta, rayDir)), 1e-3);
  float grav   = sqrt(max(1.0 - RS / max(r, RS * 1.001), 0.0));
  float shift  = clamp(dop * mix(1.0, grav, 0.6), 0.5, 1.9);
  float boost  = pow(shift, 2.6);

  vec3  emis  = c * I * boost * dens * uDiskBright * 1.05;
  float pathL = clamp(0.5 / max(abs(rayDir.y), 0.06), 0.6, 6.0);
  float alpha = clamp(dens * pathL * 0.34, 0.0, 1.0);

  return vec4(emis, alpha);
}

/* ================= tone mapping ================= */
vec3 aces(vec3 x){
  const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

/* ================= main ================= */
void main(){
  // Emblem box: uImageHeight CSS px tall, uAspect wide, centered in the canvas.
  vec2 css = gl_FragCoord.xy / uDpr;
  vec2 center = (uResolution / uDpr) * 0.5;
  float imageHeight = uImageHeight * uScale;
  float imageWidth = imageHeight * uAspect;
  vec2 local = vec2((css.x - center.x) / imageWidth, (css.y - center.y) / imageHeight);
  if (abs(local.x) > 0.5 || abs(local.y) > 0.5) {
    fragColor = vec4(0.0);
    return;
  }
  vec2 uv = vec2(local.x * uAspect, local.y);
  vec3 rd = normalize(uCamFwd + uTanHalf * (uv.x * uCamRight + uv.y * uCamUp));

  vec3  pos = uCamPos;
  vec3  vel = rd;
  // Escape radius adapts to the camera distance.
  float escR = max(ESCAPE, length(uCamPos) * 1.30 + 8.0);
  vec3  hv  = cross(pos, vel);
  float h2  = dot(hv, hv);

  vec3  col   = vec3(0.0);
  float trans = 1.0;
  bool  captured = false;

  for (int i = 0; i < 400; i++){
    if (i >= uSteps) break;

    float r = length(pos);
    if (r < RS * 1.02) { captured = true; break; }
    if (r > escR) break;
    if (r > 26.0 && dot(pos, vel) > 0.0) break;

    // adaptive step: fine near the hole, coarser far away
    float dt = 0.075 * r * clamp(r / 8.0, 0.14, 1.0);
    dt = clamp(dt, 0.012, max(1.2, r * 0.075));

    // null geodesic acceleration in the weak-field approximation: a = -1.5 h^2 r / r^5
    float r2 = r * r;
    float r5 = r2 * r2 * r;
    vec3  a0 = -1.5 * h2 * pos / r5;

    vec3 npos = pos + vel * dt + 0.5 * a0 * dt * dt;
    float nr  = length(npos);
    float nr2 = nr * nr;
    vec3  a1  = -1.5 * h2 * npos / (nr2 * nr2 * nr);
    vec3 nvel = vel + 0.5 * (a0 + a1) * dt;

    // crossing the disk plane samples the disk
    if (pos.y * npos.y < DISK_Y) {
      float t  = pos.y / (pos.y - npos.y);
      vec3  hp = mix(pos, npos, t);
      float rdDisk = length(hp.xz);
      if (rdDisk > uDiskIn * 0.88 && rdDisk < uDiskOut * 1.02) {
        vec4 s = diskSample(hp, normalize(nvel), rdDisk);
        col   += trans * s.rgb;
        trans *= (1.0 - s.a);
      }
    }

    pos = npos;
    vel = nvel;
    if (trans < 0.004) break;
  }

  // No star field: escaped rays contribute only disk emission; the sky stays
  // transparent so the emblem composites over whatever is behind the overlay.
  col *= uExposure * uBright;
  col = aces(col);
  col = pow(max(col, 0.0), vec3(1.0 / 2.2));
  // Premultiplied output. The emitter can be brighter than its absorption
  // coverage, so the alpha channel also carries the brightest channel to keep
  // the emissive glow representable over any backdrop (and in the fallback PNG).
  float coverage = 1.0 - trans;
  float glow = max(col.r, max(col.g, col.b));
  float alpha = captured ? 1.0 : clamp(max(coverage, glow), 0.0, 1.0);
  fragColor = vec4(col, alpha);
}`;
