import { PROJECTS } from './data.js';
import * as Shapes from './shapes.js';
import { ParticleField } from './particles.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = matchMedia('(pointer: coarse)').matches;
const isPortrait = () => innerWidth < innerHeight || innerWidth < 760;

/* ---------------------------------------------------------------- grain */
(function grain() {
  const c = document.createElement('canvas');
  c.width = c.height = 160;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(160, 160);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.random() * 255;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  document.documentElement.style.setProperty('--noise', `url(${c.toDataURL()})`);
})();

/* ---------------------------------------------------------------- text splitting */
function splitWords(el) {
  let i = 0;
  const walk = (node) => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === 3) {
        const frag = document.createDocumentFragment();
        for (const part of child.textContent.split(/(\s+)/)) {
          if (!part) continue;
          if (/^\s+$/.test(part)) { frag.append(' '); continue; }
          const wrap = document.createElement('span');
          wrap.className = 'word-wrap';
          const w = document.createElement('span');
          w.className = 'word';
          w.style.setProperty('--i', i++);
          w.textContent = part;
          wrap.append(w);
          frag.append(wrap);
        }
        child.replaceWith(frag);
      } else if (child.nodeType === 1 && child.tagName !== 'BR') {
        walk(child);
      }
    }
  };
  walk(el);
  el.classList.add('is-split');
}

function splitChars(el, cls = 'char') {
  let i = 0;
  if (!el.hasAttribute('aria-label')) el.setAttribute('aria-label', el.textContent.trim().replace(/\s+/g, ' '));
  const walk = (node) => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === 3) {
        const frag = document.createDocumentFragment();
        for (const ch of child.textContent) {
          const s = document.createElement('span');
          s.className = cls;
          s.setAttribute('aria-hidden', 'true');
          s.style.setProperty('--i', i++);
          s.textContent = ch;
          frag.append(s);
        }
        child.replaceWith(frag);
      } else if (child.nodeType === 1) {
        child.setAttribute('aria-hidden', 'true');
        walk(child);
      }
    }
  };
  walk(el);
  el.classList.add('is-split');
}

$$('.split').forEach(splitWords);
$$('.blur-anim').forEach((el) => splitChars(el));
splitChars($('.contact__email'), 'ch');

/* stagger block reveals inside each section */
$$('main section').forEach((sec) => $$('.reveal', sec).forEach((el, i) => el.style.setProperty('--anim-delay', `${0.12 + i * 0.09}s`)));

