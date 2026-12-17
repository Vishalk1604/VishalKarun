// Custom cursor: a glowing white dot that eases after the pointer, trailed by a tapered ribbon
// that fades out over 150 ms. Over links and buttons the dot opens into a glass lens.
// Position is shared with the particle light. Reduced motion skips easing and trails.

const TRAIL_MS = 150;   // how long a point stays in the trail
const FOLLOW = 0.28;    // how far the dot moves towards the pointer each frame
const MIN_STEP = 1.5;   // px the dot must travel before a new trail point is recorded
const MIN_WIDTH = 1.5;  // ribbon width at the tail, px
const MAX_WIDTH = 9;    // ribbon width at the head, px

export function initCursor(root, reduced) {
  const canvas = root.querySelector('.cursor__trail');
  const head = root.querySelector('.cursor__head');
  const ctx = canvas.getContext('2d');
  const pos = { x: 0, y: 0, active: false };
  if (!ctx) return pos;
  const color = getComputedStyle(root).getPropertyValue('--cursor').trim() || '#ffffff';

  let dpr = 1;
  let trailBounds = null;
  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = innerWidth * dpr;
    canvas.height = innerHeight * dpr;
    canvas.style.width = `${innerWidth}px`;
    canvas.style.height = `${innerHeight}px`;
    trailBounds = null;
  };
  resize();
  addEventListener('resize', resize);

  const trail = [];
  const target = { x: 0, y: 0 };
  let previousTime = 0;
  let moved = false;
  const hide = () => {
    pos.active = false;
    root.dataset.visible = 'false';
    document.documentElement.classList.remove('has-custom-cursor');
    trail.length = 0;
    trailBounds = null;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') {
      if (pos.active) hide();
      return;
    }
    target.x = e.clientX;
    target.y = e.clientY;
    moved = true;
    if (!pos.active || reduced) {
      if (!pos.active) document.documentElement.classList.add('has-custom-cursor');
      pos.active = true;
      pos.x = target.x;
      pos.y = target.y;
      trail.length = 0;
    }
    if (root.dataset.visible !== 'true') root.dataset.visible = 'true';
  }, { passive: true });

  addEventListener('pointerover', (e) => {
    const hit = e.target.closest?.('a[href], button:enabled, [data-hover], [role=button], .scrollbar');
    root.dataset.hover = hit ? 'true' : 'false';
  }, { passive: true });

  document.documentElement.addEventListener('pointerleave', hide);
  addEventListener('blur', hide);

  const tick = (now) => {
    requestAnimationFrame(tick);
    const dt = Math.max(1, Math.min(50, now - previousTime));
    previousTime = now;
    if (!pos.active || (!moved && !trail.length)) return;
    if (!trail.length && Math.hypot(pos.x - target.x, pos.y - target.y) < 0.05) {
      pos.x = target.x;
      pos.y = target.y;
      moved = false;
      head.style.transform = `translate3d(${target.x}px, ${target.y}px, 0)`;
      return;
    }

    const follow = 1 - Math.pow(1 - FOLLOW, dt * 0.06);
    pos.x += (target.x - pos.x) * follow;
    pos.y += (target.y - pos.y) * follow;
    if (root.dataset.hover === 'true') {
      head.style.setProperty('--shine-x', (31 + Math.tanh((target.x - pos.x) / 50) * 14) + '%');
      head.style.setProperty('--shine-y', (13 + Math.tanh((target.y - pos.y) / 50) * 9) + '%');
    }
    head.style.transform = `translate3d(${pos.x}px, ${pos.y}px, 0)`;

    const last = trail[trail.length - 1];
    if (!last || Math.hypot(pos.x - last.x, pos.y - last.y) >= MIN_STEP) {
      trail.push({ x: pos.x, y: pos.y, t: now });
    }
    while (trail.length && now - trail[0].t > TRAIL_MS) trail.shift();

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (trailBounds) {
      const { x, y, w, h } = trailBounds;
      ctx.clearRect(x, y, w, h);
      trailBounds = null;
    }
    if (trail.length < 3) return;

    // Build the two edges of a ribbon that is wide at the head and thin at the tail.
    const n = trail.length;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    const left = [];
    const right = [];
    for (let i = 0; i < n; i++) {
      const p = trail[i];
      x0 = Math.min(x0, p.x);
      x1 = Math.max(x1, p.x);
      y0 = Math.min(y0, p.y);
      y1 = Math.max(y1, p.y);
      const prev = trail[Math.max(0, i - 1)];
      const next = trail[Math.min(n - 1, i + 1)];
      let dx = next.x - prev.x;
      let dy = next.y - prev.y;
      const len = Math.hypot(dx, dy) || 1;
      dx /= len;
      dy /= len;
      const fresh = Math.min(1, Math.max(0, 1 - (now - p.t) / TRAIL_MS));
      const half = (MIN_WIDTH + (MAX_WIDTH - MIN_WIDTH) * fresh) / 2;
      left.push({ x: p.x - dy * half, y: p.y + dx * half });
      right.push({ x: p.x + dy * half, y: p.y - dx * half });
    }

    // Clear only the old ribbon and its glow on the next frame.
    trailBounds = { x: x0 - 40, y: y0 - 40, w: x1 - x0 + 80, h: y1 - y0 + 80 };
    const tail = trail[0];
    const tip = trail[n - 1];
    const grad = ctx.createLinearGradient(tail.x, tail.y, tip.x, tip.y);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
    grad.addColorStop(1, color);

    ctx.beginPath();
    ctx.moveTo(left[0].x, left[0].y);
    for (let i = 1; i < n; i++) ctx.lineTo(left[i].x, left[i].y);
    for (let i = n - 1; i >= 0; i--) ctx.lineTo(right[i].x, right[i].y);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.shadowColor = color;
    ctx.shadowBlur = 10;
    ctx.fill();
    ctx.shadowBlur = 0;
  };
  requestAnimationFrame(tick);
  return pos;
}
