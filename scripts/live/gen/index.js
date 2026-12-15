import { fourBar } from "./four.js";
import { NAMES, seeded, clamp, r2, c01, tok } from "./seed.js";
const PCN = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }, PCS = ["c", "db", "d", "eb", "e", "f", "gb", "g", "ab", "a", "bb", "b"];
const shiftTok = (t, sh) => { const m = /^([a-g])(#|b(?=-?\d))?(-?\d)(.*)$/.exec(t ?? ""); if (!m) return t; const v = (+m[3] + 1) * 12 + PCN[m[1]] + (m[2] === "#" ? 1 : m[2] ? -1 : 0) + sh; return PCS[((v % 12) + 12) % 12] + (Math.floor(v / 12) - 1) + m[4]; };
const chordShift = (g, ch, from, to) => { if (!ch?.[from] || !ch?.[to]) return 0; const sc = g.scale?.length ? g.scale : [0], L = sc.length, st = (d) => sc[((d % L) + L) % L] + 12 * Math.floor(d / L); let t = (((st(ch[to].degree) - st(ch[from].degree)) % 12) + 12) % 12; if (t > 6) t -= 12; return t; };
const bassTok = (out) => tok(out.bass?.pattern);
import { rhythm, shadow, handFollow, groove } from "./rhythm.js";
import { bass } from "./bass.js";
import { melody, BED_PATCH } from "./melody.js";
import { psy, chordThrows, chordSemis, throwNotes } from "./psy.js";
import { arrange, lateCap, capPass, journey } from "./arrange.js";

import { BASE, merge, hash, rng, resolve, morphAt, settingsAt, moodAt, SCALES, STYLES, TRACK, pickW, withTrack, applyAxes, arcOf, plan, songHarmony, sectionChords } from "./plan.js";
export { BASE, merge, hash, rng, resolve, morphAt, settingsAt, moodAt, SCALES, STYLES, TRACK, withTrack, applyAxes, arcOf, plan, songHarmony, sectionChords };
export function centres(g, sec) {
  if (((g.harmony ?? BASE.harmony).song ?? BASE.harmony.song)?.on) return sectionChords(g, sec).centres;
  const H = g.harmony ?? BASE.harmony, bars = Math.max(1, Math.round(sec.bars)), span = Math.max(1, Math.round(H.span_bars ?? 8));
  const row = { ...(H.sections?.default ?? {}), ...(H.sections?.[sec.name] ?? {}) }, stray = g.variety / 0.5;
  const odds = c01((H.move ?? 0) * (row.move ?? 1) * stray), degs = H.degrees ?? [], w = degs.map((_, i) => Math.max(0, H.weights?.[i] ?? 1));
  const r = rng(g.seed, "harmony", sec.idx), spans = Math.ceil(bars / span), out = [];
  let prev = 0;
  for (let k = 0; k < spans; k++) {
    let c = 0;
    const edge = (k === 0 && H.home_first) || (k === spans - 1 && spans > 1 && H.home_last);
    const u = r(), v = r(), again = r();
    if (!edge && degs.length && u < odds) {
      if (prev && again < (H.repeat ?? 0)) c = prev;
      else { const pool = degs.map((d, i) => (d === prev ? 0 : w[i])), tot = pool.reduce((a, b) => a + b, 0); let x = v * tot; c = degs[degs.length - 1]; for (let i = 0; i < degs.length; i++) { if ((x -= pool[i]) < 0) { c = degs[i]; break; } } }
    }
    prev = c;
    for (let b = k * span; b < Math.min(bars, (k + 1) * span); b++) out.push(Math.round(c));
  }
  return out;
}

function kickBreath(g, sec, kick, pattern, KB) {
  const n = g.steps || 16, bt = pattern.trim().split(/\s+/), en = c01(sec.energy ?? 0.5), log = [];
  const odds = KB.odds[0] + (KB.odds[1] - KB.odds[0]) * en;
  for (let b = 0; b < kick.length; b++) {
    const row = kick[b]?.split(" "); if (!row || row.length !== n) continue;
    const hits = row.filter((t) => /[xXo]/.test(t)).length; if (hits < 3) continue;
    const q = b % 4, half = (b >> 2) % 2, on = (s) => /^[a-g]/.test(bt[b * n + s] ?? ""), rest = (s) => (bt[b * n + s] ?? ".") === ".";
    const free = (s) => rest(s) && !on(Math.max(0, s - 1)) && row[s] === ".";
    const r = rng(g.seed, "kick-breath", sec.cycle ?? 0, q, half, Math.floor(b / 8) % 3);
    const want = q === 3 ? odds : q === 1 ? odds * KB.mid * en : 0;
    if (!want || r() >= want) continue;
    let dens = 0; for (let s = 0; s < n; s++) if (on(s)) dens++;
    const busy = Math.min(1, dens / 6), opts = [];
    if (/[xX]/.test(row[12]) && (on(12) || on(13))) opts.push(["give", (1 - en) * 0.6 + busy, () => { row[12] = "."; }]);
    if (/[xX]/.test(row[8]) && on(8) && en < 0.6) opts.push(["give3", (0.6 - en) + busy * 0.5, () => { row[8] = "."; }]);
    for (const s of [15, 14]) if (free(s)) { opts.push(["push" + s, 0.4 + en * 0.6, () => { row[s] = "o"; }]); break; }
    if (en > 0.5) for (const s of [10, 6, 3]) if (free(s) && !on(s + 1)) { opts.push(["skip" + s, (en - 0.4) * (1.2 - busy), () => { row[s] = "o"; }]); break; }
    if (en > 0.5 && /[xX]/.test(row[12]) && free(11)) opts.push(["early", (en - 0.4) * (1 - busy * 0.5), () => { row[11] = row[12]; row[12] = "."; }]);
    if (en > 0.72 && free(14) && rest(13)) opts.push(["double", en - 0.6, () => { row[14] = "x"; }]);
    if (!opts.length) continue;
    const tot = opts.reduce((a, o) => a + Math.max(0, o[1]), 0); let x = r() * tot, pick = opts[0];
    for (const o of opts) { x -= Math.max(0, o[1]); if (x <= 0) { pick = o; break; } }
    pick[2](); kick[b] = row.join(" "); log.push((b + 1) + ":" + pick[0]);
  }
  return log;
}

const OPENING = { on: 1, jitter: 0.125, step: 0.125, max: 0.5,
  modes: {
    "kick-cold": { e: 0.36, k: 0, enter: { kick: 0, hat: 0.25, ohat: 0.5, shaker: 0.375 }, bass: 0.5, mel: 0.5 },
    "bass-first": { e: 0.3, k: 3, enter: { kick: 0.5, hat: 0.375, ohat: 0.625, shaker: 0.5 }, bass: 0, mel: 0.25 },
    "hats-tick": { e: 0.27, k: 6, enter: { kick: 0.5, hat: 0, ohat: 0.375, shaker: 0 }, bass: 0.375, mel: 0.375 },
    "wash-first": { e: 0.22, k: 9, enter: { kick: 0.5, hat: 0.375, ohat: 0.625, shaker: 0.25 }, bass: 0.25, mel: 0 },
    "pulse-build": { e: 0.33, k: 2, enter: { kick: 0.25, hat: 0.125, ohat: 0.375, shaker: 0.25 }, bass: 0.375, mel: 0.5 },
    "drop-in": { e: 0.4, k: 7, enter: { kick: 0, hat: 0, ohat: 0.25, shaker: 0.125 }, bass: 0.125, mel: 0.25 } } };
const pickMode = (g, sec, M, tag, width, leanOf) => {
  const en = sec.energy ?? 0.3, pc = ((Math.round(12 * Math.log2((g.root_hz || 49) / 440)) % 12) + 12) % 12, ro = rng(g.seed, tag, sec.cycle ?? 0, pc);
  const rows = Object.entries(M.modes).map(([name, m]) => ({ name, m, weight: Math.exp(-(((en - m.e) / width) ** 2)) * (1 + 0.7 * Math.cos((2 * Math.PI * (pc - m.k)) / 12)) + 0.02 }));
  const { name, m } = pickW(ro, rows), lean = leanOf(en), q = (x) => Math.max(0, Math.min(M.max, Math.round((x * lean + (ro() - 0.5) * 2 * M.jitter) / M.step) * M.step));
  return { name, m, q, ro };
};
const inSection = (P, at, row) => ({ ...P, sections: { ...(P?.sections ?? {}), [at]: { ...(P?.sections?.[at] ?? {}), ...row } } });
const openWith = (g, sec, OP) => {
  const { name, m, q } = pickMode(g, sec, OP, "opening", 0.07, (en) => 1.25 - en);
  const enter = {}; for (const id in m.enter) enter[id] = q(m.enter[id]);
  const S = (P, row) => inSection(P, "intro", row);
  return { ...g, rhythm: S(g.rhythm, { enter: { ...(g.rhythm?.sections?.intro?.enter ?? {}), ...enter } }), bass: S(g.bass, { enter_share: q(m.bass) }), melody: S(g.melody, { enter_share: q(m.mel) }), opening_pick: { name, enter, bass: q(m.bass), mel: q(m.mel) } };
};
const ENDING = { on: 1, width: 0.035, jitter: 0.125, step: 0.125, max: 0.875,
  modes: {
    "kick-alone": { e: 0.35, k: 0, leave: { kick: 0, hat: 0.5, ohat: 0.625, shaker: 0.5 }, bass: 0.5, mel: 0.625, snare: 2 },
    "bass-last": { e: 0.3, k: 5, leave: { kick: 0.5, hat: 0.375, ohat: 0.5, shaker: 0.375 }, bass: 0, mel: 0.5, snare: 4 },
    "hats-trail": { e: 0.375, k: 8, leave: { kick: 0.625, hat: 0, ohat: 0.25, shaker: 0 }, bass: 0.5, mel: 0.5, snare: 1 },
    "wash-out": { e: 0.28, k: 10, leave: { kick: 0.5, hat: 0.5, ohat: 0.5, shaker: 0.625 }, bass: 0.625, mel: 0, snare: 0 },
    "dub-dissolve": { e: 0.325, k: 3, leave: { kick: 0.25, hat: 0.375, ohat: 0.5, shaker: 0.125 }, bass: 0.375, mel: 0.25, snare: 3 },
    "hard-stop": { e: 0.41, k: 7, leave: { kick: 0.125, hat: 0.125, ohat: 0.125, shaker: 0.125 }, bass: 0.125, mel: 0, snare: 6 } } };
const closeWith = (g, sec, EN) => {
  const { name, m, q, ro } = pickMode(g, sec, EN, "ending", EN.width ?? 0.07, (en) => 0.75 + en);
  const leave = {}; for (const id in m.leave) leave[id] = q(m.leave[id]);
  let bassX = q(m.bass), melX = q(m.mel);
  { const all = [["bass", bassX], ...Object.entries(leave).filter(([k]) => k === "kick" || k === "hat")], lo = all.reduce((b, x) => (x[1] < b[1] ? x : b), all[0]);
    if (lo[1] > (EN.tail ?? 0)) { const to = EN.tail ?? 0; if (lo[0] === "bass") bassX = to; else if (lo[0] === "mel") melX = to; else leave[lo[0]] = to; } }
  const snare = Math.max(0, Math.round(m.snare + (ro() - 0.5) * 2));
  const S = (P, row) => inSection(P, "outro", row);
  return { ...g, rhythm: S(g.rhythm, { leave, drop_span: [0, 0] }), bass: S(g.bass, { exit_share: bassX }), melody: S(g.melody, { exit_share: melX }), ending_pick: { name, leave, bass: bassX, mel: melX, snare } };
};
const leanIn = (g, sec, out, LN) => {
  const n = g.steps || 16, and = Math.max(1, Math.round(n / 8)), en = sec.energy ?? 0.4, rl = rng(g.seed, "lean", sec.cycle ?? 0, sec.idx ?? 0), picks = [];
  const odds0 = LN.base + LN.span * c01((LN.hi - en) / (LN.hi - LN.lo));
  const bt = out.bass?.pattern ? bassTok(out) : null, head = (t) => t && t !== "." && t !== "-" && t !== "_";
  const at = () => (rl() < LN.late * (1 - en) ? 3 * and : and);
  const tr = out.tracks ?? {}, kick = tr.kick ?? [];
  for (const [id, rows] of Object.entries(tr)) { if (LN.skip.includes(id)) continue;
    for (let b = 0; b < rows.length; b++) { const c = rows[b].split(" "); if (!c.some(head) || c.includes("_")) continue;
      const prev = b > 0 ? rows[b - 1].split(" ") : null; if (prev ? prev.some(head) : sec.name !== "intro" && !head(c[0])) continue;
      const first = c.findIndex(head); let odds = odds0;
      if (bt) { const bb = bt.slice(b * n, b * n + n); if (head(bb[0])) odds += LN.with_bass; else if (head(bb[and])) odds += LN.bass_off; }
      if (rl() >= odds) continue; const off = at(b); if (first >= off || !c.slice(off).some(head)) continue;
      for (let j = 0; j < off; j++) c[j] = "."; rows[b] = c.join(" "); picks.push({ id, bar: b, step: off }); } }
  if (bt) { let was = false;
    for (let b = 0; b * n < bt.length; b++) { const bb = bt.slice(b * n, b * n + n), on = bb.some(head);
      if (on && !was) { const first = bb.findIndex(head), k0 = (kick[b % (kick.length || 1)] ?? "").split(" ");
        const odds = odds0 + (head(k0[0]) ? LN.bass_kick : 0), off = at(b);
        if (rl() < odds && first < off && bb.slice(off).some(head)) { let j = b * n; for (; j < b * n + off; j++) bt[j] = "."; while (bt[j] === "-") bt[j++] = ".";
          picks.push({ id: "bass", bar: b, step: off }); } }
      was = on; }
    out.bass.pattern = bt.join(" "); }
  return picks;
};
const staggerIn = (g, sec, out, ST) => {
  const n = g.steps || 16, beat = Math.max(1, Math.round(n / 4)), half = Math.max(1, Math.round(n / 2)), en = sec.energy ?? 0.4, rs = rng(g.seed, "stagger", sec.cycle ?? 0, sec.idx ?? 0), head = (t) => t && t !== "." && t !== "-" && t !== "_";
  const lanes = [], tr = out.tracks ?? {};
  for (const [id, rows] of Object.entries(tr)) if (!ST.skip.includes(id)) lanes.push({ id, bar: (b) => rows[b]?.split(" ") ?? null, put: (b, c) => { rows[b] = c.join(" "); }, bars: rows.length, drum: 1 });
  const flat = (id, o) => { const t = o.pattern.trim().split(/\s+/); lanes.push({ id, t, o, bar: (b) => b * n < t.length ? t.slice(b * n, b * n + n) : null, put: (b, c) => { for (let j = 0; j < n; j++) t[b * n + j] = c[j]; let q = b * n + n; if (c[n - 1] === ".") while (t[q] === "-") t[q++] = "."; }, bars: Math.ceil(t.length / n) }); };
  if (out.bass?.pattern) flat("bass", out.bass); for (const p of out.parts ?? []) if (p.pattern && !ST.skip.includes(p.id)) flat(p.id, p);
  const bars = Math.max(0, ...lanes.map((l) => l.bars)), picks = [];
  for (let b = 0; b < bars; b++) {
    const busy = lanes.filter((l) => b > 0 && (l.bar(b - 1) ?? []).some(head)).length, wave = [];
    for (const l of lanes) { const c = l.bar(b); if (!c || !c.some(head) || c.includes("_")) continue; const prev = b > 0 ? l.bar(b - 1) : null;
      if (prev ? prev.some(head) : sec.name !== "intro") continue; if (c.findIndex(head) >= beat) continue; wave.push(l); }
    if (wave.length < ST.min) continue;
    const off = en >= ST.mid || busy >= ST.busy ? beat : half;
    const order = wave.map((l) => [l, rs()]).sort((a, z) => a[1] - z[1]).map(([l]) => l);
    order.forEach((l, i) => { if (!i || rs() >= ST.odds) return void 0; const at = Math.min(i * off, n - beat), c = l.bar(b);
      if (!c.slice(at).some(head)) return; for (let j = 0; j < at; j++) c[j] = "."; let j = at; while (j < n && c[j] === "-") c[j++] = ".";
      l.put(b, c); picks.push({ id: l.id, bar: b, step: at }); }); }
  for (const l of lanes) if (l.t) l.o.pattern = l.t.join(" ");
  return picks;
};
const BREAK_PHASER_DRIFT_BARS = 2;
const clearUnder = (pattern, kick, n, struck) => {
  const t = pattern.trim().split(/\s+/);
  kick.forEach((bar, bi) => bar.split(" ").forEach((k, j) => { const i = bi * n + j; if (struck(k) && t[i] && t[i] !== "." && t[i] !== "-") { t[i] = "."; let q = i + 1; while (t[q] === "-") t[q++] = "."; } }));
  return t.join(" ");
};
export const PSY_FORMS = {
  classic: { lock: "call", groove: "trade", peak: "trade" },
  "return": { groove: ["call", "reply"], peak: "trade" },
  "twin-peak": { lock: "call", peak: ["call", "trade"] },
  "dub-out": { lock: "call", groove: "dub", peak: "trade", break: "dub" },
  "early-break": { lock: "call", groove: "reply", peak: "trade" },
};
export function section(sec) {
  let g = sec.g; const R = (...keys) => rng(g.seed, sec.idx, ...keys);
  { const OP = g.opening ?? OPENING; if (OP.on && sec.name === "intro" && g.rhythm && g.bass) g = openWith(g, sec, OP); }
  { const EN = g.ending ?? ENDING; if (EN.on && sec.name === "outro" && g.rhythm && g.bass) g = closeWith(g, sec, EN); }
  const CH = ((g.harmony ?? BASE.harmony).song ?? BASE.harmony.song)?.on ? sectionChords(g, sec) : null;
  sec = { ...sec, g, centres: CH ? CH.centres : centres(g, sec), chords: CH?.chords, how: CH?.info?.how };
  const dr = rhythm(g, sec, R), bs = bass(g, sec, R);
  percussion(g, sec, dr, bs);

  if (!g.perc_echo) { for (const [id, rows] of Object.entries(dr.tracks ?? {})) if (id !== "kick") for (let b = 0; b < rows.length; b++) if (rows[b]) rows[b] = rows[b].replace(/D/g, "X").replace(/d/g, "x");
    for (const f of Object.values(dr.feel ?? {})) if (f && "ga" in f) f.ga = 0; if (dr.dub) dr.dub = null; }

  const wet = (g.own_weather ?? g.axes?.weather ?? 0) >= 0.7;
  const KT = { decay_max: 0.095, pitch_time_max: 0.006, sub: 0, click_max: 0.4, shape_min: 3.2, ...(wet ? { pitch_env_max: 4.5, click_max: 0.8, click_set: 0.72 } : {}), ...(g.kick_tight ?? {}) }, kp = dr.patch?.kick;
  if (kp && (KT.click_max != null)) kp.click = Math.min(kp.click ?? KT.click_max, KT.click_max);
  if (kp && KT.click_set != null) kp.click = KT.click_set;
  if (kp && KT.pitch_env_max != null && typeof kp.pitch_env === "number") kp.pitch_env = Math.min(kp.pitch_env, KT.pitch_env_max);
  const low6 = !!(kp && !wet && typeof kp.knock === "number" && kp.knock >= 1.1 && (kp.tune ?? kp.root_hz ?? 99) < 44);
  if (low6) { const out6 = sec?.name === "outro"; kp.knock = Math.round(kp.knock * (out6 ? 0.917 : 0.79) * 100) / 100; if (out6) kp.decay = 0.04; }
  if (kp && (KT.body_sat_min != null)) kp.body_sat = Math.max(kp.body_sat ?? 0, KT.body_sat_min);
  if (kp && (KT.env_shape_max != null) && typeof kp.env_shape === "number") kp.env_shape = Math.min(kp.env_shape, KT.env_shape_max);
  if (kp && KT.decay_max) { if (typeof kp.decay === "number") kp.decay = Math.min(kp.decay, KT.decay_max); if (typeof kp.pitch_time === "number") kp.pitch_time = Math.min(kp.pitch_time, KT.pitch_time_max); kp.sub = KT.sub; if (typeof kp.env_shape === "number") kp.env_shape = Math.max(kp.env_shape, KT.shape_min); }

  const KB = { on: 1, sections: ["lock", "groove", "peak"], odds: [0.14, 0.62], mid: 0.35, ...(g.kick_breath ?? {}) };
  if (KB.on && dr.tracks?.kick && bs?.pattern && (KB.sections ?? []).includes(sec.name)) dr.kick_breath = kickBreath(g, sec, dr.tracks.kick, bs.pattern, KB);
  const kick = dr.tracks?.kick;
  if (kick && bs?.pattern && bs.riff !== "kickon" && (g.bass?.kick_clear ?? 1)) bs.pattern = clearUnder(bs.pattern, kick, g.steps || 16, (k) => k !== ".");

  const ALL = melody(g, sec, R), parts = ALL.slice(0, g.voices), nNotes = (p) => (p?.pattern ?? "").split(/\s+/).filter((x) => /^[a-g]/.test(x)).length, isMo = (p) => g.melody?.jobs?.[p.id]?.job === "motion", isLine = (p) => !isMo(p) && !["space"].includes(g.melody?.jobs?.[p.id]?.job) && !["bed", "sweep", "wall"].includes(p.id);
  { const M = g.melody ?? {}, lead = (M.lead_in ?? []).includes(sec.name) ? ALL.find((p) => p.id === M.lead_id) : null;
    if (lead && !parts.includes(lead)) { if (parts.length >= Math.max(1, g.voices)) parts.pop(); parts.unshift(lead); }
    if (lead) lead.floor = 1; }
  const FL = g.part_floor ?? { on: 1, sections: ["groove", "peak"], min_per_bar: 1 };
  let freeMo = null;
  if (FL.on && FL.sections.includes(sec.name) && !parts.some((p) => isLine(p) && nNotes(p) > 0)) {
    const add = ALL.filter((p) => !parts.includes(p) && isLine(p) && nNotes(p) >= FL.min_per_bar * sec.bars).sort((a, b) => nNotes(b) - nNotes(a))[0];
    if (add) { parts.push(add); add.floor = 1; } else freeMo = parts.find((p) => isMo(p) && nNotes(p) >= FL.min_per_bar * sec.bars)?.id ?? null;
  }

  if (kick) for (const p of parts) {
    if (g.melody?.parts?.[p.id]?.kick_clear && p.pattern) p.pattern = clearUnder(p.pattern, kick, g.steps || 16, (k) => k !== "." && k !== "_");
  }
  breathe(g, sec, R, dr, parts);

  if (["lock", "groove", "peak"].includes(sec.name) && Array.isArray(dr.tracks?.kick)) dr.tracks.kick = dr.tracks.kick.map((row) => { if (row == null) return row; const t = row.split(" "); for (let i = 0; i < t.length; i += 4) if (!/[xXo]/.test(t[i])) t[i] = i ? "x" : "X"; return t.join(" "); });
  turns(g, sec, R, dr, bs, parts);
  vacuum(g, sec, R, dr, bs, parts);
  subtract(g, sec, dr, bs, parts);
  stack(g, sec, R, dr, bs, parts);
  const wash = washes(g, sec, R, parts);
  const moved = motion(g, sec, parts);
  const events = psy(g, sec, R, dr, bs, parts, CH?.changes);

  const BB = g.break_bubble ?? { on: 1, lift: 70, hits: [1, 5], cells: [3, 5, 7, 6], phrase: 2, speak: [0.45, 0.85] };
  if (BB.on && sec.name === "break") {
    const n = g.steps || 16, bars = sec.bars | 0, root = Math.round(69 + 12 * Math.log2((g.root_hz || 46) / 440)), sc = Array.isArray(g.scale) && g.scale.length ? g.scale : [0, 3, 5, 7, 10];
    const e = c01(((sec.energy ?? 0.4) - 0.2) / 0.35), rb = rng(g.seed, "breakbub", sec.cycle ?? 0, sec.idx ?? 0, root), pc = ((root % 12) + 12) % 12;
    const P = g.melody?.parts?.bubble ?? {}, have = parts.find((p) => p.id === "bubble");
    const cell = BB.cells[(pc + Math.floor(rb() * 2)) % BB.cells.length], per = Math.round(BB.hits[0] + (BB.hits[1] - BB.hits[0]) * e * (0.7 + 0.3 * rb()));
    let base = root; while (base < BB.lift) base += 12;
    const deg = (d) => sc[((d % sc.length) + sc.length) % sc.length] + 12 * Math.floor(d / sc.length);
    const shape = Array.from({ length: cell }, (_, i) => i === 0 ? 0 : Math.floor(rb() * (3 + 3 * e)) - (rb() < 0.4 ? 1 : 0)), hitAt = new Set();
    for (let k = 0; k < Math.max(1, per); k++) hitAt.add(Math.floor((k * cell) / Math.max(1, per)) % cell);
    const t = Array(n * bars).fill("."), win = [];
    const rw = rng(g.seed, "breakbubwin", sec.cycle ?? 0, sec.idx ?? 0), PL = BB.phrases ?? [1, 1, 2, 3, 3], sp = BB.speak[0] + (BB.speak[1] - BB.speak[0]) * e; let first = true;
    for (let b0 = e < 0.5 ? 1 + Math.floor(rw() * 2) : Math.floor(rw() * 2); b0 < bars;) { const L = PL[Math.floor(rw() * PL.length)]; if (first || rb() < sp) { win.push([b0, Math.min(bars, b0 + L)]); first = false; } b0 += L + (rw() < 0.35 ? 1 : 0); }
    let tr = 0; for (const [a, z] of win) { if (rb() < 0.3) tr = (tr + (rb() < 0.5 ? 2 : -1)); for (let i = a * n; i < z * n; i++) { const c = i % cell; if (!hitAt.has(c)) continue; const m = base + deg(shape[c] + tr); t[i] = NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1) + (c === 0 ? "!" : rb() < 0.3 ? "?" : ""); } }
    const bub = have ?? { id: "bubble", voice: P.voice ?? "bubble_song12", fallback: P.fallback ?? "bubble_song12", gain: Math.round((P.gain ?? 0.29) * 1000) / 1000, patch: { ...(P.patch ?? {}) }, sweeps: {} };
    bub.pattern = t.join(" "); if (!have) parts.push(bub);
    for (const [a, z] of win) events.push({ kind: "bubble", bar: a, bars: z - a, target: "bubble", over: null, own: "break" });
  }
  if (!g.motion_free) { const n = g.steps || 16, win = {}; for (const e of events) if (e.kind === "bubble") (win[e.target] ??= []).push([e.bar, e.bar + (e.bars ?? 1)]);
    for (const p of parts) { if (g.melody?.jobs?.[p.id]?.job !== "motion" || !p.pattern || p.id === freeMo) continue; const t = p.pattern.trim().split(/\s+/), W = win[p.id] ?? [];
      for (let i = 0; i < t.length; i++) { const b = Math.floor(i / n); if (!W.some(([a, z]) => b >= a && b < z)) t[i] = "."; } p.pattern = t.join(" "); } }
  const dbm = (x, d) => Math.round((x ?? 1) * Math.pow(10, d / 20) * 1000) / 1000, trim = {}; for (const [id, v] of Object.entries(g.balance?.trim_db ?? {})) if (v) trim[id] = dbm(1, v);
  { const ref = g.balance?.hat_decay_ref, hd = dr.patch?.hat?.decay; if (ref && trim.hat && typeof hd === "number" && hd > 0) trim.hat = Math.round(trim.hat * ref / hd * 1000) / 1000; }
  if (low6 && trim.hat) trim.hat = dbm(trim.hat, g.balance?.low6_hat_db ?? 5);
  if (low6 && trim.bass) trim.bass = dbm(trim.bass, g.balance?.low6_bass_db ?? -1.1);
  const SM = dr.feel?.snare?.mat; if (SM && SM.f < (g.balance?.low_snare_f ?? 400) && trim.snare) trim.snare = dbm(trim.snare, g.balance?.low_snare_db ?? -13);
  { const BT = g.balance?.bass_timbre_db ?? { "zenonesque:square-pocket": 8.9, "swamp-dub:pulse-hollow": 0.8, "swamp-dub:rubber-sub": 6.1, "halftime:rubber-sub": 6, "goa:tri-roll": 2.1, "zenonesque:sine-sub": -1.1, "goa:pulse-hollow": 0.9, "zenonesque:pulse-hollow": 8.2, "bush-prog:square-pocket": 2.7 }, d = BT[`${bs?.style}:${bs?.timbre}`]; if (d) trim.bass = dbm(trim.bass, d); }
  for (const [id, d] of Object.entries((g.balance?.section_db ?? { break: { hat: -6, ohat: -6, shaker: -6 } })[sec.name] ?? {})) trim[id] = dbm(trim[id], d);
  const out = arrange(g, sec, R, { ...dr, bass: bs, parts, psy: events, trim, wash, motion: moved });
  if (CH) { out.chords = CH.chords; out.chordChanges = CH.changes; out.harmony = CH.info; }
  if (g.opening_pick) out.opening = g.opening_pick;
  if (g.ending_pick) out.ending = g.ending_pick;
  const DROP = dropOf(g, sec);
  if (!DROP) { { const LN = { on: 1, skip: ["kick", "snare"], base: 0.2, span: 0.6, lo: 0.2, hi: 0.55, with_bass: 0.2, bass_off: -0.15, bass_kick: 0.25, late: 0.3, ...(g.entry_lean ?? {}) };
    if (LN.on) out.lean = leanIn(g, sec, out, LN); }
  { const ST = { on: 1, skip: ["kick", "snare"], min: 2, mid: 0.5, busy: 3, odds: 0.85, ...(g.entry_stagger ?? {}) };
    if (ST.on) out.stagger = staggerIn(g, sec, out, ST); } }
  const alone = g.bass?.alone_bars ?? 2;
  const kick2 = out.tracks?.kick ?? [], bs2 = out.bass;
  if (bs2?.pattern && alone >= 0) {
    const t = bs2.pattern.trim().split(/\s+/), n = g.steps || 16, empty = (kick2.length ? kick2 : [""]).map((bar) => !/[^._\s]/.test(bar)), nb = Math.ceil(t.length / n);
    for (let b = 0; b < nb; b++) { if (!empty[b % (kick2.length || 1)]) continue; let e = b; while (e + 1 < nb && empty[(e + 1) % (kick2.length || 1)]) e++;
      for (let q = b; q <= e - alone; q++) { let seen = false; for (let j = q * n; j < (q + 1) * n && j < t.length; j++) if (t[j] !== "." && t[j] !== "-") { if (seen) t[j] = "-"; else seen = true; } else if (t[j] === "." && seen) t[j] = "-"; }
      b = e; }
    bs2.pattern = t.join(" ");
  }

  const PF = g.psyfx ?? { on: 1, odds: 0.9, sections: { intro: 4, lock: 8, groove: 4, break: 4, peak: 4, outro: 4 }, handoff: 0.85, kinds: {
    "formant-talk": { w: 1.2, gain: 0.13, steps: [12, 13, 14], oct: 4, iv: [0, 0, 7], patch: { osc1_wave: 1, osc2_mix: 0, formant: 0.9, vowel: 0, vowel_env: 1, filter_mode: 4, cutoff: 900, reso: 0.55, a: 0.005, d: 0.2, s: 0, r: 0.08, hpf: 300, post_lpf: 4200, pitch_env: 0, lfo2_pitch: 0, lfo2_shape: 5, lfo2_rate: 9.4, lfo2_depth: 1, lfo2_vowel: 2, lfo2_cutoff: 0, lfo2_pan: 0, level: 0.23 }, sweep: { vowel: [0, 4] } },
    "fm-zap": { w: 1.6, steps: [12, 14], oct: 3, iv: [0, 0], patch: { osc1_wave: 6, osc1_ratio: 2.73, osc1_index: 5, fm_env: 1, fm_decay: 0.025, fm_fb: 0, pitch_env: 48, pitch_time: 0.045, filter_mode: 0, cutoff: 12000, reso: 0.2, envmod: 0, keytrack: 0, a: 0.001, d: 0.09, s: 0, r: 0.04, hpf: 150, post_lpf: 12000, lfo2_pitch: 0, formant: 0 } },
    "string-bounce": { w: 1, gain: 0.12, steps: [8], hold: 1, oct: 4, iv: [0], patch: { osc1_wave: 1, osc2_mix: 0, ratch: 1, ratch_r0: 4, ratch_r1: 70, ratch_t: 0.8, a: 0.001, d: 0.3, s: 0.9, r: 0.01, filter_mode: 1, cutoff: 2400, reso: 0.3, envmod: 0, keytrack: 0, hpf: 350, post_lpf: 5000, pitch_env: 0, lfo2_pitch: 0, formant: 0, delay_wet: 0, reverb_wet: 0 } },
    "allpass-drop": { w: 0.8, steps: [12, 15], oct: 5, iv: [0, 12], patch: { osc1_wave: 0, noise: 0.5, phaser: 0.95, phaser_fb: 0.85, phaser_rate: 0.05, filter_mode: 1, cutoff: 900, reso: 0.45, envmod: 0, keytrack: 0, a: 0.001, d: 0.08, s: 0, r: 0.04, hpf: 250, post_lpf: 2600, pitch_env: 24, pitch_time: 0.05, lfo2_pitch: 0, formant: 0 } },
    "filter-rip": { w: 0.6, steps: [12], hold: 1, oct: 3, iv: [0], patch: { osc1_wave: 1, osc2_wave: 1, osc2_mix: 0.4, osc2_cents: 9, a: 0.002, d: 0.4, s: 0.7, r: 0.05, filter_mode: 1, cutoff: 500, reso: 0.78, envmod: 0.6, hpf: 250, post_lpf: 5500, pitch_env: 0, lfo2_shape: 0, lfo2_rate: 160, lfo2_depth: 1, lfo2_cutoff: 1.4, lfo2_pitch: 0, lfo2_vowel: 0, formant: 0, post_drive: 0.2 }, ramp: { cutoff: [500, 2400, 1.4] } },
    "dub-siren": { w: 0.9, steps: [8], hold: 1, oct: 4, iv: [0], patch: { osc1_wave: 5, osc2_mix: 0, a: 0.004, d: 0.5, s: 0.6, r: 0.3, filter_mode: 0, hpf: 200, post_lpf: 7000, drive: 0.45, chorus: 0.5, pitch_env: 24, pitch_time: 0.35, lfo2_pitch: 0, formant: 0, delay_wet: 0.3, delay_fb: 0.5, delay_pp: 1, delay_lpf: 4000, reverb_wet: 0.35 }, siren: 1 },
    "laser-drop": { w: 1.1, steps: [12, 14], oct: 5, iv: [0, 7], patch: { osc1_wave: 6, osc1_ratio: 1.5, osc1_index: 2.5, fm_env: 1, fm_decay: 0.3, fm_fb: 0, pitch_env: -36, pitch_time: 0.25, filter_mode: 0, cutoff: 12000, reso: 0.2, envmod: 0, keytrack: 0, a: 0.001, d: 0.3, s: 0, r: 0.1, hpf: 200, post_lpf: 9000, lfo2_pitch: 0, formant: 0 } },
    "ring-chirp": { w: 1, steps: [13, 14, 15], oct: 4, iv: [0, 7, 12], patch: { osc1_wave: 6, osc1_ratio: 7.13, osc1_index: 4, fm_env: 1, fm_decay: 0.06, fm_fb: 0.3, pitch_env: 12, pitch_time: 0.015, filter_mode: 0, cutoff: 12000, reso: 0.2, envmod: 0, keytrack: 0, a: 0.001, d: 0.07, s: 0, r: 0.03, hpf: 600, post_lpf: 11000, lfo2_pitch: 0, formant: 0 } },
    "fm-gurgle": { w: 0.9, steps: [12], hold: 1, oct: 3, iv: [0], patch: { osc1_wave: 6, osc1_ratio: 0.5, osc1_index: 6, fm_env: 0, fm_fb: 0.15, lfo2_shape: 0, lfo2_rate: 18, lfo2_depth: 1, lfo2_cutoff: 1.2, lfo2_pitch: 0, lfo2_vowel: 0, filter_mode: 1, cutoff: 1200, reso: 0.6, envmod: 0, keytrack: 0, a: 0.005, d: 0.35, s: 0.3, r: 0.1, hpf: 250, post_lpf: 5000, pitch_env: 0, formant: 0 } },
    "tape-doppler": { w: 0.8, steps: [12], oct: 4, iv: [7], patch: { osc1_wave: 2, tape: 0.85, glide: 0.09, a: 0.01, d: 0.3, s: 0, r: 0.2, hpf: 280, post_lpf: 2900, pitch_env: -5, pitch_time: 0.2, lfo2_pitch: 0, formant: 0, dop: 1, dop_rate: 0.45, delay_wet: 0.9, delay_time: 0.115, delay_fb: 0.45, delay_pp: 1, delay_lpf: 3000 } } } };
  const PBASE = g.melody?.parts?.zapfx?.patch;
  if (PF.on && PBASE && PF.sections?.[sec.name]) { out.parts = (out.parts ?? []).filter((p) => p.id !== "zapfx");
    const rr = rng(g.seed, "psyfx", sec.cycle ?? 0, sec.name);
    if (sec.name === "break" && rr() < (g.character?.arrange?.riser ?? 0) * (PF.shepard ?? 0.2 + 0.55 * c01(((sec.energy ?? 0.4) - 0.2) / 0.35))) {
      const n = g.steps || 16, bars = sec.bars || 16, rootMidi = Math.round(69 + 12 * Math.log2((g.root_hz || 49) / 440)) % 12, t = Array(bars * n).fill("-");
      const e = c01(sec.energy ?? 0.5), run = Math.min(1, ((sec.at ?? 0) + bars) / 128), rc = rng(g.seed, "climax", sec.cycle ?? 0, sec.at ?? 0);
      const from = Math.min(bars - 4, 2 * Math.round((bars * run * (0.25 + 0.35 * rc())) / 2)) | 0, len = bars - Math.max(0, from), oct = e > 0.7 && rc() < 0.5 ? 5 : e < 0.35 && rc() < 0.5 ? 3 : 4;
      for (let i = 0; i < from * n; i++) t[i] = ".";
      t[Math.max(0, from) * n] = NAMES[rootMidi] + oct; t[t.length - 1] = ".";
      const shepT = Math.round(Math.max(3, Math.min(12, 12 - 6 * e - 2.5 * run + (rc() - 0.5) * 2.5)) * 100) / 100, att = Math.round(Math.max(0.3, Math.min(8, ((len * 240) / (sec.bpm || 132)) * (0.12 + 0.45 * (1 - e)) * (0.8 + 0.4 * rc()))) * 100) / 100;
      const hp = Math.round((PF.shepard_hpf ?? 800) * (1.35 - 0.7 * e) * (0.85 + 0.3 * rc())), lp = Math.round(Math.min(9000, 3800 + 4200 * e * (0.8 + 0.4 * rc())));
      out.parts = [...(out.parts ?? []), { id: "zapfx", voice: "zapfx_song12", fallback: "zapfx_song12", pattern: t.join(" "), gain: PF.shepard_gain ?? 0.062, patch: { ...PBASE, osc1_wave: 5, osc2_mix: 0, shep: 1, shep_t: shepT, ratch: 0, dop: 0, a: att, d: 0.1, s: 1, r: Math.round((0.3 + 0.7 * (1 - run)) * 100) / 100, filter_mode: 0, hpf: hp, post_lpf: lp, pitch_env: 0, formant: 0, lfo1_pitch: 0, lfo2_pitch: 0, delay_wet: 0, reverb_wet: Math.round((0.12 + 0.28 * (1 - run)) * 100) / 100 }, psyfx: ["shepard-riser"], climax: { from: Math.max(0, from) + 1, bars: len, shep_t: shepT } }];
      for (const p of out.parts) if (p.id === "screech" && p.pattern) { const q = p.pattern.trim().split(/\s+/); for (let i = Math.max(0, from) * n; i < q.length; i++) q[i] = "."; p.pattern = q.join(" "); }
    } else if (rr() < (PF.odds ?? 1) || ["lock", "groove", "peak"].includes(sec.name)) {
      const FX = g.character?.psy?.fx ?? {}, rows = Object.entries(PF.kinds).map(([name, k]) => ({ name, ...k, weight: k.w * (FX[name] ?? 1) })).filter((x) => x.weight > 0), k1d = pickW(rr, rows), k2d = rr() < (PF.handoff ?? 0) ? pickW(rr, rows.filter((x) => x.name !== k1d.name)) : null;

      const A = g.arc ?? [], ka = A.length ? (((sec.idx ?? 0) % A.length) + A.length) % A.length : -1, form = A[ka]?.form, occ = ka > 0 ? A.slice(0, ka).filter((a) => a.name === sec.name).length : 0;
      const FR = (PF.forms ?? PSY_FORMS)[form]?.[sec.name], role = (Array.isArray(FR) ? FR[Math.min(occ, FR.length - 1)] : FR) ?? (["break", "intro", "outro"].includes(sec.name) ? "dub" : undefined);
      let k1 = k1d, k2 = k2d; if (role) { const rp = rng(g.seed, "psypair", g.mood ?? "", sec.cycle ?? 0), p1 = pickW(rp, rows), p2 = pickW(rp, rows.filter((x) => x.name !== p1.name)) ?? p1;
        if (role === "call") { k1 = p1; k2 = null; } else if (role === "reply") { k1 = p2; k2 = p1; } else { k1 = p1; k2 = p2; } }
      const n = g.steps || 16, bars = sec.bars || 16, every = role === "dub" ? (PF.sections[sec.name] ?? 4) * 2 : PF.sections[sec.name], t = Array(bars * n).fill("."), rootMidi = Math.round(69 + 12 * Math.log2((g.root_hz || 49) / 440)) % 12;
      const nm = (m) => NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);
      const throws = [];

      const drive = ["lock", "groove", "peak"].includes(sec.name), BLp = drive ? bassTok(out) : null, step = role === "dub" ? every : drive ? (sec.name !== "peak" ? (PF.answer_bars ?? 2) : (c01(g.axes?.density ?? 0.5) < 0.5 ? (PF.answer_bars ?? 2) : every)) : every;
      const SC = Array.isArray(g.scale) && g.scale.length ? g.scale : SCALES[g.scale] ?? [0, 3, 5, 7, 10], snap = (m) => { const pc = ((m - rootMidi) % 12 + 12) % 12; let best = 0; for (const d of SC) if (Math.abs(d - pc) < Math.abs(best - pc)) best = d; return m - pc + best; };
      const ra = rng(g.seed, "psy-answer", sec.cycle ?? 0), ansIv = [7, 12, 5][Math.floor(ra() * 3)], SL = rng(g.seed, "psy-sentence")() < 0.5 ? 8 : 4, PH8 = [0, 1, 2, 1, 0, 1, 2, 3];
      const grid = []; for (let b = step - 1; b < bars; b = drive && step > 1 && b >= bars - 5 ? b + 1 : b + step) grid.push(b);
      const CHS = chordSemis(SC), BZ = (i) => !!(BLp && /^[a-g]/.test(BLp[i] ?? ""));
      for (const sl of chordThrows(g, sec, CH?.changes, grid, R)) { const b = sl.b, j = sl.j ?? 0, ph = SL === 8 ? PH8[j % 8] : j % 4, hi2 = SL === 8 && j % 8 >= 4 && ph === 2 ? 4 : 0, k = k2 && ph >= 2 ? k2 : k1;
        if (sl.c != null) { const kk = k2 ?? k1, w = throwNotes(g, sec, sl, { n, bars, lo: rootMidi + 12 * (kk.oct + 1), semis: CHS(CH?.chords?.[sl.c]), busy: BZ, free: (i) => t[i] === "." }, R); if (!w) continue;
          for (const x of w) t[x.i] = x.h ? "-" : nm(x.m); throws.push({ b, ans: true, ph: sl.kind === "dub" ? 3 : 2, chord: sl.c, tail: sl.tail }); continue; }
        let base = rootMidi; if (BLp) for (let st = n - 1; st >= 0; st--) { const m = /^([a-g]#?)/.exec(BLp[b * n + st] ?? ""); if (m) { const pc = NAMES.indexOf(m[1].toUpperCase()); if (pc >= 0) base = pc; break; } }
        const bend = ph === 1 ? -2 : ph >= 2 ? ansIv + hi2 : 0;
        let at = k.steps; if (BLp) { const on = (st) => /^[a-g]/.test(BLp[b * n + st] ?? ""); let lo = -1; for (let st = 0; st < n; st++) if (on(st)) lo = st;
          const free = []; for (let st = Math.max(lo + 1, n >> 1); st < n && free.length < k.steps.length; st++) if (!on(st)) free.push(st); if (free.length === k.steps.length) at = free;
          else { at = null; for (let st = n - 1; st > (n >> 1) && !at; st--) if (on(st - 1) && !on(st)) { const run = []; for (let x = st; x < n && !on(x) && run.length < k.steps.length; x++) run.push(x); if (run.length) at = run; } if (!at) continue; } }
        at.forEach((st, i) => { if (st < n) t[b * n + st] = nm(snap(base + 12 * (k.oct + 1) + bend + (k.iv[i % k.iv.length] ?? 0))); });
        if (ph >= 2 && at.length === 1 && at[0] > 0 && !(BLp && /^[a-g]/.test(BLp[b * n + at[0] - 1] ?? "")) && t[b * n + at[0] - 1] === ".") t[b * n + at[0] - 1] = nm(snap(base + 12 * (k.oct + 1) + bend - 2));
        if (ph === 3 && !k.hold) { const nt = t[b * n + at[0]]; for (let st = at[at.length - 1] + 1; st < n; st++) if (!(BLp && /^[a-g]/.test(BLp[b * n + st] ?? ""))) t[b * n + st] = nt; }
        if (k.hold) for (let st = at[at.length - 1] + 1; st < n && !(BLp && /^[a-g]/.test(BLp[b * n + st] ?? "")); st++) t[b * n + st] = "-"; throws.push({ b, ans: ph >= 2, ph }); }
      const lz = laserOf(g, sec, k1.patch, rootMidi, rr);
      const SIR = (k1.siren || k2?.siren) ? (() => { const e = c01(sec.energy ?? 0.5), beat = 60 / (sec.bpm || 132), take = e < 0.4 ? "warp" : e < 0.75 ? "long" : "whoop";
        return { pitch_env: Math.round(12 + 12 * e), pitch_time: take === "whoop" ? 0.18 : take === "long" ? 0.45 : 0.9, r: take === "whoop" ? 0.2 : 0.6, delay_time: Math.round(beat / 8 * 1000) / 1000, reverb_size: sec.name === "break" ? 0.85 : 0.5, hpf: Math.round(Math.max(200, (g.root_hz || 49) * 4) * (1 + 0.5 * e)) }; })() : {};
      const sweeps = {}; for (const [key, ends] of Object.entries(k1.sweep ?? {})) sweeps[key] = [ends[0], ends[1]];
      const EC0 = g.character?.psy ?? {}, EC = role === "dub" ? { ...EC0, throw_wet: Math.min(0.7, (EC0.throw_wet ?? 0.35) * 1.4), echo_fb: Math.min(0.8, (EC0.echo_fb ?? 0.55) + 0.1) } : EC0; const dw0 = k1.patch.delay_wet ?? 0.04, rw0 = k1.patch.reverb_wet ?? 0.08; sweeps.delay_wet = [dw0, dw0, ...throws.map(({ b, ans }) => ({ at: b, bars: 1, to: Math.max(dw0, Math.min(0.75, (EC.throw_wet ?? 0.35) * (ans ? 1.5 : 0.4))), curve: 0.25 }))];
      sweeps.reverb_wet = [rw0, rw0, ...throws.map(({ b, ans }) => ({ at: b, bars: 1, to: ans ? Math.max(rw0, 0.45) : Math.min(rw0, 0.12), curve: 0.25 }))]; sweeps.lfo1_pan = [0.15, 0.15, ...throws.map(({ b, ans }) => ({ at: b, bars: 1, to: ans ? 0.95 : 0.15, curve: 0.25 }))]; if (k1.ramp) Object.assign(sweeps, ripOf(sec, k1, throws.map((x) => x.b), bars, every, rr));
      { const fb0 = EC.echo_fb ?? 0.55, fz = Math.min(0.88, fb0 + 0.25 + 0.08 * c01(sec.energy ?? 0.5)); sweeps.delay_fb = [fb0, fb0, ...throws.map(({ b, ph, tail }) => ({ at: b, bars: tail?.bars ?? 1, to: tail ? Math.min(0.88, Math.max(fb0, tail.fb)) : ph === 3 ? fz : fb0, curve: ph === 3 ? 2 : 0.25 }))];
        sweeps.reverb_size = [0.45, 0.45, ...throws.map(({ b, ans }) => ({ at: b, bars: 1, to: ans ? 0.92 : 0.35, curve: 0.25 }))]; }
      if (k2) { const VOX = ["osc1_index", "osc1_ratio", "fm_decay", "fm_fb", "formant", "vowel", "phaser", "phaser_fb", "phaser_rate", "cutoff", "reso", "hpf", "post_lpf", "pitch_env", "pitch_time", "noise", "drive", "chorus", "tape", "d", "r"];
        for (const key of VOX) { const v1 = k1.patch[key] ?? PBASE[key], v2 = k2.patch[key] ?? PBASE[key]; if (typeof v1 !== "number" || typeof v2 !== "number" || Math.abs(v1 - v2) < 1e-6 || sweeps[key]) continue; sweeps[key] = [v1, v1, ...throws.filter((x) => x.ans).map(({ b }) => ({ at: b, bars: 1, to: v2, curve: 0.02 }))]; } }
      if (!lz.delay_time && !SIR.delay_time && k1.patch.delay_time == null) { const beat = 60 / (sec.bpm || 132), dt = (x) => Math.round(beat * x * 1000) / 1000;
        sweeps.delay_time = [dt(0.5), dt(0.5), ...throws.map(({ b, ph }) => ({ at: b, bars: 1, to: ph === 3 ? dt(0.25) : ph === 2 ? dt(0.75) : dt(0.5), curve: ph === 3 ? 1.5 : 0.3 }))]; }
      out.parts = [...(out.parts ?? []), { id: "zapfx", voice: "zapfx_song12", fallback: "zapfx_song12", pattern: t.join(" "), gain: Math.round(Math.min(k1.gain ?? 0.3, k2?.gain ?? 0.3) * (drive ? 2 : 1) * 1000) / 1000, patch: { ...PBASE, ...((k1.patch.s ?? 0) === 0 ? { body: PF.body ?? 0.08, body_lvl: PF.body_lvl ?? 0.35, level: PF.body_trim ?? 0.72 } : {}), ...k1.patch, ...((gw) => { const q = k1.patch, o = {}; if (q.osc1_index) o.osc1_index = Math.round(q.osc1_index * (0.7 + 0.6 * gw) * 100) / 100; if (q.phaser_fb) o.phaser_fb = Math.round(Math.min(0.95, q.phaser_fb * (0.8 + 0.25 * gw)) * 100) / 100; if (q.formant) o.formant = Math.round(Math.min(1, q.formant * (0.8 + 0.3 * gw)) * 100) / 100; return o; })(A.length > 1 && ka >= 0 ? ka / (A.length - 1) : 0.5), ...lz, ...SIR, delay_wet: k1.patch.delay_wet ?? 0.04, delay_fb: EC.echo_fb ?? 0.55, delay_pp: 1, reverb_wet: k1.patch.reverb_wet ?? 0.12 }, sweeps, psyfx: k2 ? [k1.name, k2.name] : [k1.name], ...(role ? { psy_role: role, form } : {}) }];
    }
  }

  const BT = g.break_tex ?? { on: 1, ids: ["bubble", "bed", "sweep"], horizon: 40 };
  if (BT.on && sec.name === "break" && out.parts?.length) {
    const e = c01(((sec.energy ?? 0.4) - 0.2) / 0.35);
    const AR = g.arc ?? [], pv = AR.length ? AR[((sec.idx ?? 0) - 1 + AR.length) % AR.length] : null, pq = ["intro", "break", "outro"].includes(pv?.name ?? pv) ? +(pv?.bars ?? 8) : 0;
    const q = c01(((sec.bars || 16) + pq) / (BT.horizon ?? 40)), rt = rng(g.seed, "breaktex", sec.cycle ?? 0, sec.at ?? 0, g.root_hz ?? 0);
    const FAM = {
      submerged: { w: (1 - e) * (0.4 + q), make: (p, r) => ({ patch: { post_lpf: Math.round(1300 + 900 * e + 400 * r), hpf: Math.round((p.hpf ?? 400) * 0.7), chorus: r2(0.15 + 0.2 * r), delay_wet: 0.22, delay_fb: r2(0.5 + 0.15 * r), delay_lpf: 1800, reverb_wet: 0.32, reverb_size: 0.9, reverb_damp: 0.7 }, sweeps: { reverb_wet: [0.32, r2(0.36 + 0.3 * q)] } }) },
      glass: { w: (0.3 + e) * (1.2 - 0.5 * q), make: (p, r) => ({ patch: { hpf: Math.round(1100 + 700 * r), post_lpf: Math.round(7000 + 2500 * e), reso: r2(0.6 + 0.2 * r), formant: 0, delay_time: r2(0.08 + 0.05 * r), delay_wet: 0.22, delay_fb: 0.4, delay_lpf: 7000, reverb_wet: 0.14, chorus: 0, phaser: 0 } }) },
      "tape-fog": { w: 0.5 + 0.7 * q, make: (p, r) => ({ patch: { tape: r2(0.4 + 0.3 * r), hiss: r2(0.04 + 0.06 * q), dop: 1, dop_rate: r2(0.15 + 0.35 * r), post_lpf: Math.round(2600 + 1200 * e), reverb_wet: 0.2, phaser: 0 }, sweeps: { tape: [r2(0.3 + 0.2 * r), r2(0.5 + 0.4 * q)] } }) },
      choir: { w: 0.4 + q, make: (p, r) => { const v0 = Math.floor(r * 4); return { patch: { formant: r2(0.65 + 0.3 * r), vowel: v0, vowel_env: 0, lfo2_vowel: r2(0.5 + 1.5 * q), lfo2_rate: r2(0.08 + 0.25 * r), reverb_wet: 0.24, phaser: 0 }, sweeps: { vowel: [v0, r2(Math.min(4, v0 + 1 + 2 * q))] } }; } },
      "phase-drift": { w: 0.45 + 0.5 * q, make: (p, r) => ({ patch: { phaser: r2(0.55 + 0.35 * r), phaser_fb: r2(0.6 + 0.25 * r), phaser_rate: r2(0.03 + 0.12 * e), chorus: 0, reverb_wet: 0.18 }, sweeps: { phaser_rate: [r2(0.03 + 0.12 * e), r2(0.02 + 0.3 * e * q + 0.05 * r)] } }) },
      dust: { w: (0.35 + e) * (1.1 - q), make: (p, r) => ({ patch: { crush: r2(0.2 + 0.3 * r), decimate: r2(0.25 * r), reverb_wet: 0.04, delay_wet: 0.06, post_lpf: Math.round(5000 + 2000 * e), chorus: 0, phaser: 0 } }) },
      ascetic: { w: 0.45 * (1 - e) * (1 - 0.5 * q), make: () => ({ patch: { reverb_wet: 0, delay_wet: 0, chorus: 0, phaser: 0 }, gain: 0.85, alone: 1 }) },
    };
    const rows = Object.entries(FAM).map(([name, f]) => ({ name, weight: Math.max(0.02, f.w), make: f.make })), A = pickW(rt, rows), B = pickW(rt, rows.filter((x) => x.name !== A.name));
    const tex = out.parts.filter((p) => (BT.ids ?? []).includes(p.id)), used = [];
    if (A.name === "ascetic" && tex.length > 1) { const drop = tex.find((p) => p.id === "bed") ?? tex[tex.length - 1]; out.parts = out.parts.filter((p) => p !== drop); tex.splice(tex.indexOf(drop), 1); }
    tex.forEach((p, i) => { const F = i > 0 && rt() < 0.35 + 0.6 * q ? B : A, m = F.make(p.patch ?? {}, rt());
      const hp0 = p.patch?.hpf; p.patch = { ...(p.patch ?? {}), ...m.patch }; if (p.id === "bubble" && hp0 != null && +p.patch.hpf > hp0) p.patch.hpf = hp0;
      p.sweeps = { ...(p.sweeps ?? {}), ...(m.sweeps ?? {}) }; for (const k of Object.keys(m.patch)) if (!(m.sweeps ?? {})[k]) delete p.sweeps[k];
      if (m.gain) p.gain = Math.round(p.gain * m.gain * 1000) / 1000; p.texture = F.name; used.push(p.id + ":" + F.name); });
    out.break_tex = { e: r2(e), quiet: r2(q), used };
  }
  if (BT.on && sec.name === "break" && out.parts?.length) {
    const cy = Math.max(0, Math.floor(sec.cycle ?? 0)), form = Math.floor(rng(g.seed, "breakform", cy, sec.idx ?? 0)() * 3), n = g.steps || 16, bars = sec.bars || 16;
    const keep = (id) => id === "sub" || id === "bubble", lay = out.parts.filter((p) => !keep(p.id) && p.pattern);
    const drop = form === 1 ? (lay.find((p) => p.id === "zapfx" && p.psy_role !== "dub") ?? lay.find((p) => p.id === "sweep")) : form === 2 ? (lay.find((p) => p.id === "sweep") ?? lay.find((p) => p.id === "bed")) : null;
    if (drop && out.parts.filter((p) => !keep(p.id)).length > 1) out.parts = out.parts.filter((p) => p !== drop);
    const mel = out.parts.filter((p) => p.pattern && p.id !== "sub"), k = mel.length;
    if (k > 1 && bars >= 8) { const ROT = ["bubble", "sweep", "zapfx", "bed"], ri = (p) => { const x = ROT.indexOf(p.id); return x < 0 ? 4 : x; }; mel.sort((a, b) => ri(a) - ri(b)); mel.push(...mel.splice(0, cy % k)); const lead = 0, step = Math.max(1, Math.floor(bars / (k + 1) / 2) * 2);
      const fN = (p) => p.pattern.trim().split(/\s+/).findIndex((x) => /^[a-g]/.test(x)), l0 = Math.max(0, fN(mel[lead]));
      mel.forEach((p, i) => { const slot = (i - lead + k) % k; if (!slot) return; const q = p.pattern.trim().split(/\s+/), cut = Math.min(q.length - n, Math.ceil((l0 + 1) / n) * n + (slot - 1) * step * n);
        const z = q.slice(); for (let j = 0; j < cut; j++) z[j] = "."; if (z[cut] === "-") z[cut] = "."; if (z.some((x) => /^[a-g]/.test(x))) p.pattern = z.join(" "); else { const f = fN(p), L = q.length, sh = (Math.ceil((l0 + 1) / n) * n + (slot - 1) * n - f + L) % L; if (f >= 0 && f + sh < L) { const r = q.map((_, j) => q[(j - sh + L) % L]); if (r[0] === "-") r[0] = "."; p.pattern = r.join(" "); } } });
      out.break_tex = { ...(out.break_tex ?? {}), form, lead: mel[lead].id, drop: drop?.id ?? null }; }
  }

  const IO = g.intro_outro ?? { on: 1, forms: { "drums-and-wash": ["midbass", "midbass_ans"], "drums-and-talk": ["sweep"], "bare-drums": ["midbass", "midbass_ans", "sweep"], "call-only": ["midbass_ans", "sweep"], full: [] } };
  if (IO.on && (sec.name === "intro" || sec.name === "outro") && out.parts?.length) {
    const forms = Object.entries(IO.forms), ri = rng(g.seed, "io", g.root_hz ?? 0, g.paceSeed ?? g.bpm ?? 0, sec.name), [form, drop] = forms[Math.floor(ri() * forms.length)];
    out.parts = out.parts.filter((p) => !drop.includes(p.id)); out.io = form;
  }
  const HC = g.hand_cap ?? { ids: ["congahi", "congalo", "bongo", "wood", "wood_g", "wood_a", "wood_b"], max: 0.35, phrase_bars: 4 };
  { const T = out.tracks ?? {}, ids = HC.ids.filter((id) => Array.isArray(T[id]) && !out.poly?.[id]); if (ids.length) { const nb = Math.max(...ids.map((id) => T[id].length)), lit = (b) => ids.some((id) => /[xXo]/.test(T[id][b] ?? "")), ph = HC.phrase_bars, hr = rng(hash(`${g.seed ?? 0}|hand-cap|${sec.cycle ?? 0}|${sec.name}`));
    const phr = []; for (let q = 0; q * ph < nb; q++) phr.push(q); for (let i = phr.length - 1; i > 0; i--) { const j = Math.floor(hr() * (i + 1)); [phr[i], phr[j]] = [phr[j], phr[i]]; }
    let on = 0; for (let b = 0; b < nb; b++) if (lit(b)) on++;
    for (const q of phr) { if (on <= HC.max * nb) break; for (let b = q * ph; b < Math.min(nb, (q + 1) * ph); b++) if (lit(b)) { on--; for (const id of ids) if (T[id][b] != null) T[id][b] = T[id][b].replace(/[xXo]/g, "."); } } } }
  const PL = g.pluck_thin ?? { odds: 0.3, phrase_bars: 4, keep: 0.75 };
  for (const p of out.parts ?? []) if (p.patch?.osc1_wave === 8 && p.id !== "midbass" && p.id !== "midbass_ans" && typeof p.pattern === "string") {
    const n = g.steps || 16, t = p.pattern.trim().split(/\s+/), span = n * PL.phrase_bars, np = Math.ceil(t.length / span), pr = rng(hash(`${g.seed ?? 0}|pluck-thin|${sec.cycle ?? 0}|${sec.name}|${p.id}`)), live = []; let last = false;
    for (let q = 0; q < np; q++) { const go = !last && pr() < PL.odds; live.push(go); last = go; }
    if (!live.some(Boolean) && np > 1) live[1 + Math.floor(pr() * (np - 1))] = true;
    for (let i = 0; i < t.length; i++) if (!live[Math.floor(i / span)] || (/^[a-g]/.test(t[i]) && pr() > PL.keep)) { if (/^[a-g]/.test(t[i]) || t[i] === "-") t[i] = "."; }
    for (let i = 0; i < t.length; i++) if (t[i] === "-" && (i === 0 || t[i - 1] === ".")) t[i] = ".";
    p.pattern = t.join(" "); }
  const ECHO = g.screech_echo ?? { dry: 0.5, steps: [0.75, 3, 4, 6], from: 1.5, wet: [0.08, 0.16], fb: [0.1, 0.25] };
  const er = rng(hash(`${g.seed ?? 0}|screech-echo|${sec.cycle ?? 0}`)), eDry = er() < ECHO.dry, eStep = ECHO.steps[Math.floor(er() * ECHO.steps.length)], eWet = ECHO.wet[0] + er() * (ECHO.wet[1] - ECHO.wet[0]), eFb = ECHO.fb[0] + er() * (ECHO.fb[1] - ECHO.fb[0]);
  for (const p of out.parts ?? []) if (p.id === "screech") { if (p.patch) { p.patch.delay_wet = eDry ? 0 : r2(eWet); p.patch.delay_fb = r2(eFb); if (p.patch.delay_time && !eDry) p.patch.delay_time = Math.min(1.5, Math.round(p.patch.delay_time * eStep / ECHO.from * 1000) / 1000); }
    const dw = p.sweeps?.delay_wet; if (Array.isArray(dw)) p.sweeps.delay_wet = dw.map((x) => (typeof x === "number" ? (eDry ? 0 : Math.min(x, 0.2)) : x && typeof x === "object" ? { ...x, to: eDry ? 0 : Math.min(x.to ?? 0, 0.2) } : x)); }

  const SW = g.snarework ?? { on: 1, straight: 1, drag: 0, fill_every: 32, roll_every: 64, break_roll: 4, build: 8, into: 16, intro: "x" };
  { const AR0 = g.arc ?? [], nx0 = AR0.length ? AR0[((sec.idx ?? 0) + 1) % AR0.length] : null;
    if (SW.on && out.tracks && ["break", "lock"].includes(sec.name) && (nx0?.name ?? nx0) === (AR0.some((x) => (x?.name ?? x) === "peak") ? "peak" : "groove") && sec.bars && !(out.tracks.snare ?? []).length) out.tracks.snare = Array.from({ length: sec.bars }, () => Array(g.steps || 16).fill(".").join(" ")); }
  if (SW.on && out.tracks?.snare?.length && sec.bars) {
    const rs = rng(g.seed, "snarework", sec.cycle ?? 0, sec.name), rows = out.tracks.snare.map((r) => r.trim().split(/\s+/)), nb = rows.length, hit = (t) => /[Xx]/.test(t ?? "");
    const back = rows.some((t) => hit(t[4]) || hit(t[12])); const AR = g.arc ?? [], nxs = AR.length ? AR[((sec.idx ?? 0) + 1) % AR.length] : null, tgt = AR.some((x) => (x?.name ?? x) === "peak") ? "peak" : "groove", toPeak = (nxs?.name ?? nxs) === tgt || (sec.name === "lock" && (nxs?.name ?? nxs) === "groove"), build = SW.build ?? 4, tok = sec.name === "lock" ? (SW.lock ?? "o") : "X";
    if ((back || SW.straight) && ["lock", "groove", "peak"].includes(sec.name)) for (let b = 0; b < nb; b++) { const t = rows[b]; if (t.length < 16) continue;
      for (const st of [4, 12]) if (hit(t[st]) && t[st - 1] === "." && rs() < SW.drag) { t[st - 1] = "g"; if (rs() < 0.4 && t[st - 2] === ".") t[st - 2] = "g"; }
      if (SW.straight) for (let st = 0; st < 16; st++) t[st] = st === 4 || st === 12 ? tok : ".";
      const bar = (sec.bar0 ?? 0) + b + 1;
      if (!toPeak || b < nb - build) continue;
      const BL = bassTok(out), bOn = (st) => /^[a-g]/.test(BL[b * 16 + st] ?? ""), en = sec.energy ?? 0.5, rf = rng(g.seed, "snare-fill", sec.cycle ?? 0, b);
      if (b === nb - 1) { const len = 3 + Math.round(en * 3 + rf() * 2), from = 16 - Math.min(8, len), stride = en > 0.55 || rf() < 0.3 ? 1 : 2;
        for (let st = from; st < 16; st++) { const k = st - from; if ((15 - st) % stride) continue; t[st] = st === 15 ? "X" : bOn(st) ? "g" : k < len / 2 ? (rf() < 0.5 ? "o" : "g") : rf() < 0.35 + en * 0.4 ? "x" : "o"; } }
      else if (b === nb - 2) { const ps = [[13, 15], [14, 15], [11, 14, 15], [15], [10, 13, 15]][Math.floor(rf() * 5)]; for (const st of ps) if (t[st] === ".") t[st] = bOn(st) ? "g" : st === 15 ? "x" : "o"; } }
    if (!["lock", "groove", "peak"].includes(sec.name)) { const into = SW.into ?? 4, leave = g.ending_pick?.snare ?? SW.leave ?? 4;
      for (let b = 0; b < nb; b++) { const t = rows[b]; if (t.length < 16) continue; const on = (sec.name === "intro" && b >= nb - into) || (sec.name === "outro" && b < leave);
        for (let st = 0; st < 16; st++) t[st] = on && (st === 4 || st === 12) ? (sec.name === "intro" ? (SW.intro ?? "o") : "X") : "."; } }
    if (sec.name === "break" && toPeak && nb >= SW.break_roll + 1) for (let k = 0; k < SW.break_roll; k++) { const t = rows[nb - SW.break_roll + k]; if (t.length < 16) continue;
      const b = nb - SW.break_roll + k, BL = bassTok(out), bOn = (st) => /^[a-g]/.test(BL[b * 16 + st] ?? ""), en = sec.energy ?? 0.5, rr = rng(g.seed, "break-roll", sec.cycle ?? 0, k), last = k === SW.break_roll - 1;
      const rise = (k + 1) / SW.break_roll, run = last ? 16 - Math.max(2, Math.min(8, Math.round(2 + rr() * 4 + en * 2))) : 16, grid = rise < 0.5 ? 4 : rise < 0.8 || rr() < 0.4 ? 2 : 1;
      for (let st = 0; st < 16; st++) t[st] = st >= run ? (st === 15 || rr() < 0.4 + en * 0.3 ? "X" : "x") : st % grid ? "." : bOn(st) ? "g" : st % 4 === 0 ? "x" : rr() < 0.3 + rise * 0.4 ? "o" : "g"; }
    out.tracks.snare = rows.map((t) => t.join(" "));
  }

  const LI = g.listen ?? { on: 1, gap: ["rim", "wood", "wood_g", "wood_a", "wood_b", "congahi", "congalo", "bongo", "skank"], accent: ["hat", "shaker"] };
  if (LI.on && out.tracks && out.bass?.pattern) {
    const n = g.steps || 16, bt = bassTok(out), onset = (b, s) => { const x = bt[b * n + s]; return !!x && x !== "." && x !== "-"; };
    for (const id of LI.gap ?? []) { const rows = out.tracks[id]; if (!rows || out.poly?.[id]) continue;
      out.tracks[id] = rows.map((row, b) => row ? row.split(" ").map((x, s) => (/[xXoDdg]/.test(x) && onset(b, s) ? (x === "_" ? "_" : ".") : x)).join(" ") : row); }
    for (const id of LI.accent ?? []) { const rows = out.tracks[id]; if (!rows) continue;
      out.tracks[id] = rows.map((row, b) => row ? row.split(" ").map((x, s) => (x === "X" && onset(b, s) ? "x" : x === "x" && !onset(b, s) && s % 2 === 0 ? "X" : x)).join(" ") : row); }
  }

  const AIR = g.air ?? { on: 1, sections: ["intro", "break"], min: 2, lanes: ["shaker", "hat", "ohat"], steps: [2, 6, 10, 14], ghosts: [5, 13] };
  if (AIR.on && (AIR.sections ?? []).includes(sec.name) && out.tracks) {
    const n = g.steps || 16, cnt = (r) => (r ?? []).reduce((t, b) => t + (b ? b.split(" ").filter((x) => /[xXoDdg]/.test(x)).length : 0), 0);
    const tops = (AIR.lanes ?? []).filter((id) => out.tracks[id]), have = tops.reduce((t, id) => t + cnt(out.tracks[id]), 0), bars = sec.bars || out.tracks[tops[0]]?.length || 0;
    if (tops.length && bars && have < AIR.min * bars) { const id = tops[0], t = Array(n).fill("."), SETS = AIR.sets ?? [[AIR.steps, AIR.ghosts], [[2, 6, 10, 14], []], [[6, 14], [11]], [[2, 7, 10, 15], [5]], [[3, 6, 11, 14], [9]], [[2, 10], [6, 14]], [[6, 13], [3]]], pick = SETS[Math.floor(seeded(g.seed ?? 0, "air", sec.cycle ?? 0)() * SETS.length)];
      for (const s of pick[0] ?? []) if (s < n) t[s] = "x"; for (const s of pick[1] ?? []) if (s < n) t[s] = "g";
      out.tracks[id] = out.tracks[id].map(() => t.join(" ")); }
  }

  const FA = g.filter_arcs ?? { on: 1, skip: ["sweep"], counter: ["bed"], arcs: { intro: [0.45, 1], lock: [0.8, 1], groove: [0.92, 1.06], break: [0.55, 1.05], outro: [1, 0.4] } };
  const arc = FA.on && FA.arcs?.[sec.name];
  const LJ = FA.on ? longOpen(g, sec, FA.long ?? { lo: 0.55, min: 32, max: 64 }) : null;
  if (LJ) for (const p of out.parts ?? []) { if ((FA.skip ?? []).includes(p.id) || typeof p.patch?.cutoff !== "number") continue;
    const inv = (FA.counter ?? []).includes(p.id), f = (x) => (inv ? 2 - x : x), lim = (v) => Math.round(Math.max(60, Math.min(16000, v))), c0 = p.patch.cutoff, sw = { ...(p.sweeps ?? {}) };
    sw.cutoff = [lim(c0 * f(LJ.v0)), lim(c0 * f(LJ.v0)), ...(LJ.at < LJ.bars ? [{ at: LJ.at, bars: LJ.bars - LJ.at, to: lim(c0 * f(LJ.v1)), curve: 1 }] : [])];
    if (FA.proximity !== 0 && typeof p.patch?.reverb_wet === "number" && !inv) { const w = p.patch.reverb_wet, o = (x) => Math.round(Math.max(0, Math.min(0.65, w * (1 + (1 - x) * 1.5))) * 1000) / 1000;
      sw.reverb_wet = [o(LJ.v0), o(LJ.v0), ...(LJ.at < LJ.bars ? [{ at: LJ.at, bars: LJ.bars - LJ.at, to: o(LJ.v1), curve: 1 }] : [])]; }
    p.sweeps = sw; }
  else if (arc) for (const p of out.parts ?? []) { if ((FA.skip ?? []).includes(p.id) || typeof p.patch?.cutoff !== "number") continue;
    const d = 0.5 + 0.5 * rng(g.seed, "farc", sec.cycle ?? 0, sec.name, p.id)(), inv = (FA.counter ?? []).includes(p.id), f = (x) => 1 + ((inv ? 2 - x : x) - 1) * d, lim = (v) => Math.round(Math.max(60, Math.min(16000, v)));
    const sw = { ...(p.sweeps ?? {}) }, c = sw.cutoff;
    sw.cutoff = c ? [lim(c[0] * f(arc[0])), lim(c[1] * f(arc[1])), ...c.slice(2)] : [lim(p.patch.cutoff * f(arc[0])), lim(p.patch.cutoff * f(arc[1]))];
    if (FA.proximity !== 0 && typeof p.patch?.reverb_wet === "number" && !inv) { const w = p.patch.reverb_wet, o = (x) => Math.round(Math.max(0, Math.min(0.65, w * (x >= 1 ? 1 - (x - 1) * 1.5 : 1 + (1 - x) * 1.5))) * 1000) / 1000; sw.reverb_wet = [o(f(arc[0])), o(f(arc[1]))]; }
    p.sweeps = sw; }

  { const DD = g.dub_accel ?? { on: 1, sections: ["groove", "peak"], bars: 2, wet: [0.12, 0.3], fb: [0.55, 0.72] }, hook = (out.parts ?? []).find((p) => p.id === g.melody?.lead_id);
    if (DD.on && hook && (DD.sections ?? []).includes(sec.name) && sec.bars > DD.bars * 2) { const e = c01(sec.energy), at = sec.bars - DD.bars, P = hook.patch ?? {}, dt = +P.delay_time || 60 / (sec.bpm || 134) * 0.75, w0 = +P.delay_wet || 0, f0 = +P.delay_fb || 0.3;
      hook.sweeps = { ...(hook.sweeps ?? {}), delay_time: [dt, dt, { at, bars: DD.bars, to: dt / 4, curve: 2 }], delay_wet: [w0, w0, { at, bars: DD.bars, to: Math.max(w0, DD.wet[0] + (DD.wet[1] - DD.wet[0]) * e), curve: 1 }], delay_fb: [f0, f0, { at, bars: DD.bars, to: Math.max(f0, DD.fb[0] + (DD.fb[1] - DD.fb[0]) * e), curve: 1 }] }; } }
  const ANS0 = (() => { const J = g.melody?.jobs ?? {}, id = Object.keys(J).find((k) => J[k]?.job === "answer"), q = id && ((out.parts ?? []).find((p) => p.id === id) ?? (typeof ALL !== "undefined" ? ALL : []).find((p) => p.id === id)); return q?.pattern ? { id, pattern: q.pattern } : null; })();

  const RS = g.restraint ?? { on: 1, sections: ["lock", "groove", "peak"], base: 3, span: 10, keep: ["kick", "snare", "hat", "midbass", "zapfx", "wall"] };
  if (RS.on && (RS.sections ?? []).includes(sec.name) && typeof g.axes?.density === "number" && out.tracks) {
    const live = (r) => (r ?? []).some((b) => b && /[^._\s]/.test(b)), cap = Math.round((RS.base ?? 4) + (RS.span ?? 7) * c01(g.axes.density)) - (out.bass?.pattern ? 1 : 0);
    const els = [...Object.keys(out.tracks).filter((id) => live(out.tracks[id])).map((id) => ({ id, d: 1 })), ...(out.parts ?? []).filter((p) => p.id !== "zapfx").map((p) => ({ id: p.id, d: 0 }))];
    if (els.length > cap) { const rr = rng(g.seed, "restraint", sec.cycle ?? 0), keep = RS.keep ?? [], floor = new Set((out.parts ?? []).filter((p) => p.floor || p.id === freeMo).map((p) => p.id)), pri = (e) => { const i = keep.indexOf(e.id); return i >= 0 ? i - 100 : floor.has(e.id) ? -50 : rr(); };
      const drop = new Set(els.map((e) => ({ e, k: pri(e) })).sort((x, y) => x.k - y.k).slice(cap).map((x) => x.e.id)); for (const id of floor) drop.delete(id);
      { const mel = (out.parts ?? []).filter((p) => p.id !== "sub" && p.pattern); if (mel.length && mel.every((p) => drop.has(p.id))) drop.delete(mel[Math.floor(rr() * mel.length)].id); }
      for (const id of drop) if (out.tracks[id]) out.tracks[id] = out.tracks[id].map((b) => (b ? b.replace(/[^\s]/g, ".") : b));
      out.parts = (out.parts ?? []).filter((p) => !drop.has(p.id)); } }
  if (RS.on && (RS.sections ?? []).includes(sec.name) && typeof g.axes?.density === "number" && out.tracks) {
    const thin = c01(1 - g.axes.density / (RS.thin_below ?? 0.45)), n = g.steps || 16, rt = rng(g.seed, "restraint-thin", sec.cycle ?? 0), keepHat = thin >= (RS.half_at ?? 0.35) ? (RS.hat_keep_half ?? [6, 14]) : (RS.hat_keep ?? [2, 6, 10, 14]);
    if (thin > 0) for (const id of RS.thin_lanes ?? ["hat", "ohat", "shaker", "snare"]) { const rows = out.tracks[id]; if (!rows) continue;
      out.tracks[id] = rows.map((row) => row ? row.split(" ").map((x, st) => { if (!/[xXoDdg]/.test(x)) return x; if (id === "snare") return (x === "g" || x === "o") && rt() < thin ? "." : x; return keepHat.includes(st % n) || rt() >= thin ? x : "."; }).join(" ") : row); } }
  lateCap(g, sec, out);

  { const LT = g.lead_trade ?? { on: 1, sections: ["groove", "peak"], turns: [2, 4], short: { groove: 0.35, peak: 0.65 } }, hook = (out.parts ?? []).find((p) => p.id === g.melody?.lead_id), own = (out.parts ?? []).find((p) => p.id === ANS0?.id && !p.via_hook && p !== hook), n = g.steps || 16, bars = sec.bars | 0, note = (t) => /^[a-g]/.test(t ?? "");
    const A0 = ANS0 ?? (hook?.pattern && (LT.self ?? ["peak"]).includes(sec.name) ? { id: null, pattern: (() => { const X = hook.pattern.trim().split(/\s+/), rot = (LT.rot ?? [2, 3, 6])[Math.floor(rng(g.seed, "lead-trade-rot", sec.cycle ?? 0)() * (LT.rot ?? [2, 3, 6]).length)]; return X.map((_, i) => X[Math.floor(i / n) * n + ((i % n) + n - rot) % n] ?? ".").join(" "); })() } : null);
    if (LT.on && A0 && hook?.pattern && (LT.sections ?? []).includes(sec.name) && bars >= 8) { const H = hook.pattern.trim().split(/\s+/), Q = A0.pattern.trim().split(/\s+/), has = (X, b) => X.slice(b * n, b * n + n).some(note), qb = [], hb = [];
      for (let b = 0; b < bars; b++) { if (has(Q, b)) qb.push(b); if (has(H, b)) hb.push(b); }
      if (qb.length && hb.length) { const T = rng(g.seed, "lead-trade", sec.cycle ?? 0)() < (LT.short?.[sec.name] ?? 0.5) ? LT.turns[0] : LT.turns[1], HN = Array(bars * n).fill("."), AN = Array(bars * n).fill("."), ab = []; let qi = 0, hi = 0;
        for (let t0 = 0; t0 < bars; t0 += T) { const ans = Math.floor(t0 / T) % 2 === 1, end = Math.min(bars, t0 + T), dead = !ans && ![...Array(end - t0).keys()].some((k) => has(H, t0 + k));
          for (let b = t0; b < end; b++) { const src = ans ? qb[qi++ % qb.length] : dead || !has(H, b) ? hb[hi++ % hb.length] : b, X = ans ? Q : H, D = ans ? AN : HN; if (ans) ab.push(b); for (let i = 0; i < n; i++) D[b * n + i] = X[src * n + i] ?? "."; } }
        for (const D of [HN, AN]) for (let i = 0; i < D.length; i++) if (D[i] === "-" && (i % (n * T) === 0 || D[i - 1] === ".")) D[i] = ".";
        if (own) { hook.pattern = HN.join(" "); own.pattern = AN.join(" "); } else { hook.pattern = HN.map((x, i) => (note(AN[i]) || AN[i] === "-" ? AN[i] : x)).join(" "); answerColour(g, hook, ab); (out.arrange ??= {}).answer_in_hook = ab.length; out.arrange.answer_bars = ab; }
        (out.arrange ??= {}).lead_trade = { turn: T, voices: own ? 2 : 1, answer_bars: ab.length }; } } }

  { const hook = (out.parts ?? []).find((p) => p.id === g.melody?.lead_id); const own = (out.parts ?? []).find((p) => p.id === ANS0?.id); if (own?.via_hook) out.parts = out.parts.filter((p) => p !== own); if (ANS0 && hook?.pattern && !out.arrange?.lead_trade) { const n = g.steps || 16, H = hook.pattern.trim().split(/\s+/), Q = ANS0.pattern.trim().split(/\s+/), note = (t) => /[a-g]/.test(t ?? ""); let moved = 0;
    const O = own && !own.via_hook ? (own.pattern ?? "").trim().split(/\s+/) : null; for (let b0 = 0; b0 < H.length; b0 += n) if (!H.slice(b0, b0 + n).some(note) && Q.slice(b0, b0 + n).some(note) && !(O && O.slice(b0, b0 + n).some(note))) { for (let i = b0; i < b0 + n && i < H.length; i++) H[i] = Q[i] ?? "."; moved++; (hook.__ab ??= []).push(b0 / n); }
    if (moved) { hook.pattern = H.join(" "); (out.arrange ??= {}).answer_in_hook = moved; out.arrange.answer_bars = [...(hook.__ab ?? [])]; answerColour(g, hook, hook.__ab ?? []); } delete hook.__ab; } }
  const CT = g.contrast ?? { on: 1, lock_hat: [6, 14], thin_in: ["lock", "outro"], groove_perc: ["congahi", "wood_a", "wood", "rim", "bongo", "congalo"], groove_steps: [3, 11], groove_tail: [15], tail_every: 4, hit: "o" };
  if (CT.on && out.tracks) { const n = g.steps || 16, live = (r) => (r ?? []).some((b) => b && /[xXoDdg]/.test(b));
    if ((CT.thin_in ?? ["lock"]).includes(sec.name) && out.tracks.hat && live(out.tracks.hat)) { const thin = out.tracks.hat.map((b) => b ? b.split(" ").map((x, st) => /[xXoDdg]/.test(x) && !(CT.lock_hat ?? []).includes(st % n) ? "." : x).join(" ") : b); if (live(thin)) out.tracks.hat = thin; }
    if (sec.name === "groove" && !(CT.groove_perc ?? []).some((id) => live(out.tracks[id]))) { const id = (CT.groove_perc ?? []).find((k) => out.tracks[k]);
      if (id) out.tracks[id] = out.tracks[id].map((b, i) => { if (b == null) return b; const t = Array(n).fill(out.tracks[id].ring ? "_" : "."); for (const s of CT.groove_steps ?? []) if (s < n) t[s] = CT.hit ?? "o"; if (i % (CT.tail_every ?? 4) === (CT.tail_every ?? 4) - 1) for (const s of CT.groove_tail ?? []) if (s < n) t[s] = CT.hit ?? "o"; return t.join(" "); }); } }
  const BTZ = sec.name === "break" && out.bass?.pattern ? out.bass.pattern : null;
  out.contour = contour(g, sec, out, DROP);
  if (!out.contour?.pre) preClimax(g, sec, out, out.bass, out.parts ?? []);

  const MO = g.phrase_motion ?? { on: 1, sections: ["groove", "peak"], every: 4 };
  if (MO.on && out.tracks && (MO.sections ?? []).includes(sec.name)) { const n = g.steps || 16, rm = rng(g.seed, "motion", sec.cycle ?? 0), pick = (a) => a[Math.floor(rm() * a.length)];
    const HB = g.track_info?.habit, own = (v, a) => (HB && rm() < 0.75 ? v : pick(a)), bH = own(HB?.hat_answer, [7, 9, 11, 13]), cH = own(HB?.hat_pick, [13, 15]), cS = own(HB?.ghost, [14, 15, 11]), oS = own(HB?.lift, [10, 6, 14]), set = (id, b, st, v) => { const rows = out.tracks[id]; if (!rows || rows[b] == null) return; const t = rows[b].split(" "); if (st < t.length && t[st] === ".") { t[st] = v; rows[b] = t.join(" "); } }; const RK = { ".": 0, g: 1, o: 2, x: 3, X: 4 }, lift = (id, b, st, v) => { const rows = out.tracks[id]; if (!rows || rows[b] == null) return; const t = rows[b].split(" "); if (st < t.length && (RK[t[st]] ?? 9) < RK[v]) { t[st] = v; rows[b] = t.join(" "); } };
    const bars = out.tracks.kick?.length ?? 0, ev = HB?.every ?? MO.every ?? 4;
    for (let b = 0; b < bars; b++) { const q = b % ev;
      if (q === 1) set("hat", b, bH, "x");
      if (q === ev - 1) { const rp = rng(g.seed, "turn-fill", sec.cycle ?? 0, b), en = sec.energy ?? 0.5, BL = bassTok(out), bOn = (st) => /^[a-g]/.test(BL[b * n + st] ?? ""), HT = g.track_info?.habit; let len = rp() < (HT ? HT.fill_odds * (0.6 + 0.8 * en) : en) ? 1 + Math.floor(rp() * (1 + en * 4 * (HT?.fill_len ?? 1))) : 1, end = HT && rp() < 0.7 ? HT.fill_end : rp() < 0.5 ? 15 : rp() < 0.5 ? 14 : 11;
        { const ab = (sec.bar0 ?? 0) + b + 1, FH = g.fill_tiers ?? { t16: 2, t8: 1, t4: 0.4 }; len = ab % 16 === 0 ? len + FH.t16 : ab % 8 === 0 ? len + FH.t8 : Math.max(1, Math.round(len * FH.t4)); var tier = ab % 16 === 0 ? 2 : ab % 8 === 0 ? 1 : 0; }
        set("hat", b, bOn(cH) ? (cH === 15 ? 13 : 15) : cH, "x");
        for (let k = 0; k < len; k++) { const st = end - k * (rp() < 0.25 ? 2 : 1); if (st < (tier === 2 ? 4 : 8)) break; const v = tier === 2 ? (k === 0 ? "X" : k < 3 ? "x" : "o") : tier === 1 ? (k === 0 ? "x" : "o") : k === 0 && en > 0.6 && rp() < 0.5 ? "o" : "g"; if (tier) lift("snare", b, st, v); else set("snare", b, st, v); }
        if (len > 2 && rp() < en * 0.5) set("hat", b, end - len, "o"); }
      if (b % (ev * 2) === ev * 2 - 1) set("ohat", b, oS, "o"); } }
  const HL = g.hat_listen ?? { on: 1, sections: ["groove", "peak", "outro"] };
  if (HL.on && out.tracks?.hat && (HL.sections ?? []).includes(sec.name)) { const n = g.steps || 16, BL = bassTok(out), K = out.tracks.kick ?? [], en = sec.energy ?? 0.5;
    out.tracks.hat = out.tracks.hat.map((row, b) => { if (!row || !/[xXo]/.test(row)) return row; const t = row.split(" "), k = (K[b % (K.length || 1)] ?? "").split(" "), rh = rng(g.seed, "hat-listen", sec.cycle ?? 0, b), onB = (i) => /^[a-g]/.test(BL[b * n + i] ?? "");
      for (let i = 0; i < n; i++) { if (/[xX]/.test(t[i]) && onB(i) && rh() < 0.6) t[i] = "o";
        else if (t[i] === "." && !onB(i) && !/[xXo]/.test(k[i] ?? "") && onB((i + n - 1) % n) && rh() < 0.25 + en * 0.4) t[i] = i % 2 ? "g" : "o"; }
      return t.join(" "); }); }

  const SG = g.snare_floor ?? { on: 1, sections: ["lock", "groove", "peak"], steps: [4, 12], hit: "x" };
  if (SG.on && out.tracks && (SG.sections ?? []).includes(sec.name)) { const n = g.steps || 16, rows = out.tracks.snare, bars = sec.bars || (out.tracks.kick?.length ?? 0);
    if (bars && !(rows ?? []).some((b) => b && /[xXoDdg]/.test(b))) out.tracks.snare = Array.from({ length: bars }, () => { const t = Array(n).fill("."); for (const st of SG.steps ?? []) if (st < n) t[st] = SG.hit ?? "x"; return t.join(" "); }); }
  if (["lock", "groove", "peak"].includes(sec.name)) { const n = g.steps || 16, on = (x) => /^[a-g]/.test(x);
    for (const p of out.parts ?? []) { if (!["acid", "midbass"].includes(p.id) || !p.pattern) continue;   const t = p.pattern.trim().split(/\s+/), nb = Math.floor(t.length / n), lit = (b) => b >= 0 && b < nb && t.slice(b * n, b * n + n).some(on);
      let cut = 0; for (let b = 0; b < nb; b++) if (lit(b) && !lit(b - 1) && !lit(b + 1)) { for (let j = b * n; j < b * n + n; j++) t[j] = "."; if (t[b * n + n] === "-") for (let j = b * n + n; t[j] === "-"; j++) t[j] = "."; cut++; }
      if (cut) p.pattern = t.join(" "); }
    out.parts = (out.parts ?? []).filter((p) => !["acid", "midbass", "zapfx"].includes(p.id) || !p.pattern || /(^|\s)[a-g]/.test(p.pattern)); }
  if (sec.name === "outro" && out.bass?.pattern) { const n = g.steps || 16, bt = bassTok(out), nb = Math.floor(bt.length / n), on = (row) => /^[a-g]/.test(row);
    const sounding = (b) => bt.slice(b * n, b * n + n).some(on) || Object.values(out.tracks ?? {}).some((r) => Array.isArray(r) && /[A-Za-z1-9]/.test(r[b] ?? "")) || (out.parts ?? []).some((p) => p.pattern && p.pattern.trim().split(/\s+/).slice(b * n, b * n + n).some(on));
    let last = -1; for (let b = 0; b < nb; b++) if (sounding(b)) last = b;
    const src = []; for (let b = last; b >= 0 && src.length < 2; b--) if (bt.slice(b * n, b * n + n).some(on)) src.unshift(b);
    if (src.length && nb - 1 - last > 1) { for (let b = last + 1, k = 0; b < nb; b++, k++) { const from = src[k % src.length]; for (let j = 0; j < n; j++) bt[b * n + j] = bt[from * n + j]; } out.bass.pattern = bt.join(" "); out.outro_carry = nb - 1 - last; } }
  const OT = g.outro_tail ?? { on: 1, groups: { "kick-alone": [["kick"]], "bass-last": [["bass"], ["bass", "midbass"]], "hats-trail": [["hat"], ["shaker"], ["hat", "shaker"], ["hat", "ohat"]], "wash-out": [["sweep"], ["bubble"], ["acid"], ["midbass_ans"], ["sweep", "bubble"]], "dub-dissolve": [["rim"], ["skank"], ["wood"], ["congahi"], ["congalo"], ["shaker"], ["rim", "bass"]], "hard-stop": [[]] }, bars: [1, 4] };
  if (OT.on && sec.name === "outro" && g.ending_pick && out.tracks) {
    const n = g.steps || 16, T = out.tracks, nb = sec.bars || (T.kick?.length ?? 0), re = rng(g.seed, "outro-tail", sec.cycle ?? 0, g.ending_pick.name), en = sec.energy ?? 0.3, on = (x) => /^[a-g]/.test(x), hit = (r) => !!r && /[xXo]/.test(r);
    const toks = (p) => p.pattern.trim().split(/\s+/), P = (out.parts ?? []).filter((p) => typeof p.pattern === "string"), BT = out.bass?.pattern ? toks(out.bass) : null;
    const has = (id) => id === "bass" ? !!BT?.some(on) : Array.isArray(T[id]) ? T[id].some(hit) : P.some((p) => p.id === id && toks(p).some(on));
    const CL = OT.classes ?? [[["kick"], ["bass"], ["bass", "midbass"], ["rim", "bass"]], [["hat"], ["shaker"], ["hat", "shaker"], ["hat", "ohat"], ["rim"], ["wood"], ["congahi"], ["congalo"]], [["sweep"], ["bubble"], ["acid"], ["midbass_ans"], ["sweep", "bubble"], ["skank"]]];
    const off = hash(String(g.seed ?? 0) + "outro-class") % 3, cof = (c) => (((c + Math.floor(c * 0.6180339887) + off) % 3) + 3) % 3, cy = sec.cycle ?? 0, ci = cof(cy), pi = cof(cy - 1), same = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
    const mine = (OT.groups[g.ending_pick.name] ?? []).filter((grp) => grp.length && grp.every(has) && CL[ci].some((c) => same(c, grp))), cls = CL[ci].filter((grp) => grp.every(has)), ni = cof(cy + 1), av = (k) => CL[k].filter((grp) => grp.every(has)), free = [0, 1, 2].filter((k) => k !== ci && k !== pi && k !== ni).flatMap(av), A = [0, 1, 2].map(av).filter((x) => x.length), alt = free.length ? free : A.length > 1 ? [[...new Set([...A[A.length - 1][Math.floor(re() * A[A.length - 1].length)], ...A[0][Math.floor(re() * A[0].length)]])]] : A.flat();
    const hs = g.ending_pick.name === "hard-stop" && ci === 0 && T.kick?.some(hit), pool0 = hs ? [[]] : mine.length ? mine : cls.length ? cls : alt.length ? alt : [["kick"]], pool = pool0.length > 1 ? pool0.filter((grp) => !(grp.length === 1 && grp[0] === "hat")) : pool0, keep = pool[Math.floor(re() * pool.length)];
    const tb = hs ? 1 : Math.max(Math.max(2, OT.bars[0]), Math.min(OT.bars[1], Math.round(1 + en * 4 + re() * 2))), from = Math.max(1, nb - tb);
    const fillRow = (arr, b0, lit) => { let src = -1; for (let b = b0 - 1; b >= 0; b--) if (lit(b)) { src = b; break; } return src; };
    for (const [id, rows] of Object.entries(T)) { if (!Array.isArray(rows)) continue; const quiet = rows.ring ? "_" : ".";
      if (keep.includes(id)) { const src = fillRow(rows, from, (b) => hit(rows[b])); for (let b = from; b < nb; b++) if (rows[b] != null && !hit(rows[b]) && src >= 0) rows[b] = rows[src]; }
      else for (let b = from; b < nb; b++) if (rows[b] != null) { const t = rows[b].split(" "); for (let st = 0; st < t.length; st++) t[st] = hs && b === from && st === 0 && id === "kick" ? t[st] : quiet; rows[b] = t.join(" "); } }
    const tail = (t, kept) => { const lit = (b) => t.slice(b * n, b * n + n).some(on);
      if (kept) { const src = fillRow(t, from, lit); if (src >= 0) for (let b = from; b < nb; b++) if (!lit(b)) for (let j = 0; j < n; j++) t[b * n + j] = t[src * n + j]; }
      else for (let i = from * n; i < Math.min(t.length, nb * n); i++) if (!(hs && i === from * n && on(t[i]))) t[i] = "."; return t.join(" "); };
    if (BT) out.bass.pattern = tail(BT, keep.includes("bass"));
    for (const p of P) p.pattern = tail(toks(p), keep.includes(p.id));
    out.outro_tail = { keep, bars: tb, cls: ci, prev: pi };
  }
  const SPR = Math.max(SPACE.lo, Math.min(SPACE.hi, (g.melody?.space ?? 1) / SPACE.ref));
  for (const p of out.parts ?? []) { if (!SPACE.ids.includes(p.id)) continue; p.patch ??= {}; const q = p.patch, S0 = SPACE.seed[p.id]; if (S0) { if (typeof q.reverb_wet !== "number") q.reverb_wet = S0[0]; if (typeof q.delay_wet !== "number") q.delay_wet = S0[1]; } const sc = (k, m) => { if (typeof q[k] === "number") q[k] = Math.round(Math.min(m, q[k] * SPR + (S0 ? S0[k === "reverb_wet" ? 0 : 1] : 0) * Math.max(0, SPR - 1) * (q[k] ? 0 : 1)) * 1000) / 1000; if (Array.isArray(p.sweeps?.[k])) p.sweeps[k] = p.sweeps[k].map((v) => (typeof v === "number" ? Math.round(Math.min(m, v * SPR) * 1000) / 1000 : v)); };
    sc("reverb_wet", SPACE.reverb_max); sc("delay_wet", SPACE.delay_max); }
  const BC = g.melody?.parts?.bubble?.wet_cap ?? g.bubble_cap ?? { reverb: 0.22, delay: 0.12, fb: 0.3, reso: 0.45, pitch: 120 }, BW = Math.max(SPACE.cap_lo, Math.min(SPACE.cap_hi, SPR));
  for (const p of out.parts ?? []) { if (p.id !== "bubble" || !p.patch) continue; const q = p.patch, cl = (k, m) => { if (typeof q[k] === "number") q[k] = Math.min(q[k], m); if (Array.isArray(p.sweeps?.[k])) p.sweeps[k] = p.sweeps[k].map((v) => (typeof v === "number" ? Math.min(v, m) : v)); };
    cl("reso", BC.reso ?? 0.45); cl("reverb_wet", (BC.reverb ?? 0.22) * BW); cl("delay_wet", (BC.delay ?? 0.12) * BW); cl("delay_fb", BC.fb ?? 0.3); if (typeof q.lfo1_pitch === "number") q.lfo1_pitch = Math.min(q.lfo1_pitch, BC.pitch ?? 120);
    if (sec.name === "break" && q.phaser > 0 && !p.sweeps?.phaser) { const h = Math.floor((sec.bars | 0) / 2), ph = q.phaser; p.sweeps = { ...(p.sweeps ?? {}), phaser: [0, 0, { at: h, bars: BREAK_PHASER_DRIFT_BARS, to: ph, curve: 1 }, { at: h + BREAK_PHASER_DRIFT_BARS, bars: sec.bars, to: ph, curve: 0 }] }; } }
  if (out.bass && typeof g.axes?.lowend === "number") { const l = c01(g.axes.lowend); if (typeof out.bass.gain === "number") out.bass.gain = Math.round(out.bass.gain * (0.8 + 0.4 * l) * 1000) / 1000; if (typeof out.bass.cutoff === "number") out.bass.cutoff = Math.round(out.bass.cutoff * (0.75 + 0.5 * l)); }
  { const br = Math.max(0.4, Math.min(1.8, +g.melody?.brightness || 1)); if (out.bass && typeof out.bass.cutoff === "number") out.bass.cutoff = Math.round(out.bass.cutoff * Math.sqrt(br)); out.bright_air = Math.max(-0.3, Math.min(0.3, (br - 1) * 0.5)); }
  out.kit_air_bias = Math.round(Math.max(-0.6, Math.min(0.6, (SPR - 1) * 0.3 + (out.bright_air ?? 0))) * 1000) / 1000;
  out.parts = (out.parts ?? []).filter((p) => typeof p.pattern !== "string" || p.events?.length || /(^|\s)[a-g]/.test(p.pattern));
  { const TR = TRIPLET; if (TR.on && TR.sections.includes(sec.name) && TR.styles.includes(g.track_info?.style) && !(out.parts ?? []).some((p) => p.id === "screech")) {
    const rr = seeded(g.seed ?? 0, "triplet", sec.cycle ?? 0, sec.name), every = rr() < 0.5 ? 2 : 4, bars = sec.bars || 16, n = 24, t = Array(bars * n).fill("."), sc = Array.isArray(g.scale) && g.scale.length ? g.scale : SCALES[g.scale] ?? [0, 2, 3, 5, 7, 8, 10], root = Math.round(69 + 12 * Math.log2((g.root_hz || 49) / 440)) % 12, en = c01(sec.energy ?? 0.5);
    const nm = (m) => NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1), base = 12 * TR.octave + root, up = rr() < 0.5; let runs = 0;
    for (let b = TR.phrase * every - 1; b < bars; b += TR.phrase * every) { const d0 = Math.floor(rr() * sc.length); for (let k = 0; k < 6; k++) { const d = up ? d0 + k : d0 + 5 - k, m = base + sc[((d % sc.length) + sc.length) % sc.length] + 12 * Math.floor(d / sc.length); t[b * n + 12 + 2 * k] = nm(m); } runs++; }
    if (runs) out.parts = [...(out.parts ?? []), { id: "screech", voice: "screech_song12", fallback: "screech_song12", grid: 6, pattern: t.join(" "), gain: TR.gain, patch: { osc1_wave: 5, osc2_mix: 0, a: 0.003, d: 0.12, s: 0.3, r: 0.15, filter_mode: 0, cutoff: 6000, reso: 0.05, drive: 0, post_drive: 0, tape: 0, chorus: 0, phaser: 0, hpf: Math.round((g.root_hz || 49) * 6), role_db: TR.role_db, reverb_wet: Math.round((0.1 + 0.15 * (1 - en)) * 100) / 100, delay_wet: 0 }, triplet: runs }]; } }
  { const PP = g.melody?.peak_pad; if (PP && (PP.sections ?? ["peak"]).includes(sec.name)) out.parts = peakPad(g, sec, PP, out.parts ?? []); }
  glides(g, sec, out);
  phrase(g, sec, out);

  { const n = g.steps || 16, bars = sec.bars | 0, T = out.tracks ?? {}, on = (x) => /^[a-g]/.test(x ?? "");

    if (["intro", "outro"].includes(sec.name) && Array.isArray(T.kick)) T.kick = T.kick.map((row) => { if (row == null) return row; const t = row.split(" "); for (let i = 0; i < t.length; i += 4) if (!/[xXo]/.test(t[i])) t[i] = i ? "x" : "X"; return t.join(" "); });
    if (sec.name === "intro" && bars > 24) for (const p of out.parts ?? []) { if (!p.pattern) continue; const t = p.pattern.trim().split(/\s+/); for (let i = 0; i < Math.min(t.length, 16 * n); i++) t[i] = "."; let q = 16 * n; while (t[q] === "-") t[q++] = "."; p.pattern = t.join(" "); }

    if (["lock", "groove", "peak"].includes(sec.name) && out.bass?.pattern) { const bt = bassTok(out), lead = (out.parts ?? []).find((p) => p.id === g.melody?.lead_id) ?? (out.parts ?? []).find((p) => p.id === "acid");
      if (lead?.pattern) { const t = lead.pattern.trim().split(/\s+/); let moved = 0;
        for (let i = 0; i < t.length; i++) { if (!on(t[i]) || !on(bt[i])) continue; const end = (Math.floor(i / n) + 1) * n; let j = i + 1; while (j < end && (t[j] !== "." || on(bt[j]))) j++;
          if (j < end) { t[j] = t[i]; } t[i] = "."; let q = i + 1; while (t[q] === "-") t[q++] = "."; moved++; }
        if (moved) { lead.pattern = t.join(" "); out.interlock = moved; } } }

    if (out.turn?.floor && ["lock", "groove", "peak"].includes(sec.name) && Array.isArray(T.snare)) for (let b = 7; b < bars; b += 8) { const row = T.snare[b]; if (row == null || (b % 16 === 15 && sec.name !== "lock")) continue; const t = row.split(" "); if (t.length !== n || !t.some((x) => /[xXo]/.test(x))) continue;
      const rf = R("fill8", b), en = sec.energy ?? 0.5, len = 2 + Math.floor(rf() * (1 + 2 * en)); let st = n - 1; for (let k = 0; k < len && st >= n / 2; k++) { if (t[st] === ".") t[st] = k ? (rf() < en ? "o" : "g") : "x"; st -= rf() < 0.3 ? 2 : 1; } T.snare[b] = t.join(" "); }
    if (["groove", "peak"].includes(sec.name) && Array.isArray(T.snare)) for (let b = 15; b < bars; b += 16) { if (T.snare[b] == null) continue; const t = T.snare[b].split(" ");
      if ((b + 1) % 32 === 0 && b < bars - 1) { const rr = R("loop-roll", b), from = rr() < 0.5 ? 8 : 10; for (let st = from; st < 16; st++) { if (st < 12 && st % 2) continue; t[st] = st === 15 ? "X" : st >= 13 ? "x" : rr() < 0.5 ? "o" : "g"; } T.snare[b] = t.join(" "); continue; }
      if (t.slice(12).filter((x) => /[xXo]/.test(x)).length >= 2) continue; t[12] = "x"; t[14] = "x"; t[15] = "X"; T.snare[b] = t.join(" "); } }

  if (["lock", "groove", "peak"].includes(sec.name) && (sec.bars | 0) >= 16) { const rs = R("space-trade"), live = (out.parts ?? []).filter((p) => p.patch && !["zapfx", "bed", "sweep"].includes(p.id) && /[a-g]/.test(p.pattern ?? ""));
    live.forEach((p, i) => { const wet = Math.round((0.16 + 0.14 * rs()) * 100) / 100, side = (i + Math.floor(rs() * 2)) % 2, gs = [];
      for (let b = side * 8; b < (sec.bars | 0); b += 16) gs.push({ at: b, bars: Math.min(8, (sec.bars | 0) - b), to: wet, curve: 0 });
      p.patch.reverb_wet = 0; p.sweeps = { ...(p.sweeps ?? {}), reverb_wet: [0, 0, ...gs] }; p.space_trade = side ? "b" : "a"; }); }

  for (const p of out.parts ?? []) { if (["zapfx", "bed", "wall", "sweep"].includes(p.id) || !p.patch) continue; const dw = p.sweeps?.delay_wet, throws = Array.isArray(dw) && dw.some((x) => x && typeof x === "object");
    if (!throws && +p.patch.delay_wet > 0.03) { p.patch.delay_wet = 0.03; if (p.sweeps) delete p.sweeps.delay_wet; } }
  journey(sec, out);
  if (BTZ) bassTease(g, sec, out, BTZ);
  shadow(g, sec, R, out);
  handFollow(g, sec, out);
  answerGap(sec, out, g.steps || 16);
  groove(g, sec, out);
  fourBar(g, sec, out);
  return out;
}

function bassTease(g, sec, out, src) {
  const n = g.steps || 16, bars = sec.bars | 0, A = g.arc ?? [], nx = A.length ? A[((sec.idx ?? 0) + 1) % A.length] : null;
  if (!["peak", "groove"].includes(nx?.name ?? nx) || bars < 4 || !out.bass?.pattern) return;
  const S = src.trim().split(/\s+/), t = out.bass.pattern.trim().split(/\s+/), NT = /^[a-g]/, pre = Math.max(0, Math.min(n, Math.round(g.character?.arrange?.drop?.pre ?? 4)));
  const pool = S.filter((x) => NT.test(x)); if (!pool.length) return; let pi = 0;
  const soft = (x) => x.replace(/[!~?]+$/g, "").replace(/[!~]/g, "") + "?", placed = [];
  for (const [k, steps] of [[2, [0, 8]], [1, [0, 4, 8, 12]]]) { const b = bars - k;
    for (const st of steps) { if (k === 1 && st >= n - pre) continue; const i = b * n + st; if (i >= t.length) continue;
      const own = S.slice(i, i + 4).find((x) => NT.test(x)); t[i] = soft(own ?? pool[pi++ % pool.length]); if (t[i + 1] === "-") t[i + 1] = "."; placed.push(b + ":" + st); } }
  out.bass.pattern = t.join(" "); (out.arrange ??= {}).bass_tease = placed;
}

function longOpen(g, sec, L) {
  if (!["lock", "groove"].includes(sec.name)) return null; const A = g.arc ?? [], N = A.length; if (!N) return null;
  const nm = (i) => A[i]?.name ?? A[i], bl = (i) => +(A[i]?.bars ?? 0), pos = ((sec.idx ?? 0) % N + N) % N; let a = pos, z = pos;
  while (a > 0 && ["lock", "groove"].includes(nm(a - 1))) a--; while (z + 1 < N && ["lock", "groove"].includes(nm(z + 1))) z++;
  if (!["break", "peak"].includes(nm(z + 1))) return null;
  let s0 = 0, E = 0; for (let i = a; i <= z; i++) { if (i < pos) s0 += bl(i); E += bl(i); } const bars = sec.bars | 0; if (!bars || !E) return null;
  const len = Math.min(E, Math.max(L.min, Math.min(L.max, E))), W = E - len, v = (b) => (b <= W ? L.lo : L.lo + (1 - L.lo) * Math.min(1, (b - W) / len));
  return { v0: v(s0), v1: v(s0 + bars), at: Math.max(0, Math.min(bars, W - s0)), bars, len };
}
function answerGap(sec, out, n) {
  const z = ["lock", "groove", "peak"].includes(sec.name) && (out.parts ?? []).find((p) => p.id === "zapfx" && !p.climax && p.pattern), B = bassTok(out), on = (x) => /^[a-g]/.test(x ?? "");
  if (!z || B.length < n) return;
  const T = z.pattern.trim().split(/\s+/);
  for (let b = 0; b < Math.floor(T.length / n); b++) { const o = b * n, zs = [], bn = (st) => on(B[o + st]); let lo = -1; for (let st = 0; st < n; st++) { if (on(T[o + st])) zs.push(st); if (bn(st)) lo = st; }
    if (!zs.length || zs[0] > lo || ((out.chordChanges ?? []).includes(b) && zs.every((st) => st < n >> 2))) continue;
    const fig = zs.map((st) => T[o + st]), held = T.slice(o + zs[zs.length - 1] + 1, o + n).includes("-");
    for (let st = 0; st < n; st++) if (T[o + st] !== "." && !(st === 0 && T[o] === "-")) T[o + st] = ".";
    let at = []; for (let st = Math.max(lo + 1, n >> 1); st < n && at.length < fig.length; st++) if (!bn(st)) at.push(st);
    if (at.length < fig.length) { at = []; for (let st = n - 1; st > (n >> 1) && !at.length; st--) if (bn(st - 1) && !bn(st)) for (let x = st; x < n && !bn(x) && at.length < fig.length; x++) at.push(x); }
    at.forEach((st, i) => { T[o + st] = fig[i]; }); if (held && at.length) for (let st = at[at.length - 1] + 1; st < n && !bn(st); st++) T[o + st] = "-"; }
  z.pattern = T.join(" ");
}
const GLIDE = { track_odds: 0.12, sections: ["lock", "groove", "build"] };
function glides(g, sec, out) {
  const own = seeded(g.seed ?? 0, "glide-track", g.mood ?? "", sec.cycle ?? 0)() < GLIDE.track_odds && GLIDE.sections.includes(sec.name);
  const lines = [out.bass, ...(out.parts ?? [])].filter((p) => typeof p?.pattern === "string" && p.pattern.includes("~"));
  for (const p of lines) { const t = p.pattern.split(/\s+/), n = (p.grid ?? g.steps ?? 16), from = Math.max(0, t.length - n); let kept = !own;
    for (let i = t.length - 1; i >= 0; i--) if (t[i].includes("~")) { if (!kept && i >= from) { kept = true; continue; } t[i] = t[i].replace(/~/g, ""); }
    p.pattern = t.join(" "); }
  if (!own) for (const p of out.parts ?? []) if (p.patch && +p.patch.glide > 0) delete p.patch.glide;
  out.glide = own ? 1 : 0;
}

function peakPad(g, sec, PP, parts) {
  const keep = parts.filter((p) => !(PP.replaces ?? []).includes(p.id) && p.id !== "bed");
  const sc = Array.isArray(g.scale) ? g.scale : SCALES[g.scale] ?? [0, 2, 3, 5, 7, 8, 10], N = g.steps || 16, bars = sec.bars | 0, total = bars * N;
  const root = Math.round(69 + 12 * Math.log2((g.root_hz || 49) / 440)), base = 12 * (PP.octave ?? 4) + (((root % 12) + 12) % 12);
  const r = seeded(g.seed ?? 0, "peak-pad", g.mood ?? "", sec.cycle ?? 0), walk = PP.walk ?? [0, 5, 3, 4], start = Math.floor(r() * walk.length), phrase = PP.phrase_bars ?? 4, shape = PP.chord ?? [0, 2, 4, 6];
  const deg = (d) => sc[((d % sc.length) + sc.length) % sc.length] + 12 * Math.floor(d / sc.length), nm = (m) => NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);
  const t = Array(total).fill("-");
  if (sec.chords?.length) { for (let b = 0; b < bars; b++) { const c = sec.chords[b]; if (c && (c.change || b % phrase === 0)) t[b * N] = c.tones.map((k) => nm(base + deg(k))).join("+") + "?"; } }
  else for (let b = 0; b < bars; b += phrase) { const d0 = walk[(start + b / phrase) % walk.length]; t[b * N] = shape.map((k) => nm(base + deg(d0 + k))).join("+") + "?"; }
  const S = g.melody?.parts?.sweep ?? {}, voice = PP.voice ?? S.voice ?? "sweep_song12";
  const en = clamp(sec.energy ?? 0.7, 0, 1), patch = { ...BED_PATCH, a: PP.attack ?? 0.9, r: PP.release ?? 1.6, s: 1, post_lpf: Math.round((PP.lpf ?? 2400) * (0.8 + 0.4 * en)), hpf: PP.hpf ?? 220, reverb_wet: PP.reverb ?? 0.22, delay_wet: 0, width: 1.4, chorus: PP.chorus ?? 0.35, lfo1_amp: 0.1 };
  return [...keep, { id: "bed", voice, fallback: voice, pattern: t.join(" "), gain: PP.gain ?? 0.4, patch, sweeps: {}, held_pad: 1, floor: 1 }];
}