/* ---------------------------------------------------------------- work tiles */
function rng(seed) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function motif(kind, accent, seed) {
  const r = rng(seed);
  const svg = (inner) => `<svg class="motif" viewBox="0 0 160 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${inner}</svg>`;
  if (kind === 'rings') {
    let s = '';
    for (let i = 1; i <= 12; i++) s += `<circle cx="116" cy="46" r="${i * 5.2}" fill="none" stroke="${accent}" stroke-opacity="${(0.55 - i * 0.04).toFixed(2)}" stroke-width="${i % 3 === 0 ? 0.5 : 0.25}"/>`;
    s += `<path d="M116 0V100M56 46H160" stroke="${accent}" stroke-opacity=".18" stroke-width=".25"/>`;
    s += `<path d="M104 52 L110 38 L124 36 L130 48 L122 58 L108 59 Z" fill="${accent}" fill-opacity=".16" stroke="${accent}" stroke-width=".5"/>`;
    s += `<path d="M110 38 L116 47 L124 36 M116 47 L122 58 M116 47 L104 52" stroke="${accent}" stroke-opacity=".7" stroke-width=".3"/>`;
    return svg(s);
  }
  if (kind === 'grid') {
    let s = '';
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 7; x++) {
        const hot = r() > 0.72;
        s += `<rect x="${72 + x * 12}" y="${9 + y * 15}" width="9.5" height="10.5" rx="1.4" fill="${accent}" fill-opacity="${hot ? 0.5 : 0.08}" stroke="${accent}" stroke-opacity="${hot ? 0.9 : 0.25}" stroke-width=".3"/>`;
        if (hot) s += `<rect x="${72 + x * 12}" y="${21 + y * 15}" width="${(3 + r() * 6.5).toFixed(1)}" height=".9" fill="${accent}"/>`;
      }
    }
    return svg(s);
  }
  if (kind === 'graph') {
    const nodes = Array.from({ length: 26 }, () => [62 + r() * 92, 8 + r() * 84]);
    const ring = [[118, 40], [130, 52], [124, 66], [108, 64], [104, 48]];
    let s = '';
    nodes.forEach((a, i) => nodes.slice(i + 1).forEach((b) => {
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 19) s += `<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}" stroke="${accent}" stroke-opacity=".25" stroke-width=".3"/>`;
    }));
    ring.forEach((a, i) => { const b = ring[(i + 1) % ring.length]; s += `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="#ff6b5a" stroke-width=".5"/>`; });
    nodes.forEach((n) => { s += `<circle cx="${n[0].toFixed(1)}" cy="${n[1].toFixed(1)}" r="1.1" fill="${accent}" fill-opacity=".8"/>`; });
    ring.forEach((n) => { s += `<circle cx="${n[0]}" cy="${n[1]}" r="2" fill="#ff6b5a"/><circle cx="${n[0]}" cy="${n[1]}" r="4" fill="none" stroke="#ff6b5a" stroke-opacity=".4" stroke-width=".3"/>`; });
    return svg(s);
  }
  if (kind === 'contours') {
    let s = '';
    for (let k = 0; k < 16; k++) {
      let d = '';
      const base = 6 + k * 6.2, amp = 3 + r() * 4, ph = r() * 6;
      for (let x = 0; x <= 160; x += 4) {
        const y = base + Math.sin(x * 0.045 + ph) * amp + Math.sin(x * 0.11 + k) * 1.6;
        d += `${x === 0 ? 'M' : 'L'}${x} ${y.toFixed(1)}`;
      }
      s += `<path d="${d}" fill="none" stroke="${accent}" stroke-opacity="${k % 4 === 0 ? 0.55 : 0.2}" stroke-width="${k % 4 === 0 ? 0.45 : 0.25}"/>`;
    }
    s += `<path d="M0 72 C30 64 52 80 80 70 S130 58 160 66 V100 H0Z" fill="${accent}" fill-opacity=".08"/>`;
    return svg(s);
  }
  return '';
}

function cover(p, big = false) {
  const c = p.cover;
  if (c.type === 'shot') {
    return `<img class="shot" src="${c.src}" alt="${esc(p.title)}: ${esc(p.tagline)}" loading="lazy" decoding="async"><div class="cover cover--shot"></div>`;
  }
  const phone = c.type === 'phone' ? `<div class="phone" style="left:${big ? 56 : 58}%"><img src="${c.src}" alt="${esc(p.title)} running on a phone" loading="lazy" decoding="async"></div>` : '';
  const metric = c.metric || p.stats[0][0];
  const label = c.metricLabel || p.stats[0][1];
  return `
    ${c.motif ? motif(c.motif, c.accent, p.id.length * 97 + 13) : ''}
    ${phone}
    <div class="cover">
      <div class="cover__top"><span class="cover__label">${esc(p.kind)}</span><span class="cover__label">${esc(p.year)}</span></div>
      <div class="cover__bottom"><div><div class="cover__metric">${esc(metric)}</div><div class="cover__label">${esc(label)}</div></div>${c.type === 'phone' ? '' : `<span class="cover__title">${esc(p.title)}</span>`}</div>
    </div>`;
}

