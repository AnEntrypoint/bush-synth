process.env.RACK ??= "next";
const H = await import("./harness.mjs");
import fs from "fs";
const S = JSON.parse(fs.readFileSync(process.argv[2] || "./cap-steel.json"));
const T = +(process.argv[3] || 1);
for (const p of S.parts) if (p.id === (process.env.PART||"bubble")) p.gain = p.gain * T;
H.setRoom0(S.kit.A.origin - 500);
const A = H.startRack(S, "B");
let hooked = null, lane = null, ks = []; const rows = [], kinds = {};
const hook = () => { const p = A.node?.proc; if (!p || hooked === p) return; hooked = p;
  const f = p.port.postMessage.bind(p.port); p.port.postMessage = (m) => { if (m.type === "level") { kinds[m.unit ?? m.id ?? "?"] = 1; if (m.lanes) {} else if (m.id === (process.env.PART||"bubble")) { (globalThis.BR ??= []).push([+(H.now()/1000).toFixed(1), m.ride, m.held]); if (lane != null) rows.push([lane, m.rms, H.now() / 1000]); } } return f(m); };
  const k = p.kit.port.postMessage; p.kit.port.postMessage = (m) => { if (m.type === "level" && m.lanes) { ks.push(m.lanes.kick); if (ks.length > 6) ks.shift(); lane = Math.max(...ks); } return k(m); }; };
const secs = +(process.env.SECS || Math.min(400, S.kit.A.bars * 240 / S.kit.bpm + 2));
await H.run(secs, hook);
const db = (v) => 20 * Math.log10(Math.max(1e-6, v ?? 0));
const g = rows.map(([k, b]) => [db(k), db(b)]).filter(([k, b]) => k > -40 && b > -60).map(([k, b]) => b - k).sort((a, b) => a - b);
console.log("bub", JSON.stringify(globalThis.BR)); console.log("raw", JSON.stringify(rows.filter(r=>r[1]>1e-3).slice(0,12).map(([k,b])=>[+db(k).toFixed(1),+db(b).toFixed(1)])), "ks", JSON.stringify(ks.map(x=>+db(x).toFixed(1)))); console.log(JSON.stringify({ T, kinds: Object.keys(kinds), rows: rows.length, both: g.length, median: g.length ? +g[g.length >> 1].toFixed(1) : null, avg: g.length ? +(g.reduce((a, b) => a + b, 0) / g.length).toFixed(1) : null, max: g.length ? +g[g.length - 1].toFixed(1) : null, gain: S.parts.find((p) => p.id === (process.env.PART||"bubble"))?.gain }));
const grp = []; for (const [k, b, t] of rows) { if (db(k) <= -40 || db(b) <= -60) continue; const L = grp[grp.length - 1]; if (!L || t - L.t1 > 1.5) grp.push({ t0: t, t1: t, d: [] }); const G = grp[grp.length - 1]; G.t1 = t; G.d.push(db(b) - db(k)); }
console.log("groups", JSON.stringify(grp.map((G) => { const d = [...G.d].sort((x, y) => x - y); return { t: +G.t0.toFixed(1), n: d.length, top: +d[d.length - 1].toFixed(1), med: +d[d.length >> 1].toFixed(1) }; })));
