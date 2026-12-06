const C = await import("./capscan.mjs"); const fs = await import("fs");
const from = +(process.argv[3] || 3880), rows = C.walk(+(process.argv[4] || 4000)).filter((r) => r.idx >= from);
const dir = "/tmp/ldt" + (process.argv[2] || ""); fs.rmSync(dir, { recursive: true, force: true });
const LEADS = ["acid", "screech"], NOTE = /^[a-g]/;
const T = { sections: 0, both: 0, steps: 0, overlap: 0, leadSteps: 0, gaps: [], rests: [], runs: [], fill: [], dlyOverGap: [], fb: [], halves: 0, halfSilent: 0, gain: {} };
for (const r of rows) { const c = JSON.parse(fs.readFileSync(await C.capOf(r, dir))); const P = LEADS.map((id) => (c.parts ?? []).find((x) => x.id === id)).filter(Boolean);
  if (!P.length) continue; T.sections++; if (P.length === 2) T.both++;
  const L = P.map((p) => p.pattern.trim().split(/\s+/)), n = L[0].length, on = (t, i) => t[i] && t[i] !== ".", st = 60 / r.bpm / 4;
  T.steps += n;
  for (let i = 0; i < n; i++) { const k = L.filter((t) => on(t, i)).length; if (k) T.leadSteps++; if (k > 1) T.overlap++; }
  for (const [j, t] of L.entries()) { const p = P[j]; (T.gain[p.id] ??= []).push(p.gain);
    let run = 0, rest = 0, hits = 0, sounding = 0;
    for (let i = 0; i < n; i++) { if (on(t, i)) sounding++; if (NOTE.test(t[i])) { hits++; if (rest > 0 && hits > 1) T.rests.push(rest); rest = 0; run++; } else if (t[i] === ".") { if (run) T.runs.push(run); run = 0; rest++; } }
    T.fill.push(sounding / n);
    for (let b = 0; b + 64 <= n; b += 64) { let k = 0; for (let q = 0; q < 4; q++) if (t.slice(b + q * 16, b + q * 16 + 16).some((x) => NOTE.test(x))) k++; if (k) { T.halves++; T.halfSilent += k; } }
    let g = 0, gs = []; for (let i = 0; i < n; i++) { const any = L.some((x) => on(x, i)); if (!any) g++; else { if (g >= 4) gs.push(g); g = 0; } }
    if (j === 0) { T.gaps.push(...gs); const mg = gs.length ? gs.sort((a, b) => a - b)[gs.length >> 1] : 0; if (mg) { T.dlyOverGap.push((p.delay_time ?? p.patch?.delay_time ?? 0) / (mg * st)); T.fb.push(p.delay_fb ?? p.patch?.delay_fb ?? 0); } } } }
const md = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return +s[s.length >> 1].toFixed(3); };
console.log(JSON.stringify({ sections: T.sections, bothLeads: T.both, overlapShareOfLeadSteps: +(T.overlap / Math.max(1, T.leadSteps)).toFixed(4), overlapSteps: T.overlap, leadFillMedian: md(T.fill), barsSpokenPer4: +(T.halfSilent / Math.max(1, T.halves)).toFixed(2), restBetweenNotesMedian: md(T.rests), noteRunMedian: md(T.runs), silentGapMedianSteps: md(T.gaps), delayTimeOverGapMedian: md(T.dlyOverGap), delayFbMedian: md(T.fb), gain: Object.fromEntries(Object.entries(T.gain).map(([k, v]) => [k, md(v)])) }));
