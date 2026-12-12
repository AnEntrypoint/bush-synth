import fs from "fs";
const ROOT = process.env.GEN ?? "../../scripts/live/gen";
const plan = await import(ROOT + "/plan.js"), g = await import(ROOT + "/index.js");
const G0 = plan.resolve(JSON.parse(fs.readFileSync("../../scripts/lib/data/guide.json")), {});
const N = +(process.argv[2] ?? 120), n = 16, NM = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const pcOf = (tok) => { const m = /^([a-gA-G])([#b]?)-?\d/.exec(tok ?? ""); return m ? (NM.indexOf(m[1].toUpperCase()) + (m[2] === "#" ? 1 : m[2] === "b" ? 11 : 0)) % 12 : -1; };
const on = (x) => /^[a-gA-G]/.test(x ?? "");
const K = {}, per = (k) => (K[k] ??= { chg: 0, any: 0, hit: 0, early: 0, inChord: 0, notes: 0, tailN: 0, tailCorr: [] });
let bar0 = 0, errs = 0; const T = per("ALL"), pairs = [];
for (let i = 0; i < N; i++) {
  let s, o; try { s = g.plan(G0, i, bar0); bar0 += s.bars; o = g.section(s); } catch (e) { errs++; continue; }
  const zap = (o.parts ?? []).find((p) => p.id === "zapfx" && p.pattern && !(p.psyfx ?? []).includes("shepard-riser"));
  if (!zap) continue;
  const t = zap.pattern.trim().split(/\s+/), C = (o.chordChanges ?? []).filter((c) => c >= 1 && c < s.bars), k = per(s.name);
  const sc = s.g?.scale ?? [0, 2, 3, 5, 7, 8, 10], L = sc.length, root = Math.round(69 + 12 * Math.log2((s.g?.root_hz || 49) / 440));
  const deg = (d) => sc[((d % L) + L) % L] + 12 * Math.floor(d / L), pcs = (c) => new Set((o.chords?.[c]?.tones ?? []).map((d) => (((root + deg(d)) % 12) + 12) % 12));
  for (const c of C) { for (const q of [k, T]) q.chg++;
    let first = -1; for (let x = c * n - 4; x <= c * n + 4; x++) if (on(t[x])) { first = x; break; }
    if (first < 0) continue; const hit = Math.abs(first - c * n) <= 1, P = pcs(c);
    for (const q of [k, T]) { q.any++; q.hit += hit; q.early += first < c * n - 1; }
    if (hit) for (let x = first; x <= c * n + 1; x++) if (on(t[x])) for (const q of [k, T]) { q.notes++; q.inChord += P.has(pcOf(t[x])); }
    const fb = zap.sweeps?.delay_fb; if (Array.isArray(fb) && hit) { let nx = c * n + 2; while (nx < t.length && !(on(t[nx]) && t[nx] !== "-")) nx++; const gap = nx - first;
      const gs = fb.slice(2).filter((e) => e && typeof e === "object" && e.at <= c && e.at + e.bars >= c - 1); const to = gs.length ? Math.max(...gs.map((e) => e.to)) : fb[0]; pairs.push([gap, to - fb[0]]); for (const q of [k, T]) q.tailN++; }
  }
}
const r = (x) => Math.round(x * 1000) / 1000;
const corr = (P) => { if (P.length < 3) return null; const mx = P.reduce((a, p) => a + p[0], 0) / P.length, my = P.reduce((a, p) => a + p[1], 0) / P.length; let sxy = 0, sx = 0, sy = 0; for (const [x, y] of P) { sxy += (x - mx) * (y - my); sx += (x - mx) ** 2; sy += (y - my) ** 2; } return sx && sy ? r(sxy / Math.sqrt(sx * sy)) : 0; };
for (const [nm, k] of Object.entries(K)) console.log(nm.padEnd(7), JSON.stringify({ changes: k.chg, thrown: r(k.any / (k.chg || 1)), hitWithin16th: r(k.hit / (k.chg || 1)), startsEarly: k.early, pitchInNewChord: r(k.inChord / (k.notes || 1)) }));
console.log(JSON.stringify({ sections: N, errors: errs, tailPairs: pairs.length, gapVsFbRise_r: corr(pairs), fbRiseMedian: r(pairs.map((p) => p[1]).sort((a, b) => a - b)[pairs.length >> 1] ?? 0) }));
