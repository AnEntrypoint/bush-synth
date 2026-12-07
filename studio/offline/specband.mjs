import fs from "fs";
const M = await import("./mkcap.mjs");
const idx = +process.argv[2], bar0 = +process.argv[3];
const c = M.capFor(idx, bar0), P = c.cap;
if (process.env.AIR) P.kit.air = +process.env.AIR;
if (process.env.ONLY) { const keep = process.env.ONLY.split(","); P.parts = P.parts.filter((q) => keep.includes(q.id)); for (const sl of [P.kit.A, P.kit.B]) if (sl?.tracks) for (const k in sl.tracks) sl.tracks[k] = sl.tracks[k].map((r) => r.replace(/[xXog]/g, ".")); if (P.bass) P.bass = { ...P.bass, pattern: (P.bass.pattern ?? "").replace(/[a-g][b]?-?\d[!~?]*/g, "."), playing: false }; }
if (process.env.SET) for (const q of P.parts) Object.assign(q, JSON.parse(process.env.SET));
if (process.env.PSET) { const X = JSON.parse(process.env.PSET); for (const q of P.parts) if (X[q.id]) { const o = X[q.id]; for (const k in o) q[k] = typeof o[k] === "string" && o[k][0] === "*" ? (q[k] ?? 0) * +o[k].slice(1) : o[k]; } }
for (const k of (process.env.KILL || "").split(",").filter(Boolean)) {
  if (k === "parts") P.parts = []; else if (k === "bass") P.bass = { ...P.bass, pattern: P.bass.pattern.replace(/[a-g][b]?-?\d[!~?]*/g, "."), playing: false };
  else if (k === "bed") delete P.kit.bed; else if (k === "dub") delete P.kit.dub;
  else for (const sl of [P.kit.A, P.kit.B]) if (sl?.tracks?.[k]) sl.tracks[k] = sl.tracks[k].map((r) => r.replace(/[xXog]/g, "."));
}
if (process.env.XFORM) (await import(process.env.XFORM)).default(P);
const H = await import("./harness.mjs");
H.setRoom0(P.kit.A.origin - 24000);
const A = H.startRack(P, "A");
{ const t0 = performance.now(); while (!A.node?.proc?.host?.w && performance.now() - t0 < 30000) { await H.run(0.02); await new Promise((r) => setImmediate(r)); } }
await H.run(Math.max(0.05, 24 - H.now() / 1000));
const secs = Math.min(+(process.env.SECS || 16), c.bars * 240 / c.bpm - 0.2), blocks = Math.round(secs * 48000 / 128), L = new Float32Array(blocks * 128), R = new Float32Array(blocks * 128);
for (let b = 0; b < blocks; b++) { await H.run(128 / 48000); L.set(A.lastOut, b * 128); R.set(A.lastOutR, b * 128); }
const N = 8192, win = new Float64Array(N).map((_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N));
function fft(re, im) { const n = re.length; for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) { const a = -2 * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a); for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < len / 2; k++) { const ur = re[i + k], ui = im[i + k], vr = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci, vi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr; re[i + k] = ur + vr; im[i + k] = ui + vi; re[i + k + len / 2] = ur - vr; im[i + k + len / 2] = ui - vi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } } } }
const EDGES = [20, 41, 55, 60, 150, 500, 2000, 6000, 16000];
const mid = new Float64Array(EDGES.length - 1), side = new Float64Array(EDGES.length - 1);
for (let o = 0; o + N <= L.length; o += N / 2) {
  const mr = new Float64Array(N), mi = new Float64Array(N), sr = new Float64Array(N), si = new Float64Array(N);
  for (let i = 0; i < N; i++) { mr[i] = (L[o + i] + R[o + i]) * 0.5 * win[i]; sr[i] = (L[o + i] - R[o + i]) * 0.5 * win[i]; }
  fft(mr, mi); fft(sr, si);
  for (let k = 1; k < N / 2; k++) { const f = k * 48000 / N; for (let e = 0; e < EDGES.length - 1; e++) if (f >= EDGES[e] && f < EDGES[e + 1]) { mid[e] += mr[k] ** 2 + mi[k] ** 2; side[e] += sr[k] ** 2 + si[k] ** 2; } }
}
const tot = mid.reduce((a, b) => a + b, 0) + side.reduce((a, b) => a + b, 0), en = (e) => mid[e] + side[e];
const sh = (x) => +(x / tot).toFixed(3);
let pk = 0, ss = 0; for (let i = 0; i < L.length; i++) { const m = (L[i] + R[i]) / 2; pk = Math.max(pk, Math.abs(m)); ss += m * m; }
console.log(JSON.stringify({ idx, name: c.name, bpm: c.bpm, bars: c.bars, kit: c.live?.kit,
  b20_41: sh(en(0)), sub41_55: sh(en(1)), b55_60: sh(en(2)), b60_150: sh(en(3)), b150_500: sh(en(4)), b500_2k: sh(en(5)), b2_6k: sh(en(6)), b6_16k: sh(en(7)), top2_16k: sh(en(6) + en(7)),
  w150_500: +(side[4] / Math.max(1e-12, en(4))).toFixed(3), w500_2k: +(side[5] / Math.max(1e-12, en(5))).toFixed(3), w2_6k: +(side[6] / Math.max(1e-12, en(6))).toFixed(3),
  crest: +(20 * Math.log10(pk / Math.sqrt(ss / L.length))).toFixed(1), crest999: (() => { const a = Float32Array.from(L, (x, i) => Math.abs((x + R[i]) / 2)).sort(); const q = a[Math.floor(a.length * 0.999)], at = L.findIndex((x, i) => Math.abs((x + R[i]) / 2) === pk); return { q: +(20 * Math.log10(q / Math.sqrt(ss / L.length))).toFixed(1), pkAt: +(at / 48000).toFixed(2) }; })(), rmsdB: +(10 * Math.log10(ss / L.length)).toFixed(1) }));
process.exit(0);
