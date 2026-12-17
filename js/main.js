import { PROJECTS } from './data.js';
import * as Shapes from './shapes.js';
import { ParticleField } from './particles.js';
import { initCursor } from './cursor.js';
import { glassify, lensFilter, lensSupported } from './glass.js';
import { portraitPose, followPointer, lightDepth } from './portrait.js';
import { initScrollbar } from './scrollbar.js';
import { initSnap } from './snap.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);
const pad2 = (n) => String(n).padStart(2, '0');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = matchMedia('(pointer: coarse)').matches;
const isPortrait = () => innerWidth <= innerHeight;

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
  if (!el.hasAttribute('aria-label')) {
    const text = [...el.childNodes].map((n) => n.textContent.trim()).filter(Boolean).join(' ');
    el.setAttribute('aria-label', text.replace(/\s+/g, ' '));
  }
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
const email = $('.contact__email');
splitChars(email, 'ch');
if (!reduced) {
  const letters = $$('.ch', email);
  let wave = [];
  function ripple(x) {
    const centers = letters.map(letter => {
      const rect = letter.getBoundingClientRect();
      return rect.left + rect.width / 2;
    });
    const origin = x ?? (centers[0] + centers.at(-1)) / 2;
    const durationPerPixel = 530 / email.offsetWidth;
    wave.forEach(animation => animation.cancel());
    wave = letters.map((letter, i) => letter.animate([
      { transform: 'translateY(0)' },
      { transform: 'translateY(-.16em)', offset: .32 },
      { transform: 'translateY(.045em)', offset: .65 },
      { transform: 'translateY(0)' }
    ], {
      duration: 640, easing: 'ease-in-out',
      delay: durationPerPixel * Math.abs(centers[i] - origin)
    }));
  }
  email.addEventListener('pointerenter', e => {
    if (e.pointerType !== 'touch') ripple(e.clientX);
  });
  email.addEventListener('focus', () => { if (email.matches(':focus-visible')) ripple(); });
}
$$('main section').forEach((sec) => $$('.reveal', sec).forEach((el, i) => el.style.setProperty('--anim-delay', `${0.12 + i * 0.09}s`)));

/* A hairline across the top of each section. */
$$('[data-rule]').forEach((sec) => {
  const rule = document.createElement('div');
  rule.className = 'rule';
  rule.setAttribute('aria-hidden', 'true');
  sec.prepend(rule);
});

/* ---------------------------------------------------------------- project covers */
function rng(seed) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
}

const dot = (x, y, r, o, cls = 'd') => `<circle class="${cls}" cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${r}" fill-opacity="${o.toFixed(2)}"/>`;

