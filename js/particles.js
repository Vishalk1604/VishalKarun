// One morphing field. Only the two shapes in flight are bound to the GPU inputs.
const VERT = `
precision highp float;
attribute vec4 aFrom, aTo;
attribute vec4 aMeta; // random size, phase, random delay, rank
attribute vec4 aHorizon0, aHorizon1; // obstruction elevation at 45-degree intervals
uniform mat4 uProj;
uniform float uCamZ, uFrom, uTo, uT, uFracFrom, uFracTo, uJitFrom, uJitTo;
uniform vec4 uFromA, uFromB, uToA, uToB;
uniform float uTime, uForm, uDot, uPR, uTurb, uScroll;
uniform vec3 uLight, uColor;
uniform float uPortraitDot;
varying vec4 vInk;
varying vec2 vDisc;

vec3 turn(vec3 n, vec4 A, vec4 B) {
  float c = cos(B.x), s = sin(B.x);
  n = vec3(n.x, c * n.y - s * n.z, s * n.y + c * n.z);
  c = cos(A.w); s = sin(A.w);
  n = vec3(c * n.x + s * n.z, n.y, -s * n.x + c * n.z);
  c = cos(B.y); s = sin(B.y);
  return vec3(c * n.x - s * n.y, s * n.x + c * n.y, n.z);
}

// Mirror of pack() in shapes.js. The high bit is the eyeglass material.
vec4 unpackW(float w) {
  float lq = mod(w, 256.0);
  float r = floor(w / 256.0);
  vec2 xy = vec2(mod(r, 128.0), mod(floor(r / 128.0), 128.0)) / 63.5 - 1.0;
  float signZ = mod(floor(r / 16384.0), 2.0) > 0.5 ? -1.0 : 1.0;
  return vec4(xy, sqrt(max(1.0 - dot(xy, xy), 0.0)) * signZ, lq / 255.0);
}

vec3 place(vec3 xyz, vec4 A, vec4 B, float portrait) {
  // Centre the camera on the bust. Undo perspective at rest so the front
  // view registers with the original photograph even with substantial depth.
  xyz *= A.z;
  xyz.xy *= 1.0 - portrait * xyz.z / uCamZ;
  vec3 p = turn(xyz, A, B);
  p.xy += A.xy * (1.0 - portrait * p.z / uCamZ);
  return p;
}

// The horizon is stored in object space. Interpolate between the two nearest
// directions, wrapping the eighth sample back around to the first.
float visibility(vec3 L, vec4 A, vec4 B) {
  vec3 x = turn(vec3(1., 0., 0.), A, B);
  vec3 y = turn(vec3(0., 1., 0.), A, B);
  vec3 local = vec3(dot(L, x), dot(L, y), dot(L, cross(x, y)));
  float sector = mod(atan(local.y, local.x + 0.00001) * 1.27323954 + 8.0, 8.0);
  vec4 d = sector - vec4(0., 1., 2., 3.);
  vec4 d0 = abs(d), d1 = abs(d - 4.);
  vec4 w0 = max(1. - min(d0, 8. - d0), 0.);
  vec4 w1 = max(1. - min(d1, 8. - d1), 0.);
  float horizon = dot(aHorizon0, w0) + dot(aHorizon1, w1);
  return smoothstep(horizon - 0.13, horizon + 0.06, local.z);
}

void main() {
  float ph = aMeta.y, seed = aMeta.z;
  float tt = smoothstep(seed * 0.28, seed * 0.28 + 0.72, uT);
  float shown = mix(step(aMeta.w, uFracFrom), step(aMeta.w, uFracTo), tt);
  float src = 1.0 - step(0.5, uFrom), dst = 1.0 - step(0.5, uTo);
  float portrait = mix(src, dst, tt);
  vec4 a = aFrom, b = aTo;
  vec2 stray = vec2(cos(ph), sin(ph)) * sqrt(seed);
  a.xy += stray * uJitFrom;
  b.xy += stray * uJitTo;
  vec4 ua = unpackW(a.w), ub = unpackW(b.w);
  vec3 p = mix(place(a.xyz, uFromA, uFromB, src), place(b.xyz, uToA, uToB, dst), tt);
  vec3 n = normalize(mix(turn(ua.xyz, uFromA, uFromB), turn(ub.xyz, uToA, uToB), tt) + vec3(0., 0., 0.0001));
  float tone = mix(ua.w, ub.w, tt);
  float frame = mix(step(8388608.0, a.w), step(8388608.0, b.w), tt);
  vec3 local = src > 0.5 ? a.xyz : b.xyz;
  vec3 arc = vec3(sin(ph + uTime * 0.6), cos(ph * 2.0 + uTime * 0.5), sin(ph * 5.0));
  p += arc * sin(3.14159265 * tt) * uTurb * (0.35 + seed * 0.65);
  p += arc * (1.0 - portrait) * uScroll * 0.014;

  // A loose spiral resolves into the bust, with the face arriving first.
  float delay = (0.54 - local.y) * 0.13 + seed * 0.26;
  float flight = 1.0 - smoothstep(delay, delay + 0.56, uForm);
  float swirl = ph + flight * 2.45;
  vec3 origin = vec3(cos(swirl), sin(ph * 4.0), sin(swirl));
  p += flight * (0.55 + seed * 2.25) * origin;
  float lens = uCamZ / max(uCamZ - p.z, 0.001);
  gl_Position = uProj * vec4(p.xy, p.z - uCamZ, 1.0);

  // The point light follows the surface, with a tighter specular lobe on metal.
  vec3 toLight = uLight - p;
  float distance2 = max(dot(toLight, toLight), 0.0001);
  vec3 L = toLight * inversesqrt(distance2);
  vec3 eye = normalize(vec3(0., 0., uCamZ) - p);
  float diffuse = max(dot(n, L), 0.);
  float specular = pow(max(dot(n, normalize(L + eye)), 0.0), mix(28., 54., frame));
  float attenuation = 1.0 / (1.0 + distance2 * 1.45);
  float shade = 0.33 + attenuation * (diffuse * 2.25 + specular * 2.7);
  float opacity = (0.25 + 0.75 * tone) * shade * (0.63 + 0.46 * aMeta.x);
  float diameter = uDot * (0.7 + 0.55 * tone) * (0.62 + 0.74 * aMeta.x);
  if (portrait > 0.0) {
    float nv = dot(n, eye);
    float facing = smoothstep(-0.05, 0.27, nv);
    float head = smoothstep(-0.10, 0.06, local.y);
    // Ambient light comes from the open sky above the measured surface.
    float sky = mix(1.0, tone, portrait);
    vec3 overhead = vec3(-0.64, 0.70, 0.31);
    float key = max(0., dot(n, overhead));
    float sheen = pow(max(dot(n, normalize(overhead + eye)), 0.), 18.);
    float rim = pow(max(dot(n, vec3(0.82, 0.56, -0.11)), 0.), 4.);
    float bounce = pow(max(dot(n, vec3(0.57, 0.57, 0.59)), 0.), 6.);
    // A broad front fill keeps small changes in the face readable without
    // outlining individual features in sharp specular highlights.
    float fill = pow(max(dot(n, vec3(-0.24, 0.32, 0.9165)), 0.), 4.);
    float ambient = 0.10 + sky * (0.065 + 0.65 * key * key + 0.34 * sheen + 0.61 * rim + 0.44 * bounce);
    float softbox = head * (1.0 - smoothstep(0.27, 0.42, local.y));
    ambient += sky * (softbox * (0.045 + 0.43 * fill) - 0.16 * head * sheen);
    float shadow = visibility(L, src > 0.5 ? uFromA : uToA, src > 0.5 ? uFromB : uToB);
    float power = (0.08 + 0.92 * shadow) / (1.0 + 9.0 * distance2);
    float glint = specular * power;
    float value = ambient + 1.58 * diffuse * power + (1.6 - 0.85 * head) * glint;
    // The rims reflect the same light as the face. Along the arms both
    // exposure and the projected width decrease toward the ears.
    float front = clamp((local.z - 0.03) / 0.125, 0., 1.);
    float metal = (0.20 + 0.38 * sky + 0.16 * key + power * diffuse * 0.6 + 1.3 * glint) * front;
    value = mix(value, metal, frame);
    value *= facing * (1.0 - smoothstep(0.65, 0.81, -local.y));
    value *= 0.8 + 0.37 * aMeta.x;
    opacity = mix(opacity, value, portrait);
    float grain = (0.84 + 0.32 * aMeta.x) * (1.0 - 0.10 * head);
    grain *= 1.0 + 0.16 * sheen + 0.10 * rim;
    grain = mix(grain, 0.57 + 0.30 * front, frame) * (1.0 + 0.27 * glint);
    diameter = mix(diameter, uPortraitDot * grain, portrait);
  }

  float twinkle = 0.94 + 0.06 * sin(uTime * 1.4 + ph * 3.0);
  float fade = shown * mix(uFromB.z, uToB.z, tt) * (1.0 - flight);
  diameter *= uPR * mix(uFromB.w, uToB.w, tt) * lens;
  float radius = max(0.5, 0.5 * diameter);
  vDisc = vec2(radius, 2.0 * radius + 1.6);
  gl_PointSize = vDisc.y;
  vInk = vec4(uColor, opacity * twinkle * fade * min(diameter * diameter, 1.0));
}
`;

