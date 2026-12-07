import fs from "fs";
const W = new URL("../../", import.meta.url);
const plan = await import(new URL("scripts/live/gen/plan.js", W)), gen = await import(new URL("scripts/live/gen/index.js", W)), psy = await import(new URL("scripts/live/gen/psy.js", W));
const guide = plan.resolve(JSON.parse(fs.readFileSync(new URL("scripts/lib/data/guide.json", W))), {});
const N = +(process.argv[2] || 120), HIT = /[xXoDdg]/, NOTE = /^[a-g]/, PC = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
const toks = (p) => String(p ?? "").trim().split(/\s+/);
const lit = (o, id, b, n) => { if (o.tracks?.[id]) return HIT.test(o.tracks[id][b] ?? ""); const p = id === "bass" ? o.bass : (o.parts ?? []).find((x) => x.id === id); return !!p && toks(p.pattern).slice(b * n, b * n + n).some((x) => NOTE.test(x) || x === "-" && false); };
const ids = (o) => [...Object.keys(o.tracks ?? {}), ...(o.bass?.pattern ? ["bass"] : []), ...(o.parts ?? []).filter((p) => p.pattern).map((p) => p.id)];
const voices = (o, a, z, n) => { let s = 0, k = 0; for (let b = a; b < z; b++, k++) { const on = ids(o).filter((id) => lit(o, id, b, n)); s += on.filter((id) => !o.tracks?.[id]).length + (on.some((id) => o.tracks?.[id]) ? 1 : 0); } return k ? s / k : 0; };
const pcs = (pat) => toks(pat).filter((x) => NOTE.test(x)).map((x) => (PC[x[0]] + (x[1] === "b" ? -1 : 0) + 12) % 12);
const hookIn = (o, s) => { const mot = s.g.track_info?.motif, sc = plan.SCALES[s.g.scale] ?? s.g.scale; if (!mot || !Array.isArray(sc)) return null;
  const iv = mot.slice(1).map((d, i) => (sc[Math.round(d) % sc.length] - sc[Math.round(mot[i]) % sc.length] + 12) % 12);
  return (o.parts ?? []).some((p) => { const q = pcs(p.pattern); for (let i = 0; i + iv.length < q.length; i++) if (iv.every((v, j) => (q[i + j + 1] - q[i + j] + 12) % 12 === v)) return true; return false; }); };
