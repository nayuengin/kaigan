// 音もすべて合成。graph() は任意の AudioContext に組めるので、同じ音を動画用に書き出せる。
const hz = m => 440 * 2 ** ((m - 69) / 12);
const ROOMS = [ // 和音, 爪弾く音階, 明るさ, 爪弾く間隔(秒)
  { pad: [38, 45, 52, 57], scale: [62, 65, 69, 72, 76], lp: 700, every: 1.9 },
  { pad: [26, 38, 45, 50], scale: [50, 53, 57], lp: 320, every: 3.2 },
  { pad: [43, 50, 57, 62], scale: [62, 63, 67, 69, 70, 74], lp: 900, every: 1.25 },
  { pad: [34, 46, 53, 60], scale: [65, 67, 70, 72, 74, 77], lp: 1100, every: .85 },
  { pad: [41, 48, 57, 64], scale: [69, 72, 74, 76, 79, 81], lp: 1700, every: .55 },
  { pad: [33, 45, 56, 61], scale: [68, 69, 73, 76, 78, 80, 85], lp: 2000, every: .38 },
  { pad: [38, 39, 45, 50], scale: [50, 51, 57, 62], lp: 420, every: 2.6 },
  { pad: [26, 38, 45, 53], scale: [74, 77, 81], lp: 900, every: 1.2 },
  { pad: [38, 45, 53, 60], scale: [62, 65, 67, 69, 72, 74, 77], lp: 2200, every: .26 },
];
export function graph(ctx, rand = Math.random) {
  const sr = ctx.sampleRate, gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
  const buf = (sec, f) => { const b = ctx.createBuffer(2, sec * sr, sr); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = f(i / sr, i / d.length); } return b; };
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; const out = ctx.createGain(); out.gain.value = .64; comp.connect(out); out.connect(ctx.destination); // 点睛の瞬間でも1.0を超えない
  const master = gain(.85, comp), verb = ctx.createConvolver(); let z = 0;
  verb.buffer = buf(4.2, (t, x) => { z += (rand() * 2 - 1 - z) * (.62 - .5 * x); return z * Math.exp(-t * 1.35) * Math.min(1, t * 90); });
  const wet = gain(1, verb); verb.connect(gain(.9, master));
  const noise = buf(3, () => rand() * 2 - 1);
  const filt = (type, f, q, to) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; };
  const hiss = to => { const n = ctx.createBufferSource(); n.buffer = noise; n.loop = true; n.connect(to); n.start(); return n; };

  const padOut = gain(0, master), padWet = gain(.55, wet), lp = filt('lowpass', 600, .4, padOut); lp.connect(padWet);
  const voices = ROOMS[0].pad.map((m, i) => [-6, 5].map(det => { const o = ctx.createOscillator(); o.type = i ? 'sawtooth' : 'triangle'; o.frequency.value = hz(m); o.detune.value = det + i; const p = ctx.createStereoPanner(); p.pan.value = (det > 0 ? 1 : -1) * .16 * i; o.connect(gain(i ? .062 : .075, p)); p.connect(lp); o.start(); return o; }));
  const brushG = gain(0, master), brushF = filt('bandpass', 1800, .8, brushG); brushG.connect(gain(.3, wet)); hiss(brushF);     // 筆の擦れ
  const rushG = gain(0, master), rushF = filt('bandpass', 420, .6, rushG); rushG.connect(gain(.5, wet)); hiss(rushF);           // 絵のあいだの風
  const surfG = gain(0, master); hiss(filt('lowpass', 520, .3, surfG));

  function env(g, t, a, peak, dec) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(.0004, t + a + dec); }
  function pluck(t, m, v, room) {
    const f = hz(m), p = ctx.createStereoPanner(); p.pan.value = rand() * 1.2 - .6; p.connect(master); p.connect(gain(1.1, wet));
    const long = room === 4 || room === 5 ? 2.6 : 1.5;
    for (const [k, a, d] of [[1, 1, long], [2.003, .34, long * .5], [room >= 4 ? 3.01 : 4.02, .14, .22]]) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = k === 1 ? 'triangle' : 'sine'; o.frequency.setValueAtTime(f * k * 1.006, t); o.frequency.exponentialRampToValueAtTime(f * k, t + .05); env(g, t, .004, v * a, d); o.connect(g); g.connect(p); o.start(t); o.stop(t + d + .1); }
  }
  function drum(t, v, low = 48) {
    const o = ctx.createOscillator(), g = gain(0, master); g.connect(gain(.5, wet)); o.frequency.setValueAtTime(low * 2.6, t); o.frequency.exponentialRampToValueAtTime(low, t + .11); env(g, t, .003, v * .8, .85); o.connect(g); o.start(t); o.stop(t + 1);
    const o2 = ctx.createOscillator(), g2 = gain(0, master); g2.connect(gain(.6, wet)); o2.type = 'triangle'; o2.frequency.setValueAtTime(low * 9, t); o2.frequency.exponentialRampToValueAtTime(low * 4.2, t + .07); env(g2, t, .002, v * .34, .38); o2.connect(g2); o2.start(t); o2.stop(t + .5); // 小さなスピーカーでも太鼓に聞こえるための倍音
    const n = ctx.createBufferSource(), h = gain(0, master); n.buffer = noise; env(h, t, .001, v * .35, .09); n.connect(filt('lowpass', 1500, .5, h)); n.start(t, rand() * 2, .2);
  }
  function thunder(t, v) {
    const g = gain(0, master); g.connect(gain(.8, wet)); const f = filt('lowpass', 1800, .4, g), n = ctx.createBufferSource(); n.buffer = noise; n.loop = true; n.connect(f);
    f.frequency.setValueAtTime(3200, t); f.frequency.exponentialRampToValueAtTime(110, t + 2.4); g.gain.setValueAtTime(v, t); for (let i = 1; i < 16; i++) g.gain.linearRampToValueAtTime(v * Math.exp(-i * .19) * (.35 + rand()), t + i * .17); g.gain.linearRampToValueAtTime(0, t + 3); n.start(t); n.stop(t + 3.1);
  }
  let room = -1, next = 0, step = 0, beat = 0, prev = 0, prevT = 0;
  return {
    update({ idx, speed = 0, storm = 0 }, t = ctx.currentTime) {
      const r = Math.min(8, Math.round(idx)), R = ROOMS[r], dt = Math.max(.001, t - prevT), move = Math.abs(idx - prev) / dt; prev = idx; prevT = t;
      if (r !== room) { room = r; voices.forEach((v, i) => v.forEach(o => o.frequency.setTargetAtTime(hz(R.pad[i]), t, .35))); lp.frequency.setTargetAtTime(R.lp * 1.8, t, .8); padOut.gain.setTargetAtTime(r === 8 ? .75 : 1, t, .6); surfG.gain.setTargetAtTime(r === 3 ? .10 : r === 4 ? .035 : r === 8 ? .07 : 0, t, .9); next = t + .25; }
      brushG.gain.setTargetAtTime(Math.min(.12, speed * .035), t, .05); brushF.frequency.setTargetAtTime(1200 + Math.min(speed, 4) * 900, t, .08);
      rushG.gain.setTargetAtTime(Math.min(.32, move * .42), t, .09); rushF.frequency.setTargetAtTime(260 + Math.min(move, 1.6) * 900, t, .12);
      if (t >= next) { const s = R.scale; if (r === 8 || rand() < .86) pluck(t, s[r === 8 ? [0, 2, 4, 6, 5, 4, 2, 3][step++ % 8] : Math.floor(rand() * s.length)], r === 8 ? .17 : .24, r); next = t + R.every * (r === 8 ? 1 : .6 + rand() * .8); }
      if (r === 1 && t > beat) { drum(t, .42, 40); drum(t + .30, .22, 38); beat = t + 2.1; }
      if (r === 8 && storm > 1 && t > beat) { [[0, .8], [.78, .4], [1.04, .62], [1.56, .3], [1.82, .3]].forEach(([d, v]) => drum(t + d, v, 46)); beat = t + 2.08; }
    },
    strike(t = ctx.currentTime) {
      pluck(t, 86, .30, 5); pluck(t + .82, 50, .5, 1); drum(t + .85, 1.1, 42); thunder(t + .87, .7); drum(t + 4.75, 1.1, 40); thunder(t + 4.75, .85); beat = t + 6;
    },
  };
}
export function createSound() {
  let ctx = null, g = null, on = false;
  return {
    async toggle() {
      if (!ctx) { ctx = new AudioContext(); g = graph(ctx); }
      on = !on; await (on ? ctx.resume() : ctx.suspend()); return on;
    },
    update(s) { if (on) g.update(s); },
    strike() { if (on) g.strike(); },
  };
}
