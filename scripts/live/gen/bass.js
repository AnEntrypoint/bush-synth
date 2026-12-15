import { seeded, NAMES, clamp, lerp, r2, r3 } from "./seed.js";
import { BASS as DEFAULTS } from "./defaults.js";
export { DEFAULTS };

const whole = (v, a, b) => clamp(Math.round(+v || 0), a, b);
const pick = (list, u) => list[Math.min(list.length - 1, Math.floor(u * list.length))];
const numbers = (a) => (Array.isArray(a) ? a.map(Number).filter(Number.isFinite) : []);
const tokenOf = (midi) => { const n = whole(midi, 0, 127); return NAMES[n % 12] + (Math.floor(n / 12) - 1); };
const HTOK = /^([a-g]b?)(-?\d+)(.*)$/;
const midiOf = (m) => NAMES.indexOf(m[1]) + 12 * (+m[2] + 1);
const midiAt = (hz) => Math.round(69 + 12 * Math.log2(hz / 440));
const transpose = (tok, semi, tail = true) => { const m = HTOK.exec(tok); return m ? tokenOf(midiOf(m) + semi) + (tail ? m[3] : "") : tok; };
const scaleOf = (scale) => { const sc = scale?.length ? scale : [0], n = sc.length, degree = (i) => { const d = Math.round(i); return sc[((d % n) + n) % n] + 12 * Math.floor(d / n); }; return { scale: sc, degree, rel: (c, d) => degree(c + d) - degree(c) }; };
const centresOf = (sec) => (b) => Math.round(sec.centres?.[b] ?? 0);

