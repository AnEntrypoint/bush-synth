globalThis.__coralFMProbe = { on: process.env.FM !== "0" };
import fs from "fs"; import crypto from "crypto";
const OUT = process.env.OUT; fs.mkdirSync(OUT, { recursive: true });
const SL = JSON.parse(fs.readFileSync(new URL("../.rackwasm-next-slots.json", import.meta.url))), KT = JSON.parse(fs.readFileSync(new URL("../.rackwasm-next.json", import.meta.url)));
const byHash = {}; const sha = (u8) => crypto.createHash("sha1").update(u8).digest("hex");
byHash[sha(Buffer.from(KT.wasm, "base64"))] = { key: KT.src, meta: KT.meta };
for (const k in SL) byHash[sha(Buffer.from(SL[k].wasm, "base64"))] = { key: k, meta: SL[k].meta };
const zonesOf = (ui, acc = []) => { for (const x of ui || []) { if (x.items) zonesOf(x.items, acc); else if (x.index != null) acc.push([x.address, x.index]); } return acc; };
const W = WebAssembly, tag = new WeakMap(), insts = []; let REC = true, MEAS = false;
const bytesOf = (b) => new Uint8Array(b.buffer ? b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) : b);
const M0 = W.Module, I0 = W.Instance;
W.Module = class extends M0 { constructor(b) { super(b); const i = byHash[sha(bytesOf(b))]; if (i) tag.set(this, i); } };
W.Instance = class { constructor(m, imp) {
  const inst = new I0(m, imp), info = tag.get(m); if (!info) return inst;
  const id = insts.length, ex = inst.exports, zones = zonesOf(info.meta.ui), NI = info.meta.inputs, NO = info.meta.outputs;
  const rec = { id, key: info.key, NI, NO, zones: zones.map((z) => z[0]), blocks: 0, start: null, clears: [], fd: null };
  insts.push(rec);
  const E = {}; for (const k in ex) E[k] = ex[k];
  E.instanceClear = (d) => { if (REC) rec.clears.push(rec.blocks); return ex.instanceClear(d); };
  E.compute = (d, n, ip, op) => {
    if (!REC) return ex.compute(d, n, ip, op);
    if (n !== 128) throw new Error("block " + n);
    const F = new Float32Array(ex.memory.buffer), I32 = new Int32Array(ex.memory.buffer);
    const row = new Float32Array(zones.length + (NI + NO) * 128);
    for (let z = 0; z < zones.length; z++) row[z] = F[zones[z][1] >> 2];
    for (let c = 0; c < NI; c++) { const q = I32[(ip >> 2) + c] >> 2; row.set(F.subarray(q, q + 128), zones.length + c * 128); }
    const r = ex.compute(d, n, ip, op); const F2 = new Float32Array(ex.memory.buffer), I2 = new Int32Array(ex.memory.buffer);
    for (let c = 0; c < NO; c++) { const q = I2[(op >> 2) + c] >> 2; row.set(F2.subarray(q, q + 128), zones.length + (NI + c) * 128); }
    rec.fd ??= fs.openSync(`${OUT}/i${id}.f32`, "w"); fs.writeSync(rec.fd, new Uint8Array(row.buffer)); if (MEAS && rec.start == null) rec.start = rec.blocks; rec.blocks++; return r;
  };
  return { exports: E };
} };
const H = await import("./harness.mjs");
const P = JSON.parse(fs.readFileSync(process.env.CAP));
H.setRoom0(P.kit.A.origin + 2000);
const A = H.startRack(P, "A");
{ const t0 = performance.now(); while (!A.node?.proc?.host?.w && performance.now() - t0 < 30000) { await H.run(0.05); await new Promise((r) => setImmediate(r)); } }
await H.run(Math.max(0.05, +(process.env.WARM || 25) - H.now() / 1000));
const pr = A.node.proc, pp = pr.process.bind(pr), bt = [];
pr.process = (i, o, x) => { const t0 = performance.now(); const r = pp(i, o, x); bt.push(performance.now() - t0); return r; };
const mix = []; MEAS = true;
const secs = +(process.env.SECS || 40), blocks = Math.round(secs * 48000 / 128);
for (let b = 0; b < blocks; b++) { await H.run(128 / 48000); mix.push(Float32Array.from(A.lastOut)); }
REC = false;
const m = new Float32Array(mix.length * 128); mix.forEach((x, i) => m.set(x, i * 128)); fs.writeFileSync(`${OUT}/mix.f32`, new Uint8Array(m.buffer));
for (const r of insts) if (r.fd != null) fs.closeSync(r.fd);
fs.writeFileSync(`${OUT}/index.json`, JSON.stringify({ blocks, insts: insts.filter((r) => r.blocks).map(({ fd, ...r }) => r) }));
console.log(JSON.stringify({ blocks, insts: insts.filter((r) => r.blocks).map((r) => [r.id, r.key, r.blocks, r.start, r.clears.length]) }));
