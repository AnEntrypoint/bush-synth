import fs from "fs";
const W = new URL("../../", import.meta.url);
const plan = await import(new URL("scripts/live/gen/plan.js", W));
const g = await import(new URL("scripts/live/gen/index.js", W));
const { walk } = await import("./capscan.mjs");
const G0 = plan.resolve(JSON.parse(fs.readFileSync(new URL("scripts/lib/data/guide.json", W), "utf8")), {});
const from = +(process.argv[2] || 2900), to = +(process.argv[3] || 3240);
const C = {}, inc = (k, v) => { (C[k] ??= {})[v] = (C[k][v] ?? 0) + 1; }, tracks = {};
let n = 0, ev = 0;
for (const r of walk(to).filter((r) => r.idx >= from)) {
  let s; try { s = g.section(g.plan(G0, r.idx, r.bar0)); } catch (e) { continue; }
  const E = s.psy ?? []; n++; ev += E.length;
  const sig = [];
  for (const e of E) {
    const fig = e.kind === "filter" ? `${e.dir}/${e.bars}b/at${e.bar % 8}` : e.kind === "hole" ? `${e.beats}beats/${e.from ?? "last"}` : e.kind === "stutter" ? `${e.steps ?? 4}st/${e.every ?? 1}` : e.kind === "throw" ? `s${e.step}/c${e.catch ?? 8}` : e.kind === "swell" ? `${e.bars}b/${e.fb ?? ""}` : e.kind === "bubble" ? `${e.bars}b` : `${e.bars}b`;
    inc("kind", e.kind); inc("fig", e.kind + ":" + fig); inc("target", e.kind + ":" + e.target); inc("barInPhrase", e.kind + ":" + (e.bar % 8)); sig.push(e.kind + ":" + fig);
  }
  const t = `${r.mood}|${r.style}|${Math.floor((r.bar0) / 1)}`; (tracks[r.mood + "|" + r.style + "#" + (s.song?.title ?? s.song?.name ?? "")] ??= new Set()).add(...(sig.length ? sig : ["none"]));
}
console.log("sections", n, "events", ev, "per section", (ev / n).toFixed(2));
for (const [k, v] of Object.entries(C)) console.log(k, Object.keys(v).length, "distinct:", JSON.stringify(Object.entries(v).sort((a, b) => b[1] - a[1]).slice(0, 12)));
