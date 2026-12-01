// Shape builders. Every shape returns a Float32Array of N * 4 values: x, y, z, luma.
// Shapes are in "unit" space and placed on screen by a per-stop transform in the shader.

const rand = Math.random;

/** Weighted sampling of N points from a weight grid (w * h). */
function sampleGrid(weights, w, h, N, emit) {
  const idx = [];
  const cdf = [];
  let total = 0;
  for (let i = 0; i < weights.length; i++) {
    const wt = weights[i];
    if (wt > 0) {
      total += wt;
      idx.push(i);
      cdf.push(total);
    }
  }
  const out = new Float32Array(N * 4);
  if (!idx.length) return out;
  for (let n = 0; n < N; n++) {
    const r = rand() * total;
    let lo = 0, hi = cdf.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cdf[mid] < r) lo = mid + 1; else hi = mid;
    }
    const p = idx[lo];
    const px = (p % w) + rand();
    const py = Math.floor(p / w) + rand();
    emit(out, n * 4, px, py, p);
  }
  return out;
}

/** Alpha edge strength (0..1) from a coverage grid. */
function edges(alpha, w, h) {
  const e = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const gx = alpha[i + 1] - alpha[i - 1];
      const gy = alpha[i + w] - alpha[i - w];
      e[i] = Math.min(1, Math.hypot(gx, gy));
    }
  }
  return e;
}

/** Two-pass chamfer distance from the outside of a mask, in pixels. */
function distanceInside(mask, w, h) {
  const INF = 1e9;
  const d = new Float32Array(w * h);
  for (let i = 0; i < d.length; i++) d[i] = mask[i] ? INF : 0;
  const a = 1, b = Math.SQRT2;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!d[i]) continue;
      let v = d[i];
      if (x > 0) v = Math.min(v, d[i - 1] + a);
      if (y > 0) {
        v = Math.min(v, d[i - w] + a);
        if (x > 0) v = Math.min(v, d[i - w - 1] + b);
        if (x < w - 1) v = Math.min(v, d[i - w + 1] + b);
      }
      d[i] = v;
    }
  }
  for (let y = h - 1; y >= 0; y--) {
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x;
      if (!d[i]) continue;
      let v = d[i];
      if (x < w - 1) v = Math.min(v, d[i + 1] + a);
      if (y < h - 1) {
        v = Math.min(v, d[i + w] + a);
        if (x < w - 1) v = Math.min(v, d[i + w + 1] + b);
        if (x > 0) v = Math.min(v, d[i + w - 1] + b);
      }
      d[i] = v;
    }
  }
  return d;
}

function canvas2d(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c.getContext('2d', { willReadFrequently: true });
}

