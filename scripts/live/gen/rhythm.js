import { hashOf, seeded, merge } from "./seed.js";
import { RHYTHM as DEFAULTS } from "./defaults.js";
export { DEFAULTS };

const TOKENS = [".", "o", "x", "X"];
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const wrap = (v, n) => ((Math.round(v) % n) + n) % n;
const list = (v) => (Array.isArray(v) ? v : []);
const gcd = (a, b) => (b ? gcd(b, a % b) : a), coprime = (h, n) => { for (let k = 0; k < n; k++) for (const d of [k, -k]) if (h + d > 1 && h + d < n && gcd(h + d, n) === 1) return h + d; return h; };
const lockLen = (n, steps) => { const ok = [1, 2, 4, 8, steps, steps * 2].filter((v, i, a) => a.indexOf(v) === i); return ok.reduce((b, v) => (Math.abs(v - n) < Math.abs(b - n) ? v : b), ok[0]); };
const euclidSet = (hits, length) => { const s = new Set(); for (let i = 0; i < Math.min(hits, length); i++) s.add(Math.floor((i * length) / hits)); return s; };

function drumBars(id, g, sec, R, P, row) {
  const CH = ["kick", "snare", "clap"].includes(id) ? {} : g.character?.rhythm ?? {}, d0 = { ...P.drum_default, ...P.drums[id] }, d = { ...d0, scatter: d0.scatter * (CH.scatter ?? 1), mutate: d0.mutate * (CH.mutate ?? 1), }, steps = Math.max(1, Math.round(g.steps)), bars = sec.bars, energy = sec.energy;
  const rest = Array(steps).fill(".").join(" "), rowLevel = row.levels?.[id] ?? 1;
  if (energy < d.energy_in || energy > d.energy_out || rowLevel <= 0) return null;
  const seedId = d.share || id, cyc = (...k) => seeded(g.seed, "rhythm", sec.cycle, ...k);
  const M = Math.max(1, Math.round(d.motif_bars)), pool = list(d.pool), accents = new Set(list(d.accents).map((s) => wrap(s, steps)));
  const base = [], keepU = [], ghostU = [];
  for (let m = 0; m < M; m++) {
    const lv = Array(steps).fill(0), rs = cyc(seedId, "scatter", m), copy = m > 0 && cyc(seedId, "same", m)() > g.variety;
    const SS = list(d.step_sets), own = SS.length ? SS[Math.floor(seeded(g.seed, "stepset", sec.cycle, id)() * SS.length)] : d.steps;
    for (const s of list(own)) lv[wrap(s, steps)] = 2;
    for (const s of pool) { const hit = rs() < d.scatter; if (copy ? base[0][wrap(s, steps)] >= 2 : hit) lv[wrap(s, steps)] = 2; }
    for (let s = 0; s < steps; s++) if (lv[s] && accents.has(s)) lv[s] = 3;
    base.push(lv);
    const ru = cyc(seedId, "keep", copy ? 0 : m), rg = cyc(seedId, "ghost", copy ? 0 : m);
    keepU.push(lv.map(() => ru())); ghostU.push(lv.map(() => rg()));
  }
  const epochs = new Map();
  const motifAt = (e) => {
    if (epochs.has(e)) return epochs.get(e);
    const mo = base.map((lv) => lv.slice()), n = Math.round(d.mutate * g.variety * 2), memory = Math.max(0, Math.round(P.mutate_memory));
    for (let k = e - memory + 1; k <= e; k++) {
      const rm = seeded(g.seed, "rhythm-mutate", sec.cycle, seedId, k);
      for (let i = 0; i < n; i++) {
        const m = Math.floor(rm() * M), pick = rm(), dir = rm() < 0.5 ? -1 : 1, far = 1 + Math.floor(rm() * Math.max(0, P.mutate_reach));
        const ev = []; for (let s = 0; s < steps; s++) if (mo[m][s] >= 2) ev.push(s);
        if (!ev.length) continue;
        const s = ev[Math.floor(pick * ev.length)], t = wrap(s + dir * far, steps);
        if (mo[m][t] === 0) { mo[m][t] = mo[m][s]; mo[m][s] = 0; }
      }
    }
    epochs.set(e, mo); return mo;
  };

  const rg = list(d.ring), rr = seeded(g.seed, "rhythm-ring", sec.cycle, id), rLen = Math.max(3, Math.min(32, Math.round((rg[0] ?? 16) + rr() * ((rg[1] ?? 16) - (rg[0] ?? 16))))), rShare = (rg[2] ?? 0) + rr() * ((rg[3] ?? 0) - (rg[2] ?? 0));
  const pl = P.__poly?.[id], ringOn = !pl && rShare > 0 && lockLen(rLen, steps) !== steps, eu = pl ? [coprime(Math.max(2, Math.round(pl.len * pl.share)), pl.len), pl.len] : ringOn ? [Math.max(1, Math.round(rLen * rShare)), rLen] : list(d.euclid), eHits = Math.max(0, Math.round(eu[0] ?? 0)), eLen = pl ? pl.len : lockLen(Math.max(1, Math.round(eu[1] ?? steps)), steps);
  if (ringOn || pl) d.cross = 1;

  const fRing = !!P.ring_faust && eHits > 0 && steps === 16 && (d.cross || 16 % eLen === 0) && !d.shift && !d.mirror;
  const eSet = euclidSet(eHits, eLen), ePhase = Math.floor(cyc(id, "phase")() * eLen), re = cyc(id, "euclid-keep"), eKeep = Array.from({ length: eLen }, () => re());
  const mask = list(d.phrase_mask).length ? d.phrase_mask : [1], phrase = Math.max(1, Math.round(P.phrase_bars)), turn = Math.max(1, Math.round(P.turn_bars));
  const enterBar = Math.round((row.enter?.[id] ?? 0) * bars), span = list(row.drop_span), dropFrom = Math.floor((span[0] ?? 0) * bars), dropTo = Math.ceil((span[1] ?? 0) * bars); const leaveBar = row.leave?.[id] != null ? bars - Math.round(row.leave[id] * bars) : bars;
  const restsInDrop = cyc(id, "drop")() < d.drop_rest, ghostGain = d.ghost * P.ghost * Math.max(0, 1 + P.ghost_energy_gain * (energy - P.energy_pivot));
  const throwEvery = Math.round(d.throw_every), out = [], held = Array(steps).fill("_").join(" ");
  let lastKeep = 1;
  let heard = 0, any = false;
  for (let b = 0; b < bars; b++) {
    const abs = sec.bar0 + b, q = b % phrase, p = Math.floor(abs / phrase);
    if (b < enterBar || b >= leaveBar || (!pl && !mask[q % mask.length]) || (restsInDrop && b >= dropFrom && b < dropTo)) { out.push(fRing ? held : rest); continue; }
    const ease = b < P.ease_bars ? P.ease_floor + (1 - P.ease_floor) * (b / P.ease_bars) : 1;
    const keep = d.solid ? 1 : clamp01((d.level + d.energy_gain * (energy - P.energy_pivot)) * rowLevel * row.density * P.density * ease);
    let lv = Array(steps).fill(0); const hold = new Set(); lastKeep = keep;
    const altOn = d.alt_every >= 1 && q === wrap(d.alt_bar, phrase) && p % Math.round(d.alt_every) === Math.round(d.alt_every) - 1 && energy >= d.alt_min_energy && R("alt", p)() < d.alt_chance * P.drop_frequency * row.drop;
    if (altOn) { for (let s = 0; s < steps; s++) hold.add(s); for (const s of list(d.alt_steps)) lv[wrap(s, steps)] = 2; }
    else {
      const m = b % M, mo = motifAt(Math.floor(abs / Math.max(1, g.mutate_bars)))[m];
      if (!pl) for (let s = 0; s < steps; s++) if (mo[s] && keepU[m][s] < keep) lv[s] = mo[s];
      if (eHits > 0 && !fRing) for (let s = 0; s < steps; s++) {
        const pos = ((d.cross ? abs * steps : 0) + s + ePhase) % eLen;
        if (eSet.has(pos) && eKeep[pos] < (pl ? Math.max(keep, 0.9) : keep)) lv[s] = Math.max(lv[s], pos === 0 && d.accent_head ? 3 : 2);
      }
      if (!pl) for (const s0 of list(d.ghost_pool)) { const s = wrap(s0, steps); if (!lv[s] && ghostU[m][s] < ghostGain * ease) lv[s] = 1; }
      if (keep > 0 && !pl) for (const s0 of list(CH.ghost_steps)) { const s = wrap(s0, steps); if (!lv[s] && ghostU[m][s] < (CH.ghost_odds ?? 0.3) * keep * ease) lv[s] = 1; }
    }
    if (b % turn === turn - 1 && R("fill", b)() < P.fill_frequency * row.fill) {
      if (pl) { for (let s = Math.max(0, Math.round(d.fill_cut_from)); s < steps; s++) { lv[s] = 0; hold.add(s); } }
      else if (R("roll", id, b)() < d.fill_roll) {
        let last = -1;
        for (let s = wrap(d.roll_from, steps); s < steps; s += Math.max(1, Math.round(d.roll_stride))) { lv[s] = Math.max(lv[s], 2); last = s; }
        if (last >= 0) lv[last] = 3;
      } else {
        for (let s = Math.max(0, Math.round(d.fill_cut_from)); s < steps; s++) { lv[s] = 0; hold.add(s); }
        if (list(d.fill_pickup).length && R("pickup", id, b)() < d.fill_pickup_chance) for (const s of d.fill_pickup) lv[wrap(s, steps)] = 2;
      }
    }
    for (let s = 0; s < steps; s++) if (lv[s] === 2 && accents.has(s)) lv[s] = 3;
    const shift = wrap(d.shift, steps);
    if (shift) lv = lv.map((_, s) => lv[wrap(s - shift, steps)]);
    if (d.mirror) lv = lv.slice().reverse();
    const toks = lv.map((v) => {
      if (v >= 2) { heard++; any = true; if (throwEvery > 0 && heard % throwEvery === 0) return P.throw_token; }
      if (v === 1) any = true;
      return TOKENS[v];
    }).map((t, s) => (fRing && t === "." && hold.has(s) ? "_" : t));
    if (fRing) any = true;
    out.push(toks.join(" "));
  }
  if (any && fRing) out.ring = { ek: eHits, en: eLen, er: ((d.cross ? sec.bar0 * steps : 0) + ePhase) % eLen, keep: Math.round(lastKeep * 1000) / 1000, v: 0.85, vh: d.accent_head ? 1 : 0.85 };
  return any ? out : null;
}