function breathe(g, sec, R, dr, parts) {
  const B = g.breath; if (!B || !B.on) return;
  const scale = B.sections?.[sec.name] ?? 1; if (scale <= 0) return;
  const n = g.steps || 16, bars = sec.bars | 0, ph = Math.max(1, Math.round(B.phrase_bars ?? 8)), phrases = Math.ceil(bars / ph), tense = 1.3 - 0.6 * (sec.energy ?? 0.5);
  const blank = (pattern, from, to) => { const t = pattern.trim().split(/\s+/); for (let i = from * n; i < Math.min(t.length, to * n); i++) t[i] = "."; let q = to * n; while (t[q] === "-") t[q++] = "."; return t.join(" "); };
  const lr = g.melody?.lead_rest, LD = lr != null && (g.melody?.lead_in ?? []).includes(sec.name) ? g.melody?.lead_id : null;
  const voices = parts.filter((p) => p.pattern && !(B.keep ?? []).includes(p.id)), out = voices.map(() => 0), plan = [], isLead = voices.map((p) => p.id === LD);
  for (let k = 0; k < phrases; k++) {
    const r = R("breath", k), hush = k > 0 && r() < (B.silence ?? 0) * scale * tense;
    let on = voices.map((_, i) => { const rr = r(); return (!hush || (isLead[i] && lr <= 0)) && !(B.stagger && k < i && !isLead[i]) && !(out[i] < (isLead[i] ? 1 : B.max_rest ?? 2) && rr < (B.rest ?? 0) * scale * tense * (isLead[i] ? lr : 1)); });
    const cap = Math.max(1, Math.round(B.max_together ?? 2)); let live = on.filter((v, i) => v && !isLead[i]).length;
    for (let i = (k + voices.length - 1) % Math.max(1, voices.length), c = 0; live > cap && c < voices.length; c++, i = (i + voices.length - 1) % voices.length) if (on[i] && !isLead[i]) { on[i] = false; live--; }
    if (!hush && !live && voices.length) on[k % voices.length] = true;
    on.forEach((v, i) => { out[i] = v ? 0 : out[i] + 1; if (!v) voices[i].pattern = blank(voices[i].pattern, k * ph, Math.min(bars, (k + 1) * ph)); });
    plan.push(on.map((v) => (v ? 1 : 0)).join(""));
  }
  const tracks = dr.tracks ?? {}, hands = (B.hands ?? []).filter((id) => tracks[id]);
  hands.forEach((id, h) => { const rows = tracks[id], quiet = rows.ring ? "_" : "."; let gone = 0;
    for (let k = 1; k < phrases; k++) { if (gone < 1 && R("breath", "hand", id, k)() < (B.hands_rest ?? 0) * scale * tense) { gone++; for (let b = k * ph; b < Math.min(bars, (k + 1) * ph); b++) if (rows[b] != null) rows[b] = Array(n).fill(quiet).join(" "); } else gone = 0; } });
  dr.breath = plan;
}

