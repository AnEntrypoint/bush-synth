import fs from "fs";
import YAML from "yaml";
const W = new URL("../../", import.meta.url);
const rd = (p) => fs.readFileSync(new URL(p, W), "utf8");
const KITS = YAML.parse(rd("scripts/lib/data/kits.yml")), LB = YAML.parse(rd("scripts/lib/data/live-band.yml"));
const plan = await import(new URL("scripts/live/gen/plan.js", W));
const g = await import(new URL("scripts/live/gen/index.js", W)), p = await import(new URL("scripts/live/gen/psy.js", W));
let src = rd("scripts/live/gen-band.js").replace(/import KITS from [^;]+;/, "const KITS = globalThis.__KITS;").replace(/import SNARES from [^;]+;/, "const SNARES = globalThis.__SNARES;").replace(/export /g, "").replace(/from "\.\/gen\//g, `from "${new URL("scripts/live/gen/", W).href}`);
src = src.replace(/const loadBand = [^\n]+/, "const loadBand = () => { const X = globalThis.__GEN; BAND = X.band; GEN = X.gen; };");
fs.writeFileSync("/tmp/gb.mjs", src + "\nexport { update };");
globalThis.__KITS = KITS; globalThis.__SNARES = YAML.parse(rd("scripts/lib/data/snares.yml")); globalThis.__GEN = { band: LB, gen: { plan: g.plan, section: g.section, sweepAt: p.sweepAt, STYLES: g.STYLES } };
const GB = await import("/tmp/gb.mjs?" + Date.now());
const guide = JSON.parse(rd("scripts/lib/data/guide.json"));
export function capFor(idx, bar0, over = {}) {
  const G0 = plan.resolve(guide, over);
  const s0 = g.plan(G0, idx, bar0), s1 = g.plan(G0, idx + 1, bar0 + s0.bars);
  const at = 1e8, cur = { idx, bar0, start: 0, bars: s0.bars, bpm: s0.bpm, name: s0.name, energy: s0.energy }, next = { idx: idx + 1, bar0: bar0 + s0.bars, start: s0.bars * 240 / s0.bpm, bars: s1.bars, bpm: s1.bpm, name: s1.name };
  const objects = {};
  const ctx = { world: { state: {} }, place: { state: { music: { gen: 1, at }, gen: { n: 1, guide: G0, cur, next } }, objects },
    self: { session: {}, state: {} }, now: () => at + 1000, sleep() {}, spawn: (id, spec) => { objects[id] = { ...spec, audio: { ...spec.audio } }; } };
  for (let i = 0; i < 4; i++) GB.update(ctx);
  return { cap: objects["live-rack"]?.audio?.params, name: s0.name, bars: s0.bars, bpm: s0.bpm, live: ctx.self.state.live, gen: ctx.place.state.gen };
}
if (import.meta.url === "file://" + process.argv[1]) {
  let bar0 = 0; const out = [];
  for (let i = 0; i < +(process.argv[2] || 32); i++) { const r = capFor(i, bar0); bar0 += r.bars;
    const b = r.cap?.parts?.find((q) => q.id === "bubble"); const n = b ? b.pattern.split(/\s+/).filter((t) => t && !".-_".includes(t)).length : 0;
    out.push([i, r.name, r.bars, r.live?.kit, n, b?.gain]); }
  console.log(JSON.stringify(out));
}