export const bass = (g, sec, R) => {
  const P = g.bass, row = { ...P.sections.default, ...(P.sections[sec.name] ?? {}) };
  const cyc = (...k) => seeded(g.seed, "bass", sec.cycle, ...k);
  if (row.play <= 0 || sec.energy < P.min_energy || cyc("play", sec.name)() >= row.play) return null;
  const steps = whole(g.steps, 1, 64), bars = whole(sec.bars, 1, 4096), { degree, rel } = scaleOf(g.scale);
  const stray = P.variety_pivot > 0 ? g.variety / P.variety_pivot : 1, lift = sec.energy - P.energy_pivot;
  const root = midiAt(g.root_hz) + 12 * Math.round(P.octave_shift);

  const centreOf = centresOf(sec);
  const rootAt = (c) => { let t = ((degree(c) % 12) + 12) % 12; if (t > 6) t -= 12; return root + t; };
  const coloursAt = (c) => [...P.colour_degrees.map((d) => rel(c, d)), ...P.colour_semitones.map((v) => Math.round(v))];
  const kickList = P.kick_steps.length ? P.kick_steps : g.rhythm?.drums?.[P.follow_drum]?.steps ?? [];
  const kicks = new Set(kickList.map((s) => ((Math.round(s) % steps) + steps) % steps));
  const since = (s) => { for (let d = 0; d < steps; d++) if (kicks.has((((s - d) % steps) + steps) % steps)) return d; return steps; };
  const gap = Math.max(0, Math.round(P.gap_after_kick + row.gap)), roll = clamp(P.roll + row.roll, 0, 1);
  const W = P.since_kick_weight, weightAt = (d) => (W.length ? W[Math.min(d, W.length - 1)] : 1);
  const M = whole(P.motif_bars, 1, bars), vary = clamp(P.bar_variation * stray, 0, 1);
  const phraseBars = whole(P.phrase_bars, 1, 4096), turnBars = whole(P.turn_bars, 1, 4096);

  const motif = Array.from({ length: M }, (_, m) => {
    const cells = [];
    for (let s = 0; s < steps; s++) {
      const src = m === 0 || cyc("own", m, s)() < vary ? m : 0, u = cyc("cell", src, s), d = since(s);
      const c = { s, d, place: u(), kick: u(), jump: u(), colour: u(), which: u(), accent: u(), hold: u(), slide: u(), through: u() };
      const weight = d === 0 ? 1 : lerp(weightAt(d), 1, roll);
      c.open = (d === 0 ? c.kick < P.on_kick : d > gap) && weight > 0;
      c.score = weight * (1 + P.placement_jitter * (c.place - 0.5));
      cells.push(c);
    }
    return { cells, ranked: cells.filter((c) => c.open).sort((a, b) => b.score - a.score || a.s - b.s).map((c) => c.s) };
  });

  const wanted = P.notes_per_bar * Math.max(0, 1 + P.notes_energy_gain * lift);
  const base = motif.map((mo) => {
    const n = whole(lerp(wanted, mo.ranked.length, roll) * row.density, 0, Math.min(Math.round(P.notes_cap), mo.ranked.length));
    return { on: mo.ranked.slice(0, n), off: mo.ranked.slice(n), flip: [] };
  });
  const events = Math.max(0, Math.round(P.mutate_events * stray)), memory = Math.max(0, Math.round(P.mutate_memory)), mutateBars = Math.max(1, Math.round(g.mutate_bars));
  const epochs = new Map();
  const linesAt = (epoch) => {
    if (epochs.has(epoch)) return epochs.get(epoch);
    const lines = base.map((l) => ({ on: [...l.on], off: [...l.off], flip: [...l.flip] }));
    for (let e = Math.max(1, epoch - memory + 1); e <= epoch; e++) {
      const rm = seeded(g.seed, "bass-mutate", sec.cycle, e);
      for (let k = 0; k < events; k++) {
        const l = lines[Math.floor(rm() * M)], kind = rm(), a = rm(), b = rm();
        if (!l.on.length) continue;
        const i = Math.floor(a * l.on.length);
        if (kind < P.mutate_move && l.off.length) { const j = Math.floor(b * l.off.length), was = l.on[i]; l.on[i] = l.off[j]; l.off[j] = was; }
        else if (l.flip.some((f) => f[0] === l.on[i])) l.flip = l.flip.filter((f) => f[0] !== l.on[i]);
        else l.flip.push([l.on[i], b < P.mutate_jump]);
      }
    }
    epochs.set(epoch, lines);
    return lines;
  };

  const enterBars = whole(row.enter_share * bars, 0, bars), exitBars = whole(row.exit_share * bars, 0, bars);
  const jumpOdds = P.octave_jump * row.jump * stray * Math.max(0, 1 + P.jump_energy_gain * lift);
  const ghostOdds = P.ghost * stray * Math.max(0, 1 + P.ghost_energy_gain * lift);
  const holdOdds = clamp(P.hold + row.hold, 0, 1), holdSteps = Math.max(0, Math.round(P.hold_steps));
  const cap = Math.max(0, Math.round(P.notes_cap));
  const out = [];
  let sounded = 0;

  const backAt = bars * (1 - clamp(row.back_share ?? 0, 0, 1)), resting = (b) => row.rest > 0 && b < backAt && b % phraseBars !== 0 && cyc("rest", b)() < row.rest;
  for (let b = 0; b < bars; b++) {
    const notes = Array(steps).fill(null), held = Array(steps).fill(false);
    if (b >= enterBars && b < bars - exitBars && !resting(b)) {
      const m = b % M, q = b % phraseBars, late = phraseBars > 1 ? q / (phraseBars - 1) : 0, cb = centreOf(b), home = rootAt(cb), colours = coloursAt(cb);
      const line = linesAt(Math.floor(((sec.bar0 ?? 0) + b) / mutateBars))[m], cells = motif[m].cells;
      const colourOdds = P.colour * row.colour * stray * lerp(1 - P.colour_late_bias, 1 + P.colour_late_bias, late);
      for (const s of line.on) {
        const c = cells[s], flip = line.flip.find((f) => f[0] === s), up = (c.jump < jumpOdds) !== !!flip?.[1];
        const tinted = (c.colour < colourOdds) !== (!!flip && !flip[1]);
        const semi = up ? 12 * Math.round(P.jump_octaves) : tinted && colours.length ? pick(colours, c.which) : 0;
        notes[s] = { midi: home + semi, accent: c.accent < (up ? P.octave_accent : P.accent), slide: false, cell: c };
      }
      let count = line.on.length;
      if (q > 0) for (const s of line.off) if (count < cap && cyc("ghost", q, s)() < ghostOdds) { notes[s] = { midi: home, accent: false, slide: false, soft: true, cell: null }; count++; }
      for (let s = 1; s < steps; s++) { const n = notes[s], p = notes[s - 1]; if (n?.cell && p && p.midi !== n.midi && n.cell.slide < P.slide) n.slide = true; }
      if (q === phraseBars - 1 && cyc("answer", b % turnBars)() < P.phrase_end_slide) { const last = notes.findLast((n) => n); if (last) last.slide = true; }
      for (let s = 0; s < steps; s++) {
        const c = notes[s]?.cell;
        if (!c || c.hold >= holdOdds) continue;
        for (let k = 1; k <= holdSteps && s + k < steps && !notes[s + k]; k++) { if (kicks.has(s + k) && c.through >= P.hold_through_kick) break; held[s + k] = true; }
      }
      const clearFrom = (from) => { for (let s = Math.max(0, from); s < steps; s++) { notes[s] = null; held[s] = false; } };
      if ((b + 1) % turnBars === 0 && P.fill_lines.length && R("bass-fill", b)() < P.fill * row.fill) {
        const rf = R("bass-fill-line", b), fillLine = pick(P.fill_lines, rf()), end = whole(P.fill_end_step, 0, steps - 1), stride = Math.max(1, Math.round(P.fill_stride));
        const at = fillLine.map((_, i) => end - (fillLine.length - 1 - i) * stride);
        clearFrom(Math.min(...at) - Math.max(0, Math.round(P.fill_breath)));
        fillLine.forEach((deg, i) => { const bend = rf() < P.fill_slide, hit = rf() < P.fill_accent; if (at[i] >= 0) notes[at[i]] = { midi: home + rel(cb, deg), accent: i === fillLine.length - 1 && hit, slide: i > 0 && bend, cell: null }; });
      }
      if (b === bars - 1 && R("bass-drop")() < P.drop * row.drop) clearFrom(steps - Math.max(0, Math.round(P.drop_steps)));
    }
    for (let s = 0; s < steps; s++) {
      const n = notes[s];
      if (n) { sounded++; out.push(tokenOf(n.midi) + (n.accent ? "!" : "") + (n.slide ? "~" : "") + (n.soft && !n.accent && P.ghost_soft ? "?" : "")); }
      else out.push(held[s] ? "-" : ".");
    }
  }
  const riffW = Object.entries(P.riff_weights ?? {}).filter(([, w]) => w > 0), rr = seeded(g.seed, "bass-riff", g.mood ?? "", sec.cycle);
  const style = g.track_info?.style ?? null, layer = P.layers?.[style] ?? null;

  if (layer?.riffs?.includes("kickon")) { const kr = seeded(g.seed, "kickon", style ?? "", g.mood ?? ""), beat = Math.max(1, Math.round(steps / 4)), en = clamp(+sec.energy || 0, 0, 1), want = Math.min(steps, 4 + Math.round(3 * en));
    const on = [0, 1, 2, 3].map((b) => b * beat), pairs = on.map((s0, b) => ({ s: b % 2 ? s0 + (kr() < 0.5 ? 1 : beat - 1) : s0 + Math.max(1, Math.round(beat / 2)), shifted: b % 2 === 1 })).filter((x) => x.s < steps);
    for (let i = pairs.length - 1; i > 0; i--) { const j = Math.floor(kr() * (i + 1)); [pairs[i], pairs[j]] = [pairs[j], pairs[i]]; }
    const keep = pairs.slice(0, Math.max(0, want - on.length)), st = [...new Set([...on, ...keep.map((x) => x.s)])].sort((x, y) => x - y);
    P.riffs = { ...P.riffs, kickon: { steps: st, acc: keep.filter((x) => x.shifted).map((x) => x.s), slide: [st[st.length - 1]], var: [12, 7], turn: [0, 7, 12, 10], with_kick: 1 } }; }
  let riff = "free"; const deck = (layer?.riffs ?? []).filter((k) => P.riffs?.[k]); if (deck.length) { riff = deck[Math.floor(rr() * deck.length)]; if (riff === "rolling" && rr() >= (P.rolling_odds ?? 1)) riff = deck.find((k) => k !== "rolling") ?? P.rolling_alt; } else if (layer?.riff && P.riffs?.[layer.riff]) riff = layer.riff === "rolling" && rr() >= (P.rolling_odds ?? 1) ? (P.rolling_alt ?? "offbeat") : layer.riff; else { const tot = riffW.reduce((t, [, w]) => t + w, 0); let x = rr() * tot; for (const [k, w] of riffW) if ((x -= w) < 0) { riff = k; break; } }
  if (sec.name === "peak" && deck.length > 1) { const alt = deck.filter((k) => k !== riff); riff = alt[Math.floor(seeded(g.seed, "bass-riff-peak", g.mood ?? "", sec.cycle)() * alt.length)]; }
  const ownRiff = (R0, key) => { if (!R0?.steps?.length || R0.with_kick) return R0; const r = seeded(g.seed, "bass-own", style ?? "", g.mood ?? "", sec.cycle, key), st = new Set(R0.steps);
    for (let k = 0, n = 1 + Math.floor(r() * 2); k < n; k++) { const a = [...st], i = a[Math.floor(r() * a.length)], nb = [i - 1, i + 1].filter((x) => x >= 0 && x < steps && !st.has(x) && !kicks.has(x)); if (nb.length) { st.delete(i); st.add(nb[Math.floor(r() * nb.length)]); } }
    const u = r(); if (u < 0.3 && st.size > 3) { const a = [...st]; st.delete(a[Math.floor(r() * a.length)]); } else if (u > 0.7) { const f = [...Array(steps).keys()].filter((x) => !st.has(x) && !kicks.has(x)); if (f.length) st.add(f[Math.floor(r() * f.length)]); }
    const s2 = [...st].sort((a, b) => a - b), keep = (a) => (a ? a.filter((x) => st.has(x)) : a), acc = keep(R0.acc);
    return { ...R0, steps: s2, oct: keep(R0.oct), third: keep(R0.third), slide: keep(R0.slide), acc: R0.acc && !acc.length ? [s2[Math.floor(r() * s2.length)]] : acc, hold: R0.hold != null ? Math.max(0, R0.hold + (r() < 0.5 ? 0 : r() < 0.5 ? -1 : 1)) : R0.hold }; };
  const RF = ownRiff(P.riffs?.[riff], "a");
  const PM = { on: P.phrase_memory ?? 1 }, pr = seeded(g.seed, "bass-phrase", g.mood ?? "", sec.cycle, sec.name === "peak" ? "peak" : "");
  const LN = Object.values(P.lines ?? {}), lr = seeded(g.seed, "bass-line", style ?? "", g.mood ?? "", sec.cycle), lineA = LN.length ? LN[Math.floor(lr() * LN.length)] : null, lineB = LN.length > 1 ? LN.filter((l) => l !== lineA)[Math.floor(lr() * (LN.length - 1))] : lineA;
  const lineC = LN.length > 2 ? LN.filter((l) => l !== lineA && l !== lineB)[Math.floor(lr() * (LN.length - 2))] : lineB;
  const RF2 = deck.length > 1 ? ownRiff(P.riffs[deck.filter((k) => k !== riff)[Math.floor(rr() * (deck.length - 1))]], "b") : null;
  if (RF && sounded) {
    out.length = 0; sounded = 0;
    for (let b = 0; b < bars; b++) {
      const t = Array(steps).fill("."), grp = Math.floor(b / 8) % 4, RB = grp === 2 && RF2 ? RF2 : RF;
      if (b >= enterBars && b < bars - exitBars && !resting(b)) {
        const home = rootAt(centreOf(b)), vb = seeded(g.seed, "bass-var", sec.cycle, Math.floor(((sec.bar0 ?? 0) + b) / 2)), pickup = RB.steps[RB.steps.length - 1 - Math.floor(vb() * Math.min(3, RB.steps.length))], move = RB.var?.length ? RB.var[Math.floor(vb() * RB.var.length)] : 0;
        const turnBar = (b + 1) % turnBars === 0, turnFrom = steps - (RB.turn?.length ?? 0);
        if (PM.on && !PM.cFrom) { const ok = RB.steps.filter((x) => !kicks.has(x)), cs = coloursAt(centreOf(b)).filter((v) => v !== 0 && Math.abs(v) <= 12); PM.bStep = ok[Math.floor(pr() * ok.length)] ?? -1; PM.accB = ok[Math.floor(pr() * ok.length)] ?? -1; PM.bSemi = cs.length ? cs[Math.floor(pr() * cs.length)] : 7;
          PM.cFrom = ok.length > 1 ? ok[Math.max(0, ok.length - 2)] : steps; const up = pr() < 0.5; PM.cSemi = up ? [7, 12] : [10, 7]; }
        for (const st of RB.steps) {
          let semi = (RB.oct ?? []).includes(st) ? 12 : (RB.third ?? []).includes(st) ? 3 : 0;
          if (semi === 0 && lineA) { const ln = grp === 3 ? lineC : (b % phraseBars) === 2 ? lineB : lineA; semi = ln[Math.floor(st / Math.max(1, steps / ln.length)) % ln.length]; }
          if (b % 2 === 1 && st === pickup) semi = move;
          if (turnBar && RB.turn && st >= turnFrom) semi = RB.turn[Math.min(RB.turn.length - 1, st - turnFrom)];
          const q = b % phraseBars, ph = PM.on && !turnBar, sayB = ph && q === 1 && st === PM.bStep, sayC = ph && q === phraseBars - 1 && st >= PM.cFrom;
          if (sayB) semi = PM.bSemi; if (sayC) semi = PM.cSemi[Math.min(PM.cSemi.length - 1, RB.steps.filter((x) => x >= PM.cFrom).indexOf(st))] ?? semi;
          const hit = RB.with_kick || !kicks.has(st);
          if (!hit) continue;
          const acc = ph && q % 2 === 1 ? st === PM.accB : (RB.acc ?? []).includes(st);
          t[st] = tokenOf(home + semi) + (acc ? "!" : "") + ((RB.slide ?? []).includes(st) || (turnBar && st >= turnFrom && semi) || sayB || (sayC && semi) ? "~" : ""); sounded++;
          for (let k = 1; k <= (RB.hold ?? 0) && st + k < steps && t[st + k] === "." && !RB.steps.includes(st + k) && !kicks.has(st + k); k++) t[st + k] = "-";
        }
        if (PM.on && !turnBar && phraseBars > 1 && b % phraseBars === phraseBars - 1) {
          const PR = P.phrase_rhythm ?? ["shift", "drop", "add", "push"]; PM.rv ??= PR[Math.floor(pr() * PR.length)];
          const on = t.map((x, i) => (/^[a-g]/.test(x) ? i : -1)).filter((i) => i >= 0), free = [...Array(steps).keys()].filter((i) => t[i] === "." && !kicks.has(i)), clear = (i) => { t[i] = "."; for (let j = i + 1; j < steps && t[j] === "-"; j++) t[j] = "."; };
          const mid = on[Math.floor(on.length / 2)];
          if (PM.rv === "drop" && on.length > 2) clear(mid);
          else if (PM.rv === "add" && free.length) { const f = free[Math.floor(pr() * free.length)]; t[f] = tokenOf(home + (PM.bSemi ?? 7)) + "?"; }
          else if (PM.rv === "shift" && on.length > 1 && mid + 1 < steps && t[mid + 1] !== undefined && !kicks.has(mid + 1) && !/^[a-g]/.test(t[mid + 1])) { const v = t[mid]; clear(mid); t[mid + 1] = v; }
          else if (PM.rv === "push" && on.length) { const l = on[on.length - 1]; if (l - 1 >= 0 && t[l - 1] === "." && !kicks.has(l - 1)) { const v = t[l]; clear(l); t[l - 1] = v; } }
        }
        if (b === bars - 1 && R("bass-drop")() < P.drop * row.drop) for (let st = steps - Math.max(0, Math.round(P.drop_steps)); st < steps; st++) t[st] = ".";
      }
      out.push(...t);
    }
  }
  if (!sounded) return null;
  const A = P.anchor;
  if (A?.on) {
    const ph = whole(A.phrase_bars, 1, 4096), win = whole(A.window_steps, 0, steps), moves = numbers(A.moves).length ? numbers(A.moves) : [0];
    for (let i = 0; i < out.length; i++) {
      const m = HTOK.exec(out[i]); if (!m) continue;
      const b = Math.floor(i / steps), s = i % steps, ends = (b + 1) % ph === 0 && s >= steps - win, midi = midiOf(m), base = sec.chords ? rootAt(centreOf(b)) : root;
      const semi = midi - base, oct = 12 * Math.floor(semi / 12), within = semi - oct;
      const to = ends ? moves.reduce((best, mv) => (Math.abs(within - mv) < Math.abs(within - best) ? mv : best), moves[0]) : (numbers(A.keep).includes(within) ? within : 0);
      out[i] = tokenOf(base + oct + to) + m[3].replace(ends ? /$^/ : /~/g, "");
    }
  }
  {
    const SUB = [41, 55], floor = Math.ceil(69 + 12 * Math.log2(SUB[0] / 440)), ph = whole(A?.phrase_bars ?? 4, 1, 4096), win = whole(A?.window_steps ?? 8, 0, steps);
    const inKey = new Set((g.scale?.length ? g.scale : [0]).map((v) => ((v % 12) + 12) % 12)), ok = (m) => inKey.has((((m - root) % 12) + 12) % 12);
    const VOC = [0, 7, 10, 12], nr = seeded(g.seed, "bass-voc", g.mood ?? "", sec.cycle, sec.bar0 ?? 0);
    for (let i = 0; i < out.length; i++) {
      const m = HTOK.exec(out[i]); if (!m) continue;
      const b = Math.floor(i / steps), s = i % steps, ends = (b + 1) % ph === 0 && s >= steps - win, base = sec.chords ? rootAt(centreOf(b)) : root;
      let midi = midiOf(m); const oct = 12 * Math.floor((midi - base) / 12), within = midi - base - oct;
      if (within === 1 && ends) { if (oct >= 0 && nr() < 0.5) midi = base + oct + 1; }
      else if (!VOC.includes(within) || (within !== 0 && !ok(midi))) { const c = VOC.map((v) => base + oct + v).filter(ok).sort((x, y) => Math.abs(x - midi) - Math.abs(y - midi)); midi = c[0] ?? base + oct; }
      while (midi < floor) midi += 12;
      out[i] = tokenOf(midi) + m[3];
    }
  }
  const D = layer?.drop;
  if (D && D.odds > 0) {
    const every = whole(D.every, 1, 4096), hi = midiAt(D.from_hz), lo = Math.max(midiAt(D.to_hz), Math.ceil(69 + 12 * Math.log2(41 / 440)));
    const free = [13, 14, 15].filter((s) => !kicks.has(s));
    for (let b = every - 1; b < bars - 1 && free.length >= 2; b += every) {
      if (seeded(g.seed, "bass-drop-hit", sec.cycle, sec.bar0 ?? 0, b)() >= D.odds) continue;
      for (let s = 12; s < steps; s++) out[b * steps + s] = ".";
      out[b * steps + free[0]] = tokenOf(hi) + "!"; out[b * steps + free[1]] = tokenOf(lo) + "~";
      for (let s = free[1] + 1; s < steps; s++) out[b * steps + s] = "-";
      for (let q = (b + 1) * steps; out[q] === "-"; q++) out[q] = ".";
    }
  }
  const TIMBRES = P.timbres ?? {
    "sine-sub": { osc1_wave: 5, osc1_index: 0, fm_env: 0, sub: 0.85, envmod: 0.3, d: 0.2, s: 0.6, r: 0.06 },
    "tri-roll": { osc1_wave: 4, osc1_index: 0, fm_env: 0, sub: 0.55, envmod: 0.8, d: 0.11, s: 0.3, r: 0.03 },
    "fm-thump": { osc1_wave: 6, osc1_ratio: 2, osc1_index: 0.45, fm_env: 1, fm_decay: 0.09, sub: 0.6, envmod: 1.2, d: 0.14, s: 0.35 },
    "square-pocket": { osc1_wave: 2, osc1_index: 0, fm_env: 0, sub: 0.5, envmod: 1.4, reso: 0.2, d: 0.12, s: 0.25, r: 0.03 },
    "rubber-sub": { osc1_wave: 5, osc1_index: 0, fm_env: 0, pitch_env: 5, pitch_time: 0.03, sub: 0.7, d: 0.16, s: 0.4, post_drive: 0 },
    "saw-filtered": { osc1_wave: 1, osc1_index: 0, fm_env: 0, sub: 0.5, envmod: 1, reso: 0.25, d: 0.13, s: 0.3 },
    "pulse-hollow": { osc1_wave: 3, pw: 0.3, osc1_index: 0, fm_env: 0, sub: 0.5, envmod: 0.9, d: 0.12, s: 0.3 },
    "rolling-psy": { osc1_wave: 1, osc1_index: 0, fm_env: 0, sub: 0.6, envmod: 1.3, reso: 0.15, fd: 0.07, d: 0.09, s: 0.1, r: 0.02, accent: 0.6 },
    "reese": { osc1_wave: 1, osc2_wave: 1, osc2_mix: 0.35, osc2_cents: 8, uni1: 1, detune: 10, sub: 0.6, envmod: 0.5, reso: 0.1, d: 0.25, s: 0.45, r: 0.06, phaser: 0 },
    "dub-sub": { osc1_wave: 5, osc1_index: 0, fm_env: 0, sub: 0.9, envmod: 0.2, d: 0.4, s: 0.8, r: 0.12, delay_wet: 0.12, delay_lpf: 900 },
    "funk-slap": { osc1_wave: 1, osc2_wave: 6, osc2_ratio: 2, osc2_index: 3, osc2_mix: 0.35, fm_env: 1, fm_decay: 0.05, sub: 0.5, envmod: 1.8, d: 0.1, s: 0.2, r: 0.03 },
    "wobble": { osc1_wave: 1, osc2_wave: 2, osc2_mix: 0.15, sub: 0.65, envmod: 0.6, reso: 0.1, lfo1_shape: 1, lfo1_rate: 0.2, lfo1_cutoff: 0.2, d: 0.22, s: 0.4, r: 0.06 },
    "fm-growl": { osc1_wave: 6, osc1_ratio: 1, osc1_index: 0.7, fm_env: 0.7, fm_decay: 0.12, fm_fb: 0, sub: 0.6, envmod: 0.8, formant: 0, vowel_env: 0, d: 0.18, s: 0.4 },
    "talk-bass": { osc1_wave: 1, osc1_index: 0, fm_env: 0, sub: 0.55, formant: 0.15, vowel: 1, vowel_env: 0.5, envmod: 0.8, d: 0.16, s: 0.35 },
  };

  const PAL = P.palette, PF = { sine: [5, "sub"], tri: [4, "round"], saw: [1, "bite"], pulse: [3, "hollow"], fm: [6, "fm"], reese: [1, "thick"], talk: [1, "talk"] };
  const paletteOf = () => {
    const q = (k, d) => clamp(+(PAL[k] ?? d), 0, 1), w = { sine: q("sub", 0.5), tri: (q("sub", 0.5) + 1 - q("bite", 0.5)) / 2, saw: q("bite", 0.5), pulse: q("bite", 0.5) * (1 - q("talk", 0.3)), fm: q("fm", 0.3), reese: q("thick", 0.3), talk: q("talk", 0.3) };
    const r = seeded(g.seed ?? 0, "bass-palette", g.mood ?? "", sec.cycle ?? 0), n = whole(PAL.size ?? 4, 2, 6), used = new Set(), out = [];
    for (let i = 0; i < n; i++) {
      const pool = Object.entries(w).filter(([k, v]) => v > 0.05 && (!used.has(k) || used.size >= Object.keys(w).length)); const tot = pool.reduce((a, [, v]) => a + v, 0); let x = r() * tot, fam = pool[0][0]; for (const [k, v] of pool) if ((x -= v) < 0) { fam = k; break; } used.add(fam);
      const j = (k, d) => clamp(q(k, d) + (r() - 0.5) * 0.35, 0, 1), bite = j("bite", 0.5), mot = j("motion", 0.4), body = j("body", 0.5), talk = j("talk", 0.3);
      const t = { osc1_wave: PF[fam][0], osc1_index: 0, fm_env: 0, osc2_mix: 0, formant: 0, vowel_env: 0, lfo1_cutoff: 0, pitch_env: 0, post_drive: 0, delay_wet: 0,
        sub: r2(lerp(0.45, 0.9, fam === "sine" ? 1 : 1 - bite)), envmod: r2(lerp(0.15, 0.85, bite)), reso: r2(lerp(0, 0.07, bite * (1 - body))),
        a: 0.002, fa: 0.001, d: r3(lerp(0.07, 0.3, body)), s: r2(lerp(0.04, 0.35, body)), r: r3(lerp(0.02, 0.12, body)) };
      if (fam === "pulse") t.pw = r2(lerp(0.18, 0.42, r()));
      if (fam === "fm") Object.assign(t, { osc1_ratio: [1, 2, 0.5][Math.floor(r() * 3)], osc1_index: r2(lerp(0.2, 0.8, j("fm", 0.3))), fm_env: 1, fm_decay: r3(lerp(0.05, 0.16, body)) });
      if (fam === "reese") Object.assign(t, { osc2_wave: 1, osc2_mix: 0.35, osc2_cents: Math.round(lerp(4, 14, j("thick", 0.3))), uni1: 1, detune: Math.round(lerp(5, 14, j("thick", 0.3))) });
      if (fam === "talk" || (talk > 0.6 && fam !== "sine" && fam !== "tri")) Object.assign(t, { formant: r2(lerp(0.06, 0.15, talk)), vowel: Math.floor(r() * 5), vowel_env: r2(lerp(0.08, 0.28, talk)) });
      if (mot > 0.55) Object.assign(t, r() < 0.5 ? { pitch_env: Math.round(lerp(2, 7, mot)), pitch_time: 0.03 } : { lfo1_shape: 1, lfo1_rate: [0.25, 0.5, 1][Math.floor(r() * 3)], lfo1_cutoff: r2(lerp(0.08, 0.25, mot)) });
      out.push({ name: `${fam}-${["round", "warm", "firm", "bright"][Math.min(3, Math.floor(bite * 4))]}${mot > 0.55 ? "-moving" : ""}${t.formant ? "-talk" : ""}`, fam, t, db: Math.round(((fam === "sine" ? -2 : fam === "fm" ? 1 : fam === "reese" ? -2 : 0) - (bite - 0.5) * 2) * 10) / 10 });
    }
    return out;
  };
  const SEAT = { intro: 0, lock: 1, groove: 2, break: 3, build: 1, peak: 4, outro: 0 };
  const PALS = PAL ? paletteOf() : null, PM_ = PALS && (() => { const r = seeded(g.seed ?? 0, "bass-seat", g.mood ?? "", sec.cycle ?? 0), order = PALS.map((_, i) => i); for (let i = order.length - 1; i > 0; i--) { const k = Math.floor(r() * (i + 1)); [order[i], order[k]] = [order[k], order[i]]; }
    if (sec.name === "break") { const s = PALS.findIndex((x) => x.fam === "sine" || x.fam === "tri"); if (s >= 0) return PALS[s]; } return PALS[order[(SEAT[sec.name] ?? 0) % order.length]]; })();
  const tnames = Object.keys(TIMBRES), tk = sec?.cycle, deal = (n) => { const r = seeded(g.seed ?? 0, "timbre-deck", Math.floor(n / tnames.length)), d = [...tnames]; for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; } return d[n % tnames.length]; };
  const timbre = PM_ ? PM_.name : typeof tk === "number" ? deal(tk) : tnames[Math.floor(seeded(g.seed ?? 0, "timbre", style ?? "", g.root_hz ?? 0, g.paceSeed ?? g.bpm ?? 0)() * tnames.length)];
  const patch = { ...P.patch_extra, ...(layer?.patch ?? {}), ...(PM_ ? PM_.t : TIMBRES[timbre] ?? {}) };
  const TLV = P.timbre_db ?? { "sine-sub": -2.2, "fm-thump": 1.1, "reese": -2, "acid-bass": 3, "wobble": -1.5, "fm-growl": -2, "dub-sub": -1 }, tlv = Math.pow(10, (PM_ ? PM_.db : TLV[timbre] ?? 0) / 20);
  const BB = (P.harm ?? DEFAULTS.harm)?.beatbox; if (BB) { patch.envmod = Math.min(patch.envmod ?? 0, BB.envmod_max ?? 1); patch.reso = Math.min(patch.reso ?? 0, BB.reso_max ?? 0.25); patch.accent = 0; }
  if (P.cutoff_param) patch[P.cutoff_param] = Math.round(lerp(P.cutoff_low, P.cutoff_high, sec.energy));
  if (P.body_d) patch.d = Math.max(patch.d ?? 0, P.body_d);
  if (P.body_s) patch.s = Math.max(patch.s ?? 0, P.body_s);

  if (g.root_hz) { patch.smear_hz = Math.round(clamp(g.root_hz * 2.8, 90, 220)); patch.smear = r2((0.15 + 0.15 * (1 - clamp(+sec.energy || 0, 0, 1)))); }

  const palSteps = PALS && PM_ && sec.name !== "break" && PALS.length > 1 ? (() => { const i0 = PALS.indexOf(PM_); return PALS.map((_, k) => PALS[(i0 + k) % PALS.length]).map((x) => { const t = { ...x.t }; if (BB) { t.envmod = Math.min(t.envmod ?? 0, BB.envmod_max ?? 1); t.reso = Math.min(t.reso ?? 0, BB.reso_max ?? 0.25); } return { name: x.name, t, db: Math.round((x.db - PM_.db) * 10) / 10 }; }); })() : undefined;

  const SPACES = [
    { space: "dry", t: { delay_wet: 0, phaser: 0 } },
    { space: "throw", t: (bpm) => ({ delay_wet: 0.24, delay_fb: 0.42, delay_time: r3(45 / bpm), delay_lpf: 1400, phaser: 0 }) },
    { space: "high", t: { transpose: 12, hpf: 180, delay_wet: 0, phaser: 0 } },
    { space: "phase", t: { phaser: 0.35, phaser_rate: 0.3, phaser_fb: 0.4, delay_wet: 0 } },
    { space: "vowel", t: { formant: 0.14, vowel_env: 0.24, delay_wet: 0, phaser: 0 } },
  ];
  const TALK = ["lock", "groove", "peak"].includes(sec.name) && palSteps && palSteps.length > 1 ? (() => { const tk = PAL.talk ?? 0.4, bpm = g.bpm ?? 132, rs = seeded(g.seed ?? 0, "bass-space", sec.cycle ?? 0), order = SPACES.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) { const k = Math.floor(rs() * (i + 1)); [order[i], order[k]] = [order[k], order[i]]; }
    const ans = palSteps.slice(1, 5).map((a, i) => { const S = SPACES[order[i % order.length]], t = typeof S.t === "function" ? S.t(bpm) : S.t; return { ...a, t: { ...a.t, ...t, transpose: (a.t.transpose ?? 0) + (t.transpose ?? 0) }, space: S.space, name: a.name + "~" + S.space }; });
    const hook = [0, 1, 0, 2, 0, 1, 0, 3], seq = [];
    for (let k = 0; k < 16; k++) seq.push(k % 2 === 0 ? { ...palSteps[0], space: "home" } : ans[hook[(k >> 1) % 8] % ans.length]);
    return { seq, bars: tk >= 0.4 ? 1 : 2 }; })() : null;

  if (TALK) { const rc = seeded(g.seed ?? 0, "bass-cast", sec.cycle ?? 0), NICK = ["mudlark", "bullfrog", "gecko", "heron", "catfish", "bogman", "cricket", "toad", "mangrove", "otter", "possum", "moth"], SHIFT = [0, 2, 3, 6, 10, 14];
    const nick = [...NICK], sh = [...SHIFT]; for (const d of [nick, sh]) for (let i = d.length - 1; i > 0; i--) { const k = Math.floor(rc() * (i + 1)); [d[i], d[k]] = [d[k], d[i]]; }
    const cast = new Map(); TALK.seq.forEach((x) => { const key = x.name.split("~")[0]; if (!cast.has(key)) cast.set(key, { nick: nick[cast.size % nick.length], shift: x.space === "home" ? 0 : sh[cast.size % sh.length] }); x.cast = cast.get(key).nick; });
    const n = whole(g.steps ?? 16, 1, 64), turn = n * TALK.bars;
    for (let i0 = 0; i0 < out.length; i0 += turn) { const who = TALK.seq[Math.floor(i0 / turn) % TALK.seq.length], c = cast.get(who.name.split("~")[0]); if (!c?.shift) continue;
      const seg = out.slice(i0, i0 + turn), L = seg.length; for (let j = 0; j < L; j++) out[i0 + j] = seg[(j - c.shift % L + L) % L];
      for (let j = i0; j < i0 + L; j++) if (out[j] === "-" && (j === i0 || out[j - 1] === ".")) out[j] = "."; }
    TALK.cast = [...cast.values()].map((c) => c.nick); }

  if ((sec.how === "drop" || sec.how === "peak") && sec.chords?.length) { const ch = sec.chords.filter((c) => c.change !== false || c.bar === 0); for (const c of ch) { const b = c.bar | 0, base = rootAt(centreOf(b)); for (let i = b * steps; i < Math.min((b + 1) * steps, out.length); i++) { const m = HTOK.exec(out[i]); if (!m) continue; const midi = midiOf(m), oct = 12 * Math.floor((midi - base) / 12); if (midi - base - oct === 7) out[i] = tokenOf(base + oct) + m[3]; break; } } }
  return { riff, timbre, pal_steps: TALK ? TALK.seq : palSteps, pal_bars: TALK ? TALK.bars : 8, cast: TALK?.cast, palette: PALS?.map((x) => x.name), layers: layer?.plan ?? ["free"], style, voice: P.voice, fallback: P.fallback, pattern: out.join(" "), gain: r3(P.gain * row.level * tlv), nu: P.nu ?? undefined, patch: sec.name === "break" ? { ...(patch ?? {}), sub: 0, hpf: Math.max(patch?.hpf ?? 0, 140) } : patch };
};

