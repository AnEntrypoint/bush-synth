import { hashOf, NAMES, r2, r3, c01 } from "./gen/seed.js";
import { roleMix } from "./gen/mix.js";

let BAND = null, GEN = null, KITS = null, SNARES = null;
const CAP1 = new Set(["tone", "nw", "sn"]);
const kitFor = (mat, u) => { const names = Object.keys(KITS).sort((a, b) => Math.abs(KITS[a].at - mat) - Math.abs(KITS[b].at - mat)); return names[u < 0.7 || names.length < 2 ? 0 : 1]; };
const kitHit = (e, K) => { const f = K[e?.m]; if (!f || !e.p) return e; const p = { ...(e.m === "hat" || e.m === "ohat" ? { lp: 20000 } : {}), ...e.p }; for (const [k, m] of Object.entries(f)) { if (k === "gain") continue; const re = new RegExp("^" + k + "$"); for (const q in p) if (typeof p[q] === "number" && re.test(q)) p[q] = Math.round((CAP1.has(q) ? Math.min(1, p[q] * m) : p[q] * m) * 1e6) / 1e6; } return f.gain && typeof e.g === "number" ? { ...e, p, g: Math.round(e.g * f.gain * 1e6) / 1e6 } : { ...e, p }; };
const REST = ". . . . . . . . . . . . . . . .";
const HIT_KEY = { snappy: "sn", tune: "tune", root_hz: "tune", pitch_env: "pe", pitch_time: "pt", decay: "d", click: "click", tone: "tone", sub: "sub", knock: "knock", env_shape: "shape", body_sat: "sat", click_hz: "chz", click_ms: "cms" };
const KICK_NEW = new Set(["knock", "shape", "sat", "chz", "cms"]);
const patchHits = (hits, patch) => {
  if (!patch) return hits;
  const set = {}; for (const k in patch) if (HIT_KEY[k] && (k !== "root_hz" || patch.tune == null)) { const x = +patch[k]; if (Number.isFinite(x)) set[HIT_KEY[k]] = x; }
  if (!Object.keys(set).length) return hits;
  const out = {}; for (const lane in hits) out[lane] = Array.isArray(hits[lane]) ? hits[lane].map((h) => h?.p ? { ...h, p: { ...h.p, ...Object.fromEntries(Object.entries(set).filter(([k]) => k in h.p || (/kick/.test(h.m ?? "") && KICK_NEW.has(k)))) } } : h) : hits[lane];
  if (set.tune && out.fx?.root != null) out.fx = { ...out.fx, root: set.tune };
  return out;
};
const HAND = ["congahi", "congalo", "bongo", "wood", "wood_g", "wood_a", "wood_b"], TUNES = [0.71, 0.8, 0.89, 1, 1.12, 1.26, 1.41], RINGS = [0.55, 0.75, 1, 1.35, 1.8];
const ZAP = { on: 1, peak_db: -16, rich_db: -13.5, sine_db: -25, perc_db: 6 };
const AIR = { mid: 0.55, span: 3.3 }, LEVEL = { kit_db: 4, bass_db: 5 };
const lift = (en, db) => Math.pow(10, (c01(en ?? AIR.mid) - AIR.mid) * db / 20);
const ADAPT = { hat: { groove: [2.32, -4.41, 3.83, -7.92, 9.11], lock: [-0.04, -3.95, 4.4, -11.68, 10.6], peak: [0.9, -5.04, -2.02, 3.85, 2.58] }, hat_db: [-3.6, 0], snare: [0.58, -12.3, 0, 7.96, 0], snare_db: [-3.5, 5.8] };
const plane = (c, a, mid) => { const v = [a.weather, a.pulse, a.lowend, a.density].map((x) => (typeof x === "number" ? x : 0.5) - mid); return c[0] + v.reduce((t, x, i) => t + c[i + 1] * x, 0); };
const hatDb = (axes, sec) => { const c = ADAPT.hat[sec]; return c ? Math.max(ADAPT.hat_db[0], Math.min(ADAPT.hat_db[1], plane(c, axes ?? {}, 0.5))) : 0; };
const snareDb = (axes, trim) => Math.max(ADAPT.snare_db[0], Math.min(ADAPT.snare_db[1], plane(ADAPT.snare, axes ?? {}, 0))) - (+trim || 0);
const WARP = { styles: ["bush-prog", "swamp-dub", "zenonesque", "tech-funk"], base: 0.15, energy: 0.35, brk: 0.3 };
const UNI_LIFT = { bass: 5.2, midbass: 0.4, midbass_ans: 2.5, bubble: 1.3 }, SUB = { voice: "sub_song13", mono_trim: 0.63, gain: 0.537, cutoff: 400, body_hpf: 95, floor_hz: 41, top_hz: 55, cut_lo: 320, cut_hi: 560, weight_db: 3, rests_in: ["break"] };
const TOP = { sections: ["groove", "peak"], d_min: 0.06, db: 6, hp_max: 5000 };
const dbg = (db) => Math.pow(10, db / 20);
const AUDIBLE = { shaker: { ref: "hat", db: -8 }, ride: { ref: "hat", db: -8 } };
const octUp = (pattern) => pattern.replace(/(^|\s)([a-g]b?)(-?\d)/g, (m, sp, n, o) => sp + n + (+o + 1));
const subLine = (pattern, en) => {
  return pattern.replace(/(^|\s)([a-g]b?)(-?\d)(\S*)/g, (m, sp, n, o, rest) => {
    let oct = +o; const k = NAMES.indexOf(n); if (k < 0) return m;
    const hz = (oc) => 440 * Math.pow(2, (k + 12 * (oc + 1) - 69) / 12);
    while (hz(oct) > SUB.top_hz && hz(oct - 1) >= SUB.floor_hz) oct--;
    while (hz(oct) < SUB.floor_hz) oct++;
    return sp + n + oct + rest;
  });
};
const SLOT = { bass: "uni1_a", acid: "uni1_b", screech: "uni1_c", zapfx: "uni1_d", bubble: "uni1_e", midbass: "uni2_a", midbass_ans: "uni2_b" };
const mapHits = (hits, ids, fn) => { for (const id of ids) if (hits[id]) { const o = {}; for (const tok in hits[id]) { const h = hits[id][tok]; o[tok] = tok === "fx" || !Array.isArray(h) ? h : h.map((e) => e && typeof e.g === "number" ? fn(e) : e); } hits[id] = o; } };
const gainBy = (f) => (e) => ({ ...e, g: e.g * f });
export const GHOST = { lo_db: 10, hi_db: 14, ids: ["hat", "ohat", "shaker", "snare", "rim", "congahi", "congalo", "bongo", "wood", "wood_b", "skank", "clap"], glue_db: { hat: 12, ohat: 3, snare: 5, congahi: 10, congalo: 13 } };
export const ghostDb = (energy) => Math.round((GHOST.lo_db + (GHOST.hi_db - GHOST.lo_db) * (1 - c01(energy ?? 0.55))) * 10) / 10;
const mg = (h) => { let a = 0, n = 0; for (const tok in h ?? {}) if (tok !== "fx" && Array.isArray(h[tok])) for (const e of h[tok]) if (e && typeof e.g === "number") { a += e.g; n++; } return n ? a / n : 0; };
const deadSwell = (p) => { if (p.id !== "zapfx") return false; const a = +(p.patch?.a ?? p.a ?? 0), t = String(p.pattern ?? "").split(/\s+/).filter(Boolean), n = t.filter((x) => x !== ".").length; return n > 0 && a >= 4 * (t.length / n) * 15 / (p.bpm || 137); };
const secOf = (A) => A.x.name ?? A.out.name, dry = (q) => !((+q?.delay_wet || 0) > 0) && !((+q?.reverb_wet || 0) > 0);
const RESTING = { early: ["bubble"], min_s: 1.5, max_s: 4, floor: 0.001, margin_s: 0.25 };
const PLUCK = { s_max: 0.01, d_mul: 5 };
const restOf = (p) => { const q0 = { ...p, ...(p.patch ?? {}) }; if (!RESTING.early.includes(p.id) && (+q0.s || 0) <= PLUCK.s_max && !(+q0.delay_wet > 0) && !(+q0.reverb_wet > 0) && +q0.d > 0) return r2(Math.min(RESTING.max_s, Math.max(0.5, (+q0.a || 0) + PLUCK.d_mul * q0.d + (+q0.r || 0) + RESTING.margin_s))); if (!RESTING.early.includes(p.id)) return RESTING.max_s; const q = { ...p, ...(p.patch ?? {}) }, wet = +q.delay_wet || 0, fb = Math.min(0.95, +q.delay_fb || 0), dt = +q.delay_time || 0; const tail = wet > 0 && fb > 0 && dt > 0 ? dt * Math.log(RESTING.floor) / Math.log(fb) : 0; return r2(Math.min(RESTING.max_s, Math.max(RESTING.min_s, (+q.r || 0) + tail + RESTING.margin_s))); };
const slotOf = (id, v) => SLOT[id] ?? v;
const CLEAN = { ids: ["bass", "midbass", "midbass_ans"], reso: 0.15, character: 0.2, envmod: 1, a: 0.004, s: 0.4 };
const clean = (o) => CLEAN.ids.includes(o.id) ? Object.assign(o, { tape: 0, drive: 0, post_drive: 0, reso: Math.min(+o.reso || 0, CLEAN.reso), character: Math.min(o.character ?? 0.5, CLEAN.character), envmod: Math.min(o.envmod ?? 0, CLEAN.envmod), a: Math.min(o.a ?? 0.003, CLEAN.a), s: Math.min(o.s ?? 0.3, CLEAN.s) }) : o;
const QUIET = { db: -36, keys: ["delay_wet", "reverb_wet", "phaser", "uchorus", "uphaser", "greyhole"] }, quiet = (o) => { const f = Math.pow(10, QUIET.db / 20); for (const k of QUIET.keys) if (+o[k] > 0 && +o[k] < f) o[k] = 0; return o; };
const PHRASE = 8, phraseS = (A, bars = PHRASE) => bars * 240 / A.x.bpm, stepOf = (A, el, bars) => Math.max(0, Math.floor((el - A.x.start) / phraseS(A, bars)));

