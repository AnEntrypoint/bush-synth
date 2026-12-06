import fs from "fs";
const W = new URL("../../", import.meta.url);
const plan = await import(new URL("scripts/live/gen/plan.js", W));
const g = await import(new URL("scripts/live/gen/index.js", W));
const { walk } = await import("./capscan.mjs");
const G0 = plan.resolve(JSON.parse(fs.readFileSync(new URL("scripts/lib/data/guide.json", W), "utf8")), {});
const from = +(process.argv[2] || 2900), to = +(process.argv[3] || 3240);
let n = 0, ev = 0, bub = 0, len = {}, notes = 0, changed = [], perTrack = {};
const on = (t) => t && t !== "." && t !== "_" && t !== "-";
for (const r of walk(to).filter((r) => r.idx >= from)) {
  let s; try { s = g.section(g.plan(G0, r.idx, r.bar0)); } catch (e) { continue; }
  n++; const E = s.psy ?? []; ev += E.length;
  const B = E.filter((e) => e.kind === "bubble");
  for (const e of B) { bub++; len[e.bars] = (len[e.bars] ?? 0) + 1; }
  const parts = s.parts ?? s.melody?.parts ?? [];
  for (const p of parts) if (B.some((e) => e.target === p.id)) notes += (p.pattern ?? "").trim().split(/\s+/).filter(on).length;
  const key = r.mood + "|" + r.style; (perTrack[key] ??= new Set()).add(B.map((e) => e.bars).join(","));
  changed.push(r.idx + ":" + B.map((e) => e.bar + "/" + e.bars).join(","));
}
console.log(JSON.stringify({ sections: n, events: ev, bubbles: bub, lengths: len, twoBarShareOfEvents: +(100 * (len[2] ?? 0) / ev).toFixed(1), twoBarShareOfBubbles: +(100 * (len[2] ?? 0) / bub).toFixed(1), bubbleNotes: notes }));
fs.writeFileSync(process.argv[4] || "/tmp/bub.txt", changed.join("\n"));
