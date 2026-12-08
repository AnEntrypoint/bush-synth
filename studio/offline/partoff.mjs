process.env.RACK ??= "next";
const H = await import("./harness.mjs");
import fs from "fs";
const P = JSON.parse(fs.readFileSync(process.env.CAP));
H.setRoom0(P.kit.A.origin + 2000);
const A = H.startRack(P, "A");
{ const t0 = performance.now(); while (!A.node?.proc?.host?.w && performance.now() - t0 < 30000) { await H.run(0.05); await new Promise((r) => setImmediate(r)); } }
await H.run(20);
const pr = A.node.proc, pp = pr.process.bind(pr); let bt = [];
pr.process = (i, o, x) => { const t0 = performance.now(); const r = pp(i, o, x); bt.push(performance.now() - t0); return r; };
const S = +(process.env.SECS || 8);
const meas = async () => { bt = []; await H.run(S); const s = bt.slice().sort((a, b) => a - b); return +(s[s.length >> 1] * s.length / (S * 10)).toFixed(2); };
const V = Object.values(pr.v ?? {}).filter((v) => v.key);
const awake = V.filter((v) => v.lastAct != null && v.t - v.lastAct < 4 * 48000);
const out = { base: await meas() };
for (let r = 0; r < +(process.env.REPS || 3); r++) for (const v of awake) { const b = await meas(); v.shed = true; await H.run(0.5); const d = b - await meas(); v.shed = false; await H.run(0.5); (out[v.key] ??= []).push(+d.toFixed(2)); }
for (const k in out) if (Array.isArray(out[k])) { const s = out[k].slice().sort((a, b) => a - b); out[k] = s[s.length >> 1]; }
out.base2 = await meas();
console.log(JSON.stringify(out));
