import { BAKE } from './scenes.js';
import { QUAD_VS, BRUSH_FS, STROKE_VS, STROKE_FS, DOWN_FS, BLUR_FS, FINAL_FS } from './shaders.js';
import { build, bodyRadius } from './dragon.js';
import { createSound } from './audio.js';

const TOTAL = 100000, CLOUD = 26000;             // 99,999 + あなたの1
const OVER = 1.22, TAN = 0.5, L = 9.5;           // 画面外の余白 / 画角 / 絵と絵の距離
const LEN = 17, HEAD = 1.75, NODES = 160;
const $ = s => document.querySelector(s);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mixA = (a, b, t) => a.map((x, i) => mix(x, b[i], t));

// 部屋ごとの画材。P: 筆の流れ, 大きさ, 混色, 太さ   mat: 厚み, 艶, -, 周辺減光   fx: 松明, 光の滲み   paper: 和紙, 岩, 金箔
const ROOMS = [
  { scene: 0, bg: [.02, .015, .03], P: [.05, 1.05, .30, 1], mat: [1.15, .42, 0, .55], fx: [0, .9], paper: [0, 0, 0], spin: 2.2, turb: .8 },
  { scene: 1, bg: [.06, .045, .035], P: [.02, 1.05, .16, 1], mat: [.95, .05, 0, .5], fx: [1, .2], paper: [0, 0, 0], spin: -.7, turb: 1.3 },
  { scene: 2, bg: [.885, .885, .868], P: [.012, 1.15, .04, .46], mat: [.22, .02, 0, .16], fx: [0, 0], paper: [1, 0, 0], spin: 1.1, turb: 1.1 },
  { scene: 3, bg: [.17, .29, .42], P: [.05, 1.0, .10, 1], mat: [.50, .06, 0, .22], fx: [0, .1], paper: [1, 0, 0], spin: -1.4, turb: 1.0 },
  { scene: 4, bg: [.30, .38, .50], P: [.035, 1.1, .34, 1], mat: [1.05, .26, 0, .30], fx: [0, .85], paper: [0, 0, 0], spin: 2.6, turb: .8 },
  { scene: 5, bg: [.03, .05, .14], P: [.13, 1.12, .24, 1], mat: [1.30, .36, 0, .38], fx: [0, .75], paper: [0, 0, 0], spin: -1.6, turb: 1.2 },
  { scene: 6, bg: [.74, .56, .24], P: [.03, 1.0, .08, 1], mat: [.55, .10, 0, .34], fx: [0, 0], paper: [0, 0, 1], dragon: 1, spin: 2.4, turb: .9 },
  { scene: 0, bg: [.02, .015, .03], P: [.05, 1.05, .30, 1], mat: [1.15, .42, 0, .55], fx: [0, .9], paper: [0, 0, 0], spin: 2.8, turb: 1.3 },
  { scene: 7, bg: [.008, .012, .028], P: [.12, 1.5, .12, 1], mat: [.95, .30, 0, .55], fx: [0, .95], paper: [0, 0, 0], dragon: 1, spin: 0, turb: 0 },
];
const WALL = 6;

const canvas = $('#c');
const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
if (!gl) { document.documentElement.classList.add('nogl'); throw new Error('WebGL2 is unavailable'); }
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const coarse = matchMedia('(pointer: coarse)').matches;
const SEG = coarse ? 2 : 4;

