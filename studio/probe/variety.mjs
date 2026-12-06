// savi 11-27 (lock-in): what repeats across tracks of one mood? no audio: reads the generator's own plans.
// node studio/probe/variety.mjs [mood ...] [--tracks 12]
import fs from 'fs';
const m = await import(new URL('../../scripts/live/gen/index.js', import.meta.url));
const raw = JSON.parse(fs.readFileSync(new URL('../../scripts/lib/data/guide.json', import.meta.url), 'utf8'));
const argv = process.argv.slice(2), ti = argv.indexOf('--tracks'), T = ti >= 0 ? +argv[ti + 1] : 12;
const moods = argv.filter((a, i) => !a.startsWith('--') && i !== ti + 1); if (!moods.length) moods.push('grouch', 'dirty-hippy');
const on = (p) => (p || '').trim().split(/\s+/).filter((t) => t && t !== '.' && t !== '-' && t !== '_').length;
const sd = (a) => { const mu = a.reduce((x, y) => x + y, 0) / a.length; return [mu, Math.sqrt(a.reduce((x, y) => x + (y - mu) ** 2, 0) / a.length)]; };
for (const mood of moods) {
  const g = m.resolve({ ...raw, now: { ...raw.now, mood } }, {}), n = g.now.arc.length, rows = [];
  let bar0 = 0;
  for (let c = 0; c < T; c++) {
    const tr = { secs: {} };
    for (let k = 0; k < n; k++) {
      const s = m.plan(g, c * n + k, bar0); bar0 += s.bars; const o = m.section(s);
      tr.bpm = s.bpm; tr.bars = (tr.bars || 0) + s.bars; tr.root = s.g.root_hz; tr.scale = (s.g.scale || []).join(',');
      const lanes = Object.entries(o.tracks || {}).map(([id, r]) => [id, r.reduce((t, b) => t + on(b), 0) / s.bars]).filter((x) => x[1] > 0);
      tr.secs[s.name] = { lanes: lanes.map((x) => x[0]).sort().join(' '), drum: lanes.reduce((t, x) => t + x[1], 0), bass: on(o.bass?.pattern) / s.bars,
        parts: (o.parts || []).map((p) => p.id).sort().join('+'), voices: (o.parts || []).map((p) => p.voice).sort().join('+'), mel: (o.parts || []).reduce((t, p) => t + on(p.pattern), 0) / s.bars,
        kit: o.kit ?? o.song ?? '', bassv: o.bass?.voice };
    }
    rows.push(tr);
  }
  console.log(`\n== ${mood}: ${T} tracks`);
  console.log(' bpm', [...new Set(rows.map((r) => r.bpm))].join(' '), '| root', [...new Set(rows.map((r) => r.root))].join(' '), '| scales', new Set(rows.map((r) => r.scale)).size, '| minutes', rows.map((r) => (r.bars * 4 / r.bpm).toFixed(1)).join(' '));
  for (const name of g.now.arc.map((a) => a.name)) {
    const S = rows.map((r) => r.secs[name]); const u = (k) => { const c = {}; for (const s of S) c[s[k]] = (c[s[k]] || 0) + 1; return Object.entries(c).sort((a, b) => b[1] - a[1]); };
    const f = (k) => { const [mu, d] = sd(S.map((s) => s[k])); return `${mu.toFixed(1)}±${d.toFixed(1)}`; };
    console.log(` ${name.padEnd(7)} drum hits/bar ${f('drum')} bass ${f('bass')} mel ${f('mel')} | lane sets ${u('lanes').length} | part sets ${u('parts').map((x) => x[0] + '×' + x[1]).join(', ')} | voices ${u('voices').length} | bass voices ${u('bassv').map((x) => x[0]).join(',')}`);
  }
}