/** Dot-drawn illustrations: the same visual language as the particle field. */
function motif(kind, seed) {
  const r = rng(seed);
  let s = '';
  if (kind === 'rings') {
    // concentric scan rings around a stippled nugget
    const cx = 50, cy = 52;
    for (let k = 0; k < 7; k++) {
      const rad = 10 + k * 6.2;
      const n = Math.round((Math.PI * 2 * rad) / 3);
      const hot = k === 3;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + k * 0.3;
        s += dot(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad, hot ? 0.75 : 0.55, hot ? 1 : 0.75 - k * 0.08, hot ? 'a' : 'd');
      }
    }
    for (let y = -6; y <= 6; y += 2) {
      for (let x = -7; x <= 7; x += 2) {
        const xx = x + (y % 4 ? 1 : 0);
        if (Math.abs(xx) * 0.75 + Math.abs(y) < 7) s += dot(cx + xx, cy + y, 0.7, 0.9, 'a');
      }
    }
  } else if (kind === 'grid') {
    // a grid of images, each a 4x4 dot matrix; a few are picked out as classified
    const picks = new Set([1, 6, 11, 12]);
    for (let ty = 0; ty < 4; ty++) {
      for (let tx = 0; tx < 4; tx++) {
        const id = ty * 4 + tx;
        const ox = 12 + tx * 20, oy = 12 + ty * 20;
        const on = picks.has(id);
        for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
          s += dot(ox + x * 4, oy + y * 4, on ? 0.75 : 0.6, on ? 1 : 0.25 + r() * 0.25, on ? 'a' : 'd');
        }
      }
    }
  } else if (kind === 'graph') {
    // a dotted network; one ring of linked nodes is flagged
    const nodes = Array.from({ length: 22 }, () => [10 + r() * 82, 10 + r() * 80]);
    const ring = [[58, 34], [72, 44], [68, 60], [52, 62], [46, 46]];
    const line = (a, b, cls, o) => {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const n = Math.floor(len / 2.4);
      for (let i = 1; i < n; i++) {
        const t = i / n;
        s += dot(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 0.35, o, cls);
      }
    };
    nodes.forEach((a, i) => nodes.slice(i + 1).forEach((b) => { if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 22) line(a, b, 'd', 0.35); }));
    ring.forEach((a, i) => line(a, ring[(i + 1) % ring.length], 'w', 0.9));
    nodes.forEach((n) => { s += dot(n[0], n[1], 1.3, 0.85, 'a'); });
    ring.forEach((n) => { s += dot(n[0], n[1], 1.8, 1, 'w'); });
  } else if (kind === 'contours') {
    // topographic contours, with the drivable trail picked out
    for (let k = 0; k < 13; k++) {
      const base = 12 + k * 6.4, amp = 2.5 + r() * 3, ph = r() * 6;
      for (let x = 4; x <= 96; x += 2.6) {
        const y = base + Math.sin(x * 0.06 + ph) * amp + Math.sin(x * 0.15 + k) * 1.2;
        const trail = Math.abs(x - (50 + Math.sin(y * 0.09) * 14)) < 7;
        s += dot(x, y, trail ? 0.7 : 0.5, trail ? 1 : k % 4 === 0 ? 0.7 : 0.32, trail ? 'a' : 'd');
      }
    }
  }
  return `<svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${s}</svg>`;
}

// one small line icon per project, drawn in the card's own colour
const ICONS = {
  cairn: '<ellipse cx="8" cy="13" rx="4.4" ry="1.7"/><ellipse cx="8" cy="9.7" rx="3.2" ry="1.4"/><ellipse cx="8" cy="6.8" rx="2.1" ry="1.1"/><ellipse cx="8" cy="4.4" rx="1.1" ry=".8"/>',
  gem: '<path d="M4 6l2-3h4l2 3-4 7.5z"/><path d="M4 6h8M6 3l2 3 2-3M8 6v7.5"/>',
  eye: '<path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z"/><circle cx="8" cy="8" r="2.1"/>',
  pulse: '<path d="M1.5 8.5h3l1.6-4 2.6 7.5 1.8-5 1 1.5h3"/>',
  sunrise: '<path d="M1.8 12.2h12.4M4.3 12.2a3.7 3.7 0 0 1 7.4 0M8 4v1.8M3.4 6.4l1.2 1.2M12.6 6.4l-1.2 1.2"/>',
  shield: '<path d="M8 1.8l5 1.9v3.9c0 3.1-2.1 5.6-5 6.6-2.9-1-5-3.5-5-6.6V3.7z"/><path d="M5.8 8.1l1.6 1.6 2.9-3.1"/>',
  trail: '<path d="M1.5 13.2l4.4-7 3 4.6 2-3.1 3.6 5.5z"/><path d="M6.6 13.2c1-1.4 2.4-1.8 3.8-2.9" stroke-dasharray="1 1.5"/>',
};