const hatCount = (kit, ids, on) => { let X = 0, n = 0; for (const id of ids) for (const r of kit.A?.tracks?.[id] ?? []) for (const t of r.split(/\s+/)) if (t === "X") { X++; n++; } else if (on.includes(t)) n++; return n ? X / n : 0; };
const hatGain = (kit, sec, kg, hg) => {
  const K = KITS[kit.surface] ?? {}, f = [], LH = K.lock_hat, lock = LH && (LH.sections ?? ["lock"]).includes(sec) ? LH : null, top = TOP.sections.includes(sec);
  if (K.hat_ratio != null && kg > 0 && hg > 0) f.push(dbg(K.hat_ratio) * kg / hg);
  if (lock) { const LA = LH.acc_in?.[sec] ?? LH.acc; f.push(LH.g_in?.[sec] ?? LH.g, LA ? dbg(LA * hatCount(kit, ["hat", "ohat"], ["x", "o"])) : 1); }
  if (kit.adapt.hat_db) f.push(dbg(kit.adapt.hat_db));
  if (top) f.push(dbg(TOP.db ?? 0));
  if (K.hat_sec?.[sec]) f.push(dbg(K.hat_sec[sec]));
  const HM = K.hat_mat, M = kit.hits.hat?.fx?.mat; if (HM && M) { const pred = HM.base + HM.ring * (M.g ?? 0) * Math.min(1, Math.max(0, ((M.f ?? 0) - HM.f0) / HM.span)) + HM.acc * hatCount(kit, ["hat"], ["x", "o", "g"]); f.push(dbg(Math.max(HM.min, Math.min(HM.max, HM.line - pred)))); }
  return { f, lock, top };
};
const topP = (e) => e.p && typeof e.p.d === "number" ? { ...e.p, d: Math.max(e.p.d, TOP.d_min ?? 0), ...(typeof e.p.hp === "number" && TOP.hp_max ? { hp: Math.min(e.p.hp, TOP.hp_max) } : {}) } : e.p;
function buildKit(A, B, G, m) {
  const g = A.g, song = BAND[A.out.song] ? A.out.song : "song12", S = BAND[song], sec = G.cur.name;
  const win = (b) => ({ origin: b.origin, bars: b.x.bars, tracks: b.out.tracks ?? {}, ...(b.out.rings ? { rings: b.out.rings } : {}) });
  const kit = { song, bpm: A.x.bpm, swing: A.out.swing ?? g.swing, A: win(A), B: win(B), bed: +A.out.bed || 0, gain: r2(g.mix.kit * lift(G.cur.energy, LEVEL.kit_db)) };
  if (A.out.dub) kit.dub = A.out.dub;
  { const st = A.g.track_info?.style; if (kit.dub && WARP.styles.includes(st)) { const en = c01(G.cur.energy ?? 0.55); kit.dub = { ...kit.dub, warp: r2(Math.min(1, WARP.base + WARP.energy * en + (secOf(A) === "break" ? WARP.brk : 0))) }; } }
  kit.air = r2(Math.max(-1, Math.min(1, ((G.cur.energy ?? 0.55) - AIR.mid) * AIR.span + (+A.out.kit_air_bias || 0))));
  kit.hits = {}; for (const id of new Set([...Object.keys(kit.A.tracks), ...Object.keys(kit.B.tracks)])) if (S.hits?.[id]) kit.hits[id] = patchHits(S.hits[id], A.out.patch?.[id]);
  { const name = kitFor(A.g.axes?.material ?? 0.5, (hashOf(A.g.seed ?? 0, A.cyc, "kit") % 1000) / 1000), K = KITS[name]; kit.surface = name;
    for (const id in kit.hits) { const o = {}; for (const tok in kit.hits[id]) { const v = kit.hits[id][tok]; o[tok] = Array.isArray(v) ? v.map((e) => kitHit(e, K)) : v; } kit.hits[id] = o; } }
  { const u = (k) => (hashOf(A.g.seed ?? 0, A.cyc, k) % 10000) / 10000;
    for (const id of HAND) if (kit.hits[id]) { const tune = TUNES[Math.floor(u(id + "t") * TUNES.length)], ring = RINGS[Math.floor(u(id + "r") * RINGS.length)];
      const o = {}; for (const tok in kit.hits[id]) { const h = kit.hits[id][tok]; o[tok] = Array.isArray(h) ? h.map((e) => e?.p ? { ...e, p: Object.fromEntries(Object.entries(e.p).map(([k, v]) => [k, typeof v !== "number" ? v : /^(mf\d|f|nlo|nhi)$/.test(k) ? Math.round(v * tune * 10) / 10 : /^(mt\d|d)$/.test(k) ? Math.round(v * ring * 1e6) / 1e6 : v])) } : e) : h; }
      kit.hits[id] = o; } }
  let SNT = 1;
  if (kit.hits.snare) { const names = Object.keys(SNARES).filter((k) => k !== "level"), LV = SNARES.level;
    const nm = names[hashOf(A.g.seed ?? 0, A.cyc, "snare") % names.length], { db: QD = 0, fit: QF, ...Q } = SNARES[nm], QG = dbg(QD), o = {};
    for (const tok in kit.hits.snare) { const hh = kit.hits.snare[tok]; o[tok] = Array.isArray(hh) ? hh.map((e) => { if (!(e?.m === "snare" && e.p)) return e; const p = { ...e.p, ...Q, tune: Q.tune * (e.p.tune / 196.2), d: Q.d * (e.p.d / 0.138), tone: c01(Q.tone + (e.p.tone - 0.4)), sn: Math.min(1, Q.sn * (e.p.sn / 0.45)) }; SNT = LV ? Math.pow(10, Math.max(-LV.clamp, Math.min(LV.clamp, LV.target - (LV.sn * p.sn + LV.tone * p.tone + LV.c) + (QF ? QF[0] * p.sn + QF[1] : 0))) / 20) : QG; return { ...e, p }; }) : hh; } kit.hits.snare = o; }
  const TR = A.out.trim ?? {}, louder = (h, k) => (Array.isArray(h) ? h.map((v) => louder(v, k)) : h && typeof h === "object" && typeof h.g === "number" ? { ...h, g: h.g * k } : h);
  for (const id in kit.hits) if (TR[id]) { const o = {}; for (const tok in kit.hits[id]) o[tok] = tok === "fx" ? kit.hits[id][tok] : louder(kit.hits[id][tok], TR[id]); kit.hits[id] = o; }
  const kg = mg(kit.hits.kick), hg = mg(kit.hits.hat);
  { const SR = KITS[kit.surface]?.snare_ratio, sg = mg(kit.hits.snare); if (SR != null && kg > 0 && sg > 0) mapHits(kit.hits, ["snare"], gainBy(dbg(SR) * kg / sg)); }
  kit.adapt = { hat_db: r2(hatDb(A.g.axes, sec)) };
  { const ST = r2(snareDb(A.g.axes, GEN.STYLES[A.g.track_info?.style]?.set?.balance?.trim_db?.snare)); kit.adapt = { ...kit.adapt, snare_db: ST }; if (ST) mapHits(kit.hits, ["snare"], gainBy(dbg(ST))); }
  if (SNT !== 1) mapHits(kit.hits, ["snare"], (e) => e.m === "snare" ? gainBy(SNT)(e) : e);
  for (const id in A.out.feel ?? {}) if (kit.hits[id]) kit.hits[id] = { ...kit.hits[id], fx: { ...(kit.hits[id].fx ?? {}), ...A.out.feel[id] } };
  { const k = dbg(-ghostDb(G.cur.energy)); kit.adapt = { ...kit.adapt, ghost_db: -ghostDb(G.cur.energy) }; for (const id of GHOST.ids) if (Array.isArray(kit.hits[id]?.o)) { const M = [].concat(kit.hits[id].X ?? kit.hits[id].x ?? [])[0], mg0 = typeof M?.g === "number" ? M.g : null; const kl = k * dbg(-(GHOST.glue_db[id] ?? 0)); kit.hits[id] = { ...kit.hits[id], o: kit.hits[id].o.map((e) => e && typeof e.g === "number" ? { ...e, g: mg0 != null ? mg0 * kl : e.g * kl } : e) }; } }
  const H = hatGain(kit, sec, kg, hg);
  mapHits(kit.hits, ["hat", "ohat"], (e) => { const o = { ...e, g: H.f.reduce((v, x) => v * x, e.g) }; if (H.lock) { o.v = Math.max(e.v ?? 0, H.lock.v); o.ghost = 0; } if (H.top) o.p = topP(e); return o; });
  if (H.top) mapHits(kit.hits, ["shaker", "ride"], (e) => ({ ...e, g: e.g * dbg(TOP.db ?? 0), p: topP(e) }));
  { const kh = mg(kit.hits.kick); for (const [id, F] of Object.entries(AUDIBLE)) { const ref = F.ref === "kick" ? kh : mg(kit.hits[F.ref]), g = mg(kit.hits[id]); if (ref > 0 && g > 0 && g < ref * dbg(F.db)) mapHits(kit.hits, [id], gainBy(ref * dbg(F.db) / g)); } }
  return kit;
}
function buildBass(A, G, kit) {
  const g = A.g, b = A.out.bass, TR = A.out.trim ?? {};
  const bass = { ...(b?.patch ?? {}), id: "bass", voice: slotOf("bass", b?.voice ?? "bass_song12"), hpf: SUB.body_hpf, fallback: b?.fallback ?? "bass_song12", gain: r2(g.mix.bass * lift(G.cur.energy, LEVEL.bass_db) * (b?.gain ?? 0.33) * (TR.bass ?? 1) * UNI_LIFT.bass),
    bpm: A.x.bpm, swing: kit.hits.hat?.fx?.sw ?? kit.swing ?? 0, origin: Math.round(A.origin + (b?.nu ?? g.pocket_ms) + (A.out.feel?.kick?.nu ?? 0)), pattern: b?.pattern ?? REST, playing: !!b?.pattern };
  return clean(bass);
}
function buildParts(r, A, G, el, me) {
  const prog = c01((el - A.x.start) / (A.x.bars * 240 / A.x.bpm));
  const parts = (A.out.parts ?? []).filter((p) => !deadSwell(p)).map((p) => { const sw = {}; for (const k in p.sweeps ?? {}) sw[k] = r3(GEN.sweepAt(p.sweeps[k], prog * A.x.bars, A.x.bars));
    return { id: p.id, gain: p.id === "zapfx" && ZAP.on ? r2(Math.pow(10, (ZAP.peak_db + (((p.patch?.s ?? p.s) ?? 1) === 0 ? ZAP.perc_db : 0) - ((p.patch?.osc1_wave ?? p.osc1_wave) === 0 ? ZAP.sine_db : ZAP.rich_db)) / 20)) : r2((p.gain ?? 0.3) * A.g.mix.parts * (A.out.trim?.[p.id] ?? 1) * (UNI_LIFT[p.id] ?? 1)), rest_s: restOf(p), voice: p.bars === "beatbox" ? p.voice : slotOf(p.id, p.voice ?? p.id + "_song12"), fallback: p.fallback ?? p.id + "_song12", bpm: A.x.bpm, swing: r.audio.params.kit?.hits?.hat?.fx?.sw ?? A.out.swing ?? A.g.swing ?? 0, origin: Math.round(A.origin + (+A.g.pocket_ms || 0)), pattern: p.pattern ?? REST, playing: !!p.pattern, mods: p.mods ?? [], ...(p.grid ? { grid: p.grid } : {}), ...(p.patch ?? {}), ...sw }; }).map(clean);
  const st = A.out.bass?.pal_steps, bb = me.bbase;
  if (st?.length && bb?.playing && bb.voice === SLOT.bass) { const k = stepOf(A, el, A.out.bass?.pal_bars) % st.length; if (k !== me.bstep) { me.bstep = k; const q = st[k]; r.audio.params.bass = clean({ ...bb, ...q.t, id: "bass", hpf: Math.max(bb.hpf ?? 0, +q.t.hpf || 0), gain: r2(bb.gain * dbg(q.db)), timbre: q.name }); } }
  { const bsw = A.out.bass?.sweeps, cur = r.audio.params.bass; if (bsw && cur?.playing) { let d = null; for (const k in bsw) { const v = r3(GEN.sweepAt(bsw[k], prog * A.x.bars, A.x.bars)); if (Math.abs((cur[k] ?? -1e9) - v) > 0.002) (d ??= {})[k] = v; } if (d) r.audio.params.bass = { ...cur, ...d }; } }
  const bp = r.audio.params.bass;
  if (bp?.playing && bp.voice === SLOT.bass && !SUB.rests_in.includes(G.cur.name)) { const en = c01(G.cur.energy ?? 0.55); parts.push({ id: "sub", gain: r2((bp.sub_ref ?? bp.gain) * SUB.gain * SUB.mono_trim * dbg((en - 0.5) * SUB.weight_db)), voice: SUB.voice, fallback: SUB.voice, bpm: bp.bpm, swing: bp.swing ?? 0, origin: bp.origin, pattern: subLine(bp.pattern, en), playing: true, mods: [], cutoff: Math.round(SUB.cut_lo + (SUB.cut_hi - SUB.cut_lo) * en) }); }
  for (const q of parts) { const src = (A.out.parts ?? []).find((x) => x.id === q.id), st = src?.pal_steps; if (!st?.length) continue; const k = stepOf(A, el) % st.length, P = st[k], { delay_wet: pdw, ...pt } = P.t ?? {}; clean(Object.assign(q, pt, { gain: r2(q.gain * dbg(P.db)), timbre: P.name })); }
  { const own = new Set([bp?.playing ? bp.voice : null]), cheap = (v) => [v, String(v).replace("_song13", "_song12"), String(v).replace("_song12", "_song13")], ord = [...parts].sort((x, y) => (y.id === "sub") - (x.id === "sub"));
    for (const q of ord) { if (!q.playing) continue; const alt = [...cheap(q.voice), ...cheap(q.fallback), ...(/^midbass/.test(q.id) ? [...cheap("midbass_song12"), ...cheap("bass_song12")] : []), SLOT[q.id]].find((v) => v && v !== "undefined" && !own.has(v)); if (alt && alt !== q.voice) q.voice = alt; own.add(q.voice); } }
  roleMix(parts, { energy: G.cur.energy, bass: !!bp?.playing }); parts.forEach(quiet); if (bp) quiet(bp);
  const acid=parts.find(p=>p.id==='acid'&&p.playing);
  if(acid?.cutoff>0){
    const bar=prog*A.x.bars, phase=bar%8;
    const bloom=phase<5?phase/5:(8-phase)/3;
    const depth=Math.floor(bar/8)%2?0.48:0.72;
    acid.cutoff=r3(Math.min(15000,acid.cutoff*2**(depth*(0.5-0.5*Math.cos(Math.PI*bloom)))));
  }
  if(A.x.name==='groove'){
    const ease=x=>0.5-0.5*Math.cos(Math.PI*c01(x));
    const push=-0.55+1.55*ease(prog/0.72)-2*ease((prog-0.76)/0.18);
    for(const p of parts){
      const hook=p.id==='acid', reply=p.id==='midbass'||p.id==='midbass_ans';
      if(!hook&&!reply&&p.id!=='bed'&&p.id!=='screech')continue;
      if(hook){
        if(p.d>0)p.d=r3(p.d*2**(0.82*push));
        if(p.fd>0)p.fd=r3(p.fd*2**(0.95*push));
        if(p.envmod>0)p.envmod=r3(p.envmod*(1+0.32*push));
      }
      p.gain=r3(p.gain*10**(push*(reply?1.35:hook?1.6:2.1)/20));
    }
  }
  return parts;
}

