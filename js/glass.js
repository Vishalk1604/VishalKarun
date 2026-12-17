// Glass lenses: an SVG displacement map, built for an element's exact size, bends whatever is behind
// it near the rim like the curved edge of a glass pill. Used through `backdrop-filter: url(#id)`,
// which only Chromium renders; other browsers keep the frosted blur and highlights from the CSS.

export const lensSupported = /Chrome\//.test(navigator.userAgent) && !/Firefox\//.test(navigator.userAgent);

let defs = null;
function svgDefs() {
  if (defs) return defs;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;pointer-events:none';
  defs = document.createElementNS(svg.namespaceURI, 'defs');
  svg.append(defs);
  document.body.append(svg);
  return defs;
}

/** Displacement map for a rounded rectangle: red = x shift, green = y shift, 128 = none. */
function lensMap(w, h, radius, bevel, reflectiveRim) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(w, h);
  const hx = w / 2, hy = h / 2, r = Math.min(radius, hx, hy);
  // signed distance to the rounded rectangle's edge (negative inside)
  const sdf = (x, y) => {
    const qx = Math.abs(x) - (hx - r), qy = Math.abs(y) - (hy - r);
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
  };
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const x = i + 0.5 - hx, y = j + 0.5 - hy;
      const d = sdf(x, y);
      let dx = 0, dy = 0;
      if (d < 0) {
        // outward normal from the distance field's gradient
        let nx = sdf(x + 0.5, y) - sdf(x - 0.5, y);
        let ny = sdf(x, y + 0.5) - sdf(x, y - 0.5);
        const len = Math.hypot(nx, ny) || 1;
        nx /= len; ny /= len;
        // strongest bend right at the rim, easing to none across the bevel
        const t = Math.max(0, 1 + d / bevel);
        const bend = t * t * (3 - 2 * t);
        // The cursor's clear centre magnifies gently. The last few pixels
        // sample the page in reverse radial order for a live rim reflection.
        const k = reflectiveRim ? 0.19 * bend + 0.78 * Math.max(0, 1 + d / 2.7) ** 2 : bend;
        // sample from further inside: the edge looks magnified and wrapped, like real glass
        dx = -nx * k;
        dy = -ny * k;
      }
      const o = (j * w + i) * 4;
      img.data[o] = 128 + dx * 127;
      img.data[o + 1] = 128 + dy * 127;
      img.data[o + 2] = 128;
      img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c.toDataURL();
}

/** Create or update the lens filter `id` for a w x h box. Returns the CSS url() reference. */
export function lensFilter(id, w, h, { radius = h / 2, bevel = Math.min(w, h) * 0.32, strength = 14, reflectiveRim = false } = {}) {
  w = Math.max(2, Math.round(w));
  h = Math.max(2, Math.round(h));
  const ns = 'http://www.w3.org/2000/svg';
  const root = svgDefs();
  let f = root.querySelector(`#${id}`);
  if (!f) {
    f = document.createElementNS(ns, 'filter');
    f.id = id;
    f.setAttribute('color-interpolation-filters', 'sRGB');
    f.setAttribute('x', '0');
    f.setAttribute('y', '0');
    f.setAttribute('width', '100%');
    f.setAttribute('height', '100%');
    f.innerHTML = '<feImage result="map" x="0" y="0" preserveAspectRatio="none"/><feDisplacementMap in="SourceGraphic" in2="map" xChannelSelector="R" yChannelSelector="G"/>';
    root.append(f);
  }
  const img = f.querySelector('feImage');
  img.setAttribute('width', w);
  img.setAttribute('height', h);
  img.setAttribute('href', lensMap(w, h, radius, bevel, reflectiveRim));
  f.querySelector('feDisplacementMap').setAttribute('scale', strength);
  return `url(#${id})`;
}

/** Give an element a lens that follows its size. */
export function glassify(el, id, options = {}) {
  if (!el || !lensSupported) return;
  document.documentElement.classList.add('has-lens');
  let last = '';
  const update = () => {
    const w = el.offsetWidth, h = el.offsetHeight;
    const key = `${w}x${h}`;
    if (!w || !h || key === last) return;
    last = key;
    el.style.setProperty('--lens', lensFilter(id, w, h, typeof options === 'function' ? options(w, h) : options));
  };
  update();
  new ResizeObserver(update).observe(el);
}