function cover(p) {
  const c = p.cover;
  let visual = '';
  if (c.type === 'browser') {
    visual = `<div class="frame frame--browser"><div class="frame__bar"><i></i><i></i><i></i><span>${esc(c.url || '')}</span></div><img src="${c.src}" alt="${esc(p.title)} website" loading="lazy" decoding="async"></div>`;
  } else if (c.type === 'phone') {
    visual = `<div class="frame frame--phone"><img src="${c.src}" alt="${esc(p.title)} on a phone" loading="lazy" decoding="async"></div>`;
  } else {
    visual = motif(c.motif, p.id.length * 97 + 13);
  }
  const [gx, gy] = c.glow || [75, 40];
  const icon = ICONS[c.icon] ? `<svg class="cover__icon" viewBox="0 0 16 16" aria-hidden="true">${ICONS[c.icon]}</svg>` : '';
  return `
    <div class="cover" style="--accent:${c.accent || 'var(--fg)'};--gx:${gx}%;--gy:${gy}%;--tilt:${c.tilt || 0}deg">
      <div class="cover__top label"><span>${icon}${esc(p.kind)}</span><span>${esc(p.year)}</span></div>
      <div class="cover__visual">${visual}</div>
      <div class="cover__metric"><span class="num">${esc(c.metric || p.stats[0][0])}</span><span class="label">${esc(c.metricLabel || p.stats[0][1])}</span></div>
    </div>`;
}

const track = $('.work__track');
track.innerHTML = PROJECTS.map((p, i) => `
  <div role="listitem">
    <button class="tile" type="button" data-id="${p.id}" aria-label="${esc(p.title)}: ${esc(p.tagline)} Open details">
      <div class="tile__media">${cover(p)}</div>
      <div class="tile__caption">
        <span class="lead"><span class="tile__index">${pad2(i + 1)}</span>${esc(p.title)}</span>
        <span class="label muted tile__more">View project →</span>
      </div>
      <span class="tile__tagline body">${esc(p.tagline)}</span>
    </button>
  </div>`).join('');
$('.work__nav .muted').textContent = ` / ${pad2(PROJECTS.length)}`;

/* ---------------------------------------------------------------- project details */
const caseEl = $('.case');
const caseBody = $('.case__body');
const panel = $('.case__panel');
const backdrop = $('.case__backdrop');
let lastFocus = null;
let lockedAt = 0;
let closingCase = false;
let layoutPending = false;

function openCase(tile) {
  const i = PROJECTS.findIndex((x) => x.id === tile.dataset.id);
  const p = PROJECTS[i];
  if (!p || !caseEl.hidden) return;
  lastFocus = tile;
  lockedAt = window.scrollY;
  // Lock the document, keeping the viewport as the sticky reel's scroll container.
  document.documentElement.classList.add('case-open');
  window.lenis?.stop();
  $('#main').inert = topbar.inert = true;
  caseBody.innerHTML = `
    <p class="kicker is-visible"><span>${pad2(i + 1)}</span>${esc(p.kind)} · ${esc(p.year)}</p>
    <div class="stack stack--tight">
      <h2 class="case__title" id="case-title">${esc(p.title)}</h2>
      <p class="case__tagline">${esc(p.tagline)}</p>
    </div>
    <div class="case__media">${cover(p)}</div>
    <p class="body">${esc(p.summary)}</p>
    <div class="stats" style="--n:${p.stats.length}">${p.stats.map(([n, l]) => `<div><span class="num">${esc(n)}</span><span class="label muted">${esc(l)}</span></div>`).join('')}</div>
    <div class="stack stack--tight"><p class="label muted">What I built</p><ul class="ticks body">${p.bullets.map((b) => `<li>${esc(b)}</li>`).join('')}</ul></div>
    <div class="stack stack--tight"><p class="label muted">Built with${p.role ? ` · ${esc(p.role)}` : ''}</p><ul class="chips">${p.stack.map((s) => `<li>${esc(s)}</li>`).join('')}</ul></div>
    ${p.links.length ? `<div class="case__links">${p.links.map(([l, u]) => `<a class="pill body" href="${u}" target="_blank" rel="noopener">${esc(l)} ↗</a>`).join('')}</div>` : ''}`;
  caseEl.hidden = false;
  panel.scrollTop = 0;
  panel.getBoundingClientRect(); // establish the off-screen position before the transition
  caseEl.setAttribute('data-open', 'true');
  $('.case__close').focus({ preventScroll: true });
}

