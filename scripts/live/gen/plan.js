let walkKey,walkKeys;
import { signature } from './signature.js';
import { hashOf as hash, seeded as rng, isObj, merge, r2, r3, c01 } from "./seed.js";
export { hash, rng, isObj, merge };
import { RHYTHM, BASS, MELODY, PSY } from "./defaults.js";
import { PALETTE } from "./palette.js";
export const BASE = {
  seed: 1, bpm: 132, root_hz: 43.65, scale: [0, 1, 3, 5, 7, 8, 10], steps: 16, swing: 0.38, pocket_ms: 5,
  energy: 1, variety: 0.5, mutate_bars: 16, voices: 3, axes: { density: 0.5, weather: 0.5, mutate: 0.5, pulse: 0.5, lowend: 0.5, material: 0.5, harmony: 0.5 },
  mix: { kit: 0.42, bass: 0.85, parts: 2.8 },
  arc: [
    { name: "intro", bars: 32, energy: 0.3 }, { name: "lock", bars: 32, energy: 0.5 },
    { name: "groove", bars: 80, energy: 0.6 }, { name: "break", bars: 16, energy: 0.3 },
    { name: "peak", bars: 64, energy: 0.85 }, { name: "outro", bars: 32, energy: 0.35 },
  ],

  harmony: {
    span_bars: 8, move: 0.45, degrees: [3, 5, 6, 4, 1], weights: [1, 0.9, 0.8, 0.45, 0.3], repeat: 0.25, home_first: 1, home_last: 1,
    sections: { default: { move: 1 }, intro: { move: 0 }, lock: { move: 0.5 }, break: { move: 1.3 }, outro: { move: 0.35 } },
  },

  arc_minutes: [2, 10],

  subtract: { sections: ["outro"], hold_bars: 8, phrase_bars: 8, order: ["parts", "tops", "hands", "bass"],
    tops: ["ride", "ohat", "clap", "snare", "hat", "shaker"], hands: ["congahi", "congalo", "bongo", "rim", "skank", "wood", "wood_g", "wood_a", "wood_b"] },
  rhythm: RHYTHM, bass: BASS, melody: MELODY, psy: PSY,
};
BASE.track = {};

export const HARMONY_SONG = {
  on: 1, drone_h: 0.012, lush_h: 0.8, jitter: 0.7, common: 0.6, snap: 1, low: -5, high: 17, sub_floor: 41,
  rhythms: [2, 4, 8, 16], rhythm_w: [[0, 0.1, 0.45], [0.25, 0.7, 1], [0.9, 1, 0.6], [1.3, 0.6, 0.15]],
  qualities: { power: [0, 7], sus2: [0, 2, 7], sus4: [0, 5, 7], triad: [0, 3.5, 7], seventh: [0, 3.5, 7, 10.5], ninth: [0, 3.5, 7, 10.5, 14], add9: [0, 3.5, 7, 14], add11: [0, 3.5, 7, 17], quartal: [0, 5, 10] },
  quality_w: { power: [1, 0.35, 0], sus2: [0.8, 0.7, 0.4], sus4: [0.7, 0.7, 0.35], triad: [0.4, 1, 0.5], seventh: [0.1, 0.8, 1.2], ninth: [0, 0.3, 1.1], add9: [0, 0.4, 0.9], add11: [0, 0.25, 0.8], quartal: [0.5, 0.6, 0.6] },
  families: {
    pedal: { w: [1.1, 0, 0], alts: [[0]], q: ["power", "sus2", "sus4", "quartal", "triad"] },
    vamp: { w: [1, 1, 0.5], alts: [[0, 10], [0, 10, 0, 8]] },
    dorian: { w: [0.6, 1.1, 0.8], need: [9], alts: [[0, 5], [0, 5, 0, 10]] },
    plagal: { w: [0.5, 1, 0.7], need: [8], alts: [[0, 5], [0, 5, 8, 5]] },
    phrygian: { w: [1.3, 0.8, 0.3], alts: [[0, 1], [0, 1, 0, 10]] },
    step: { w: [0.6, 0.9, 0.6], alts: [[0, 2], [0, 2, 0, 10]] },
    mediant: { w: [0.3, 0.9, 1], alts: [[0, 8], [0, 3], [0, 8, 0, 3]] },
    cadence: { w: [0.2, 0.8, 0.9], alts: [[0, 5, 7], [0, 8, 7], [0, 5, 8, 7]] },
    lush: { w: [0, 0.4, 2], alts: [[0, 8, 3, 10], [0, 5, 10, 3], [0, 3, 8, 10], [0, 10, 8, 5], [0, 3, 5, 2], [0, 5, 2, 3]], q: ["seventh", "ninth", "add9", "add11", "sus2", "triad"] },
  },
  sections: { intro: { home: 0.75 }, lock: { slow: 2 }, groove: {}, break: { borrow: 0.45, modulate: 0.3 }, peak: { resolve: 1 }, outro: { home: 0.6 } },
  arc: { on: 1, hold: ["intro", "lock"], drop: ["peak", "groove"], shift_bars: 16, shift_p: 0.55, shift_q: ["sus2", "sus4", "add9", "quartal"],
    slow_min: 8, peak_bars: [4, 8, 8], drop_at: [4, 8], rise_bars: [4, 8, 8], wide: 7,
    q_lo: ["power", "sus2", "quartal"], q_mid: ["triad", "sus2", "power"], q_hi: ["seventh", "add9", "triad"],
    approach: { sus4: { q: "sus4", w: 1 }, sus2: { q: "sus2", w: 0.5 }, b6: { q: "pedal_b6", w: 0.9 }, b7: { q: "pedal_b7", w: 1 }, b7root: { semi: 10, q: "sus2", w: 0.6 }, b6root: { semi: 8, q: "power", w: 0.5 } },
    shapes: { pedal_b6: [0, 8, 15], pedal_b7: [0, 10, 14, 17], pedal_b2: [0, 13, 17, 20] }, pedal_of: { 1: "pedal_b2", 8: "pedal_b6", 10: "pedal_b7" }, pedal_w: 0.8,
    colour: { phrygian: [1], dorian: [5], aeolian: [8], mixo: [10], plagal: [5] }, colour_need: { phrygian: [1], dorian: [9], plagal: [8] }, colour_w: { phrygian: 1.3, dorian: 1.1, aeolian: 1, mixo: 0.9, plagal: 0.6 },
    mood_w: { zenonesque: { phrygian: 2 }, "swamp-dub": { aeolian: 1.4, mixo: 1.3 }, "bush-prog": { dorian: 1.5 }, "tech-funk": { dorian: 1.4, mixo: 1.4 } } },
};
BASE.harmony.song = HARMONY_SONG;

