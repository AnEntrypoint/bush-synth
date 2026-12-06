process.env.RACK ??= "next";
const H = await import("./harness.mjs");
import fs from "fs";
const S = JSON.parse(fs.readFileSync(process.argv[2]));
H.setRoom0(S.kit.A.origin - 500);
const A = H.startRack(S, "B");
let hooked = null, wrapped = null, busy = 0, nb = 0, worst = 0; const rows = []; let ks = []; const seen = {};
const ser = { kick: [], snare: [] }; let on = {};
const tap = (p) => { for (const id of ["kick", "snare"]) { const V = p.kit?.v?.[id]; if (!V || V.__tap) continue; let m = V.ms || 0; Object.defineProperty(V, "__tap", { value: 1 }); Object.defineProperty(V, "ms", { get() { return m; }, set(x) { if (x === 0) ser[id].push(m); m = x; } }); } };
const hook = () => { const p = A.node?.proc; if (!p) return; tap(p);
  if (wrapped !== p) { wrapped = p; const g = p.process.bind(p); p.process = (i, o, x) => { const t = performance.now(); const r = g(i, o, x); const e = performance.now() - t; busy += e; nb++; if (e > worst) worst = e; return r; }; }
  if (hooked === p) return; hooked = p;
  const k = p.kit.port.postMessage; p.kit.port.postMessage = (m) => { if (m.type === "level" && m.lanes) { on = m.on ?? on; for (const [id, v] of Object.entries(m.lanes)) if (v > 1e-4) seen[id] = 1; ks.push(m.lanes.kick ?? 0); if (ks.length > 6) ks.shift(); rows.push([Math.max(...ks), m.lanes.snare ?? 0]); } return k(m); };
  const f = p.port.postMessage.bind(p.port); p.port.postMessage = (m) => { if (m.type === "level" && !m.lanes && m.id && m.rms > 1e-4) seen["part:" + m.id] = 1; return f(m); }; };
const secs = +(process.env.SECS || Math.min(60, S.kit.A.bars * 240 / S.kit.bpm + 2));
await H.run(secs, hook);
const db = (v) => 20 * Math.log10(Math.max(1e-6, v ?? 0));
const ok = rows.filter(([k, s]) => db(k) > -40 && db(s) > -60).map(([k, s]) => db(s) - db(k)).sort((a, b) => a - b);
const r1 = (x) => x == null ? null : +x.toFixed(1);
const blk = (a) => a.map((x) => 10 * Math.log10(Math.max(1e-12, x / 256)));
const K = blk(ser.kick), Sn = blk(ser.snare), top = (a) => { const s = [...a].sort((x, y) => x - y); return [s[Math.floor(s.length * 0.98)] ?? null, s[s.length - 1] ?? null]; };
const [k98, kpk] = top(K), [s98, spk] = top(Sn); const dts = []; const BT = 128 / 48;
for (let i = 1; i < Sn.length - 1; i++) if (Sn[i] > spk - 6 && Sn[i] >= Sn[i - 1] && Sn[i] > Sn[i + 1]) { let j = i; while (j < Sn.length && Sn[j] > Sn[i] - 30) j++; if (j < Sn.length) dts.push((j - i) * BT); i = j; }
dts.sort((a, b) => a - b);
console.log(JSON.stringify({ cap: process.argv[2].split("/").pop(), secs, snareOnsets: on.snare ?? 0, kickOnsets: on.kick ?? 0, snareVsKickP98: r1(s98 - k98), snareVsKickPeak: r1(spk - kpk), decay30ms: r1(dts[dts.length >> 1]), hitsTimed: dts.length, busyPct: +(100 * busy / (nb * 128 / 48)).toFixed(0), sounding: Object.keys(seen).sort().join(",") }));
process.exit(0);