async function closeCase() {
  if (caseEl.hidden || closingCase) return;
  closingCase = true;
  caseEl.removeAttribute('data-open');
  const transitions = [...panel.getAnimations(), ...backdrop.getAnimations()];
  await Promise.allSettled(transitions.map(transition => transition.finished));
  $('#main').inert = topbar.inert = false;
  lastFocus?.focus({ preventScroll: true });
  if (window.scrollY !== lockedAt) window.scrollTo({ top: lockedAt, behavior: 'instant' });
  window.lenis?.start();
  document.documentElement.classList.remove('case-open');
  caseEl.hidden = true;
  closingCase = false;
  if (layoutPending) layout();
}

track.addEventListener('click', (e) => {
  const tile = e.target.closest('.tile');
  if (tile) openCase(tile);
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
const pointer = initCursor($('.cursor'), reduced);

/* ---------------------------------------------------------------- glass */
if (lensSupported) {
  document.documentElement.classList.add('has-lens');
  // the cursor lens is always 40px, its hover size
  $('.cursor').style.setProperty('--lens', lensFilter('lens-cursor', 40, 40, {
    radius: 20, bevel: 16, strength: 18, reflectiveRim: true
  }));
}
glassify($('.resume'), 'lens-resume', (w, h) => ({ radius: h / 2, bevel: h * 0.45, strength: 14 }));
const menu = $('.menu');
function toggleMenu(open) {
  menu.setAttribute('aria-expanded', open);
  $('.topbar').classList.toggle('expanded', open);
}
menu.addEventListener('click', () => toggleMenu(menu.getAttribute('aria-expanded') !== 'true'));
document.addEventListener('click', e => { if (!menu.contains(e.target)) toggleMenu(false); });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
    toggleMenu(false);
    menu.focus();
  }
});

// Park the light above the left cheek until a pointing device is present.
const light = { x: -0.48, y: 0.78, z: 1.08 };
const turn = { yaw: 0, pitch: 0 };
let portraitPoints;
let lastFrame = 0;
let elapsed = 0;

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
// shape slots in the particle field
const SHAPE_OF = { hero: 0, statement: 0, globe: 1, india: 2, experience: 3, approach: 4, work: 5, recognition: 6, contact: 7 };
// how many dots each section shows (a shape name means "what the build tool relaxed for it"),
// so small shapes are not overcrowded and every section reads at the same density
const DOTS = { hero: 'portrait', statement: 'portrait', globe: 14000, india: 'india', experience: 'ship', approach: 7000, work: 4500, recognition: 'fourth', contact: 2600 };
// how far each dot may stray from its stippled spot (shape units, about 45% of the dot spacing),
// enough to look hand-scattered without fraying any outline
const JITTER = { hero: 0, statement: 0, globe: 0.006, india: 0.0027, experience: 0.0021, approach: 0.0035, work: 0.0045, recognition: 0.0058, contact: 0.0025 };
const fracFor = (name) => {
  const v = DOTS[name];
  const n = typeof v === 'string' ? meta[v]?.visible ?? 28000 : v;
  return field ? Math.min(1, n / field.N) : 1;
};
let meta = { portrait: {}, india: { aspect: 0.9, bhopal: [0, 0] }, fourth: { aspect: 1.48 } };
let outlineC = [0, 0];
let stops = [];
let field = null;
let view = { w: 4, h: 2.5, pxToWorld: 0.003 };
// on phones these sections are taller than the screen, so their shape sits at the top and
// scrolls away with the text instead of staying pinned behind it
const FLOW = new Set(['statement', 'experience', 'approach', 'recognition']);