export const harmonics = (g, sec, line) => {
  const P = { ...DEFAULTS, ...(g.bass ?? {}) }, H = { ...DEFAULTS.harm, ...(P.harm ?? {}) }, style = g.track_info?.style ?? null, layer = P.layers?.[style];
  if (!H.on || !line?.pattern || !(H.sections ?? []).includes(sec.name)) return [];
  const pool = (H.pools?.[style] ?? []).filter((pr) => pr.every((k) => H.kinds?.[k])), pr = pool.length ? pool[Math.floor(seeded(g.seed ?? 0, "harmpool", style, g.root_hz ?? 0, g.paceSeed ?? g.bpm ?? 0)() * pool.length)] : null;
  const kinds = pr ?? (layer?.plan ?? []).filter((k) => k.startsWith("harm:")).map((k) => k.slice(5)).filter((k) => H.kinds?.[k]);
  if (kinds.length < 2) return [];
  const steps = whole(g.steps, 1, 64), ph = whole(H.phrase_bars, 1, 64), src = line.pattern.trim().split(/\s+/), out = [];
  const { rel } = scaleOf(g.scale), cen = centresOf(sec), en = clamp(+sec.energy || 0, 0, 1), CO = H.call_off ?? [0.25, 0.65];
  const SPLITS = H.splits ?? [[H.call_bars, H.answer_bars], [[0], [2]], [[0, 1, 2], [3]], [[0], [1, 3]], [[1], [3]], [[0, 2], [3]]], split = SPLITS[Math.floor(seeded(g.seed ?? 0, "callsplit", g.root_hz ?? 0, g.paceSeed ?? g.bpm ?? 0)() * SPLITS.length)];
  const BX = H.beatbox, beat = BX && (BX.sections ?? []).includes(sec.name);
  if (beat) {

    const cells = BX.cells ?? [["B", "C", "B", "A"]], lanes = { C: src.map(() => "."), A: src.map(() => ".") }, main = [...src], beatLen = Math.max(1, Math.round(steps / 4));
    const base = cells[Math.floor(seeded(g.seed ?? 0, "beatbox", sec.cycle ?? 0, sec.name)() * cells.length)], turn = BX.turn_every ?? 4;
    let n = 0, pq = -1, cell = base;
    for (let i = 0; i < src.length; i++) { const q = Math.floor(i / (steps * ph)); if (q !== pq) { pq = q; cell = q % turn === turn - 1 ? base.map((_, j) => base[(j + 1) % base.length]) : base; if (q === 0 && (BX.reveal ?? 1)) cell = cell.map((w) => (w === "A" ? "B" : w)); else { const nq = Math.max(1, Math.ceil(src.length / (steps * ph))), u = Math.min(1, q / Math.max(1, nq - 1)) * (BX.gather ?? 0.6) * (0.5 + en), fill = seeded(g.seed ?? 0, "bbfill", sec.cycle ?? 0, sec.name); cell = cell.map((w, j) => (w === "B" && fill() < u ? (j % 2 ? "A" : "C") : w)); } n = 0; }
      if (!HTOK.test(src[i])) continue; if ((BX.beat_root ?? 1) && i % beatLen === 0) continue; const who = cell[n++ % cell.length]; if (who === "B" || (i % steps === 0 && BX.keep_one)) continue;
      lanes[who][i] = src[i].replace(/[!~]/g, ""); main[i] = "."; let j = i + 1; while (j < src.length && src[j] === "-") { lanes[who][j] = "-"; main[j] = "."; j++; } }
    line.pattern = main.join(" ");
    [["call", "C", -1], ["answer", "A", 1]].forEach(([role, L, side], k) => { const K = H.kinds[kinds[k]], T = H[role], t = lanes[L];
      for (let i = 0; i < t.length; i++) if (HTOK.test(t[i])) t[i] = transpose(t[i], K.octave);
      if (!t.some((x) => HTOK.test(x))) return;
      const kp = { ...H.base, ...K.patch, lfo2_pan: side * H.pan }; kp.envmod = Math.min(kp.envmod ?? 0, BX.envmod_max ?? 1); kp.reso = Math.min(kp.reso ?? 0, BX.reso_max ?? 0.25); kp.accent = 0;

      const cap = (x) => { x.envmod = Math.min(x.envmod ?? 0, BX.envmod_max ?? 1); x.reso = Math.min(x.reso ?? 0, BX.reso_max ?? 0.25); x.accent = 0; return x; };
      const seen = new Set([kinds[k]]), pal = [kinds[k], ...(H.pools?.[style] ?? []).map((pr) => pr[k]).filter((x) => H.kinds?.[x] && x !== "squelch" && !seen.has(x) && seen.add(x))].slice(0, BX.palette_max ?? 4);
      const pal_steps = pal.length > 1 ? pal.map((x) => ({ name: x, t: cap({ ...H.base, ...H.kinds[x].patch, lfo2_pan: side * H.pan, transpose: (H.kinds[x].octave ?? 12) - (K.octave ?? 12) }), db: Math.round(20 * Math.log10(H.kinds[x].gain / K.gain) * 10) / 10 })) : undefined;
      out.push({ id: T.id, voice: T.voice, fallback: T.voice, kind: kinds[k], role, bars: "beatbox", pan: side * H.pan, pattern: t.join(" "), gain: K.gain, patch: kp, pal_steps }); });
    return out;
  }
  [["call", split[0], -1], ["answer", split[1], 1]].forEach(([role, own, side], k) => {
    const K = H.kinds[kinds[k]], T = H[role], bars = new Set(numbers(own)), t = src.map((x, i) => (bars.has(Math.floor(i / steps) % ph) ? x : "."));
    const G = { kinds: ["funk-gtr", "fm-pluck"], sections: ["lock", "groove", "peak"], phrase_odds: 0.12, keep: 0.5, ...(H.pluck ?? {}) };
    if (G.kinds.includes(kinds[k])) {
      if (!G.sections.includes(sec.name)) return;
      const r = seeded(g.seed ?? 0, "gtr", sec.cycle ?? 0, sec.name, role), nph = Math.ceil(t.length / (steps * ph)); let last = false; const live = [];
      for (let q = 0; q < nph; q++) { const go = !last && r() < G.phrase_odds; live.push(go); last = go; }
      if (!live.some(Boolean) && nph > 1) live[1 + Math.floor(r() * (nph - 1))] = true;
      for (let i = 0; i < t.length; i++) { const q = Math.floor(i / (steps * ph)), st = i % steps;
        if (!live[q]) { t[i] = "."; continue; }
        if (HTOK.test(t[i]) && (st % 4 === 0 || r() > G.keep)) { t[i] = "."; let j = i + 1; while (j < t.length && t[j] === "-") t[j++] = "."; } }
    }
    if (role === "call" && (H.gap_call ?? 1)) { const u = t.map(() => "."); let held = null, wait = 0, nth = 0;
      const gr = seeded(g.seed ?? 0, "gapcall", sec.cycle ?? 0), lags = H.gap_lags ?? [0, 1, 2, 3], every = H.gap_every ?? [1, 2, 3], lag = lags[Math.floor(gr() * lags.length)], each = every[Math.floor(gr() * every.length)];
      const PALS = H.call_palettes ?? [[0, 4, 0, 2], [0, 2, 4], [0, -1, 0, 4], [0, 5, 4], [0, 2, 0, -2], [4, 2, 0], [0, 0, 4, 5], [2, 0, -1]];
      let pq = -1, pl = lag, pe = each, pal = PALS[0], pk = 0, po = 0; const orr = seeded(g.seed ?? 0, "gapcall-off", sec.cycle ?? 0, sec.name);
      for (let i = 0; i < t.length; i++) { const bar = Math.floor(i / steps), q = Math.floor(bar / ph);
        if (q !== pq) { pq = q; const pr = seeded(g.seed ?? 0, "gapcall-phrase", sec.cycle ?? 0, q); pe = Math.max(1, Math.round(lerp(3, 1, en) + (pr() - 0.5) * 1.5)); pl = lags[Math.floor(pr() * lags.length)]; pal = PALS[Math.floor(pr() * PALS.length)]; pk = 0; po = CO[0] + pr() * (CO[1] - CO[0]); }
        const m = HTOK.exec(t[i]); if (m) { held = nth++ % pe === 0 ? t[i].replace(/!/g, "") : null; wait = pl; continue; } if (t[i] === "-") continue;
        if (held && src[i] === ".") { if (wait-- > 0) continue; if (i % 4 === 0 && src[i + 1] === "." && orr() < po) continue; const nb = cen(bar + 1) !== cen(bar), lateBar = (bar % ph) === ph - 1, st = i % steps;
          const semi = nb && st >= steps / 2 ? rel(cen(bar), cen(bar + 1) - cen(bar)) : lateBar ? (en > 0.6 ? 12 : 7) : rel(cen(bar), pal[pk++ % pal.length]);
          const sp = ((semi % 12) + 12) % 12, fit = sp === 1 ? semi - 1 : sp === 6 || sp === 11 ? semi + 1 : semi;
          u[i] = transpose(held, fit) + (nb && st >= steps / 2 ? "~" : ""); held = null; } }
      for (let i = 0; i < t.length; i++) t[i] = u[i]; }
    if (role === "answer" && (H.counter_answer ?? 1)) { const u = t.map(() => ".");
      const WALKS = H.answer_walks ?? [[2, 4], [4, 2, 0], [-1, 0], [4, 5, 4], [2, 1, 0], [6, 4], [0, 4, 2, -1]];
      const nb = Math.ceil(t.length / steps);
      for (let bar = 0; bar < nb; bar++) { const s0 = bar * steps, seg = t.slice(s0, s0 + steps), anchor = seg.find((x) => HTOK.test(x)); if (!anchor) continue;
        const q = Math.floor(bar / ph), r = seeded(g.seed ?? 0, "counter", sec.cycle ?? 0, sec.name, q, bar % ph), walk = WALKS[Math.floor(r() * WALKS.length)];
        const free = []; for (let st = 1; st < steps; st++) if (!HTOK.test(src[s0 + st] ?? ".")) free.push(st);
        const late = free.filter((st) => st >= steps / 4), k = Math.min(walk.length, Math.max(1, Math.round(lerp(1.5, 3.4, en) + (r() - 0.5))), late.length); if (!k) continue;
        const from = Math.floor(r() * Math.max(1, late.length - k * 2)), gap = 1 + Math.floor(r() * 2), pick = [];
        for (let j = 0, at = from; j < k && at < late.length; j++, at += gap + (r() < 0.3 ? 1 : 0)) pick.push(late[at]);
        const base = anchor.replace(/[!~]/g, ""), c = cen(bar);
        pick.forEach((st, j) => { const i = s0 + st, semi = rel(c, walk[j]); u[i] = transpose(base, semi, false) + (j === pick.length - 1 && r() < 0.35 ? "~" : "");
          const hold = j === pick.length - 1 ? Math.floor(r() * 3) : 0; for (let h = 1; h <= hold && st + h < steps && !pick.includes(st + h); h++) u[i + h] = "-"; }); }
      for (let i = 0; i < t.length; i++) t[i] = u[i]; }
    for (let i = 0; i < t.length; i++) { if (t[i] === "-" && (i === 0 || t[i - 1] === ".")) t[i] = "."; if (HTOK.test(t[i])) t[i] = transpose(t[i], K.octave); }
    if (!t.some((x) => HTOK.test(x))) return;
    out.push({ id: T.id, voice: T.voice, fallback: T.voice, kind: kinds[k], role, bars: [...bars].map((b) => b + 1), pan: side * H.pan, pattern: t.join(" "), gain: K.gain,
      patch: { ...H.base, ...K.patch, lfo2_pan: side * H.pan } });
  });
  return out;
};
