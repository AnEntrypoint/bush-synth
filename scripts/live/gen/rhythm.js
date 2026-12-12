import { hashOf, seeded, merge, r3, c01 } from "./seed.js";
import { RHYTHM as DEFAULTS } from "./defaults.js";
export { DEFAULTS };

const TOKENS = [".", "o", "x", "X"];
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
  const restsInDrop = cyc(id, "drop")() < d.drop_rest, ghostGain = d.ghost * P.ghost * (row.ghost ?? 1) * Math.max(0, 1 + P.ghost_energy_gain * (energy - P.energy_pivot));
  const throwEvery = Math.round(d.throw_every), out = [], held = Array(steps).fill("_").join(" ");
  let lastKeep = 1;
  let heard = 0, any = false;
  for (let b = 0; b < bars; b++) {
    const abs = sec.bar0 + b, q = b % phrase, p = Math.floor(abs / phrase);
    if (b < enterBar || b >= leaveBar || (!pl && !mask[q % mask.length]) || (restsInDrop && b >= dropFrom && b < dropTo)) { out.push(fRing ? held : rest); continue; }
    const ease = b < P.ease_bars ? P.ease_floor + (1 - P.ease_floor) * (b / P.ease_bars) : 1;
    const keep = d.solid ? 1 : c01((d.level + d.energy_gain * (energy - P.energy_pivot)) * rowLevel * row.density * P.density * ease);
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
    const bb = Math.max(2, Math.round(P.breath_bars ?? 0)), bq = abs % bb;
    if (P.breath_bars && !CH.__fixed && !["kick", "snare", "clap"].includes(id)) {
      if (bq === 0) { const h = lv.findIndex((v) => v === 2); if (h >= 0) lv[h] = 3; }
      else if (bq !== bb - 1 && bq % 2 === 1 && R("breath", id, abs)() < (P.breath_dip ?? 0)) lv = lv.map((v) => (v === 3 ? 2 : v));
    }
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
  if (any && fRing) out.ring = { ek: eHits, en: eLen, er: ((d.cross ? sec.bar0 * steps : 0) + ePhase) % eLen, keep: r3(lastKeep), v: 0.85, vh: d.accent_head ? 1 : 0.85 };
  return any ? out : null;
}

