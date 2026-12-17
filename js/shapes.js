// Dot shapes. Every shape is a Float32Array of N * 4 values: x, y, z and a packed w that holds the
// dot's brightness and its surface normal (see pack()), so the shader can light every dot in 3D.
// Image-based shapes are precomputed by tools/build_shapes.py as evenly spaced stipples;
// the geometric ones are generated here with low-discrepancy sequences so they are just as even.

const PHI = 0.6180339887498949;      // golden ratio conjugate: 1D low-discrepancy step
const R2A = 0.7548776662466927;      // R2 sequence: 2D low-discrepancy steps
const R2B = 0.5698402909980532;
const fract = (v) => v - Math.floor(v);

/**
 * Pack brightness (0..1) and a unit normal into one float, exactly:
 * 8 bits of brightness, 7 bits each for normal x and y, 1 bit for the sign of z.
 * The shader unpacks it with the mirror of this arithmetic (unpackW in particles.js).
 */
export function pack(luma, nx, ny, nz) {
  const len = Math.hypot(nx, ny, nz) || 1;
  const q = (v) => Math.round((Math.min(1, Math.max(-1, v / len)) * 0.5 + 0.5) * 127);
  const lq = Math.round(Math.min(1, Math.max(0, luma)) * 255);
  return lq + 256 * (q(nx) + 128 * (q(ny) + 128 * (nz < 0 ? 1 : 0)));
}

/** Load the first complete tier of a portrait (VKP2) or stipple (VKS2). */
export async function loadShape(url, count) {
  const buf = await fetch(url).then((r) => {
    if (!r.ok) throw new Error(`${url}: ${r.status}`);
    return r.arrayBuffer();
  });
  const v = new DataView(buf);
  const magic = String.fromCharCode(v.getUint8(0), v.getUint8(1), v.getUint8(2), v.getUint8(3));
  if (magic !== 'VKS2' && magic !== 'VKP2') throw new Error(`${url}: not a shape file`);
  const total = v.getUint32(4, true);
  const n = Math.min(count, total);
  const out = new Float32Array(count * 4);
  if (magic === 'VKP2') {
    const horizons = new Uint8Array(count * 8);
    const bytes = new Uint8Array(buf);
    for (let i = 0; i < n; i++) {
      const o = 12 + i * 18;
      for (let j = 0; j < 3; j++) out[i * 4 + j] = v.getInt16(o + j * 2, true) / 32767;
      const x = v.getInt8(o + 7) / 127, y = v.getInt8(o + 8) / 127;
      const flags = v.getUint8(o + 9);
      const z = Math.sqrt(Math.max(0, 1 - x * x - y * y)) * (flags & 1 ? -1 : 1);
      out[i * 4 + 3] = pack(v.getUint8(o + 6) / 255, x, y, z) + (flags & 2 ? 8388608 : 0);
      horizons.set(bytes.subarray(o + 10, o + 18), i * 8);
    }
    return { points: out, horizons };
  }
  const minx = v.getFloat32(12, true), maxx = v.getFloat32(16, true);
  const miny = v.getFloat32(20, true), maxy = v.getFloat32(24, true);
  const zmax = v.getFloat32(28, true);
  for (let i = 0; i < n; i++) {
    const o = 32 + i * 8;
    out[i * 4] = minx + (v.getUint16(o, true) / 65535) * (maxx - minx);
    out[i * 4 + 1] = miny + (v.getUint16(o + 2, true) / 65535) * (maxy - miny);
    out[i * 4 + 2] = (v.getInt8(o + 4) / 127) * zmax;
    const nx = v.getInt8(o + 6) / 127, ny = v.getInt8(o + 7) / 127;
    out[i * 4 + 3] = pack(v.getUint8(o + 5) / 255, nx, ny, Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny)));
  }
  return out;
}

/** Fibonacci sphere, diameter 1, built from the first M dots; any others sit on the same lattice. */
export function globe(N, M = N) {
  const out = new Float32Array(N * 4);
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < N; i++) {
    const k = i % M;
    const y = 1 - ((k + 0.5) / M) * 2;
    const r = Math.sqrt(Math.max(1 - y * y, 0));
    const a = golden * k;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    out[i * 4] = x * 0.5;
    out[i * 4 + 1] = y * 0.5;
    out[i * 4 + 2] = z * 0.5;
    out[i * 4 + 3] = pack(0.55 + 0.45 * fract(k * R2A), x, y, z); // a sphere faces straight out
  }
  return out;
}

