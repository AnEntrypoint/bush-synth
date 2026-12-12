import { seeded, NAMES, clamp, lerp, r3, r4 } from "./seed.js";
import { MELODY as DEFAULTS } from "./defaults.js";
export { DEFAULTS };

const whole = (v, a, b) => clamp(Math.round(Number.isFinite(v) ? v : a), a, b);
const pickAt = (list, u) => list[Math.min(list.length - 1, Math.floor(u * list.length))];
const pick = (r, list) => pickAt(list, r());
const numbers = (list) => (Array.isArray(list) ? list.filter((v) => Number.isFinite(v)) : []);

const noteName = (midi) => { let m = Math.round(midi); while (m < 12) m += 12; while (m > 119) m -= 12; return NAMES[m % 12] + (Math.floor(m / 12) - 1); };

const motifOf = (P, cycleSteps, hits, pool, r) => {
  const win = numbers(P.window), from = whole(win[0] ?? 0, 0, cycleSteps - 1), to = whole(win[1] ?? cycleSteps, from + 1, cycleSteps), span = to - from;
  const w0 = numbers(P.step_weight), off = P.offbeat ?? 0, weights = off ? Array.from({ length: cycleSteps }, (_, s) => (w0.length ? Math.max(0, w0[s % w0.length]) : 1) * (s % 2 ? 1 + 2 * off : s % 4 === 0 ? 1 - 0.6 * off : 1)) : w0, base = whole(P.hits, 1, span), turn = Math.floor(r() * span), marked = new Set();
  for (let i = 0; i < base; i++) marked.add(from + ((Math.floor((i * span) / base) + turn) % span));
  const pull = clamp(P.euclid, 0, 1), scored = [];
  for (let s = from; s < to; s++) {
    const weight = weights.length ? Math.max(0, weights[s % weights.length]) : 1, score = (marked.has(s) ? pull : 0) + (1 - pull) * weight * r();
    if (score > 0) scored.push({ s, score });
  }
  scored.sort((a, b) => b.score - a.score || a.s - b.s);
  const steps = scored.slice(0, hits).map((x) => x.s).sort((a, b) => a - b);
  const MO = numbers(P.motif); if (MO.length > 1 && MO.every((d) => pool.includes(d))) return { steps, cell: MO, from, to };
  const cell = [r() < (P.root_start ?? 1) ? pool[0] : pick(r, pool)];
  for (let i = 1; i < whole(P.cell_size, 1, 64); i++) { const was = cell[i - 1], k = pool.indexOf(was); cell.push(k >= 0 && r() < (P.step_odds ?? 0) ? pool[clamp(k + (r() < 0.5 ? -1 : 1), 0, pool.length - 1)] : pick(r, pool)); }
  return { steps, cell, from, to };
};

const mutated = (motif, pool, events, moveOdds, r, step) => {
  const steps = [...motif.steps], cell = [...motif.cell];
  const slot = (w) => (cell.length > 1 ? 1 + Math.min(cell.length - 2, Math.floor(w * (cell.length - 1))) : 0);
  for (let e = 0; e < events; e++) {
    const which = r(), side = r(), where = r(), what = r();
    if (which < moveOdds && steps.length) {
      const i = Math.min(steps.length - 1, Math.floor(where * steps.length)), to = steps[i] + (side < 0.5 ? -1 : 1);
      if (to >= motif.from && to < motif.to && !steps.includes(to)) steps[i] = to;
      else cell[slot(where)] = pickAt(pool, what);
    } else { const i = slot(where), k = i > 0 ? pool.indexOf(cell[i - 1]) : -1; cell[i] = k >= 0 && r() < step ? pool[clamp(k + (what < 0.5 ? -1 : 1), 0, pool.length - 1)] : pickAt(pool, what); }
  }
  steps.sort((a, b) => a - b);
  return { ...motif, steps, cell };
};