const groovePass = (g, sec, P, tracks, rings, poly) => {
  const GV = P.groove; if (!GV?.on || !tracks.kick && !Object.keys(tracks).length) return null;
  const n = Math.max(1, Math.round(g.steps || 16)), name = sec.name, en = c01(sec.energy ?? 0.5), style = g.track_info?.style ?? "", ST = GV.styles?.[style] ?? GV.styles?.default ?? {};
  const rs = seeded(g.seed, "rhythm-groove", sec.cycle, sec.bar0 ?? 0, name), kind = GV.kinds?.[name] ?? GV.kinds?.default ?? 0;
  const struck = (t) => !!t && t !== "." && t !== "_", acc = (t) => t === "x" || t === "X" || t === "D" || t === "d";
  const K = (tracks.kick ?? []).map((r) => String(r ?? "").split(" ")), kickAt = (b, s) => struck(K[b]?.[s]);
  const lanes = Object.keys(tracks).filter((id) => id !== "kick" && !rings?.[id] && !poly?.[id]);
  const rows = {}; for (const id of lanes) rows[id] = tracks[id].map((r) => (r ? r.split(" ") : null));
  const okRow = (c) => c && c.length === n && !c.includes("_"), lit = (id) => rows[id].some((c) => okRow(c) && c.some(acc));
  const cap = Math.max(1, Math.round(GV.cap ?? n)), count = (c) => c.filter(struck).length;
  const pick = (w) => { const e = Object.entries(w).filter(([, v]) => v > 0), t = e.reduce((a, [, v]) => a + v, 0); let u = rs() * t; for (const [k, v] of e) if ((u -= v) <= 0) return k; return e[e.length - 1]?.[0]; };
  const info = { devices: [], ghosts: 0 };
  const SY = GV.sync ?? {}, DW = {}; for (const d of Object.keys(SY.devices ?? {})) DW[d] = (SY.devices[d].weight ?? 1) * (ST[d] ?? 1) * (SY.kinds?.[name]?.[d] ?? 1);
  const nDev = Math.min(Math.round(SY.max ?? 2), Math.floor((SY.count?.[name] ?? kind) * (SY.max ?? 2) * (0.6 + 0.4 * en) + rs()));
  for (let i = 0; i < nDev; i++) {
    const dev = pick(DW); if (!dev) break; DW[dev] = 0; const D = SY.devices[dev], cand = list(D.lanes).filter((id) => rows[id] && lit(id)); if (!cand.length) continue;
    const id = cand[Math.floor(rs() * cand.length)], R = rows[id], every = list(D.every)[Math.floor(rs() * list(D.every).length)] ?? 1, on = (b) => b % every === every - 1;
    const free = (c, b, t) => t >= 0 && t < n && c[t] === "." && !kickAt(b, t);
    if (dev === "anticipate") { const at = list(D.steps).filter(() => rs() < (D.share ?? 0.5)); if (!at.length) at.push(list(D.steps)[list(D.steps).length - 1]);
      R.forEach((c, b) => { if (!okRow(c) || !on(b) || !c.some(acc)) return; for (const t of at) if (free(c, b, t) && count(c) < cap) c[t] = D.token ?? "x"; }); }
    else if (dev === "displace") { const dd = list(D.moves)[Math.floor(rs() * list(D.moves).length)] ?? 1;
      R.forEach((c, b) => { if (!okRow(c) || !on(b)) return; const xs = []; c.forEach((t, s) => { if (t === "X") xs.push(s); }); if (!xs.length) { const ix = []; c.forEach((t, s) => { if (t === "x") ix.push(s); }); if (ix.length) xs.push(ix[Math.floor(rs() * ix.length)]); }
        for (const s of xs) { const t = s + dd; if (t < 0 || t >= n || kickAt(b, t)) continue; if (c[t] === "." || c[t] === "x" || c[t] === "o" || c[t] === "g") { c[s] = c[s] === "X" ? "x" : c[s]; c[t] = "X"; } } }); }
    else if (dev === "three") { const span = list(D.span)[Math.floor(rs() * list(D.span).length)] ?? 2, ph = Math.floor(rs() * 3), cyc = Math.max(span, every * span);
      R.forEach((c, b) => { if (!okRow(c) || b % cyc < cyc - span || !c.some(acc)) return;
        for (let s = 0; s < n; s++) { const hot = ((b % span) * n + s) % 3 === ph; if (hot && struck(c[s])) c[s] = "X"; else if (hot && free(c, b, s) && rs() < (D.fill ?? 0.5) && count(c) < cap) c[s] = "x"; else if (!hot && c[s] === "X") c[s] = "x"; } }); }
    else if (dev === "push") { const dir = rs() < (D.early ?? 0.5) ? -1 : 1;
      R.forEach((c, b) => { if (!okRow(c) || !on(b)) return; const hs = []; c.forEach((t, s) => { if (acc(t)) hs.push(s); }); const o = c.slice();
        for (const s of hs) { const t = s + dir; if (t >= 0 && t < n && o[t] === "." && c[t] === "." && !kickAt(b, t)) { c[t] = c[s]; c[s] = "."; } } }); }
    info.devices.push(dev + ":" + id);
  }
  const GH = GV.ghost ?? {}, dens = list(GH.density).length === 2 ? GH.density[0] + rs() * (GH.density[1] - GH.density[0]) : 1, amt = kind * dens * (ST.ghost ?? 1) * Math.max(0, 1 + (GH.energy ?? 0) * (en - 0.5)), reach = Math.max(1, Math.round(list(GH.reach)[0] + rs() * (list(GH.reach)[1] - list(GH.reach)[0])));
  const nb = Math.max(1, (tracks.kick ?? Object.values(tracks)[0] ?? []).length), rise = (b) => Math.max(0, 1 + (GH.rise?.[name] ?? 0) * (nb > 1 ? b / (nb - 1) - 0.5 : 0)), pos = list(GH.pos).length === 4 ? GH.pos : [1, 1, 1, 1];
  const before = c01((GH.before ?? 0.5) + (rs() - 0.5) * (GH.lean ?? 0.4)), phrase = Math.max(1, Math.round(GH.vary_phrase ?? 4)), hands = new Set(list(GH.hands));
  for (const id of lanes) {
    const lw = GH.lanes?.[id] ?? 0; if (lw <= 0 || !lit(id)) continue;
    const M = list(GH.motif_bars)[Math.floor(rs() * list(GH.motif_bars).length)] ?? 1, W = Array.from({ length: M + 1 }, () => Array.from({ length: n }, () => rs())), want = lw * amt * (GH.per_bar ?? 1);
    rows[id].forEach((c, b) => {
      if (!okRow(c) || !c.some(acc)) return;
      const slot = b % phrase === phrase - 1 && W[M][0] < (GH.vary ?? 0) ? M : b % M, w = W[slot], k = Math.min(hands.has(id) ? (GH.hands_max ?? 1) : n, Math.floor(want * rise(b) + w[1]));
      if (k <= 0) return;
      const near = []; for (let s = 0; s < n; s++) { if (c[s] !== "." || kickAt(b, s)) continue; let bf = 0, af = 0; for (let d = 1; d <= reach; d++) { if (acc(c[s + d])) bf = 1; if (acc(c[s - d])) af = 1; } if (bf || af) near.push([s, (w[s] * (bf ? before : 0) + w[s] * (af ? 1 - before : 0) + (bf && af ? 0.2 : 0)) * pos[s % 4]]); }
      near.sort((x, y) => y[1] - x[1]);
      let put = 0; for (const [s] of near) { if (put >= k || count(c) >= cap) break; c[s] = w[(s + 7) % n] < (GH.flicker ?? 0) ? "g" : "o"; put++; info.ghosts++; }
    });
  }
  const SP = GH.snare_pocket, spOdds = c01((SP?.odds?.[name] ?? 0) * dens * (ST.ghost ?? 1));
  if (SP && spOdds > 0 && rows.snare && lit("snare") && list(SP.cells).length) {
    const cell = SP.cells[Math.floor(rs() * SP.cells.length)], turn = list(SP.turn)[Math.floor(rs() * list(SP.turn).length)] ?? cell, M = list(SP.motif_bars)[Math.floor(rs() * list(SP.motif_bars).length)] ?? 2;
    const gate = Array.from({ length: M }, () => rs()), fl = Array.from({ length: n }, () => rs()); info.snare = 0;
    rows.snare.forEach((c, b) => {
      if (!okRow(c) || !c.some(acc) || gate[b % M] >= Math.min(1, spOdds * rise(b))) return;
      for (const s of b % phrase === phrase - 1 ? turn : cell) if (s < n && c[s] === "." && !kickAt(b, s) && count(c) < cap) { c[s] = fl[s] < (SP.flicker ?? 0) ? "g" : "o"; info.ghosts++; info.snare++; }
    });
  }
  for (const id of lanes) rows[id].forEach((c, b) => { if (c) tracks[id][b] = c.join(" "); });
  for (const id of Object.keys(tracks)) { if (id === "kick" || !Array.isArray(tracks[id])) continue; tracks[id].forEach((r, b) => { if (!r) return; const c = r.split(" "); if (!okRow(c)) return; let hit = 0; for (let s = 0; s < n; s++) if ((c[s] === "o" || c[s] === "g") && kickAt(b, s)) { c[s] = "."; hit = 1; } if (hit) tracks[id][b] = c.join(" "); }); }
  const SW = GV.swing ?? {}, PC = list(SW.pct).length === 2 ? SW.pct : [52, 58], rp = seeded(g.seed, "rhythm-pocket", sec.cycle);
  const pct = Math.max(PC[0], Math.min(PC[1], PC[0] + rp() * (PC[1] - PC[0]) + (SW.style?.[style] ?? 0) + (SW.kinds?.[name] ?? 0) + (rs() - 0.5) * 2 * (SW.jitter ?? 0)));
  const sw = (pct - 50) / 25; info.swing_pct = Math.round(pct * 10) / 10; return { sw, lanes: SW.lanes ?? {}, info };
};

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
  const clear = c01(+P.kick_clear || 0);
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
    const rf = seeded(g.seed, "rhythm-feel", sec.cycle, id), [lo, hi] = f.nu, lean = c01((1 - (sec.energy ?? 0.5)) * (P.feel_energy ?? 0.6) + rf() * (1 - (P.feel_energy ?? 0.6)));
    feel[id] = { nu: Math.round((lo + (hi - lo) * lean) * 10) / 10, ...(f.hm != null ? { hm: Math.round(f.hm * (P.hm_scale ?? 1) * 10) / 10 } : {}), ...(f.dw != null ? { dw: f.dw } : {}), ...(f.ga != null ? { ga: f.ga } : {}) };
  }
  if (P.snare_lag != null) feel.snare = { ...(feel.snare ?? {}), nu: Math.round((Number(P.snare_lag) + Math.max(-4, Math.min(4, feel.kick?.nu ?? 0))) * 10) / 10 };
  let patch = { ...(P.patch ?? {}) };
  const KC = P.kick_contours ?? {}, names = Object.keys(KC), cm = c01(+P.kick_contour_mix || 0);
  if (names.length && cm > 0) {
    const rc = seeded(g.seed, "rhythm-kick-contour", sec.cycle), a = names[Math.floor(rc() * names.length)], z = names[Math.floor(rc() * names.length)], e = c01(sec.energy ?? 0.5);
    const want = {}; for (const k of new Set([...Object.keys(KC[a]), ...Object.keys(KC[z])])) want[k] = (KC[a][k] ?? KC[z][k]) * (1 - e) + (KC[z][k] ?? KC[a][k]) * e;
    const kick = { ...(patch.kick ?? {}) };
    for (const k in want) { const m = kick[k] ?? want[k]; kick[k] = Math.round((m + (want[k] - m) * cm) * 1e4) / 1e4; }
    patch.kick = kick; kickContour = a === z ? a : a + ">" + z;
  }
  { const SV = P.snare_vary; if (SV && tracks.snare) { const rs = seeded(g.seed, "rhythm-snare", sec.cycle), sn = { ...(patch.snare ?? {}) };
    for (const [k, r] of Object.entries(SV)) if (sn[k] == null && Array.isArray(r)) sn[k] = Math.round((r[0] + (r[1] - r[0]) * rs()) * 1e3) / 1e3;
    patch.snare = sn; } }
  patch = merge(patch, row.patch ?? {});
  const MAT = P.materials ?? {}, en = c01(sec.energy ?? 0.5);
  for (const id of Object.keys(tracks)) {
    const pool = (P.material_pool?.[id] ?? []).filter((m) => MAT[m]); if (!pool.length) continue;
    const rm = seeded(g.seed, "rhythm-material", sec.cycle, id), a = MAT[pool[Math.floor(rm() * pool.length)]], z = MAT[pool[Math.floor(rm() * pool.length)]];
    const mat = {}; for (const k of ["f", "q", "g", "air", "af"]) mat[k] = r3(((a[k] ?? 0) * (1 - en) + (z[k] ?? 0) * en));
    feel[id] = { ...(feel[id] ?? {}), mat };
  }
  const fb = Math.min(P.dub_feedback_max, (row.dub?.fb ?? 0) * P.dub_amount * Math.max(0.3, Math.min(2.2, g.melody?.space ?? 1))), swing = Math.max(0, Math.min(P.swing_max, g.swing * P.swing_scale + P.swing_offset));
  return { ...(rings ? { rings } : {}), ...(polyOut ? { poly: polyOut } : {}), song: kit, swing: Math.round(swing * 1e3) / 1e3, tracks, feel, dub: fb > 0 ? { fb: Math.round(fb * 1e3) / 1e3, time: row.dub.time } : null, bed: P.bed, ...(Object.keys(patch).length ? { patch } : {}), ...(kickContour ? { kick_contour: kickContour } : {}) };
};

