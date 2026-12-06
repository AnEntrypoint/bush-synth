process.env.RACK ??= "next";
const H = await import("./harness.mjs");
import fs from "fs";
const S = JSON.parse(fs.readFileSync(process.argv[2]));
const PART = process.env.PART || "zapfx";
if (process.env.SET) { const o = JSON.parse(process.env.SET); for (const p of S.parts) if (p.id === PART) Object.assign(p, o); }
H.setRoom0(S.kit.A.origin - 500);
const A = H.startRack(S, "B");
let hooked = null, lane = null, ks = [], wrapped = null, busy = 0, nb = 0; const rows = [];
const hook = () => { const p = A.node?.proc; if (!p) return;
  if (wrapped !== p) { wrapped = p; const g = p.process.bind(p); p.process = (i, o, x) => { const t = performance.now(); const r = g(i, o, x); busy += performance.now() - t; nb++; return r; }; }
  if (hooked === p) return; hooked = p;
  const f = p.port.postMessage.bind(p.port); p.port.postMessage = (m) => { if (m.type === "level" && !m.lanes && m.id === PART && lane != null) rows.push([lane, m.rms, m.peak, H.now() / 1000]); return f(m); };
  const k = p.kit.port.postMessage; p.kit.port.postMessage = (m) => { if (m.type === "level" && m.lanes) { ks.push(m.lanes.kick); if (ks.length > 6) ks.shift(); lane = Math.max(...ks); } return k(m); }; };
const secs = +(process.env.SECS || Math.min(120, S.kit.A.bars * 240 / S.kit.bpm + 2));
await H.run(secs, hook);
const db = (v) => 20 * Math.log10(Math.max(1e-6, v ?? 0));
const ok = rows.filter(([k, b]) => db(k) > -40 && db(b) > -60);
const g = ok.map(([k, b]) => db(b) - db(k)).sort((a, b) => a - b);
const cr = ok.filter(([k, b, pk]) => pk > 0).map(([k, b, pk]) => db(pk) - db(b)).sort((a, b) => a - b);
const grp = []; for (const [k, b, pk, t] of ok) { const L = grp[grp.length - 1]; if (!L || t - L.t1 > 1.5) grp.push({ t1: t, d: [] }); const G = grp[grp.length - 1]; G.t1 = t; G.d.push(db(b) - db(k)); }
const tops = grp.map((G) => Math.max(...G.d)).sort((a, b) => a - b), gm = grp.map((G) => { const d = [...G.d].sort((x, y) => x - y); return d[d.length >> 1]; }).sort((a, b) => a - b);
const r1 = (x) => x == null ? null : +x.toFixed(1);
console.log(JSON.stringify({ cap: process.argv[2].split("/").pop(), secs, windows: g.length, median: r1(g[g.length >> 1]), peak: r1(g[g.length - 1]), groups: grp.length, groupTopMed: r1(tops[tops.length >> 1]), groupMedLo: r1(gm[0]), groupMedMid: r1(gm[gm.length >> 1]), crestMed: r1(cr[cr.length >> 1]), kickDb: r1(db(lane)), busyPct: +(100 * busy / (nb * 128 / 48)).toFixed(0) }));
