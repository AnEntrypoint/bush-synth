import fs from "fs";
process.env.RACK ??= "next";
const H = await import("./harness.mjs");
const cap = process.argv[2] || "cap-2762.json", dropAt = +(process.argv[3] || 36), mode = process.argv[4] || "restart";
const S = JSON.parse(fs.readFileSync(cap)), bpm = S.kit.bpm, barMs = 240000 / bpm, org = S.kit.A.origin, LEAD = 9000, WIN = 6000;
H.setRoom0(org - LEAD);
const A = H.startRack(S, "A");
let wrapped = null, drop = false, cnt = null, next = LEAD, trueWas = 0, trueAcc = 0, procs = 0, prevTrue = {}, boots = 0;
const rows = [];
const wrap = () => { const p = A.node?.proc; if (!p || wrapped === p) return; wrapped = p; procs++; prevTrue = {};
  const pm = p.port.postMessage.bind(p.port); p.port.postMessage = (m) => (drop ? undefined : pm(m));
  const g = p.process.bind(p);
  p.process = (i, o, x) => { const r = g(i, o, x); const oc = p.kit?.oc || {}; for (const id in oc) { const n = oc[id].n; trueAcc += Math.max(0, n - (prevTrue[id] ?? 0)); prevTrue[id] = n; } return r; }; };
const total = Math.min(S.kit.A.bars * barMs, 84000);
const blocksPerStep = 0.25;
for (let t = 0; t < (LEAD + total) / 1000; t += blocksPerStep) {
  await H.run(blocksPerStep, null); wrap();
  const now = H.now(), r = A.api.readout();
  if (mode === "restart") { if (!drop && now - LEAD > dropAt * 1000 && (r.restarts ?? 0) === 0) drop = true; if (drop && (r.restarts ?? 0) > 0) drop = false; }
  if (mode === "shed" && now - LEAD > dropAt * 1000 && !boots && A.node?.proc) { A.node.proc.boot = 3; boots = 1; }
  if (now >= next) { next += WIN; const on = r.kit?.on ?? {};
    let per = {}, sum = null;
    if (cnt) { const bars = ((now - cnt.at) / 1000) * bpm / 240; for (const [k, n] of Object.entries(on)) { const d = n - (cnt.on[k] ?? n); if (d > 0) per[k] = Math.round((d / bars) * 10) / 10; } sum = Math.round(Object.values(per).reduce((a, x) => a + x, 0) * 10) / 10; }
    rows.push({ t: +((now - LEAD) / 1000).toFixed(1), bar: +((now - LEAD) / barMs).toFixed(1), state: r.state, kit: r.kit?.state ?? (r.kit?.on ? "running" : "?"), restarts: r.restarts ?? 0, why: r.restartWhy, onSum: Object.values(on).reduce((a, x) => a + x, 0), watchHitsPerBar: sum, watchLanes: Object.keys(per).length, trueHitsInWindow: trueAcc, shed: (r.load?.shed || []).join(","), pct: r.load?.pct });
    trueAcc = 0; cnt = { at: now, on: { ...on } }; }
}
for (const x of rows) console.log(JSON.stringify(x));
const bad = rows.filter((x) => x.watchHitsPerBar === 0 && x.trueHitsInWindow > 0);
console.log(JSON.stringify({ cap, mode, bpm, processorsSeen: procs, zeroWindows: rows.filter((x) => x.watchHitsPerBar === 0).map((x) => x.bar), zeroWindowsWhileDrumsPlayed: bad.map((x) => ({ bar: x.bar, trueHits: x.trueHitsInWindow })), logs: H.logs.slice(0, 6) }));
process.exit(0);