export const shadow = (g, sec, R, out) => {
  const S = g.rhythm?.shadow ?? DEFAULTS.shadow, tracks = out?.tracks, bs = out?.bass;
  if (!S?.on || !tracks || !bs?.pattern || !list(S.sections).includes(sec.name) || !(list(S.styles).includes(g.track_info?.style) || (g.character?.rhythm?.hands ?? 1) >= (S.hands_any ?? 1.5))) return null;
  const n = Math.max(1, Math.round(g.steps || 16)), energy = c01(sec.energy ?? 0.5), BT = String(bs.pattern).trim().split(/\s+/), nBars = Math.min(sec.bars | 0, Math.ceil(BT.length / n));
  const note = (t) => /^[a-g]/.test(t ?? "."), struck = (t) => t && t !== "." && t !== "_";
  const kickRows = tracks.kick ?? [], kickAt = (b, s) => struck(kickRows[b]?.split(" ")[s]);
  const ids = list(S.voices).filter((id) => tracks[id] && !out.rings?.[id] && (S.poly || !out.poly?.[id]) && tracks[id].some((row) => String(row ?? "").split(" ").some(struck)));
  const cells = {}, cell = (id, b) => (cells[id + ":" + b] ??= tracks[id][b] ? tracks[id][b].split(" ") : null), ok = (c) => c && c.length === n && !c.includes("_");
  const onsets = [], rests = []; let total = 0, counted = 0;
  for (let b = 0; b < nBars; b++) {
    const on = []; for (let s = 0; s < n; s++) if (note(BT[b * n + s])) on.push(s);
    const free = Array.isArray(bs.gaps?.[b]) ? bs.gaps[b].filter((s) => !note(BT[b * n + s])) : Array.from({ length: n }, (_, s) => s).filter((s) => { const t = BT[b * n + s] ?? "."; return !note(t) && t !== "-"; });
    const runs = []; for (const s of free) { const r = runs[runs.length - 1]; if (r && r[0] + r[1] === s) r[1]++; else runs.push([s, 1]); }
    onsets.push(on); rests.push(runs); if (on.length) { total += on.length; counted++; }
  }
  const perBar = counted ? total / counted : 0, res = { follow: 0, rolls: 0, click: 1, roll_at: [] }; out.shadow = res;
  const K = S.kick ?? {}, kp = out.patch?.kick;
  if (K.on && counted && kp && typeof kp.click === "number") { res.click = 1 + Math.max(0, Math.min(K.max, K.gain * c01((K.full - perBar) / K.full))); kp.click = Math.round(kp.click * res.click * 1e4) / 1e4; }
  if (!ids.length) return res;
  const span = Math.max(1, Math.round(S.phrase_bars)), lit = Array.from({ length: nBars }, (_, b) => ids.some((id) => String(tracks[id][b] ?? "").split(" ").some(struck))), open = lit.slice();
  { let room = Math.floor(c01(g.hand_cap?.max ?? S.bars_max) * nBars) - lit.filter(Boolean).length; const rp = R("rhythm", "shadow", "phrases"), order = Array.from({ length: Math.ceil(nBars / span) }, (_, q) => [q, rp()]).sort((x, y) => x[1] - y[1]).map(([q]) => q);
    for (const q of order) { const want = []; for (let b = q * span; b < Math.min(nBars, (q + 1) * span); b++) if (!lit[b] && onsets[b].length) want.push(b); if (!want.length || want.length > room) continue; room -= want.length; for (const b of want) open[b] = true; } }
  const F = S.follow ?? {}, share = Math.max(0, Math.min(F.cap, F.lo + F.slope * energy)), rf = R("rhythm", "shadow", "follow"), runMax = Math.max(1, Math.round(F.run_max));
  const runAt = (c, s) => { let k = 1; for (let i = s - 1; i >= 0 && struck(c[i]); i--) k++; for (let i = s + 1; i < n && struck(c[i]); i++) k++; return k; };
  let last = null;
  for (let b = 0; b < nBars; b++) for (const s of onsets[b]) {
    const u = rf(), pick = rf();
    if (u >= share || !open[b] || kickAt(b, s)) continue;
    const can = ids.filter((id) => { const c = cell(id, b); return ok(c) && c[s] === "." && runAt(c, s) <= runMax; });
    if (!can.length) continue;
    const pool = can.length > 1 ? can.filter((id) => id !== last) : can, id = pool[Math.floor(pick * pool.length)];
    cell(id, b)[s] = F.token; last = id; res.follow++;
  }
  const L = S.roll ?? {}, odds = Math.max(0, Math.min(L.cap, L.lo + L.slope * energy)), phrase = Math.max(1, Math.round(L.phrase_bars)), minGap = Math.max(1, Math.round(L.min_gap));
  let prev = -2;
  for (let p0 = 0; p0 < nBars; p0 += phrase) {
    const rl = R("rhythm", "shadow", "roll", Math.floor((sec.bar0 + p0) / phrase)), u = rl(), barPick = rl(), gapPick = rl(), idPick = rl(), startPick = rl();
    const endAbs = sec.bar0 + p0 + phrase, lvl = endAbs % 16 === 0 ? (L.w16 ?? 1.6) : endAbs % 8 === 0 ? (L.w8 ?? 1.1) : (L.w4 ?? 0.45);
    if (u >= Math.min(1, odds * lvl)) continue;
    const bars = []; for (let b = p0; b < Math.min(nBars, p0 + phrase); b++) if (b - prev > 1 && open[b] && onsets[b].length && rests[b].some((r) => r[1] >= minGap)) bars.push(b);
    if (!bars.length) continue;
    const b = lvl > 1 && bars.includes(Math.min(nBars, p0 + phrase) - 1) && barPick < (L.end_pull ?? 0.7) ? Math.min(nBars, p0 + phrase) - 1 : bars[Math.floor(barPick * bars.length)], gaps = rests[b].filter((r) => r[1] >= minGap), gap = gaps[Math.floor(gapPick * gaps.length)];
    const plain = ids.filter((id) => !out.poly?.[id]), order = plain.map((_, i) => plain[(i + Math.floor(idPick * plain.length)) % plain.length]);
    for (const id of order) {
      const c = cell(id, b); if (!ok(c)) continue;
      const rc = seeded(g.seed, "rhythm-shadow-cell", sec.cycle, id), want = list(L.cells)[Math.floor(rc() * list(L.cells).length)] ?? [3, 4];
      const fit = [want, ...list(L.cells)].find((x) => x[1] <= gap[1]) ?? [Math.min(want[0], gap[1]), gap[1]];
      const at = Array.from({ length: fit[0] }, (_, i) => Math.round((i * fit[1]) / fit[0])).filter((v, i, a) => a.indexOf(v) === i), room = gap[1] - (at[at.length - 1] + 1);
      const s0 = gap[0] + Math.floor(startPick * (room + 1)), put = at.map((v) => s0 + v);
      if (put.some((s) => c[s] !== "." || (!L.over_kick && kickAt(b, s)))) continue;
      const full = c.filter(struck).length + put.length; if (full > n * L.fill_max) continue;
      put.forEach((s, i) => { c[s] = i === put.length - 1 ? L.end_token : L.token; });
      prev = b; res.rolls++; res.roll_at.push([id, b, put]); break;
    }
  }
  for (const key in cells) { const [id, b] = key.split(":"); if (cells[key]) tracks[id][+b] = cells[key].join(" "); }
  return res;
};

