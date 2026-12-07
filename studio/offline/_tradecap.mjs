import fs from "fs";
const M = await import("./mkcap.mjs");
const plan = await import("../../scripts/live/gen/plan.js"), g = await import("../../scripts/live/gen/index.js");
const G0 = plan.resolve(JSON.parse(fs.readFileSync("../../scripts/lib/data/guide.json")), {});
const N = +(process.env.N || 5), out = []; let bar0 = 0;
for (let i = 0; i < 400; i++) { const s = g.plan(G0, i, bar0); if (s.cycle >= N) break;
  if (s.name === "peak") { const r = M.capFor(i, bar0), st = g.section(s).bass?.pal_steps ?? [], seen = new Set();
    fs.writeFileSync(`/tmp/tp-${s.cycle}-home.json`, JSON.stringify(r.cap)); out.push({ c: s.cycle, mood: s.mood, space: "home", f: `/tmp/tp-${s.cycle}-home.json` });
    for (const q of st) { if (!q.space || q.space === "home" || seen.has(q.space)) continue; seen.add(q.space);
      const b = r.cap.bass, cap = { ...r.cap, bass: { ...b, ...q.t, id: "bass", hpf: Math.max(b.hpf ?? 0, +q.t.hpf || 0), gain: Math.round(b.gain * Math.pow(10, q.db / 20) * 100) / 100, timbre: q.name } };
      const f = `/tmp/tp-${s.cycle}-${q.space}.json`; fs.writeFileSync(f, JSON.stringify(cap)); out.push({ c: s.cycle, mood: s.mood, space: q.space, f }); } }
  bar0 += s.bars; }
console.log(JSON.stringify(out));