const track = $('.work__track');
track.innerHTML = PROJECTS.map((p, i) => `
  <div role="listitem">
    <button class="tile" type="button" data-id="${p.id}" data-hover data-label="View" aria-label="${esc(p.title)}: ${esc(p.tagline)} Open details">
      <div class="tile__media" style="--cover-bg:${p.cover.bg};--cover-accent:${p.cover.accent}">${cover(p)}</div>
      <div class="tile__caption">
        <span class="t-m"><span class="tile__index">${String(i + 1).padStart(2, '0')}</span>${esc(p.title)}</span>
        <span class="t-mono muted">${esc(p.kind)} · ${esc(p.year)}</span>
      </div>
    </button>
  </div>`).join('');
$('.pin--work-kicker p').innerHTML = `Selected work · <span class="work-count">01</span> / ${String(PROJECTS.length).padStart(2, '0')}`;

/* ---------------------------------------------------------------- case panel */
const caseEl = $('.case');
const caseBody = $('.case__body');
let lastFocus = null;

function openCase(id) {
  const p = PROJECTS.find((x) => x.id === id);
  if (!p) return;
  lastFocus = document.activeElement;
  caseBody.innerHTML = `
    <p class="t-mono muted">${esc(p.kind)} · ${esc(p.year)}${p.role ? ` · ${esc(p.role)}` : ''}</p>
    <h2 class="t-l" id="case-title">${esc(p.title)}</h2>
    <p class="case__tagline">${esc(p.tagline)}</p>
    <div class="case__media" style="--cover-bg:${p.cover.bg};--cover-accent:${p.cover.accent}">${cover(p, true)}</div>
    <p class="t-s">${esc(p.summary)}</p>
    <div class="case__stats">${p.stats.map(([n, l]) => `<div><b>${esc(n)}</b><span class="t-mono muted">${esc(l)}</span></div>`).join('')}</div>
    <ul class="ticks t-s">${p.bullets.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>
    <ul class="chips" aria-label="Stack">${p.stack.map((s) => `<li>${esc(s)}</li>`).join('')}</ul>
    ${p.links.length ? `<div class="case__links t-s">${p.links.map(([l, u]) => `<a href="${u}" target="_blank" rel="noopener" data-hover>${esc(l)} ↗</a>`).join('')}</div>` : ''}`;
  caseEl.hidden = false;
  $('.case__panel').scrollTop = 0;
  requestAnimationFrame(() => requestAnimationFrame(() => caseEl.setAttribute('data-open', 'true')));
  window.lenis?.stop();
  $('.case__close').focus({ preventScroll: true });
}

function closeCase() {
  if (caseEl.hidden) return;
  caseEl.removeAttribute('data-open');
  window.lenis?.start();
  setTimeout(() => { caseEl.hidden = true; }, 700);
  lastFocus?.focus({ preventScroll: true });
}

track.addEventListener('click', (e) => {
  const tile = e.target.closest('.tile');
  if (tile) openCase(tile.dataset.id);
});
caseEl.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeCase(); });
addEventListener('keydown', (e) => {
  if (caseEl.hidden) return;
  if (e.key === 'Escape') closeCase();
  if (e.key === 'Tab') {
    const f = $$('button, a[href]', caseEl);
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
});

/* ---------------------------------------------------------------- email copy */
const toastEl = $('.toast');
let toastTimer;
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.setAttribute('data-show', 'true');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.removeAttribute('data-show'), 2400);
}
$$('[data-copy]').forEach((a) => a.addEventListener('click', () => {
  navigator.clipboard?.writeText(a.dataset.copy).then(() => toast('Email copied to clipboard')).catch(() => {});
}));

/* ---------------------------------------------------------------- cursor */
const cursor = $('.cursor');
const dot = $('.cursor__dot');
const pointer = { x: innerWidth / 2, y: innerHeight / 2, sx: innerWidth / 2, sy: innerHeight / 2, nx: 0, ny: 0, on: 0, onTarget: 0, last: 0 };
const customCursor = !coarse && !reduced;
if (customCursor) document.documentElement.classList.add('has-custom-cursor');

