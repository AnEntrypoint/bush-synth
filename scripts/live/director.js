import { hashOf, NAMES } from "./gen/seed.js";
import { roleMix } from "./gen/mix.js";
import { STYLES } from "./gen/plan.js";

let BAND = null, GEN = null, KITS = null, SNARES = null;
const CAP1 = new Set(["tone", "nw", "sn"]);
const kitFor = (mat, u) => { const names = Object.keys(KITS).sort((a, b) => Math.abs(KITS[a].at - mat) - Math.abs(KITS[b].at - mat)); return names[u < 0.7 || names.length < 2 ? 0 : 1]; };
const kitHit = (e, K) => { const f = K[e?.m]; if (!f || !e.p) return e; const p = { ...(e.m === "hat" || e.m === "ohat" ? { lp: 20000 } : {}), ...e.p }; for (const [k, m] of Object.entries(f)) { if (k === "gain") continue; const re = new RegExp("^" + k + "$"); for (const q in p) if (typeof p[q] === "number" && re.test(q)) p[q] = Math.round((CAP1.has(q) ? Math.min(1, p[q] * m) : p[q] * m) * 1e6) / 1e6; } return f.gain && typeof e.g === "number" ? { ...e, p, g: Math.round(e.g * f.gain * 1e6) / 1e6 } : { ...e, p }; };
const REST = ". . . . . . . . . . . . . . . .", r2 = (v) => Math.round(v * 100) / 100;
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
const ZAP = { on: 1, peak_db: -19, rich_db: -13.5, sine_db: -25 };
const AIR = { mid: 0.55, span: 3.3 }, LEVEL = { kit_db: 4, bass_db: 5 };
const lift = (en, db) => Math.pow(10, (Math.max(0, Math.min(1, en ?? AIR.mid)) - AIR.mid) * db / 20);
const ADAPT = { hat: { groove: [2.32, -4.41, 3.83, -7.92, 9.11], lock: [-0.04, -3.95, 4.4, -11.68, 10.6], peak: [0.9, -5.04, -2.02, 3.85, 2.58] }, hat_db: [-3.6, 4.9], snare: [0.58, -12.3, 0, 7.96, 0], snare_db: [-6.5, 2.8] };
const plane = (c, a, mid) => { const v = [a.weather, a.pulse, a.lowend, a.density].map((x) => (typeof x === "number" ? x : 0.5) - mid); return c[0] + v.reduce((t, x, i) => t + c[i + 1] * x, 0); };
const hatDb = (axes, sec) => { const c = ADAPT.hat[sec]; return c ? Math.max(ADAPT.hat_db[0], Math.min(ADAPT.hat_db[1], plane(c, axes ?? {}, 0.5))) : 0; };
const snareDb = (axes, trim) => Math.max(ADAPT.snare_db[0], Math.min(ADAPT.snare_db[1], plane(ADAPT.snare, axes ?? {}, 0))) - (+trim || 0);
const WARP = { styles: ["bush-prog", "swamp-dub", "zenonesque", "tech-funk"], base: 0.15, energy: 0.35, brk: 0.3 };
const UNI_LIFT = { bass: 5.2, midbass: 0.4, midbass_ans: 0.5, bubble: 1.3 }, SUB = { voice: "sub_song13", mono_trim: 0.63, gain: 0.537, cutoff: 400, body_hpf: 95, floor_hz: 41, top_hz: 55, cut_lo: 320, cut_hi: 560, weight_db: 3, rests_in: ["break"] };
const TOP = { sections: ["groove", "peak"], d_min: 0.06, db: 6, hp_max: 5000 };
const dbg = (db) => Math.pow(10, db / 20);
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
const LOAD = { budget: 8.5, cost: { midbass_ans: 4.7, midbass: 3, wall: 1.5, bed: 1.5, sweep: 1.5, bubble: 1.4, screech: 1.3, acid: 1, zapfx: 1, sub: 0.5 }, drop: ["zapfx", "bubble", "screech", "wall", "bed", "midbass_ans"] };
const mapHits = (hits, ids, fn) => { for (const id of ids) if (hits[id]) { const o = {}; for (const tok in hits[id]) { const h = hits[id][tok]; o[tok] = tok === "fx" || !Array.isArray(h) ? h : h.map((e) => e && typeof e.g === "number" ? fn(e) : e); } hits[id] = o; } };
const gainBy = (f) => (e) => ({ ...e, g: e.g * f });
const mg = (h) => { let a = 0, n = 0; for (const tok in h ?? {}) if (tok !== "fx" && Array.isArray(h[tok])) for (const e of h[tok]) if (e && typeof e.g === "number") { a += e.g; n++; } return n ? a / n : 0; };
const deadSwell = (p) => { if (p.id !== "zapfx") return false; const a = +(p.patch?.a ?? p.a ?? 0), t = String(p.pattern ?? "").split(/\s+/).filter(Boolean), n = t.filter((x) => x !== ".").length; return n > 0 && a >= 4 * (t.length / n) * 15 / (p.bpm || 137); };
const bbAns = (p) => p.id === "midbass_ans" && p.bars === "beatbox", costOf = (p) => bbAns(p) ? LITE_ANS_COST : (LOAD.cost[p.id] ?? 1.5);
const fit = (ps) => { let out = (ps ?? []).filter((p) => !deadSwell(p)), sum = out.reduce((a, p) => a + costOf(p), 0); for (const id of LOAD.drop) { if (sum <= LOAD.budget) break; if (out.some((p) => p.id === id)) { out = out.filter((p) => p.id !== id); sum -= costOf(out.find((p) => p.id === id) ?? { id }); } } return out; };
const LITE_ANS_COST = 1.4;
const LITE_ACID = "acid_song12", LITE_ACID_LIFT = 1.33;
const LITE_ANS = { voice: "midbass_song13", lift: 2.4 }, partCost = (ps) => (ps ?? []).filter((p) => !deadSwell(p) && /[^\s.\-_]/.test(p.pattern ?? "")).reduce((a, p) => a + (LOAD.cost[p.id] ?? 1.5), 0), heavyParts = (ps) => partCost(ps) > LOAD.budget;
const liteAcid = (p, A) => p.id === "acid" && ["groove", "peak"].includes(A.x.name ?? A.out.name) && !p.patch?.osc1_wave;
const RESTING = { early: ["bubble"], min_s: 1.5, max_s: 4, floor: 0.001, margin_s: 0.25 };
const restOf = (p) => { if (!RESTING.early.includes(p.id)) return RESTING.max_s; const q = { ...p, ...(p.patch ?? {}) }, wet = +q.delay_wet || 0, fb = Math.min(0.95, +q.delay_fb || 0), dt = +q.delay_time || 0; const tail = wet > 0 && fb > 0 && dt > 0 ? dt * Math.log(RESTING.floor) / Math.log(fb) : 0; return Math.round(Math.min(RESTING.max_s, Math.max(RESTING.min_s, (+q.r || 0) + tail + RESTING.margin_s)) * 100) / 100; };
const LITE_BASS = { voice: "bass_song13", lift: 0.51, sections: ["break"], max_onsets_bar: 1, heavy: { lift: 0.46, over: 8.5, sections: ["groove"] } };
const liteBass = (A, b) => { if (!b?.pattern || !LITE_BASS.sections.includes(A.x.name ?? A.out.name)) return false; const q = b.patch ?? {}; if ((+q.delay_wet || 0) > 0 || (+q.reverb_wet || 0) > 0) return false;
  const t = b.pattern.split(/\s+/).filter(Boolean), on = t.filter((x) => x !== "." && x !== "-").length; return t.length > 0 && on / (t.length / 16) <= LITE_BASS.max_onsets_bar && (A.out.parts ?? []).some((p) => p.pattern && p.id !== "sub"); };
