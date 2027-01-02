# Third-party notices — Folio Desktop

Folio Desktop includes the component below. Its license applies to that
component and its derivatives in this repository; Folio's own license is in
the repository root `LICENSE`.

## Gargantua black hole shader

- Source: [HinaAyanami/gargantua-webgl](https://github.com/HinaAyanami/gargantua-webgl),
  file `blackhole.html`, commit `b6b9eb4b6d24fbbe0accbd122084a5089e743923`
  (SHA-256 of the fetched file:
  `3dfffdcc1a1eef66dd4198a453a65ce3cfc674c59f119dbb8d896edc7453f5c3`).
- License: MIT (full text below), Copyright (c) 2026 HinaAyanami.
- Where used: `src/gargantua.js` carries the adapted GLSL vertex and fragment
  shaders and the fixed camera used by `src/splash.js` (WebGL2 startup
  overlay). `scripts/gargantua-render.mjs` renders the same shader into the
  Canvas2D fallback `src/assets/gargantua.png`.
- Changes from upstream: the star field is removed so sky pixels are
  transparent; the shader draws only a centered emblem box driven by
  `uImageHeight`, `uAspect` and `uScale`; disk time and breathing brightness
  are driven by uniforms; output alpha also carries the emissive glow so the
  premultiplied emblem composites over any backdrop and survives PNG export.
  The null-geodesic integration, accretion-disk sampling, Doppler/redshift
  terms, ACES tone mapping and gamma step follow the upstream shader.

```
MIT License

Copyright (c) 2026 HinaAyanami

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
