// 竜の体を「どこに、どちら向きの一筆を置くか」のデータとして組み立てる Worker。
// 局所座標: x=右, y=上, z=前（頭の向き）。背骨パラメータ s は頭 0 → 尾 1。
const TAU = Math.PI * 2;
let seed = 20261222;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const v = {
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mad: (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  norm: a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  mix: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
};
export const MAT = { scale: 0, belly: 1, fin: 2, horn: 3, mane: 4, skin: 5, tooth: 6, white: 7, pupil: 8, claw: 9, mouth: 10, lip: 11 };
export const EYE = [0.235, 0.235, 0.30]; // 頭部座標での右目

const cone = (a, b, r0, r1) => p => {
  const q = v.sub(p, a), e = v.sub(b, a), h = Math.min(1, Math.max(0, v.dot(q, e) / v.dot(e, e)));
  return Math.hypot(q[0] - e[0] * h, q[1] - e[1] * h, q[2] - e[2] * h) - (r0 + (r1 - r0) * h);
};
const ell = (c, r) => p => {
  const x = (p[0] - c[0]) / r[0], y = (p[1] - c[1]) / r[1], z = (p[2] - c[2]) / r[2], k = Math.hypot(x, y, z);
  return (k - 1) * Math.min(r[0], r[1], r[2]) * (k > 1 ? 1.15 : 1);
};
const smin = (a, b, k) => { const h = Math.min(1, Math.max(0, 0.5 + 0.5 * (b - a) / k)); return b + (a - b) * h - k * h * (1 - h); };

function headParts() {
  const P = [];
  const add = (mat, f, k = 0.05, axis = null) => P.push({ mat, f, k, axis });
  const M = MAT;
  // x は左右対称（評価時に |x|）
  add(M.skin, ell([0, .06, -.12], [.30, .27, .42]), .10);
  add(M.skin, ell([0, .06, .40], [.215, .135, .44]), .10);
  add(M.skin, ell([.10, .135, .80], [.115, .10, .13]), .06);          // 鼻
  add(M.skin, cone([.09, .17, .72], [.14, .26, .52], .055, .02), .04);
  add(M.skin, ell([.25, -.05, .05], [.13, .16, .24]), .09);           // 頬
  add(M.skin, cone([.12, .27, .46], [.29, .37, .16], .058, .075), .05); // 眉
  add(M.skin, cone([.29, .37, .16], [.40, .45, -.16], .075, .012), .04);
  add(M.lip, cone([.13, -.03, .84], [.235, -.075, .34], .045, .05), .03);
  add(M.lip, cone([.235, -.075, .34], [.33, -.02, .02], .05, .03), .03);
  // 下顎は開いている
  add(M.skin, cone([.12, -.20, .02], [.085, -.44, .56], .115, .07), .08);
  add(M.skin, ell([0, -.455, .60], [.125, .06, .14]), .06);
  add(M.lip, cone([.17, -.16, .06], [.115, -.385, .60], .035, .035), .02);
  add(M.mouth, cone([0, -.20, .05], [0, -.30, .62], .075, .035), .03);  // 舌
  add(M.mouth, cone([0, -.30, .62], [0, -.22, .82], .035, .012), .02);
  add(M.mouth, ell([0, -.09, .22], [.17, .07, .42]), .03);
  // 牙
  add(M.tooth, cone([.125, -.05, .78], [.135, -.27, .80], .036, .004), .008);
  for (let i = 0; i < 5; i++) { const t = i / 4; add(M.tooth, cone([.165 + t * .05, -.075, .66 - t * .34], [.165 + t * .05, -.155 + t * .02, .67 - t * .34], .024, .003), .005); }
  add(M.tooth, cone([.10, -.40, .63], [.115, -.20, .69], .032, .004), .008);
  for (let i = 0; i < 4; i++) { const t = i / 3; add(M.tooth, cone([.115 + t * .03, -.37 + t * .10, .52 - t * .28], [.115 + t * .03, -.28 + t * .10, .54 - t * .28], .02, .003), .005); }
  add(M.white, ell(EYE, [.088, .078, .098]), .012);
  // 角（枝分かれ）
  const horn = [[.13, .28, -.18], [.21, .52, -.42], [.27, .68, -.80], [.37, .92, -1.12], [.36, 1.02, -1.42]];
  for (let i = 0; i < 4; i++) add(M.horn, cone(horn[i], horn[i + 1], .072 - i * .015, .057 - i * .015), .02);
  add(M.horn, cone(horn[2], [.45, .70, -1.12], .034, .006), .02);
  add(M.horn, cone(horn[1], [.17, .74, -.44], .036, .006), .02);
  add(M.skin, cone([.33, .16, -.22], [.62, .28, -.52], .085, .008), .04); // 耳
  return P;
}
const field = (P, p) => {
  const q = [Math.abs(p[0]), p[1], p[2]];
  let d = 9, m = 0, best = 9;
  for (const a of P) { const e = a.f(q); if (e < best) { best = e; m = a.mat; } d = d > 8 ? e : smin(d, e, a.k); }
  return [d, m];
};

export function build(total, HS, LEN, radius) {
  const n = total, A = new Float32Array(n * 4), B = new Float32Array(n * 4), C = new Float32Array(n * 4);
  let i = 0;
  // o: 位置, nn: 法線, t: 筆の向き, fl: はためき, mat, size
  const put = (s, o, nn, t, fl, mat, size = .5) => {
    if (i >= n) return;
    A.set([s, ...o], i * 4); B.set([...nn, fl], i * 4); C.set([...t, mat + Math.min(.99, size)], i * 4); i++;
  };
  const S = p => [p[0] * HS, p[1] * HS, p[2] * HS];

  // 頭
  const P = headParts(), E = .004;
  let got = 0;
  while (got < 25500) {
    let p = [(rnd() * 2 - 1) * .7, -.56 + rnd() * 1.66, -1.5 + rnd() * 2.5];
    let [d] = field(P, p);
    if (Math.abs(d) > .035) continue;
    let nn, m;
    for (let k = 0; k < 3; k++) {
      [d, m] = field(P, p);
      nn = v.norm([field(P, [p[0] + E, p[1], p[2]])[0] - d, field(P, [p[0], p[1] + E, p[2]])[0] - d, field(P, [p[0], p[1], p[2] + E])[0] - d]);
      p = v.mad(p, nn, -d);
    }
    let ax = m === MAT.horn ? [Math.sign(p[0]) * .2, .55, -.8] : m === MAT.tooth ? [0, 1, 0] : [p[0] * .7, p[1] * .5 + .1, -1];
    let t = v.norm(v.mad(ax, nn, -v.dot(ax, nn)));
    if (m === MAT.white && Math.abs(p[0]) < .2) continue;
    put(0, S(p), nn, t, 0, m, m === MAT.tooth ? .1 : m === MAT.white ? .22 : m === MAT.lip ? .2 : m === MAT.horn ? .42 : .34);
    got++;
  }
  // 房（たてがみ・眉・髭・顎鬚）
  const strand = (s, root, dir, bend, len, steps, w, mat, size, freq = 5) => {
    const ph = rnd() * TAU; let prev = root;
    const side = v.norm(v.cross(dir, [.3, 1, .2]));
    for (let k = 1; k <= steps; k++) {
      const u = k / steps;
      let p = v.mad(v.mad(root, dir, u * len), bend, u * u * len);
      p = v.mad(p, side, Math.sin(u * freq + ph) * .10 * len * u);
      const t = v.norm(v.sub(p, prev)); prev = p;
      put(s, p, v.norm(v.cross(t, side)), t, w * u * u, mat, size * (1.15 - .8 * u));
    }
  };
  for (let k = 0; k < 300; k++) {
    const a = (rnd() * 2 - 1) * 2.35, sx = Math.sin(a), cy = Math.cos(a), z = -.18 - rnd() * .55, r = .30 + rnd() * .04;
    strand(0, S([sx * r, .05 + cy * r * .95, z]), v.norm([sx * .85, cy * .8 + .15, -.95]), [sx * -.12, .10 + rnd() * .12, -.55], (.55 + rnd() * .75) * HS, 22, .34, MAT.mane, .62);
  }
  for (const x of [-1, 1]) {
    for (let k = 0; k < 16; k++) strand(0, S([x * (.27 + rnd() * .1), .38 + rnd() * .05, .12 - rnd() * .22]), v.norm([x * .7, .8, -.5]), [x * .1, .1, -.7], (.28 + rnd() * .2) * HS, 9, .15, MAT.mane, .4);
    strand(0, S([x * .16, .06, .86]), v.norm([x * .9, .28, .35]), [x * .25, .40, -1.05], 2.5 * HS, 230, 1.0, MAT.horn, .26, 7);
    strand(0, S([x * .15, .10, .84]), v.norm([x * .8, .7, .30]), [x * .20, .30, -.9], 1.3 * HS, 110, .6, MAT.horn, .22, 6);
    for (let k = 0; k < 14; k++) strand(0, S([x * .32, -.06 - rnd() * .16, .02 - rnd() * .2]), v.norm([x * .8, -.35, -.7]), [0, -.1, -.4], (.35 + rnd() * .3) * HS, 11, .2, MAT.mane, .45);
  }
  for (let k = 0; k < 34; k++) strand(0, S([(rnd() * 2 - 1) * .11, -.48, .66 - rnd() * .4]), v.norm([(rnd() - .5) * .6, -1, -.15]), [0, -.1, -.8], (.25 + rnd() * .3) * HS, 11, .22, MAT.mane, .4);

  // 脚（三本爪）
  const limb = (s, a, b, ra, rb, count, mat, size) => {
    const ax = v.norm(v.sub(b, a)), e1 = v.norm(v.cross(ax, [.31, .9, .2])), e2 = v.cross(ax, e1);
    for (let k = 0; k < count; k++) {
      const u = rnd(), th = rnd() * TAU, nn = v.norm(v.mad(S0(e1, Math.cos(th)), e2, Math.sin(th))), r = ra + (rb - ra) * u;
      put(s, v.mad(v.mix(a, b, u), nn, r), nn, ax, 0, mat, size);
    }
  };
  const S0 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  for (const s of [.235, .60]) for (const x of [-1, 1]) {
    const R = radius(s), k = s < .4 ? 1 : .85;
    const hip = [x * R * .7, -R * .35, 0], el = [x * (R + .55 * k), -R - .15, -.55 * k], wr = [x * (R + .75 * k), -R - .55 * k, .25 * k], palm = v.mad(wr, [x * .1, -.12, .2], k);
    limb(s, hip, el, .24 * k, .15 * k, 520, MAT.scale, .5); limb(s, el, wr, .15 * k, .10 * k, 420, MAT.scale, .42); limb(s, wr, palm, .10 * k, .12 * k, 130, MAT.skin, .35);
    for (let c = -1; c <= 2; c++) {
      const back = c === 2, d = back ? [0, -.1, -.4] : [c * .30, .04, .42];
      const m1 = v.mad(palm, d, k * .8), tip = v.mad(m1, [d[0] * .5, -.42, d[2] * .5], k * .7);
      limb(s, palm, m1, .062 * k, .055 * k, 75, MAT.skin, .28); limb(s, m1, tip, .052 * k, .006, 80, MAT.claw, .24);
    }
    for (let j = 0; j < 12; j++) strand(s, el, v.norm([x * .7, .2, -.9]), [0, .25, -.5], .5 + rnd() * .5, 9, .2, MAT.mane, .42);
  }
  // 背びれ
  for (let k = 0; k < 5200; k++) {
    const s = .02 + Math.pow(rnd(), .85) * .97, R = radius(s), sp = s * LEN * 2.6, saw = 1 - (sp % 1), h = rnd();
    const H = R * (.30 + .62 * saw * Math.min(1, s * 14));
    put(s, [(rnd() - .5) * .05, R * .96 + h * H, -h * .22], [rnd() < .5 ? -1 : 1, 0, 0], v.norm([0, 1, -.75]), .03 * h, MAT.fin, .42 * (1.1 - .6 * h));
  }
  // 尾の房
  for (let k = 0; k < 60; k++) { const a = rnd() * TAU; strand(.992, [0, 0, 0], v.norm([Math.cos(a) * .4, Math.sin(a) * .5, -1]), [0, 0, -.4], .7 + rnd() * 1.1, 13, .4, MAT.mane, .55); }
  for (let k = 0; k < 40; k++) put(0, S([EYE[0] + .094 + rnd() * .006, EYE[1] + (rnd() - .5) * .05, EYE[2] + .03 + (rnd() - .5) * .025]), v.norm([1, .05, .35]), [0, 1, 0], 0, MAT.pupil, .22);
  // 胴
  while (i < n - 1) {
    const s = rnd() * .995, R = radius(s); if (rnd() > .25 + R * 1.25) continue;
    const th = rnd() * TAU, nn = [Math.sin(th), Math.cos(th), 0], belly = nn[1] < -.62;
    put(s, S0(nn, R * (belly ? .97 : 1)), nn, belly ? [nn[1], -nn[0], 0] : [0, .12, -1], 0, belly ? MAT.belly : MAT.scale, belly ? .5 : .46);
  }
  // 10万筆目: 瞳（手前に見える左目）
  put(0, S([-EYE[0] - .088, EYE[1] + .004, EYE[2] + .03]), v.norm([-1, .05, .35]), [0, 1, 0], 0, MAT.pupil, .5);
  return { A, B, C };
}

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  self.onmessage = ({ data }) => {
    const out = build(data.total, data.HS, data.LEN, bodyRadius);
    self.postMessage(out, [out.A.buffer, out.B.buffer, out.C.buffer]);
  };
}
export function bodyRadius(s) {
  const neck = .47, belly = .66;
  const r = s < .3 ? neck + (belly - neck) * Math.sin(s / .3 * Math.PI / 2) : belly * Math.pow(Math.max(0, 1 - (s - .3) / .7), .8);
  return Math.max(.035, r);
}