addEventListener('pointermove', (e) => {
  pointer.x = e.clientX;
  pointer.y = e.clientY;
  pointer.onTarget = 1;
  pointer.last = performance.now();
  if (customCursor) cursor.setAttribute('data-visible', 'true');
}, { passive: true });
document.addEventListener('pointerleave', () => { pointer.onTarget = 0; cursor.setAttribute('data-visible', 'false'); });
addEventListener('blur', () => { pointer.onTarget = 0; });
document.addEventListener('pointerover', (e) => {
  const t = e.target.closest('[data-hover]');
  if (!t) { cursor.removeAttribute('data-hover'); return; }
  if (t.dataset.label) { cursor.setAttribute('data-hover', 'label'); dot.setAttribute('data-label', t.dataset.label); }
  else cursor.setAttribute('data-hover', 'true');
});

/* ---------------------------------------------------------------- reveals */
const io = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (e.isIntersecting) {
      e.target.classList.add('is-visible');
      io.unobserve(e.target);
    }
  }
}, { threshold: 0.15, rootMargin: '0px 0px -6% 0px' });

/* ---------------------------------------------------------------- scroll timeline */
const SHAPE_OF = { hero: 0, statement: 0, globe: 1, india: 2, experience: 3, approach: 4, work: 5, recognition: 6, contact: 7 };
const PORTRAIT_ASPECT = 420 / 495;
let indiaGeo = null;
let textAspect = 1.4;
let outlineC = [0, 0];
let stops = [];
let field = null;
let view = { w: 4, h: 2.5, pxToWorld: 0.003 };
const turn = { x: 0, y: 0 };

function xfFor(name, t, P) {
  const { w, h } = view;
  const A = [0, 0, 1, 0];
  const B = [0, 0, 1, 1];
  switch (name) {
    case 'hero':
      A[1] = -h * 0.06;
      A[2] = P ? Math.min(h * 0.74, (w * 1.08) / PORTRAIT_ASPECT) : h * 1.0;
      A[3] = turn.y;
      B[0] = turn.x;
      break;
    case 'statement':
      if (P) { A[1] = h * 0.17; A[2] = h * 0.5; A[3] = -0.35 + turn.y * 0.5; B[2] = 0.55; }
      else { A[0] = w * 0.21; A[1] = -h * 0.04; A[2] = h * 0.92; A[3] = -0.5 + turn.y * 0.6; B[0] = turn.x * 0.5; }
      break;
    case 'globe':
      A[2] = Math.min(h * 0.72, w * 0.82);
      A[3] = t * 0.22;
      B[0] = 0.28;
      break;
    case 'india':
      A[1] = P ? h * 0.04 : -h * 0.01;
      A[2] = Math.min(h * 0.84, (w * 0.92) / (indiaGeo?.aspect || 0.9));
      break;
    case 'experience':
      if (P) { A[1] = h * 0.3; A[2] = w * 0.98; A[3] = -0.12; }
      else { A[0] = w * 0.25; A[2] = Math.min(w * 0.47, h * 1.5); A[3] = -0.2 + Math.sin(t * 0.35) * 0.06; B[0] = 0.06; }
      break;
    case 'approach':
      if (P) { A[1] = h * 0.05; A[2] = h * 1.05; B[1] = 1.15; B[2] = 0.7; }
      else { A[0] = -w * 0.2; A[2] = h * 1.45; B[1] = 1.0; B[2] = 0.9; }
      B[0] = t * 0.35;
      break;
    case 'work':
      A[1] = h * 0.03;
      A[2] = P ? h * 0.9 : w * 1.05;
      B[0] = t * 0.22;
      B[1] = P ? 1.3 : 0.1;
      B[2] = 0.42;
      break;
    case 'recognition':
      if (P) { A[1] = h * 0.32; A[2] = Math.min(h * 0.18, (w * 0.6) / textAspect); B[2] = 0.5; }
      else { A[0] = w * 0.27; A[2] = Math.min(h * 0.52, (w * 0.34) / textAspect); }
      A[3] = Math.sin(t * 0.5) * 0.2;
      break;
    case 'contact':
      A[0] = outlineC[0];
      A[1] = outlineC[1];
      break;
  }
  return [new Float32Array(A), new Float32Array(B)];
}

