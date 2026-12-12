import fs from "fs";
const [cap, from, nblk, runs, ...vars] = process.argv.slice(2);
const B = 128, I = JSON.parse(fs.readFileSync(cap + "/index.json")), r = I.insts[0];
const Z = r.zones.length, NI = r.NI, NO = r.NO, row = Z + (NI + NO) * B, N = +nblk, F = +from;
const fd = fs.openSync(cap + "/i0.f32", "r");
const Zs = new Float32Array(N * Z), Xs = new Float32Array(N * NI * B), Ys = new Float32Array(N * NO * B), rb = new Float32Array(row);
for (let b = 0; b < N; b++) { fs.readSync(fd, new Uint8Array(rb.buffer), 0, row * 4, (F + b) * row * 4); Zs.set(rb.subarray(0, Z), b * Z); Xs.set(rb.subarray(Z, Z + NI * B), b * NI * B); Ys.set(rb.subarray(Z + NI * B), b * NO * B); }
const rk = fs.readFileSync("/tmp/kw/rbase/rack.mjs", "utf8"); const fm64 = rk.match(/FASTMATH_B64 = "([^"]+)"/)[1];
const fm = new WebAssembly.Instance(new WebAssembly.Module(Buffer.from(fm64, "base64")), { env: { pow: Math.pow, sin: Math.sin, cos: Math.cos, log: Math.log, tan: Math.tan } }).exports;
const env = { _cosf: fm._cosf, _expf: fm._expf, _logf: fm._logf, _powf: fm._powf, _sinf: fm._sinf, _tanf: fm._tanf, _tanhf: fm._tanhf };
const mk = (file) => {
  const c = JSON.parse(fs.readFileSync(file)); const w = new WebAssembly.Instance(new WebAssembly.Module(Buffer.from(c.wasm, "base64")), { env }).exports;
  const map = {}; const walk = (x) => { if (Array.isArray(x)) x.forEach(walk); else if (x && typeof x === "object") { if (x.address && x.index != null) map[x.address.replace(/^.*?\/(s\d+\/)/, "$1")] = x.index; Object.values(x).forEach(walk); } }; walk(c.meta.ui);
  const zi = r.zones.map((n) => map[n.replace(/^.*?\/(s\d+\/)/, "$1")] ?? -1);
  const mem = w.memory; let p = Math.ceil(c.meta.size / 16) * 16; const need = p + (NI + NO) * (B * 4 + 4) + 64;
  if (mem.buffer.byteLength < need) mem.grow(Math.ceil((need - mem.buffer.byteLength) / 65536));
  const ip = p, op = ip + NI * 4, d0 = op + NO * 4 + 16; const H32 = new Int32Array(mem.buffer), HF = new Float32Array(mem.buffer);
  for (let i = 0; i < NI; i++) H32[ip / 4 + i] = d0 + i * B * 4; for (let o = 0; o < NO; o++) H32[op / 4 + o] = d0 + (NI + o) * B * 4;
  w.init(0, 48000);
  return { w, zi, ip, op, d0, HF, miss: zi.filter((x) => x < 0).length };
};
const V = vars.map((v) => ({ name: v, ...mk(v.includes("/") ? v : `/tmp/kw/main-${v}.json`), t: [] }));
const run = (v, check) => {
  v.w.instanceClear(0); const last = new Float32Array(Z).fill(NaN); let e = 0, s = 0, ew = [], sw = [], we = 0, ws = 0; const W = Math.round(2 * 48000 / B);
  let t = 0;
  for (let b = 0; b < N; b++) {
    for (let k = 0; k < Z; k++) { const x = Zs[b * Z + k]; if (x !== last[k] && v.zi[k] >= 0) { v.w.setParamValue(0, v.zi[k], x); last[k] = x; } }
    v.HF.set(Xs.subarray(b * NI * B, (b + 1) * NI * B), v.d0 / 4);
    const c0 = process.cpuUsage(); v.w.compute(0, B, v.ip, v.op); const c1 = process.cpuUsage(c0); t += c1.user + c1.system;
    if (check) { const o0 = v.d0 / 4 + NI * B; for (let j = 0; j < NO * B; j++) { const y = Ys[b * NO * B + j], d = v.HF[o0 + j] - y; we += d * d; ws += y * y; } if ((b + 1) % W === 0) { ew.push(we); sw.push(ws); e += we; s += ws; we = ws = 0; } }
  }
  return { ms: t / 1000, ew, sw, e, s };
};
const db = (e, s) => +(10 * Math.log10(e / Math.max(s, 1e-30))).toFixed(1);
const out = {};
for (const v of V) { const k = run(v, true); const win = k.ew.map((e, i) => db(e, k.sw[i])).filter((x, i) => k.sw[i] > 1e-6 * W2()); win.sort((a, b) => a - b); out[v.name] = { miss: v.miss, nullWorst: win[win.length - 1], nullMed: win[win.length >> 1], nullWhole: db(k.e, k.s) }; }
function W2() { return 1; }
for (let k = 0; k < +runs; k++) for (const v of (k % 2 ? [...V].reverse() : V)) v.t.push(run(v, false).ms);
const rt = N * B / 48;
for (const v of V) { const s = [...v.t].sort((a, b) => a - b); out[v.name].pct = s.map((x) => +(100 * x / rt).toFixed(2)); out[v.name].median = +(100 * s[s.length >> 1] / rt).toFixed(2); out[v.name].min = +(100 * s[0] / rt).toFixed(2); }
console.log(JSON.stringify(out));
