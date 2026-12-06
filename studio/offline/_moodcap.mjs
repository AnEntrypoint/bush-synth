import fs from "fs";
const M = await import("./mkcap.mjs");
const plan = await import("../../scripts/live/gen/plan.js"), g = await import("../../scripts/live/gen/index.js");
const guide = JSON.parse(fs.readFileSync("../../scripts/lib/data/guide.json")), G0 = plan.resolve(guide, {});
const done = {}; let bar0 = 0;
for (let i = 0; i < 400 && Object.keys(done).length < 5; i++) { const s = g.plan(G0, i, bar0); if (s.name === "peak" && !done[s.mood]) { const r = M.capFor(i, bar0); if (r.cap) { fs.writeFileSync(`/tmp/mood-${s.mood}.json`, JSON.stringify(r.cap)); done[s.mood] = { idx: i, bar0, parts: r.live?.parts?.join(",") }; } } bar0 += s.bars; }
console.log(JSON.stringify(done));
