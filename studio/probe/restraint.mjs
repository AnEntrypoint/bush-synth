import fs from 'fs';
const P = await import(new URL('../../scripts/live/gen/plan.js', import.meta.url));
const X = await import(new URL('../../scripts/live/gen/index.js', import.meta.url));
const raw = JSON.parse(fs.readFileSync(new URL('../../scripts/lib/data/guide.json', import.meta.url), 'utf8'));
const T = +(process.argv[2] || 24), g = P.resolve(raw, {}), n = g.now.arc.length;
const on = (p) => (p || '').trim().split(/\s+/).filter((t) => t && !/^[._-]$/.test(t)).length;
const rows = []; let bar0 = 0;
for (let c = 0; c < T; c++) {
  const tr = { c, d: null, mood: null, drum: 0, bass: 0, mel: 0, bars: 0, el: [] };
  for (let k = 0; k < n; k++) {
    const s = P.plan(g, c * n + k, bar0); bar0 += s.bars; const o = X.section(s);
    tr.d ??= s.g.axes.density; tr.mood ??= s.g.mood;
    if (!/lock|groove|peak/.test(s.name)) continue;
    const lanes = Object.values(o.tracks || {}).filter((r) => r.some((b) => on(b)));
    tr.drum += Object.values(o.tracks || {}).reduce((t, r) => t + r.reduce((u, b) => u + on(b), 0), 0);
    tr.bass += on(o.bass?.pattern) * (o.bass?.pattern ? s.bars / Math.max(1, Math.ceil(on(o.bass.pattern) ? 1 : 1)) : 0) / s.bars;
    tr.mel += (o.parts || []).reduce((t, p) => t + on(p.pattern), 0);
    tr.bars += s.bars; tr.el.push(lanes.length + (o.bass?.pattern ? 1 : 0) + (o.parts || []).length);
  }
  rows.push(tr);
}
const st = (a) => { const s = [...a].sort((x, y) => x - y), q = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))]; return `p10 ${q(0.1).toFixed(2)} p90 ${q(0.9).toFixed(2)} spread ${(q(0.9) - q(0.1)).toFixed(2)}`; };
console.log('density', st(rows.map((r) => r.d)));
console.log('elements', st(rows.flatMap((r) => r.el)));
console.log('drum hits/bar', st(rows.map((r) => r.drum / r.bars)));
rows.sort((a, b) => a.d - b.d);
const show = (r) => console.log(` track ${r.c} ${r.mood} density ${r.d} | drum hits/bar ${(r.drum / r.bars).toFixed(1)} | melodic notes/section-bar ${(r.mel / r.bars).toFixed(1)} | elements ${Math.min(...r.el)}-${Math.max(...r.el)}`);
console.log('sparsest'); rows.slice(0, 3).forEach(show); console.log('densest'); rows.slice(-3).forEach(show);