function turns(g, sec, R, dr, bs, parts) {
  const T = g.turn; if (!T) return;
  const n = g.steps || 16, bars = sec.bars | 0, tracks = dr.tracks ?? {}, out = {};
  const K = T.kick_drop, kick = tracks.kick;
  if (K && kick && (K.sections ?? []).includes(sec.name) && K.every > 0) { out.kick_drop = [];

    const drop = rng(g.seed, "floor-track", sec.cycle ?? 0)() < (K.drop_tracks ?? 0.05); if (!drop) out.floor = 1;
    for (let b = K.every - 1; b < bars; b += K.every) { const r = R("turn", "kick", b); if (r() >= (K.odds ?? 0) || !kick[b]) continue; const from = r() < (K.two_beat_odds ?? 0) ? n / 2 : (3 * n) / 4, t = kick[b].split(" ");
      if (!drop) continue;
      for (let i = from; i < n; i++) t[i] = "."; kick[b] = t.join(" "); out.kick_drop.push(b + 1); } }
  const F = T.fake_out;
  if (F && !dropOf(g, sec) && (F.sections ?? []).includes(sec.name) && bars >= (F.min_bars ?? 16) && R("turn", "fake")() < (F.odds ?? 0)) { const nb = Math.max(1, Math.min(4, Math.round(F.bars ?? 2)));
    let kept = 0; for (const id of Object.keys(tracks)) { if (id === "kick") continue; const stay = (F.keep ?? []).includes(id) && kept < 1 && tracks[id].slice(0, nb).some((x) => /[xXo]/.test(x)); if (stay) { kept++; continue; } const quiet = tracks[id].ring ? "_" : "."; for (let b = 0; b < nb; b++) if (tracks[id][b] != null) tracks[id][b] = Array(n).fill(quiet).join(" "); }
    for (const p of parts) { if (!p.pattern) continue; const t = p.pattern.trim().split(/\s+/); for (let i = 0; i < Math.min(t.length, nb * n); i++) t[i] = "."; let q = nb * n; while (t[q] === "-") t[q++] = "."; p.pattern = t.join(" "); }
    out.fake_out = nb; }
  dr.turn = out;
}