/** Double helix along x, length 1: two soft strands and evenly spaced rungs. */
export function helix(N) {
  const out = new Float32Array(N * 4);
  const turns = 3.2, r = 0.075, rungs = 26, tube = 0.011;
  for (let i = 0; i < N; i++) {
    const o = i * 4;
    const a = fract(i * R2A), b = fract(i * R2B);
    if (i % 7 === 0) {
      const k = Math.floor(fract(i * PHI) * rungs);
      const u = (k + 0.5) / rungs - 0.5;
      const th = u * Math.PI * 2 * turns;
      const t = a * 2 - 1;
      out[o] = u + (b - 0.5) * 0.003;
      out[o + 1] = Math.cos(th) * r * t;
      out[o + 2] = Math.sin(th) * r * t;
      // a rung is a bar: it faces across the helix, at right angles to its own length
      out[o + 3] = pack(0.45, 0, -Math.sin(th), Math.cos(th));
    } else {
      const u = fract(i * PHI) - 0.5;
      const th = u * Math.PI * 2 * turns + (i % 2) * Math.PI;
      const fa = b * Math.PI * 2;
      const fr = tube * Math.sqrt(a);
      out[o] = u + Math.cos(fa) * fr * 0.5;
      out[o + 1] = Math.cos(th) * r + Math.sin(fa) * fr;
      out[o + 2] = Math.sin(th) * r + Math.cos(fa) * fr;
      // strands are ropes wound round the axis: they face away from it
      out[o + 3] = pack(0.6 + 0.4 * a, 0, Math.cos(th), Math.sin(th));
    }
  }
  return out;
}

/** A loose coil (slinky) along x, length 1. */
export function coil(N) {
  const out = new Float32Array(N * 4);
  const turns = 11, tube = 0.012;
  for (let i = 0; i < N; i++) {
    const u = fract(i * PHI);
    const th = u * Math.PI * 2 * turns;
    const r = 0.13 * (0.55 + 0.45 * Math.sin(u * Math.PI));
    const fa = fract(i * R2B) * Math.PI * 2;
    const fr = tube * Math.sqrt(fract(i * R2A));
    out[i * 4] = u - 0.5 + Math.cos(th) * r * 0.45 + Math.cos(fa) * fr;
    out[i * 4 + 1] = Math.sin(th) * r + Math.sin(fa) * fr;
    out[i * 4 + 2] = Math.cos(th) * r;
    out[i * 4 + 3] = pack(0.5 + 0.5 * fract(i * R2A), Math.cos(th) * 0.45, Math.sin(th), Math.cos(th));
  }
  return out;
}

// a small integer hash, so offsets across the frame don't line up with spacing along it
const hash = (i, s) => fract(Math.sin(i * 127.1 + s * 311.7) * 43758.5453);

/** Soft rectangular frame of width w and height h (world units), centred on 0. */
export function outline(N, w, h, out = new Float32Array(N * 4)) {
  const per = 2 * (w + h);
  const band = 0.03 * Math.max(w, h);
  for (let i = 0; i < N; i++) {
    let t = fract(i * PHI) * per;
    let x, y, nx, ny;
    if (t < w) { x = -w / 2 + t; y = h / 2; nx = 0; ny = 1; }
    else if ((t -= w) < h) { x = w / 2; y = h / 2 - t; nx = 1; ny = 0; }
    else if ((t -= h) < w) { x = w / 2 - t; y = -h / 2; nx = 0; ny = -1; }
    else { t -= w; x = -w / 2; y = -h / 2 + t; nx = -1; ny = 0; }
    // triangular spread: dense along the centre line, feathering out at both edges
    const spread = hash(i, 1) + hash(i, 2) - 1;
    const off = spread * band * 0.8;
    out[i * 4] = x + nx * off;
    out[i * 4 + 1] = y + ny * off;
    out[i * 4 + 2] = (hash(i, 3) - 0.5) * band * 0.5;
    // the band is a rounded ridge: its sides lean outwards and inwards
    out[i * 4 + 3] = pack(0.45 + 0.55 * (1 - Math.abs(spread)), nx * spread * 0.9, ny * spread * 0.9, 1);
  }
  return out;
}
