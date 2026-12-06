import fs from "fs";
const H = await import("./harness.mjs");
const P = JSON.parse(fs.readFileSync(process.env.CAP));
const SWITCH = !!process.env.SWITCH, bpm = 136, bar = 240 / bpm, half = 16, drift = 2;
const bub = () => P.parts.find((p) => p.id === "bubble"), full = bub().phaser;
if (SWITCH) bub().phaser = 0;
H.setRoom0(P.kit.A.origin);
const A = H.startRack(P, "A");
{ const t0 = performance.now(); while (!A.node?.proc?.host?.w && performance.now() - t0 < 30000) { await H.run(0.05); await new Promise((r) => setImmediate(r)); } }
await H.run(Math.max(0.05, 1 - H.now() / 1000));
const pr = A.node.proc, pp = pr.process.bind(pr); let t = 0;
pr.process = (i, o, x) => { const t0 = performance.now(); const r = pp(i, o, x); t += performance.now() - t0; return r; };
const secs = 32 * bar - 1.5; let el = 0;
while (el < secs) { const step = Math.min(0.4, secs - el); await H.run(step); el += step;
  const b = H.now() / 1000 / bar; if (SWITCH) { const v = b < half ? 0 : b < half + drift ? full * (b - half) / drift : full; const r3 = Math.round(v * 1000) / 1000; if (r3 !== bub().phaser) { bub().phaser = r3; A.api.update(JSON.parse(JSON.stringify(P)), false); } } }
const r = A.api.readout();
console.log(JSON.stringify({ cost: +(t / (secs * 10)).toFixed(2), secs: +secs.toFixed(1), shed: r.load?.shed, state: r.state, phEnd: bub().phaser }));
process.exit(0);
