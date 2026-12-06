import fs from "fs";
const W = new URL("../../", import.meta.url);
const plan = await import(new URL("scripts/live/gen/plan.js", W)), gen = await import(new URL("scripts/live/gen/index.js", W));
const guide = plan.resolve(JSON.parse(fs.readFileSync(process.env.GUIDE || new URL("scripts/lib/data/guide.json", W))), {});
const st = {}; let bar0 = 0;
for (let i = 0; i < 400; i++) { const s = gen.plan(guide, i, bar0); bar0 += s.bars; const sec = gen.section(s), o = (st[s.mood] ??= { ev: {}, fx: {}, fb: [] });
  for (const e of sec.psy ?? sec.events ?? []) o.ev[e.kind] = (o.ev[e.kind] ?? 0) + 1;
  for (const p of sec.parts ?? []) if (p.psyfx) { for (const k of p.psyfx) o.fx[k] = (o.fx[k] ?? 0) + 1; if (p.patch?.delay_fb != null) o.fb.push(p.patch.delay_fb); } }
for (const [m, o] of Object.entries(st)) console.log(m.padEnd(13), JSON.stringify(o.ev), JSON.stringify(o.fx), "fb", o.fb.length ? (o.fb.reduce((a, b) => a + b) / o.fb.length).toFixed(2) : "-");
