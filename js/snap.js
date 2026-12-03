// Snap scrolling: once you stop scrolling near one of the page's resting points (a section, a
// project card centred in the reel), Lenis glides there on a spring, overshooting a touch and
// settling back, so the page lands exactly where it reads best. Points far from where you stop
// are ignored, so long sections never get dragged away from you.

// a damped spring: quick release, a small overshoot (about 5%), then it settles
const spring = (t) => (t >= 1 ? 1 : 1 - Math.exp(-7 * t) * Math.cos(7.5 * t));

export function initSnap(lenis, getPoints, { reach = 0.55, idle = 160 } = {}) {
  if (!lenis) return;
  let timer = 0;
  let snapping = false;

  // anything the user does takes over from a snap in progress
  const interrupt = () => { snapping = false; clearTimeout(timer); };
  addEventListener('wheel', interrupt, { passive: true });
  addEventListener('touchstart', interrupt, { passive: true });
  addEventListener('keydown', interrupt);

  const check = () => {
    if (snapping || lenis.isStopped) return;
    if (lenis.isScrolling) { timer = setTimeout(check, 80); return; }        // still gliding
    if (document.querySelector('.scrollbar[data-drag="true"]')) return;       // dragging the bar
    if (document.body.dataset.preloading === 'true') return;

    const s = lenis.scroll;
    const vh = innerHeight;
    let best = null, bestD = Infinity;
    for (const p of getPoints()) {
      const d = Math.abs(p - s);
      if (d < bestD) { bestD = d; best = p; }
    }
    if (best === null || bestD < 2 || bestD > vh * reach) return;

    snapping = true;
    lenis.scrollTo(best, {
      duration: Math.min(1.5, 0.75 + (bestD / vh) * 0.9),
      easing: spring,
      onComplete: () => { snapping = false; },
    });
  };

  lenis.on('scroll', () => {
    if (snapping) return;
    clearTimeout(timer);
    timer = setTimeout(check, idle);
  });
}
