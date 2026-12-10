import fs from "fs";
const { capFor } = await import("./mkcap.mjs");
const H = await import("./harness.mjs");
let bar0 = 0; const IDX = +(process.env.IDX ?? 8); for (let i = 0; i < IDX; i++) bar0 += capFor(i, bar0).bars;
const r = capFor(IDX, bar0), AT = 1e8, bed = r.cap.parts.find((p) => p.id === "bed");
H.setRoom0(AT - 20000);
const params = { kit: { ...r.cap.kit, A: { ...(r.cap.kit.A || {}), tracks: {} }, B: null }, parts: [{ ...bed, origin: AT - 20000 + 2000, ...(process.env.PAT ? { pattern: process.env.PAT } : {}) }] };
const A = H.startRack(params, "held");
{ const t0 = performance.now(); while (!A.node?.proc?.host?.w && performance.now() - t0 < 30000) { await H.run(0.02); await new Promise((q) => setImmediate(q)); } }
const SECS = 10, blocks = Math.round(SECS * 48000 / 128), out = new Float32Array(blocks * 128);
const dbg = []; for (let b = 0; b < blocks; b++) { await H.run(128 / 48000); out.set(A.lastOut, b * 128); if (b % 94 === 0 && process.env.DBG) { const v = Object.values(A.node.proc.v)[0]; dbg.push(v && v.sub && v.sub.ui.on != null ? String(v.F[v.sub.ui.on >> 2]) : "-"); } } if (process.env.DBG) console.log(dbg.join(" "));
const win = 12000, rows = [];
for (let w = 0; w * win < out.length; w++) { let e = 0; for (let i = w * win; i < (w + 1) * win && i < out.length; i++) e += out[i] * out[i]; rows.push(Math.round(10 * Math.log10(e / win + 1e-20))); }
if (process.env.OUT) fs.writeFileSync(process.env.OUT, Buffer.from(out.buffer));
console.log(JSON.stringify({ pattern: params.parts[0].pattern.split(/\s+/).length + " steps, one chord held", bpm: bed.bpm, loopS: +(params.parts[0].pattern.trim().split(/\s+/).length * 15 / bed.bpm).toFixed(2), dbPerQuarterSec: rows.join(" ") }));
process.exit(0);
