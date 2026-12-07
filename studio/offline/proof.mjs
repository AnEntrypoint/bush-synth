import fs from "fs";
const plan = await import("../../scripts/live/gen/plan.js"), g = await import("../../scripts/live/gen/index.js");
const G0 = plan.resolve(JSON.parse(fs.readFileSync("../../scripts/lib/data/guide.json")), {});
const NM = ["c","db","d","eb","e","f","gb","g","ab","a","bb","b"], hz = (t) => { const m = /^([a-g]b?)(-?\d)/.exec(t); if (!m) return null; return 440 * 2 ** ((NM.indexOf(m[1]) + 12 * (+m[2] + 1) - 69) / 12); };
const songs = {}; let bar0 = 0, cur = null;
for (let i = 0; i < 600 && Object.keys(songs).filter((k) => songs[k].done).length < 5; i++) {
  const s = g.plan(G0, i, bar0); bar0 += s.bars;
  if (!cur || cur.track !== s.cycle) { if (cur && !songs[cur.mood]?.done && cur.started) songs[cur.mood] = { ...cur, done: true }; cur = { track: s.cycle, mood: s.mood, title: s.track?.style, started: i > 0, secs: [] }; }
  const o = g.section(s), lead = (o.parts ?? []).filter((p) => p.id === (s.g?.melody?.lead_id ?? "acid") && /[a-g]/.test(p.pattern ?? ""));
  const f = lead.flatMap((p) => p.pattern.split(/\s+/).map(hz).filter(Boolean)).sort((a, b) => a - b);
  cur.secs.push({ name: s.name, bars: s.bars, bpm: s.bpm, lead: lead.map((p) => p.id).join("+"), leadHz: f.length ? Math.round(f[f.length >> 1]) : 0, bassV: [...new Set([o.bass?.timbre, ...(o.bass?.pal_steps ?? []).map((q) => q.name)].filter(Boolean))].join("/"), bass: !!o.bass?.pattern });
}
for (const [m, s] of Object.entries(songs)) { const S = s.secs, bars = S.reduce((a, x) => a + x.bars, 0), bpm = Math.max(...S.map((x) => x.bpm));
  const bvs = S.map((x) => x.bassV), changes = bvs.filter((v, i) => i && v !== bvs[i - 1]).length;
  const leadSecs = S.filter((x) => x.lead).length, mid = S.filter((x) => x.leadHz >= 500 && x.leadHz <= 2000).length;
  console.log(JSON.stringify({ mood: m, title: s.title, bars, bpm, secs: S.length, leadSecs, leadMid: mid, leadHz: S.map((x) => x.leadHz).filter(Boolean), bassChanges: changes, voices: [...new Set(bvs)].length, order: S.map((x) => x.name[0] + x.bars).join(" ") })); }