/* ---------- GL ---------- */
function program(vs, fs) {
  const p = gl.createProgram();
  for (const [t, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    throw new Error(gl.getAttachedShaders(p).map(s => gl.getShaderInfoLog(s)).join('\n') + gl.getProgramInfoLog(p));
  }
  const u = {};
  for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const { name } = gl.getActiveUniform(p, i); u[name] = gl.getUniformLocation(p, name); }
  return { p, u };
}
function tex(w, h, internal = gl.RGBA8, format = gl.RGBA, type = gl.UNSIGNED_BYTE, filter = gl.LINEAR, data = null) {
  const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, data);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  return t;
}
function target(w, h, count = 1, depth = false, filter = gl.LINEAR) {
  const f = gl.createFramebuffer(), t = Array.from({ length: count }, () => tex(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, filter));
  gl.bindFramebuffer(gl.FRAMEBUFFER, f);
  t.forEach((x, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, x, 0));
  gl.drawBuffers(t.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
  let d = null;
  if (depth) { d = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d); }
  return { f, t, w, h, free() { gl.deleteFramebuffer(f); t.forEach(x => gl.deleteTexture(x)); if (d) gl.deleteRenderbuffer(d); } };
}
const bind = (prog, map) => { let i = 0; for (const k in map) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, map[k]); gl.uniform1i(prog.u[k], i++); } };
const quad = t => { gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.f : null); gl.viewport(0, 0, t ? t.w : canvas.width, t ? t.h : canvas.height); gl.drawArrays(gl.TRIANGLES, 0, 3); };

gl.bindVertexArray(gl.createVertexArray());
const bake = program(QUAD_VS, BAKE), stroke = program(STROKE_VS, STROKE_FS), down = program(QUAD_VS, DOWN_FS), blur = program(QUAD_VS, BLUR_FS), final = program(QUAD_VS, FINAL_FS);
const brush = target(1024, 1024);
{ const p = program(QUAD_VS, BRUSH_FS); gl.useProgram(p.p); quad(brush); gl.deleteProgram(p.p);
  gl.bindTexture(gl.TEXTURE_2D, brush.t[0]); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LOD, 3); }

const GW = 48, GH = 27, stirData = new Float32Array(GW * GH * 2), vel = new Float32Array(GW * GH * 2);
const stirTex = tex(GW, GH, gl.RG16F, gl.RG, gl.FLOAT, gl.LINEAR, stirData);
const spineData = new Float32Array(NODES * 3 * 4);
const spineTex = tex(NODES, 3, gl.RGBA32F, gl.RGBA, gl.FLOAT, gl.NEAREST, spineData);
let dragonTex = null;
{ const n = TOTAL - CLOUD;
  const upload = ({ A, B, C }) => { dragonTex = [A, B, C].map(a => { const b = new Float32Array(320 * Math.ceil(n / 320) * 4); b.set(a); return tex(320, b.length / 1280, gl.RGBA32F, gl.RGBA, gl.FLOAT, gl.NEAREST, b); }); };
  const here = () => setTimeout(() => dragonTex || upload(build(n, HEAD, LEN, bodyRadius)), 3000); // Worker が使えない環境では目がひらいた後に自前で組む
  try {
    const w = new Worker(new URL('./dragon.js', import.meta.url), { type: 'module' });
    w.onmessage = ({ data }) => { upload(data); w.terminate(); };
    w.onerror = here;
    w.postMessage({ total: n, HS: HEAD, LEN });
  } catch { here(); } }

/* ---------- 画面 ---------- */
let asp = 1, scale = 1, main, bakes, blooms;
let vw = 1, vh = 1;
function resize() {                              // lvh基準なので、URLバーの伸縮では作り直さない
  const w = vw = canvas.clientWidth, h = vh = canvas.clientHeight, dpr = Math.min(devicePixelRatio || 1, 2);
  const cap = Math.sqrt((coarse ? 1.3e6 : 2.5e6) / (w * h * dpr * dpr)), k = dpr * Math.min(1, cap) * scale;
  canvas.width = Math.max(2, Math.round(w * k)); canvas.height = Math.max(2, Math.round(h * k)); asp = w / h;
  [main, ...(bakes || []), ...(blooms || [])].forEach(t => t && t.free());
  main = target(canvas.width, canvas.height, 2, true);
  const bh = Math.round(Math.sqrt(300000 / asp)), bw = Math.round(bh * asp);
  bakes = [0, 1].map(() => target(bw, bh, 2, false, gl.NEAREST));
  const q = [canvas.width >> 2, canvas.height >> 2], r = [canvas.width >> 4, canvas.height >> 4];
  blooms = [q, q, r, r].map(([a, b]) => target(Math.max(a, 1), Math.max(b, 1)));
}
addEventListener('resize', () => {
  if (canvas.clientWidth === vw && canvas.clientHeight === vh) return;
  resize(); if (S.awake < 0) wallPose();
  if (S.at) scrollTo({ top: S.at[0].offsetTop + S.at[1] * S.at[0].offsetHeight - innerHeight / 2, behavior: 'instant' }); // 同じ絵の前に留まる
});
canvas.addEventListener('webglcontextlost', e => e.preventDefault());
canvas.addEventListener('webglcontextrestored', () => location.reload());

