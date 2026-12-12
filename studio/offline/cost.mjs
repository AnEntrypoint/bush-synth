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
const pr = A.node.proc, pp = pr.process.bind(pr); let t = 0; const bt = [];
const RB = new Float32Array(4096); let rs = 0; const rt = []; const refK = () => { const t0 = performance.now(); let a = 0.1; for (let k = 0; k < 6; k++) for (let j = 0; j < 4096; j++) { a = a * 0.9997 + Math.sin(j * 0.01 + a) * 0.3; RB[j] = RB[j] * 0.5 + a; } rs += RB[7]; rt.push(performance.now() - t0); };
let nb = 0; pr.process = (i, o, x) => { if ((nb++ & 7) === 0) refK(); const t0 = performance.now(); const r = pp(i, o, x); const d = performance.now() - t0; t += d; bt.push(d); return r; };
const lv = {}; const add = (k, v) => { if (typeof v === "number" && v > 0) (lv[k] ??= []).push(v); };
const secs = +(process.env.SECS || 20);
const meter = await H.run(secs, () => { A.__hold?.(); const r = A.api.readout(); add("kit", r.kit?.rms); for (const k in r.parts) add(k, r.parts[k].rms); add("out", r.out); { const sn = r.kit?.snare; if (sn?.held != null) { (lv.__sh ??= []).push(sn.held); (lv.__sr ??= []).push(sn.ride ?? 0); } } });
const r = A.api.readout();
const SN = lv.__sh ? { snare_vs_kick_db: +(lv.__sh.reduce((a, b) => a + b, 0) / lv.__sh.length).toFixed(1), ceiling_cut_db: +(lv.__sr.reduce((a, b) => a + b, 0) / lv.__sr.length).toFixed(1) } : null; delete lv.__sh; delete lv.__sr;
const parts = {}; for (const k in lv) parts[k] = +(20 * Math.log10(lv[k].reduce((s, x) => s + x, 0) / lv[k].length)).toFixed(2);
console.log(JSON.stringify({ snare: SN, cost: +(t / (secs * 10)).toFixed(2), costMed: +(bt.slice().sort((a, b) => a - b)[bt.length >> 1] * bt.length / (secs * 10)).toFixed(2), refMed: +rt.slice().sort((a, b) => a - b)[rt.length >> 1].toFixed(4), costNorm: +(bt.slice().sort((a, b) => a - b)[bt.length >> 1] * bt.length / (secs * 10) * (+(process.env.REF0 || 0.5)) / rt.slice().sort((a, b) => a - b)[rt.length >> 1]).toFixed(2), mixdB: meter.join(","), parts, shed: r.load?.shed, state: r.state }));
for (const l of H.logs.slice(-(+process.env.LOGS || 4))) console.log("log", l.join(" "));
done = true; realCT(wd);
