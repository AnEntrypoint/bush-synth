import fs from "fs";
const W = new URL("../../", import.meta.url);
const plan = await import(new URL("scripts/live/gen/plan.js", W));
const g = await import(new URL("scripts/live/gen/index.js", W));
const { walk } = await import("./capscan.mjs");
const guide = JSON.parse(fs.readFileSync(new URL("scripts/lib/data/guide.json", W), "utf8"));
const G0 = plan.resolve(guide, {});
const from = +(process.argv[2] || 2900), to = +(process.argv[3] || 3000), styles = (process.argv[4] || "swamp-dub,halftime").split(",");
const rows = walk(to).filter((r) => r.idx >= from);
for (let i = 0; i < rows.length; i++) { const r = rows[i]; if (!styles.includes(r.style)) continue;
  const pl = g.plan(G0, r.idx, r.bar0), s = g.section(pl), dr = s.drums ?? s.rhythm ?? s, k = dr.tracks?.kick ?? s.tracks?.kick;
  if (!k) { console.log(JSON.stringify({ idx: r.idx, style: r.style, name: r.name, kick: null, keys: Object.keys(s) })); continue; }
  const bars = k.map((b) => b.split(" ").filter((t) => t !== ".").length);
  const nx = rows[i + 1];
  console.log(JSON.stringify({ idx: r.idx, style: r.style, name: r.name, bars: r.bars, next: nx?.name, kickPerBar: +(bars.reduce((a, b) => a + b, 0) / bars.length).toFixed(2), pattern: k[0], vacuum: dr.vacuum ?? s.vacuum ?? null, preClimax: s.pre_climax ?? null, lastBeat: s.pre_climax ? Object.entries(s.tracks ?? {}).filter(([id, rows]) => rows[s.pre_climax - 1] && rows[s.pre_climax - 1].split(" ").slice(12).some((t) => t !== "." && t !== "_")).map(([id]) => id) : null }));
}