/** Portrait: image with luminance in RGB and the cut-out mask in alpha. Height normalised to 1. */
export function portrait(img, N) {
  const w = img.naturalWidth, h = img.naturalHeight;
  const ctx = canvas2d(w, h);
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, w, h).data;
  const alpha = new Float32Array(w * h);
  const luma = new Float32Array(w * h);
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    alpha[i] = data[i * 4 + 3] / 255;
    luma[i] = data[i * 4] / 255;
    mask[i] = alpha[i] > 0.5 ? 1 : 0;
  }
  const edge = edges(alpha, w, h);
  const dist = distanceInside(mask, w, h);
  const bulge = w * 0.2;

  // Local contrast: compare each pixel to its neighbourhood (masked box blur via integral images),
  // so a darker face reads as clearly as a lighter sweater.
  const R = 18;
  const iw = w + 1;
  const sumL = new Float64Array(iw * (h + 1));
  const sumA = new Float64Array(iw * (h + 1));
  for (let y = 0; y < h; y++) {
    let rl = 0, ra = 0;
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      rl += luma[i] * mask[i];
      ra += mask[i];
      sumL[(y + 1) * iw + x + 1] = sumL[y * iw + x + 1] + rl;
      sumA[(y + 1) * iw + x + 1] = sumA[y * iw + x + 1] + ra;
    }
  }
  const local = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - R), y1 = Math.min(h, y + R + 1);
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!mask[i]) continue;
      const x0 = Math.max(0, x - R), x1 = Math.min(w, x + R + 1);
      const l = sumL[y1 * iw + x1] - sumL[y0 * iw + x1] - sumL[y1 * iw + x0] + sumL[y0 * iw + x0];
      const a = sumA[y1 * iw + x1] - sumA[y0 * iw + x1] - sumA[y1 * iw + x0] + sumA[y0 * iw + x0];
      const mean = a > 0 ? l / a : 0.5;
      const contrast = Math.min(1, Math.max(0, 0.55 + (luma[i] - mean) * 2.2));
      local[i] = 0.35 * luma[i] + 0.65 * contrast;
    }
  }

  const weights = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const fy = y / h;
    // Favour the face: full weight down to the chin, easing off down the torso.
    const gain = fy < 0.45 ? 1.35 : 1.35 - Math.min(1, (fy - 0.45) / 0.55) * 0.7;
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (alpha[i] < 0.35) continue;
      weights[i] = alpha[i] * (0.22 + 0.78 * Math.pow(local[i], 1.3)) * gain + edge[i] * 0.9;
    }
  }

  return sampleGrid(weights, w, h, N, (out, o, px, py, p) => {
    const dz = Math.sqrt(Math.min(dist[p] / bulge, 1));
    out[o] = (px - w / 2) / h;
    out[o + 1] = -(py - h / 2) / h;
    out[o + 2] = dz * 0.16 + (rand() - 0.5) * 0.012;
    out[o + 3] = Math.min(1, local[p] * 1.05 + edge[p] * 0.4);
  });
}

/** Fibonacci sphere, diameter 1. */
export function globe(N) {
  const out = new Float32Array(N * 4);
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < N; i++) {
    const y = 1 - (i / Math.max(N - 1, 1)) * 2;
    const r = Math.sqrt(Math.max(1 - y * y, 0));
    const a = golden * i;
    const j = 1 + (rand() - 0.5) * 0.02;
    out[i * 4] = Math.cos(a) * r * 0.5 * j;
    out[i * 4 + 1] = y * 0.5 * j;
    out[i * 4 + 2] = Math.sin(a) * r * 0.5 * j;
    out[i * 4 + 3] = 0.3 + 0.7 * rand();
  }
  return out;
}

/** India from a simplified outline, height 1. A bright halo marks Bhopal. */
export function india(geo, N) {
  const H = 640, W = Math.round(H * geo.aspect) + 8;
  const ctx = canvas2d(W, H);
  const toPx = (x, y) => [W / 2 + x * (H / 2) * 0.98, H / 2 - y * (H / 2) * 0.98];
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  for (const ring of geo.rings) {
    for (let i = 0; i < ring.length; i += 2) {
      const [px, py] = toPx(ring[i], ring[i + 1]);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }
  ctx.fill('evenodd');
  const data = ctx.getImageData(0, 0, W, H).data;
  const alpha = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) alpha[i] = data[i * 4 + 3] / 255;
  const edge = edges(alpha, W, H);
  const weights = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) weights[i] = alpha[i] * 0.7 + edge[i] * 2.2;

  const haloCount = Math.round(N * 0.025);
  const body = sampleGrid(weights, W, H, N - haloCount, (out, o, px, py, p) => {
    out[o] = (px - W / 2) / H;
    out[o + 1] = -(py - H / 2) / H;
    out[o + 2] = (rand() - 0.5) * 0.02;
    out[o + 3] = edge[p] > 0.2 ? 0.75 + 0.25 * rand() : 0.25 + 0.6 * rand();
  });
  const out = new Float32Array(N * 4);
  out.set(body);
  const [bx, by] = [geo.bhopal[0] * 0.49, geo.bhopal[1] * 0.49];
  for (let i = N - haloCount; i < N; i++) {
    const a = rand() * Math.PI * 2;
    const r = i % 3 === 0 ? rand() * 0.006 : 0.022 + (rand() - 0.5) * 0.004;
    out[i * 4] = bx + Math.cos(a) * r;
    out[i * 4 + 1] = by + Math.sin(a) * r;
    out[i * 4 + 2] = 0.01;
    out[i * 4 + 3] = 1;
  }
  return out;
}
export const indiaBhopal = (geo) => [geo.bhopal[0] * 0.49, geo.bhopal[1] * 0.49];