const slotOf = (id, v) => SLOT[id] ?? v;
const CLEAN = { ids: ["bass", "midbass", "midbass_ans"], reso: 0.15, character: 0.2, envmod: 1, a: 0.004, s: 0.4 };
const clean = (o) => CLEAN.ids.includes(o.id) ? Object.assign(o, { tape: 0, drive: 0, post_drive: 0, reso: Math.min(+o.reso || 0, CLEAN.reso), character: Math.min(o.character ?? 0.5, CLEAN.character), envmod: Math.min(o.envmod ?? 0, CLEAN.envmod), a: Math.min(o.a ?? 0.003, CLEAN.a), s: Math.min(o.s ?? 0.3, CLEAN.s) }) : o;
const QUIET = { db: -36, keys: ["delay_wet", "reverb_wet", "phaser", "uchorus", "uphaser", "greyhole"] }, quiet = (o) => { const f = Math.pow(10, QUIET.db / 20); for (const k of QUIET.keys) if (+o[k] > 0 && +o[k] < f) o[k] = 0; return o; };
const PHRASE = 8, phraseS = (A) => PHRASE * 240 / A.x.bpm, stepOf = (A, el) => Math.max(0, Math.floor((el - A.x.start) / phraseS(A)));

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
    const A = me.A = me.A2, B = me.B, g = A.g, song = BAND[A.out.song] ? A.out.song : "song12", S = BAND[song];
    const win = (b) => ({ origin: b.origin, bars: b.x.bars, tracks: b.out.tracks ?? {}, ...(b.out.rings ? { rings: b.out.rings } : {}) });
    const kit = { song, bpm: A.x.bpm, swing: A.out.swing ?? g.swing, A: win(A), B: win(B), bed: +A.out.bed || 0, gain: r2(g.mix.kit * lift(G.cur.energy, LEVEL.kit_db)) };
    if (A.out.dub) kit.dub = A.out.dub;
    { const st = A.g.track_info?.style; if (kit.dub && WARP.styles.includes(st)) { const en = Math.max(0, Math.min(1, G.cur.energy ?? 0.55)); kit.dub = { ...kit.dub, warp: r2(Math.min(1, WARP.base + WARP.energy * en + ((A.x.name ?? A.out.name) === "break" ? WARP.brk : 0))) }; } }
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
      for (const tok in kit.hits.snare) { const hh = kit.hits.snare[tok]; o[tok] = Array.isArray(hh) ? hh.map((e) => { if (!(e?.m === "snare" && e.p)) return e; const p = { ...e.p, ...Q, tune: Q.tune * (e.p.tune / 196.2), d: Q.d * (e.p.d / 0.138), tone: Math.max(0, Math.min(1, Q.tone + (e.p.tone - 0.4))), sn: Math.min(1, Q.sn * (e.p.sn / 0.45)) }; SNT = LV ? Math.pow(10, Math.max(-LV.clamp, Math.min(LV.clamp, LV.target - (LV.sn * p.sn + LV.tone * p.tone + LV.c) + (QF ? QF[0] * p.sn + QF[1] : 0))) / 20) : QG; return { ...e, p }; }) : hh; } kit.hits.snare = o; }
    const TR = A.out.trim ?? {}, louder = (h, k) => (Array.isArray(h) ? h.map((v) => louder(v, k)) : h && typeof h === "object" && typeof h.g === "number" ? { ...h, g: h.g * k } : h);
    for (const id in kit.hits) if (TR[id]) { const o = {}; for (const tok in kit.hits[id]) o[tok] = tok === "fx" ? kit.hits[id][tok] : louder(kit.hits[id][tok], TR[id]); kit.hits[id] = o; }
    { const HR = KITS[kit.surface]?.hat_ratio; const kg = mg(kit.hits.kick), hg = mg(kit.hits.hat); if (HR != null && kg > 0 && hg > 0) { const f = dbg(HR) * kg / hg; mapHits(kit.hits, ["hat", "ohat"], gainBy(f)); } }
    { const LH = KITS[kit.surface]?.lock_hat; let acc = 1; const LA = LH?.acc_in?.[G.cur.name] ?? LH?.acc; if (LA) { let X = 0, n = 0; for (const id of ["hat", "ohat"]) for (const r of kit.A?.tracks?.[id] ?? []) for (const t of r.split(/\s+/)) if (t === "X") { X++; n++; } else if (t === "x" || t === "o") n++; acc = dbg(LA * (n ? X / n : 0)); } if (LH && (LH.sections ?? ["lock"]).includes(G.cur.name)) mapHits(kit.hits, ["hat", "ohat"], (e) => ({ ...e, g: e.g * (LH.g_in?.[G.cur.name] ?? LH.g) * acc, v: Math.max(e.v ?? 0, LH.v), ghost: 0 })); }
    { const SR = KITS[kit.surface]?.snare_ratio; const kg = mg(kit.hits.kick), sg = mg(kit.hits.snare); if (SR != null && kg > 0 && sg > 0) { mapHits(kit.hits, ["snare"], gainBy(dbg(SR) * kg / sg)); } }
    { const HT = r2(hatDb(A.g.axes, G.cur.name)); kit.adapt = { hat_db: HT }; if (HT) { const f = dbg(HT); mapHits(kit.hits, ["hat", "ohat"], gainBy(f)); } }
    if (TOP.sections.includes(G.cur.name)) mapHits(kit.hits, ["hat", "ohat", "shaker", "ride"], (e) => ({ ...e, g: e.g * dbg(TOP.db ?? 0), p: e.p && typeof e.p.d === "number" ? { ...e.p, d: Math.max(e.p.d, TOP.d_min ?? 0), ...(typeof e.p.hp === "number" && TOP.hp_max ? { hp: Math.min(e.p.hp, TOP.hp_max) } : {}) } : e.p }));
    { const ST = r2(snareDb(A.g.axes, STYLES[A.g.track_info?.style]?.set?.balance?.trim_db?.snare)); kit.adapt = { ...(kit.adapt ?? {}), snare_db: ST }; if (ST) mapHits(kit.hits, ["snare"], gainBy(dbg(ST))); }
    if (SNT !== 1) mapHits(kit.hits, ["snare"], (e) => e.m === "snare" ? gainBy(SNT)(e) : e);
    for (const id in A.out.feel ?? {}) if (kit.hits[id]) kit.hits[id] = { ...kit.hits[id], fx: { ...(kit.hits[id].fx ?? {}), ...A.out.feel[id] } };
    { const HS = KITS[kit.surface]?.hat_sec?.[G.cur.name]; if (HS) { const f = dbg(HS); mapHits(kit.hits, ["hat", "ohat"], gainBy(f)); } }
    { const HM = KITS[kit.surface]?.hat_mat, M = kit.hits.hat?.fx?.mat; if (HM && M) { let X = 0, n = 0; for (const r of kit.A?.tracks?.hat ?? []) for (const t of r.split(/\s+/)) if (t === "X") { X++; n++; } else if (t === "x" || t === "o" || t === "g") n++; const pred = HM.base + HM.ring * (M.g ?? 0) * Math.min(1, Math.max(0, ((M.f ?? 0) - HM.f0) / HM.span)) + HM.acc * (n ? X / n : 0), f = dbg(Math.max(HM.min, Math.min(HM.max, HM.line - pred))); mapHits(kit.hits, ["hat", "ohat"], gainBy(f)); } }
    const b = A.out.bass, bass = { ...(b?.patch ?? {}), id: "bass", voice: slotOf("bass", b?.voice ?? "bass_song12"), hpf: SUB.body_hpf, fallback: b?.fallback ?? "bass_song12", gain: r2(g.mix.bass * lift(G.cur.energy, LEVEL.bass_db) * (b?.gain ?? 0.33) * (TR.bass ?? 1) * UNI_LIFT.bass),
      bpm: A.x.bpm, swing: kit.hits.hat?.fx?.sw ?? kit.swing ?? 0, origin: Math.round(A.origin + (b?.nu ?? g.pocket_ms) + (A.out.feel?.kick?.nu ?? 0)), pattern: b?.pattern ?? REST, playing: !!b?.pattern };
    if (liteBass(A, b)) Object.assign(bass, { voice: LITE_BASS.voice, gain: r2(bass.gain * LITE_BASS.lift), sub_ref: bass.gain, lite: true }, SUB.rests_in.includes(G.cur.name) ? { pattern: octUp(bass.pattern) } : {});
    else if (b?.pattern && !(+b.patch?.delay_wet > 0) && !(+b.patch?.reverb_wet > 0) && LITE_BASS.heavy.sections.includes(A.x.name ?? A.out.name) && partCost(A.out.parts) > LITE_BASS.heavy.over) Object.assign(bass, { voice: LITE_BASS.voice, gain: r2(bass.gain * LITE_BASS.heavy.lift), sub_ref: bass.gain, lite: true });
    clean(bass); me.bstep = -1; me.bbase = { ...bass };
    this.params = { ...this.params, kit, bass };
    live = { kit: kit.surface, song: "endless", section: G.cur.name, next: G.next.name, idx: G.cur.idx, bpm: A.x.bpm, energy: G.cur.energy, drums: Object.keys(kit.A.tracks).length, bass: bass.playing, parts: fit(A.out.parts).map((p) => p.id) };
  }
  const A = me.A;
  if (A) {
    const prog = Math.max(0, Math.min(1, (el - A.x.start) / (A.x.bars * 240 / A.x.bpm)));
    const liteAns = heavyParts(A.out.parts);
    const parts = fit(A.out.parts).map((p) => { const la = (liteAns && p.id === "midbass_ans") || bbAns(p); const sw = {}; for (const k in p.sweeps ?? {}) sw[k] = Math.round(GEN.sweepAt(p.sweeps[k], prog * A.x.bars, A.x.bars) * 1000) / 1000;
      return { id: p.id, gain: liteAcid(p, A) ? r2((p.gain ?? 0.3) * A.g.mix.parts * (A.out.trim?.[p.id] ?? 1) * LITE_ACID_LIFT) : p.id === "zapfx" && ZAP.on ? r2(Math.pow(10, (ZAP.peak_db - ((p.patch?.osc1_wave ?? p.osc1_wave) === 0 ? ZAP.sine_db : ZAP.rich_db)) / 20)) : r2((p.gain ?? 0.3) * A.g.mix.parts * (A.out.trim?.[p.id] ?? 1) * (UNI_LIFT[p.id] ?? 1) * (la ? LITE_ANS.lift : 1)), rest_s: restOf(p), voice: la ? LITE_ANS.voice : liteAcid(p, A) ? LITE_ACID : p.bars === "beatbox" ? p.voice : slotOf(p.id, p.voice ?? p.id + "_song12"), fallback: p.fallback ?? p.id + "_song12", bpm: A.x.bpm, swing: this.params.kit?.hits?.hat?.fx?.sw ?? A.out.swing ?? A.g.swing ?? 0, origin: Math.round(A.origin + (+A.g.pocket_ms || 0)), pattern: p.pattern ?? REST, playing: !!p.pattern, mods: p.mods ?? [], ...(p.grid ? { grid: p.grid } : {}), ...(p.patch ?? {}), ...sw }; }).map(clean);
    const st = A.out.bass?.pal_steps, bb = me.bbase;
    if (st?.length && bb?.playing && bb.voice === SLOT.bass && !bb.lite) { const k = stepOf(A, el) % st.length; if (k !== me.bstep) { me.bstep = k; const q = st[k]; this.params.bass = clean({ ...bb, ...q.t, id: "bass", hpf: bb.hpf, gain: r2(bb.gain * dbg(q.db)), timbre: q.name }); } }
    const bp = this.params.bass;
    if (bp?.playing && (bp.voice === SLOT.bass || bp.lite) && !SUB.rests_in.includes(G.cur.name)) { const en = Math.max(0, Math.min(1, G.cur.energy ?? 0.55)); parts.push({ id: "sub", gain: r2((bp.sub_ref ?? bp.gain) * SUB.gain * SUB.mono_trim * dbg((en - 0.5) * SUB.weight_db)), voice: SUB.voice, fallback: SUB.voice, bpm: bp.bpm, swing: bp.swing ?? 0, origin: bp.origin, pattern: subLine(bp.pattern, en), playing: true, mods: [], cutoff: Math.round(SUB.cut_lo + (SUB.cut_hi - SUB.cut_lo) * en) }); }
    for (const q of parts) { const src = (A.out.parts ?? []).find((x) => x.id === q.id), st = src?.pal_steps; if (!st?.length) continue; const k = stepOf(A, el) % st.length, P = st[k]; clean(Object.assign(q, P.t, { gain: r2(q.gain * dbg(P.db)), timbre: P.name })); }
    { const own = new Set([bp?.playing ? bp.voice : null]), cheap = (v) => [v, String(v).replace("_song13", "_song12"), String(v).replace("_song12", "_song13")], ord = [...parts].sort((x, y) => (y.id === "sub") - (x.id === "sub"));
      for (const q of ord) { if (!q.playing) continue; const alt = [...cheap(q.voice), ...cheap(q.fallback), ...(/^midbass/.test(q.id) ? [...cheap("midbass_song12"), ...cheap("bass_song12")] : []), SLOT[q.id]].find((v) => v && v !== "undefined" && !own.has(v)); if (alt && alt !== q.voice) q.voice = alt; own.add(q.voice); } }
    roleMix(parts, { energy: G.cur.energy, bass: !!bp?.playing }); parts.forEach(quiet); if (bp) quiet(bp); if (bp?.playing && /^uni/.test(bp.voice) && parts.some((q) => q.playing && /^uni/.test(q.voice)) && +bp.smear > 0) this.params.bass = { ...bp, smear: 0 };
    if (bp?.playing && /^uni/.test(bp.voice)) for (const q of parts) if (q.playing && /^uni/.test(q.voice) && +q.reverb_wet > 0) { q.delay_wet = r2(Math.max(+q.delay_wet || 0, 0.5 * q.reverb_wet)); q.reverb_wet = 0; }
    this.params = { ...this.params, parts };
  }
  const left = G.next.start - el;
  const moving = (A?.out?.parts ?? []).some((p) => Object.values(p.sweeps ?? {}).some((e) => e.length > 2));
  const ph = A?.out?.bass?.pal_steps?.length ? phraseS(A) - ((el - A.x.start) % phraseS(A) + phraseS(A)) % phraseS(A) + 0.03 : 99;
  return { sleep: Math.min(moving ? 0.4 : 2, Math.max(0.03, ph), Math.max(0.25, left + 0.05)), live, params: this.params };
  }
}

