import fs from "fs";
const W = new URL("../../", import.meta.url);
const plan = await import(new URL("scripts/live/gen/plan.js", W)), gen = await import(new URL("scripts/live/gen/index.js", W));
const guide = plan.resolve(JSON.parse(fs.readFileSync(new URL("scripts/lib/data/guide.json", W))), {});
const st = {}; let bar0 = 0;
for (let i = 0; i < 400; i++) {
  const s = gen.plan(guide, i, bar0); bar0 += s.bars;
  if (!["groove", "peak"].includes(s.name)) continue;
  const sec = gen.section(s), m = s.mood, o = (st[m] ??= { secs: 0, notes: 0, steps: 0, off: 0, held: 0, ints: [], ghosts: 0, dsteps: 0 });
  o.secs++;
  for (const p of sec.parts ?? []) { if (["bed", "wall", "sweep"].includes(p.id)) continue; const t = p.pattern.split(/\s+/); let prev = null;
    t.forEach((x, i) => { if (/^[A-G]/i.test(x)) { o.notes++; if (i % 2) o.off++; const n = x.replace(/[~!?]/g, "").toUpperCase(); const pc = "C C#D D#E F F#G G#A A#B ".indexOf(n.slice(0, n.length - 1).padEnd(2)) / 2, oc = +n.slice(-1); const mi = oc * 12 + pc; if (prev != null) o.ints.push(Math.abs(mi - prev)); prev = mi; } else if (x === "-") o.held++; });
    o.steps += t.length; }
  for (const [id, bars] of Object.entries(sec.tracks ?? {})) { if (["kick", "snare", "clap"].includes(id)) continue; for (const b of bars) for (const x of b.split(" ")) { o.dsteps++; if (x === "o") o.ghosts++; } }
}
for (const [m, o] of Object.entries(st)) { const n = o.ints.length || 1; console.log(m.padEnd(13), "secs", o.secs, "notes/bar", (o.notes / (o.steps / 16)).toFixed(2), "offbeat%", (100 * o.off / o.notes).toFixed(0), "hold/note", (o.held / o.notes).toFixed(2), "step%", (100 * o.ints.filter((x) => x > 0 && x <= 2).length / n).toFixed(0), "leap%", (100 * o.ints.filter((x) => x >= 7).length / n).toFixed(0), "ghost%", (100 * o.ghosts / o.dsteps).toFixed(1)); }
