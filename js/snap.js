// Snap scrolling: once you stop scrolling, Lenis glides on to the section you were heading for (or
// back to the one you barely left), easing in and out like a slow camera move with a soft settle
// at the end. Points far from where you stop are ignored, so long sections never get dragged
// away from you.

const glide = (t) => t * t * (3 - 2 * t);

export function initSnap(lenis, getPoints, { idle = 270, nudge = 0.08, ahead = 1.05, near = 0.4 } = {}) {
  if (!lenis) return;
  let timer = 0;
  let snapping = false;
  let rest = lenis.scroll; // where the page last came to rest
  const locked = () => lenis.isStopped || document.documentElement.classList.contains('case-open');

  // anything the user does takes over from a glide in progress
  const interrupt = () => { if (snapping) { snapping = false; rest = lenis.scroll; } clearTimeout(timer); };
  addEventListener('wheel', interrupt, { passive: true });
  addEventListener('touchstart', interrupt, { passive: true });
  addEventListener('keydown', interrupt);

  let release = 0;
  const go = (to) => {
    const vh = innerHeight;
    const d = Math.abs(to - lenis.scroll);
    const duration = 0.72 + Math.min(d / vh, 1.1) * 0.65;
    snapping = true;
    // if something else moves the page mid-glide (a link, the scrollbar), the glide never
    // completes; don't stay locked out
    clearTimeout(release);
    release = setTimeout(() => { if (snapping) { snapping = false; rest = lenis.scroll; } }, duration * 1000 + 400);
    lenis.scrollTo(to, {
      duration,
      easing: glide,
      onComplete: () => { snapping = false; rest = to; clearTimeout(release); },
    });
  };

  const check = () => {
    if (snapping || locked()) return;
    if (lenis.isScrolling) { timer = setTimeout(check, 90); return; }      // still gliding
    if (document.querySelector('.scrollbar[data-drag="true"]')) return;     // dragging the bar

    const s = lenis.scroll;
    const vh = innerHeight;
    const points = getPoints();
    if (!points.length) { rest = s; return; }

    // stopped on (or right next to) a resting point: settle there
    let best = null, bestD = Infinity;
    for (const p of points) {
      const d = Math.abs(p - s);
      if (d < bestD) { bestD = d; best = p; }
    }
    if (bestD <= vh * 0.04) {
      if (bestD >= 2) return go(best);
      rest = s;
      return;
    }

    // heading somewhere: carry on to the next resting point in that direction, if it's in reach
    const moved = s - rest;
    if (Math.abs(moved) > vh * nudge) {
      const dir = Math.sign(moved);
      let next = null;
      for (const p of points) {
        if ((p - s) * dir > 2 && (next === null || Math.abs(p - s) < Math.abs(next - s))) next = p;
      }
      if (next !== null && Math.abs(next - s) <= vh * ahead) return go(next);
    }

    // otherwise settle on whatever is close by, or stay put
    if (best !== null && bestD <= vh * near && Math.abs(best - rest) > 2) return go(best);
    rest = s;
  };

  lenis.on('scroll', () => {
    if (locked()) {
      interrupt();
      rest = lenis.scroll;
      return;
    }
    if (snapping) return;
    clearTimeout(timer);
    timer = setTimeout(check, idle);
  });
}