/* ---------- 入力 ---------- */
const S = { t: 0, idx: 0, target: 0, mx: 0, my: 0, px: 0, py: 0, hold: 0, holdV: 0, holding: false, holdDir: 1, open: 0, blink: 9, pupil: .3, awake: -1, eyeFrom: [0, 0, -2], flash: 0, shake: 0, fade: 1, moved: false };
let pressTimer = 0, pressAt = null;
const pos = e => { S.px = e.clientX / vw * 2 - 1; S.py = 1 - e.clientY / vh * 2; };
addEventListener('pointermove', e => { pos(e); S.moved = true; if (pressAt && Math.hypot(e.clientX - pressAt[0], e.clientY - pressAt[1]) > 14 && e.pointerType !== 'mouse') endPress(); });
addEventListener('pointerdown', e => {
  if (e.target.closest('a,button,.label')) return;
  pos(e); S.moved = true; pressAt = [e.clientX, e.clientY];
  if (atWall()) { const q = eyeScreen(); if (q && Math.hypot((q[0] - S.px) * asp, q[1] - S.py) < .42) { awaken(); return; } }
  pressTimer = setTimeout(() => { S.holding = true; S.holdDir = S.px > 0 ? -1 : 1; }, 160);
});
const endPress = () => { clearTimeout(pressTimer); S.holding = false; pressAt = null; };
addEventListener('pointerup', endPress); addEventListener('pointercancel', endPress); addEventListener('blur', endPress);
canvas.addEventListener('contextmenu', e => e.preventDefault());
const sections = [...document.querySelectorAll('main > section')];
function scrollIndex() {
  const y = scrollY + innerHeight * .5; let i = 0;
  while (i < sections.length - 1 && y >= sections[i + 1].offsetTop) i++;
  const s = sections[i], f = (y - s.offsetTop) / s.offsetHeight; S.at = [s, f];
  return i + (i === sections.length - 1 ? 0 : ss(.42, 1, f) * 1);
}
const atWall = () => S.awake < 0 && Math.abs(S.idx - WALL) < .13 && dragonTex;

