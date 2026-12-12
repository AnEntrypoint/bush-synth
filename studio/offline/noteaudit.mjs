import fs from "fs";
const W = new URL("../../", import.meta.url);
const plan = await import(new URL("scripts/live/gen/plan.js", W)), g = await import(new URL("scripts/live/gen/index.js", W)), C = await import(new URL("./capscan.mjs", import.meta.url));
const { NAMES } = await import(new URL("scripts/live/gen/seed.js", W));
const G0 = plan.resolve(JSON.parse(fs.readFileSync(new URL("scripts/lib/data/guide.json", W))), {});
const cycles = (process.argv[2] || "449,450,453").split(",").map(Number), names = (process.argv[3] || "lock,groove,peak").split(",");
const rows = C.walk(+(process.argv[4] || 2760)), HT = /^([a-g]b?)(-?\d+)/;
const midi = (t) => { const m = HT.exec(t); return m ? NAMES.indexOf(m[1]) + 12 * (+m[2] + 1) : null; };
const pc = (m) => ((m % 12) + 12) % 12, hz = (m) => 440 * Math.pow(2, (m - 69) / 12), pct = (a, b) => (b ? +(100 * a / b).toFixed(1) : 0), med = (a) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
const res = {};
for (const r of rows) { const s = g.plan(G0, r.idx, r.bar0); if (!cycles.includes(s.cycle) || !names.includes(s.name)) continue;
  const o = g.section(s), sc = s.g.scale, N = s.g.steps || 16, root = Math.round(69 + 12 * Math.log2(s.g.root_hz / 440)), inKey = new Set(sc.map(pc));
  const deg = (i) => { const n = sc.length, d = Math.round(i); return sc[((d % n) + n) % n] + 12 * Math.floor(d / n); };
  const chordAt = (b) => { let c = null; for (const x of o.chords ?? []) if (x.bar <= b) c = x; return c; };
  const T = (res[s.cycle] ??= { key: `${s.track?.style}/${s.mood}/${s.track?.scale}`, parts: {} });
  const leadsOn = new Map();
  const lines = [...(o.parts ?? []).filter((p) => p.pattern && !["bed", "wall", "sweep", "zapfx", "bubble"].includes(p.id)), ...(o.bass?.pattern ? [{ id: "bass", pattern: o.bass.pattern }] : [])];
  for (const p of lines) { const t = p.pattern.trim().split(/\s+/), A = (T.parts[p.id] ??= { ms: [], strong: 0, strongCT: 0, out: 0, outStrong: 0, n: 0, glide: 0, odd16: 0, bassIv: {}, secs: 0 }); A.secs++;
    for (let i = 0; i < t.length; i++) { const m = midi(t[i]); if (m == null) continue; const b = Math.floor(i / N), c = chordAt(b); A.n++; A.ms.push(m); if (t[i].includes("~")) A.glide++; if (i % 2 === 1) A.odd16++;
      if (!inKey.has(pc(m - root))) { A.out++; if (i % 8 === 0) A.outStrong++; }
      if (p.id !== "bass" && ["acid", "screech"].includes(p.id)) { const k = leadsOn.get(i) ?? new Set(); k.add(p.id); leadsOn.set(i, k); }
      if (c) { const cpc = new Set(c.tones.map((x) => pc(deg(x)))), rp = pc(deg(c.degree));
        if (i % 8 === 0) { A.strong++; if (cpc.has(pc(m - root))) A.strongCT++; }
        if (p.id === "bass") { const iv = pc(m - root - rp), nm = { 0: "R", 7: "5", 10: "b7", 3: "b3", 5: "4", 1: "b2" }[iv] ?? "o" + iv; A.bassIv[nm] = (A.bassIv[nm] ?? 0) + 1; } } } }
  T.twoLeads = (T.twoLeads ?? 0) + [...leadsOn.values()].filter((k) => k.size > 1).length; }
for (const [cy, T] of Object.entries(res)) { console.log(`track ${cy} ${T.key} lead-overlap-steps ${T.twoLeads}`);
  for (const [id, A] of Object.entries(T.parts)) { if (!A.n) continue; const lo = Math.min(...A.ms), hi = Math.max(...A.ms);
    console.log(" ", id.padEnd(8), JSON.stringify({ secs: A.secs, notes: A.n, span: hi - lo, lo, hi, med: med(A.ms), pcs: new Set(A.ms.map(pc)).size, strongCT: pct(A.strongCT, A.strong), outKey: pct(A.out, A.n), outKeyStrong: A.outStrong, glide: pct(A.glide, A.n), odd16: pct(A.odd16, A.n), ...(id === "bass" ? { loHz: +hz(lo).toFixed(1), iv: A.bassIv } : {}) })); } }
