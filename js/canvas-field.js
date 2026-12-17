// Software path for devices without WebGL. Project the smaller point-cloud
// tier into one pixel buffer, with the same camera and orbit as the shader.
const clamp = x => Math.min(1, Math.max(0, x));
const camera = 4.6;
const viewHeight = 2 * camera * Math.tan(Math.PI / 12);

export class CanvasField {
  constructor(canvas, count) {
    this.canvas = canvas;
    this.N = count;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.shapes = [];
    this.seed = Float32Array.from({ length: count }, Math.random);
    this.resize();
  }

  setShape(index, points, horizons) {
    this.shapes[index] = points;
    if (horizons) this.horizons = horizons;
  }

  resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    this.view = { w: viewHeight * w / h, h: viewHeight, pxToWorld: viewHeight / h };
    this.ratio = Math.min(devicePixelRatio, 1.5, Math.sqrt(1450000 / (w * h)));
    this.canvas.width = Math.round(w * this.ratio);
    this.canvas.height = Math.round(h * this.ratio);
    this.image = this.ctx.createImageData(this.canvas.width, this.canvas.height);
    this.pixels = new Uint32Array(this.image.data.buffer);
  }

  render(s) {
    const { width, height, data } = this.image;
    this.pixels.fill(0xff1e1b1d); // #1d1b1e, RGBA bytes in little-endian order
    const scale = height / viewHeight;
    const mix = s.t * s.t * (3 - 2 * s.t);
    const draw = (id, [a, b], fraction, weight) => {
      if (weight < 0.001) return;
      const points = this.shapes[id], count = Math.round(this.N * fraction);
      const cx = Math.cos(b[0]), sx = Math.sin(b[0]), cy = Math.cos(a[3]), sy = Math.sin(a[3]);
      const cz = Math.cos(b[1]), sz = Math.sin(b[1]);
      const size = id === 0 ? s.dot * this.ratio : Math.max(1, height * 0.00145) * b[3];
      const originX = width / 2 + a[0] * scale, originY = height / 2 - a[1] * scale;
      for (let i = 0; i < count; i++) {
        const j = i * 4, seed = this.seed[i], packed = points[j + 3];
        const tone = (packed & 255) / 255;
        const z = points[j + 2] * a[2];
        const unit = a[2] * (id === 0 ? 1 - z / camera : 1);
        const x = points[j] * unit, y = points[j + 1] * unit;
        const depth = sy * -x + cy * (sx * y + cx * z);
        const u = cy * x + sy * (sx * y + cx * z), v = cx * y - sx * z;
        const lens = camera / (camera - depth);
        const flight = clamp(1.45 - 2.5 * s.form + seed);
        const scatter = (flight + 1 - weight) * scale;
        const px = originX + (cz * u - sz * v) * lens * scale + scatter * Math.sin(i);
        const py = originY - (sz * u + cz * v) * lens * scale + scatter * Math.cos(i);

        // Rotate the packed normal with the shape, then shade it in world space.
        const nx = ((packed >> 8) & 127) / 63.5 - 1, ny = ((packed >> 15) & 127) / 63.5 - 1;
        const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny)) * (packed & 4194304 ? -1 : 1);
        const nu = cy * nx + sy * (sx * ny + cx * nz), nv = cx * ny - sx * nz;
        const wx = cz * nu - sz * nv, wy = sz * nu + cz * nv, wz = cy * (sx * ny + cx * nz) - sy * nx;
        const X = (px - width / 2) / (scale * lens), Y = (height / 2 - py) / (scale * lens);
        const lx = s.light[0] - X, ly = s.light[1] - Y, lz = s.light[2] - depth;
        const d2 = Math.max(0.0001, lx * lx + ly * ly + lz * lz);
        const invL = 1 / Math.sqrt(d2), attenuation = 1 / (1 + d2 * 1.45);
        const diffuse = clamp((wx * lx + wy * ly + wz * lz) * invL);
        const invV = 1 / Math.sqrt(X * X + Y * Y + (camera - depth) ** 2);
        const hx = lx * invL - X * invV, hy = ly * invL - Y * invV, hz = lz * invL + (camera - depth) * invV;
        const frame = packed & 8388608;
        const specular = clamp((wx * hx + wy * hy + wz * hz) / Math.sqrt(hx * hx + hy * hy + hz * hz + 1e-8)) ** (frame ? 54 : 28);
        let light = (0.25 + 0.75 * tone) * (0.33 + attenuation * (diffuse * 2.25 + specular * 2.7));
        let r = size * (0.36 + 0.25 * seed) * lens;
        if (id === 0) {
          const nv = (-wx * X - wy * Y + wz * (camera - depth)) * invV;
          const facing = clamp((nv + 0.05) / 0.32);
          const fade = clamp((0.81 + points[j + 1]) / 0.16);
          // Transform the light back into the portrait's coordinate frame.
          const uL = cz * lx + sz * ly, vL = cz * ly - sz * lx;
          const xL = cy * uL - sy * lz, zL = sy * uL + cy * lz;
          const sector = (Math.atan2(cx * vL + sx * zL, xL) * 4 / Math.PI + 8) % 8;
          const h = Math.floor(sector), t = sector - h;
          const shadowLine = (this.horizons[i * 8 + h] * (1 - t) + this.horizons[i * 8 + (h + 1) % 8] * t) / 255;
          const vis = clamp(((cx * zL - sx * vL) * invL - shadowLine + 0.13) / 0.19);
          const power = (0.08 + 0.92 * vis * vis * (3 - 2 * vis)) / (1 + 9 * d2);
          const key = clamp(-0.64 * wx + 0.70 * wy + 0.31 * wz);
          const kx = -0.64 - X * invV, ky = 0.7 - Y * invV, kz = 0.31 + (camera - depth) * invV;
          const sheen = clamp((wx * kx + wy * ky + wz * kz) / Math.sqrt(kx * kx + ky * ky + kz * kz)) ** 18;
          const rim = clamp(0.82 * wx + 0.56 * wy - 0.11 * wz) ** 4;
          const bounce = clamp(0.57 * wx + 0.57 * wy + 0.59 * wz) ** 6;
          const head = clamp((points[j + 1] + 0.10) / 0.16);
          const fill = clamp(-0.24 * wx + 0.32 * wy + 0.9165 * wz) ** 4;
          let ambient = 0.10 + tone * (0.065 + 0.65 * key * key + 0.34 * sheen + 0.61 * rim + 0.44 * bounce);
          const softbox = head * clamp((0.42 - points[j + 1]) / 0.15);
          ambient += tone * (softbox * (0.045 + 0.43 * fill) - 0.16 * head * sheen);
          const front = clamp((points[j + 2] - 0.03) / 0.125);
          light = frame ? front * (0.20 + 0.38 * tone + 0.16 * key + power * (0.6 * diffuse + 1.3 * specular))
            : ambient + power * (1.58 * diffuse + (1.6 - 0.85 * head) * specular);
          light *= facing * fade;
          const grain = (1 - 0.10 * head) * (1 + 0.16 * sheen + 0.10 * rim);
          r *= (frame ? 0.57 + 0.30 * front : grain) * (1 + 0.27 * specular * power);
        }
        const brightness = 255 * light * b[2] * weight * (1 - flight);
        if (brightness < 1) continue;
        const reach = r + 0.5;
        for (let iy = Math.max(0, Math.ceil(py - reach)); iy <= Math.min(height - 1, py + reach); iy++) {
          for (let ix = Math.max(0, Math.ceil(px - reach)); ix <= Math.min(width - 1, px + reach); ix++) {
            const d = Math.sqrt((px - ix) ** 2 + (py - iy) ** 2);
            const value = brightness * clamp(reach - d);
            const k = (iy * width + ix) * 4;
            data[k] += value;
            data[k + 1] += value * 0.98;
            data[k + 2] += value * 0.95;
          }
        }
      }
    };
    draw(s.from, s.fromXf, s.fracFrom, 1 - mix);
    draw(s.to, s.toXf, s.fracTo, mix);
    this.ctx.putImageData(this.image, 0, 0);
  }
}
