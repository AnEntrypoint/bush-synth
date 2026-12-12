process.env.RACK ??= "next";
const realST = setTimeout, realCT = clearTimeout; let stage = "load", done = false;
const wd = realST(() => { console.log(JSON.stringify({ stalled: stage, at: H?.now?.() / 1000 })); for (const l of (H?.logs ?? []).slice(-8)) console.log("log", l.join(" ")); process.exit(3); }, +(process.env.WALL || 120) * 1000); wd.unref?.();
process.on("exit", (c) => { if (!done && c !== 3) console.log(JSON.stringify({ stalled: stage, exit: c })); });
var H = await import("./harness.mjs"); stage = "build";
import fs from "fs";
const P = JSON.parse(fs.readFileSync(process.env.CAP || new URL("./params.json", import.meta.url)));
H.setRoom0(P.kit.A.origin + 2000);
const A = H.startRack(P, "A");
{ const t0 = performance.now(); while (!A.node?.proc?.host?.w && performance.now() - t0 < 30000) { await H.run(0.05); await new Promise((r) => setImmediate(r)); } }
await H.run(Math.max(0.05, +(process.env.WARM || 20) - H.now() / 1000));
{ const OFF = (process.env.OFF || "").split(",").filter(Boolean); if (OFF.length) { const pr0 = A.node.proc; const hold = () => { for (const v of Object.values(pr0.v ?? {})) if (v.key && OFF.some((o) => v.key.includes(o))) v.shed = true; }; hold(); A.__hold = hold; } }
stage = "warm"; console.log("start", H.now()/1000); stage = "measure";
const pr = A.node.proc, pp = pr.process.bind(pr); let t = 0; const bt = []; const ST = {}; const seen = new Set(); const wrap = (o, name, d = 0) => { if (!o || typeof o !== "object" || seen.has(o) || d > 4) return; seen.add(o); if (o.w && typeof o.w.compute === "function" && !o.w.__w) { const w0 = o.w, c = w0.compute.bind(w0), nm = name; const f = (...a) => { const t0 = performance.now(); const r = c(...a); ST[nm] = (ST[nm] || 0) + performance.now() - t0; return r; }; const W = Object.create(null); for (const k in w0) W[k] = typeof w0[k] === "function" ? w0[k].bind(w0) : w0[k]; W.compute = f; W.__w = 1; try { o.w = W; } catch (e) {} } for (const k of Object.keys(o)) { const v = o[k]; if (v && typeof v === "object" && !ArrayBuffer.isView(v) && !(v instanceof ArrayBuffer)) wrap(v, name + "." + (v.key || k), d + 1); } }; wrap(pr, "proc"); if (process.env.KOFF) { const K = pr.kit, ids = Object.keys(K.v || K.lanes || {}); console.log("kitkeys", Object.keys(K).join(","), "lanes", ids.join(",")); const kill = () => { for (const V of Object.values(K.v || {})) if (V.ui && V.ui.on != null && (process.env.KOFF === "all" || process.env.KOFF.split(",").some((o) => (V.key || V.id || "").includes(o)))) { V.__off = 1; pr.host.F[V.ui.on >> 2] = 0; } }; A.__kill = kill; }
pr.process = (i, o, x) => { const t0 = performance.now(); const r = pp(i, o, x); const d = performance.now() - t0; t += d; bt.push(d); return r; };
const lv = {}; const add = (k, v) => { if (typeof v === "number" && v > 0) (lv[k] ??= []).push(v); };
const secs = +(process.env.SECS || 20);
const meter = await H.run(secs, () => { A.__hold?.(); A.__kill?.(); const r = A.api.readout(); add("kit", r.kit?.rms); for (const k in r.parts) add(k, r.parts[k].rms); add("out", r.out); { const sn = r.kit?.snare; if (sn?.held != null) { (lv.__sh ??= []).push(sn.held); (lv.__sr ??= []).push(sn.ride ?? 0); } } });
const r = A.api.readout();
const SN = lv.__sh ? { snare_vs_kick_db: +(lv.__sh.reduce((a, b) => a + b, 0) / lv.__sh.length).toFixed(1), ceiling_cut_db: +(lv.__sr.reduce((a, b) => a + b, 0) / lv.__sr.length).toFixed(1) } : null; delete lv.__sh; delete lv.__sr;
const parts = {}; for (const k in lv) parts[k] = +(20 * Math.log10(lv[k].reduce((s, x) => s + x, 0) / lv[k].length)).toFixed(2);
console.log(JSON.stringify({ snare: SN, cost: +(t / (secs * 10)).toFixed(2), costMed: +(bt.slice().sort((a, b) => a - b)[bt.length >> 1] * bt.length / (secs * 10)).toFixed(2), mixdB: meter.join(","), parts, shed: r.load?.shed, state: r.state }));
for (const l of H.logs.slice(-(+process.env.LOGS || 4))) console.log("log", l.join(" "));
console.log(JSON.stringify(Object.fromEntries(Object.entries(ST).sort((a,b)=>b[1]-a[1]).map(([k,v])=>[k,+(v/(secs*10)).toFixed(2)])))); done = true; realCT(wd);
