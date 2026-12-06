// studio/offline/cost.mjs: whole-rack worklet cost on one section (params.json), the number to beat before an install.
// RACKFILE=/path/x.mjs node cost.mjs  (x.mjs = a rack program + "export { PROC, RACK, VOICES, PROC_NAME };")
// Prints the worklet's process() share of realtime and every part's mean level from the rack's own readout.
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
stage = "warm"; console.log("start", H.now()/1000); stage = "measure";
const pr = A.node.proc, pp = pr.process.bind(pr); let t = 0;
pr.process = (i, o, x) => { const t0 = performance.now(); const r = pp(i, o, x); t += performance.now() - t0; return r; };
const lv = {}; const add = (k, v) => { if (typeof v === "number" && v > 0) (lv[k] ??= []).push(v); };
const secs = +(process.env.SECS || 20);
const meter = await H.run(secs, () => { const r = A.api.readout(); add("kit", r.kit?.rms); for (const k in r.parts) add(k, r.parts[k].rms); add("out", r.out); });
const r = A.api.readout();
const parts = {}; for (const k in lv) parts[k] = +(20 * Math.log10(lv[k].reduce((s, x) => s + x, 0) / lv[k].length)).toFixed(2);
console.log(JSON.stringify({ cost: +(t / (secs * 10)).toFixed(2), mixdB: meter.join(","), parts, shed: r.load?.shed, state: r.state }));
for (const l of H.logs.slice(-(+process.env.LOGS || 4))) console.log("log", l.join(" "));
done = true; realCT(wd);
