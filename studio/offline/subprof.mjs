process.env.RACK ??= "next";
const H = await import("./harness.mjs");
import fs from "fs";
const P = JSON.parse(fs.readFileSync(process.env.CAP));
H.setRoom0(P.kit.A.origin + 2000);
const A = H.startRack(P, "A");
{ const t0 = performance.now(); while (!A.node?.proc?.host?.w && performance.now() - t0 < 30000) { await H.run(0.05); await new Promise((r) => setImmediate(r)); } }
const pr = A.node.proc, h = pr.host;
if (process.env.LIST) { console.log(JSON.stringify(Object.keys(h.L.subs))); process.exit(0); }
await H.run(+(process.env.WARM || 25));
const off = (process.env.OFF || "").split(",").filter(Boolean).map((k) => h.L.subs[k]?.ui?.on).filter((x) => x != null);
let t = 0; const pp = pr.process.bind(pr);
pr.process = (i, o, x) => { for (const u of off) h.F[u >> 2] = 0; const t0 = performance.now(); const r = pp(i, o, x); t += performance.now() - t0; return r; };
const S = +(process.env.SECS || 30); await H.run(S);
console.log(JSON.stringify({ off: process.env.OFF || "", n: off.length, cost: +(t / (S * 10)).toFixed(2) }));