const subOk = (g, S, semi) => { const s = ((semi % 12) + 12) % 12, w = s > 6 ? s - 12 : s; return !(S.sub_floor > 0) || (g.root_hz ?? 49) * Math.pow(2, w / 12) >= S.sub_floor - 0.3; };
const curve3 = (w, h) => { const a = w?.[0] ?? 1, b = w?.[1] ?? a, c = w?.[2] ?? b; return h <= 0.5 ? a + (b - a) * h * 2 : b + (c - b) * (h - 0.5) * 2; };
const pickWeighted = (r, rows) => { const tot = rows.reduce((s, x) => s + Math.max(0, x.w), 0); if (!(tot > 0)) return rows[0]; let u = r() * tot; for (const x of rows) if ((u -= Math.max(0, x.w)) < 0) return x; return rows[rows.length - 1]; };
function chordTones(SC, deg, shape, snap) {
  const L = SC.length, at = (i) => SC[((i % L) + L) % L] + 12 * Math.floor(i / L), base = at(deg), out = [];
  for (const t of shape) { const want = base + t; let best = null, bd = 99;
    for (let i = deg - 1; i <= deg + 2 * L + 1; i++) { const d = Math.abs(at(i) - want); if (d < bd - 1e-9) { bd = d; best = i; } }
    if (best != null && bd <= snap && !out.includes(best)) out.push(best); }
  return out;
}
export function songHarmony(g, sec) {
  const H = g.harmony ?? {}, S = merge(HARMONY_SONG, H.song ?? {}), SC = Array.isArray(g.scale) && g.scale.length ? g.scale : SCALES[g.scale] ?? [0, 2, 3, 5, 7, 8, 10];
  const L = SC.length, at = (i) => SC[((i % L) + L) % L] + 12 * Math.floor(i / L), h = c01(g.axes?.harmony ?? 0.5), r = rng(g.seed, "harmony-song", g.mood ?? "", sec.cycle ?? 0);
  const has = (s) => SC.includes(((s % 12) + 12) % 12), FW = H.families ?? {};
  const fams = Object.entries(S.families ?? {}).map(([name, f]) => ({ name, f, alts: (f.alts ?? [[0]]).filter((a) => a.every(has) && a.every((x) => subOk(g, S, x)) && (f.need ?? []).every(has)) })).filter((x) => x.alts.length);
  const jit = () => 1 + (S.jitter ?? 0) * (r() * 2 - 1);
  let rows = fams.map((x) => ({ ...x, w: curve3(x.f.w, h) * (FW[x.name] ?? 1) * jit() }));
  if (h <= (S.drone_h ?? 0) && rows.some((x) => x.name === "pedal")) rows = rows.filter((x) => x.name === "pedal");
  else if (h >= (S.lush_h ?? 1)) { const lush = rows.filter((x) => x.name === "lush"); rows = lush.length ? lush : !rows.length ? rows : [rows.reduce((a, b) => (Math.max(...b.alts.map((q) => q.length)) > Math.max(...a.alts.map((q) => q.length)) ? b : a), rows[0])]; }
  else if (rows.length > 1) rows = rows.filter((x) => x.name !== "pedal" || x.w > 0);
  const fam = rows.length ? pickWeighted(r, rows) : { name: "pedal", f: {}, alts: [[0]] };
  const alt = fam.alts[Math.floor(r() * fam.alts.length)], roots = alt.map((s) => SC.indexOf(((s % 12) + 12) % 12));
  const RH = S.rhythms ?? [8], rhythm = roots.length < 2 ? RH[RH.length - 1] : pickWeighted(r, RH.map((b, i) => ({ b, w: curve3(S.rhythm_w?.[i], h) * jit() }))).b;
  const Q = S.qualities ?? {}, lushQ = h >= (S.lush_h ?? 1) ? S.families?.lush?.q : null, pool = (lushQ ?? fam.f.q ?? Object.keys(Q)).filter((q) => Q[q]), qOf = {};
  let prevPc = null;
  for (const d of roots) { if (qOf[d]) { prevPc = chordTones(SC, d, Q[qOf[d]], S.snap ?? 1).map((i) => ((i % L) + L) % L); continue; }
    const cand = pool.map((q) => { const t = chordTones(SC, d, Q[q], S.snap ?? 1), pc = t.map((i) => ((i % L) + L) % L), ct = prevPc ? pc.filter((p) => prevPc.includes(p)).length / Math.max(1, pc.length) : 0;
      return { q, pc, w: curve3(S.quality_w?.[q], h) * (1 + (S.common ?? 0) * ct) * jit() }; }).filter((x) => x.pc.length >= 2);
    const c = cand.length ? pickWeighted(r, cand) : { q: "power", pc: [d] }; qOf[d] = c.q; prevPc = c.pc; }
  return { family: fam.name, alt, roots, rhythm, qOf, S, SC, h };
}
export function sectionChords(g, sec, song = songHarmony(g, sec)) {
  const { roots, rhythm, S, SC, h } = song, L = SC.length, at = (i) => SC[((i % L) + L) % L] + 12 * Math.floor(i / L), bars = Math.max(1, Math.round(sec.bars)), row = S.sections?.[sec.name] ?? {};
  const r = rng(g.seed, "harmony-sec", g.mood ?? "", sec.cycle ?? 0, sec.idx ?? 0), Q = S.qualities ?? {}, AR = S.arc ?? {}, ra = rng(g.seed, "harmony-arc", g.mood ?? "", sec.cycle ?? 0, sec.idx ?? 0);
  const A = g.arc ?? [], nm = (i) => { const a = A.length ? A[((i % A.length) + A.length) % A.length] : null; return a?.name ?? a ?? null; }, ix = sec.idx ?? 0;
  const prevName = ix % Math.max(1, A.length) ? nm(ix - 1) : null, nextName = (ix + 1) % Math.max(1, A.length) ? nm(ix + 1) : null;
  const on = AR.on && A.length, hold = on && (AR.hold ?? []).includes(sec.name), drop = on && (AR.drop ?? []).includes(sec.name) && prevName === "break";
  const rise = on && sec.name !== "outro" && (nextName === "peak" || (sec.name === "break" && (AR.drop ?? []).includes(nextName)));
  const drone = h <= (S.drone_h ?? 0), mood = g.track_info?.style ?? g.mood ?? "";
  const has = (s) => SC.includes(((s % 12) + 12) % 12), dOf = (s) => SC.indexOf(((s % 12) + 12) % 12);
  const shp = (q) => Q[q] ?? AR.shapes?.[q], qOk = (d, q) => shp(q) && chordTones(SC, d, shp(q), S.snap ?? 1).length >= 2;
  const qFor = (d) => { const q = song.qOf[d]; if (q && qOk(d, q)) return q; for (const c of (h > 0.6 ? AR.q_hi : h > 0.3 ? AR.q_mid : AR.q_lo) ?? ["power"]) if (qOk(d, c)) return c; return "power"; };
  const colour = () => { const opts = []; for (const [k, semis] of Object.entries(AR.colour ?? {})) { const need = AR.colour_need?.[k] ?? []; if (!need.every(has)) continue;
      for (const s of semis) if (has(s) && s % 12) { const w = (AR.colour_w?.[k] ?? 1) * (AR.mood_w?.[mood]?.[k] ?? 1);
        if (subOk(g, S, s)) opts.push({ d: dOf(s), w: w * (roots.includes(dOf(s)) ? 1.4 : 1) }); else { const q = AR.pedal_of?.[s]; if (q && qOk(roots[0] ?? 0, q)) opts.push({ d: roots[0] ?? 0, q, w: w * (AR.pedal_w ?? 0.8) }); } } }
    return opts.length ? pickWeighted(ra, opts) : null; };
  let prog = roots.map((d) => ({ d, q: song.qOf[d] })), how = "home";
  if (roots.length > 1 && (row.borrow || row.modulate)) { const u = r();
    if (u < (row.borrow ?? 0)) { const homePc = chordTones(SC, roots[0], Q.triad ?? [0, 3.5, 7], 1).map((i) => ((i % L) + L) % L);
      const opts = []; for (let d = 1; d < L; d++) if (!roots.includes(d) && subOk(g, S, SC[d])) { const pc = chordTones(SC, d, Q.triad ?? [0, 3.5, 7], 1).map((i) => ((i % L) + L) % L); opts.push({ d, w: 0.3 + pc.filter((p) => homePc.includes(p)).length }); }
      if (opts.length) { const b = pickWeighted(r, opts); prog = [prog[0], { d: b.d, q: prog[1]?.q ?? prog[0].q }]; how = "borrow"; } }
    else if (u < (row.borrow ?? 0) + (row.modulate ?? 0)) { const st = r() < 0.5 ? 1 : -1; if (prog.every((x) => subOk(g, S, at(x.d + st)))) { prog = prog.map((x) => ({ d: x.d + st, q: x.q })); how = "modulate"; } } }
  let R = Math.max(1, Math.min(32, Math.round(rhythm * (row.slow ?? 1)))), plan = [];
  const home = { d: roots[0] ?? 0, q: song.qOf[roots[0]] ?? qFor(roots[0] ?? 0) };
  if (hold) {
    how = "hold"; const alt = (AR.shift_q ?? []).filter((q) => q !== home.q && qOk(home.d, q)), sb = Math.max(4, AR.shift_bars ?? 16), shift = alt.length && ra() < (AR.shift_p ?? 0) * (drone ? 0.5 : 1) ? { d: home.d, q: alt[Math.floor(ra() * alt.length)] } : null;
    for (let b = 0; b < bars; b++) plan.push(shift && Math.floor(b / sb) % 2 === 1 && b < bars - sb / 2 ? shift : home);
  } else if (drop || sec.name === "peak") {
    const c = drone ? null : colour(), P = (AR.peak_bars ?? [4, 8]), pb = h < 0.35 ? P[P.length - 1] : P[Math.floor(ra() * P.length)];
    let seq = prog.length > 1 ? prog.slice() : [home];
    if (c && c.q) seq.splice(1, 0, { d: c.d, q: c.q }); else if (c && !seq.some((x) => x.d === c.d)) seq.splice(1, 0, { d: c.d, q: qFor(c.d) }); else if (c && drop) { const k = seq.findIndex((x, i) => i > 0 && x.d === c.d); if (k > 1) seq.splice(1, 0, ...seq.splice(k, 1)); }
    if (seq.length < 2 && !drone) { const alt = (AR.shift_q ?? []).find((q) => q !== home.q && qOk(home.d, q)); if (alt) seq.push({ d: home.d, q: alt }); }
    seq = seq.map((x) => ({ d: x.d, q: x.q && qOk(x.d, x.q) ? x.q : qFor(x.d) })); R = pb; how = drop ? "drop" : "peak";
    const da = drop ? (AR.drop_at ?? [4, 8])[Math.floor(ra() * (AR.drop_at ?? [4, 8]).length)] : 0;
    for (let b = 0; b < bars; b++) plan.push(seq.length < 2 ? seq[0] : drop ? (b < da ? seq[0] : seq[(1 + Math.floor((b - da) / R)) % seq.length]) : seq[Math.floor(b / R) % seq.length]);
    if (seq.length > 1 && bars >= 3 * R && (row.resolve ?? 1)) { for (let b = bars - R; b < bars; b++) plan[b] = seq[0]; if (plan[bars - R - 1] === seq[0]) for (let b = bars - 2 * R; b < bars - R; b++) plan[b] = seq[seq.length - 1]; }
  } else {
    const n = prog.length, idx = Array(bars).fill(0); if (sec.name === "groove" || sec.name === "break") R = Math.max(R, AR.slow_min ?? 8);
    if (n > 1) { const hb = Math.round((bars * (row.home ?? 0)) / R) * R;
      for (let b = 0; b < bars; b++) {
        if (sec.name === "outro" && row.home != null) idx[b] = b >= bars - hb ? 0 : Math.floor(b / R) % n;
        else if (row.home != null) idx[b] = b < hb ? 0 : (1 + Math.floor((b - hb) / R)) % n;
        else idx[b] = Math.floor(b / R) % n; } }
    plan = idx.map((k) => prog[k]);
  }
  let approach = null;
  if (rise && !drone && bars >= 8) {
    const RB = AR.rise_bars ?? [4, 8], rb = Math.min(Math.floor(bars / 2), RB[Math.floor(ra() * RB.length)]), opts = [];
    for (const [k, a] of Object.entries(AR.approach ?? {})) { if (hold && a.semi) continue; const d = a.semi ? dOf(a.semi) : home.d; if (d < 0 || (a.semi && !subOk(g, S, a.semi)) || !qOk(d, a.q) || (d === plan[bars - 1].d && a.q === plan[bars - 1].q)) continue; opts.push({ k, d, q: a.q, w: a.w ?? 1 }); }
    if (opts.length) { const a = pickWeighted(ra, opts); approach = a.k; for (let b = bars - rb; b < bars; b++) plan[b] = { d: a.d, q: a.q }; if (!hold && how !== "drop") how = "rise"; }
  }
  const lo = S.low ?? -5, hi = S.high ?? 17, wide = sec.name === "break" ? (AR.wide ?? 0) : 0, keyOf = (x) => x.d + ":" + x.q, voicedOf = {};
  let prev = null;
  for (const c of plan) { const key = keyOf(c); if (voicedOf[key]) { prev = voicedOf[key]; continue; }
    const tones = chordTones(SC, c.d, shp(c.q) ?? [0, 7], S.snap ?? 1);
    let v = !prev ? tones.slice() : tones.map((t) => { let best = t, bd = 1e9; for (let k = -2; k <= 2; k++) { const i = t + k * L, s = at(i); if (s < lo || s > hi) continue; const d = Math.min(...prev.map((p) => Math.abs(at(p) - s))); if (d < bd) { bd = d; best = i; } } return best; });
    v = [...new Set(v)].sort((a, b) => a - b);
    if (wide && v.length >= 2) { v = v.map((t, i) => (i % 2 === 1 && at(t + L) <= hi + wide ? t + L : t)); if (at(v[0] - L) >= lo - wide) v = [v[0] - L, ...v.slice(1)]; v = [...new Set(v)].sort((a, b) => a - b); }
    voicedOf[key] = v; prev = v; }
  const chords = [], changes = [];
  for (let b = 0; b < bars; b++) { const c = plan[b], change = b === 0 || keyOf(plan[b - 1]) !== keyOf(c); if (change) changes.push(b);
    chords.push({ bar: b, degree: ((c.d % L) + L) % L, quality: c.q, tones: voicedOf[keyOf(c)], change }); }
  const used = [...new Set(plan.map(keyOf))].map((k) => plan.find((x) => keyOf(x) === k));
  return { chords, changes, centres: chords.map((c) => c.degree), info: { family: song.family, rhythm: R, prog: used.map((x) => ((x.d % L) + L) % L), qualities: used.map((x) => x.q), how, approach } };
}