const cut = (p, key = "cutoff") => { const c = p?.sweeps?.[key], v = p?.patch?.[key]; return Array.isArray(c) ? c : typeof v === "number" ? [v, v] : null; };
let bar0 = 0, prev = null, err = 0; const tracks = {}; const R = { j: [], span: [], bassJ: [], padJ: [], hook: { lock: [0, 0], break: [0, 0], peak: [0, 0] }, brk: { n: 0, kickOut: 0, bassOut: 0, carried: 0, build: 0, ret: 0, retD: [] }, io: { intro: [], outro: [], introStaged: 0, outroStaged: 0, introEnt: [], outroEx: [] } };
let grooveTail = null, cycles = new Set();
for (let i = 0; i < N; i++) { const s = gen.plan(guide, i, bar0); bar0 += s.bars; let o; try { o = gen.section(s); } catch (e) { err++; continue; }
  const n = s.g?.steps || 16, key = s.cycle; cycles.add(s.cycle); (tracks[key] ??= { bars: 0, bpm: s.bpm }).bars += s.bars; tracks[key].bpm = Math.max(tracks[key].bpm, s.bpm);
  if (prev && prev.s.cycle === s.cycle && ((prev.s.name === "lock" && s.name === "groove") || (prev.s.name === "break" && s.name === "peak"))) {
    const seen = new Set(); for (const p of [...(o.parts ?? [])]) { const q = (prev.o.parts ?? []).find((x) => x.id === p.id), a = cut(q), b = cut(p); if (!a || !b || seen.has(p.id)) continue; seen.add(p.id); R.j.push(Math.abs(Math.log2(b[0] / a[1])));
      const vals = []; for (let x = 0; x < prev.s.bars; x++) vals.push(psy.sweepAt(a.slice(0, 2), x, prev.s.bars)); for (let x = 0; x < s.bars; x++) vals.push(psy.sweepAt(b.slice(0, 2), x, s.bars)); const mx = Math.max(...vals), mn = Math.min(...vals); let lo = vals.indexOf(mn), hi = vals.findIndex((v, k) => k > lo && v >= mn + 0.9 * (mx - mn)); R.span.push(hi > lo ? hi - lo : 0); }
    const ba = cut(prev.o.bass), bb = cut(o.bass); if (ba && bb) R.bassJ.push(Math.abs(Math.log2(bb[0] / ba[1])));
    const pa = (prev.o.parts ?? []).find((x) => x.held_pad), pb = (o.parts ?? []).find((x) => x.held_pad); if (pa && pb && cut(pa, "post_lpf") && cut(pb, "post_lpf")) R.padJ.push(Math.abs(Math.log2(cut(pb, "post_lpf")[0] / cut(pa, "post_lpf")[1]))); }
  if (R.hook[s.name]) { const h = hookIn(o, s); if (h !== null) { R.hook[s.name][1]++; if (h) R.hook[s.name][0]++; } }
  if (s.name === "groove") grooveTail = { c: s.cycle, v: voices(o, Math.max(0, s.bars - 8), s.bars, n) };
  if (s.name === "break") { const B = R.brk; B.n++; const bars = s.bars; let k = 0, bs = 0; for (let b = 0; b < bars; b++) { if (lit(o, "kick", b, n)) k++; if (lit(o, "bass", b, n)) bs++; } if (!k) B.kickOut++; if (!bs) B.bassOut++;
    if ((o.parts ?? []).some((p) => toks(p.pattern).some((x) => NOTE.test(x)))) B.carried++;
    const sn = (a, z) => { let c = 0; for (const id of ["snare", "clap"]) for (let b = a; b < z; b++) c += (o.tracks?.[id]?.[b] ?? "").split(/\s+/).filter((x) => HIT.test(x)).length; return c; };
    if (sn(Math.max(0, bars - 8), bars) > sn(0, Math.max(1, bars - 8)) / Math.max(1, (bars - 8) / 8) + 1 || (o.parts ?? []).some((p) => (p.psyfx ?? []).some((f) => /riser|build/.test(f)))) B.build++; }
  if (s.name === "peak" && grooveTail?.c === s.cycle) { const v = voices(o, 0, Math.min(8, s.bars), n); R.brk.retD.push(v - grooveTail.v); if (v > grooveTail.v + 0.5) R.brk.ret++; }
  if (s.name === "intro" || s.name === "outro") { R.io[s.name].push(s.bars); const ev = ids(o).map((id) => { let f = -1, l = -1; for (let b = 0; b < s.bars; b++) if (lit(o, id, b, n)) { if (f < 0) f = b; l = b; } return s.name === "intro" ? f : l + 1; }).filter((b) => b > 0 && b < s.bars);
    const grid = new Set(ev.filter((b) => b % 8 === 0)); if (s.name === "intro") { R.io.introEnt.push(grid.size); if (grid.size >= 2 && s.bars >= 32) R.io.introStaged++; } else { R.io.outroEx.push(grid.size); if (grid.size >= 2 && s.bars >= 32) R.io.outroStaged++; } }
  prev = { s, o }; }
const md = (a) => { if (!a.length) return "-"; const b = [...a].sort((x, y) => x - y); return +b[Math.floor(b.length / 2)].toFixed(3); }, mean = (a) => a.length ? +(a.reduce((x, y) => x + y, 0) / a.length).toFixed(2) : "-", pct = (x, y) => y ? Math.round(100 * x / y) + "%" : "-";
const T = Object.values(tracks).slice(0, -1);
console.log(JSON.stringify({ sections: N, cycles: cycles.size, errors: err,
  r9: { partJumpMedianOct: md(R.j), partJumpsUnder10pct: pct(R.j.filter((x) => x < 0.14).length, R.j.length), pairs: R.j.length, rampSpanMedianBars: md(R.span), bassJumpMedianOct: md(R.bassJ), bassSmooth: pct(R.bassJ.filter((x) => x < 0.14).length, R.bassJ.length), padPairs: R.padJ.length, padJumpMedianOct: md(R.padJ) },
  r10: Object.fromEntries(Object.entries(R.hook).map(([k, [a, b]]) => [k, `${a}/${b}`])),
  r11: { breaks: R.brk.n, kickOut: R.brk.kickOut, bassOut: R.brk.bassOut, carried: R.brk.carried, build: R.brk.build, strongerReturn: R.brk.ret, returnDeltaMean: mean(R.brk.retD) },
  r12: { introBars: [Math.min(...R.io.intro), Math.max(...R.io.intro)], introUnder32: R.io.intro.filter((b) => b < 32).length + "/" + R.io.intro.length, outroBars: [Math.min(...R.io.outro), Math.max(...R.io.outro)], introStaged: R.io.introStaged + "/" + R.io.intro.length, outroStaged: R.io.outroStaged + "/" + R.io.outro.length, introEntriesMean: mean(R.io.introEnt), outroExitsMean: mean(R.io.outroEx), trackBars: [Math.min(...T.map((t) => t.bars)), Math.max(...T.map((t) => t.bars))], maxBpm: Math.max(...T.map((t) => t.bpm)) } }));