/* ---------- 竜の背骨 ---------- */
const V = { add: (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], norm: a => { const l = Math.hypot(...a) || 1; return a.map(x => x / l); }, cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2] };
const STEP = .06;
const WALLPATH = [[.38, .72, -5.7], [1.85, 1.12, -6.7], [3.4, 1.45, -7.8], [5.4, 1.0, -8.5], [6.0, -.9, -8.8], [4.6, -2.75, -8.9], [2.0, -3.0, -9.1], [-.2, -1.9, -9.6], [-2.6, -1.0, -10.1], [-5.2, -.7, -10.5], [-6.9, 1.2, -10.8], [-5.2, 3.4, -11.2], [-2.2, 4.0, -11.6], [.8, 4.3, -12]];
let trail = [], head = { p: [0, 0, 0], d: [0, 0, 1] };
function catmull(P) {
  const out = []; const g = i => P[clamp(i, 0, P.length - 1)];
  for (let i = 0; i < P.length - 1; i++) for (let k = 0; k < 60; k++) {
    const t = k / 60, [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)];
    out.push([0, 1, 2].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t)));
  }
  const even = [out[0]]; let acc = 0;
  for (let i = 1; i < out.length; i++) { let a = out[i - 1]; const b = out[i]; let l = Math.hypot(...V.add(b, a, -1)); while (acc + l >= STEP) { const f = (STEP - acc) / l; a = V.add(a, V.add(b, a, -1), f); even.push(a); l = Math.hypot(...V.add(b, a, -1)); acc = 0; } acc += l; }
  return even;
}
function setTrail(P) { trail = catmull(P); head = { p: trail[0], d: V.norm(V.add(trail[0], trail[4], -1)) }; }
function wallPose() { const k = clamp(asp / 1.78, .30, 1), sh = (1 - k) * .5; setTrail(WALLPATH.map(([x, y, z]) => [x * mix(k, 1, .25) + sh * -.4, y, z - (1 - k) * 2.2])); }
function spine(t, wave) {
  const up0 = [0, 1, 0]; let up = up0;
  const at = d => { const i = Math.min(d / STEP, trail.length - 1.001), a = Math.floor(i); return V.add(trail[a], V.add(trail[a + 1], trail[a], -1), i - a); };
  let pts = [];
  for (let i = 0; i < NODES; i++) { const s = i / (NODES - 1); pts.push(at(s * LEN)); }
  if (wave > 0) pts = pts.map((p, i) => { const s = i / (NODES - 1), a = pts[Math.max(0, i - 1)], b = pts[Math.min(NODES - 1, i + 1)], f = V.norm(V.add(a, b, -1)), r = V.norm(V.cross(f, up0)); const k = wave * ss(0, .2, s) * .42; return V.add(V.add(p, r, Math.sin(s * 21 - t * 3.1) * k), [0, 1, 0], Math.cos(s * 16 - t * 2.6) * k * .8); });
  for (let i = 0; i < NODES; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(NODES - 1, i + 1)], f = V.norm(V.add(a, b, -1));
    up = V.add(up, up0, .06); up = V.norm(V.add(up, f, -V.dot(up, f)));
    spineData.set(pts[i], i * 4); spineData.set(f, (NODES + i) * 4); spineData.set(up, (NODES * 2 + i) * 4);
  }
  gl.bindTexture(gl.TEXTURE_2D, spineTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, NODES, 3, gl.RGBA, gl.FLOAT, spineData);
}
function fly(dt, t) { // t: 嵐に入ってからの秒
  const kx = Math.min(asp, 1.8) / 1.78;
  let g, sp = 5.2, turn = 1.5;
  if (t < 2.2) { g = [-2.3 * kx, -.2, -3.3]; sp = 12.5; turn = 1.35; }
  else if (t < 3.1) { g = [-5 * kx, 3.4, -10]; sp = 9.5; turn = 4.2; }
  else if (t < 4.9) { g = [3.2 * kx, 1.0, -10]; sp = 8; turn = 2.6; }
  else {
    const d = 9.5, a = t * .85; // 以後はカーソルを追う
    g = [S.mx * TAN * asp * d + Math.cos(a) * 2.6 * kx, S.my * TAN * d + Math.sin(a * 1.3) * 1.3, -d + Math.sin(a) * 2.6];
  }
  const want = V.norm(V.add(g, head.p, -1));
  let d = V.norm(V.add(head.d, want, turn * dt * 1.6));
  let left = sp * dt; head.d = d;
  while (left > 0) { const s = Math.min(left, STEP); head.p = V.add(head.p, d, s); left -= s; head.acc = (head.acc || 0) + s; if (head.acc >= STEP * .999) { trail.unshift(head.p); head.acc = 0; } }
  trail.length = Math.min(trail.length, 420); 
}

