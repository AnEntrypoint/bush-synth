import fs from "fs";
const W = new URL("../../", import.meta.url);
const plan = await import(new URL("scripts/live/gen/plan.js", W)), gen = await import(new URL("scripts/live/gen/index.js", W));
const guide = plan.resolve(JSON.parse(fs.readFileSync(process.env.GUIDE || new URL("scripts/lib/data/guide.json", W))), {});
const st = {}; let bar0 = 0, prev = null;
const HIT = /[xXoDdg]/, NOTE = /^[a-g]/;
const voicesAt = (o, b, n) => { let v = 0; for (const rows of Object.values(o.tracks ?? {})) if (HIT.test(rows[b] ?? "")) v++;
  for (const p of [o.bass, ...(o.parts ?? [])]) { if (!p?.pattern) continue; const t = p.pattern.trim().split(/\s+/).slice(b * n, b * n + n); if (t.some((x) => NOTE.test(x) || x === "-")) v++; } return v; };
const avg = (o, a, z, n) => { let s = 0, k = 0; for (let b = a; b < z; b++) { s += voicesAt(o, b, n); k++; } return k ? s / k : 0; };
let err = 0;
for (let i = 0; i < 400; i++) { let s; try { s = gen.plan(guide, i, bar0); } catch (e) { console.log("plan", e.message); break; } bar0 += s.bars;
  let o; try { o = gen.section(s); } catch (e) { if (err++ < 3) console.log("section err", s.name, e.stack.split("\n").slice(0,3).join(" | ")); continue; }
  const n = s.g?.steps || 16, m = (st[s.mood] ??= { brk: [], drop: [], pre: [], kick: 0, drops: 0, riser: 0, pregap: [] });
  if (s.name === "break") { m.brk.push(avg(o, 0, s.bars, n)); if (o.contour?.pre) m.pregap.push(o.contour.pre); if ((o.parts ?? []).some((p) => (p.psyfx ?? []).includes("shepard-riser"))) m.riser++; if (prev) m.pre.push(prev); }
  if (prev === null && false) ;
  if (o.contour?.drop) { m.drop.push(avg(o, 0, Math.min(8, s.bars), n)); m.drops++; if ((o.tracks?.kick?.[0] ?? "")[0] === "X") m.kick++; }
  prev = s.name === "break" ? null : avg(o, Math.max(0, s.bars - 8), s.bars, n);
}
const md = (a) => a.length ? (a.reduce((x, y) => x + y) / a.length).toFixed(2) : "-";
for (const [k, m] of Object.entries(st)) console.log(k.padEnd(13), "before", md(m.pre), "break", md(m.brk), "drop", md(m.drop), "drops", m.drops, "kick-on-1", m.kick, "gap", md(m.pregap), "risers", m.riser);
