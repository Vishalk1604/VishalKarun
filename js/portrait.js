// The mouse nudges the whole rigid cloud by at most 5° horizontally and 3°
// vertically. A slower tilt lets the glint move ahead of the pose.
export function followPointer(turn, pointer, dt) {
  const damping = 1 - Math.exp(-5.8 * dt);
  const nx = pointer.active ? 2 * pointer.x / innerWidth - 1 : 0;
  const ny = pointer.active ? 2 * pointer.y / innerHeight - 1 : 0;
  turn.yaw += (Math.tanh(1.52 * nx) * 0.095 - turn.yaw) * damping;
  turn.pitch += (Math.tanh(1.4 * ny) * 0.058 - turn.pitch) * damping;
}

export function portraitPose(name, { w, h, pxToWorld }, mobile, t, drift, turn) {
  const about = name === 'statement';
  const scale = about
    ? (mobile ? Math.min(h * 0.36, w * 0.87) : Math.min(h * 0.70, w * 0.45))
    : (mobile ? Math.min(h * 0.48, w * 0.98) : Math.min(h * 0.76, w * 0.64, (h - 64 * pxToWorld) / 1.15));
  const x = about && !mobile ? w * 0.22 : 0;
  const y = about
    ? (mobile ? h * 0.25 + drift : h * 0.08)
    : (mobile ? h * 0.07 : h * 0.04);
  const yaw = (about ? -0.48 : turn.yaw) + Math.sin(t * 0.45) * (about ? 0.045 : 0.018);
  const tilt = (about ? 0 : turn.pitch) + Math.sin(t * 0.62) * 0.009;
  return [[x, y, scale, yaw], [tilt, 0, 1, 1]];
}

// Find the front surface under the cursor ray. A small sampling disc gives a
// stable height across gaps between points and over the edges of the glasses.
export function lightDepth(points, [a, b], rayX, rayY) {
  const cx = Math.cos(b[0]), sx = Math.sin(b[0]), cy = Math.cos(a[3]), sy = Math.sin(a[3]);
  const radius = 0.12;
  let best = -Infinity, closest = Infinity;
  const stride = 4 * Math.max(1, Math.floor(points.length / (4096 * 4)));
  for (let i = 0; i < points.length; i += stride) {
    const z = points[i + 2] * a[2];
    const unit = a[2] * (1 - z / 4.6);
    const x = points[i] * unit, y = points[i + 1] * unit;
    const depth = cy * (sx * y + cx * z) - sy * x;
    const lens = 4.6 / (4.6 - depth);
    const dx = a[0] + lens * (cy * x + sy * (sx * y + cx * z)) - rayX;
    const dy = a[1] + lens * (cx * y - sx * z) - rayY;
    const r2 = dx * dx + dy * dy;
    closest = Math.min(closest, r2);
    best = Math.max(best, depth - r2 / radius);
  }
  const weight = Math.exp(-closest / (radius * radius));
  return 0.68 + (Math.max(0.12, best + 0.29) - 0.68) * weight;
}
