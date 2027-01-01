// Regenerates `src/assets/gargantua.png` from the supplied reference frame
// `src/assets/gargantua-source.png` (1238×646 RGB) with the space backdrop
// removed. Only the black hole body (photon ring, accretion disk and the
// shadow they enclose) keeps its alpha; stars and the surrounding dark space
// become transparent. Pure Node (zlib) so the asset can be rebuilt without
// image libraries.
//
// Usage: node scripts/gargantua-cutout.mjs [source] [output]

import zlib from 'node:zlib';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = process.argv[2] ?? path.join(root, 'src', 'assets', 'gargantua-source.png');
const output = process.argv[3] ?? path.join(root, 'src', 'assets', 'gargantua.png');

// Luminance cut: the body (ring + disk + enclosed shadow) is one connected
// region well above this value, while the outer space backdrop and stars are
// not. Alpha ramps over the body's soft emission edge, so the shadow interior
// (luminance ≥ 173 in the reference frame) stays fully opaque.
const BODY_GATE = 120;
const ALPHA_FROM = 128;
const ALPHA_TO = 170;

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let c = 0xffffffff;
  for (let i = 0; i < buffer.length; i++) c = CRC_TABLE[(c ^ buffer[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([length, body, crc]);
}

function decodePng(buffer) {
  let pos = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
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
  if (bitDepth !== 8 || (colorType !== 2 && colorType !== 6)) {
    throw new Error(`不支持的 PNG 格式：bitDepth=${bitDepth} colorType=${colorType}`);
  }
  const channels = colorType === 2 ? 3 : 4;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const pixels = Buffer.alloc(height * stride);
  let prev = Buffer.alloc(stride);
  let offset = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[offset++];
    const line = raw.subarray(offset, offset + stride);
    offset += stride;
    const row = pixels.subarray(y * stride, (y + 1) * stride);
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
    prev = row;
  }
  return { width, height, channels, pixels };
}

function encodePng(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function smoothstep(from, to, value) {
  const t = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

const reference = decodePng(readFileSync(source));
const { width, height, channels, pixels } = reference;
const count = width * height;
const luminance = new Float64Array(count);
for (let i = 0, p = 0; i < count; i++, p += channels) {
  luminance[i] = 0.2126 * pixels[p] + 0.7152 * pixels[p + 1] + 0.0722 * pixels[p + 2];
}

// 4-connected components over the lit gate; keep only the black hole body so
// isolated stars in the backdrop can never survive as stray pixels.
const labels = new Int32Array(count).fill(-1);
const sizes = [];
const stack = new Int32Array(count);
for (let start = 0; start < count; start++) {
  if (luminance[start] < BODY_GATE || labels[start] !== -1) continue;
  const label = sizes.length;
  let size = 0;
  let top = 0;
  stack[top++] = start;
  labels[start] = label;
  while (top > 0) {
    const index = stack[--top];
    size += 1;
    const x = index % width;
    const y = (index / width) | 0;
    if (x > 0 && luminance[index - 1] >= BODY_GATE && labels[index - 1] === -1) {
      labels[index - 1] = label;
      stack[top++] = index - 1;
    }
    if (x < width - 1 && luminance[index + 1] >= BODY_GATE && labels[index + 1] === -1) {
      labels[index + 1] = label;
      stack[top++] = index + 1;
    }
    if (y > 0 && luminance[index - width] >= BODY_GATE && labels[index - width] === -1) {
      labels[index - width] = label;
      stack[top++] = index - width;
    }
    if (y < height - 1 && luminance[index + width] >= BODY_GATE && labels[index + width] === -1) {
      labels[index + width] = label;
      stack[top++] = index + width;
    }
  }
  sizes.push(size);
}
if (sizes.length === 0) throw new Error('没有找到卡冈图雅主体');
let body = 0;
for (let i = 1; i < sizes.length; i++) if (sizes[i] > sizes[body]) body = i;

const rgba = Buffer.alloc(count * 4);
let opaque = 0;
let partial = 0;
for (let i = 0; i < count; i++) {
  const alpha = labels[i] === body
    ? Math.round(255 * smoothstep(ALPHA_FROM, ALPHA_TO, luminance[i]))
    : 0;
  if (alpha === 255) opaque += 1;
  else if (alpha > 0) partial += 1;
  const p = i * channels;
  const q = i * 4;
  // Fully transparent pixels carry no colour, so filtering can never drag
  // backdrop pixels into the glowing edge and the PNG compresses better.
  rgba[q] = alpha === 0 ? 0 : pixels[p];
  rgba[q + 1] = alpha === 0 ? 0 : pixels[p + 1];
  rgba[q + 2] = alpha === 0 ? 0 : pixels[p + 2];
  rgba[q + 3] = alpha;
}

writeFileSync(output, encodePng(width, height, rgba));
console.log(
  `已生成 ${path.relative(root, output)}（${width}×${height}）：不透明 ${(opaque / count * 100).toFixed(1)}%，半透明边缘 ${(partial / count * 100).toFixed(1)}%，其余透明`
);