const pcOf = (m) => ((m % 12) + 12) % 12;
const smooth = (x) => { const c = clamp(x, 0, 1); return c * c * (3 - 2 * c); };
const widen = (notes0, RG, X) => {
  const { scale, root, steps, e, peak, pitch, degree, chords, rr, rs } = X, notes = [...notes0].sort((a, b) => a.t - b.t);
  if (notes.length < 2) return notes;
  const inKey = new Set(scale.map(pcOf)), near = (m, set) => { for (let k = 0; k < 7; k++) { if (set.has(pcOf(m - k - root))) return m - k; if (set.has(pcOf(m + k - root))) return m + k; } return m; };
  const key = (m) => near(Math.round(m), inKey), stepBy = (m, k) => { let x = m, n = Math.abs(Math.round(k)); const d = k < 0 ? -1 : 1; while (n > 0) { x += d; if (inKey.has(pcOf(x - root))) n--; } return x; };
  const CD = numbers(RG.chord_degrees).length ? numbers(RG.chord_degrees) : [0, 2, 4];
  const chordAt = (bar) => { if (chords) { let c = null; for (const x of chords) if ((x?.bar ?? 0) <= bar) c = x; const tn = numbers(c?.tones);
      if (tn.length) return new Set(tn.map((v) => pcOf(v > 24 ? v - root : degree(v))));
      if (Number.isFinite(c?.degree)) return new Set(CD.map((d) => pcOf(degree(c.degree + d)))); }
    return new Set(CD.map((d) => pcOf(pitch(bar, d)))); };
  const vary = (v) => v * lerp(1 - (RG.vary ?? 0), 1 + (RG.vary ?? 0), rs());
  const sorted = notes.map((n) => n.midi).sort((a, b) => a - b), med = sorted[sorted.length >> 1];
  const span = Math.max(12, Math.min(RG.span_max ?? 24, TWO_OCTAVES, Math.round(lerp(RG.span_low, RG.span_high, rs()) + (peak ? RG.peak_open ?? 0 : 0) + (RG.energy_open ?? 0) * e)));
  let RL = numbers(RG.register).length > 1 ? numbers(RG.register) : [-7, 2], lo = Number.isFinite(X.home) ? X.home + Math.round(lerp(RL[0], RL[1], X.register ?? 0.5)) : med - Math.round(span * (RG.anchor ?? 0.35)), hi = lo + span;
  { const top = RG.top_midi ?? 95; if (hi > top) { lo -= hi - top; hi = top; } }
  notes.mid = lo + span / 2;
  const DV = RG.develop ?? {}, ops = Object.keys(DV).filter((k) => DV[k] > 0), wsum = ops.reduce((a, k) => a + DV[k], 0), TR = numbers(RG.transpose);
  const pb = Math.max(1, X.phraseBars), every = Math.max(1, Math.round(RG.state_every ?? 2)), groups = new Map();
  for (const n of notes) { const p = Math.floor(n.t / (steps * pb)); if (!groups.has(p)) groups.set(p, []); groups.get(p).push(n); }
  for (const [p, ns] of groups) { if (p % every === 0 || !wsum) continue;
    let u = rr() * wsum, op = ops[ops.length - 1]; for (const k of ops) { if (u < DV[k]) { op = k; break; } u -= DV[k]; }
    const a = ns[0].midi;
    if (op === "transpose" && TR.length) { const k = TR[Math.floor(rr() * TR.length)]; for (const n of ns) n.midi = stepBy(n.midi, k); }
    else if (op === "invert") for (const n of ns) n.midi = key(2 * a - n.midi);
    else if (op === "expand") for (const n of ns) n.midi = key(a + (RG.expand ?? 1.5) * (n.midi - a));
    else if (op === "retro") { const ms = ns.map((n) => n.midi).reverse(); ns.forEach((n, i) => { n.midi = ms[i]; }); } }
  const CB = numbers(RG.contour_bars), G = Math.max(1, CB.length ? CB[Math.floor(rs() * CB.length)] : 8), CP = numbers(RG.contour_peak), pk = clamp(lerp(CP[0] ?? 0.6, CP[1] ?? CP[0] ?? 0.6, rs()), 0.1, 0.9);
  const reach = lerp(RG.reach_low ?? 0, RG.reach_high ?? 0, e) + (peak ? RG.peak_reach ?? 0 : 0), settle = RG.settle ?? 1;
  for (const n of notes) { const x = ((n.t / steps) % G) / G, h = x < pk ? smooth(x / pk) : 1 - settle * smooth((x - pk) / (1 - pk)); n.midi = stepBy(key(n.midi), Math.round(h * reach)); }
  { const CR = numbers(RG.call_lift).length > 1 ? numbers(RG.call_lift) : [2, 4], k = Math.round(lerp(CR[0], CR[1], rs())), pb2 = Math.max(2, X.phraseBars);
    if (k > 0) for (const n of notes) { const resp = (Math.floor(n.t / steps) % pb2) % 2 === 1; n.midi = stepBy(n.midi, resp ? Math.ceil(k / 2) : -Math.floor(k / 2)); } }
  const SS = Math.max(1, Math.round(RG.strong_steps ?? 8)), strong = (n) => (n.t % steps) % SS === 0;
  const at = new Set(notes.map((n) => n.t)), lands = (n) => !strong(n) && ((n.t + 1) % steps) % SS === 0 && !at.has(n.t + 1);
  for (const n of notes) if (strong(n) || lands(n)) n.midi = near(n.midi, chordAt(Math.floor((n.t + (lands(n) ? 1 : 0)) / steps)));
  const pass = vary(RG.passing ?? 0), nb = vary(RG.neighbour ?? 0), chro = vary(RG.chroma ?? 0), disp = vary(RG.displace ?? 0) * lerp(RG.displace_low ?? 1, 1, e);
  for (let i = 1; i < notes.length; i++) { const n = notes[i], p = notes[i - 1], q = notes[i + 1], u = rr(), v = rr();
    if (strong(n) || lands(n) || n.t % 4 === 0 || n.slide) continue;
    if (q && strong(q) && q.t - n.t <= 2 && u < chro) n.midi = q.midi + (v < (RG.chroma_below ?? 0.7) ? -1 : 1);
    else if (q && Math.abs(q.midi - p.midi) === 2 && u < (RG.chroma_pass ?? 2 * chro)) n.midi = (p.midi + q.midi) / 2;
    else if (q && Math.abs(q.midi - p.midi) >= 3 && Math.abs(q.midi - p.midi) <= 5 && u < pass) { const m = key((p.midi + q.midi) / 2); if (m !== p.midi && m !== q.midi) n.midi = m; }
    else if (n.midi === p.midi && u < nb) n.midi = stepBy(p.midi, v < 0.5 ? -1 : 1);
    else if (u < disp) n.midi += v < 0.5 ? 12 : -12; }
  for (const n of notes) { while (n.midi > hi) n.midi -= 12; while (n.midi < lo) n.midi += 12; }
  { const ms = notes.map((n) => n.midi), a = Math.min(...ms), b = Math.max(...ms), have = b - a, want = Math.min(span, RG.fill ?? span) - 1;
    if (have >= 7 && have < want) { const f = Math.min(RG.fill_max ?? 1.6, want / have), c = (a + b) / 2, tl = lo + span / 2 - c; for (const n of notes) n.midi = clamp(key(c + tl + (n.midi - c) * f), lo, hi); } }
  return notes;
};