BASE.motion = { on: 1, parts: ["acid", "screech", "bed", "midbass", "bubble", "zapfx"], level_cap: { bed: 0.1 }, recipes: {
  talk: { weight: 3, slots: [{ src: "drift", beats: 0.5, cut: 0.6 }, { src: "sine", bars: 8, to: "0.depth", depth: 0.8 }] },
  chatter: { weight: 2, slots: [{ src: "sh", beats: 0.25, cut: 0.7 }, { src: "tri", bars: 4, to: "0.depth", depth: 0.9 }] },
  breathe: { weight: 2, slots: [{ src: "sine", bars: 1, level: 0.25 }, { src: "tri", bars: 4, cut: 0.4 }] },
  spiral: { weight: 1.5, slots: [{ src: "saw", bars: 2, cut: 0.5 }, { src: "sine", bars: 16, to: "0.rate", depth: 0.7 }] },
  still: { weight: 2, slots: [] } } };

BASE.washes = { on: 1, kinds: {
  "band-riser": { weight: 2, where: "end", bars: [4, 8], patch: { noise: 0.7, osc2_mix: 0.1, a: 0.3, r: 0.4, reverb_wet: 0.3, delay_wet: 0.1, hpf: 300 }, sweep: { cutoff: [0.3, 3], curve: 2 } },
  "fm-rise": { weight: 1.5, where: "end", bars: [2, 4], patch: { osc1_wave: 6, osc1_index: 3, osc1_ratio: 1.414, noise: 0, a: 0.1, r: 0.3, delay_wet: 0.3, hpf: 400 }, sweep: { transpose: [0, 12], curve: 2 } },
  "ring-drone": { weight: 1.2, where: "start", bars: [8, 16], patch: { osc1_ratio: 1.414, osc1_index: 4, osc2_ratio: 3.53, osc2_index: 1.5, noise: 0, phaser: 0.4, a: 1, r: 3, reverb_wet: 0.4, hpf: 250 }, sweep: { cutoff: [1, 0.4], curve: 1 } },
  "reverse-swell": { weight: 1.2, where: "end", bars: [1, 2], patch: { noise: 0.2, r: 0.05, reverb_wet: 0.6, hpf: 300 }, swell: 1, sweep: { cutoff: [0.4, 2], curve: 3 } },
  "tape-fall": { weight: 1, where: "start", bars: [4, 8], patch: { tape: 0.7, phaser: 0.3, delay_wet: 0.4, noise: 0.15, a: 0.05, r: 3, hpf: 300 }, sweep: { cutoff: [2, 0.3], curve: 0.6 } },
  "vowel-breath": { weight: 1, where: "end", bars: [4, 8], patch: { formant: 0.8, vowel_env: 0, noise: 0.3, a: 0.8, r: 1, reverb_wet: 0.35, hpf: 250 }, sweep: { vowel: [0, 4], curve: 1 } },
  none: { weight: 1.2 } } };

BASE.perc = { on: 1, keep_bar_shape: 1, lanes: {
  hat: { offbeat: 3, wave: 0.5, sparse: 2, tick: 1 },
  ohat: { offbeat: 3, accent: 2, phrase_end: 1 }, ride: { offbeat: 1, wave: 1, tick: 1 }, shaker: { wave: 3, tick: 2, sparse: 2 },
  clap: { backbeat: 3, accent: 2, phrase_end: 2 }, snare: { backbeat: 2, accent: 2, phrase_end: 2, sparse: 1 }, rim: { accent: 3, tick: 3, pair: 1, phrase_end: 2 }, skank: { offbeat: 2, pair: 1, accent: 1 },
  default: { accent: 3, tick: 3, phrase_end: 2, pair: 1, sparse: 1 } },
  accent_steps: [3, 6, 7, 10, 11, 14], tick_lengths: [5, 7, 9, 11, 13], quiet: { intro: ["accent", "tick", "sparse"], break: ["accent", "tick"], outro: ["accent", "tick", "offbeat"] } };

BASE.balance = { trim_db: { bass: 0, hat: 11.5, ohat: 11.5, ride: 6, shaker: 5, clap: 7.5, snare: 26.5, rim: 17, skank: 5, wood: 7, wood_g: 22, wood_a: 15, wood_b: 17, congahi: 6, congalo: 10.5, bongo: 18,
  bed: 2, acid: 18, screech: 0, bubble: 2, zapfx: 14.6, sweep: -2, midbass: 10, midbass_ans: 4 } };

BASE.turn = { kick_drop: { every: 8, odds: 0.7, two_beat_odds: 0.25, sections: ["lock", "groove", "peak"] }, fake_out: { bars: 2, odds: 0.75, sections: ["peak"], keep: ["kick", "rim", "wood", "wood_b"], min_bars: 16 } };

BASE.breath = { on: 1, phrase_bars: 8, stagger: 1, max_together: 2, rest: 0.3, max_rest: 2, silence: 0.12, keep: ["bed", "wall"],
  hands_rest: 0.45, hands: ["congahi", "congalo", "bongo", "rim", "wood", "wood_g", "wood_a", "wood_b", "skank", "shaker", "snare", "clap", "ohat", "ride"], sections: { intro: 0.6, break: 0.6, outro: 0 } };

export const mix = (a, b, p, key) => {
  if (b === undefined) return a;
  if (typeof a === "number" && typeof b === "number") return Math.round((a + (b - a) * p) * 1e4) / 1e4;
  if (isObj(a) && isObj(b)) { const o = { ...a }; for (const k in b) o[k] = mix(a[k], b[k], p, key + "." + k); return o; }
  if (Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x) => typeof x === "number")) return a.map((x, i) => mix(x, b[i], p, key));
  return p > (hash("switch", key) % 1000) / 1000 ? b : a;
};

export const resolve = (file, live) => { const g = merge(file ?? {}, live ?? {}); return { ...g, now: merge(BASE, g.now ?? {}) }; };
export const morphAt = (guide, bar) => { const m = guide.morph; if (!guide.toward || !m) return 0; return c01((bar - (m.from_bar ?? 0)) / Math.max(1, m.bars ?? 64)); };
export const settingsAt = (guide, bar) => mix(guide.now, guide.toward ?? {}, morphAt(guide, bar), "g");

export function moodAt(g, cycle) {
  const names = (g.mood_order ?? Object.keys(g.moods ?? {})).filter((k) => g.moods?.[k]);
  if (!names.length) return null;
  if (g.mood && g.moods[g.mood]) return g.mood;
  const n = names.length, c = Math.max(0, Math.floor(cycle));
  let k = Math.floor(rng(g.seed, "mood", 0)() * n) % n;
  for (let i = 1; i <= Math.min(c, 20000); i++) k = (k + 1 + (n > 1 ? Math.floor(rng(g.seed, "mood", i)() * (n - 1)) : 0)) % n;
  return names[k];
}

export const spaceAt = (base, cycle) => {
  const S = base.space ?? {}, poles = (S.poles ?? []).filter((k) => base.moods?.[k]);
  if (poles.length < 2) return null;
  const { moods, ...rest } = base, depth = Math.max(0, S.depth ?? 2), lean = c01(S.lean ?? 0.5), c = Math.max(0, Math.floor(cycle));
  const tilt = rng(base.seed, "space-tilt", c)(), at = (path) => { const r = rng(base.seed, "space", c, path); const u = (r() + r()) / 2; return c01(u + (tilt - 0.5) * (1 - lean) * 1.2); };
  const walk = (a, b, d, path) => {
    if (b === undefined) return a; if (a === undefined) return b;
    if (isObj(a) && isObj(b) && d < depth) { const o = {}; for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) o[k] = walk(a[k], b[k], d + 1, path + "." + k); return o; }
    return mix(a, b, at(path), "space." + c + path);
  };
  let pt = merge(rest, moods[poles[0]]), w = 0;
  for (let i = 1; i < poles.length; i++) { pt = walk(pt, merge(rest, moods[poles[i]]), 0, "#" + i); }
  w = at("#1.melody");
  return { ...pt, arc: rest.arc, mood: w < 0.5 ? poles[0] : poles[poles.length - 1], space_point: r2(tilt) };
};
export const withMood = (base, idx, n) => {
  const cycle = Math.floor(idx / n);
  if ((base.space?.poles ?? []).length >= 2) { const A = spaceAt(base, cycle); if (A) { const blend = c01(base.mood_blend ?? 0.5);
    if (((idx % n) + n) % n !== n - 1 || !blend) return A;
    const B = spaceAt(base, cycle + 1); return { ...mix(A, B, blend, "space-x" + cycle), arc: A.arc, scale: A.scale, root_hz: A.root_hz, mood: A.mood, toward_mood: B.mood, space_point: A.space_point }; } }
  const cur = moodAt(base, cycle);
  const { moods, ...rest } = base;
  if (!cur) return rest;
  const A = { ...merge(rest, moods[cur]), arc: rest.arc, mood: cur }, blend = c01(base.mood_blend ?? 0.5);
  if (((idx % n) + n) % n !== n - 1 || !blend) return A;
  const nx = moodAt(base, cycle + 1);
  if (!nx || nx === cur) return A;
  return { ...mix(A, { ...merge(rest, moods[nx]), arc: rest.arc }, blend, "mood"), arc: rest.arc, scale: A.scale, root_hz: A.root_hz, mood: cur, toward_mood: nx };
};

export const SCALES = {
  "minor-pentatonic": [0, 3, 5, 7, 10], blues: [0, 3, 5, 6, 7, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10], aeolian: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], mixolydian: [0, 2, 4, 5, 7, 9, 10], locrian: [0, 1, 3, 5, 6, 8, 10],
  "harmonic-minor": [0, 2, 3, 5, 7, 8, 11], "phrygian-dominant": [0, 1, 4, 5, 7, 8, 10], "double-harmonic": [0, 1, 4, 5, 7, 8, 11],
};