const workSec = $('.work');
const workSticky = $('.work__sticky');
const closing = $('.work__closing');
const workCount = $('.work-count');
let work = { top: 0, h: 1, startX: 0, endX: 0, centers: [] };

function layoutWork() {
  const vw = innerWidth, vh = innerHeight;
  track.style.transform = 'none';
  const trackW = track.scrollWidth;
  const startX = vw * (isPortrait() ? 0.08 : 0.42);
  const endX = -trackW - vw * 0.02;
  const dist = startX - endX;
  workSec.style.height = `${Math.round(dist / 0.86 + vh)}px`;
  work = {
    startX, endX,
    centers: $$('[role="listitem"]', track).map((li) => li.offsetLeft + li.offsetWidth / 2),
  };
}

function toWorld(px, py) {
  return [(px - innerWidth / 2) * view.pxToWorld, -(py - innerHeight / 2) * view.pxToWorld];
}
function toScreen(wx, wy) {
  return [innerWidth / 2 + wx / view.pxToWorld, innerHeight / 2 - wy / view.pxToWorld];
}

function layout() {
  const vh = innerHeight;
  const P = isPortrait();
  if (field) { field.resize(); view = field.view; }
  layoutWork();

  const els = $$('[data-stop]');
  const maxScroll = document.documentElement.scrollHeight - vh;
  stops = els.map((el, i) => {
    const r = el.getBoundingClientRect();
    const top = r.top + scrollY;
    const h = r.height;
    let y0, y1;
    if (i === 0) { y0 = -Infinity; y1 = vh * 0.04; }
    else if (h > vh * 1.1) { y0 = top; y1 = top + h - vh; }
    else { y0 = top - vh * 0.06; y1 = top + Math.max(0, h - vh) + vh * 0.06; }
    if (i === els.length - 1) { y0 = Math.min(y0, maxScroll - vh * 0.02); y1 = Infinity; }
    return { name: el.dataset.stop, el, top, h, y0, y1 };
  });
  for (let i = 1; i < stops.length; i++) {
    if (stops[i].y0 < stops[i - 1].y1 + 1) stops[i].y0 = stops[i - 1].y1 + 1;
  }
  const ws = stops.find((s) => s.name === 'work');
  work.top = ws.top;
  work.h = ws.h;

  // contact outline around the email, as seen when the page is scrolled to the end
  const email = $('.contact__email');
  const contact = stops[stops.length - 1];
  const er = email.getBoundingClientRect();
  const cTop = contact.top;
  const holdScroll = Math.min(maxScroll, cTop);
  const ex = er.left + er.width / 2;
  const ey = er.top + scrollY - holdScroll + er.height / 2;
  outlineC = toWorld(ex, ey);
  if (field) {
    const padX = Math.max(er.width * 0.08, 40), padY = Math.max(er.height * 1.5, 70);
    field.setShape(7, Shapes.outline(field.N, (er.width + padX * 2) * view.pxToWorld, (er.height + padY * 2) * view.pxToWorld));
  }

  // India marker and globe ring follow the particle layout
  if (indiaGeo) {
    const [A] = xfFor('india', 0, P);
    const [bx, by] = Shapes.indiaBhopal(indiaGeo);
    const [mx, my] = toScreen(bx * A[2] + A[0], by * A[2] + A[1]);
    const pin = $('.pin--india');
    pin.style.setProperty('--mx', `${mx}px`);
    pin.style.setProperty('--my', `${my}px`);
  }
  const [G] = xfFor('globe', 0, P);
  const globePx = G[2] / view.pxToWorld;
  $('.pin--globe').style.setProperty('--ring-size', `${((globePx / 2) * 1.14) / 0.38}px`);
  window.lenis?.resize();
}