const LEAD_BAND = [500, 2000], TWO_OCTAVES = 36;
export const BED_PATCH = { osc1_index: 0.5, envmod: 0.8, post_lpf: 3000, delay_wet: 0.04, reverb_wet: 0.18, lfo1_amp: 0.15, width: 1, a: 0.6, hpf: 220 };
const soundOf = (M, P, row, sec) => {
  const e = sec.energy, patch = { ...P.patch }, sweeps = {}, limits = M.limits ?? {};
  const fit = (k, v) => { const l = numbers(limits[k]); return r4(l.length > 1 ? clamp(v, l[0], l[1]) : v); };
  const open = lerp(P.cutoff_low, P.cutoff_high, e) * M.brightness * row.bright, shut = open * P.closed_share, way = clamp(row.sweep, -1, 1);

  const arc = sec.g?.arc ?? [], k = arc.findIndex((a, i) => { let t = 0; for (let j = 0; j < i; j++) t += arc[j].bars; return t === sec.at && a.name === sec.name; });
  let from = 0; for (let i = 0, t = 0; i <= k; t += arc[i].bars, i++) if ((M.open_from ?? ["intro", "peak"]).includes(arc[i].name)) from = t;
  const ob = Math.max(1, M.open_bars ?? 64), lift = (b) => { const x = clamp((b - from) / ob, 0, 1); return lerp(P.closed_share, 1, x * x * (3 - 2 * x)); };
  const atA = sec.at ?? 0, atZ = atA + (sec.bars ?? 0);
  const opening = k >= 0 && lift(atA) < 1, w0 = k >= 0 && way > 0 ? 0 : way;
  const first = fit("cutoff", (w0 > 0 ? lerp(open, shut, w0) : open) * (opening ? lift(atA) : 1)), last = fit("cutoff", (w0 < 0 ? lerp(open, shut, -w0) : open) * (opening ? lift(atZ) : 1));
  patch.cutoff = first;
  if (first !== last) sweeps.cutoff = [first, last];
  const resoFirst = fit("reso", P.reso_low * M.squelch), resoLast = fit("reso", lerp(P.reso_low, P.reso_high, e) * M.squelch);
  patch.reso = resoFirst;
  if (resoFirst !== resoLast) sweeps.reso = [resoFirst, resoLast];
  if (patch.envmod !== undefined) patch.envmod = fit("envmod", patch.envmod * M.squelch * lerp(M.envmod_low_energy, M.envmod_high_energy, e));
  for (const k of Array.isArray(M.fm_params) ? M.fm_params : []) if (typeof patch[k] === "number") patch[k] = fit(k, patch[k] * M.fm * lerp(M.fm_low_energy, M.fm_high_energy, e));
  const room = M.space * row.space, wet = fit("delay_wet", (patch.delay_wet ?? 0) * room * lerp(M.space_low_energy, M.space_high_energy, e)), wetLast = fit("delay_wet", wet * row.space_rise);
  patch.delay_wet = wet;
  if (wet !== wetLast) sweeps.delay_wet = [wet, wetLast];

  { const rt = seeded(sec.g?.seed ?? 0, "echo-throw", sec.cycle ?? 0), dry = rt() < 0.25, every = rt() < 0.5 ? 8 : 16, half = rt() < 0.5, peak = Math.max(wet, wetLast);
    if (dry || peak <= 0) { patch.delay_wet = 0; delete sweeps.delay_wet; }
    else { const base = Math.min(0.03, peak), to = r4(clamp(peak * 1.15, 0.16, 0.34)), gs = [];
      for (let b = every - 1; b < (sec.bars | 0); b += every) gs.push({ at: half ? b + 0.5 : b, bars: half ? 0.5 : 1, to, curve: 0.2 });
      patch.delay_wet = base; if (gs.length) sweeps.delay_wet = [base, base, ...gs]; else delete sweeps.delay_wet; } }
  patch.delay_fb = fit("delay_fb", (patch.delay_fb ?? 0) * M.feedback);
  patch.reverb_wet = fit("reverb_wet", ((patch.reverb_wet ?? 0) + M.reverb) * room);
  if (P.wet_cap) { patch.reverb_wet = Math.min(patch.reverb_wet, P.wet_cap.reverb ?? 1); patch.delay_wet = Math.min(patch.delay_wet, P.wet_cap.delay ?? 1); patch.delay_fb = Math.min(patch.delay_fb, P.wet_cap.fb ?? 1); if (sweeps.delay_wet) sweeps.delay_wet = sweeps.delay_wet.map((v) => Math.min(v, P.wet_cap.delay ?? 1)); }
  patch.post_drive = fit("post_drive", (patch.post_drive ?? 0) + M.drive);
  const stepSeconds = 60 / Math.max(1, sec.bpm) / 4;
  patch.delay_time = fit("delay_time", P.delay_steps * stepSeconds);
  if (P.lfo1_steps > 0) patch.lfo1_rate = fit("lfo1_rate", 1 / (P.lfo1_steps * stepSeconds));
  for (const k in patch) if (typeof patch[k] === "number") patch[k] = fit(k, patch[k]);
  return { patch, sweeps };
};

