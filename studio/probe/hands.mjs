import fs from 'fs';
const m = await import(new URL('../../scripts/live/gen/index.js', import.meta.url));
const raw = JSON.parse(fs.readFileSync(new URL('../../scripts/lib/data/guide.json', import.meta.url), 'utf8'));
const on = (p) => (p || '').split(' ').filter((t) => t && t !== '.' && t !== '_').length;
const off = process.argv.includes('--before');
for (const mood of ['grouch', 'dirty-hippy']) {
  const g = m.resolve({ ...raw, now: { ...raw.now, mood, ...(off ? { track: { on: 0 }, breath: { on: 0 }, psy: { rate: 0 } } : {}) } }, {});
  let bars = 0, cb = 0, tr = 0; const ev = {}, hands = {};
  for (let c = 0; c < 12; c++) { let any = 0;
    for (let k = 0; k < 6; k++) { const s = m.plan(g, c * 6 + k, 0); if (k === 0 && s.track) hands[s.track.hands] = (hands[s.track.hands] || 0) + 1; const o = m.section(s);
      for (const e of o.psy || []) ev[e.kind] = (ev[e.kind] || 0) + 1;
      for (let b = 0; b < s.bars; b++) { bars++; let h = 0; for (const id of ['congahi', 'congalo', 'bongo']) h += on(o.tracks[id]?.[b]); if (h) { cb++; any = 1; } } }
    tr += any; }
  console.log(mood, 'bars with conga/bongo', (100 * cb / bars).toFixed(0) + '%', '| tracks with any', tr, '/12 |', JSON.stringify(hands), '| psy', JSON.stringify(ev), 'per 16 bars', (16 * Object.values(ev).reduce((a, b) => a + b, 0) / bars).toFixed(2));
}
