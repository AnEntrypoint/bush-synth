import fs from 'fs';
const P = await import(new URL('../../scripts/live/gen/plan.js', import.meta.url));
const X = await import(new URL('../../scripts/live/gen/index.js', import.meta.url));
const raw = JSON.parse(fs.readFileSync(new URL('../../scripts/lib/data/guide.json', import.meta.url), 'utf8'));
const T = +(process.argv[2] || 24), g = P.resolve(raw, {}), n = g.now.arc.length;
const on = (p) => (p || '').trim().split(/\s+/).filter((t) => t && !/^[._-]$/.test(t)).length;
const rows = []; let bar0 = 0;
for (let c = 0; c < T; c++) {
  const tr = { ax: null, el: [], hp: [], mood: null };
  for (let k = 0; k < n; k++) {
    const s = P.plan(g, c * n + k, bar0); bar0 += s.bars; const o = X.section(s);
    tr.ax = tr.ax || s.g.axes; tr.mood = s.g.mood ?? s.mood;
    if (/lock|groove|peak/.test(s.name)) {
      const lanes = Object.values(o.tracks || {}).filter((r) => r.some((b) => on(b))).length;
      tr.el.push(lanes + (o.bass?.pattern ? 1 : 0) + (o.parts || []).length);
      tr.hp.push((o.parts || []).filter((p) => /chord|pad|bed|drone/.test(p.id + p.voice)).length);
    }
  }
  rows.push(tr);
}
const st = (a) => { const s = [...a].sort((x, y) => x - y), q = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))]; const mu = a.reduce((x, y) => x + y, 0) / a.length; return { p10: +q(0.1).toFixed(2), p90: +q(0.9).toFixed(2), spread: +(q(0.9) - q(0.1)).toFixed(2), sd: +Math.sqrt(a.reduce((x, y) => x + (y - mu) ** 2, 0) / a.length).toFixed(3) }; };
const MAP = { pulse: 'pulse', lowend: 'low end', material: 'surface', harmony: 'harmony', density: 'restraint', weather: 'space' };
const out = {}; for (const k in MAP) out[MAP[k]] = st(rows.map((r) => r.ax[k] ?? 0.5));
out['restraint (elements/section)'] = st(rows.flatMap((r) => r.el));
out['harmony (bed parts)'] = st(rows.flatMap((r) => r.hp));
console.log('tracks', T, 'moods', [...new Set(rows.map((r) => r.mood))].join(','));
for (const k in out) console.log(k.padEnd(30), JSON.stringify(out[k]));
