import fs from "fs";
const { capFor } = await import("./mkcap.mjs");
const GB = await import("/tmp/gb.mjs?" + Date.now());
const H = await import("./harness.mjs");
const IDX = +(process.env.IDX ?? 8), SECS = +(process.env.SECS ?? 40), STEP = 0.125;
let bar0 = 0; for (let i = 0; i < IDX; i++) bar0 += capFor(i, bar0).bars;
const r0 = capFor(IDX, bar0), AT = 1e8;
H.setRoom0(AT - 20000);
const guide = globalThis.__guide;
const objects = {}, G0 = r0.G0;
const ctx = { world: { state: {} }, place: { state: { music: { gen: 1, at: AT }, gen: r0.gen }, objects }, self: { session: {}, state: {} },
  now: () => Math.max(AT + 1000, AT - 20000 + H.now()), sleep() {}, spawn: (id, spec) => { objects[id] = { ...spec, audio: { ...spec.audio } }; } };
for (let i = 0; i < 4; i++) GB.update(ctx);
const P = () => objects["live-rack"].audio.params;
const A = H.startRack(P(), "A");
{ const t0 = performance.now(); while (!A.node?.proc?.host?.w && performance.now() - t0 < 30000) { await H.run(0.02); await new Promise((r) => setImmediate(r)); } }
await H.run(Math.max(0, 20 - H.now() / 1000));
let last = JSON.stringify(P()), pushes = 0;
const blocks = Math.round(SECS * 48000 / 128), out = new Float32Array(blocks * 128), per = Math.round(STEP * 48000 / 128), lv = [];
for (let b = 0; b < blocks; b++) {
  if (b % per === 0) { GB.update(ctx); const s = JSON.stringify(P()); if (s !== last) { last = s; pushes++; A.api.update(JSON.parse(s), false); } }
  await H.run(128 / 48000); out.set(A.lastOut, b * 128);
  if (b % 94 === 0) { const r = A.api.readout(), row = { t: +(b * 128 / 48000).toFixed(2) }; for (const k in r.parts || {}) row[k] = +(r.parts[k].rms || 0).toFixed(5); row.kit = +(r.kit?.rms || 0).toFixed(5); lv.push(row); }
}
let e = 0, bad = 0, pk = 0; for (const x of out) { if (!Number.isFinite(x)) { bad++; continue; } e += x * x; pk = Math.max(pk, Math.abs(x)); }
if (process.env.OUT) { fs.writeFileSync(process.env.OUT, Buffer.from(out.buffer)); fs.writeFileSync(process.env.OUT + ".lv.json", JSON.stringify(lv)); }
console.log(JSON.stringify({ idx: IDX, name: r0.name, bars: r0.bars, bpm: r0.bpm, pushes, rmsdB: +(10 * Math.log10(e / out.length + 1e-20)).toFixed(2), peak: +pk.toFixed(3), bad }));
process.exit(0);
