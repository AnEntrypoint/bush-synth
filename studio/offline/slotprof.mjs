process.env.RACK ??= "next";
const H = await import("./harness.mjs");
import fs from "fs";
const P = JSON.parse(fs.readFileSync(process.env.CAP));
H.setRoom0(P.kit.A.origin + 2000);
const A = H.startRack(P, "A");
{ const t0 = performance.now(); while (!A.node?.proc?.host?.w && performance.now() - t0 < 30000) { await H.run(0.05); await new Promise((r) => setImmediate(r)); } }
await H.run(20);
const pr = A.node.proc, T = {}, who = new Map();
const wrapW = (w, name) => { if (w.__p) return; w.__p = 1; const c = w.compute.bind(w); w.compute = (...a) => { const t0 = performance.now(); const r = c(...a); T[name] = (T[name] ?? 0) + performance.now() - t0; return r; }; };
let tot = 0; const pp = pr.process.bind(pr);
pr.process = (i, o, x) => { for (const v of Object.values(pr.voices ?? pr.v ?? {})) {} const t0 = performance.now(); const r = pp(i, o, x); tot += performance.now() - t0; return r; };
const wrapped = new Set();
const scan = () => { const seen = new Set(); const walk = (o, path, d) => { if (!o || typeof o !== "object" || d > 4 || seen.has(o) || ArrayBuffer.isView(o)) return; seen.add(o); const proto = Object.getPrototypeOf(o); if (proto && typeof proto.runSlot === "function" && !wrapped.has(proto)) { wrapped.add(proto); const f = proto.runSlot; proto.runSlot = function () { const t0 = performance.now(); const r = f.call(this); const nm = (this.key ?? "?") + (this.slot?.idle ? "(idle)" : ""); T[nm] = (T[nm] ?? 0) + performance.now() - t0; return r; }; } for (const k of Object.keys(o)) if (k !== "w" && k !== "F" && k !== "host") walk(o[k], path + "." + k, d + 1); }; walk(pr, "proc", 0); };
scan(); const S = +(process.env.SECS || 20);
await H.run(S, () => scan());
const out = { total: +(tot / (S * 10)).toFixed(2) }; for (const k in T) out[k] = +(T[k] / (S * 10)).toFixed(2);
console.log(JSON.stringify(out));