/** Where each section puts its shape: A = [x, y, scale, rotY], B = [rotX, rotZ, alpha, size]. */
function xfFor(name, t, P, drift = 0) {
  const { w, h } = view;
  const A = [0, drift, 1, 0];
  const B = [0, 0, 1, 1];
  switch (name) {
    case 'hero':
    case 'statement':
      return portraitPose(name, view, P, t, drift, turn);
    case 'globe':
      A[2] = Math.min(h * 0.72, w * 0.82);
      A[3] = t * 0.22;
      B[0] = 0.28;
      break;
    case 'india':
      A[1] = P ? h * 0.04 : -h * 0.01;
      A[2] = Math.min(h * 0.84, (w * 0.92) / meta.india.aspect);
      break;
    case 'experience':
      if (P) { A[1] += h * 0.3; A[2] = w * 0.98; A[3] = -0.12; }
      else { A[0] = w * 0.23; A[2] = Math.min(w * 0.44, h * 1.5); A[3] = -0.2 + Math.sin(t * 0.35) * 0.06; B[0] = 0.06; }
      B[3] = 1.45;
      break;
    case 'approach':
      if (P) { A[1] += h * 0.31; A[2] = w * 1.35; B[1] = 0.32; }
      else { A[0] = -w * 0.25; A[2] = h * 1.4; B[1] = 1.12; }
      B[0] = t * 0.35;
      break;
    case 'work':
      A[1] = P ? 0 : h * 0.03;
      A[2] = P ? w * 1.7 : w * 1.05;
      B[0] = t * 0.22;
      B[1] = 0.1;
      B[2] = P ? 0.35 : 0.5;
      break;
    case 'recognition':
      if (P) { A[1] += h * 0.31; A[2] = Math.min(h * 0.2, (w * 0.62) / meta.fourth.aspect); }
      else { A[0] = w * 0.27; A[2] = Math.min(h * 0.52, (w * 0.34) / meta.fourth.aspect); }
      A[3] = Math.sin(t * 0.5) * 0.2;
      B[3] = 1.5;
      break;
    case 'contact':
      A[0] = outlineC[0];
      A[1] = outlineC[1];
      break;
  }
  return [new Float32Array(A), new Float32Array(B)];
}

const workSec = $('.work');
const closing = $('.work__closing');
const workCount = $('.work-count');
const previous = $('.work__nav .prev');
const next = $('.work__nav .next');
const tiles = $$('.tile', track);
let currentProject = 0;
let work = { top: 0, h: 1, startX: 0, endX: 0, centers: [] };

function showProject(index, immediate = false) {
  const top = work.positions?.[index];
  if (top == null || !caseEl.hidden) return;
  if (window.lenis) window.lenis.scrollTo(top, { immediate, duration: 0.95, easing: smooth });
  else window.scrollTo({ top, behavior: 'instant' });
}
previous.addEventListener('click', () => showProject(Math.max(0, currentProject - 1)));
next.addEventListener('click', () => showProject(currentProject + 1));
let keyboardFocus = false;
addEventListener('keydown', e => { keyboardFocus = ['Tab', 'ArrowLeft', 'ArrowRight'].includes(e.key); });
addEventListener('pointerdown', () => { keyboardFocus = false; }, { passive: true });
tiles.forEach((tile, index) => {
  // Tab navigation should always reveal the focused card in the clipped reel.
  tile.addEventListener('focus', () => {
    if (keyboardFocus && caseEl.hidden) showProject(index, true);
  });
  tile.addEventListener('keydown', e => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    keyboardFocus = true;
    tiles[index + (e.key === 'ArrowLeft' ? -1 : 1)]?.focus({ preventScroll: true });
  });
});

function layoutWork() {
  const vw = innerWidth, vh = innerHeight;
  const trackW = track.scrollWidth;
  const startX = (vw - track.firstElementChild.offsetWidth) * 0.5;
  const endX = -trackW - vw * 0.02;
  workSec.style.height = `${Math.round((startX - endX) / 0.86 + vh)}px`;
  work = { startX, endX, centers: $$('[role="listitem"]', track).map((li) => li.offsetLeft + li.offsetWidth / 2) };
}

