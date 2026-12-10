import fs from "fs";
const H = await import("./harness.mjs");
const P = JSON.parse(fs.readFileSync(process.env.CAP));
H.setRoom0(P.kit.A.origin + 2000);
const A = H.startRack(P, "A");
{ const t0 = performance.now(); while (!A.node?.proc?.host?.w && performance.now() - t0 < 30000) { await H.run(0.05); await new Promise((r) => setImmediate(r)); } }
await H.run(Math.max(0.05, +(process.env.WARM || 25) - H.now() / 1000));
const SECS = +(process.env.SECS || 20), blocks = Math.round(SECS * 48000 / 128), out = new Float32Array(blocks * 128);
for (let b = 0; b < blocks; b++) { await H.run(128 / 48000); out.set(A.lastOut, b * 128); }
fs.writeFileSync(process.env.OUT, Buffer.from(out.buffer)); console.log("wrote", process.env.OUT, blocks); process.exit(0);