const FRAG = `
precision mediump float;
varying vec4 vInk;
varying vec2 vDisc;
void main() {
  float d = length(gl_PointCoord - 0.5) * vDisc.y;
  float alpha = clamp(vDisc.x - d + 0.5, 0.0, 1.0);
  gl_FragColor = vec4(vInk.rgb, min(1.0, alpha * vInk.a));
}
`;

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}

function perspective(fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0]);
}

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

export class ParticleField {
  constructor(canvas, { count, color = '#fffaf3', camZ = 4.6, fov = 30 }) {
    this.canvas = canvas;
    this.N = count;
    this.camZ = camZ;
    this.fov = (fov * Math.PI) / 180;
    const gl = canvas.getContext('webgl', { alpha: false, antialias: false, premultipliedAlpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL unavailable');
    this.gl = gl;

    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    this.prog = prog;

    this.u = {};
    for (const name of ['uProj', 'uCamZ', 'uFrom', 'uTo', 'uT', 'uFracFrom', 'uFracTo', 'uJitFrom', 'uJitTo', 'uFromA', 'uFromB', 'uToA', 'uToB', 'uTime', 'uForm', 'uDot', 'uPR', 'uTurb', 'uScroll', 'uLight', 'uColor', 'uPortraitDot']) {
      this.u[name] = gl.getUniformLocation(prog, name);
    }
    gl.uniform3fv(this.u.uColor, hex(color));
    gl.uniform1f(this.u.uCamZ, camZ);
    this.buffers = {};
    this.attributes = new Map();
    const meta = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      meta.set([Math.random(), Math.random() * Math.PI * 2, Math.random(), (i + 0.5) / count], i * 4);
    }
    this.setShape('meta', meta);
    this.bind('aMeta', 'meta');

    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.clearColor(29 / 255, 27 / 255, 30 / 255, 1);
    this.resize();
  }

  setShape(index, data, horizons) {
    const gl = this.gl;
    const buffer = this.buffers[index] ??= gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    if (horizons) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.horizons ??= gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, horizons, gl.STATIC_DRAW);
      for (let i = 0; i < 2; i++) {
        const loc = gl.getAttribLocation(this.prog, 'aHorizon' + i);
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 4, gl.UNSIGNED_BYTE, true, 8, i * 4);
      }
    }
  }

  bind(name, index) {
    const gl = this.gl;
    const previous = this.attributes.get(name);
    if (previous?.index === index) return;
    const loc = previous?.loc ?? gl.getAttribLocation(this.prog, name);
    this.attributes.set(name, { index, loc });
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers[index]);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, 0, 0);
  }

  /** Visible world height and width at z = 0. */
  get view() {
    const h = 2 * this.camZ * Math.tan(this.fov / 2);
    return { h, w: h * this.aspect, pxToWorld: h / this.height };
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.width = w;
    this.height = h;
    this.aspect = w / h;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    const gl = this.gl;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.uniformMatrix4fv(this.u.uProj, false, perspective(this.fov, this.aspect, 0.1, 100));
    gl.uniform1f(this.u.uPR, dpr);
    // dot diameter in CSS pixels: a fixed share of the viewport height, like print halftone
    gl.uniform1f(this.u.uDot, Math.min(2.1, Math.max(0.95, h * (this.N < 20000 ? 0.0015 : 0.00112))));
  }

  /** frame: { from, to, t, fracFrom, fracTo, fromXf: [A, B], toXf: [A, B], time, form, turb, scroll } */
  render(s) {
    const gl = this.gl, u = this.u;
    this.bind('aFrom', s.from);
    this.bind('aTo', s.to);
    gl.uniform1f(u.uPortraitDot, s.dot);
    gl.uniform1f(u.uFrom, s.from);
    gl.uniform1f(u.uTo, s.to);
    gl.uniform1f(u.uT, s.t);
    gl.uniform1f(u.uFracFrom, s.fracFrom ?? 1);
    gl.uniform1f(u.uFracTo, s.fracTo ?? 1);
    gl.uniform1f(u.uJitFrom, s.jitFrom || 0);
    gl.uniform1f(u.uJitTo, s.jitTo || 0);
    gl.uniform4fv(u.uFromA, s.fromXf[0]);
    gl.uniform4fv(u.uFromB, s.fromXf[1]);
    gl.uniform4fv(u.uToA, s.toXf[0]);
    gl.uniform4fv(u.uToB, s.toXf[1]);
    gl.uniform1f(u.uTime, s.time);
    gl.uniform1f(u.uForm, s.form);
    gl.uniform1f(u.uTurb, s.turb);
    gl.uniform1f(u.uScroll, s.scroll || 0);
    gl.uniform3fv(u.uLight, s.light || [0, 0, 1]);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.POINTS, 0, Math.ceil(this.N * Math.max(s.fracFrom, s.fracTo)));
  }
}