const toWorld = (px, py) => [(px - innerWidth / 2) * view.pxToWorld, -(py - innerHeight / 2) * view.pxToWorld];
const toScreen = (wx, wy) => [innerWidth / 2 + wx / view.pxToWorld, innerHeight / 2 - wy / view.pxToWorld];

function layout() {
  if (!caseEl.hidden) { layoutPending = true; return; }
  layoutPending = false;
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
  const span = Math.max(work.h - vh, 1);
  work.positions = work.centers.map(c => {
    const prog = (work.startX + c - innerWidth / 2) / (work.startX - work.endX);
    return work.top + clamp(prog) * 0.86 * span;
  });
  currentProject = -1;
  lastReelProgress = -1;
  lastRender = null;

  // resting points for snap scrolling (wide screens only; on phones the text runs longer than
  // the screen, so the page scrolls freely)
  snapPoints = [];
  if (!P) {
    const at = Object.fromEntries(stops.map((st) => [st.name, st]));
    const mid = (st) => (st.y0 + Math.min(st.y1, maxScroll)) / 2;
    snapPoints.push(0, at.statement.top, mid(at.globe), mid(at.india), at.experience.top, at.approach.top);
    // each project card centred in the reel, then the closing line
    snapPoints.push(...work.positions, work.top + 0.94 * span);
    snapPoints.push(at.recognition.top + Math.max(0, at.recognition.h - vh) / 2, maxScroll);
  }

  // frame of dots around the email, as seen when the page is scrolled to the end
  const contact = stops[stops.length - 1];
  const er = email.getBoundingClientRect();
  const holdScroll = Math.min(maxScroll, contact.top);
  outlineC = toWorld(er.left + er.width / 2, er.top + scrollY - holdScroll + er.height / 2);
  if (field) {
    // keep the frame inside the screen on narrow phones
    // room on each side: the screen edge on the right, the photo (or the screen edge) on the left
    const pr = $('.contact__photo')?.getBoundingClientRect();
    const besidePhoto = pr && pr.right < er.left;
    const roomLeft = er.left - (besidePhoto ? pr.right + 18 : 14);
    const roomRight = innerWidth - er.right - 14;
    const padX = Math.max(10, Math.min(Math.max(er.width * 0.08, 40), roomLeft, roomRight));
    // on phones the photo sits above the email: keep the frame clear of it
    const above = pr && !besidePhoto && pr.bottom < er.top ? er.top - pr.bottom - 16 : Infinity;
    const padY = Math.max(16, Math.min(Math.max(er.height * 1.6, 72), above));
    field.setShape(7, Shapes.outline(field.N, (er.width + padX * 2) * view.pxToWorld, (er.height + padY * 2) * view.pxToWorld));
  }

  // the Bhopal marker and the globe's ring of words follow the dot layout
  const [I] = xfFor('india', 0, P);
  const [bx, by] = meta.india.bhopal;
  const [mx, my] = toScreen(bx * I[2] + I[0], by * I[2] + I[1]);
  const pin = $('.pin--india');
  pin.style.setProperty('--mx', `${mx}px`);
  pin.style.setProperty('--my', `${my}px`);
  const [G] = xfFor('globe', 0, P);
  $('.pin--globe').style.setProperty('--ring-size', `${((G[2] / view.pxToWorld / 2) * 1.14) / 0.38}px`);
  window.lenis?.resize();
  updateScrollbar?.();
}
let updateScrollbar = null;
let snapPoints = [];

/* ---------------------------------------------------------------- frame loop */
const pins = $$('[data-pin]');
const hero = $('.hero');
const approach = $('.approach');
const topbar = $('.topbar');
const vCache = new Map();
let lastScroll = 0;
let formStart = null;
let form = reduced ? 1 : 0;
let scrollTurb = 0;
let lastRender = null;
let lastReelProgress = -1;

