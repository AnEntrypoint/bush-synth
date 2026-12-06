import fs from "fs";
const H = await import("./harness.mjs");
const P = JSON.parse(fs.readFileSync(process.env.CAP));
H.setRoom0(P.kit.A.origin - 20000);
const A = H.startRack(P, "A");
{ const t0 = performance.now(); while (!A.node?.proc?.host?.w && performance.now() - t0 < 30000) { await H.run(0.02); await new Promise((r) => setImmediate(r)); } }
await H.run(20 - H.now() / 1000);
const secs = +process.env.SECS, blocks = Math.round(secs * 48000 / 128), out = new Float32Array(blocks * 128), lv = [];
for (let b = 0; b < blocks; b++) { await H.run(128 / 48000); out.set(A.lastOut, b * 128);
  if (b % 375 === 0) { const r = A.api.readout(), row = {}; for (const k in r.parts || {}) row[k] = +(r.parts[k].rms || 0).toFixed(5); row.kit = +(r.kit?.rms || 0).toFixed(5); lv.push(row); } }
fs.writeFileSync(process.env.OUT, Buffer.from(out.buffer));
fs.writeFileSync(process.env.OUT + ".lv.json", JSON.stringify(lv));