/* ---------------------------------------------------------------- frame loop */
const pins = $$('[data-pin]');
const approach = $('.approach');
const topbar = $('.topbar');
const vCache = new Map();
let lastScroll = 0;
let formStart = null;
let form = reduced ? 1 : 0;

function setV(el, v) {
  const prev = vCache.get(el);
  if (prev !== undefined && Math.abs(prev - v) < 0.002) return;
  vCache.set(el, v);
  el.style.setProperty('--v', v.toFixed(3));
  if (el.hasAttribute('data-pin')) el.setAttribute('data-on', v > 0.001 ? 'true' : 'false');
}

function stateAt(s) {
  let i = 0;
  while (i < stops.length - 1 && s > stops[i].y1) i++;
  const cur = stops[i];
  if (i === 0 || s >= cur.y0) return { a: i, b: i, t: 0 };
  const prev = stops[i - 1];
  return { a: i - 1, b: i, t: clamp((s - prev.y1) / Math.max(cur.y0 - prev.y1, 1)) };
}

function frame(now) {
  window.lenis?.raf(now);
  const s = window.lenis ? window.lenis.scroll : scrollY;
  const t = now / 1000;
  const P = isPortrait();

  // pointer smoothing
  if (performance.now() - pointer.last > (coarse ? 700 : 4000)) pointer.onTarget = 0;
  pointer.sx = lerp(pointer.sx, pointer.x, 0.18);
  pointer.sy = lerp(pointer.sy, pointer.y, 0.18);
  pointer.on = lerp(pointer.on, pointer.onTarget, 0.06);
  const nx = (pointer.x / innerWidth) * 2 - 1, ny = (pointer.y / innerHeight) * 2 - 1;
  turn.y = lerp(turn.y, (reduced ? 0 : nx * 0.17 + Math.sin(t * 0.3) * 0.04), 0.04);
  turn.x = lerp(turn.x, (reduced ? 0 : ny * 0.09), 0.04);
  if (customCursor) dot.style.transform = `translate3d(${pointer.sx}px, ${pointer.sy}px, 0)`;

  if (stops.length) {
    const st = stateAt(s);
    const A = stops[st.a], B = stops[st.b];

    // overlays
    const vis = {};
    if (st.a === st.b) vis[A.name] = 1;
    else {
      vis[A.name] = 1 - smooth(clamp(st.t / 0.45));
      vis[B.name] = smooth(clamp((st.t - 0.55) / 0.45));
    }
    for (const el of pins) setV(el, vis[el.dataset.pin] || 0);
    setV(approach, P ? 1 : vis.approach || 0);

    // work track
    const p = clamp((s - work.top) / Math.max(work.h - innerHeight, 1));
    const prog = clamp(p / 0.86);
    const x = lerp(work.startX, work.endX, prog);
    track.style.transform = `translate3d(${x.toFixed(1)}px, 0, 0)`;
    if (p > 0.885) track.setAttribute('data-exiting', 'true'); else track.removeAttribute('data-exiting');
    closing.setAttribute('data-active', p > 0.9 ? 'true' : 'false');
    let best = 0, bestD = Infinity;
    work.centers.forEach((c, i) => { const d = Math.abs(x + c - innerWidth / 2); if (d < bestD) { bestD = d; best = i; } });
    workCount.textContent = String(best + 1).padStart(2, '0');

    // particles
    if (field) {
      if (formStart !== null && form < 1) form = clamp((now - formStart) / 2800);
      const from = SHAPE_OF[A.name], to = SHAPE_OF[B.name];
      const [pw, pwy] = toWorld(pointer.sx, pointer.sy);
      field.render({
        from, to, t: st.t,
        fromXf: xfFor(A.name, t, P),
        toXf: xfFor(B.name, t, P),
        time: reduced ? 0 : t,
        form,
        turb: reduced ? 0 : from === to ? 0.04 : 0.3,
        pointer: [pw, pwy],
        pointerOn: reduced ? 0 : pointer.on,
      });
    }
  }

  // header hides on the way down, returns on the way up
  if (Math.abs(s - lastScroll) > 3) {
    topbar.setAttribute('data-hidden', s > lastScroll && s > innerHeight * 0.6 ? 'true' : 'false');
    lastScroll = s;
  }

  requestAnimationFrame(frame);
}

