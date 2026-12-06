import fs from 'fs';
const m = await import(new URL('../../scripts/live/gen/index.js', import.meta.url));
const P = await import(new URL('../../scripts/live/gen/psy.js', import.meta.url));
const raw = JSON.parse(fs.readFileSync(new URL('../../scripts/lib/data/guide.json', import.meta.url), 'utf8'));
const argv = process.argv.slice(2), opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const T = +opt('--tracks', 12), rateArg = opt('--rate', null), verbose = argv.includes('--events');
const taken = new Set(['--tracks', '--rate'].flatMap((k) => { const i = argv.indexOf(k); return i >= 0 ? [i, i + 1] : []; }));
const moods = argv.filter((a, i) => !a.startsWith('--') && !taken.has(i)); if (!moods.length) moods.push('grouch', 'dirty-hippy');
const count = (s) => (s || '').trim().split(/\s+/).filter(Boolean).length;
const shapeOf = (o) => ({ tracks: Object.fromEntries(Object.entries(o.tracks || {}).map(([id, r]) => [id, r.map(count)])), bass: count(o.bass?.pattern), parts: (o.parts || []).map((p) => count(p.pattern)) });
const quiet = (s) => ({ ...s, g: { ...s.g, psy: { ...(s.g.psy || {}), rate: 0 } } });

function run(mood, psyOver) {
  const g = m.resolve({ ...raw, now: { ...raw.now, mood } }, {}), n = g.now.arc.length, rows = [];
  let bar0 = 0;
  for (let c = 0; c < T; c++) for (let k = 0; k < n; k++) {
    const s = m.plan(g, c * n + k, bar0); bar0 += s.bars;
    const gg = { ...s.g, psy: { ...(s.g.psy || {}), ...(psyOver || {}) } }, sec = { ...s, g: gg };
    const o = m.section(quiet(s)), before = JSON.stringify(o), was = shapeOf(o);
    const R = (...keys) => m.rng(gg.seed, sec.idx, ...keys);
    const events = P.psy(gg, sec, R, o, o.bass, o.parts);
    rows.push({ mood, track: c, name: s.name, idx: s.idx, bars: s.bars, energy: s.energy, steps: gg.steps || 16, budget: P.budget(gg, sec), events, o, was, now: shapeOf(o), same: JSON.stringify(o) === before });
  }
  return rows;
}

const over = rateArg === null ? null : { rate: +rateArg };
const all = moods.flatMap((mood) => run(mood, over)), again = moods.flatMap((mood) => run(mood, over));
const zero = moods.flatMap((mood) => run(mood, { rate: 0 }));
const fails = { budget: [], window: [], overlap: [], first: [], running: [], tokens: [], params: [] };
const hist = {}, perMood = {};
let total = 0;

for (const r of all) {
  const tag = `${r.mood} t${r.track} ${r.name}`, ev = r.events, ph = r.budget.phrase;
  if (ev.length > r.budget.count) fails.budget.push(`${tag} ${ev.length}>${r.budget.count}`);
  for (let w = 0; w + 16 <= Math.max(16, r.bars); w++) { const c = ev.filter((e) => e.bar >= w && e.bar < w + 16).length; if (c > Math.ceil(r.budget.per16)) { fails.window.push(`${tag} bars ${w}-${w + 15}: ${c}`); break; } }
  const used = new Map();
  for (const e of ev) {
    for (let b = e.bar; b < e.bar + (e.bars || 1); b++) { if (used.has(b)) fails.overlap.push(`${tag} bar ${b} ${used.get(b)}+${e.kind}`); used.set(b, e.kind); }
    if (e.bar < ph) fails.first.push(`${tag} ${e.kind} bar ${e.bar}`);
    hist[e.kind] = (hist[e.kind] || 0) + 1; total++;
    (perMood[r.mood] ??= {})[e.kind] = (perMood[r.mood][e.kind] || 0) + 1;
  }
  for (let i = 1; i < ev.length; i++) if (ev[i].target === ev[i - 1].target) fails.running.push(`${tag} ${ev[i].target}`);
  for (const [id, lane] of Object.entries(r.o.tracks || {})) lane.forEach((bar, b) => { if (count(bar) !== r.steps) fails.tokens.push(`${tag} ${id} bar ${b}: ${count(bar)}`); });
  if (JSON.stringify(r.was) !== JSON.stringify(r.now)) fails.tokens.push(`${tag} token counts moved`);
  for (const p of r.o.parts || []) {
    if (count(p.pattern) !== r.bars * r.steps) fails.tokens.push(`${tag} part ${p.id}: ${count(p.pattern)}`);
    for (const [k, v] of Object.entries(p.sweeps || {})) {
      const lim = r.o && all[0] ? (m.BASE.melody.limits || {})[k] : null;
      if (!(k in (p.patch || {})) || !Array.isArray(v) || typeof v[0] !== 'number' || typeof v[1] !== 'number') fails.params.push(`${tag} ${p.id}.${k}`);
      for (const s of v.slice(2)) if (typeof s.to !== 'number' || !(s.bars > 0) || s.at < 0 || s.at + s.bars > r.bars || (lim && (s.to < lim[0] || s.to > lim[1]))) fails.params.push(`${tag} ${p.id}.${k} gesture ${JSON.stringify(s)}`);
    }
  }
}