export const STYLES = {
  "swamp-dub": { weight: 1, bpm: [124, 130], scales: ["minor-pentatonic", "dorian", "aeolian"], axes: { density: 0.25, weather: 0.78, lowend: 0.22, pulse: 0.45, material: 0.3, harmony: 0.2 }, snare_ms: [12, 16],
    roles: ["bed", "motion"], set: { perc_echo: 1, psy: { throw: { weight: 2.5 } }, rhythm: { kick_contours_pin: "knock" }, melody: { bed: { odds: 1 } } } },
  "bush-prog": { weight: 1, bpm: [130, 135], scales: ["dorian", "blues", "mixolydian", "aeolian"], axes: { density: 0.52, weather: 0.25, lowend: 0.75, pulse: 0.7, material: 0.45, harmony: 0.55 }, snare_ms: [15, 20],
    roles: ["hook", "motion"], set: { rhythm: { drums: { kick: { steps: [0, 4, 8, 12, 15], accents: [0, 4, 8, 12] } }, kick_contours_pin: "knock" }, bass: {} } },
  zenonesque: { weight: 1, bpm: [128, 136], scales: ["phrygian", "locrian", "harmonic-minor"], axes: { density: 0.5, weather: 0.55, lowend: 0.88, pulse: 0.8, material: 0.7, harmony: 0.15 }, snare_ms: [5, 10],
    roles: ["hook", "motion", "bed"], set: { rhythm: { kick_contours_pin: "tech" } } },
  halftime: { weight: 0.5, bpm: [86, 110], scales: ["dorian", "aeolian", "phrygian-dominant"], axes: { density: 0.32, weather: 0.82, lowend: 0.12, pulse: 0.5, material: 0.35, harmony: 0.85 }, snare_ms: [18, 25],
    roles: ["bed", "motion"], set: { rhythm: { drums: { kick: { steps: [0, 10], accents: [0] }, snare: { steps: [8], accents: [8], ring: [16, 16, 0, 0], level: 1, energy_in: 0.3 }, clap: { energy_in: 9 } }, kick_contours_pin: "knock" }, bass: { hold: 0.7 }, balance: { trim_db: { snare: 11.5, bed: -5.5, bass: -4, acid: 17.5, screech: 6.5 } } } },
  goa: { weight: 0, bpm: [132, 138], scales: ["phrygian-dominant", "harmonic-minor", "double-harmonic"], axes: { density: 0.62, weather: 0.6, lowend: 1, pulse: 0.92, material: 0.6, harmony: 0.4 }, snare_ms: [2, 5],
    roles: ["hook", "motion", "bed"], answer_odds: 0.8, set: { rhythm: { kick_contours_pin: "tech" } } },
  "tech-funk": { weight: 0.8, bpm: [125, 129], scales: ["dorian", "mixolydian", "blues"], axes: { density: 0.5, weather: 0.35, lowend: 0.7, pulse: 0.75, material: 0.4, harmony: 0.5 }, snare_ms: [12, 16],
    roles: ["hook", "motion"], set: { rhythm: { kick_contours_pin: "knock" } } },
  "glitch-hop": { weight: 0.3, bpm: [100, 110], scales: ["minor-pentatonic", "dorian", "phrygian"], axes: { density: 0.4, weather: 0.5, lowend: 0.6, pulse: 0.55, material: 0.75, harmony: 0.35 }, snare_ms: [10, 14],
    roles: ["hook", "motion"], set: { psy: { rate: 1.8, stutter: { weight: 4 }, gate: { weight: 2 }, throw: { weight: 0.4 }, hole: { weight: 0.5 } }, rhythm: { drums: { kick: { steps: [0, 3, 10], accents: [0, 10] }, snare: { steps: [8], accents: [8], ring: [16, 16, 0, 0], level: 1, energy_in: 0.3 }, clap: { energy_in: 9 } }, kick_contours_pin: "knock" } } },
  psybreaks: { weight: 0.12, bpm: [102, 112], scales: ["aeolian", "dorian", "phrygian"], axes: { density: 0.45, weather: 0.6, lowend: 0.5, pulse: 0.6, material: 0.5, harmony: 0.4 }, snare_ms: [14, 20],
    roles: ["motion", "bed"], set: { rhythm: { drums: { kick: { steps: [0, 6, 10], accents: [0, 10] }, snare: { steps: [4, 12], accents: [4, 12], ring: [16, 16, 0, 0], level: 1, energy_in: 0.3 } }, kick_contours_pin: "knock" } } },
};

export const NOTES = {
  "swamp-dub": { acid: { cell_degrees: [0, 2, 6, 4, 3], cell_size: 2, leap: 0.03 }, screech: { cell_degrees: [0, 6, 4], cell_size: 2, leap: 0 }, bubble: { cell_degrees: [0, 2, 4, 5], cell_size: 2, sample_hold: 0.1, leap: 0.05 }, zapfx: { cell_degrees: [0, 4, 2], cell_size: 1, sample_hold: 0.1, leap: 0.1 } },
  "bush-prog": { acid: { cell_degrees: [0, 0, 2, 6, 5, 4, 3], cell_size: 3, leap: 0.06 }, screech: { cell_degrees: [0, 2, 6, 4], cell_size: 2, leap: 0.04 }, bubble: { cell_degrees: [0, 2, 4, 6, 5, 7], cell_size: 2, sample_hold: 0.15, leap: 0.1 }, zapfx: { cell_degrees: [0, 4, 6, 2], cell_size: 2, sample_hold: 0.15, leap: 0.15 } },
  zenonesque: { acid: { cell_degrees: [0, 0, 1, 4, 3, 6], cell_size: 2, leap: 0.03 }, screech: { cell_degrees: [0, 1, 4, 5], cell_size: 2, leap: 0.03 }, bubble: { cell_degrees: [0, 1, 4, 6, 3], cell_size: 2, sample_hold: 0.12, leap: 0.08 }, zapfx: { cell_degrees: [0, 4], cell_size: 1, sample_hold: 0.1, leap: 0.2 } },
  halftime: { acid: { cell_degrees: [0, 2, 4, 5], cell_size: 2, leap: 0.02 }, screech: { cell_degrees: [0, 4, 2], cell_size: 1, leap: 0 }, bubble: { cell_degrees: [0, 2, 4, 6, 5], cell_size: 2, sample_hold: 0.08, leap: 0.05 }, zapfx: { cell_degrees: [0, 4], cell_size: 1, sample_hold: 0.05, leap: 0.1 } },
  "tech-funk": { acid: { cell_degrees: [0, 2, 4, 6, 5, 3, 1], cell_size: 3, leap: 0.08 }, screech: { cell_degrees: [0, 4, 6, 2], cell_size: 2, leap: 0.04 }, bubble: { cell_degrees: [0, 2, 4, 5, 6], cell_size: 2, sample_hold: 0.15, leap: 0.08 } },
  "glitch-hop": { acid: { cell_degrees: [0, 3, 4, 6, 2], cell_size: 2, leap: 0.05 }, screech: { cell_degrees: [0, 4, 3], cell_size: 1, leap: 0 }, bubble: { cell_degrees: [0, 2, 4, 6], cell_size: 2, sample_hold: 0.3, leap: 0.1 } },
  psybreaks: { acid: { cell_degrees: [0, 1, 4, 3, 5], cell_size: 2, leap: 0.04 }, screech: { cell_degrees: [0, 4, 1], cell_size: 2, leap: 0 }, bubble: { cell_degrees: [0, 2, 4, 6, 5], cell_size: 2, sample_hold: 0.1, leap: 0.06 } },
  goa: { acid: { cell_degrees: [0, 0, 1, 2, 4, 5, 7], cell_size: 4, leap: 0.1 }, screech: { cell_degrees: [0, 4, 2, 6, 1, 7], cell_size: 3, leap: 0.08 }, bubble: { cell_degrees: [0, 2, 4, 6, 7], cell_size: 3, sample_hold: 0.4, leap: 0.2 } },
};
export const BASS_NOTES = { "swamp-dub": { octave_jump: 0.04, colour_degrees: [6, 2, 4], colour: 0.08, riff_weights: { dub: 4, offbeat: 1.5, triplet: 1, free: 1 } },
  "bush-prog": { octave_jump: 0.2, colour_degrees: [2, 6, 1], colour: 0.16, riff_weights: { funk: 3, offbeat: 2, triplet: 2, gallop: 1.5, rolling: 1, free: 1 } },
  zenonesque: { octave_jump: 0.05, colour_degrees: [1, 6, 4], colour: 0.1, riff_weights: { rolling: 4, gallop: 2, triplet: 1, free: 1 } },
  halftime: { octave_jump: 0.03, colour_degrees: [6, 4, 2], colour: 0.12, riff_weights: { dub: 3, triplet: 1, free: 1 } },
  goa: { octave_jump: 0.14, colour_degrees: [1, 6, 4], colour: 0.1, riff_weights: { rolling: 6, gallop: 1 }  },
  "tech-funk": { octave_jump: 0.18, colour_degrees: [2, 6, 3], colour: 0.18, riff_weights: { funk: 4, pocket: 2, skip: 1.5, offbeat: 1 } },
  "glitch-hop": { octave_jump: 0.12, colour_degrees: [3, 4, 6], colour: 0.14, riff_weights: { funk: 3, skip: 2, pocket: 1.5 } },
  psybreaks: { octave_jump: 0.06, colour_degrees: [6, 2, 4], colour: 0.1, riff_weights: { dub: 2, skip: 2, dotted: 1.5 } } };

