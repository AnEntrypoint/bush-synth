// savi 11-27 (mrmustard: pulse free/locked ends): each track's planned pulse axis, swing and kick steps, read from the generator's own plans
// node studio/probe/pulse.mjs [--tracks 6]
import fs from 'fs';
const m = await import(new URL('../../scripts/live/gen/index.js', import.meta.url));
const raw = JSON.parse(fs.readFileSync(new URL('../../scripts/lib/data/guide.json', import.meta.url), 'utf8'));
const argv = process.argv.slice(2), ti = argv.indexOf('--tracks'), T = ti >= 0 ? +argv[ti + 1] : 6;
const g = m.resolve(raw, {}), n = g.now.arc.length; let bar0 = 0;
for (let c = 0; c < T; c++) {
  let row = null;
  for (let k = 0; k < n; k++) { const s = m.plan(g, c * n + k, bar0); bar0 += s.bars; if (s.name === 'groove' || (!row && k === n - 1)) row = s; }
  const G = row.g; console.log(`track ${c + 1} ${row.mood} ${row.track?.style} bpm ${G.bpm} pulse ${G.axes?.pulse} swing ${(+G.swing).toFixed(3)} kick [${G.rhythm?.drums?.kick?.steps}]`);
}
