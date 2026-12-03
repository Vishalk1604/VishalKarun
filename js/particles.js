// A single dot field that morphs between shapes. Raw WebGL, no libraries.
// Every dot is drawn as an analytically antialiased disc of the same size, so the field stays
// crisp at any resolution: tone comes from how densely the dots are packed, not from blur.

const SHAPES = 8; // must match shapeAt() below

const VERT = `
precision highp float;
attribute vec4 aS0; attribute vec4 aS1; attribute vec4 aS2; attribute vec4 aS3;
attribute vec4 aS4; attribute vec4 aS5; attribute vec4 aS6; attribute vec4 aS7;
attribute vec4 aOrigin; // xyz scatter position, w = formation delay
attribute vec4 aMeta;   // size jitter, phase, random, rank (index / count)

uniform mat4 uProj;
uniform float uCamZ;
uniform float uFrom, uTo, uT;
uniform float uFracFrom, uFracTo; // share of dots each shape shows; the rest fade out
uniform float uJitFrom, uJitTo;   // how far each dot may stray from its stippled spot, in shape units
uniform vec4 uFromA, uFromB, uToA, uToB; // A: x, y, scale, rotY   B: rotX, rotZ, alpha, size
uniform float uTime, uForm, uDot, uPR, uTurb, uScroll;
uniform vec3 uLight;      // the light's position in the scene (it follows the cursor)
uniform float uLightOn;   // 0: flat, unlit look; 1: fully lit

varying float vAlpha;
varying float vRadius; // disc radius in device pixels
varying float vSprite; // point sprite size in device pixels

vec4 shapeAt(float i) {
  if (i < 0.5) return aS0;
  if (i < 1.5) return aS1;
  if (i < 2.5) return aS2;
  if (i < 3.5) return aS3;
  if (i < 4.5) return aS4;
  if (i < 5.5) return aS5;
  if (i < 6.5) return aS6;
  return aS7;
}

vec3 place(vec3 p, vec4 A, vec4 B) {
  p *= A.z;
  float c = cos(B.x), s = sin(B.x);
  p = vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z);
  c = cos(A.w); s = sin(A.w);
  p = vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z);
  c = cos(B.y); s = sin(B.y);
  p = vec3(c * p.x - s * p.y, s * p.x + c * p.y, p.z);
  return p + vec3(A.xy, 0.0);
}

// rotate a normal exactly as place() rotates a position (scale and offset don't affect direction)
vec3 turn(vec3 n, vec4 A, vec4 B) {
  float c = cos(B.x), s = sin(B.x);
  n = vec3(n.x, c * n.y - s * n.z, s * n.y + c * n.z);
  c = cos(A.w); s = sin(A.w);
  n = vec3(c * n.x + s * n.z, n.y, -s * n.x + c * n.z);
  c = cos(B.y); s = sin(B.y);
  return vec3(c * n.x - s * n.y, s * n.x + c * n.y, n.z);
}

// mirror of pack() in shapes.js: w = brightness (8 bits) + normal x, y (7 bits each) + sign of z
vec4 unpackW(float w) {
  float lq = mod(w, 256.0);
  float r = floor(w / 256.0);
  float qx = mod(r, 128.0);
  r = floor(r / 128.0);
  float qy = mod(r, 128.0);
  float sz = floor(r / 128.0) > 0.5 ? -1.0 : 1.0;
  vec2 nxy = vec2(qx, qy) / 127.0 * 2.0 - 1.0;
  return vec4(nxy, sqrt(max(1.0 - dot(nxy, nxy), 0.0)) * sz, lq / 255.0);
}

void main() {
  float delay = aOrigin.w;
  float ph = aMeta.y;

  // morph between the two active shapes, each dot on its own slightly staggered clock
  float tt = clamp((uT - delay * 0.35) / 0.65, 0.0, 1.0);
  tt = tt * tt * (3.0 - 2.0 * tt);
  vec4 a = shapeAt(uFrom);
  vec4 b = shapeAt(uTo);
  // break up the perfectly even stipple: each dot strays a little (less than the gap to its
  // neighbours, so outlines stay clean) in its own fixed direction
  float h1 = fract(sin(ph * 91.7 + 1.3) * 43758.5453);
  float h2 = fract(sin(ph * 47.3 + 7.1) * 24634.6345);
  vec2 stray = vec2(cos(h1 * 6.2831853), sin(h1 * 6.2831853)) * sqrt(h2);
  a.xy += stray * uJitFrom;
  b.xy += stray * uJitTo;
  vec3 p = mix(place(a.xyz, uFromA, uFromB), place(b.xyz, uToA, uToB), tt);
  vec4 ua = unpackW(a.w);
  vec4 ub = unpackW(b.w);
  vec3 n = normalize(mix(turn(ua.xyz, uFromA, uFromB), turn(ub.xyz, uToA, uToB), tt) + vec3(0.0, 0.0, 1e-4));

  // arc between shapes rather than travelling in straight lines
  vec3 dir = vec3(sin(ph * 3.0 + uTime * 0.6), cos(ph * 2.0 + uTime * 0.5), sin(ph * 5.0));
  p += dir * sin(3.14159265 * tt) * uTurb * (0.35 + aMeta.z * 0.65);

  // fast scrolling roughens the field a little; it settles as soon as scrolling slows
  p += vec3(sin(ph * 7.0 + uTime * 9.0), cos(ph * 5.0 + uTime * 8.0), 0.0) * uScroll * 0.012 * (0.5 + aMeta.z);

  // a slow, coherent swell through the shape keeps it alive without making dots shimmer
  p.z += sin(uTime * 0.7 + p.y * 5.0 + p.x * 2.0) * 0.006;

  // formation: dots swirl in from a scattered cloud
  float f = clamp(uForm * 1.55 - delay, 0.0, 1.0);
  float fe = 1.0 - pow(1.0 - f, 3.0);
  float sw = (1.0 - fe) * 1.4;
  vec3 o = vec3(aOrigin.x * cos(sw) - aOrigin.z * sin(sw), aOrigin.y, aOrigin.x * sin(sw) + aOrigin.z * cos(sw));
  p = mix(o, p, fe);

  vec4 mv = vec4(p.x, p.y, p.z - uCamZ, 1.0);
  gl_Position = uProj * mv;

  float luma = mix(ua.w, ub.w, tt);
  float alphaMul = mix(uFromB.z, uToB.z, tt);
  float sizeMul = mix(uFromB.w, uToB.w, tt);
  // small shapes show fewer dots so every section reads at the same density;
  // dots are stored so that any leading share of them is itself evenly spaced
  float shown = mix(step(aMeta.w, uFracFrom), step(aMeta.w, uFracTo), tt);

  // mostly fine dots, a few larger sparkles; brighter tones get slightly bigger dots
  float diameter = uDot * uPR * sizeMul * (uCamZ / max(-mv.z, 0.001)) * (0.75 + 0.5 * luma) * aMeta.x;
  diameter *= 1.0 + (1.0 - fe) * 0.8;
  float r = max(diameter * 0.5, 0.5);
  vRadius = r;
  vSprite = r * 2.0 + 3.0;
  gl_PointSize = shown > 0.001 ? min(vSprite, 64.0) : 0.0;

  // the cursor is a point light: each dot is lit by how squarely it faces the light (diffuse)
  // plus a glint where it mirrors the light towards the viewer (specular), fading with distance;
  // a sphere lights on its near side, terrain on its slopes, a helix along the side of each strand
  vec3 toL = uLight - p;
  float dl = length(toL);
  vec3 L = toL / max(dl, 1e-4);
  vec3 V = normalize(vec3(0.0, 0.0, uCamZ) - p);
  float diff = pow(max(dot(n, L), 0.0), 1.4);
  float spec = pow(max(dot(n, normalize(L + V)), 0.0), 30.0);
  float fall = 1.0 / (1.0 + dl * dl * 0.06);
  float on = uLightOn * fe;
  float shade = mix(1.0, 0.32 + (diff * 1.45 + spec * 1.5) * fall, on);
  vRadius *= 1.0 + spec * fall * 0.2 * on;
  vSprite = vRadius * 2.0 + 3.0;
  gl_PointSize = shown > 0.001 ? min(vSprite, 64.0) : 0.0;

  float twinkle = 0.82 + 0.18 * sin(uTime * 1.4 + ph * 3.0);
  float glint = 0.5 + 0.5 * fract(sin(ph * 12.9898) * 43758.5453);
  // dots smaller than a pixel fade instead of shrinking further, so density still reads
  float coverage = min(diameter, 1.0);
  vAlpha = (0.24 + 0.76 * luma) * glint * twinkle * shade * alphaMul * coverage * shown * smoothstep(0.0, 0.15, f);
}
`;

