process.env.RACK ??= "next";
const H = await import("./harness.mjs");
const M = await import("./mkcap.mjs");
const plan = await import("../../scripts/live/gen/plan.js"), g = await import("../../scripts/live/gen/index.js");
import fs from "fs";
const G0 = plan.resolve(JSON.parse(fs.readFileSync("../../scripts/lib/data/guide.json")), {});
const CY = +(process.env.CYCLE ?? 0), FRAC = +(process.env.FRAC || 1);
let bar0 = 0, bad = 0; const rows = [];
for (let i = 0; i < 400; i++) { const s = g.plan(G0, i, bar0); if (s.cycle > CY) break;
  if (s.cycle === CY) {
    const r = M.capFor(i, bar0), P = r.cap; H.setRoom0(P.kit.A.origin - 2000);
    const A = H.startRack(P, "s" + i);
    { const t0 = performance.now(); while (!A.node?.proc?.host?.w && performance.now() - t0 < 30000) { await H.run(0.05); await new Promise((q) => setImmediate(q)); } }
    const pr = A.node.proc, pp = pr.process.bind(pr); let nan = 0, peak = 0, acc = 0, n = 0; const sec = [];
    pr.process = (ins, outs, x) => { const ret = pp(ins, outs, x); for (const o of outs) for (const ch of o) for (let k = 0; k < ch.length; k++) { const v = ch[k]; if (!Number.isFinite(v)) nan++; else { const a = Math.abs(v); if (a > peak) peak = a; acc += v * v; n++; } } return ret; };
    await H.run(2.5); acc = 0; n = 0;
    const dur = r.bars * 240 / r.bpm * FRAC;
    await H.run(dur, () => { sec.push(n ? Math.sqrt(acc / n) : 0); acc = 0; n = 0; });
    const silent = sec.filter((v) => v < 1e-4).length, db = (v) => +(20 * Math.log10(v + 1e-12)).toFixed(1);
    const fault = nan > 0 || peak > 4 || silent > 1;
    if (fault) bad++;
    rows.push({ idx: i, name: r.name, bars: r.bars, secs: +dur.toFixed(1), nan, peak: +peak.toFixed(3), silent_s: silent, rms_db_min: db(Math.min(...sec)), rms_db_med: db(sec.slice().sort((a, b) => a - b)[sec.length >> 1] ?? 0), fault });
    try { A.node.disconnect?.(); } catch {}
  }
  bar0 += s.bars; }
console.log(JSON.stringify({ cycle: CY, bad, rows }));
process.exit(bad ? 1 : 0);