const TRIPLET = { on: 1, sections: ["groove", "peak"], styles: ["bush-prog", "swamp-dub", "tech-funk"], phrase: 4, octave: 5, gain: 0.05, role_db: -22 };

const ANS_COLOUR = { open: [1.5, 2.3], reso: 0.6, max_hz: 6000 };
function answerColour(g, hook, bars) {
  if (!bars.length) return; const M = g.character?.melody ?? {}, t = c01(((M.offbeat ?? 0.5) + (M.hits ?? 1) - 0.8) / 1.4), k = ANS_COLOUR.open[0] + (ANS_COLOUR.open[1] - ANS_COLOUR.open[0]) * t, P = hook.patch ?? {}, sw = (hook.sweeps ??= {});
  const c0 = +P.cutoff || 1200, cut = sw.cutoff ?? [c0, c0]; sw.cutoff = [...cut, ...bars.map((b) => ({ at: b, bars: 1, to: Math.min(ANS_COLOUR.max_hz, Math.round((cut[0] + cut[1]) / 2 * k)), curve: 0 }))];
  if (typeof P.reso === "number") { const r = sw.reso ?? [P.reso, P.reso]; sw.reso = [...r, ...bars.map((b) => ({ at: b, bars: 1, to: Math.round(P.reso * ANS_COLOUR.reso * 1000) / 1000, curve: 0 }))]; }
}
const SPACE = { ref: 1, lo: 0.3, hi: 2.5, cap_lo: 0.6, cap_hi: 1.8, reverb_max: 0.65, delay_max: 0.5, ids: ["bubble", "zapfx", "bed", "wall", "sweep", "acid", "screech", "midbass", "midbass_ans"], seed: { bubble: [0.18, 0.1], zapfx: [0.22, 0.18], bed: [0.3, 0.08], wall: [0.34, 0.1], sweep: [0.3, 0.12], acid: [0.1, 0.12], screech: [0.14, 0.14], midbass: [0.06, 0.05], midbass_ans: [0.08, 0.08] } };
const GH = { rate: 0.08, max: 0.35, skip: ["congahi", "congalo", "bongo"] };
function percussion(g, sec, dr, bs) {
  const P = g.perc; if (!P || !P.on) return;
  const n = g.steps || 16, bars = sec.bars | 0, tracks = dr.tracks ?? {}, used = {}, BT = (bs?.pattern ?? "").trim().split(/\s+/), bl = Array.from({ length: bars }, (_, b) => BT.slice(b * n, b * n + n));
  for (const id of Object.keys(tracks)) {
    if (id === "kick" || dr.poly?.[id]) continue;
    if (id === g.track_info?.backbone && !P.quiet?.[sec.name]) continue;
    const rows = tracks[id], rr = rng(g.seed, "perc", g.mood ?? "", sec.cycle, id), W = P.lanes?.[id] ?? P.lanes?.default ?? {};
    let kind = pickW(rr, Object.entries(W).map(([name, weight]) => ({ name, weight }))).name;
    const calm = P.quiet?.[sec.name]; if (calm && !calm.includes(kind) && sec.name === "outro" && (id === "hat" || id === "shaker")) kind = calm[calm.length - 1];
    used[id] = kind; const mute = calm && !calm.includes(kind);
    const step = (P.accent_steps ?? [6])[Math.floor(rr() * (P.accent_steps ?? [6]).length)], every = rr() < 0.5 ? 2 : 4, len = (P.tick_lengths ?? [7])[Math.floor(rr() * (P.tick_lengths ?? [7]).length)];
    const endEvery = rr() < 0.5 ? 4 : 8, fig = [0, 1, 2, 3].map(() => Math.floor(rr() * 8) + 8).filter((v, i, a) => a.indexOf(v) === i).slice(0, 2 + Math.floor(rr() * 3)).sort((a, b) => a - b), four = rr() < 0.45;
    const a1 = Math.floor(rr() * 8), a2 = 8 + Math.floor(rr() * 8), sp = [Math.floor(rr() * 16), Math.floor(rr() * 16), Math.floor(rr() * 16)], off = Math.floor(rr() * 4);
    for (let b = 0; b < bars; b++) {
      if (rows[b] == null) continue;
      const had = /[xXoDdg]/.test(rows[b]), t = Array(n).fill("."), abs = (sec.at ?? 0) + b;
      if ((P.keep_bar_shape && !had) || mute) { rows[b] = t.join(" "); continue; }
      if (kind === "accent") { if (abs % every === every - 1) { t[step] = "X"; if (step > 1 && (abs >> 2) % 2) t[step - 2] = "o"; } }
      else if (kind === "tick") { const base = (abs % 8) * n; for (let i = 0; i < n; i++) if ((base + i + off) % len === 0) t[i] = (base + i) % (len * 3) === 0 ? "X" : "x"; }
      else if (kind === "phrase_end") { if (abs % endEvery === endEvery - 1) fig.forEach((s2, i) => { t[s2] = i === fig.length - 1 ? "X" : i % 2 ? "o" : "x"; }); }
      else if (kind === "backbeat") { if (!four) t[4] = "x"; t[12] = "X"; }
      else if (kind === "offbeat") { for (const s2 of [2, 6, 10, 14]) t[s2] = s2 === 14 ? "X" : "x"; }
      else if (kind === "wave") { const BL = bl[b] ?? [], K = (dr.tracks.kick?.[b % (dr.tracks.kick?.length || 1)] ?? "").split(" "), en = sec.energy ?? 0.5, rw = rng(g.seed, "wave", sec.cycle ?? 0, id, abs), fill16 = rw() < en * 0.7;
        for (let i = 0; i < n; i++) { const onB = /^[a-g]/.test(BL[i] ?? ""), onK = /[xXo]/.test(K[i] ?? "");
          if (i % 4 === 2) t[i] = onB ? "x" : "X"; else if (i % 2 === 0) t[i] = onK || rw() < 0.5 ? "." : "o"; else t[i] = fill16 && !onB && !onK && rw() < en * 0.6 ? "o" : "."; } }
      else if (kind === "pair") { if (abs % 2 === 0) { t[a1] = "x"; t[a2] = "X"; } else { t[(a1 + 2) % 8] = "o"; t[8 + ((a2 + 3) % 8)] = "x"; } }
      else { const s2 = sp[abs % sp.length]; t[s2] = "x"; if (abs % 4 === 3) t[(s2 + 5) % n] = "o"; }
      if (!GH.skip.includes(id) && /[xXoDdg]/.test(t.join(""))) { const pg = Math.min(GH.max, GH.rate * (g.rhythm?.ghost ?? 0)), rg = rng(g.seed, "perc-ghost", sec.cycle ?? 0, id, abs); for (let i = 1; i < n; i += 2) if (t[i] === "." && rg() < pg) t[i] = "o"; }
      rows[b] = t.join(" ");
    }
  }
  dr.perc = used;
}

