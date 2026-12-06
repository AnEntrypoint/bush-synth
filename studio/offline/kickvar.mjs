import fs from "fs";
const W = new URL("../../", import.meta.url);
const plan = await import(new URL("scripts/live/gen/plan.js", W)), g = await import(new URL("scripts/live/gen/index.js", W)), { walk } = await import("./capscan.mjs");
const G0 = plan.resolve(JSON.parse(fs.readFileSync(new URL("scripts/lib/data/guide.json", W), "utf8")), {});
const want = process.argv[2] ? process.argv[2].split(",").map(Number) : null;
let tot = { secs: 0, distinct: 0, bars: 0 };
const all = {};
for (const r of walk(3240).filter((r) => r.idx >= 2900)) {
  if (want && !want.includes(r.idx)) continue;
  const p = g.plan(G0, r.idx, r.bar0), s = g.section(p), k = s.tracks?.kick; if (!k) continue;
  const cnt = {}; for (const b of k) { const key = b.split(" ").map((c) => (c === "." || c === "_" ? "." : c === "o" ? "o" : "x")).join(""); cnt[key] = (cnt[key] ?? 0) + 1; all[key] = (all[key] ?? 0) + 1; }
  const e = Object.entries(cnt).sort((a, b) => b[1] - a[1]), live = e.filter(([x]) => x.includes("x"));
  const liveBars = live.reduce((a, x) => a + x[1], 0);
  tot.secs++; tot.distinct += live.length; tot.bars += liveBars;
  if (want || process.env.V) console.log(r.idx, p.name ?? s.name, "en", (p.energy ?? p.sec?.energy)?.toFixed?.(2), "bars", k.length, "live patterns", live.length, "top share", liveBars ? Math.round(100 * live[0][1] / liveBars) + "%" : "-", JSON.stringify(live.slice(0, 5)));
  (tot.top ??= []).push(liveBars ? live[0][1] / liveBars : 1);
}
const ts = tot.top.sort((a, b) => a - b);
console.log("sections", tot.secs, "mean live kick patterns/section", (tot.distinct / tot.secs).toFixed(2), "median top-pattern share", Math.round(100 * ts[ts.length >> 1]) + "%", "global distinct", Object.keys(all).length);
