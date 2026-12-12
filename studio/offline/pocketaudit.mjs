import fs from "fs";
import YAML from "yaml";
const ROOT = process.env.GEN ?? "../../scripts/live/gen";
const plan = await import(ROOT + "/plan.js"), g = await import(ROOT + "/index.js");
const G0 = plan.resolve(JSON.parse(fs.readFileSync("../../scripts/lib/data/guide.json")), {});
const LB = YAML.parse(fs.readFileSync("../../scripts/lib/data/live-band.yml", "utf8")).song12.hits;
const N = +(process.argv[2] ?? 60), struck = (t) => t && t !== "." && t !== "_" && t !== "-", ghost = (t) => t === "o" || t === "g";
const r = (x, k = 1000) => Math.round(x * k) / k, K = {}, per = [];
let hard = 0, dense = 0, bars = 0, coll = 0, ok = 0;
for (let i = 0; i < N; i++) {
  const s = g.plan(G0, i, per.reduce((a, p) => a + p.bars, 0)), o = g.section(s), T = o.tracks ?? {}, kick = T.kick ?? [], F = o.feel ?? {};
  const row = { i, kind: s.name, bars: s.bars, energy: r(s.energy ?? 0), ghosts: 0, gEA: 0, gAnd: 0, hits: 0, off: 0, snG: 0 };
  for (let b = 0; b < s.bars; b++) {
    const kr = (kick[b] ?? "").split(" "); let hb = false, db = false;
    for (const id in T) { if (id === "kick" || o.rings?.[id] || o.poly?.[id]) continue; const c = (T[id][b] ?? "").split(" "); if (c.length !== 16) continue;
      const n = c.filter(struck).length, nx = c.filter((t) => /[xXDd]/.test(t)).length;
      if (["hat", "shaker", "ride"].includes(id) && n >= 14 && nx >= 8) hb = true; if (n >= 12) db = true;
      c.forEach((t, st) => { if (!struck(t)) return; row.hits++; if (st % 4) row.off++;
        if (ghost(t)) { row.ghosts++; if (id === "snare") row.snG++; if (st % 2) row.gEA++; else if (st % 4 === 2) row.gAnd++; if (struck(kr[st])) coll++; } }); }
    if (hb) hard++; if (db) dense++; bars++;
  }
  const sw = (id) => F[id]?.sw ?? LB[id]?.fx?.sw ?? o.swing ?? 0, pct = (v) => r(50 + 25 * v, 10);
  row.gpb = r(row.ghosts / s.bars, 100); row.swHat = pct(sw("hat")); row.swRim = pct(sw("rim")); row.swConga = pct(sw("congahi")); row.lag = r((F.snare?.nu ?? LB.snare?.fx?.nu ?? 0) - (F.kick?.nu ?? 0), 10);
  per.push(row); const k = (K[s.name] ??= { secs: 0, bars: 0, ghosts: 0, gEA: 0, gAnd: 0, hits: 0, off: 0, snG: 0, gpb: [], swHat: [], lag: [] });
  k.secs++; for (const f of ["bars", "ghosts", "gEA", "gAnd", "hits", "off", "snG"]) k[f] += row[f]; k.gpb.push(row.gpb); k.swHat.push(row.swHat); k.lag.push(row.lag);
}
const mm = (a) => `${Math.min(...a)}..${Math.max(...a)}`;
for (const [n, k] of Object.entries(K)) console.log(n.padEnd(7), JSON.stringify({ secs: k.secs, ghostPerBar: r(k.ghosts / k.bars, 100), spread: mm(k.gpb), snareGhostPerBar: r(k.snG / k.bars, 100), ghostEA: r(k.gEA / (k.ghosts || 1)), ghostAnd: r(k.gAnd / (k.ghosts || 1)), offShare: r(k.off / (k.hits || 1)), hatSwingPct: mm(k.swHat), snareMinusKickMs: mm(k.lag) }));
if (process.env.ROWS) for (const p of per.slice(0, +process.env.ROWS)) console.log(JSON.stringify(p));
console.log(JSON.stringify({ sections: N, bars, hard16BarShare: r(hard / bars, 10000), any12of16BarShare: r(dense / bars, 10000), ghostKickCollisions: coll }));