function moveReel(progress) {
  if (progress === lastReelProgress) return;
  lastReelProgress = progress;
  const x = lerp(work.startX, work.endX, clamp(progress / 0.86));
  track.style.transform = `translate3d(${x.toFixed(1)}px, 0, 0)`;
  closing.dataset.active = progress > 0.87;
  let nearest = 0, distance = Infinity;
  work.centers.forEach((c, i) => {
    const d = Math.abs(x + c - innerWidth / 2);
    const proximity = smooth(clamp(1 - d / (work.centers[1] - work.centers[0] || innerWidth)));
    const card = tiles[i].parentElement;
    const value = proximity.toFixed(3);
    if (card.style.getPropertyValue('--proximity') !== value) card.style.setProperty('--proximity', value);
    if (d < distance) { distance = d; nearest = i; }
  });
  if (progress > 0.83) nearest = tiles.length;
  if (nearest === currentProject) return;
  currentProject = nearest;
  workCount.textContent = pad2(Math.min(nearest + 1, tiles.length));
  previous.disabled = nearest === 0;
  next.disabled = nearest >= tiles.length - 1;
  tiles.forEach((el, i) => el.classList.toggle('current', i === nearest));
}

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
  if (!caseEl.hidden) {
    lastFrame = now;
    requestAnimationFrame(frame);
    return;
  }
  window.lenis?.raf(now);
  const s = window.lenis ? window.lenis.scroll : scrollY;
  const dt = Math.min(0.065, (now - lastFrame) / 1000);
  lastFrame = now;
  const P = isPortrait();
  const t = reduced ? 0 : (elapsed += dt);
  if (!reduced) followPointer(turn, pointer, dt);
  if (reduced && lastRender?.s === s && lastRender.x === pointer.x &&
      lastRender.y === pointer.y && lastRender.active === pointer.active) {
    requestAnimationFrame(frame);
    return;
  }
  lastRender = reduced ? { s, ...pointer } : null;

  // scroll speed roughens the dots a little, then they settle
  scrollTurb = lerp(scrollTurb, clamp(Math.abs(window.lenis?.velocity || 0) / 45), 0.08);

  if (stops.length) {
    const st = stateAt(s);
    const A = stops[st.a], B = stops[st.b];

    const vis = {};
    if (st.a === st.b) vis[A.name] = 1;
    else {
      vis[A.name] = 1 - smooth(clamp(st.t / 0.45));
      vis[B.name] = smooth(clamp((st.t - 0.55) / 0.45));
    }
    for (const el of pins) setV(el, vis[el.dataset.pin] || 0);
    setV(hero, reduced ? 1 : 1 - smooth(clamp(s / (innerHeight * 0.62))));
    setV(approach, P ? 1 : vis.approach || 0);

    // horizontal project reel
    moveReel(clamp((s - work.top) / Math.max(work.h - innerHeight, 1)));

    if (field) {
      if (form < 1) form = reduced || s > 10 ? 1 : clamp((now - formStart) / 2350);
      const from = SHAPE_OF[A.name], to = SHAPE_OF[B.name];
      const drift = (stop) => (P && FLOW.has(stop.name) && s > stop.y0 ? (s - stop.y0) * view.pxToWorld : 0);
      let start = xfFor(A.name, t, P, drift(A));
      let end = xfFor(B.name, t, P, drift(B));
      // Orbit a single rigid model into About. Mixing the projected dots
      // would flatten the face during this move.
      if (from === 0 && to === 0) {
        const blend = smooth(st.t);
        if (A !== B) start = start.map((v, i) => v.map((x, j) => lerp(x, end[i][j], blend)));
        end = start;
      }
      // Move the lamp along the view ray as the surface recedes. The lamp
      // stays projected onto the white dot even as its depth changes.
      const [lx, ly] = toWorld(pointer.x, pointer.y);
      const portraitWeight = from === 0 ? (to === 0 ? 1 : 1 - smooth(st.t)) : 0;
      const z = !pointer.active ? 1.08 : portraitWeight
        ? lerp(0.99, lightDepth(portraitPoints, start, lx, ly), portraitWeight) : 0.99;
      light.z = lerp(light.z, z, reduced ? 1 : 1 - Math.exp(-18 * dt));
      const projection = 1 - light.z / 4.6;
      const k = reduced || pointer.active ? 1 : 1 - Math.exp(-6 * dt);
      light.x = lerp(light.x, pointer.active ? lx * projection : -0.48, k);
      light.y = lerp(light.y, pointer.active ? ly * projection : 0.78, k);
      const size = from === 0 ? start[0][2] : end[0][2];
      const dot = size / view.pxToWorld * (field.N < 20000 ? 0.00305 : 0.00194);
      field.render({
        from, to, t: from === to ? 0 : st.t, dot,
        fracFrom: fracFor(A.name),
        fracTo: fracFor(B.name),
        jitFrom: JITTER[A.name],
        jitTo: JITTER[B.name],
        fromXf: start, toXf: end,
        time: t,
        form,
        turb: reduced || from === to ? 0 : 0.3,
        scroll: reduced ? 0 : scrollTurb,
        light: [light.x, light.y, light.z],
      });
    }
  }

  // the top bar hides on the way down and returns on the way up
  if (Math.abs(s - lastScroll) > 3 && !topbar.classList.contains('expanded')) {
    topbar.setAttribute('data-hidden', s > lastScroll && s > innerHeight * 0.6 ? 'true' : 'false');
    lastScroll = s;
  }

  requestAnimationFrame(frame);
}