export const HARMONY_MOVE = { "swamp-dub": 0.1, "bush-prog": 0.06, zenonesque: 0, halftime: 0.08, goa: 0.15, "tech-funk": 0.12, psybreaks: 0.1, "glitch-hop": 0.08 };
export const HARMONY_FAMILY = { "swamp-dub": { vamp: 1.5, plagal: 1.4, mediant: 1.2 }, "bush-prog": { dorian: 1.6, step: 1.3, vamp: 1.2 }, zenonesque: { phrygian: 2, pedal: 1.4, lush: 0.4 }, halftime: { lush: 1.5, mediant: 1.4, plagal: 1.2 }, goa: { phrygian: 2, cadence: 1.4 }, "tech-funk": { dorian: 1.8, step: 1.5, vamp: 1.2 }, psybreaks: { cadence: 1.3, mediant: 1.2, vamp: 1.2 }, "glitch-hop": { step: 1.3, mediant: 1.3, phrygian: 1.2 } };
for (const k in NOTES) { const st = STYLES[k]; st.set = { harmony: { move: HARMONY_MOVE[k], families: HARMONY_FAMILY[k] ?? {} }, ...(st.set ?? {}), melody: { ...(st.set?.melody ?? {}), parts: NOTES[k] }, bass: { ...BASS_NOTES[k], ...(st.set?.bass ?? {}) } }; }
export const TRACK = {
  on: 1, spread: 1, styles: STYLES, style_weights: {}, style_spread: 0.5,
  bpm: [-5, 4], bpm_max: 138,
  root_semitones: [0, 0, -3, -2, -1, 1, 2, 3], sub_hz: [40, 55],
  scales: [
    { name: "own", weight: 2 }, { name: "phrygian", steps: [0, 1, 3, 5, 7, 8, 10], weight: 1 }, { name: "aeolian", steps: [0, 2, 3, 5, 7, 8, 10], weight: 1 },
    { name: "dorian", steps: [0, 2, 3, 5, 7, 9, 10], weight: 0.8 }, { name: "phrygian-dominant", steps: [0, 1, 4, 5, 7, 8, 10], weight: 0.6 }, { name: "harmonic-minor", steps: [0, 2, 3, 5, 7, 8, 11], weight: 0.4 },
  ],
  axes: { density: 0.3, pulse: 0.12, lowend: 0.3, material: 0.35, harmony: 0.45, weather: 0.3 },
  body: [2, 3], body_pool: ["acid", "screech", "bed"],
  roles: { hook: ["acid"], motion: [], bed: ["bed"] }, answer: ["screech"], answer_odds: 0.5, both_odds: 0.25,
  edge: [1, 2], edge_pool: ["sweep", "midbass"], own_odds: 0.92,

  backbone: { id: "snare", odds: 0.85, drum: { ring: [16, 16, 0, 0], steps: [4, 12], accents: [4, 12], level: 1, ghost: 0.25, energy_in: 0.3, drop_rest: 0, alt_every: 0, mutate: 0 } },
  tops: {
    zenonesque: { hat: { steps: [2, 6, 10, 14], accents: [6, 14], ghost: 0.12, level: 0.9 }, shaker: { euclid: [1, 4], ghost: 0.2, level: 0.7 }, ohat: { steps: [14], accents: [14], energy_in: 0.75 } },
    "bush-prog": { hat: { steps: [1, 3, 5, 7, 9, 11, 13, 15], accents: [3, 11], ghost: 0.1, level: 0.8 }, shaker: { euclid: [3, 8], ghost: 0.35, level: 0.85 }, ohat: { steps: [6], accents: [6], energy_in: 0.6 } },
    "swamp-dub": { hat: { steps: [2, 10], accents: [10], ghost: 0.2, level: 0.75 }, shaker: { euclid: [5, 16], ghost: 0.6, level: 0.95 }, ohat: { energy_in: 0.85 } },
    halftime: { hat: { steps: [6, 14], accents: [14], ghost: 0.15, level: 0.75 }, shaker: { euclid: [3, 8], ghost: 0.5, level: 0.9 } },
    goa: { hat: { steps: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], accents: [2, 6, 10, 14], ghost: 0.5, level: 0.85 }, ohat: { steps: [2, 6, 10, 14], energy_in: 0.6 }  },
    "tech-funk": { hat: { steps: [2, 6, 10, 14], accents: [6, 14], ghost: 0.25, level: 0.8 }, shaker: { euclid: [5, 8], ghost: 0.4, level: 0.85 }, ohat: { steps: [14], accents: [14], energy_in: 0.7 } },
    "glitch-hop": { hat: { steps: [2, 5, 6, 10, 13, 14], accents: [6, 14], ghost: 0.3, level: 0.75 }, shaker: { euclid: [5, 16], ghost: 0.4, level: 0.8 } },
    psybreaks: { hat: { steps: [2, 6, 10, 14], accents: [10], ghost: 0.3, level: 0.75 }, shaker: { euclid: [3, 8], ghost: 0.5, level: 0.85 } } },
  perc: [1, 3], lane_pool: ["shaker", "rim", "snare", "clap", "ohat", "ride", "skank"], perc_weights: { shaker: 1.2, rim: 1.2, snare: 1, clap: 0.8, ohat: 1, ride: 0.5, skank: 0.6 }, shaker_ring: [0.1, 0.22],

  hands: { congas: ["congahi", "congalo", "bongo"], woods: ["wood", "wood_g", "wood_a", "wood_b"], pair: ["congahi", "congalo"], mixed: ["bongo", "wood_g"] }, hand_pick: [{ name: "none", weight: 4 }, { name: "wood-one", weight: 2, family: "woods", keep: 1 }, { name: "conga-one", weight: 1.2, family: "congas", keep: 1 }, { name: "conga-pair", weight: 1.6, family: "pair", talk: 1 }, { name: "bongo-wood", weight: 1, family: "mixed", talk: 1 }],
  hand_solo: { phrase_mask: [1], mirror: 0, share: "" },
  shapes: [
    { name: "classic", weight: 2 },
    { name: "slow-burn", weight: 1, bars: { intro: 1.5, lock: 1.5, peak: 0.75 }, energy: { peak: -0.12 } },
    { name: "no-break", weight: 1, bars: { break: 0.5 }, energy: { break: 0.25 } },
    { name: "deep", weight: 1.2, bars: { groove: 1.5, peak: 0.6 }, energy: { peak: -0.2, groove: -0.06 } },
    { name: "late-peak", weight: 1, bars: { groove: 0.75, break: 1.25, peak: 1.25 }, energy: { lock: -0.08 } },
    { name: "ascetic", weight: 0.8, bars: { lock: 1.25 }, energy: { lock: -0.1, groove: -0.12, peak: -0.25 } },
  ],
};
export const pickW = (r, rows) => { const tot = rows.reduce((t, x) => t + Math.max(0, x.weight ?? 1), 0); let x = r() * tot; for (const row of rows) if ((x -= Math.max(0, row.weight ?? 1)) < 0) return row; return rows[rows.length - 1]; };
export const drawN = (r, pool, lo, hi) => { const n = Math.max(0, Math.min(pool.length, Math.round(lo + (hi - lo) * r()))), p = [...pool], out = []; while (out.length < n && p.length) out.push(p.splice(Math.floor(r() * p.length), 1)[0]); return out; };