function ripOf(sec, k, throws, bars, every, rr) {
  const e = c01(sec.energy ?? 0.5), lerp = (a, z) => a + (z - a) * e, out = {};
  const slot = [0, 1, 2, 3].sort(() => rr() - 0.5).map((i) => [1, 0.8, 1.15, 1.35][i]);
  for (const [key, [lo0, hi0, cv]] of Object.entries(k.ramp)) {
    const lo = Math.round(lo0 * lerp(0.7, 1.3) * (0.9 + 0.2 * rr())), ratio = (hi0 / lo0) * lerp(0.6, 1.4);
    out[key] = [lo, lo, ...throws.map((b, j) => { const pos = b / Math.max(1, bars - 1), sl = Math.floor((b + 1) / every) % 4, len = Math.round(Math.max(0.25, Math.min(1, lerp(1, 0.3) * (sl % 2 ? 0.7 : 1.15) + 0.2 * (rr() - 0.5))) * 100) / 100;
      return { at: Math.round((b + 1 - len) * 100) / 100, bars: len, to: Math.round(Math.min(9000, lo * ratio * (0.75 + 0.5 * pos) * slot[sl])), curve: Math.round(cv * lerp(1.4, 0.6) * (sl % 2 ? 0.7 : 1.3) * 100) / 100 }; }) ]; }
  const r0 = k.patch.reso;
  if (r0) out.reso = [r0, r0, ...out[Object.keys(k.ramp)[0]].slice(2).map((x, j) => ({ at: x.at, bars: x.bars, to: Math.round(Math.min(0.92, r0 * (0.85 + 0.3 * ((j * 0.618 + e) % 1))) * 100) / 100, curve: 1 }))];
  return out;
}

