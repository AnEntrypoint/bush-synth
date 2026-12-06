import fs from "fs";
const REST = new Set([".", "-", "_", ""]);
const { walk, capOf } = await import("./capscan.mjs");
const to = +(process.argv[2] || 2900), mood = process.argv[3] || "dirty-hippy";
const rows = walk(to + 1).filter((r) => r.mood === mood);
for (const r of rows) {
  const S = JSON.parse(fs.readFileSync(await capOf(r))), T = S.kit.A.tracks, bars = S.kit.A.bars, barMs = 240000 / S.kit.bpm;
  const per = Array(bars).fill(0), times = [];
  for (const id in T) T[id].forEach((bar, b) => { if (b >= bars) return; const t = bar.split(" "); t.forEach((tok, s) => { if (!REST.has(tok)) { per[b]++; times.push((b + s / t.length) * barMs); } }); });
  times.sort((a, b) => a - b);
  let gap = times.length ? times[0] : bars * barMs, at = 0;
  for (let i = 1; i < times.length; i++) if (times[i] - times[i - 1] > gap) { gap = times[i] - times[i - 1]; at = times[i - 1] / barMs; }
  const tail = times.length ? bars * barMs - times[times.length - 1] : 0;
  const empty = per.map((n, b) => n ? -1 : b).filter((b) => b >= 0);
  console.log(JSON.stringify({ idx: r.idx, name: r.name, bar0: r.bar0, bars, bpm: S.kit.bpm, lanes: Object.keys(T).join(","), hits: times.length, emptyBars: empty.length > 12 ? empty.slice(0, 12).join(",") + "… (" + empty.length + ")" : empty.join(","), emptySec: +(empty.length * barMs / 1000).toFixed(1), maxGapMs: Math.round(gap), gapAtBar: +at.toFixed(2), tailGapMs: Math.round(tail) }));
}