export const SHAPE_LEAN = { "slow-burn": { hold: 1.6 }, deep: { hold: 1.2, offbeat: -1 }, "late-peak": { mutate: 1.5 }, "no-break": { mutate: 1, hits: 1 }, ascetic: { hits: -1.8 }, classic: {} };
export const shapeLean = (name, ch) => { const L = SHAPE_LEAN[name]; if (!L) return 1; const v = { hold: ch?.melody?.hold ?? 1, offbeat: (ch?.melody?.offbeat ?? 0.5) * 2, hits: ch?.melody?.hits ?? 1, mutate: ch?.rhythm?.mutate ?? 1 }; let w = 1; for (const k in L) w *= Math.pow(Math.max(0.2, v[k]), L[k]); return Math.max(0.15, Math.min(4, w)); };
export function withTrack(g, cycle) {
  const T = merge(TRACK, g.track ?? {});
  if (!T.on) return g;
  const r = rng(g.seed, "track", g.mood ?? "", cycle), sp = Math.max(0, T.spread ?? 1);
  const styleRows = Object.entries(T.styles ?? {}).map(([name, row]) => ({ ...row, name, weight: T.style_weights?.[name] ?? row.weight ?? 0 })).filter((x) => x.weight > 0);
  const style = styleRows.length ? pickW(r, styleRows) : null, inStyle = style ? merge(g, style.set ?? {}) : g;
  const out = { ...inStyle }, info = { style: style?.name ?? null };
  g = inStyle;
  if (style) {
    out.bpm = Math.min(T.bpm_max ?? 999, Math.round(style.bpm[0] + (style.bpm[1] - style.bpm[0]) * r() + Math.max(-4, Math.min(4, (g.bpm ?? 132) - (T.bpm_ref ?? 132)))));
    const F = { ...(g.rhythm?.feel ?? {}) }; for (const id of ["snare", "rim"]) F[id] = { ...(F[id] ?? {}), nu: style.snare_ms };
    const pin = g.rhythm?.kick_contours_pin, KC = g.rhythm?.kick_contours ?? {};
    out.rhythm = { ...g.rhythm, feel: F, ...(pin && KC[pin] ? { kick_contours: { [pin]: KC[pin] } } : {}) }; g = { ...g, rhythm: out.rhythm };
    out.axes = { ...(g.axes ?? {}) }; for (const k in style.axes ?? {}) out.axes[k] = c01(style.axes[k] + (typeof g.axes?.[k] === "number" ? (g.axes[k] - 0.5) * 2 : 0)); g = { ...g, axes: out.axes };
  } else out.bpm = Math.min(T.bpm_max ?? 999, Math.round((g.bpm ?? 132) + (T.bpm[0] + (T.bpm[1] - T.bpm[0]) * r()) * sp));
  info.bpm = out.bpm;
  const semis = (T.root_semitones ?? [0]).filter((st) => { const hz = (g.root_hz ?? 43.65) * Math.pow(2, st / 12); return hz >= T.sub_hz[0] && hz <= T.sub_hz[1]; });

  const hzPc = (pc) => 55 * Math.pow(2, (pc - 9) / 12), pcOf = (hz) => ((Math.round(12 * Math.log2(hz / 55)) + 9) % 12 + 12) % 12;
  const rawPick = r(), walkPc = () => { const KW = T.key_walk ?? {}, good = KW.intervals ?? [0, 3, 4, 5, 7, 8, 9], pool = [...Array(12).keys()].filter((pc) => hzPc(pc) >= T.sub_hz[0] - 0.01 && hzPc(pc) <= T.sub_hz[1] + 0.01); const key=JSON.stringify([g.seed,good,pool,KW.stay]); if(key!==walkKey){walkKey=key;walkKeys=[pcOf(43.65)]} if(cycle<walkKeys.length)return walkKeys[cycle]; let k=walkKeys[walkKeys.length-1], k0=walkKeys[walkKeys.length-2]??null; for (let c = walkKeys.length; c <= cycle; c++) { const w = rng(g.seed, "key-walk", c)(), ok = pool.filter((x) => good.includes(((x - k) % 12 + 12) % 12) && (x !== k || w < (KW.stay ?? 0.2))), fresh = ok.filter((x) => x !== k0), from = fresh.length ? fresh : ok.length ? ok : pool; k0 = k; k = from[Math.floor(rng(g.seed, "key-walk-pick", c)() * from.length)]; walkKeys.push(k); } return k; };
  const walk = sp > 0 && semis.length && (T.key_walk?.on ?? 1), pc = walk ? walkPc() : null;
  const st = walk ? 12 * Math.log2(hzPc(pc) / (g.root_hz ?? 43.65)) : sp > 0 && semis.length ? semis[Math.floor(rawPick * semis.length)] : 0, ratio = Math.pow(2, st / 12);
  out.root_hz = r2((g.root_hz ?? 43.65) * ratio); info.key = walk ? pc : st;
  const kp = g.rhythm?.patch?.kick;
  if (kp && st) out.rhythm = { ...g.rhythm, patch: { ...g.rhythm.patch, kick: { ...kp, ...(kp.tune != null ? { tune: r2(kp.tune * ratio) } : {}), ...(kp.root_hz != null ? { root_hz: r2(kp.root_hz * ratio) } : {}) } } };
  const sc = style?.scales?.length ? { name: style.scales[Math.floor(r() * style.scales.length)] } : pickW(r, T.scales ?? [{ name: "own" }]); const steps = sc.steps ?? SCALES[sc.name]; if (steps && sp > 0) out.scale = steps; info.scale = sc.name;
  const ax = { ...(g.axes ?? {}) }; for (const k in T.axes ?? {}) ax[k] = r3(c01((ax[k] ?? 0.5) + (r() * 2 - 1) * T.axes[k] * sp * (style ? T.style_spread ?? 0.5 : 1)));
  if (typeof ax.harmony === "number" && (T.harmony_poles ?? 1)) { const h = ax.harmony; ax.harmony = r3((h < 0.45 ? h * 0.4 : h > 0.58 ? Math.min(1, 0.82 + (h - 0.58) * 0.6) : h)); }
  if (typeof ax.pulse === "number" && (T.pulse_poles ?? 1)) { const q = ax.pulse; ax.pulse = r3((q < 0.58 ? r3(q * 0.4) : q > 0.85 ? 1 : q)); }
  if (typeof ax.material === "number" && (T.material_poles ?? 1)) { const q = ax.material; ax.material_pal = q; ax.material = r3((q < 0.42 ? q * 0.35 : q > 0.58 ? Math.min(1, 0.85 + (q - 0.58) * 0.5) : q)); }
  if (typeof ax.density === "number" && (T.density_poles ?? 1)) { const d = ax.density; ax.density = r3((d < 0.45 ? d * 0.25 : d > 0.55 ? Math.min(1, 0.9 + (d - 0.55) * 0.3) : d)); }
  if (typeof ax.weather === "number" && (T.space_poles ?? 1)) { const q = ax.weather; ax.weather = r3((q < 0.45 ? q * 0.3 : q > 0.6 ? Math.min(1, 0.84 + (q - 0.6) * 0.5) : q)); }
  out.axes = ax;
  const rolePool = Object.keys(T.roles ?? {}), lead = (style?.roles ?? []).filter((x) => rolePool.includes(x)), nRoles = Math.max(1, Math.min(rolePool.length, Math.round((T.body?.[0] ?? 1) + ((T.body?.[1] ?? 3) - (T.body?.[0] ?? 1)) * r())));
  const roles = [...lead.slice(0, nRoles), ...drawN(r, rolePool.filter((x) => !lead.includes(x)), Math.max(0, nRoles - lead.length), Math.max(0, nRoles - lead.length))], body = [];
  for (const role of roles) { const ids = T.roles[role] ?? []; if (!ids.length) continue; const both = r() < (T.both_odds ?? 0), k = Math.floor(r() * ids.length); body.push(...(both ? ids : [ids[k]])); if (role === "hook" && r() < (style?.answer_odds ?? T.answer_odds ?? 0)) body.push(...(T.answer ?? [])); }
  const edge = drawN(r, T.edge_pool ?? [], T.edge?.[0] ?? 1, T.edge?.[1] ?? 2), own = new Set([...body, ...edge]);
  const M = { ...(out.melody ?? {}) }, P = { ...(M.parts ?? {}) };
  for (const id of [...(T.body_pool ?? []), ...(T.edge_pool ?? [])]) { const o = own.has(id) ? Math.max(T.own_odds ?? 0, id === "bed" ? M.bed?.odds ?? 0.7 : P[id]?.odds ?? 0) : 0; if (id === "bed") M.bed = { ...(M.bed ?? {}), odds: o }; else if (P[id]) P[id] = { ...P[id], odds: o }; }

  const PAL = T.palette === 0 ? null : PALETTE, wander = T.palette_wander ?? 1, mat = c01(ax.material_pal ?? ax.material ?? 0.5), sounds = {};

  const BJ = T.breed_jitter ?? 0.18, br = rng(g.seed, "breed", g.mood ?? "", cycle);
  const breed = (a, b) => { if (!b || a === b) b = a; const t = br(), lead = t < 0.5 ? a : b, o = {};
    const blend = (x, y) => { if (typeof x === "number" && typeof y === "number") { const v = x + (y - x) * br(), j = 1 + (br() * 2 - 1) * BJ; return Math.round(v * (Number.isInteger(x) && Number.isInteger(y) && Math.abs(x) <= 12 && x === y ? 1 : j) * 1e4) / 1e4; }
      if (isObj(x) && isObj(y)) { const q = {}; for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) q[k] = blend(x[k] ?? y[k], y[k] ?? x[k]); return q; } return lead === a ? x : y; };
    for (const k of new Set([...Object.keys(a.patch ?? {}), ...Object.keys(b.patch ?? {})])) { const x = a.patch?.[k], y = b.patch?.[k];
      o[k] = /wave|mode|semi|shape/.test(k) ? (lead.patch?.[k] ?? x ?? y) : blend(x ?? y, y ?? x); }
    return { name: a === b ? a.name : a.name + "×" + b.name, gain: Math.round(((a.gain ?? 1) + ((b.gain ?? 1) - (a.gain ?? 1)) * t) * 1e3) / 1e3, patch: o }; };
  const pick1 = (rowsP) => { const n = rowsP.length; return rowsP[Math.max(0, Math.min(n - 1, Math.round(mat * (n - 1) + (r() * 2 - 1) * wander)))]; };
  const near = (rowsP) => { const a = pick1(rowsP); if (T.breed === 0 || rowsP.length < 2) return a; return breed(a, rowsP[Math.floor(br() * rowsP.length)]); };
  if (PAL) {
    for (const id of own) { const rowsP = PAL.parts?.[id]; if (!rowsP?.length || !P[id]) continue; const v = near(rowsP); P[id] = { ...P[id], gain: r3((P[id].gain ?? 0.3) * (v.gain ?? 1)), patch: { ...(P[id].patch ?? {}), ...v.patch } }; sounds[id] = v.name; }

    if (!own.has("bubble") && P.bubble && PAL.parts?.bubble?.length) { const rowsP = PAL.parts.bubble, v = rowsP[Math.round(mat * (rowsP.length - 1))]; P.bubble = { ...P.bubble, gain: r3((P.bubble.gain ?? 0.29) * (v.gain ?? 1)), patch: { ...(P.bubble.patch ?? {}), ...v.patch } }; sounds.bubble = v.name; }
    if (PAL.bass?.length) { const v = near(PAL.bass); out.bass = { ...(out.bass ?? {}), gain: r3((out.bass?.gain ?? 0.33) * Math.min(1.6, v.gain ?? 1)), patch_extra: { ...(out.bass?.patch_extra ?? {}), ...v.patch } }; sounds.bass = v.name; }
  }

  { const LB = M.lead_band ?? [500, 2000], L = M.lead_id && P[M.lead_id];
    if (Array.isArray(LB) && L) { const [lo, hi] = LB, pt = { ...(L.patch ?? {}) }, cl = Math.max(L.cutoff_low ?? 0, lo * 3.6);
      pt.hpf = Math.round(Math.min(pt.hpf ?? lo, lo * 0.6)); pt.post_lpf = Math.round(Math.max(hi * 1.5, Math.min(pt.post_lpf ?? hi * 2, hi * 2.5)));
      P[M.lead_id] = { ...L, patch: pt, cutoff_low: Math.round(cl), cutoff_high: Math.round(Math.max(L.cutoff_high ?? 0, cl * 1.6)) }; } }

  if (T.motif !== 0) { const ch = g.character?.melody ?? {}, lean = [...new Set((ch.lean ?? [0, 4, 6]).filter((d) => typeof d === "number").map((d) => Math.max(0, Math.min(7, Math.round(d)))))], len = Math.max(3, Math.min(6, Math.round(3 + 2 * (ch.hits ?? 1) * r()))), mot = [0];
    for (let i = 1; i < len; i++) { const leap = r() < (ch.leap ?? 0.5) / ((ch.leap ?? 0.5) + (ch.step ?? 0.5)), prev = mot[i - 1];
      let d = leap ? lean[Math.floor(r() * lean.length)] ?? 4 : Math.max(0, Math.min(7, prev + (r() < 0.5 ? -1 : 1))); if (d === prev && i > 1 && mot[i - 2] === prev) d = (prev + 2) % 7; mot.push(d); }
    const jobs = M.jobs ?? {}, shift = r() < 0.5 ? 3 : 4; let rot = 1;
    for (const id of Object.keys(P)) { if (!own.has(id) || !Array.isArray(P[id]?.cell_degrees) || id === "bubble") continue;
      const job = jobs[id]?.job, cd = id === M.lead_id ? mot : job === "answer" ? mot.map((d) => (d + shift) % 7) : mot.map((_, i) => mot[(i + rot++) % mot.length]);
      P[id] = { ...P[id], cell_degrees: cd, cell_size: Math.min(P[id].cell_size ?? 2, cd.length), ...(id === M.lead_id || job === "answer" ? { motif: cd } : {}) }; }
    info.motif = mot; }

  if (T.groove_draw !== 0) { const GR = { straight: [1, 0.3, 0.7, 0.3], offbeat: [0.3, 0.4, 1, 0.4], tresillo: [1, 0.2, 0.2, 1, 0.2, 0.2, 1, 0.2], push: [0.6, 0.2, 0.5, 1], dub: [1, 0.1, 0.1, 0.1, 0.2, 0.1, 0.9, 0.1] }, keys = Object.keys(GR), out2 = {};
    for (const id of Object.keys(P)) { if (!own.has(id) || !P[id] || P[id].cycle_steps > 32) continue; const rg = rng(g.seed, "song-groove", g.mood ?? "", cycle, id), k = keys[Math.floor(rg() * keys.length)];
      P[id] = { ...P[id], hits: r2(Math.max(1, (P[id].hits ?? 4) * (0.75 + 0.55 * rg()))), euclid: r2(Math.max(0, Math.min(1, (P[id].euclid ?? 0.5) + (rg() - 0.5) * 0.5))), step_weight: GR[k] }; out2[id] = k; }
    info.grooves = out2; }
  out.melody = { ...M, parts: P }; info.voices = [...own];
  const R0 = out.rhythm ?? {}, D = { ...(R0.drums ?? {}) }, rest = [];

  const hl = Math.max(0.25, Math.min(4, g.character?.rhythm?.hands ?? 1)), hp = pickW(r, (T.hand_pick ?? [{ name: "none" }]).map((x) => ({ ...x, weight: (x.weight ?? 1) * (x.name === "none" ? 1 / hl : hl) }))), fam = hp.family ?? hp.name, famIds = T.hands?.[fam] ?? [], keepIds = hp.keep ? drawN(r, famIds, hp.keep, hp.keep) : famIds;
  for (const ids of Object.values(T.hands ?? {})) for (const id of ids) if (!keepIds.includes(id)) rest.push(id);
  for (const id of keepIds) D[id] = { ...(D[id] ?? R0.drums?.[id] ?? {}), ...(hp.talk ? {} : T.hand_solo ?? {}) };
  const percPool = [...(T.lane_pool ?? []).filter((id) => D[id]?.energy_in !== 9), ...keepIds], nPerc = Math.max(0, Math.min(percPool.length, Math.round((T.perc?.[0] ?? 1) + ((T.perc?.[1] ?? 3) - (T.perc?.[0] ?? 1)) * r()))), ownPerc = [];
  for (const id of keepIds.slice(0, hp.talk ? keepIds.length : 1)) ownPerc.push(id);
  const bag = percPool.filter((id) => !ownPerc.includes(id)).map((id) => ({ id, weight: T.perc_weights?.[id] ?? 1 }));
  while (ownPerc.length < nPerc && bag.length) { const pk = pickW(r, bag); ownPerc.push(pk.id); bag.splice(bag.indexOf(pk), 1); }
  for (const id of percPool) if (!ownPerc.includes(id)) rest.push(id);
  if (T.shaker_ring && D.shaker?.ring) D.shaker = { ...D.shaker, ring: [D.shaker.ring[0], D.shaker.ring[1], T.shaker_ring[0], T.shaker_ring[1]] };

  const BB = T.backbone ?? {};
  if (BB.id && r() < (BB.odds ?? 0)) { if (!ownPerc.includes(BB.id)) ownPerc.push(BB.id); const i = rest.indexOf(BB.id); if (i >= 0) rest.splice(i, 1);
    if (!(style?.set?.rhythm?.drums?.[BB.id]?.steps)) D[BB.id] = { ...(D[BB.id] ?? R0.drums?.[BB.id] ?? {}), ...(BB.drum ?? {}) }; info.backbone = BB.id; }
  info.perc = ownPerc;
  info.hands = hp.name;
  for (const id of rest) D[id] = { ...(D[id] ?? {}), energy_in: 9 };
  const KP = { ...(R0.patch ?? {}) };
  if (PAL) {
    if (PAL.kick?.length) { const v = near(PAL.kick), keep = {}; for (const k of ["tune", "root_hz"]) if (KP.kick?.[k] != null) keep[k] = KP.kick[k]; KP.kick = { ...(KP.kick ?? {}), ...v.patch, ...keep }; sounds.kick = v.name; }
    if (KP.kick && typeof KP.kick.click === "number") KP.kick.click = Math.min(KP.kick.click, T.kick_click_max ?? 0.2);
    if (PAL.tops?.length) { const v = near(PAL.tops); for (const id in v.patch ?? {}) { KP[id] = { ...(KP[id] ?? {}), ...v.patch[id] }; const gn = typeof v.gain === "object" ? v.gain[id] : null; if (gn && D[id]?.energy_in !== 9) D[id] = { ...(D[id] ?? {}), level: r2((D[id]?.level ?? R0.drums?.[id]?.level ?? 1) * gn) }; } sounds.tops = v.name; }
  }
  info.sounds = sounds;

  const TOPS = T.tops?.[info.style];
  if (TOPS) for (const [id, row] of Object.entries(TOPS)) if (D[id] && D[id].energy_in !== 9) D[id] = { ...D[id], ...row };
  info.tops = TOPS ? info.style : null;
  out.rhythm = { ...R0, drums: D, patch: KP }; info.rest = rest;
  const sh = pickW(r, (T.shapes ?? [{ name: "classic" }]).map((x) => ({ ...x, weight: (x.weight ?? 1) * shapeLean(x.name, g.character) }))); info.shape = sh.name;
  out.arc = (g.arc ?? BASE.arc).map((a) => ({ ...a, bars: a.bars * (sh.bars?.[a.name] ?? 1), energy: Math.max(0.1, Math.min(1, a.energy + (sh.energy?.[a.name] ?? 0) * sp)) }));
  if (out.mood === "nervasystem" || g.mood === "nervasystem" || info.style === "goa") { const RS = out.rhythm.sections ?? R0.sections ?? {}; out.rhythm = { ...out.rhythm, sections: { ...RS, break: { ...(RS.break ?? {}), drop_span: [0, 0] } }, drums: { ...out.rhythm.drums, kick: { ...(out.rhythm.drums?.kick ?? {}), energy_in: 0 } } }; }
  { const rh = rng(g.seed, "habit", g.mood ?? "", cycle), A = out.axes ?? {}, en = c01(((A.density ?? 0.5) + (A.pulse ?? 0.5)) / 2), reg = c01(((out.root_hz ?? 43.65) - T.sub_hz[0]) / Math.max(1, T.sub_hz[1] - T.sub_hz[0])), one = (a) => a[Math.floor(rh() * a.length)];
    const VO = ["close", "spread", "drop2", "shell", "open"], vw = [0.5 + en, 0.3 + (1 - en), 0.7, 0.2 + en, 0.2 + (1 - en)]; let x = rh() * vw.reduce((a, b) => a + b, 0), vo = VO[0]; for (let i = 0; i < VO.length; i++) if ((x -= vw[i]) < 0) { vo = VO[i]; break; }
    info.habit = { energy: r2(en), register: r2(reg), voicing: vo, inv: Math.floor(rh() * 3), oct: reg > 0.66 ? -12 : reg < 0.33 ? 12 : 0, comp: [Math.floor(rh() * 7), Math.floor(rh() * 7)],
      hat_answer: one(en > 0.5 ? [7, 11, 13, 15] : [3, 5, 9, 13]), hat_pick: one([13, 15, 14, 10]), ghost: one([14, 15, 11, 13, 7]), lift: one([10, 6, 14, 2]), every: en > 0.6 ? 4 : rh() < 0.5 ? 8 : 4,
      fill_len: r2((0.5 + en)), fill_end: one(en > 0.5 ? [15, 14, 15, 11] : [11, 14, 7, 15]), fill_odds: r2((0.35 + 0.6 * en)), dset: Math.floor(rh() * 8) }; }
  signature(out,info,style,cycle,T);
  out.track_info = info;
  return out;
}