/* ---------------------------------------------------------------- boot */
const loadImage = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
const withTimeout = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(r, ms))]);

async function boot() {
  const countEl = $('.preloader__count');
  const pre = $('.preloader');
  requestAnimationFrame(() => countEl.setAttribute('data-entered', 'true'));

  let loaded = 0;
  const total = 4;
  const tick = (p) => p.then((v) => { loaded++; return v; });
  const started = performance.now();
  let shown = 0;
  let done = false;

  const counter = new Promise((resolve) => {
    const step = () => {
      const target = (loaded / total) * 100;
      const minTime = clamp((performance.now() - started) / 1300) * 100;
      shown = Math.min(lerp(shown, Math.min(target, minTime), 0.12) + 0.4, Math.min(target, minTime));
      countEl.textContent = String(Math.round(shown)).padStart(3, '0');
      if (done && shown >= 99.5) { countEl.textContent = '100'; resolve(); return; }
      requestAnimationFrame(step);
    };
    step();
  });

  const [img, geo] = await Promise.all([
    tick(loadImage('assets/img/portrait-particles.png')),
    tick(fetch('assets/data/india.json').then((r) => r.json())),
    tick(withTimeout(document.fonts.ready, 2500)),
    tick(withTimeout(document.fonts.load('italic 400 100px "Instrument Serif"'), 2500).catch(() => {})),
  ]);
  indiaGeo = geo;

  try {
    const N = coarse || Math.min(innerWidth, innerHeight) < 600 ? 11000 : 24000;
    field = new ParticleField($('#particles'), { count: N });
    view = field.view;
    field.setShape(0, Shapes.portrait(img, N));
    field.setShape(1, Shapes.globe(N));
    field.setShape(2, Shapes.india(geo, N));
    field.setShape(3, Shapes.ship(N));
    field.setShape(4, Shapes.helix(N));
    field.setShape(5, Shapes.coil(N));
    const txt = Shapes.text('4th', 'italic 400 460px "Instrument Serif", Georgia, serif', N);
    textAspect = txt.aspect;
    field.setShape(6, txt);
  } catch (err) {
    console.warn('Particles disabled:', err);
    field = null;
    document.body.classList.add('no-webgl');
  }

  // Smooth scrolling
  if (window.Lenis) {
    window.lenis = new window.Lenis({ autoRaf: false, anchors: true, allowNestedScroll: true, stopInertiaOnNavigate: true });
  }

  layout();
  requestAnimationFrame(frame);

  done = true;
  await counter;
  pre.setAttribute('data-dismissing', 'true');
  setTimeout(() => pre.remove(), 900);
  document.body.setAttribute('data-preloading', 'false');
  $('.scene').classList.add('is-ready');
  formStart = performance.now();
  $$('.hero .blur-anim').forEach((el) => el.classList.add('is-visible'));
  setTimeout(() => $$('.split, .blur-anim, .reveal').forEach((el) => { if (!el.classList.contains('is-visible')) io.observe(el); }), 250);

  let rt;
  const relayout = () => { clearTimeout(rt); rt = setTimeout(layout, 120); };
  addEventListener('resize', relayout);
  new ResizeObserver(relayout).observe($('main'));
}

boot();