export const handFollow = (g, sec, out) => {
  const F = g.rhythm?.hand_follow ?? DEFAULTS.hand_follow, T = out?.tracks, bs = out?.bass;
  if (!F?.on || !T || !bs?.pattern || !list(F.sections).includes(sec.name)) return null;
  const n = Math.max(1, Math.round(g.steps || 16)), BT = String(bs.pattern).trim().split(/\s+/), bars = Math.min(sec.bars | 0, Math.floor(BT.length / n));
  const note = (t) => /^[a-g]/.test(t ?? "."), hit = (t) => !!t && t !== "." && t !== "_" && t !== "-";
  const ids = list(F.voices).filter((id) => Array.isArray(T[id]) && T[id].some((row) => String(row ?? "").split(" ").some(hit)));
  if (!ids.length || !bars) return null;
  const rows = {}; for (const id of ids) rows[id] = T[id].map((row) => (row ? row.split(" ") : null));
  const okRow = (c) => c && c.length === n, at = (b, s) => ids.some((id) => okRow(rows[id][b]) && hit(rows[id][b][s]));
  const run = (c, s) => { let k = 1; for (let i = s - 1; i >= 0 && hit(c[i]); i--) k++; for (let i = s + 1; i < n && hit(c[i]); i++) k++; return k; };
  const r = seeded(g.seed ?? 0, "hand-follow", sec.cycle ?? 0, sec.idx ?? 0, sec.name);
  let E = 0, D = 0, H0 = 0; const off = [];
  for (let b = 0; b < bars; b++) { for (let s = 0; s < n; s++) if (note(BT[b * n + s])) { E++; if (at(b, s)) D++; }
    for (const id of ids) { const c = rows[id][b]; if (!c) continue; for (let s = 0; s < c.length; s++) if (hit(c[s])) { H0++; if (okRow(c) && !note(BT[b * n + s])) off.push([id, b, s]); } } }
  if (!E) return null;
  const sh = list(F.share), goal = Math.round(E * ((sh[0] ?? 0.47) + ((sh[1] ?? 0.57) - (sh[0] ?? 0.47)) * r())), res = { before: +(D / E).toFixed(3), moved: 0, added: 0 };
  for (let i = off.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [off[i], off[j]] = [off[j], off[i]]; }
  const reach = F.reach ?? 2, mv = Math.floor(off.length * (F.move_max ?? 0.75));
  for (const [id, b, s] of off) { if (D >= goal || res.moved >= mv) break; const c = rows[id][b];
    for (let d = 1; d <= reach; d++) { const q = [s - d, s + d].find((x) => x >= 0 && x < n && note(BT[b * n + x]) && !at(b, x) && !hit(c[x])); if (q == null) continue;
      const tok = c[s]; c[s] = "."; c[q] = tok; if (run(c, q) > (F.run_max ?? 2)) { c[q] = "."; c[s] = tok; continue; } res.moved++; D++; break; } }
  const room = Math.floor(H0 * (F.add_max ?? 0.2)), free = [];
  if (D < goal) for (let b = 0; b < bars; b++) { const lit = ids.filter((id) => okRow(rows[id][b]) && rows[id][b].some(hit)); if (!lit.length) continue; for (let s = 0; s < n; s++) if (note(BT[b * n + s]) && !at(b, s)) free.push([lit[0], b, s]); }
  for (let i = free.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [free[i], free[j]] = [free[j], free[i]]; }
  for (const [id, b, s] of free) { if (D >= goal || res.added >= room) break; const c = rows[id][b]; if (hit(c[s])) continue; const was = c[s]; c[s] = F.token ?? "o"; if (run(c, s) > (F.run_max ?? 2)) { c[s] = was; continue; } res.added++; D++; }
  for (const id of ids) rows[id].forEach((c, b) => { if (c) T[id][b] = c.join(" "); });
  res.share = +(D / E).toFixed(3); out.hand_follow = res; return res;
};
export const groove = (g, sec, out) => {
  const P = g.rhythm; if (!P?.groove?.on || !out?.tracks) return out;
  const r = groovePass(g, sec, P, out.tracks, out.rings, out.poly); if (!r) return out;
  const q = (m) => Math.round(Math.max(0, Math.min(P.swing_max, r.sw * m)) * 1e3) / 1e3; out.swing = q(r.lanes.hat ?? 1); out.feel ??= {};
  for (const id of Object.keys(out.tracks)) if (id !== "kick" && r.lanes[id] != null) out.feel[id] = { ...(out.feel[id] ?? {}), sw: q(r.lanes[id]) };
  out.groove = r.info; return out;
};