export function applyAxes(g) {
  const ax = g.axes ?? {}, out = { ...g };
  if (typeof ax.density === "number") {
    const d = c01(ax.density);
    out.voices = Math.max(1, Math.min(6, Math.round((g.voices ?? 3) * (0.33 + 1.34 * d))));
    out.rhythm = { ...g.rhythm, density: (g.rhythm?.density ?? 1) * (0.35 + 1.3 * d), ghost: (g.rhythm?.ghost ?? 1) * 2.4 * d };
    out.melody = { ...g.melody, space: (g.melody?.space ?? 1) * (1.45 - 0.9 * d) };
  }

  if (typeof ax.weather === "number") {
    const w = c01(ax.weather), M = out.melody ?? {}, Rh = out.rhythm ?? {};
    out.melody = { ...M, space: (M.space ?? 1) * 2 * w, feedback: (M.feedback ?? 1) * (0.5 + w), reverb: Math.max(M.reverb ?? 0, Math.max(0, w - 0.5) * 0.8) };
    out.rhythm = { ...Rh, dub_amount: (Rh.dub_amount ?? 1) * 2 * w, dub_feedback_max: Math.min(0.95, (Rh.dub_feedback_max ?? 0.9) * (0.7 + 0.6 * w)) };
  }

  if (typeof ax.mutate === "number") {
    const m = c01(ax.mutate);
    out.variety = (g.variety ?? 0.5) * 2 * m;
    out.mutate_bars = Math.max(4, Math.min(256, Math.round((g.mutate_bars ?? 16) * Math.pow(2, 4 - 8 * m))));
  }
  if (ax.seed !== undefined) out.seed = ax.seed;
  const k = c01, cl = c01;

  if (typeof ax.pulse === "number") {
    const p = k(ax.pulse), R = out.rhythm ?? {}, kick = R.drums?.kick ?? {};

    { const SWG = out.swing_draw ?? { odds: 0.05, straight: 0.03, swung: [0.12, 0.2] }, rs = rng(out.seed, "swing-draw", out.mood ?? "", out.track_info?.cycle ?? ax.seed ?? 0)(), u = (rs * 997) % 1;
      out.swing = rs < SWG.odds ? r3((SWG.swung[0] + (SWG.swung[1] - SWG.swung[0]) * u * (1.3 - 0.6 * p))) : r3(SWG.straight * (1.4 - 0.8 * p));
      out.swung = rs < SWG.odds; }
    const steps = p < 0.4 ? [0] : kick.steps;
    out.rhythm = { ...R, ...(p < 0.4 ? { kick_contours_pin: "knock" } : {}), hm_scale: r2((p < 0.3 ? 1 + (0.3 - p) * 8 : p > 0.9 ? 0.25 : 1)), drums: { ...R.drums, kick: { ...kick, steps, accents: steps } } };
  }

  if (typeof ax.lowend === "number") {
    const l = k(ax.lowend), B = out.bass ?? {};
    out.bass = { ...B, notes_per_bar: (B.notes_per_bar ?? 4) * (0.4 + 1.2 * l), roll: (B.roll ?? 0.12) * 2 * l, ghost: (B.ghost ?? 0.12) * 2 * l, hold: Math.max(B.hold ?? 0, (0.5 - l) * 1.2) };
  }

  if (typeof ax.material === "number") {
    const m = k(ax.material), R = out.rhythm ?? {}, P = { ...(R.patch ?? {}) };
    for (const id of ["hat", "ride", "shaker", "clap", "ohat", "rim"]) P[id] = { ...(P[id] ?? {}), tone: cl((P[id]?.tone ?? 0.4) + (m - 0.5) * 0.7) };
    out.rhythm = { ...R, patch: P };
    out.melody = { ...out.melody, brightness: (out.melody?.brightness ?? 1) * (0.7 + 0.6 * m) };
  }

  if (typeof ax.harmony === "number") {
    const h = k(ax.harmony), H = out.harmony ?? {};
    out.harmony = { ...H, move: (H.move ?? 0.45) * 2 * h };
    out.bass = { ...out.bass, colour: (out.bass?.colour ?? 0.1) * 2 * h };
    if (h >= 0.8 || h <= 0.1) out.melody = { ...(out.melody ?? {}), bed: { ...(out.melody?.bed ?? {}), odds: h >= 0.8 ? 1 : 0, ...(h >= 0.8 ? { level: r3((out.melody?.bed?.level ?? 0.45) * 2.8) } : {}) } };
  }
  return out;
}