/* ---------- 点睛 ---------- */
let view = null, proj = null;
const project = p => { const m = view, x = V.dot(m.r, V.add(p, m.e, -1)), y = V.dot(m.u, V.add(p, m.e, -1)), z = -V.dot(m.b, V.add(p, m.e, -1)); return z > .1 ? [x / (z * TAN * asp), y / (z * TAN), z] : null; };
function eyeWorld() {
  const f = [...spineData.subarray(NODES * 4, NODES * 4 + 3)], u = [...spineData.subarray(NODES * 8, NODES * 8 + 3)], r = V.norm(V.cross(f, u)), k = HEAD;
  return V.add(V.add(V.add(head.p, r, -.323 * k), V.cross(r, f), .239 * k), f, .33 * k);
}
const eyeScreen = () => view && project(eyeWorld());
function awaken() {
  if (!atWall()) return;
  S.awake = 0; const z = 2.2; S.eyeFrom = V.add(V.add(V.add(view.e, view.r, S.px * TAN * asp * z), view.u, S.py * TAN * z), view.b, -z);
  sound.strike(); document.documentElement.classList.add('awake');
}
function rewind() { S.awake = -1; S.flash = 0; S.shake = 0; wallPose(); document.documentElement.classList.remove('awake'); }
$('#dot').addEventListener('click', () => { const q = eyeScreen(); if (q) [S.px, S.py] = q; awaken(); });
$('#again').addEventListener('click', () => { S.fade = 0; rewind(); S.idx = 0; S.open = 0; S.born = S.t; scrollTo({ top: 0, behavior: 'instant' }); });

/* ---------- 音 ---------- */
const sound = createSound();
const sBtn = $('#sound');
sBtn.addEventListener('click', async () => { const on = await sound.toggle(); sBtn.setAttribute('aria-pressed', on); sBtn.textContent = on ? '音を消す' : '音を出す'; });