for (const mood of moods) {
  const rows = all.filter((r) => r.mood === mood), names = [...new Set(rows.map((r) => r.name))];
  console.log(`\n== ${mood}: ${T} tracks, ${rows.reduce((t, r) => t + r.events.length, 0)} events in ${rows.reduce((t, r) => t + r.bars, 0)} bars`);
  for (const name of names) {
    const S = rows.filter((r) => r.name === name), bars = S.reduce((t, r) => t + r.bars, 0), ev = S.reduce((t, r) => t + r.events.length, 0);
    const worst = Math.max(...S.map((r) => (r.events.length * 16) / r.bars)), cap = Math.max(...S.map((r) => r.budget.per16));
    const kinds = {}; for (const r of S) for (const e of r.events) kinds[e.kind] = (kinds[e.kind] || 0) + 1;
    console.log(` ${name.padEnd(7)} bars ${String(bars).padStart(4)} events ${String(ev).padStart(3)} | per 16 bars mean ${((ev * 16) / bars).toFixed(2)} worst ${worst.toFixed(2)} budget<= ${cap.toFixed(2)} | ${P.KINDS.map((k) => `${k} ${kinds[k] || 0}`).join(' ')}`);
  }
  console.log(` kinds ${P.KINDS.map((k) => `${k} ${perMood[mood]?.[k] || 0}`).join(' ')}`);
  if (verbose) for (const r of rows) if (r.events.length) console.log(`  t${r.track} ${r.name} ${r.bars}b: ${r.events.map((e) => `${e.kind}@${e.bar}+${e.bars}:${e.target}`).join(' ')}`);
}

const share = P.KINDS.map((k) => [k, hist[k] || 0, total ? (hist[k] || 0) / total : 0]);
const overBudget = all.filter((r) => (r.events.length * 16) / r.bars > r.budget.per16 + 1e-9).length;
const same = JSON.stringify(all.map((r) => [r.events, r.o])) === JSON.stringify(again.map((r) => [r.events, r.o]));
const zeroEvents = zero.reduce((t, r) => t + r.events.length, 0), zeroMoved = zero.filter((r) => !r.same).length;
const maxShare = Math.max(0, ...share.map((s) => s[2])), missing = share.filter((s) => !s[1]).map((s) => s[0]);
console.log(`\n== all: ${all.length} sections, ${total} events`);
console.log(` histogram ${share.map(([k, c, f]) => `${k} ${c} (${(f * 100).toFixed(1)}%)`).join('  ')}`);
const line = (name, ok, read) => console.log(` ${ok ? 'PASS' : 'FAIL'} ${name}: ${read}`);
line('1 deterministic', same, same ? 'second pass identical' : 'second pass differs');
line('2 events per 16 bars <= budget', !overBudget && !fails.budget.length && !fails.window.length, `${overBudget} sections over rate, ${fails.budget.length} over count, ${fails.window.length} sliding 16-bar windows over ${fails.window.slice(0, 3).join('; ')}`);
line('3 same-bar overlaps', !fails.overlap.length, `${fails.overlap.length} ${fails.overlap.slice(0, 3).join('; ')}`);
line('3b none in first phrase', !fails.first.length, `${fails.first.length}`);
line('3c same target twice running', !fails.running.length, `${fails.running.length} ${fails.running.slice(0, 3).join('; ')}`);
line('4 every kind fires, none over 45%', !missing.length && maxShare <= 0.45, `missing [${missing.join(' ')}] max share ${(maxShare * 100).toFixed(1)}%`);
line('5 token counts and sweep params', !fails.tokens.length && !fails.params.length, `${fails.tokens.length} token faults, ${fails.params.length} param faults ${[...fails.tokens, ...fails.params].slice(0, 3).join('; ')}`);
line('6 rate 0 places nothing', !zeroEvents && !zeroMoved, `${zeroEvents} events, ${zeroMoved} sections changed`);