function laserOf(g, sec, patch, rootMidi, rr) {
  const pe = patch.pitch_env ?? 0; if (!pe) return {};
  const L = g.psyfx?.laser ?? { depth: [0.45, 1.3], time: [1.7, 0.55], decay: [1.6, 0.6], bright: [0.7, 1.25] };
  const e = c01(sec.energy ?? 0.5), lerp = (a, z) => a + (z - a) * e, sc = g.scale?.length ? g.scale : [0, 2, 3, 5, 7, 8, 10];
  const want = Math.abs(pe) * lerp(L.depth[0], L.depth[1]), oct = Math.floor(want / 12), deg = (rootMidi + Math.floor(rr() * sc.length)) % sc.length;
  const near = [-1, 0, 1].map((o) => (oct + o) * 12 + sc[deg]).filter((x) => x > 0).sort((a, b) => Math.abs(a - want) - Math.abs(b - want))[0] ?? 12;
  const out = { pitch_env: Math.sign(pe) * near, pitch_time: Math.round((patch.pitch_time ?? 0.05) * lerp(L.time[0], L.time[1]) * (0.85 + 0.3 * rr()) * 1000) / 1000 };
  if (patch.fm_decay) out.fm_decay = Math.round(patch.fm_decay * lerp(L.decay[0], L.decay[1]) * 1000) / 1000;
  if (patch.post_lpf) out.post_lpf = Math.round(Math.min(14000, patch.post_lpf * lerp(L.bright[0], L.bright[1])));
  return out;
}