export const rhythm = (g, sec, R) => {
  const P = g.rhythm, kit = P.kit_ids[P.kit] ? P.kit : Object.keys(P.kit_ids)[0], ids = list(P.kit_ids[kit]);
  const row = merge(P.sections.default, P.sections[sec.name] ?? {}), tracks = {};
  let rings = null;
  for (const id of Object.keys(P.drums)) {
    if (!ids.includes(id)) continue;
    const bars = drumBars(id, g, sec, R, P, row);
    if (bars) { tracks[id] = bars; if (bars.ring) (rings ??= {})[id] = bars.ring; }
  }
  let polyOut = null;
  const PY = P.poly ?? {}, rp = seeded(g.seed, "rhythm-poly", sec.cycle), lens = list(PY.lens), sh = list(PY.share);
  if (lens.length && (PY.odds ?? 0) > rp() && sec.name !== "break") {
    const first = Math.floor(rp() * lens.length), __poly = {};
    list(PY.lanes).filter((x) => tracks[x]).slice(0, Math.max(0, Math.round(PY.layers ?? 1))).forEach((x, i) => { __poly[x] = { len: lens[(first + i) % lens.length], share: (sh[0] ?? 0.25) + rp() * ((sh[1] ?? 0.25) - (sh[0] ?? 0.25)) }; });
    const PP = { ...P, __poly }; polyOut = Object.fromEntries(Object.entries(__poly).map(([k, v]) => [k, v.len]));
    for (const id in __poly) { const bars = drumBars(id, g, sec, R, PP, row); if (rings) delete rings[id]; if (bars) { tracks[id] = bars; if (bars.ring) (rings ??= {})[id] = bars.ring; } else delete tracks[id]; }
  }
  const clear = Math.max(0, Math.min(1, +P.kick_clear || 0));
  if (clear > 0 && tracks.kick) {
    const keep = new Set(list(P.kick_clear_keep)), kickBars = tracks.kick.map((bar) => bar.split(" "));
    for (const id of Object.keys(tracks)) {
      if (id === "kick" || keep.has(id)) continue;
      const rc = seeded(g.seed, "rhythm-kick-clear", sec.cycle, id);
      tracks[id] = tracks[id].map((bar, b) => { const k = kickBars[b % kickBars.length]; return bar.split(" ").map((t, i) => (t !== "." && k[i] && k[i] !== "." && rc() < clear ? "." : t)).join(" "); });
    }
  }
  const feel = {}; let kickContour = null;
  for (const [id, f] of Object.entries(P.feel ?? {})) {
    if (!tracks[id] || !Array.isArray(f.nu)) continue;
    const rf = seeded(g.seed, "rhythm-feel", sec.cycle, id), [lo, hi] = f.nu, lean = clamp01((1 - (sec.energy ?? 0.5)) * (P.feel_energy ?? 0.6) + rf() * (1 - (P.feel_energy ?? 0.6)));
    feel[id] = { nu: Math.round((lo + (hi - lo) * lean) * 10) / 10, ...(f.hm != null ? { hm: Math.round(f.hm * (P.hm_scale ?? 1) * 10) / 10 } : {}), ...(f.dw != null ? { dw: f.dw } : {}), ...(f.ga != null ? { ga: f.ga } : {}) };
  }
  if (P.snare_lag != null) feel.snare = { ...(feel.snare ?? {}), nu: Number(P.snare_lag) };
  let patch = { ...(P.patch ?? {}) };
  const KC = P.kick_contours ?? {}, names = Object.keys(KC), cm = clamp01(+P.kick_contour_mix || 0);
  if (names.length && cm > 0) {
    const rc = seeded(g.seed, "rhythm-kick-contour", sec.cycle), a = names[Math.floor(rc() * names.length)], z = names[Math.floor(rc() * names.length)], e = clamp01(sec.energy ?? 0.5);
    const want = {}; for (const k of new Set([...Object.keys(KC[a]), ...Object.keys(KC[z])])) want[k] = (KC[a][k] ?? KC[z][k]) * (1 - e) + (KC[z][k] ?? KC[a][k]) * e;
    const kick = { ...(patch.kick ?? {}) };
    for (const k in want) { const m = kick[k] ?? want[k]; kick[k] = Math.round((m + (want[k] - m) * cm) * 1e4) / 1e4; }
    patch.kick = kick; kickContour = a === z ? a : a + ">" + z;
  }
  { const SV = P.snare_vary; if (SV && tracks.snare) { const rs = seeded(g.seed, "rhythm-snare", sec.cycle), sn = { ...(patch.snare ?? {}) };
    for (const [k, r] of Object.entries(SV)) if (sn[k] == null && Array.isArray(r)) sn[k] = Math.round((r[0] + (r[1] - r[0]) * rs()) * 1e3) / 1e3;
    patch.snare = sn; } }
  patch = merge(patch, row.patch ?? {});
  const MAT = P.materials ?? {}, en = clamp01(sec.energy ?? 0.5);
  for (const id of Object.keys(tracks)) {
    const pool = (P.material_pool?.[id] ?? []).filter((m) => MAT[m]); if (!pool.length) continue;
    const rm = seeded(g.seed, "rhythm-material", sec.cycle, id), a = MAT[pool[Math.floor(rm() * pool.length)]], z = MAT[pool[Math.floor(rm() * pool.length)]];
    const mat = {}; for (const k of ["f", "q", "g", "air", "af"]) mat[k] = Math.round(((a[k] ?? 0) * (1 - en) + (z[k] ?? 0) * en) * 1000) / 1000;
    feel[id] = { ...(feel[id] ?? {}), mat };
  }
  const fb = Math.min(P.dub_feedback_max, (row.dub?.fb ?? 0) * P.dub_amount * Math.max(0.3, Math.min(2.2, g.melody?.space ?? 1))), swing = Math.max(0, Math.min(P.swing_max, g.swing * P.swing_scale + P.swing_offset));
  return { ...(rings ? { rings } : {}), ...(polyOut ? { poly: polyOut } : {}), song: kit, swing: Math.round(swing * 1e3) / 1e3, tracks, feel, dub: fb > 0 ? { fb: Math.round(fb * 1e3) / 1e3, time: row.dub.time } : null, bed: P.bed, ...(Object.keys(patch).length ? { patch } : {}), ...(kickContour ? { kick_contour: kickContour } : {}) };
};