export class Director {
  constructor({ bands, gen, kits, snares }) {
    BAND = bands; GEN = gen; KITS = kits; SNARES = snares;
    this.me = {};
    this.params = { kit: null, bass: null, parts: [] };
  }
  step({ G, m, now }) {
  const me = this.me, key = `${G.n}|${G.cur.idx}`, el = (now - m.at) / 1000;
  let live = null;
  if (me.key !== key || !this.params.kit) {
    const build = (x) => { const { plan, section } = GEN; const sec = plan(G.guide, x.idx, x.bar0); return { x, g: sec.g, cyc: sec.cycle ?? 0, out: section(sec), origin: Math.round(m.at + x.start * 1000) }; };
    if (me.pendKey !== key) {
      me.pendKey = key;
      const hit = me.B && me.B.x.idx === G.cur.idx && me.B.x.bar0 === G.cur.bar0;
      me.A2 = hit ? me.B : build(G.cur); me.B = null;
      if (!hit) return { sleep: 0.05, live, params: this.params };
    }
    if (!me.B || me.B.x.idx !== G.next.idx) me.B = build(G.next);
    me.key = key;
    const A = me.A = me.A2, kit = buildKit(A, me.B, G, m), bass = buildBass(A, G, kit);
    me.bstep = -1; me.bbase = { ...bass };
    this.params = { ...this.params, kit, bass };
    live = { kit: kit.surface, song: "endless", section: G.cur.name, next: G.next.name, idx: G.cur.idx, bpm: A.x.bpm, energy: G.cur.energy, drums: Object.keys(kit.A.tracks).length, bass: bass.playing, parts: (A.out.parts ?? []).filter((p) => !deadSwell(p)).map((p) => p.id) };
  }
  const A = me.A;
  if (A) { const rr = { audio: { params: this.params } }; const parts = buildParts(rr, A, G, el, me); this.params = { ...rr.audio.params, parts }; }
  const left = G.next.start - el;
  const moving = (A?.out?.parts ?? []).some((p) => Object.values(p.sweeps ?? {}).some((e) => e.length > 2));
  const pb = A?.out?.bass?.pal_bars, ph = A?.out?.bass?.pal_steps?.length ? phraseS(A, pb) - ((el - A.x.start) % phraseS(A, pb) + phraseS(A, pb)) % phraseS(A, pb) + 0.03 : 99;
  return { sleep: Math.min(A?.out?.parts?.some(p=>p.id==="acid") ? 0.2 : moving ? 0.4 : 2, Math.max(0.03, ph), Math.max(0.25, left + 0.05)), live, params: this.params };
  }
}