/* ---------- 描画 ---------- */
function stir(dt, dx, dy) {
  const mxg = (S.mx * .5 + .5) * GW, myg = (S.my * .5 + .5) * GH, amp = Math.min(1, dt * 60) * (S.awake < 0 && S.idx > 5.6 ? .28 : S.idx > .6 && S.idx < 1.4 ? .6 : 1); // 瞳を狙う竜と、手の形は崩しすぎない
  const R = 3.3 * Math.max(1, 1), sp = Math.hypot(dx * asp, dy);
  for (let j = 0, k = 0; j < GH; j++) for (let i = 0; i < GW; i++, k += 2) {
    const X = (i + .5 - mxg) * (asp / (GW / GH)), Y = j + .5 - myg, w = Math.exp(-(X * X + Y * Y) / (R * R));
    vel[k] += (dx * asp * 14 * w - Y * sp * w * 2.6) * amp; vel[k + 1] += (dy * 14 * w + X * sp * w * 2.6) * amp;
    vel[k] += -stirData[k] * 10 * dt; vel[k + 1] += -stirData[k + 1] * 10 * dt;
    const f = Math.exp(-dt * 3.4); vel[k] *= f; vel[k + 1] *= f;
    stirData[k] = clamp(stirData[k] + vel[k] * dt, -.6, .6); stirData[k + 1] = clamp(stirData[k + 1] + vel[k + 1] * dt, -.6, .6);
  }
  gl.bindTexture(gl.TEXTURE_2D, stirTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, GW, GH, gl.RG, gl.FLOAT, stirData);
}
function lookAt(e, c) {
  const b = V.norm(V.add(e, c, -1)), r = V.norm(V.cross([0, 1, 0], b)), u = V.cross(b, r);
  view = { e, r, u, b };
  return new Float32Array([r[0], u[0], b[0], 0, r[1], u[1], b[1], 0, r[2], u[2], b[2], 0, -V.dot(r, e), -V.dot(u, e), -V.dot(b, e), 1]);
}
function camera(m, k) {
  const go = -L * (m < 1 ? mix(m * m * (3 - 2 * m), m, .25) : 1);
  const q = reduced ? 0 : 1, sx = (S.mx * .42 + Math.sin(S.t * .23) * .16) * q, sy = (S.my * .24 + Math.sin(S.t * .31 + 1) * .09) * q;
  const h = S.hold, yaw = h * .74 * S.holdDir, pit = h * .20, piv = 8.5, d = piv + h * 3.2;
  const e = [Math.sin(yaw) * Math.cos(pit) * d + sx, Math.sin(pit) * d + sy, go - piv + Math.cos(yaw) * Math.cos(pit) * d];
  const j = S.shake * .16; e[0] += Math.sin(S.t * 61) * j; e[1] += Math.sin(S.t * 47 + 2) * j;
  return lookAt(e, [sx * .12, sy * .12, go - piv]);
}
function renderGL() {
  const i = Math.min(Math.floor(S.idx), ROOMS.length - 1), m = S.idx - i, A = ROOMS[i], B = ROOMS[Math.min(i + 1, ROOMS.length - 1)], active = m > 0 ? [A, B] : [A];
  gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
  gl.useProgram(bake.p); gl.uniform1f(bake.u.uAsp, asp); gl.uniform1f(bake.u.uTime, S.t); gl.uniform1f(bake.u.uOver, OVER);
  gl.uniform1f(bake.u.uOpen, S.lid); gl.uniform1f(bake.u.uPupil, S.pupil); gl.uniform2f(bake.u.uGaze, S.gx, S.gy);
  active.forEach((r, k) => { gl.uniform1i(bake.u.uScene, r.scene); quad(bakes[k]); });

  const near = .1, far = 90, f = 1 / TAN;
  proj = new Float32Array([f / asp, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0]);
  const vm = camera(m, i), bg = mixA(A.bg, B.bg, ss(.35, .7, m));
  gl.bindFramebuffer(gl.FRAMEBUFFER, main.f); gl.viewport(0, 0, main.w, main.h);
  gl.clearBufferfv(gl.COLOR, 0, [...bg, 1]); gl.clearBufferfv(gl.COLOR, 1, [0, 0, 0, 0]); gl.clearBufferfv(gl.DEPTH, 0, [1]);
  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  const u = stroke.u; gl.useProgram(stroke.p);
  const D = dragonTex || [stirTex, stirTex, stirTex], bb = bakes[active.length - 1];
  bind(stroke, { uCa: bakes[0].t[0], uGa: bakes[0].t[1], uCb: bb.t[0], uGb: bb.t[1], uStir: stirTex, uDA: D[0], uDB: D[1], uDC: D[2], uSpine: spineTex, uBrush: brush.t[0] });
  const dr = r => dragonTex && r.dragon ? 1 : 0;
  gl.uniform1f(u.uAsp, asp); gl.uniform1f(u.uOver, OVER); gl.uniform1f(u.uSize, Math.max(1, .86 / asp) ** -.8); gl.uniform1f(u.uTan, TAN); gl.uniform1f(u.uTime, S.t); gl.uniform1f(u.uMix, m); gl.uniform1f(u.uL, L);
  gl.uniform1f(u.uAwake, S.idx > 6.5 ? 1 : ss(.95, 1.3, S.awake)); gl.uniform1f(u.uSpin, reduced ? 0 : A.spin); gl.uniform1f(u.uTurb, reduced ? 0 : A.turb); gl.uniform1f(u.uFlash, S.flash);
  gl.uniform1f(u.uEyeIn, S.awake < 0 ? 0 : clamp(S.awake / .85)); gl.uniform3fv(u.uEyeFrom, S.eyeFrom); gl.uniform3fv(u.uCam, view.e);
  gl.uniform4fv(u.uPa, A.P); gl.uniform4fv(u.uPb, B.P); gl.uniform2f(u.uDr, dr(A), m > 0 ? dr(B) : 0);
  gl.uniformMatrix4fv(u.uView, false, vm); gl.uniformMatrix4fv(u.uProj, false, proj); gl.uniform1i(u.uSeg, SEG); gl.uniform1i(u.uTotal, TOTAL); gl.uniform1i(u.uCloud, CLOUD);
  gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (SEG + 1) * 2, S.awake < 0 ? TOTAL - 1 : TOTAL);

  gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
  gl.useProgram(down.p); bind(down, { uC: main.t[0], uH: main.t[1] }); quad(blooms[0]);
  gl.useProgram(blur.p);
  const pass = (src, dst, x, y) => { bind(blur, { uC: src.t[0] }); gl.uniform2f(blur.u.uD, x / dst.w, y / dst.h); quad(dst); };
  pass(blooms[0], blooms[1], 1, 0); pass(blooms[1], blooms[0], 0, 1); pass(blooms[0], blooms[2], 1, 0); pass(blooms[2], blooms[3], 0, 1); pass(blooms[3], blooms[2], 2, 0); pass(blooms[2], blooms[3], 0, 2);
  const k = ss(.3, .7, m), F = final.u; gl.useProgram(final.p);
  bind(final, { uC: main.t[0], uH: main.t[1], uB: blooms[0].t[0], uB2: blooms[3].t[0] });
  gl.uniform2f(F.uRes, canvas.width, canvas.height); gl.uniform3fv(F.uBg, bg); gl.uniform4fv(F.uMat, mixA(A.mat, B.mat, k)); const fx = mixA(A.fx, B.fx, k); gl.uniform4f(F.uFx, fx[0], fx[1], 0, 0);
  gl.uniform3fv(F.uPaper, mixA(A.paper, B.paper, k)); gl.uniform2f(F.uLight, S.mx * asp, S.my); gl.uniform1f(F.uTime, S.t); gl.uniform1f(F.uFlash, S.flash); gl.uniform1f(F.uFade, S.fade);
  quad(null);
}