/** A modern destroyer in side profile, width 1, built from Path2D and sampled. */
export function ship(N) {
  const W = 1000, H = 300;
  const ctx = canvas2d(W, H);
  ctx.fillStyle = '#fff';
  const parts = [
    // hull
    'M55 168 L930 156 L974 144 L950 180 L918 214 L92 214 L60 198 Z',
    // aft hangar
    'M226 158 L226 124 L392 124 L404 158 Z',
    // aft mast + radome
    'M332 124 L337 84 L345 84 L350 124 Z',
    // funnel
    'M438 158 L450 102 L510 102 L518 158 Z',
    'M446 96 L514 96 L514 104 L446 104 Z',
    // bridge block
    'M552 158 L552 118 L594 110 L690 110 L704 158 Z',
    'M588 110 L598 92 L676 92 L690 110 Z',
    // main mast
    'M618 92 L627 34 L637 34 L648 92 Z',
    'M600 50 L664 50 L664 54 L600 54 Z',
    // missile cells and bow gun
    'M716 156 L716 148 L772 148 L772 156 Z',
    'M800 155 L807 139 L848 139 L854 155 Z',
    'M846 141 L904 136 L905 140 L847 145 Z',
  ];
  for (const d of parts) ctx.fill(new Path2D(d));
  ctx.beginPath(); ctx.ellipse(341, 78, 11, 9, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(632, 28, 14, 5, 0, 0, Math.PI * 2); ctx.fill();
  // antennas
  ctx.fillRect(298, 96, 2, 28);
  ctx.fillRect(488, 72, 2, 30);
  ctx.fillRect(668, 70, 2, 40);

  const data = ctx.getImageData(0, 0, W, H).data;
  const alpha = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) alpha[i] = data[i * 4 + 3] / 255;
  const edge = edges(alpha, W, H);
  const weights = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) weights[i] = alpha[i] * 0.55 + edge[i] * 2.4;
  // the sea: a thin, faint band under the hull that trails into a wake
  for (let x = 0; x < W; x++) {
    for (let y = 214; y < 226; y++) {
      const wake = x < 100 ? x / 100 : 1;
      weights[y * W + x] += 0.08 * wake * (1 - (y - 214) / 12);
    }
  }
  return sampleGrid(weights, W, H, N, (out, o, px, py, p) => {
    const sea = py > 214;
    out[o] = (px - W / 2) / W;
    out[o + 1] = -(py - 150) / W;
    out[o + 2] = sea ? (rand() - 0.5) * 0.12 : (rand() - 0.5) * 0.03;
    out[o + 3] = sea ? 0.2 + 0.3 * rand() : edge[p] > 0.2 ? 0.8 + 0.2 * rand() : 0.3 + 0.5 * rand();
  });
}

/** Double helix along x, length 1. Rungs every so often, fuzzy strands. */
export function helix(N) {
  const out = new Float32Array(N * 4);
  const turns = 3.2, r = 0.075, rungs = 26;
  for (let i = 0; i < N; i++) {
    const o = i * 4;
    if (i % 6 === 0) {
      const k = Math.floor(rand() * rungs);
      const u = (k + 0.5) / rungs - 0.5 + (rand() - 0.5) * 0.004;
      const th = u * Math.PI * 2 * turns;
      const t = rand();
      const ay = Math.cos(th) * r, az = Math.sin(th) * r;
      out[o] = u;
      out[o + 1] = ay * (1 - 2 * t);
      out[o + 2] = az * (1 - 2 * t);
      out[o + 3] = 0.3 + 0.3 * rand();
    } else {
      const u = rand() - 0.5;
      const th = u * Math.PI * 2 * turns + (i % 2) * Math.PI;
      const fuzz = 0.012 * Math.pow(rand(), 0.6);
      const fa = rand() * Math.PI * 2;
      out[o] = u + Math.cos(fa) * fuzz * 0.5;
      out[o + 1] = Math.cos(th) * r + Math.sin(fa) * fuzz;
      out[o + 2] = Math.sin(th) * r + Math.cos(fa) * fuzz;
      out[o + 3] = 0.45 + 0.55 * rand();
    }
  }
  return out;
}

