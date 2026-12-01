// A single point cloud that morphs between shapes. Raw WebGL, no libraries.

const SHAPES = 8; // must match the shader's shapeAt()

const VERT = `
precision highp float;
attribute vec4 aS0; attribute vec4 aS1; attribute vec4 aS2; attribute vec4 aS3;
attribute vec4 aS4; attribute vec4 aS5; attribute vec4 aS6; attribute vec4 aS7;
attribute vec4 aOrigin; // xyz scatter, w = delay
attribute vec4 aMeta;   // size, phase, rand, rand

uniform mat4 uProj;
uniform float uCamZ;
uniform float uFrom, uTo, uT;
uniform vec4 uFromA, uFromB, uToA, uToB; // A: x, y, scale, rotY  B: rotX, rotZ, alpha, size
uniform float uTime, uForm, uSize, uPR, uTurb;
uniform vec2 uPointer; uniform float uPointerOn, uRepel;

varying float vAlpha;
varying float vGlow;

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

void main() {
  float delay = aOrigin.w;
  float tt = clamp((uT - delay * 0.35) / 0.65, 0.0, 1.0);
  tt = tt * tt * (3.0 - 2.0 * tt);

  vec4 a = shapeAt(uFrom);
  vec4 b = shapeAt(uTo);
  vec3 pa = place(a.xyz, uFromA, uFromB);
  vec3 pb = place(b.xyz, uToA, uToB);
  vec3 p = mix(pa, pb, tt);

  // swirl between shapes so particles travel in arcs, not straight lines
  float bump = sin(3.14159265 * tt) * uTurb;
  float ph = aMeta.y;
  p += vec3(sin(ph * 3.0 + uTime * 0.6), cos(ph * 2.0 + uTime * 0.5), sin(ph * 5.0)) * bump * (0.35 + aMeta.z * 0.65);

  // idle breathing
  p += vec3(sin(uTime * 0.6 + ph), cos(uTime * 0.5 + ph * 1.3), sin(uTime * 0.7 + ph * 0.7)) * 0.0035;

  // formation from the scattered cloud
  float f = clamp(uForm * 1.55 - delay, 0.0, 1.0);
  float fe = 1.0 - pow(1.0 - f, 3.0);
  p = mix(aOrigin.xyz, p, fe);

  // pointer: push particles aside and light them up
  vec2 d = p.xy - uPointer;
  float dist = length(d);
  float infl = smoothstep(uRepel, 0.0, dist) * uPointerOn * fe;
  p.xy += (d / max(dist, 1e-4)) * infl * uRepel * 0.35;
  p.z += infl * 0.08;

  vec4 mv = vec4(p.x, p.y, p.z - uCamZ, 1.0);
  gl_Position = uProj * mv;

  float luma = mix(a.w, b.w, tt);
  float alphaMul = mix(uFromB.z, uToB.z, tt);
  float sizeMul = mix(uFromB.w, uToB.w, tt);
  float twinkle = 0.8 + 0.2 * sin(uTime * 1.4 + ph * 3.0);
  vGlow = infl;
  vAlpha = (0.14 + 0.86 * luma) * twinkle * (1.0 + infl * 1.4) * alphaMul * smoothstep(0.0, 0.15, f);

  float sizeBoost = 1.0 + (1.0 - fe) * 0.8;
  gl_PointSize = min(uSize * aMeta.x * sizeBoost * sizeMul * uPR / max(-mv.z, 0.001), 40.0 * uPR);
}
`;

const FRAG = `
precision mediump float;
uniform vec3 uColor;
uniform vec3 uAccent;
uniform float uExposure;
varying float vAlpha;
varying float vGlow;
void main() {
  vec2 uv = gl_PointCoord - 0.5;
  float d = length(uv);
  if (d > 0.5) discard;
  float shade = smoothstep(0.5, 0.05, d);
  vec3 col = mix(uColor, uAccent, clamp(vGlow * 0.9, 0.0, 1.0));
  gl_FragColor = vec4(col, min(shade * vAlpha * uExposure, 1.0));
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
  constructor(canvas, { count, color = '#f6efe4', accent = '#ff8f3c', camZ = 3, fov = 45 }) {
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
    for (const name of ['uProj', 'uCamZ', 'uFrom', 'uTo', 'uT', 'uFromA', 'uFromB', 'uToA', 'uToB', 'uTime', 'uForm', 'uSize', 'uPR', 'uTurb', 'uPointer', 'uPointerOn', 'uRepel', 'uColor', 'uAccent', 'uExposure']) {
      this.u[name] = gl.getUniformLocation(prog, name);
    }
    gl.uniform3fv(this.u.uColor, hex(color));
    gl.uniform3fv(this.u.uAccent, hex(accent));
    gl.uniform1f(this.u.uCamZ, camZ);
    gl.uniform1f(this.u.uExposure, 1.0);
    gl.uniform1f(this.u.uRepel, 0.2);

    this.buffers = {};
    const N = this.N;
    const origin = new Float32Array(N * 4);
    const meta = new Float32Array(N * 4);
    for (let i = 0; i < N; i++) {
      let x = Math.random() * 2 - 1, y = Math.random() * 2 - 1, z = Math.random() * 2 - 1;
      const l = Math.hypot(x, y, z) || 1;
      const r = 2 + Math.random() * 4.5;
      origin.set([(x / l) * r, (y / l) * r, (z / l) * r, Math.random() * 0.55], i * 4);
      meta.set([0.55 + 0.35 * Math.random() + 1.3 * Math.pow(Math.random(), 3), Math.random() * Math.PI * 2, Math.random(), Math.random()], i * 4);
    }
    this.attr('aOrigin', origin);
    this.attr('aMeta', meta);
    for (let i = 0; i < SHAPES; i++) this.attr('aS' + i, new Float32Array(N * 4));

    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.clearColor(0x14 / 255, 0x12 / 255, 0x14 / 255, 1);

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
    // keep dot density similar across screen sizes
    gl.uniform1f(this.u.uSize, 6.2 * Math.max(0.75, Math.min(1.35, h / 900)));
  }

  /** frame: { from, to, t, fromXf: [A, B], toXf: [A, B], time, form, turb, pointer: [x, y], pointerOn } */
  render(s) {
    const gl = this.gl, u = this.u;
    gl.uniform1f(u.uFrom, s.from);
    gl.uniform1f(u.uTo, s.to);
    gl.uniform1f(u.uT, s.t);
    gl.uniform4fv(u.uFromA, s.fromXf[0]);
    gl.uniform4fv(u.uFromB, s.fromXf[1]);
    gl.uniform4fv(u.uToA, s.toXf[0]);
    gl.uniform4fv(u.uToB, s.toXf[1]);
    gl.uniform1f(u.uTime, s.time);
    gl.uniform1f(u.uForm, s.form);
    gl.uniform1f(u.uTurb, s.turb);
    gl.uniform2fv(u.uPointer, s.pointer);
    gl.uniform1f(u.uPointerOn, s.pointerOn);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.POINTS, 0, this.N);
  }
}
