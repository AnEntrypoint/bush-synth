process.env.RACK = "next"; process.env.RACKFILE = process.env.RACKFILE || "";
const H = await import("./harness.mjs");
import fs from "fs";
const base = JSON.parse(fs.readFileSync("./params.json"));
const want = JSON.parse(fs.readFileSync("/tmp/gt/feel.json")).groove;
const SR = 48000;
async function render(role, nu) {
  const P = JSON.parse(JSON.stringify(base));
  const pat = "x . . . x . . . x . . . x . . .";
  for (const W of [P.kit.A, P.kit.B]) W.tracks = { [role]: Array(W.bars || 32).fill(pat) };
  const hs = P.kit.hits[role]; if (!hs) return null;
  P.kit.hits = { [role]: { ...hs, fx: { ...(hs.fx || {}), nu, hm: 0, hv: 0, pan: 0, room: 0, dw: 0 } } };
  P.kit.swing = 0; P.bass = { ...P.bass, playing: false, pattern: ". . . ." }; P.parts = [];
  H.setRoom0(P.kit.A.origin + 2000);
  const r = H.startRack(P, role + nu);
  const out = []; await H.run(4, () => {});
  const buf = []; const t0 = H.now() + P.kit.A.origin + 2000 - P.kit.A.origin;
  const orig = r.lastOut;
  // capture 3 s
  const blocks = Math.round(8 * SR / 128);
  for (let b = 0; b < blocks; b++) { await H.run(128 / SR); buf.push(Float32Array.from(r.lastOut)); }
  r.node.dead = true;
  const a = new Float32Array(buf.length * 128); buf.forEach((x, i) => a.set(x, i * 128));
  const stepMs = 60000 / P.kit.bpm / 4, pk = Math.max(...a.map(Math.abs)), th = pk * 0.08, offs = [];
  let quiet = 0;
  for (let i = 0; i < a.length; i++) { const v = Math.abs(a[i]); if (v < th * 0.25) quiet++; else if (v >= th && quiet > SR * 0.012) { const ms = t0 + i * 1000 / SR; let o = ms % stepMs; if (o > stepMs / 2) o -= stepMs; offs.push(o); quiet = 0; } else if (v >= th) quiet = 0; }
  return offs;
}
function lag(a, b, maxMs = 40) {
  const M = Math.round(maxMs * SR / 1000); let best = 0, bv = -Infinity;
  const ea = a.map(Math.abs), eb = b.map(Math.abs);
  for (let L = -M; L <= M; L++) { let s = 0; for (let i = M; i < ea.length - M; i += 2) s += ea[i] * eb[i + L]; if (s > bv) { bv = s; best = L; } }
  return best * 1000 / SR;
}
for (const role of Object.keys(want)) {
  const z = await render(role, 0), w = await render(role, want[role]);
  if (!z) { console.log(role, "no hits in this kit"); continue; }
  const med = (x) => { const y = [...x].sort((p, q) => p - q); return y[Math.floor(y.length / 2)]; };
  console.log(role.padEnd(7), "asked", want[role], "ms  measured", (med(w) - med(z)).toFixed(2), "ms  (hits", z.length, w.length, ")");
}
