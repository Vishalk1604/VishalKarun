// A thin custom scrollbar that follows Lenis: a hairline rail with a soft thumb that brightens while
// scrolling, fades when idle, widens on hover, and can be dragged or clicked. Mouse devices only;
// touch screens keep their own overlay bars.

export function initScrollbar(lenis) {
  if (!lenis || !matchMedia('(pointer: fine)').matches) return;
  document.documentElement.classList.add('has-scrollbar');

  const bar = document.createElement('div');
  bar.className = 'scrollbar';
  bar.setAttribute('aria-hidden', 'true');
  bar.innerHTML = '<div class="scrollbar__thumb" data-hover></div>';
  document.body.append(bar);
  const thumb = bar.firstElementChild;

  let idle;
  const wake = () => {
    bar.dataset.active = 'true';
    clearTimeout(idle);
    idle = setTimeout(() => { bar.dataset.active = 'false'; }, 1400);
  };

  let thumbH = 40;
  const update = () => {
    const track = bar.clientHeight;
    const limit = Math.max(lenis.limit, 1);
    thumbH = Math.max(40, track * (innerHeight / (limit + innerHeight)));
    const y = (lenis.scroll / limit) * (track - thumbH);
    thumb.style.height = `${thumbH}px`;
    thumb.style.transform = `translate3d(-50%, ${y.toFixed(1)}px, 0)`;
  };

  lenis.on('scroll', () => { update(); wake(); });
  addEventListener('resize', update);
  update();

  // drag the thumb
  thumb.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    thumb.setPointerCapture(e.pointerId);
    bar.dataset.drag = 'true';
    const startY = e.clientY, startScroll = lenis.scroll;
    const move = (ev) => {
      const travel = Math.max(bar.clientHeight - thumbH, 1);
      lenis.scrollTo(startScroll + ((ev.clientY - startY) / travel) * lenis.limit, { immediate: true });
    };
    const up = () => {
      bar.dataset.drag = 'false';
      thumb.removeEventListener('pointermove', move);
      thumb.removeEventListener('pointerup', up);
      thumb.removeEventListener('pointercancel', up);
    };
    thumb.addEventListener('pointermove', move);
    thumb.addEventListener('pointerup', up);
    thumb.addEventListener('pointercancel', up);
  });

  // click the rail to glide there
  bar.addEventListener('pointerdown', (e) => {
    if (e.target !== bar) return;
    const r = bar.getBoundingClientRect();
    const frac = (e.clientY - r.top - thumbH / 2) / Math.max(r.height - thumbH, 1);
    lenis.scrollTo(Math.min(Math.max(frac, 0), 1) * lenis.limit, { duration: 1.2 });
  });

  return update;
}