/** A loose coil (slinky) along x, length 1. */
export function coil(N) {
  const out = new Float32Array(N * 4);
  const turns = 11;
  for (let i = 0; i < N; i++) {
    const u = rand();
    const th = u * Math.PI * 2 * turns;
    const r = 0.13 * (0.55 + 0.45 * Math.sin(u * Math.PI));
    const j = 1 + (rand() - 0.5) * 0.08;
    out[i * 4] = u - 0.5 + Math.cos(th) * r * 0.45 * j;
    out[i * 4 + 1] = Math.sin(th) * r * j;
    out[i * 4 + 2] = Math.cos(th) * r * j;
    out[i * 4 + 3] = 0.25 + 0.6 * rand();
  }
  return out;
}

/** Text rendered to canvas and sampled; height normalised to 1 by its ink bounds. */
export function text(str, font, N) {
  const W = 1100, H = 560;
  const ctx = canvas2d(W, H);
  ctx.fillStyle = '#fff';
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(str, W / 2, H * 0.78);
  const data = ctx.getImageData(0, 0, W, H).data;
  const alpha = new Float32Array(W * H);
  let minx = W, maxx = 0, miny = H, maxy = 0;
  for (let i = 0; i < W * H; i++) {
    const a = data[i * 4 + 3] / 255;
    alpha[i] = a;
    if (a > 0.5) {
      const x = i % W, y = (i / W) | 0;
      if (x < minx) minx = x; if (x > maxx) maxx = x;
      if (y < miny) miny = y; if (y > maxy) maxy = y;
    }
  }
  const edge = edges(alpha, W, H);
  const weights = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) weights[i] = alpha[i] * 0.6 + edge[i] * 2;
  const cx = (minx + maxx) / 2, cy = (miny + maxy) / 2, bh = Math.max(maxy - miny, 1);
  const shape = sampleGrid(weights, W, H, N, (out, o, px, py, p) => {
    out[o] = (px - cx) / bh;
    out[o + 1] = -(py - cy) / bh;
    out[o + 2] = (rand() - 0.5) * 0.05;
    out[o + 3] = edge[p] > 0.2 ? 0.8 + 0.2 * rand() : 0.35 + 0.5 * rand();
  });
  shape.aspect = (maxx - minx) / bh;
  return shape;
}

/** Fuzzy rectangle outline of width w and height h (world units), centred on 0. */
export function outline(N, w, h, out = new Float32Array(N * 4)) {
  const per = 2 * (w + h);
  const pad = 0.036 * Math.max(w, h);
  for (let i = 0; i < N; i++) {
    let t = rand() * per;
    let x, y, nx, ny;
    if (t < w) { x = -w / 2 + t; y = h / 2; nx = 0; ny = 1; }
    else if ((t -= w) < h) { x = w / 2; y = h / 2 - t; nx = 1; ny = 0; }
    else if ((t -= h) < w) { x = w / 2 - t; y = -h / 2; nx = 0; ny = -1; }
    else { t -= w; x = -w / 2; y = -h / 2 + t; nx = -1; ny = 0; }
    const off = (rand() - 0.5) * pad * (0.4 + rand() * 0.6);
    const along = (rand() - 0.5) * pad * 0.3;
    out[i * 4] = x + nx * off + ny * along;
    out[i * 4 + 1] = y + ny * off + nx * along;
    out[i * 4 + 2] = (rand() - 0.5) * pad * 0.6;
    out[i * 4 + 3] = 0.2 + 0.65 * rand();
  }
  return out;
}