/* ---------- 進行 ---------- */
const ui = { title: $('#title'), labels: [...document.querySelectorAll('.label')], count: $('#count'), hint: $('#hint'), pin: $('#pin'), end: $('#end'), bars: [...document.querySelectorAll('nav a')] };
const show = (el, a, y = 0) => { el.style.opacity = a.toFixed(3); el.style.visibility = a < .01 ? 'hidden' : 'visible'; if (y !== null) el.style.transform = `translate3d(0,${((1 - a) * y).toFixed(1)}px,0)`; };
S.born = 0; S.gx = S.gy = 0; S.lid = 0;
let last = 0, stormT = 0, slow = 0, seen = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const raw = (now - last) / 1000; last = now; const dt = clamp(raw, .001, .05); S.t += dt;
  // 端末が重ければ解像度だけを落とす（筆数は変えない）
  if (raw < .2 && ++seen > 30) { slow = mix(slow, raw, .05); if (seen > 90 && slow > .026 && scale > .6) { scale = Math.max(.6, scale * .85); seen = 0; resize(); } }

  if (!S.moved) { S.px = Math.sin(S.t * .5) * .35; S.py = Math.sin(S.t * .37 + 1) * .25; }
  const ox = S.mx, oy = S.my, fo = 1 - Math.exp(-dt * 9); S.mx = mix(S.mx, S.px, fo); S.my = mix(S.my, S.py, fo);
  stir(dt, S.moved ? S.mx - ox : 0, S.moved ? S.my - oy : 0);
  const hk = S.holding ? 1 : 0; S.holdV += ((hk - S.hold) * 26 - S.holdV * 9) * dt; S.hold = clamp(S.hold + S.holdV * dt, -.05, 1.05);

  S.target = scrollIndex();
  if (S.awake >= 0 && S.target < WALL - .15) { S.fade = 0; rewind(); S.idx = S.target; }
  S.flash *= Math.exp(-dt * 4.5); S.shake *= Math.exp(-dt * 3); S.fade = Math.min(1, S.fade + dt / .9);
  if (S.awake < 0) {
    const d = S.target - S.idx; S.idx += d * (1 - Math.exp(-dt * 4.2)); if (Math.abs(d) < .0008) S.idx = S.target;
    stormT = 0;
  } else {
    const a = S.awake, b = S.awake = a + dt, hit = x => a < x && b >= x;
    if (hit(.85)) { S.flash = .9; S.shake = 1; }
    if (hit(4.75)) { S.flash = .8; S.shake = .8; const k = Math.min(asp, 1.8) / 1.78; setTrail([[9 * k, 5, -24], [14 * k, 8, -30], [20 * k, 9, -40], [22 * k, 6, -54], [20 * k, 4, -70]]); }
    if (hit(7.6)) S.flash = .5;
    S.idx = b < 1.05 ? mix(S.idx, WALL, 1 - Math.exp(-dt * 9)) : b < 4.0 ? WALL + ss(1.05, 2.9, b) : Math.min(8, 7 + ss(4.0, 5.9, b));
    if (b > 4.75) { stormT += dt; fly(dt, stormT); }
    if (b > 9 && Math.sin(S.t * .7) * Math.sin(S.t * 1.13 + 2) > .985) S.flash = Math.max(S.flash, .3);
  }
  if (reduced) S.flash = S.shake = 0;
  spine(S.t, S.awake < 0 ? .10 : S.idx >= 7 ? 1 : .1);

  // まぶた・視線・瞳孔
  const life = S.t - S.born, second = S.awake >= 0;
  let lid = second ? ss(2.35, 3.0, S.awake) : ss(.55, .8, life) * .22 * (1 - ss(.85, 1.1, life)) + ss(1.15, 2.5, life);
  S.blink -= dt; if (S.blink < 0) S.blink = 4 + Math.random() * 5; if (S.blink < .24 && life > 5) lid *= 1 - Math.sin(S.blink / .24 * Math.PI) * .97;
  S.lid = Math.max(.012, lid); S.gx = mix(S.gx, second ? 0 : S.mx, fo * .7); S.gy = mix(S.gy, second ? 0 : S.my, fo * .7);
  S.pupil = second ? mix(.30, .16, ss(2.9, 3.3, S.awake)) : mix(.34, .20, ss(1.6, 3.2, life)) + .012 * Math.sin(S.t * 1.7) + .05 * Math.min(1, Math.hypot(S.mx, S.my));

  renderGL();

  const near = i => ss(.16, .02, Math.abs(S.idx - i)) * (1 - ss(.15, .5, S.hold));
  show(ui.title, second ? 0 : near(0) * ss(2.2, 3.4, life), null); ui.title.style.setProperty('--w', (mix(1.12, 1, ss(2.2, 4.2, life)) + S.idx * 1.5).toFixed(4));
  ui.labels.forEach((el, i) => show(el, second ? 0 : near(i + 1), 18));
  show(ui.hint, second ? 0 : near(0) * ss(3.6, 4.6, life), 8);
  show(ui.end, ss(8.6, 10, S.awake), 14);
  ui.count.textContent = S.awake > .85 ? '100,000' : '99,999';
  const q = atWall() ? eyeScreen() : null; show(ui.pin, q ? near(WALL) : 0, null);
  if (q) { ui.pin.style.left = `${(q[0] * .5 + .5) * vw}px`; ui.pin.style.top = `${(.5 - q[1] * .5) * vh}px`; }
  const cur = Math.round(S.idx); ui.bars.forEach((b, i) => b.toggleAttribute('aria-current', i === Math.min(cur, WALL)));
  sound.update({ idx: S.idx, speed: Math.hypot(S.mx - ox, S.my - oy) / dt, hold: S.hold, storm: stormT, t: S.t });
}
resize(); wallPose();
requestAnimationFrame(t => { last = t; requestAnimationFrame(frame); });