const FRAG = `
precision mediump float;
uniform vec3 uColor;
uniform float uExposure;
varying float vAlpha;
varying float vRadius;
varying float vSprite;
void main() {
  // distance from the dot centre in device pixels; fine dots get a one-pixel edge,
  // the occasional large one a softer, glowing edge
  float d = length(gl_PointCoord - 0.5) * vSprite;
  float soft = 1.0 + max(vRadius - 1.5, 0.0) * 0.6;
  float a = clamp((vRadius - d) / soft + 0.5, 0.0, 1.0);
  if (a <= 0.0) discard;
  gl_FragColor = vec4(uColor, min(a * vAlpha * uExposure, 1.0));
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
  constructor(canvas, { count, color = '#f6efe4', camZ = 3, fov = 45 }) {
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
    for (const name of ['uProj', 'uCamZ', 'uFrom', 'uTo', 'uT', 'uFracFrom', 'uFracTo', 'uJitFrom', 'uJitTo', 'uFromA', 'uFromB', 'uToA', 'uToB', 'uTime', 'uForm', 'uDot', 'uPR', 'uTurb', 'uScroll', 'uLight', 'uLightOn', 'uColor', 'uExposure']) {
      this.u[name] = gl.getUniformLocation(prog, name);
    }
    gl.uniform3fv(this.u.uColor, hex(color));
    gl.uniform1f(this.u.uCamZ, camZ);
    gl.uniform1f(this.u.uExposure, 1.3);

    this.buffers = {};
    const N = this.N;
    const origin = new Float32Array(N * 4);
    const meta = new Float32Array(N * 4);
    for (let i = 0; i < N; i++) {
      let x = Math.random() * 2 - 1, y = Math.random() * 2 - 1, z = Math.random() * 2 - 1;
      const l = Math.hypot(x, y, z) || 1;
      const r = 2 + Math.random() * 4.5;
      origin.set([(x / l) * r, (y / l) * r, (z / l) * r, Math.random() * 0.55], i * 4);
      // size: mostly fine, with a long tail of larger sparkles
      meta.set([0.6 + 0.35 * Math.random() + 1.1 * Math.pow(Math.random(), 4), Math.random() * Math.PI * 2, Math.random(), (i + 0.5) / N], i * 4);
    }
    this.attr('aOrigin', origin);
    this.attr('aMeta', meta);
    for (let i = 0; i < SHAPES; i++) this.attr('aS' + i, new Float32Array(N * 4));

    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.clearColor(0x1d / 255, 0x1b / 255, 0x1e / 255, 1);

    this.resize();
  }

  attr(name, data) {
    const gl = this.gl;
    const loc = gl.getAttribLocation(this.prog, name);
    let buf = this.buffers[name];
    if (!buf) {
      buf = gl.createBuffer();
      this.buffers[name] = buf;
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    } else {
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
    }
    if (loc >= 0) {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, 0, 0);
    }
  }

  setShape(index, data) {
    this.attr('aS' + index, data.length === this.N * 4 ? data : data.subarray(0, this.N * 4));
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
    gl.uniform1f(u.uLightOn, s.lightOn ?? 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.POINTS, 0, this.N);
  }
}