/* ---------------------------------------------------------------- boot */
async function boot() {
  const small = coarse || Math.min(innerWidth, innerHeight) < 600;
  try {
    const manifest = await fetch('assets/data/shapes.json').then(r => r.json());
    meta = manifest.shapes;
    const canvas = $('#particles');
    try {
      field = new ParticleField(canvas, { count: small ? meta.portrait.tier1 : meta.portrait.visible });
    } catch (err) {
      // If shader compilation failed the old element is already bound to WebGL.
      const { CanvasField } = await import('./canvas-field.js');
      const replacement = canvas.cloneNode(false);
      canvas.replaceWith(replacement);
      field = new CanvasField(replacement, meta.portrait.tier1);
      console.info('Using the software point renderer.', err.message);
    }
    const N = field.N;
    const [portrait, india, ship, fourth] = await Promise.all(
      ['portrait', 'india', 'ship', 'fourth'].map(n => Shapes.loadShape(`assets/data/${meta[n].file}`, N))
    );
    view = field.view;
    portraitPoints = portrait.points;
    field.setShape(0, portrait.points, portrait.horizons);
    field.setShape(1, Shapes.globe(N, Math.min(N, DOTS.globe)));
    field.setShape(2, india);
    field.setShape(3, ship);
    field.setShape(4, Shapes.helix(N));
    field.setShape(5, Shapes.coil(N));
    field.setShape(6, fourth);
  } catch (err) {
    console.warn('Dot field disabled:', err);
    field = null;
    document.body.classList.add('no-webgl');
  }

  if (window.Lenis && !reduced) {
    window.lenis = new window.Lenis({ autoRaf: false, anchors: true, allowNestedScroll: true, stopInertiaOnNavigate: true });
    updateScrollbar = initScrollbar(window.lenis) || null;
    if (!coarse) initSnap(window.lenis, () => snapPoints);
  }

  layout();
  formStart = performance.now();
  $$('.hero .blur-anim').forEach(el => el.classList.add('is-visible'));
  $('.scene').classList.add('is-ready');
  requestAnimationFrame(frame);

  let rt;
  const relayout = () => { clearTimeout(rt); rt = setTimeout(layout, 100); };
  addEventListener('resize', relayout);
  document.fonts.ready.then(relayout);
  new ResizeObserver(relayout).observe($('main'));
}

$$('.split, .blur-anim, .reveal, .rule, .boxed').forEach(el => {
  if (!el.closest('.hero') && !el.classList.contains('is-visible')) io.observe(el);
});
boot();