function midbassFor(M, style) {
  const MB = M.parts?.midbass, row = MB?.by_style?.[style];
  if (!row) return M;
  const { sections, vowel_env, ...part } = row, patch = vowel_env != null ? { ...(MB.patch ?? {}), vowel_env } : MB.patch;
  return { ...M, parts: { ...M.parts, midbass: { ...MB, ...part, patch } }, jobs: { ...M.jobs, midbass: { ...(M.jobs?.midbass ?? { job: "low" }), ...(sections ? { sections } : {}) } } };
}

export const melody = (g, sec, R) => {
  const M = midbassFor(g.melody ?? DEFAULTS, g.track_info?.style), rows = M.sections ?? {}, named = rows[sec.name] ?? {};
  const row = { ...DEFAULTS.sections.default, ...(rows.default ?? {}), ...named, parts: { ...(rows.default?.parts ?? {}), ...(named.parts ?? {}) } };
  const steps = whole(g.steps, 1, 64), bars = whole(sec.bars, 1, 4096), total = steps * bars, e = sec.energy;
  const scale = numbers(g.scale).length ? numbers(g.scale) : [0], stray = M.variety_pivot > 0 ? g.variety / M.variety_pivot : 1;
  const degree = (i) => { const n = scale.length, d = Math.round(i); return scale[((d % n) + n) % n] + 12 * Math.floor(d / n); };

  const pitch = (bar, d) => { const c = Math.round(sec.centres?.[bar] ?? 0); let t = ((degree(c) % 12) + 12) % 12; if (t > 6) t -= 12; return t + degree(c + d) - degree(c); };
  const root = Math.round(69 + 12 * Math.log2(g.root_hz / 440)), phraseBars = whole(M.phrase_bars, 1, 4096), mutateBars = whole(g.mutate_bars, 1, 4096);
  const home = (...keys) => seeded(g.seed, "melody", sec.cycle, ...keys);
  const busy = M.density * row.density * lerp(M.density_low_energy, M.density_high_energy, e);

  const chosen = [];
  for (const id in M.parts ?? {}) {
    const P = M.parts[id];
    if (!P || e < P.energy_low || e > P.energy_high) continue;
    const chance = P.odds * row.play * (row.parts[id] ?? 1), roll = R("melody", id, "play")();
    if (roll < chance) chosen.push({ id, P, margin: chance - roll });
  }
  { const LP = M.parts?.[M.lead_id];

    if (LP && (M.lead_in ?? []).includes(sec.name) && !chosen.some((c) => c.id === M.lead_id)) chosen.push({ id: M.lead_id, P: LP, margin: 2 });
    for (const c of chosen) if (c.id === M.lead_id && (M.lead_in ?? []).includes(sec.name)) c.margin = 2; }
  chosen.sort((a, b) => b.margin - a.margin || (a.id < b.id ? -1 : 1));

  { const J = M.jobs ?? {}, taken = new Set();
    const kept = chosen.filter(({ id }) => { const j = J[id]; if (!j) return true; if (j.sections && !j.sections.includes(sec.name)) return false; if (taken.has(j.job)) return false; taken.add(j.job); return true; });
    const hook = kept.some(({ id }) => J[id]?.job === "hook");
    chosen.length = 0; for (const c of kept) if (!(J[c.id]?.needs && !hook)) chosen.push(c); }
  const picked = chosen.slice(0, whole(lerp(M.parts_low_energy, M.parts_high_energy, e), 0, 64));
  const viaHook = new Set();
  const TK = M.talk ?? DEFAULTS.talk ?? {}, talking = !!TK.on && (TK.sections ?? []).includes(sec.name) && (picked.some((x) => x.id === M.lead_id) || (M.lead_in ?? []).includes(sec.name));
  if (talking) for (const id in M.parts ?? {}) { const P = M.parts[id], J = M.jobs?.[id];
    if (J?.job !== "answer" || !P || !(P.lead > 0) || e < Math.min(P.energy_low, M.parts?.[M.lead_id]?.energy_low ?? P.energy_low, TK.energy_floor ?? 1) || e > P.energy_high || picked.some((x) => x.id === id)) continue;
    if (!(P.odds > 0) || home("talk-join", id)() >= lerp(TK.join_low, TK.join_high, clamp(e, 0, 1))) viaHook.add(id); picked.push({ id, P, margin: 0 }); }

  const playing = picked.sort((a, b) => b.P.lead - a.P.lead || (a.id < b.id ? -1 : 1));
  const leads = playing.filter((x) => x.P.lead > 0).length, claimed = new Set(), out = [];
  const talkTurn = talking ? whole(TK.turn_bars, 1, phraseBars) : 0, talkGap = talking ? Math.round(lerp(TK.gap_high, TK.gap_low, clamp(e, 0, 1))) : 0, talkBurst = talking ? Math.max(1, Math.round(lerp(TK.burst_low, TK.burst_high, clamp(e, 0, 1)))) : 0;
  const talkBars = (answers) => { const set = new Set();
    if (leads > 1) { for (let b = 0; b < phraseBars; b++) if ((Math.floor(b / talkTurn) % 2 === 1) === answers) set.add(b); }
    else { const keep = clamp(Math.round(phraseBars * lerp(TK.keep_low, TK.keep_high, clamp(e, 0, 1))), 1, phraseBars - 1); for (let b = 0; b < phraseBars; b++) if ((b < keep) !== answers) set.add(b); }
    return set; };

  const spoken = new Map();

  const GEST = { pluck: 0.22, scoop: 0.1, ghost: 0.14, ...(M.gestures ?? {}) };

  const CH = g.character?.melody ?? {}, lean = numbers(CH.lean), stepOdds = CH.step ?? 0;
  for (const { id, P: P1 } of playing) {
    const P0 = { ...P1, hold_steps: P1.hold_steps * (CH.hold ?? 1), leap: P1.leap * (CH.leap ?? 1), step_odds: stepOdds, offbeat: CH.offbeat ?? 0 };
    const mutate = (m, n, r) => mutated(m, pool, n, M.mutate_move, r, stepOdds);
    const RV = Array.isArray(P0.rhythms) && P0.rhythms.length ? P0.rhythms[Math.floor(home(id, "rhythm")() * P0.rhythms.length)] : null, P = RV ? { ...P0, ...RV, step_odds: P0.step_odds, offbeat: P0.offbeat } : P0;
    const cycleSteps = whole(P.cycle_steps, 1, 4096), hits = whole(P.hits * busy * (CH.hits ?? 1), 1, cycleSteps);
    const JOB = M.jobs?.[id]?.job, shaped = JOB === "hook" || JOB === "answer", tr = seeded(g.seed, "melody-track", g.mood ?? "", sec.cycle, id);
    const pc = numbers(P.cell_degrees).length ? numbers(P.cell_degrees) : [0], hi = Math.max(...pc), pool0 = lean.length ? [...pc, ...lean.filter((d) => d <= hi && d >= Math.min(...pc))].sort((a, b) => a - b) : pc;
    const pool = shaped && pool0.length > 3 ? (() => { const rest = pool0.filter((d) => d !== 0).map((d) => [tr(), d]).sort((a, b) => a[0] - b[0]).map((x) => x[1]); return [0, ...rest.slice(0, Math.max(2, Math.ceil(rest.length * (0.45 + 0.3 * tr()))))]; })() : pool0;
    const to = shaped ? seeded(g.seed, "melody-open", g.mood ?? "", sec.cycle, id) : null, PA = to ? { ...P, euclid: clamp(P.euclid - 0.35 * to(), 0, 1) } : P, hitsA = to ? whole(hits + Math.floor(to() * 3) - 1, 1, cycleSteps) : hits;
    const variants = [motifOf(PA, cycleSteps, hitsA, pool, home(id, "motif"))], events = whole(M.mutate_events * stray, 0, 64);
    for (let v = 1; v * mutateBars < bars; v++) variants.push(mutate(variants[v - 1], events, R("melody", id, "mutate", v)));

    const ab = M.phrase_memory ?? 1, answers = variants.map((m, v) => mutate(m, Math.max(1, events), R("melody", id, "answer", v))), twists = variants.map((m, v) => mutate(m, Math.max(1, events) + 1, R("melody", id, "twist", v)));

    const cBars = [4, 8, 16][Math.min(2, Math.floor(home(id, "c-bar")() * 3))];
    const RV2 = shaped && Array.isArray(P0.rhythms) && P0.rhythms.length > 1 ? P0.rhythms.filter((x) => x !== RV)[Math.floor(tr() * (P0.rhythms.length - (RV ? 1 : 0)))] : null, PB = RV2 ? { ...P0, ...RV2 } : P;
    const hitsB = whole(PB.hits * busy + (tr() < 0.5 ? -1 : 1), 1, cycleSteps), lineB = shaped ? motifOf(PB, cycleSteps, hitsB, pool, tr) : null;
    const top = Math.max(...pool), inv = shaped ? { steps: [...variants[0].steps], cell: variants[0].cell.map((d) => { const m = top - d; return pool.reduce((b, x) => (Math.abs(x - m) < Math.abs(b - m) ? x : b), pool[0]); }) } : null;
    const motifAt = (bar) => { const v = Math.min(variants.length - 1, Math.floor(bar / mutateBars)), pos = bar % phraseBars, grp = Math.floor(bar / 8) % 4;
      if (shaped && grp === 2 && lineB) return pos % 2 === 1 ? mutate(lineB, 1, R("melody", id, "bB", bar)) : lineB;
      if (shaped && grp === 3 && inv) return pos % 2 === 1 ? answers[v] : inv;
      if (ab <= 0 || phraseBars < 2) return variants[v]; return (bar + 1) % cBars === 0 ? twists[v] : pos % 2 === 1 ? answers[v] : variants[v]; };
    const wrap = (b) => ((Math.round(b) % phraseBars) + phraseBars) % phraseBars;
    const inTalk = talking && P.lead > 0, full = id === M.lead_id && M.lead_rest === 0 && sec.name === "peak", speak = full ? new Set(Array.from({ length: phraseBars }, (_, b) => b)) : inTalk ? talkBars(M.jobs?.[id]?.job === "answer") : new Set(numbers(P.speak_bars).map(wrap)), solo = new Set(!inTalk && P.lead > 0 && leads === 1 ? numbers(P.solo_bars).map(wrap).filter((b) => !speak.has(b)) : []);
    const enterBar = Math.min(bars - 1, Math.floor((bars * clamp(row.enter_share + P.enter_share, 0, 1)) / phraseBars) * phraseBars);
    const yields = (bar) => P.lead > 0 && claimed.has(bar) && home("yield", bar % phraseBars)() < M.conversation;
    const exitBar = bars - Math.round(bars * clamp(row.exit_share ?? 0, 0, 1)), modeOf = (bar) => (bar < enterBar || bar >= exitBar || yields(bar) ? 0 : speak.has(bar % phraseBars) ? 1 : solo.has(bar % phraseBars) ? 2 : 0);
    let base = root + 12 * Math.round(P.octave + M.octave_shift); const dice = R("melody", id, "notes");
    let notes = [], spokenPhrase = -1;
    for (let t = 0; t < total; t++) {
      const bar = Math.floor(t / steps), motif = motifAt(bar), back = ab > 0 && phraseBars > 2 && bar % phraseBars === 2 ? 2 * steps : 0, at = motif.steps.indexOf((t - back) % cycleSteps);
      const rolls = [dice(), dice(), dice(), dice(), dice(), dice(), dice()];
      if (at < 0) continue;
      const mode = modeOf(bar);
      if (!mode || (mode === 2 && rolls[0] >= P.solo_keep)) continue;
      const count = Math.floor(t / cycleSteps) * motif.steps.length + at, phrase = Math.floor(bar / phraseBars);
      const deg = rolls[1] < P.sample_hold ? pickAt(pool, rolls[2]) : motif.cell[count % motif.cell.length];
      const lift = (rolls[3] < P.leap * stray ? Math.round(P.leap_octaves) : 0) + (mode === 2 ? Math.round(P.solo_octave) : 0);
      const opens = phrase !== spokenPhrase;
      spokenPhrase = phrase;
      const length = Math.max(1, Math.floor(P.hold_steps) + (rolls[6] < P.hold_steps - Math.floor(P.hold_steps) ? 1 : 0));
      notes.push({ t, midi: base + 12 * lift + pitch(bar, deg), accent: rolls[4] < (opens ? Math.max(P.phrase_accent, P.accent) : P.accent) * M.accent, slide: rolls[5] < P.slide * M.slide, length });
    }
    if (inTalk && talkGap > 0) { let end = -1e9, run = 0; notes = notes.filter((n) => { const rest = n.t - end;
      if (rest >= talkGap) run = 0; else if (run >= talkBurst) return false;
      run++; end = n.t + n.length; return true; }); }
    const voiced = [...speak, ...solo], lastSpoken = voiced.length ? Math.max(...voiced) : -1, lines = (Array.isArray(P.fill_lines) ? P.fill_lines : []).map(numbers).filter((l) => l.length);
    const stride = whole(P.fill_stride, 1, steps), dropSteps = whole(P.drop_steps, 0, steps);
    for (let p = 0; lastSpoken >= 0 && p * phraseBars + lastSpoken < bars; p++) {
      const bar = p * phraseBars + lastSpoken, end = (bar + 1) * steps, turn = R("melody", id, "turn", p), fillRoll = turn(), dropRoll = turn();
      if (!modeOf(bar)) continue;
      if (lines.length && fillRoll < P.fill * row.fill) {
        const line = pick(home(id, "fill", p % 2), lines), start = Math.max(bar * steps, end - line.length * stride);
        notes = notes.filter((n) => n.t < start || n.t >= end);
        line.forEach((d, i) => { const t = end - (line.length - i) * stride; if (t >= start) notes.push({ t, midi: base + pitch(bar, d), accent: i === line.length - 1 && turn() < P.phrase_accent * M.accent, slide: false, length: 1 }); });
      } else if (dropRoll < P.drop * row.drop) notes = notes.filter((n) => n.t < end - dropSteps || n.t >= end);
    }
    { const RG = M.range ?? DEFAULTS.range; if (RG?.on && (RG.jobs ?? []).includes(JOB) && notes.length > 1) notes = widen(notes, RG, { scale, root, steps, e: clamp(e, 0, 1), peak: sec.name === "peak", pitch, degree, phraseBars, home: base, register: seeded(g.seed, "melody-register", g.mood ?? "", sec.cycle, id)(), chords: Array.isArray(sec.chords) ? sec.chords : null, rs: seeded(g.seed, "melody-range", g.mood ?? "", sec.cycle, id), rr: seeded(g.seed, "melody-range", g.mood ?? "", sec.cycle, id, sec.name, sec.at ?? 0) }); }
    if (P.lead <= 0 && (M.conversation ?? 0) > 0 && spoken.size) notes = notes.filter((n) => { const b = Math.floor(n.t / steps), sp = spoken.get(b); return !sp || n.t < sp[0] - 1 || n.t > sp[1] || home(id, "talk", b)() >= M.conversation; });
    if (!notes.length) continue;
    notes.sort((a, b) => a.t - b.t);
    if (id === M.lead_id) { const LB = Array.isArray(M.lead_band) ? M.lead_band : LEAD_BAND, hz = (m) => 440 * Math.pow(2, (m - 69) / 12), ms = notes.map((n) => n.midi).sort((a, b) => a - b), med = notes.mid ?? ms[ms.length >> 1];
      let up = 0; while (up < 36 && hz(med + up) < LB[0] && hz(med + up + 12) <= LB[1]) up += 12; if (up) for (const n of notes) n.midi += up; }
    if (P.hold_steps <= 4) {
      const gd = R("melody", id, "gesture"), busyAt = new Set(); for (const n of notes) for (let j = 0; j < n.length; j++) busyAt.add(n.t + j);
      const graces = [];
      for (const n of notes) {
        const r = gd();
        if (n.slide) continue;
        if (r < GEST.pluck / Math.max(0.3, CH.hold ?? 1)) { n.length = 1; n.accent = false; }
        else if (r < GEST.pluck + GEST.ghost) { n.length = 1; n.accent = false; n.soft = true; }
        else if (r < GEST.pluck + GEST.ghost + GEST.scoop && n.t > 0 && !busyAt.has(n.t - 1) && (n.t - 1) % 8 !== 0) { graces.push({ t: n.t - 1, midi: n.midi - 1, accent: false, slide: true, length: 1, soft: true }); busyAt.add(n.t - 1); }
      }
      if (graces.length) { notes.push(...graces); notes.sort((a, b) => a.t - b.t); }
    }
    const tokens = new Array(total).fill("."), reach = whole(P.slide_reach, 1, 4096), softDice = R("melody", id, "soft");
    notes.forEach((n, i) => {
      const next = notes[i + 1], room = (next ? next.t : total) - n.t, slides = n.slide && !!next && room <= reach, length = slides ? room : Math.min(n.length, room);
      const weak = n.t % 2 === 1 ? 1 : n.t % 4 === 2 ? 0.55 : 0.15, softOdds = (M.soft ?? 0) * (P.soft ?? 1) * weak * lerp(M.soft_low_energy ?? 1, M.soft_high_energy ?? 1, clamp(sec.energy, 0, 1));
      tokens[n.t] = noteName(n.midi) + (slides ? "~" : "") + (n.accent ? "!" : n.soft || softDice() < softOdds ? "?" : "");
      for (let j = 1; j < length; j++) tokens[n.t + j] = "-";
      if (P.lead > 0) { const b = Math.floor(n.t / steps), sp = spoken.get(b); claimed.add(b); spoken.set(b, sp ? [Math.min(sp[0], n.t), Math.max(sp[1], n.t + length)] : [n.t, n.t + length]); }
    });
    const sound = soundOf(M, P, row, sec);
    out.push({ id, voice: P.voice, fallback: P.fallback, pattern: tokens.join(" "), gain: r3(P.gain * M.level * row.level), patch: sound.patch, sweeps: sound.sweeps, ...(viaHook.has(id) ? { via_hook: 1 } : {}) });
  }

  { const LD = out.find((o) => o.id === M.lead_id), lt = LD && LD.pattern.split(" ");
    if (lt) for (const o of out) { if (o === LD || !(M.parts?.[o.id]?.lead > 0)) continue; const t = o.pattern.split(" ");
      for (let i = 0; i < t.length; i++) if (/^[a-g]/.test(t[i]) && lt[i] !== ".") { t[i] = "."; for (let j = i + 1; j < t.length && t[j] === "-"; j++) t[j] = "."; }
      o.pattern = t.join(" "); } }
  if (talking) { const L = out.filter((o) => M.parts?.[o.id]?.lead > 0).map((o) => ({ o, t: o.pattern.split(" ") })), gaps = [];
    let g0 = 0, seen = false; for (let i = 0; i < total; i++) { if (L.some((x) => x.t[i] !== ".")) { if (seen && g0 >= talkGap) gaps.push(g0); g0 = 0; seen = true; } else g0++; }
    if (gaps.length) { gaps.sort((x, y) => x - y); const gap = gaps[gaps.length >> 1], stepSeconds = 60 / Math.max(1, sec.bpm) / 4, lim = M.limits ?? {};
      const echo = numbers(TK.echo_steps).reduce((bst, v) => (Math.abs(v - gap * TK.echo_share) < Math.abs(bst - gap * TK.echo_share) ? v : bst), numbers(TK.echo_steps)[0] ?? 3);
      for (const { o } of L) { const cap = M.parts[o.id].wet_cap ?? {}, fb = Math.min(TK.fb_max, cap.fb ?? 1, lim.delay_fb?.[1] ?? 1, Math.pow(TK.echo_floor, echo / gap));
        o.patch = { ...o.patch, delay_time: r4(clamp(echo * stepSeconds, lim.delay_time?.[0] ?? 0.02, lim.delay_time?.[1] ?? 1.5)), delay_fb: r4(Math.max(o.patch.delay_fb ?? 0, fb)) }; o.trade = { gap, echo, turn: talkTurn }; } } }

  const BED = M.bed ?? {}, SP = M.parts?.sweep, wallVoice = M.wall?.voice ?? "sweep_song13", WP = SP && { ...SP, voice: wallVoice, fallback: wallVoice }, breakOdds = BED.break_odds ?? 0.75;
  const brk = sec.name === "break" && breakOdds > 0;
  if (SP && (brk ? !out.some((o) => o.voice === SP.voice) && home("bed")() < breakOdds : (BED.sections ?? ["lock", "groove", "peak"]).includes(sec.name) && !out.some((o) => o.id === "sweep") && home("bed")() < (BED.odds ?? 0.7))) {
    const tokens = new Array(total).fill("."), base = root + 12 * Math.round((BED.octave ?? 1) + M.octave_shift);

    const h = clamp(g.axes?.harmony ?? 0.5, 0, 1), lush = h > 0.62 ? 2 : h > 0.3 ? 1 : 0;
    const held = [], CF = M.comp ?? {}, cr = home("comp"), HB = g.track_info?.habit, RY = CF.rhythms ?? [[0]], comp = HB ? RY[HB.comp[cr() < 0.75 ? 0 : 1] % RY.length] : pick(cr, RY), DS = (lush === 1 ? CF.modal : CF.drone) ?? [lush === 1 ? [4, 8] : [0, 4]], dset = lush === 2 ? null : HB && cr() < 0.75 ? DS[HB.dset % DS.length] : pick(cr, DS), spread = cr() < (CF.spread ?? 0), wallPick = pick(cr, CF.wall ?? ["top"]);
    let bedWas = "", bedEnd = 0;
    for (let b = 0; b < bars; b++) {
      const turn = Math.floor(b / phraseBars) % 2 === 1;
      const set = lush === 2 ? (h > 0.8 ? (turn ? [8, 2, 4, 6] : [2, 4, 6, 8]) : (turn ? [8, 2, 4] : [2, 4, 6])) : dset;
      let ns = set.map((d) => base + pitch(b, d));
      if (Math.max(...ns) >= base + 14) ns = ns.map((n) => n - 12);
      if (HB) { ns = [...ns].sort((x, y) => x - y); for (let i = 0; i < Math.min(HB.inv, ns.length - 1); i++) { ns.push(ns.shift() + 12); }
        if (ns.length === 2) { if (HB.voicing === "spread" || HB.voicing === "open") ns[1] += 12; else if (HB.voicing === "drop2") ns[0] += 12; }
        else if (ns.length > 2) { if (HB.voicing === "spread") ns[1] += 12; else if (HB.voicing === "drop2") ns[ns.length - 2] -= 12; else if (HB.voicing === "shell") ns = [ns[0], ns[ns.length - 1]]; else if (HB.voicing === "open") ns = [ns[0], ...ns.slice(1).map((v) => v + 12)]; }
        ns = ns.sort((x, y) => x - y); const sh = HB.oct + (Math.max(...ns) + HB.oct > base + 26 ? -12 : Math.min(...ns) + HB.oct < base - 12 ? 12 : 0); ns = ns.map((v) => v + sh); }
      else if (spread && ns.length > 2) { ns = [...ns].sort((x, y) => x - y); ns[1] += 12; }
      if (turn && ns.length > 1 && (CF.turn_inv ?? 1)) { ns = [...ns].sort((x, y) => x - y); const was = ns.join(); ns.push(ns.shift() + 12); if (Math.max(...ns) > base + 26) ns = ns.map((v) => v - 12); if (ns.every((v) => (v - ns[0]) % 12 === 0)) ns = [ns[0], ns[0] + 7, ...ns.slice(1)].slice(0, Math.max(2, was.split(",").length)); }
      held.push(ns);
      const ons = comp.map((o) => b * steps + o).filter((t) => t >= 0 && t < total), chord = ns.map(noteName).join("+") + "?";
      if (comp.length === 1 && chord === bedWas && b % phraseBars !== 0 && ons.length && bedEnd > 0) { const z = Math.min(total, (b + 1) * steps + (comp[0] < 0 ? comp[0] : 0)); for (let j = bedEnd; j < z; j++) if (tokens[j] === ".") tokens[j] = "-"; bedEnd = z; continue; }
      for (let k = 0; k < ons.length; k++) { const a = ons[k], z = k + 1 < ons.length ? ons[k + 1] : Math.min(total, (b + 1) * steps + (comp[0] < 0 ? comp[0] : 0)); if (tokens[a] !== "." && tokens[a] !== "-") continue; tokens[a] = chord; for (let j = a + 1; j < z; j++) tokens[j] = "-"; bedEnd = z; }
      bedWas = chord;
    }

    if (tokens.some((t) => t !== "." && t !== "-")) { const sound = soundOf(M, SP, row, sec), bp = BED.patch ?? BED_PATCH, br = BED.bright ?? 0.75, patch = { ...sound.patch, ...bp, cutoff: Math.round(sound.patch.cutoff * br) }, sweeps = { ...sound.sweeps };
      if (sweeps.cutoff) sweeps.cutoff = sweeps.cutoff.map((v) => (typeof v === "number" ? Math.round(v * br) : v)); for (const k of Object.keys(bp)) delete sweeps[k];
      out.push({ id: "bed", voice: SP.voice, fallback: SP.fallback, pattern: tokens.join(" "), gain: r3(SP.gain * (BED.level ?? 0.45) * (brk ? BED.break_level ?? 0.32 : 1) * M.level * row.level), patch, sweeps }); }
    const W = M.wall ?? {}, dn = g.axes?.density, wallFrom = W.from ?? 0.65;
    if (W.on && WP && typeof dn === "number" && dn >= wallFrom && (W.sections ?? ["groove"]).includes(sec.name) && held.length) {
      const wt = new Array(total).fill(".");
      let was = "";
      for (let b = 0; b < bars; b++) { const ns = held[b], top = [...ns].sort((x, y) => y - x), lo = top[top.length - 1], pick = wallPick === "root5" ? [lo + 24, lo + 31] : wallPick === "outer" ? [top[0] + 12, lo + 24] : [top[0] + 12, (top[1] ?? top[0] - 5) + 12];
        const tok = pick.map(noteName).join("+"); wt[b * steps] = tok === was && b > 0 ? "-" : tok; was = tok; for (let j = 1; j < steps; j++) wt[b * steps + j] = "-"; }
      const ws = soundOf(M, WP, row, sec);
      out.push({ id: "wall", voice: WP.voice, fallback: WP.fallback, pattern: wt.join(" "), gain: r3(WP.gain * (W.level ?? 0.3) * (0.6 + 0.4 * Math.min(1, (dn - wallFrom) / (1 - wallFrom))) * M.level * row.level), patch: { ...ws.patch, ...(W.patch ?? {}) }, sweeps: { ...ws.sweeps } }); }
  }
  return out.sort((a, b) => b.gain - a.gain || (a.id < b.id ? -1 : 1));
};
