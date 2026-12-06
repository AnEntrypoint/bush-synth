import fs from 'fs';
const root = process.argv[3] || new URL('../../', import.meta.url).pathname;
const P = await import(root + 'scripts/live/gen/plan.js'), X = await import(root + 'scripts/live/gen/index.js');
const raw = JSON.parse(fs.readFileSync(root + 'scripts/lib/data/guide.json', 'utf8'));
const T = +(process.argv[2] || 24), g = P.resolve(raw, {}), n0 = g.now.arc.length;
const toks = (s) => (s ?? '').trim().split(/\s+/), HIT = /[xXoDdgO]/, NOTE = /^[a-g]b?-?\d/;
const res = []; let bar0 = 0;
for (let c = 0; c < T; c++) {
  let best = { win: 0, max: 0, sec: '' }, dens = null, mood = null;
  for (let k = 0; k < n0; k++) {
    const s = P.plan(g, c * n0 + k, bar0); bar0 += s.bars; const o = X.section(s), n = s.g.steps || 16; dens ??= s.g.axes.density; mood ??= s.g.mood;
    const per = [];
    for (let b = 0; b < s.bars; b++) {
      let v = 0;
      for (const rows of Object.values(o.tracks ?? {})) if (HIT.test(rows[b] ?? '')) v++;
      for (const p of [o.bass, ...(o.parts ?? [])]) { if (!p?.pattern) continue; const t = toks(p.pattern), L = t.length; if (!L) continue; const sl = []; for (let i = 0; i < n; i++) sl.push(t[(b * n + i) % L]); if (sl.some((x) => NOTE.test(x) || x === '-')) v++; }
      per.push(v);
    }
    for (let b = 0; b + 16 <= per.length || (b === 0 && per.length); b++) { const w = per.slice(b, b + 16), mx = Math.max(...w), mean = w.reduce((a, x) => a + x, 0) / w.length; if (mean > best.win) best = { win: mean, max: mx, sec: s.name }; }
  }
  res.push({ c, mood, dens, ...best });
}
res.sort((a, b) => a.dens - b.dens);
for (const r of res) console.log(`track ${String(r.c).padStart(2)} ${r.mood.padEnd(13)} density ${r.dens.toFixed(2)} busiest16 in ${r.sec.padEnd(7)} mean ${r.win.toFixed(1)} max-at-once ${r.max}`);
const ms = res.map((r) => r.max).sort((a, b) => a - b); console.log('max-at-once p10', ms[Math.floor(.1 * ms.length)], 'p90', ms[Math.floor(.9 * ms.length)], 'worst', ms.at(-1), 'over5', ms.filter((x) => x > 5).length + '/' + ms.length);