function washes(g, sec, R, parts) {
  const W = g.washes; if (!W || !W.on) return null;
  const p = parts.find((x) => x.id === "sweep" && x.pattern); if (!p) return null;
  const n = g.steps || 16, bars = sec.bars | 0, t = p.pattern.trim().split(/\s+/), note = t.find((x) => /^[a-g]b?-?\d/.test(x))?.match(/^[a-g]b?-?\d/)?.[0];
  const A = g.arc ?? [], nx = A.length ? A[((sec.idx ?? 0) + 1) % A.length] : null, toPeak = (nx?.name ?? nx) === "peak", e = c01(sec.energy ?? 0.5), run = Math.min(1, ((sec.at ?? 0) + bars) / 128);
  const r = rng(g.seed, "wash", g.mood ?? "", sec.cycle, sec.name), rows0 = Object.entries(W.kinds ?? {}).map(([name, row]) => ({ ...row, name })), k = pickW(r, toPeak ? rows0.filter((x) => x.where === "end" && x.bars) : rows0);
  const out = Array(t.length).fill(".");
  if (!note || k.name === "none" || !k.bars) { p.pattern = out.join(" "); return { kind: "none" }; }
  const len = Math.max(1, Math.min(bars, Math.round(k.bars[0] + (k.bars[1] - k.bars[0]) * (toPeak ? Math.min(1, 0.25 + 0.5 * (1 - run) + 0.35 * e * r()) : r())))), from = k.where === "start" ? 0 : bars - len;
  out[from * n] = note; for (let i = from * n + 1; i < Math.min(out.length, (from + len) * n); i++) out[i] = "-";
  p.pattern = out.join(" ");
  const patch = { ...(p.patch ?? {}), ...(k.patch ?? {}) };
  if (k.swell) patch.a = Math.round(Math.min(8, (len * 240) / (sec.bpm || 132)) * 100) / 100;
  const sw = { ...(p.sweeps ?? {}) };
  for (const [key, ends] of Object.entries(k.sweep ?? {})) { if (key === "curve") continue;
    const base = key === "cutoff" ? patch.cutoff ?? 1200 : 0, a = key === "cutoff" ? Math.round(base * ends[0]) : ends[0], z = key === "cutoff" ? Math.round(base * ends[1]) : ends[1];
    const zz = toPeak ? (key === "cutoff" ? Math.round(a + (z - a) * (0.55 + 0.9 * e) * (0.85 + 0.3 * r())) : Math.round((a + (z - a) * (0.5 + 0.8 * e)) * 4) / 4) : z, cv = toPeak ? Math.round((k.sweep.curve ?? 1) * (0.55 + 1.3 * run) * (0.85 + 0.3 * r()) * 100) / 100 : k.sweep.curve ?? 1;
    patch[key] = a; sw[key] = [a, a, { at: from, bars: len, to: zz, curve: cv }]; }
  p.patch = patch; p.sweeps = sw;
  return { kind: k.name, from: from + 1, bars: len };
}

