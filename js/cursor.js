// Custom cursor: a glowing white dot that eases after the pointer, trailed by a tapered ribbon
// that fades out over 150 ms. Over links and buttons the dot opens into a thin ring.
// Only on devices with a real mouse, and never under reduced motion.

const TRAIL_MS = 150;   // how long a point stays in the trail
const FOLLOW = 0.28;    // how far the dot moves towards the pointer each frame
const MIN_STEP = 1.5;   // px the dot must travel before a new trail point is recorded
const MIN_WIDTH = 1.5;  // ribbon width at the tail, px
const MAX_WIDTH = 9;    // ribbon width at the head, px

export function initCursor(root) {
  const canUse = matchMedia('(pointer: fine) and (hover: hover)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!root || !canUse) return;

  const canvas = root.querySelector('.cursor__trail');
  const head = root.querySelector('.cursor__head');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  document.documentElement.classList.add('has-custom-cursor');
  const color = getComputedStyle(root).getPropertyValue('--cursor').trim() || '#ffffff';

  let dpr = 1;
  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = innerWidth * dpr;
    canvas.height = innerHeight * dpr;
    canvas.style.width = `${innerWidth}px`;
    canvas.style.height = `${innerHeight}px`;
  };
  resize();
  addEventListener('resize', resize);

  const trail = [];
  const target = { x: 0, y: 0 };
  const pos = { x: 0, y: 0 };
  let started = false;

  addEventListener('pointermove', (e) => {
    target.x = e.clientX;
    target.y = e.clientY;
    if (!started) {
      started = true;
      pos.x = target.x;
      pos.y = target.y;
      trail.length = 0;
    }
    if (root.dataset.visible !== 'true') root.dataset.visible = 'true';
  }, { passive: true });

  addEventListener('pointerover', (e) => {
    const hit = e.target.closest?.('a, button, [data-hover]');
    root.dataset.hover = hit ? 'true' : 'false';
  }, { passive: true });

  document.documentElement.addEventListener('pointerleave', () => { root.dataset.visible = 'false'; });

  const tick = (now) => {
    requestAnimationFrame(tick);

    pos.x += (target.x - pos.x) * FOLLOW;
    pos.y += (target.y - pos.y) * FOLLOW;
    head.style.transform = `translate3d(${pos.x}px, ${pos.y}px, 0)`;

    const last = trail[trail.length - 1];
    if (started && (!last || Math.hypot(pos.x - last.x, pos.y - last.y) >= MIN_STEP)) {
      trail.push({ x: pos.x, y: pos.y, t: now });
    }
    while (trail.length && now - trail[0].t > TRAIL_MS) trail.shift();

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    if (trail.length < 3) return;

    // Build the two edges of a ribbon that is wide at the head and thin at the tail.
    const n = trail.length;
    const left = [];
    const right = [];
    for (let i = 0; i < n; i++) {
      const p = trail[i];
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
}
