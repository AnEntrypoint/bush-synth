import fs from "fs";
const W = new URL("../../", import.meta.url);
const plan = await import(new URL("scripts/live/gen/plan.js", W));
const g = await import(new URL("scripts/live/gen/index.js", W));
const guide = JSON.parse(fs.readFileSync(new URL("scripts/lib/data/guide.json", W), "utf8"));
const IDX0 = 2694, BAR0 = 100304;
export function walk(to) {
  const G0 = plan.resolve(guide, {}), rows = []; let bar0 = BAR0;
  for (let idx = IDX0; idx <= to; idx++) { const s = g.plan(G0, idx, bar0);
    rows.push({ idx, bar0, name: s.name, bars: s.bars, bpm: s.bpm, mood: s.mood, style: s.track?.style, swing: s.g?.swing, energy: +s.energy.toFixed(3) }); bar0 += s.bars; }
  return rows;
}
export async function capOf(row, dir = "/tmp/bd") {
  fs.mkdirSync(dir, { recursive: true }); const f = `${dir}/cap-${row.idx}.json`;
  if (!fs.existsSync(f)) { const M = await import("./mkcap.mjs"); fs.writeFileSync(f, JSON.stringify(M.capFor(row.idx, row.bar0).cap)); }
  return f;
}
if (import.meta.url === "file://" + process.argv[1]) {
  const to = +(process.argv[2] || 3000), mood = process.argv[3], name = process.argv[4];
  const rows = walk(to).filter((r) => (!mood || r.mood === mood) && (!name || r.name === name));
  for (const r of rows) console.log(JSON.stringify(r));
}
