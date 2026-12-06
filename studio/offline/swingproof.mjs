import fs from "fs";
import { execFile } from "child_process";
const SR = 48000, LEAD = 1000, BARS = +(process.env.BARS || 12);
const REST = new Set([".", "-", "_", ""]);
const med = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
const r2 = (x) => x == null ? null : Math.round(x * 100) / 100;
function solo(S, role) {
  const P = JSON.parse(JSON.stringify(S)), [kind, id] = role.split(":"), bars = P.kit.A.bars;
  const tracks = kind === "drum" ? { [id]: S.kit.A.tracks[id] } : kind === "drumprobe" ? { [id]: Array(bars).fill(Array(16).fill("x").join(" ")) } : {};
  P.kit.A.tracks = tracks; P.kit.B.tracks = {};
  const off = { ...P.bass, playing: false, pattern: ". . . ." };
  const probe = (p) => { const t = p.pattern.split(/\s+/).find((x) => !REST.has(x)); return { ...p, pattern: Array(16).fill(t).join(" ") }; };
  if (kind === "bass") { P.parts = []; } else if (kind === "bassprobe") { P.bass = probe(P.bass); P.parts = []; }
  else if (kind === "part") { P.bass = off; P.parts = [S.parts.find((p) => p.id === id)]; }
  else if (kind === "partprobe") { P.bass = off; P.parts = [probe(S.parts.find((p) => p.id === id))]; }
  else { P.bass = off; P.parts = []; }
  let score = null, sw = null;
  if (kind === "drum") { score = new Set(); tracks[id].forEach((bar, b) => { const t = bar.split(" "); t.forEach((tok, st) => { if (!REST.has(tok)) score.add(b * 16 + Math.round(st * 16 / t.length)); }); }); }
  if (kind === "bass" || kind === "part") { const p = kind === "bass" ? P.bass : P.parts[0], t = p.pattern.split(/\s+/); score = new Set(); for (let k = 0; k < bars * 16; k++) if (!REST.has(t[k % t.length])) score.add(k); }
  if (kind.startsWith("drum")) { const fx = S.kit.hits[id]?.fx || {}; sw = /kick/.test(id) ? 0 : (fx.sw ?? S.kit.swing ?? 0); }
  else sw = (kind.startsWith("bass") ? P.bass : P.parts[0]).swing ?? 0;
  return { P, score, sw, hp: /hat|shaker|ride|cym/.test(id || "") ? 6000 : kind.startsWith("drum") && !/kick/.test(id) ? 300 : 25 };
}
function onsets(x, hpHz, stepMs) {
  const a = Math.exp(-2 * Math.PI * hpHz / SR), y = new Float32Array(x.length); let px = 0, p1 = 0, p2 = 0;
  for (let i = 0; i < x.length; i++) { const h1 = a * (p1 + x[i] - px); px = x[i]; const h2 = a * (p2 + h1 - p1); p1 = h1; p2 = h2; y[i] = Math.abs(h2); }
  let pk = 0; for (let i = 0; i < y.length; i++) if (y[i] > pk) pk = y[i];
  const out = [], k = 1 - Math.exp(-1 / (0.03 * SR)), D = 96, refr = Math.round(0.45 * stepMs * SR / 1000); let bg = 0, last = -1e9;
  for (let i = D; i < y.length; i++) { bg += k * (y[i - D] - bg); if (i - last > refr && y[i] > 0.05 * pk && y[i] > 4 * bg) { out.push(i); last = i; } }
  return { on: out, pk };
}
async function one(capFile, role) {
  process.env.RACK ??= "next";
  const S = JSON.parse(fs.readFileSync(capFile)), { P, score, sw, hp } = solo(S, role);
  const H = await import("./harness.mjs");
  H.setRoom0(P.kit.A.origin - LEAD);
  const R = H.startRack(P, role), stepMs = 15000 / P.kit.bpm, secs = LEAD / 1000 + BARS * 16 * stepMs / 1000, nb = Math.round(secs * SR / 128), buf = new Float32Array(nb * 128);
  for (let b = 0; b < nb; b++) { await H.run(128 / SR); buf.set(R.lastOut, b * 128); }
  const { on, pk } = onsets(buf, hp, stepMs), ev = [], od = []; let hit = 0; const seen = new Set();
  for (const i of on) { const t = i * 1000 / SR - LEAD, kq = Math.round((t - 2) / stepMs), o = t - kq * stepMs; if (kq < 0) continue; (kq % 2 ? od : ev).push(o); if (score && score.has(kq) && !seen.has(kq)) { seen.add(kq); hit++; } }
  const scored = score ? [...score].filter((k) => k < BARS * 16) : null;
  const e = med(ev), o = med(od);
  return { role, bpm: P.kit.bpm, stepMs: r2(stepMs), askedSwing: sw, expectMs: r2(sw * stepMs * 0.5), peak: +pk.toFixed(4), onsets: on.length, scored: scored?.length ?? null, scoredOdd: scored ? scored.filter((k) => k % 2).length : null, matched: score ? hit : null, even: { n: ev.length, med: r2(e) }, odd: { n: od.length, med: r2(o) }, oddMinusEven: e != null && o != null ? r2(o - e) : null };
}
const run1 = (cap, role) => new Promise((res) => execFile(process.execPath, [process.argv[1], "--one", cap, role], { maxBuffer: 1 << 24, env: process.env }, (err, out) => { try { res(JSON.parse(out.trim().split("\n").pop())); } catch { res({ role, error: String(err || out).slice(0, 200) }); } }));
if (process.argv[2] === "--one") { console.log(JSON.stringify(await one(process.argv[3], process.argv[4]))); process.exit(0); }
const { walk, capOf } = await import("./capscan.mjs");
const want = (process.argv[2] || "2702,2744,2762").split(",").map(Number), rows = walk(Math.max(...want)).filter((r) => want.includes(r.idx));
const report = [];
for (const row of rows) {
  const cap = await capOf(row), S = JSON.parse(fs.readFileSync(cap));
  const roles = [...Object.keys(S.kit.A.tracks).flatMap((id) => ["drum:" + id, "drumprobe:" + id]), "bass", "bassprobe", ...S.parts.flatMap((p) => p.playing ? ["part:" + p.id, "partprobe:" + p.id] : [])];
  const res = []; const q = [...roles], W = +(process.env.JOBS || 6);
  await Promise.all(Array.from({ length: W }, async () => { while (q.length) { const r = q.shift(); res.push(await run1(cap, r)); } }));
  res.sort((a, b) => roles.indexOf(a.role) - roles.indexOf(b.role));
  const by = Object.fromEntries(res.map((r) => [r.role, r]));
  const hat = by["drumprobe:hat"]?.oddMinusEven ?? by["drum:hat"]?.oddMinusEven, kick = by["drumprobe:kick"]?.oddMinusEven;
  const swung = res.filter((r) => /^(bass|part)probe/.test(r.role) && r.oddMinusEven != null);
  const verdict = { idx: row.idx, mood: row.mood, bpm: row.bpm, kitSwing: S.kit.swing, hatFxSw: S.kit.hits.hat?.fx?.sw ?? null, hatOddMinusEvenMs: hat, kickOddMinusEvenMs: kick, kickAtZero: kick != null && Math.abs(kick) <= 0.1,
    roles: swung.map((r) => ({ role: r.role, ms: r.oddMinusEven, vsHat: r2(r.oddMinusEven - hat), within2: Math.abs(r.oddMinusEven - hat) <= 2 })) };
  verdict.pass = verdict.kickAtZero && verdict.roles.length > 0 && verdict.roles.every((r) => r.within2);
  report.push({ verdict, renders: res });
  console.log(JSON.stringify(verdict)); for (const r of res) console.log("  " + JSON.stringify(r));
}
fs.mkdirSync("/tmp/bd", { recursive: true }); fs.writeFileSync("/tmp/bd/swingproof.json", JSON.stringify(report, null, 1));