function motion(g, sec, parts) {
  const MO = g.motion; if (!MO || !MO.on) return {};
  const beat = (sec.bpm || 132) / 60, used = {};
  for (const p of parts) {
    if (!(MO.parts ?? []).includes(p.id) || !p.pattern) continue;
    const r = rng(g.seed, "motion", g.mood ?? "", sec.cycle, p.id), rc = pickW(r, Object.entries(MO.recipes ?? {}).map(([name, row]) => ({ ...row, name })));
    used[p.id] = rc.name; if (!rc.slots?.length) continue;
    const cut = +(p.patch?.cutoff ?? 1200), ids = rc.slots.map((_, i) => p.id + "m" + i);
    p.mods = rc.slots.map((sl, i) => { const rate = sl.beats ? beat / sl.beats : sl.bars ? beat / (4 * sl.bars) : 0.25;
      const to = sl.to ? ids[+sl.to.split(".")[0]] + "." + sl.to.split(".")[1] : sl.level ? "level" : "cutoff";
      const depth = sl.to ? sl.depth : sl.level ? Math.min(sl.level, MO.level_cap?.[p.id] ?? sl.level) : Math.round(cut * sl.cut);
      return { id: ids[i], src: sl.src, rate: Math.round(rate * 1000) / 1000, depth, to }; });
  }
  return used;
}

function subtract(g, sec, dr, bs, parts) {
  const S = g.subtract, n = g.steps || 16, bars = sec.bars | 0;
  if (!S || !(S.sections ?? []).includes(sec.name) || bars < 8) return;
  const tracks = dr.tracks ?? {}, layers = [];
  for (const k of S.order ?? []) {
    if (k === "parts") for (let i = parts.length - 1; i >= 0; i--) layers.push({ part: parts[i] });
    else if (k === "bass") layers.push({ part: bs });
    else { const ids = (S[k] ?? []).filter((id) => tracks[id]); if (ids.length) layers.push({ ids }); }
  }
  if (!layers.length) return;
  const hold = Math.min(Math.floor(bars / 2), Math.max(0, Math.round(S.hold_bars ?? 8))), room = Math.max(1, bars - hold), gap = Math.max(2, Math.min(Math.round(S.phrase_bars ?? 8), Math.floor(room / layers.length)));
  const gone = [];
  layers.forEach((L, i) => {
    const from = hold + i * gap;
    if (from >= bars) return;
    gone.push(from);
    if (L.part?.pattern) { const t = L.part.pattern.trim().split(/\s+/); for (let s = from * n; s < t.length; s++) t[s] = "."; L.part.pattern = t.join(" "); }
    for (const id of L.ids ?? []) { const rows = tracks[id], quiet = rows.ring ? "_" : "."; for (let b = from; b < bars; b++) if (rows[b] != null) rows[b] = Array(n).fill(quiet).join(" "); }
  });
  dr.subtract = gone;
}

export const STACK = { on: 1, sections: ["lock", "groove"], every: 8, min_bars: 16, first: ["kick", "snare"], fill: [[12, "x"], [14, "x"], [15, "X"]], by: { groove: { every: 16, min_bars: 32, kit_on: 1, bass_on: 1 } } };
function stack(g, sec, R, dr, bs, parts) {
  const S0 = { ...STACK, ...(g.stack ?? {}) }, S = { ...S0, ...(S0.by?.[sec.name] ?? {}) }, n = g.steps || 16, bars = sec.bars | 0;
  if (!S.on || !(S.sections ?? []).includes(sec.name) || bars < S.min_bars) return;
  const tracks = dr.tracks ?? {}, lead = g.melody?.lead_id, r = R("stack"), loops = [];
  if (!S.kit_on) for (const id of Object.keys(tracks)) if (!(S.first ?? []).includes(id)) loops.push({ ids: [id] });
  if (bs?.pattern && !S.bass_on) loops.push({ part: bs, bass: 1 });
  for (const p of parts) if (p?.pattern) loops.push({ part: p, lead: p.id === lead });
  if (!loops.length) return;
  for (let i = loops.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [loops[i], loops[j]] = [loops[j], loops[i]]; }
  loops.sort((a, b) => (b.bass ?? 0) - (a.bass ?? 0));
  const slots = Math.max(1, Math.floor(bars / S.every) - 1), per = Math.ceil(loops.length / slots), entries = [];
  loops.forEach((L, i) => {
    const slot = L.bass ? 0 : Math.min(slots - 1, L.lead ? Math.min(1, Math.floor(i / per)) : Math.floor(i / per)), at = slot * S.every;
    if (!at) return;
    entries.push(at);
    if (L.part?.pattern) { const t = L.part.pattern.trim().split(/\s+/); for (let s = 0; s < Math.min(t.length, at * n); s++) t[s] = "."; let q = at * n; while (t[q] === "-") t[q++] = "."; L.part.pattern = t.join(" "); }
    for (const id of L.ids ?? []) { const rows = tracks[id], quiet = rows.ring ? "_" : "."; for (let b = 0; b < at; b++) if (rows[b] != null) rows[b] = Array(n).fill(quiet).join(" "); }
  });
  const sn = tracks.snare;
  if (sn) for (const at of new Set(entries)) { const b = at - 1; if (b < 0 || sn[b] == null) continue; const t = sn[b].split(" "); for (const [st, h] of S.fill) if (st < n) t[st] = h; sn[b] = t.join(" "); }
  dr.stack = [...new Set(entries)].sort((a, b) => a - b);
}

export const VACUUM = { every: 8, steps: 2, odds: 0.55, min_energy: 0.45, sections: ["lock", "peak"] };
function vacuum(g, sec, R, dr, bs, parts) {
  const V = { ...VACUUM, ...(g.vacuum ?? {}) }, n = g.steps || 16, bars = sec.bars | 0, cut = Math.max(0, Math.min(n, Math.round(V.steps)));
  if (!cut || !V.every || !(V.sections ?? []).includes(sec.name) || (sec.energy ?? 0.5) < V.min_energy) return;
  const hit = [];
  for (let b = 0; b < bars; b++) if (((sec.bar0 ?? 0) + b + 1) % V.every === 0 && R("vacuum", b)() < V.odds) hit.push(b);
  if (!hit.length) return;
  hush(dr, bs, parts, hit, n, cut);
  dr.vacuum = hit;
}
function hush(dr, bs, parts, bars, n, cut) {
  for (const rows of Object.values(dr.tracks ?? {})) { const quiet = rows.ring ? "_" : "."; for (const b of bars) { if (!rows[b]) continue; const t = rows[b].split(" "); for (let s = n - cut; s < n; s++) t[s] = quiet; rows[b] = t.join(" "); } }
  for (const o of [bs, ...parts]) { if (!o?.pattern) continue; const t = o.pattern.trim().split(/\s+/); for (const b of bars) { for (let s = n - cut; s < n; s++) t[b * n + s] = "."; let q = (b + 1) * n; while (t[q] === "-") t[q++] = "."; } o.pattern = t.join(" "); }
}
function preClimax(g, sec, dr, bs, parts) {
  const A = g.arc ?? [], nx = A.length ? A[((sec.idx ?? 0) + 1) % A.length] : null;
  if ((nx?.name ?? nx) !== "peak" || !(sec.bars > 0)) return;
  const n = g.steps || 16, b = (sec.bars | 0) - 1;
  hush(dr, bs, parts, [b], n, n / 4);
  dr.pre_climax = b + 1;
}

const nameAt = (A, i) => { const a = A.length ? A[((i % A.length) + A.length) % A.length] : null; return a?.name ?? a; };
function dropOf(g, sec) { const A = g.arc ?? [], C = g.character?.arrange; return C && ["peak", "groove"].includes(sec.name) && nameAt(A, (sec.idx ?? 0) - 1) === "break" ? (C.drop ?? {}) : null; }
function contour(g, sec, out, DROP) {
  const C = g.character?.arrange; if (!C) return null;
  const n = g.steps || 16, bars = sec.bars | 0, T = out.tracks ?? {}, A = g.arc ?? [], rep = {};
  const blank = (rows) => { const q = rows.ring ? "_" : "."; for (let b = 0; b < rows.length; b++) if (rows[b] != null) rows[b] = Array(n).fill(q).join(" "); };
  const clearPat = (o, a, z) => { const t = o.pattern.trim().split(/\s+/); for (let i = a; i < Math.min(z, t.length); i++) t[i] = "."; let q = z; while (t[q] === "-") t[q++] = "."; o.pattern = t.join(" "); };
  if (sec.name === "break" && C.break) { const K = C.break, keep = new Set([...(K.kit_keep ?? []), "snare"]), gone = [];
    const nxB = nameAt(A, (sec.idx ?? 0) + 1), BU = ["peak", "groove"].includes(nxB) ? (K.build ?? ["hat", "shaker", "ohat"]) : [], BB = bars >= 16 ? 8 : bars >= 8 ? 4 : 0;
    for (const [id, rows] of Object.entries(T)) if (!keep.has(id) && rows.some((r) => r && /[xXoDdg]/.test(r))) { blank(rows); gone.push(id); }
    const bid = BB ? BU.find((id) => Array.isArray(T[id]) && !T[id].ring) : null;
    if (bid) { for (let k = 0; k < BB; k++) { const b = bars - BB + k, f = (k + 1) / BB, t = (T[bid][b] ?? Array(n).fill(".").join(" ")).split(" ");
        for (let st = 0; st < n; st++) { if (/[xXoDdg]/.test(t[st])) continue; if (f <= 0.5 ? st % 4 === 2 : f <= 0.75 ? st % 2 === 0 : true) t[st] = st % 2 ? "o" : "x"; }
        T[bid][b] = t.join(" "); } rep.build = { lane: bid, bars: BB }; }
    if (out.bass?.pattern) { if (K.bass === "out") clearPat(out.bass, 0, bars * n); else if (K.bass === "half") clearPat(out.bass, 0, Math.floor(bars / 2) * n); }
    const lit = (out.parts ?? []).filter((p) => p.pattern && /[a-g]/.test(p.pattern) && p.id !== "sub"), pk = K.parts_keep ?? [];
    const rank = lit.map((p) => [p, pk.includes(p.id) ? 0 : 1, -(p.gain ?? 0)]).sort((a, z) => a[1] - z[1] || a[2] - z[2]).map((x) => x[0]), stay = new Set(rank.slice(0, Math.max(0, K.parts_max ?? 2))), AJ = Object.keys(g.melody?.jobs ?? {}).find((k) => g.melody.jobs[k]?.job === "answer"), ap = lit.find((p) => p.id === AJ) ?? lit.find((p) => ["acid", "screech"].includes(p.id)); if (ap) stay.add(ap);
    const cut = lit.filter((p) => !stay.has(p)); out.parts = (out.parts ?? []).filter((p) => !cut.includes(p));
    rep.strip = { kit: gone, bass: K.bass ?? "keep", parts: cut.map((p) => p.id) }; }
  const nx = nameAt(A, (sec.idx ?? 0) + 1), D = C.drop ?? {};
  if (sec.name === "break" && ["peak", "groove"].includes(nx) && bars > 1) { const pre = Math.max(0, Math.min(n, Math.round(D.pre ?? 4)));
    if (pre) { hush(out, out.bass, out.parts ?? [], [bars - 1], n, pre); rep.pre = pre; } }
  if (DROP) { if (T.kick?.[0]) { const t = T.kick[0].split(" "); t[0] = "X"; T.kick[0] = t.join(" "); }
    if (out.bass?.pattern && D.bass_hit !== 0) { const t = bassTok(out); if (/^[a-g]/.test(t[0]) && !t[0].endsWith("!")) t[0] = t[0].replace(/[?]$/, "") + "!"; out.bass.pattern = t.join(" "); }
    rep.drop = { slam: 1, crash: D.crash ?? 0 };
    const oh = T.ohat ?? T.ride; if (D.crash && oh?.[0]) { const t = oh[0].split(" "); t[0] = "X"; oh[0] = t.join(" "); } }
  return Object.keys(rep).length ? rep : null;
}

export const PHRASE = { on: 1, sections: ["lock", "groove", "peak"], cell: { default: 2, hat: 1, shaker: 1, ohat: 2 }, block: 8, turn: 4, backbeat: [4, 12], trade_sections: ["groove", "peak"], drive: [6, 14] };
export function phrase(g, sec, out) {
  const PH = { ...PHRASE, ...(g.phrase ?? {}) }; if (!PH.on || !(PH.sections ?? []).includes(sec.name) || !out.tracks) return out;
  const n = g.steps || 16, B = PH.block, T = PH.turn;
  const keepAll = (b) => b % B === B - 1, keepBack = (b) => b % T === T - 1;

  const cellAt = (b, C) => { const blk = Math.floor(b / B); return (blk % 4 === 2 ? blk * B : 0) + (b % C); };
  const loop = (rows, C) => rows.map((row, b) => { if (b < C || !row || cellAt(b, C) === b) return row; const src = (rows[cellAt(b, C)] ?? row).split(" "), own = row.split(" ");
    if (keepAll(b)) return row; if (keepBack(b)) return src.map((x, i) => (i >= n / 2 ? own[i] ?? x : x)).join(" "); return src.join(" "); });

  if (out.tracks.hat?.length) { const keep = new Set(PH.hat_keep ?? [2, 6, 10, 14]); out.tracks.hat = out.tracks.hat.map((row, b) => { if (!row || keepAll(b)) return row; let extra = PH.hat_extra ?? 2; return row.split(" ").map((x, i) => /[xXoDdg]/.test(x) && !keep.has(i) ? (extra-- > 0 ? x : ".") : x).join(" "); }); }
  for (const id of Object.keys(out.tracks)) { if (id === "kick") continue; const rows = out.tracks[id]; if (!Array.isArray(rows) || rows.length < 3) continue;
    out.tracks[id] = loop(rows, PH.cell[id] ?? PH.cell.default); }
  if (out.tracks.snare?.length && sec.name !== "lock") out.tracks.snare = out.tracks.snare.map((row, b) => { if (!row || keepAll(b)) return row; const t = row.split(" "); for (const st of PH.backbeat) if (t[st] !== undefined && !/[Xx]/.test(t[st])) t[st] = "x"; return t.join(" "); });
  if (out.bass?.pattern) { const bp = bassTok(out), bars = Math.floor(bp.length / n);
    if (bars >= 3) { for (let b = 2; b < bars; b++) { if (keepAll(b)) continue; const from = cellAt(b, 2); if (from === b) continue; const lo = keepBack(b) ? n / 2 : n, sh = chordShift(g, out.chords, from, b); for (let i = 0; i < lo; i++) bp[b * n + i] = sh ? shiftTok(bp[from * n + i], sh) : bp[from * n + i]; }
      out.bass.pattern = bp.join(" "); }
    const st = out.bass.pal_steps; if ((PH.trade_sections ?? []).includes(sec.name) && Array.isArray(st) && st.length >= 2) { const fr = rng(g.seed, "bass-trade-fx", sec.cycle ?? 0), dw = Math.round((0.14 + 0.16 * fr()) * 100) / 100, vw = Math.round((0.15 + 0.3 * fr()) * 100) / 100;
      out.bass.pal_steps = st.map((x) => x.space === "home" ? { ...x, t: { ...x.t, delay_wet: 0 } } : x.space ? x : { ...x, name: x.name + "+throw", t: { ...x.t, delay_wet: dw, vowel_env: Math.max(x.t?.vowel_env ?? 0, vw), formant: Math.max(x.t?.formant ?? 0, 0.2) } }); out.bass.pal_bars = 1; out.bass.trade = 1; }
    if (sec.name === "peak" && PH.drive && !(out.parts ?? []).some((q) => q.id === "midbass_ans")) {
     const bp2 = bassTok(out); for (let b = 0; b < Math.floor(bp2.length / n); b++) { if (keepAll(b)) continue; const root = bp2.slice(b * n, b * n + n).find((x) => /^[a-g]/.test(x)); if (!root) continue; for (const st2 of PH.drive) if (bp2[b * n + st2] === "." && bp2[b * n + st2 - 1] === ".") bp2[b * n + st2] = root.replace(/!$/, ""); } out.bass.pattern = bp2.join(" "); } }
  out.phrase = { block: B, turn: T };
  return out;
}
