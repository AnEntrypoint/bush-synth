import fs from "fs";
const M = await import("./mkcap.mjs");
const plan = await import("../../scripts/live/gen/plan.js"), g = await import("../../scripts/live/gen/index.js");
const G0 = plan.resolve(JSON.parse(fs.readFileSync("../../scripts/lib/data/guide.json")), {});
const NM = ["c","db","d","eb","e","f","gb","g","ab","a","bb","b"], hz = (t) => { const m = /^([a-g]b?)(-?\d)/.exec(t); return m ? 440 * 2 ** ((NM.indexOf(m[1]) + 12 * (+m[2] + 1) - 69) / 12) : null; };
const HIT = /[xXoDdg]/, tk = (s) => String(s ?? "").trim().split(/\s+/), FLOOR = ["intro", "lock", "groove", "peak", "outro"];
const done = {}; let bar0 = 0, cur = null;
const close = () => { if (cur && cur.started && !done[cur.mood]) done[cur.mood] = cur; };
for (let i = 0; i < 400 && Object.keys(done).length < 2; i++) {
  const s = g.plan(G0, i, bar0);
  if (!cur || cur.cycle !== s.cycle) { close(); cur = { cycle: s.cycle, mood: s.mood, style: s.track?.style ?? s.g?.track_info?.style, started: i > 0, secs: [] }; }
  const o = g.section(s), n = s.g?.steps || 16, leadId = s.g?.melody?.lead_id ?? "acid";
  const lead = (o.parts ?? []).filter((p) => p.id === leadId && /[a-g]/.test(p.pattern ?? "")), f = lead.flatMap((p) => tk(p.pattern).map(hz).filter(Boolean)).sort((a, b) => a - b);
  const kick = o.tracks?.kick ?? [], kb = kick.filter((r) => tk(r).some((x) => HIT.test(x))), four = kb.filter((r) => { const t = tk(r); return [0, 1, 2, 3].every((q) => HIT.test(t[q * n / 4] ?? "")); }).length;
  const sn = (o.tracks?.snare ?? []).map((r) => tk(r).filter((x) => HIT.test(x)).length), half = Math.floor(sn.length / 2), a = sn.slice(0, half).reduce((x, y) => x + y, 0), z = sn.slice(half).reduce((x, y) => x + y, 0);
  const bassNotes = tk(o.bass?.pattern).filter((x) => /^[a-g]/.test(x)).length, sub = (o.parts ?? []).some((p) => /sub/.test(p.id) && /[a-g]/.test(p.pattern ?? ""));
  cur.secs.push({ i, bar0, name: s.name, bars: s.bars, bpm: s.bpm, lead: lead.length > 0, leadHz: f.length ? Math.round(f[f.length >> 1]) : 0, bassV: [...new Set([o.bass?.timbre, ...(o.bass?.pal_steps ?? []).map((q) => q.name)].filter(Boolean))].join("/"), bassNotes, sub, kickBars: kb.length, four, snA: a, snZ: z, snTrim: o.trim?.snare });
  bar0 += s.bars; }
close();
for (const [m, c] of Object.entries(done)) { const S = c.secs, bvs = S.map((x) => x.bassV), F = S.filter((x) => FLOOR.includes(x.name)), B = S.filter((x) => x.name === "break"), pk = S.find((x) => x.name === "peak");
  if (pk) fs.writeFileSync(`/tmp/pf-${m}.json`, JSON.stringify(M.capFor(pk.i, pk.bar0).cap));
  console.log(JSON.stringify({ mood: m, cycle: c.cycle, style: c.style, bars: S.reduce((a, x) => a + x.bars, 0), bpm: [Math.min(...S.map((x) => x.bpm)), Math.max(...S.map((x) => x.bpm))], order: S.map((x) => x.name[0] + x.bars).join(" "),
    leadSecs: `${S.filter((x) => x.lead).length}/${S.length}`, leadMid: `${S.filter((x) => x.leadHz >= 500 && x.leadHz <= 2000).length}/${S.filter((x) => x.lead).length}`, leadHz: S.map((x) => x.leadHz),
    bassChanges: `${bvs.filter((v, i) => i && v !== bvs[i - 1]).length}/${S.length - 1}`, voices: [...new Set(bvs)],
    breakSubAbsent: B.map((x) => !x.bassNotes && !x.sub), breakKickBars: B.map((x) => x.kickBars),
    fourOnFloor: `${F.reduce((a, x) => a + x.four, 0)}/${F.reduce((a, x) => a + x.kickBars, 0)}`, snareHalves: S.map((x) => `${x.name[0]}${x.snA}>${x.snZ}`).join(" "), snareTrim: S.map((x) => x.snTrim ?? "-") })); }
process.exit(0);