export const FORMS = {
  classic: { mid: ["lock", "groove", "break", "peak"], w: () => 1 },
  "return": { mid: ["groove", "break", "groove", "peak"], w: (d, p, wx) => 0.5 + 0.7 * wx },
  "twin-peak": { mid: ["lock", "peak", "break", "peak"], w: (d, p) => 0.25 + 0.9 * d * p, lift: [0, -0.1, 0, 0.05], scale: [1, 0.6, 1, 0.75] },
  "dub-out": { mid: ["lock", "groove", "peak", "break"], w: (d, p, wx) => 0.25 + 0.8 * wx * (1 - d) },
  "early-break": { mid: ["lock", "break", "groove", "peak"], w: (d, p) => 0.35 + 0.45 * (1 - p) },
};
const setForms = { C:'classic', R:'return', T:'twin-peak', D:'dub-out', E:'early-break' };
const setOrder = "CTRERERCTCDRCRCRCEDRDRDECDECTCRCERCTERECRTDRCECERECTDECTDCER";
function formOf(g, cycle, raw) {
  const F = g.forms ?? FORMS, ok = raw.length === 6 && raw[0].name === "intro" && raw[5].name === "outro";
  if (!ok || g.form === "off") return raw;
  const A = g.axes ?? {}, d = c01(A.density ?? 0.5), p = c01(A.pulse ?? 0.5), wx = c01(A.weather ?? 0.5), by = Object.fromEntries(raw.map((a) => [a.name, a]));
  const keys = Object.keys(F).filter((k) => F[k].mid.every((n) => by[n])), ws = keys.map((k) => Math.max(0, typeof F[k].w === "function" ? F[k].w(d, p, wx) : +F[k].w || 0)), tot = ws.reduce((a, b) => a + b, 0);
  let x = rng(g.seed, "form", cycle)() * tot, key = g.form && F[g.form] ? g.form : keys[keys.length - 1]; if (!(g.form && F[g.form])) for (let i = 0; i < keys.length; i++) { x -= ws[i]; if (x <= 0) { key = keys[i]; break; } }
  if (!g.forms && !g.form && keys.length===5) key=setForms[setOrder[((cycle%60)+60)%60]];
  const f = F[key], mid = f.mid.map((n, i) => ({ ...by[n], bars: Math.max(8, Math.round((by[n].bars * (f.scale?.[i] ?? 1)) / 8) * 8), energy: c01(by[n].energy + (f.lift?.[i] ?? 0)), form: key }));
  return [{ ...by.intro, form: key }, ...mid, { ...by.outro, form: key }];
}
const doors = [58, 52, 34, 50, 40, 34, 56, 50, 60, 36, 48, 54, 32, 56, 36, 52, 32, 48, 38, 52, 40, 32, 46, 34, 48, 56, 34, 44, 50, 48, 54, 40, 52, 40, 46, 58, 40, 34, 42, 48, 56, 44, 50, 58, 44, 58, 36, 60, 32, 42, 36, 48, 60, 52, 46, 60, 38, 52, 60, 36];
const verses = [73, 48, 34, 35, 22, 58, 43, 47, 52, 37, 61, 20, 33, 62, 46, 41, 74, 23, 75, 59, 70, 49, 24, 57, 39, 66, 32, 51, 69, 55, 36, 64, 63, 67, 68, 40, 44, 29, 27, 31, 21, 50, 38, 17, 72, 25, 65, 16, 54, 30, 53, 19, 42, 56, 71, 18, 26, 28, 45, 60];
export function arcOf(g,cycle){
  const arc=fitArc(g,cycle);
  if(arc[0]?.name!=='intro'||arc.length!==6)return arc;
  const bars=doors[((cycle%doors.length)+doors.length)%doors.length];
  let delta=bars-arc[0].bars;
  const body=arc.filter(a=>['lock','groove','peak','outro'].includes(a.name));
  while(delta>0){
    const take=body.filter(a=>a.bars>=(a.name==='outro'?40:48)).sort((a,b)=>b.bars-a.bars)[0];
    if(!take)break;
    const cut=Math.min(8,delta);take.bars-=cut;delta-=cut;
  }
  if(delta<0&&body.length)body[body.length-1].bars-=delta;
  arc[0]={...arc[0],bars};
  const pause=arc.find(a=>a.name==='break');
  if(pause && body.length){
    const count=5+((cycle*23+25)%60+60)%60;
    let borrow=count-pause.bars;
    while(borrow>0){
      const room=a=>a.bars-(a.name==='outro'?32:a.name==='lock'?16:24);
      const from=body.slice().sort((a,b)=>room(b)-room(a))[0];
      const cut=Math.min(8,borrow,room(from));
      if(cut<=0)break;
      from.bars-=cut;borrow-=cut;
    }
    if(borrow<0) (body.find(a=>a.name==='groove')??body[0]).bars-=borrow;
    pause.bars=count;
  }
  const verse=arc[1], chorus=arc[2]?.name==='break'?arc[3]:arc[2];
  if(['lock','groove'].includes(verse.name)&&['groove','peak'].includes(chorus.name)){
    const goal=verses[((cycle%60)+60)%60], shift=goal-verse.bars;
    verse.bars=goal;
    let left=shift;
    for(const part of [chorus,...body.filter(a=>a!==verse&&a!==chorus)]){
      const move=Math.min(left,Math.max(0,part.bars-(part.name==='outro'?32:20)));
      part.bars-=move;left-=move;
      if(!left)break;
    }
    verse.bars-=left;
  }
  return arc;
}
function fitArc(g, cycle) {
  const m = Array.isArray(g.arc_minutes) ? g.arc_minutes : null, nb = Array.isArray(g.arc_bars) ? g.arc_bars : null, raw = formOf(g, cycle, g.arc ?? BASE.arc);
  if (!nb && (!m || !(m[1] > 0))) { const TL = g.track_bars ?? [210, 290];
    return fitTotal(raw.map((a) => (a.name === "break" && g.track_info?.style === "zenonesque" ? { ...a, bars: g.dub_break_bars ?? 32 } : { ...a, bars: Math.max(a.bars, IO_FLOOR(g)[a.name] ?? 0) })), Math.ceil(TL[0] / 8) * 8, Math.floor(TL[1] / 8) * 8, IO_FLOOR(g)); }
  const L = nb ?? m, lo = Math.max(1, Math.min(L[0], L[1])), hi = Math.max(lo, L[1]), u = lo + (hi - lo) * rng(g.seed, "length", cycle)();
  const want = nb ? u : (u * (g.bpm || 132)) / 4, have = raw.reduce((t, a) => t + a.bars, 0), f = want / Math.max(1, have);
  const dub = g.track_info?.style === "zenonesque" ? (g.dub_break_bars ?? 32) : 0;
  const span = g.arc_stretch ?? 0, rs = rng(g.seed, "stretch", cycle), jit = raw.map((a) => { const j = span > 0 ? Math.exp((rs() * 2 - 1) * span) : 1; return a.name === "break" ? 1 : j; });
  const kf = raw.reduce((t, a) => t + a.bars, 0) / Math.max(1, raw.reduce((t, a, i) => t + a.bars * jit[i], 0)), floor = { ...(span > 0 ? { groove: 16, peak: 16 } : {}), ...IO_FLOOR(g) };
  const out = raw.map((a, i) => ({ ...a, bars: a.name === "break" && dub ? dub : Math.max(floor[a.name] ?? 8, Math.round((a.bars * f * jit[i] * kf) / 8) * 8) }));
  const TL = g.track_bars ?? [210, 290];
  return nb ? fitTotal(out, Math.ceil(Math.max(lo, TL[0]) / 8) * 8, Math.floor(Math.min(Math.max(hi, TL[0]), TL[1]) / 8) * 8, floor) : fitTotal(out, Math.ceil(TL[0] / 8) * 8, Math.floor(TL[1] / 8) * 8, floor);
}

const IO_FLOOR = (g) => { const f = Math.max(8, Math.round((g.io_bars ?? 32) / 8) * 8); return { intro: f, outro: f }; };
const fitTotal = (arc, lo, hi, floor) => {
  const sum = () => arc.reduce((t, a) => t + a.bars, 0), body = arc.filter((a) => a.name !== "break");
  for (let n = 0; sum() < lo && n < 64; n++) body.reduce((x, y) => (y.bars < x.bars ? y : x)).bars += 8;
  for (let n = 0; sum() > hi && n < 64; n++) { const c = body.filter((a) => a.bars - 8 >= (floor[a.name] ?? 8)); if (!c.length) break; c.reduce((x, y) => (y.bars > x.bars ? y : x)).bars -= 8; }
  return arc;
};

export const TAKES = { on: 1, skip: ["peak", "intro"], step: 1 };
function takeOf(g, name, cycle, k) {
  const T = { ...TAKES, ...(g.takes ?? {}) }, info = g.track_info ?? {}, P = g.melody?.parts ?? {};
  if (!T.on || (T.skip ?? []).includes(name)) return null;
  const ids = (info.voices ?? []).filter((id) => PALETTE.parts?.[id]?.length > 1 && P[id] && info.sounds?.[id] && id !== g.melody?.lead_id);
  if (!ids.length) return null;
  const r = rng(g.seed, "take", g.mood ?? "", cycle, k), prev = k > 0 ? ids[Math.floor(rng(g.seed, "take", g.mood ?? "", cycle, k - 1)() * ids.length)] : null;
  let id = ids[Math.floor(r() * ids.length)]; if (id === prev && ids.length > 1) id = ids[(ids.indexOf(id) + 1) % ids.length];
  const rows = PALETTE.parts[id], i0 = rows.findIndex((v) => v.name === info.sounds[id]); if (i0 < 0) return null;
  const dir = r() < 0.5 ? -1 : 1, i1 = i0 + dir * T.step >= 0 && i0 + dir * T.step < rows.length ? i0 + dir * T.step : i0 - dir * T.step, v0 = rows[i0], v1 = rows[i1];
  const part = { ...P[id], gain: r3((P[id].gain ?? 0.3) * (v1.gain ?? 1) / (v0.gain ?? 1)), patch: { ...(P[id].patch ?? {}), ...v1.patch } };
  return { melody: { ...g.melody, parts: { ...P, [id]: part } }, take: { id, from: v0.name, to: v1.name } };
}
export function plan(guide, idx, bar0) {
  const base = settingsAt(guide, bar0), n = base.arc.length, cycle = Math.floor(idx / n), g0 = applyAxes(withTrack(withMood(base, idx, n), Math.floor(idx / n))), own = g0.toward_mood ? applyAxes(withTrack(withMood({ ...base, mood_blend: 0 }, idx, n), Math.floor(idx / n))) : g0, ok = own.rhythm?.patch?.kick, g = { ...g0, arc: arcOf(g0, cycle), own_weather: own.axes?.weather, ...(g0.toward_mood && ok ? { rhythm: { ...g0.rhythm, patch: { ...g0.rhythm?.patch, kick: { ...g0.rhythm?.patch?.kick, ...(ok.tune != null ? { tune: ok.tune } : {}), ...(ok.root_hz != null ? { root_hz: ok.root_hz } : {}) } } } } : {}) }, arc = g.arc, a = arc[((idx % n) + n) % n];
  const r = rng(g.seed, "arc", cycle, idx % n), wob = (r() - 0.5) * 0.3 * g.variety;
  const k = ((idx % n) + n) % n; let at = 0; for (let j = 0; j < k; j++) at += arc[j].bars;
  const tk = takeOf(g, a.name, cycle, k); if (tk) { g.melody = tk.melody; g.track_info = { ...(g.track_info ?? {}), take: tk.take }; }
  return { idx, cycle, at, track: g.track_info ?? null, mood: g.mood ?? null, toward_mood: g.toward_mood ?? null, name: a.name, bars: a.bars, bar0, energy: Math.max(0.05, Math.min(1, (a.energy + wob) * g.energy)), bpm: g.bpm, g };
}

