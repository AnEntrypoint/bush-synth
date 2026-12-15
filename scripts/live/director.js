const HOT=new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 14, 15, 16, 20, 21, 22, 23, 25, 26, 27, 28, 31, 34, 35, 36, 37, 38, 40, 43, 45, 46, 49, 51, 52, 53, 57, 58, 62, 64, 67, 69, 70, 73, 74, 75, 76, 77, 80, 81, 83, 87, 88, 91, 92, 94, 95, 99, 100, 101, 103, 104, 106, 107, 111, 112, 115, 116, 117, 118, 123, 124, 125, 126, 127, 128, 130, 131, 134, 135, 136, 137, 138, 139, 140, 141, 144, 145, 147, 148, 149, 150, 152, 153, 154, 155, 157, 158, 160, 161, 163, 164, 165, 167, 170, 172, 173, 174, 175, 177, 178, 179, 180, 181, 183, 184, 185, 186, 188, 189, 190, 191, 192, 193, 194, 195, 196, 197, 199, 201, 202, 203, 207, 208, 209, 211, 213, 214, 215, 217, 219, 220, 221, 223, 225, 226, 227, 228, 229, 230, 232, 234, 235, 236, 237, 238, 239, 242, 243, 244, 245, 248, 249, 251, 252, 253, 255, 256, 257, 260, 262, 265, 267, 268, 269, 270, 272, 274, 275, 277, 278, 279, 280, 281, 283, 284, 286, 287, 288, 289, 291, 292, 293, 295, 296, 297, 298, 299, 301, 303, 304, 308, 309, 313, 315, 316, 317, 318, 319, 320, 321, 327, 328, 330, 332, 334, 335, 338, 339, 340, 341, 345, 346, 347, 350, 351, 352, 354, 355, 356, 358]);
import {air400} from "./gen/air400.js";
import {hands400} from "./gen/hands400.js";
import {phrase400} from "./gen/phrase400.js";
import {score,perform} from "./gen/pulse.js";

let BAND = null, GEN = null, KITS = null, SNARES = null;

import { hashOf, NAMES, r2, r3, c01 } from "./gen/seed.js";
import { roleMix } from "./gen/mix.js";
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
const UNI_LIFT = { bass: 5.2, midbass: 0.4, midbass_ans: 2.5  , bubble: 1.3 }, SUB = { voice: "sub_song13", mono_trim: 0.63, gain: 0.537, cutoff: 400, body_hpf: 95, floor_hz: 41, top_hz: 55, cut_lo: 320, cut_hi: 560, weight_db: 3, rests_in: ["break"] };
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
  const win = (b) => ({ origin: b.origin, bars: b.x.bars + (b.x.name === "intro" && b.x.bars < 64 ? 1 : 0), tracks: b.out.tracks ?? {}, ...(b.out.rings ? { rings: b.out.rings } : {}) });
  const kit = { song, grit:1.3+.1*((Math.round(69+12*Math.log2(A.g.root_hz/440))+120)%12)+.05*(A.x.bpm-120)+Math.floor(A.x.idx/6)%60*.0131, tail: -0.115 + 0.0028 * ((Math.floor(A.x.idx/6)*37)%60), bpm: A.x.bpm, swing: A.out.swing ?? g.swing, A: win(A), B: win(B), bed: +A.out.bed || 0, gain: r2(g.mix.kit * lift(G.cur.energy, LEVEL.kit_db)) };
  if (sec === 'intro') kit.riseSlot = (Math.floor(A.x.idx / 6) * 37 + 14) % 60;
  if (sec === 'outro') kit.riseBpm = B.x.bpm;
  if (sec === 'outro') kit.fadeSlot = (Math.floor(A.x.idx / 6) * 37 + 14) % 60;
  if (A.out.dub) kit.dub = A.out.dub;
  { const st = A.g.track_info?.style; if (kit.dub && WARP.styles.includes(st)) { const en = c01(G.cur.energy ?? 0.55); kit.dub = { ...kit.dub, warp: r2(Math.min(1, WARP.base + WARP.energy * en + (secOf(A) === "break" ? WARP.brk : 0))) }; } }
  const echo=(A.cyc*37+13)%60, span=echo%5, shade=Math.floor(echo/5);
  const old=kit.dub;
  kit.dub={...old,time:old?.time??[3,2,4,3,5][span],fb:r3((old?.fb??.45)*(.72+.023*shade+.006*span))};
  kit.air = r2(Math.max(-1, Math.min(1, ((G.cur.energy ?? 0.55) - AIR.mid) * AIR.span + (+A.out.kit_air_bias || 0))));
  if (sec === 'break' && kit.A.tracks.snare && kit.A.tracks.kick) {
    const slot = (Math.floor(A.x.idx / 6) * 37 + 19) % 60;
    const call = [[0,2,4],[1,3,4],[0,3,5],[2,4,5],[0,1,4]][slot % 5];
    const answer = [[6,8,10],[7,8,9],[6,7,10],[7,9,10]][Math.floor(slot / 5) % 4];
    const turn = [[11,12],[12,13],[11,13]][Math.floor(slot / 20)];
    const row = Array(16).fill('.'), last = A.x.bars - 1;
    for (const [steps, hits] of [[call,'xox'],[answer,slot % 2 ? 'oxo' : 'xox'],[turn,slot % 3 ? 'oX' : 'Xo']]) {
      steps.forEach((step,i) => { row[step] = hits[i]; });
    }
    const snare = kit.A.tracks.snare.slice(), kick = kit.A.tracks.kick.slice();
    snare[last] = row.join(' ');
    kick[last] = Array(16).fill('.').join(' ');
    kit.A.tracks = {...kit.A.tracks, snare, kick};
  }
  if(sec==='groove'||sec==='peak'){
    const s=(Math.floor(A.x.idx/6)*37+9)%60;
    kit.arc=((Math.round(kit.bpm)+s+Math.round(kit.swing*1000))%2===Number(sec==='peak')?1:-1)*(2+s*.025);
    const m=A.g.scale,root=A.g.root_hz;
    const inv=(s+Math.round(12*Math.log2(root/55))%3+6+(sec==='peak'?1:0))%3;
    kit.vo=[0,2,4].map((d,i)=>root*4*2**(m[d]/12+(i<inv?1:0)+(i===2&&s%2?1:0)));
    kit.vg=.3+s*.007;
  }
  if(sec==='lock'||sec==='break'){
    const pc=Math.round(69+12*Math.log2(A.g.root_hz/440))%12, slot=(Math.floor(A.x.idx/6)*37+13)%60;
    kit.mirror={rev:sec==='break',slot,pc};
  }
  if(sec==='break')kit.tide=(Math.floor(A.x.idx/6)*37+11)%60;
  const bare=sec==='intro'&&!kit.A.tracks.hat&&!kit.B.tracks.hat;
  if(sec==='intro'&&A.x.bars>=4){
    const song=Math.floor(A.x.idx/6), pluck=A.out.parts?.find(p=>p.id==='reed')?.pattern?.split(' ')??[];
    const hats=kit.A.tracks.hat?.slice()??Array(A.x.bars).fill(Array(16).fill('.').join(' '));
    const h=(song*23+13)%60, pulse=h%5, slip=Math.floor(h/5)%4, lift=Math.floor(h/20);
    const calls=[[2,10],[6,14],[2,7,14],[3,10,13],[6,11]][pulse];
    const reply=[[2,6,11],[3,10,14],[6,9,14],[2,7,10,14]][slip];
    const turn=[[2,6,11],[6,10,14],[3,7,14]][lift];
    [calls,reply,[...calls, ...[2,6,10,14].filter(t=>calls.every(c=>Math.abs(t-c)>1)).slice(0,1)],turn].forEach((hits,b)=>{
      const row=Array(16).fill('.');
      hits.forEach((t,j)=>{
        const k=[t,t+1,t-1].find(i=>i%4&&i<16&&!/^[a-g]/.test(pluck[b*16+i]??" ")&&row[i]==='.'&&!hits.some(z=>z!==t&&Math.abs(z-i)<2))??t;
        row[k]=j===(pulse+b)%hits.length?'x':'o';
      });
      hats[b]=row.join(' ');
    });
    kit.A.tracks={...kit.A.tracks,hat:hats};
  }
  const earlyHats=sec==='intro'&&[33,38,6].includes(Math.floor(A.x.idx/6)%60);
  if(kit.A.tracks.hat&&(sec==='groove'||earlyHats)){
    const song=Math.floor(A.x.idx/6), seed=(song*37+17)%60, pace=Math.round(kit.bpm), lean=Math.round(1000*kit.swing);
    const lines=kit.A.tracks.hat, hats=lines.slice(), slow=pace<132;
    for(let b=earlyHats?4:0;b<(earlyHats?8:A.x.bars);b++){
      const old=lines?.[b], beat=b%4, phrase=Math.floor(b/4), row=Array(16).fill('.');
      if(!earlyHats && b>=4 && (b===A.x.bars-1 || (old && !/[Xxog]/.test(old)) || (!lines && phrase%2))){continue;}
      const skip=(seed+pace+beat*3+phrase)%4, accent=(skip+1+(lean+seed+beat)%3)%4;
      const kick=(kit.A.tracks.kick?.[b]||'').split(' ');
      for(let j=0;j<4;j++){
        if(j===skip && (!slow||beat%2===1))continue;
        const slip=(seed*7+beat*5+pace+Math.floor(seed/4)+lean+phrase*3+j*4)%13, at=j*4+2;
        const d=slip<3?(lean>30?-1:1):slip===3?-1:0;
        const t=[at+d,at,at-1,at+1].find(n=>(!kick[n]||kick[n]==='.')&&row[n-1]==='.');
        if(t!=null)row[t]=j===accent?'x':'o';
      }
      if(beat===3||beat===1){
        const pickup=(Math.floor(seed/3)+lean+phrase+beat)%4;
        for(let j=0;j<4;j++){
          const n=1+4*((pickup+j)%4);
          if(row[n]==='.'&&row[n+1]==='.'&&(!kick[n]||kick[n]==='.')){row[n]='o';break;}
        }
      }
      hats[b]=row.join(' ');
    }
    kit.A.tracks={...kit.A.tracks,hat:hats};
  }
  if(sec==="outro"&&!kit.A.tracks.hat)kit.A.tracks={...kit.A.tracks,hat:Array(A.x.bars).fill(Array(16).fill(".").join(" "))};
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
  if(bare&&kit.hits.hat)kit.hits.hat.fx={...kit.hits.hat.fx,sw:kit.swing};
  const H = hatGain(kit, sec, kg, hg);
  mapHits(kit.hits, ["hat", "ohat"], (e) => { const o = { ...e, g: H.f.reduce((v, x) => v * x, e.g) }; if (H.lock) { o.v = Math.max(e.v ?? 0, H.lock.v); o.ghost = 0; } if (H.top) o.p = topP(e); return o; });
  if (H.top) mapHits(kit.hits, ["shaker", "ride"], (e) => ({ ...e, g: e.g * dbg(TOP.db ?? 0), p: topP(e) }));
  { const kh = mg(kit.hits.kick); for (const [id, F] of Object.entries(AUDIBLE)) { const ref = F.ref === "kick" ? kh : mg(kit.hits[F.ref]), g = mg(kit.hits[id]); if (ref > 0 && g > 0 && g < ref * dbg(F.db)) mapHits(kit.hits, [id], gainBy(ref * dbg(F.db) / g)); } }
  for(const id in kit.hits){
    const lane=kit.hits[id],fx=lane.fx??{};
    lane.fx={...fx,nu:/kick/.test(id)?0:r2((+fx.nu||0)+leanMs(A,id))};
  }
  const turn=(A.x.idx+186)%360;
  if(turn===74||turn===52)kit.gain=r3(kit.gain*(turn===52?.7:.95));
  if([7,10,16].includes(turn))mapHits(kit.hits,["snare","wood_g","rim","congahi","hat"],gainBy(turn===10?.74:.8));
  if(turn===10)kit.gain=r3(kit.gain*.72);
  const trim=({49: 0.47, 51: 0.44, 67: 0.46, 69: 0.46, 70: 0.45, 73: 0.77, 76: 0.78, 140: 0.62, 165: 0.68, 175: 0.45, 177: 0.47, 178: 0.42, 232: 0.59, 238: 0.7, 269: 0.64, 274: 0.62, 275: 0.52, 277: 0.61, 279: 0.53, 280: 0.52, 319: 0.52, 320: 0.59, 321: 0.57, 323: 0.65, 358: 0.61})[turn];
  if(trim){
    mapHits(kit.hits,['wood_a','wood_g','bongo','shaker','hat','snare'],gainBy(.78));
    kit.gain=r3(kit.gain*trim);
  }
  const echoTrim=({95: 0.617, 105: 0.421, 143: 0.502, 153: 0.614, 176: 0.571, 186: 0.101, 189: 0.064, 191: 0.101, 192: 0.15, 193: 0.131, 194: 0.149, 195: 0.058, 196: 0.159, 197: 0.24, 199: 0.43, 201: 0.466, 211: 0.329, 213: 0.319, 214: 0.386, 252: 0.19, 253: 0.204, 254: 0.047, 255: 0.211, 256: 0.247, 257: 0.205, 259: 0.446, 261: 0.505, 314: 0.326, 317: 0.589, 336: 0.275, 340: 0.064})[turn];
  if(echoTrim){
    for(const lane of Object.values(kit.hits))if(lane.fx?.dw>0)lane.fx.dw*=echoTrim;
    kit.dub={...kit.dub,fb:r3(kit.dub.fb*.8)};
  }
  return kit;
}
function settleTails(A,w,parts){
  if(!A.taps?.length)return;
  const t=w.tracks,lead=parts.find(p=>p.id==='acid'&&p.playing!==false&&(p.gain??1)>0),line=lead?.pattern?.trim().split(/\s+/)??[],kick=t.kick?.join(' ').split(' ')??[];
  const free=j=>(kick[j]??'.')==='.'&&(line[j]??'.')==='.';
  const cache={},lane=id=>cache[id]??=t[id].join(' ').split(' ');
  for(const [id,start,j] of A.taps){
    if(free(j))continue;
    const row=lane(id),v=row[j];row[j]='.';
    let dest=-1,cost=Infinity;
    for(let i=Math.max(0,start-32);i<Math.min(row.length,start+33);i++){
      if(!/^[Xx]$/.test(row[i])||i%16<8)continue;
      for(let d=1;d<=12&&i+d<row.length;d++){
        const k=i+d;
        if(row[k]!=='.'){if(/^[og]$/.test(row[k])&&i===start)continue;break;}
        if(!free(k))continue;
        const score=Math.abs(i-start)*3+Math.abs(k-j)+(d===1?5:0)+(k%4===0?2:0);
        if(score<cost){cost=score;dest=k;}
      }
    }
    if(dest>=0)row[dest]=v;
  }
  for(const id in cache)t[id]=t[id].map((_,b)=>cache[id].slice(16*b,16*b+16).join(' '));
}
function tailThrow(A,w){
  A.taps=[];
  const t=w.tracks, ids=[...HAND,'snare'].filter(id=>t[id]?.length);
  if(!ids.length)return;
  const seed=hashOf(A.g.seed,A.cyc,A.x.name,'catch')>>>0;
  const span=A.x.name==='break'?4:8, start=span===4?3:7;
  let last='';
  for(let b=start;b+1<A.x.bars;b+=span){
    if(Object.values(t).some(r=>/[Dd]/.test((r[b]??'')+(r[b+1]??''))))continue;
    let best=null;
    for(const id of ids){
      const r=t[id];if(!r[b]||!r[b+1])continue;
      const row=r[b].split(' ');let i=15;
      while(i>=8&&row[i]==='.')i--;
      if(i<8||!/^x$/i.test(row[i]))continue;
      const gap=15-i+(r[b+1].match(/^(?:\. )*/)[0].length>>1);
      if(gap<6)continue;
      const weight=Math.min(12,gap)+i*.6+(id==='snare'?0:4)-(id===last?5:0)+(hashOf(seed,b,id)>>>0)%5;
      if(!best||weight>best.weight)best={row,i,id,weight};
    }
    if(!best)continue;
    const {row,i,id}=best;last=id;
    const rows=t[id].slice(),next=rows[b+1].split(' ');
    const space=row.concat(next);
    const delay=[3,3,5,2][(seed+b)%4];
    A.taps.push([id,b*16+i,b*16+i+delay]);
    space[i+delay]='o';
    if(delay===3&&space.slice(i+4,i+8).every(x=>x==='.')&&((seed+(b>>2))%3===0)){space[i+6]='g';A.taps.push([id,b*16+i,b*16+i+6]);}
    rows[b]=space.slice(0,16).join(' ');rows[b+1]=space.slice(16).join(' ');t[id]=rows;
  }
}
function clearPlucks(kit,bass,parts){
  const t=kit.A.tracks;
  if(!t.hat)return;
  const lines=[bass,...parts.filter(p=>p.gain>0&&(p.id==='midbass'||p.id==='midbass_ans'))].filter(p=>p.playing).map(p=>p.pattern.trim().split(/\s+/));
  if(!lines.length)return;
  const h=t.hat.join(' ').split(' '), occupied=h.map((_,i)=>lines.some(l=>/^[a-g]/i.test(l[i])));
  const kick=t.kick?.join(' ').split(' '),sn=t.snare?.join(' ').split(' ');
  let moved=false;
  for(let i=0;i<h.length;i++){
    if(!occupied[i]||!/^X$/i.test(h[i]))continue;
    let to=-1,best=Infinity;
    for(let j=i&~15;j<(i&~15)+16;j++){
      if(occupied[j]||!/[.og]/.test(h[j]))continue;
      const cost=Math.abs(j-i)*.42+(h[j]==='.'?2:0)+(j%4===0?5:0)+(kick&&kick[j]!=='.'?4:0)+(sn&&sn[j]!=='.'?4:0)+(lines.some(l=>l[j]==='-')?3:0);
      if(cost<best){best=cost;to=j;}
    }
    if(to<0){
      for(let d=1;d<h.length&&to<0;d++)for(const j of [i+d,i-d]){
        if(j>=0&&j<h.length&&!occupied[j]&&/[.og]/.test(h[j])){to=j;break;}
      }
    }
    if(to<0)continue;
    const a=h[i];h[i]=h[to];h[to]=a;moved=true;
  }
  if(moved)t.hat=t.hat.map((_,b)=>h.slice(b*16,b*16+16).join(' '));
}
function hatBreath(A,kit,bass){
  const t=kit.A.tracks, hat=kit.hits.hat;
  if(!bass.playing||!t.hat||!hat?.o||!['lock','groove','peak'].includes(A.x.name))return;
  const low=bass.pattern.split(' '), motif=A.pulse?.motif??[2,3,2,1];
  t.hat=t.hat.map((bar,b)=>{
    const row=bar.split(' '),sn=t.snare?.[b]?.split(' '),kick=t.kick?.[b]?.split(' ');
    let from=-1,to=-1,best=-Infinity;
    for(let i=0;i<16;i++){
      if(!['X','x'].includes(row[i])||!hat[row[i]]||!toneOn(low[b*16+i]))continue;
      for(let j=1;j<16;j++){
        if(j%4===0||row[j]!=='o'||low[b*16+j]!=='.'||(sn&&sn[j]!=='.')||(kick&&kick[j]!=='.'))continue;
        const score=(j%4===motif[b%4]?2:0)+(j>i?1:0)+(low[b*16+j-1]!=='.'?1:0)-Math.abs(j-i)*.45;
        if(score>best){from=i;to=j;best=score;}
      }
    }
    if(from<0)return bar;
    row[to]=row[from];row[from]='o';return row.join(' ');
  });
  function toneOn(t){return /^[a-g]/i.test(t)}
}
function handPocket(A,kit){
  const t=kit.A.tracks, active=HAND.filter(id=>kit.hits[id]&&t[id]?.some(b=>/[Xxo]/.test(b)));
  if(!active.length||!t.snare?.length)return;
  const spread=['lock','groove','peak'].includes(A.x.name);
  const seed=hashOf(A.g.seed,A.cyc,'hands')>>>0,sign=seed%2?1:-1;
  const lanes=active.map(id=>t[id].map(b=>b.split(' ')));
  for(let h=0;h<active.length;h++){
    const id=active[h],hit=kit.hits[id], rows=lanes[h];
    if(spread)hit.fx={...hit.fx,p:sign*(h%2?-1:1)*(.35+.025*(seed%7)),pan:.085};
    for(let b=0;b<rows.length;b++){
      const sn=t.snare[b%t.snare.length].split(' '),row=rows[b],kick=t.kick?.[b]?.split(' ');
      for(const beat of [4,12]){
        if(!/[Xx]/.test(sn[beat])||!/[Xxo]/.test(row[beat]))continue;
        const turn=(Math.floor(b/2)+seed+h)%3;
        const offsets=[[2,3,-1,1],[3,1,2,-2],[-1,2,1,-2]][turn];
        for(const d of [...offsets,-1,1,-2,2,-3,3,5,-5,6,-6,7,-7,9,-9,10,-10,11,-11,-4,4]){
          const j=beat+d;
          if(sn[j]!=='.'||(kick&&kick[j]!=='.')||lanes.some(l=>l[b]?.[j]!=='.'))continue;
          row[j]=row[beat];row[beat]='.';break;
        }
      }
    }
    t[id]=rows.map(r=>r.join(' '));
  }
  if(spread&&kit.hits.hat&&t.hat)kit.hits.hat.fx={...kit.hits.hat.fx,p:-sign*.22,pan:.09};
}
function outroReplies(A,kit){
  const tracks=kit.A.tracks,n=A.x.bars;
  if(!tracks.kick||!kit.hits.hat)return;
  const slot=(A.cyc*37+11)%60;
  const calls=[[2,10],[6,11],[3,10],[6,14],[2,7]][slot%5];
  const reply=[[6],[10,14],[2,11],[7,14]][Math.floor(slot/5)%4];
  const turn=[[6,10],[3,10],[2,7]][Math.floor(slot/20)];
  const phrase=[calls,reply,[calls[0]],turn],blank=Array(16).fill('.').join(' ');
  const hats=Array.from({length:n},(_,b)=>tracks.hat?.[b%tracks.hat.length]??blank);
  const others=Object.keys(tracks).filter(k=>k!=='kick');
  for(let b=0;b<n;b+=4){
    const stop=Math.min(n,b+4);
    let bare=true;
    for(let i=b;i<stop;i++)if(others.some(k=>/[^.\s]/.test(tracks[k][i%tracks[k].length]??'')))bare=false;
    if(!bare)continue;
    for(let i=b;i<stop;i++){
      const kick=tracks.kick[i%tracks.kick.length]?.split(' ');
      if(!kick?.some(v=>v!=='.'))continue;
      const row=blank.split(' ');
      phrase[i-b].forEach((step,j)=>{if(kick[step]==='.')row[step]=j||i-b===2?'o':'x'});
      hats[i]=row.join(' ');
    }
  }
  kit.A.tracks={...tracks,hat:hats};
}
function leanMs(A,id){
  const n=A.cyc,phase=A.x.idx%4,h=hashOf(A.g.seed,'lean',n)>>>0;
  const pull=(n%2?1:-1)*(2+h%3),sway=[0,1,0,-1][(phase+(h>>>8))%4];
  if(id==='bass')return pull+sway;
  if(['hat','ohat','ride','shaker'].includes(id))return -pull+sway;
  const v=hashOf(h,id)>>>0;
  return (v%2?1:-1)*(1+((v>>>3)%(id==='snare'?2:4)))+sway;
}
function buildBass(A, G, kit) {
  const g = A.g, b = A.out.bass, TR = A.out.trim ?? {};
  const bass = { ...(b?.patch ?? {}), id: "bass", voice: slotOf("bass", b?.voice ?? "bass_song12"), hpf: SUB.body_hpf, fallback: b?.fallback ?? "bass_song12", gain: r2(g.mix.bass * lift(G.cur.energy, LEVEL.bass_db) * (b?.gain ?? 0.33) * (TR.bass ?? 1) * UNI_LIFT.bass),
    bpm: A.x.bpm, swing: kit.hits.hat?.fx?.sw ?? kit.swing ?? 0, origin: Math.round(A.origin + (b?.nu ?? g.pocket_ms) + leanMs(A,"bass")), pattern: b?.pattern ?? REST, playing: !!b?.pattern };
  if(A.x.name==='peak'&&bass.playing){kit.tap=Math.floor(A.x.idx/6)%60;kit.brush=kit.tap;kit.push=.07+.24*kit.swing+(138-kit.bpm)*.006+kit.tap*.00213;kit.holes=kit.A.tracks.snare.join(' ').split(' ').map(x=>x==='.'?'.':'x').join('');kit.gaps=bass.pattern.split(' ').map(x=>x==='.'?'.':'x').join('');}
  if (bass.playing && (G.next.name === 'groove' || G.next.name === 'peak') && g.scale?.length >= 5) {
    const names = 'c db d eb e f gb g ab a bb b'.split(' '), root = Math.round(69 + 12 * Math.log2(g.root_hz / 440));
    const s = (Math.floor(A.x.idx / 6) * 37 + 27) % 60, peak = G.next.name === 'peak';
    const first = s % 6, choice = peak ? (first + 1 + Math.floor(s / 6) % 5) % 6 : first;
    const degree = [1,-1,2,-2,3,-3][choice], dir = (s >= 30) !== peak ? 1 : -1;
    const pitch = d => root + g.scale[(d + g.scale.length) % g.scale.length] + (d < 0 ? -12 : 0);
    const t = bass.pattern.trim().split(/\s+/), end = Math.min(A.x.bars*16,t.length);
    const keys = [];
    for (let i=end-1; i>=end-16 && keys.length<2; i--) if (/^[a-g]/.test(t[i])) keys.push(i);
    for (const j of [14,9,6,11]) if (keys.length < 2 && keys.every(i => Math.abs(i-end+16-j)>1)) keys.push(end-16+j);
    keys.sort((a,b)=>b-a);
    const low = peak ? 41 : 29;
    let shift = 0;
    while (pitch(degree)+shift < low) shift += 12;
    while (pitch(degree)+shift >= low+12) shift -= 12;
    for (let j=0;j<2;j++) {
      const i=keys[j], midi=pitch(degree+j*dir)+shift;
      t[i]=names[midi%12]+(Math.floor(midi/12)-1)+(/^[a-g]/.test(t[i]) ? t[i].replace(/^[a-g]b?\d+/, '') : '?');
    }
    bass.pattern=t.join(' ');
  }
  return clean(bass);
}
function weaveReplies(A,kit,bass,parts) {
  const {bars,idx,name}=A.x, g=A.g, scale=g.scale;
  const edits={};
  if(!scale?.length || !(g.root_hz>0) || !A.pulse)return edits;
  const {seed,motif,cycle}=A.pulse;
  const arc=(g.arc??[]).map(q=>q.name??q), last=arc.lastIndexOf('peak');
  const home=Math.round(69+12*Math.log2(g.root_hz/440))+(g.track_info?.transpose??0)+(last>=0 && idx%arc.length>=last?2:0);
  const voices=[bass,...parts].filter(p=>p?.playing && !["glass","hush","sweep","zapfx"].includes(p.id) && p.gain>0 && p.pattern).map(p=>({id:p.id,w:4*(p.grid||4),line:p.pattern.trim().split(/\s+/)}));
  const order=['reed','midbass_ans','midbass','dew','acid','bed','pivot','fold','bubble','screech'];
  const winds=order.map(id=>voices.find(v=>v.id===id && v.w===16 && v.line.length>=16*bars)).filter(Boolean);
  const drum=kit.A.tracks, tracks=Object.values(drum), tone=/^[a-g][b#]?-?\d/i;
  let prev=58+seed%6;
  for(let bar=0;bar<bars;bar++) {
    if(!tracks.some(t=>t?.length && /[^.\s]/.test(t[bar%t.length]||'')))continue;
    if(voices.some(({line,w})=>{
      for(let i=Math.ceil(bar*w); i<Math.ceil((bar+1)*w); i++)if(tone.test(line[i%line.length]))return true;
      return false;
    }))continue;
    const phase=bar%4, turn=Math.floor(bar/cycle), reply=phase%2===1;
    const tones=A.out.chords?.[bar]?.tones??[0,2,4];
    const chordTone=k=>{
      const d=tones[(k+turn)%tones.length]??0;
      const pc=(home+scale[(d%scale.length+scale.length)%scale.length])%12;
      const n=pc+12*Math.round((prev-pc)/12);
      prev=n<52?n+12:n>68?n-12:n;
      return NAMES[pc]+(Math.floor(prev/12)-1);
    };
    const beat=(motif[phase]-1+turn+(reply?1:0)+(name==='outro'?1:0))%3;
    const first=beat*4+motif[(phase+turn+1)%4], kick=drum.kick?.[bar]?.split(' ')??[];
    for(const {id,line} of winds){
      const open=i=>i<16 && i%4!==0 && line[16*bar+i]==='.' && (!kick[i]||kick[i]==='.');
      const start=[first,first+4,6,10,3,13,7,11,14,1,5,9,2,15].find(open);
      if(start==null)continue;
      const at=bar*16+start;
      line[at]=chordTone(phase===0?0:motif[phase]-1);
      const length=reply?1:motif[(phase+2)%4];
      for(let h=1;h<length && start+h<16 && line[at+h]==='.';h++)line[at+h]='-';
      if(reply && phase===3 && start<10 && open(14))line[bar*16+14]=chordTone(0)+'?';
      edits[id]=line;break;
    }
  }
  const voice=id=>parts.find(p=>p.id===id && p.playing && p.gain>0 && (p.grid||4)===4);
  const lead=voice('acid'), zap=voice('zapfx');
  if(lead && ['lock','groove','peak','break'].includes(name)){
    const line=edits.acid??lead.pattern.trim().split(/\s+/);
    const song=hashOf(g.seed,'pocket',Math.floor(idx/6)), span=3+song%5;
    const shape=Array.from({length:span},(_,j)=>hashOf(song,'voice',j));
    let hit=0;
    for(let i=0;i<line.length;i++){
      const m=/^([a-g]b?)(\d)([!?]*)$/.exec(line[i]);if(!m)continue;
      const b=i>>4,k=hit++%span,h=shape[k], answer=(b>>1)%2;
      let len=1;while(line[i+len]==='-')len++;
      if(i%16===0||i+len>(b+1)*16||len>5)continue;
      const n=NAMES.indexOf(m[1])+12*(+m[2]+1);
      const tones=A.out.chords?.[b]?.tones??[0,2,4];
      if((k+answer)%3!==0){
        const direction=((h>>4)&1)===answer?1:-1;
        const target=n+direction*(3+(h%5));
        const choices=tones.map(d=>{const t=home+scale[(d%scale.length+scale.length)%scale.length];return t+12*Math.round((target-t)/12)}).filter(t=>t>=57&&t<=88&&Math.abs(t-n)<=9);
        const t=choices.sort((a,b)=>Math.abs(a-target)-Math.abs(b-target))[0];
        if(t!=null)line[i]=NAMES[t%12]+(Math.floor(t/12)-1)+m[3];
      }
      const step=((h>>7)&1)?1:-1, j=i+step;
      if((h%4!==0)&&j%4&&j+len<=(b+1)*16&&line[step>0?i+len:j]==='.'&&line[j-1]!== '-'&&drum.kick?.[b]?.split(' ')[j%16]==='.'){
        const v=line[i];line.fill('.',i,i+len);line[j]=v;line.fill('-',j+1,j+len);i=Math.max(i,j+len-1);
      }
    }
    edits.acid=line;
  }
  if(lead && zap){
    const call=edits.acid??lead.pattern.trim().split(/\s+/), answer=zap.pattern.trim().split(/\s+/);
    if(call.length===bars*16 && answer.length===call.length && answer.some((t,i)=>t!=='.' && call[i]!=='.')){
      const runs=[], space=new Array(call.length+1).fill(0);
      for(let i=call.length-1;i>=0;i--)if(call[i]==='.')space[i]=1+space[i+1];
      for(let i=0;i<answer.length;i++)if(tone.test(answer[i])){
        const start=i;
        while(answer[i+1]==='-')i++;
        runs.push({start,len:i-start+1});
      }
      const fit=cap=>{
        let stop=call.length;
        for(let k=runs.length-1;k>=0;k--){
          const r=runs[k], n=Math.min(cap,r.len);
          stop-=n;while(stop>=0 && space[stop]<n)stop--;
          if(stop<0)return false;
          r.latest=stop;
        }
        return true;
      };
      let cap=Infinity;
      if(!fit(cap))for(cap=12;cap>0&&!fit(cap);cap--){}
      if(cap){
        const line=Array(answer.length).fill('.');let earliest=0;
        for(const {start,len,latest} of runs){
          const n=Math.min(cap,len), center=Math.min(latest,Math.max(earliest,start));
          let best=latest,cost=Infinity;
          for(let r=0;r<=Math.max(center-earliest,latest-center)&&r<=cost;r++)for(const j of r?[center+r,center-r]:[center]){
            if(j<earliest||j>latest||space[j]<n)continue;
            const score=Math.abs(j-start)+(j===start?0:(j%4===0?2:0)+(j<start?1.5:0)+(j===earliest?1:0)+(space[j]===n?1:0)+(Math.floor(j/16)!==Math.floor(start/16)?5:0));
            if(score<cost){cost=score;best=j;}
          }
          line[best]=answer[start];line.fill('-',best+1,best+n);earliest=best+n;
        }
        edits.zapfx=line;
      }
    }
  }
  if(bass?.playing && bass.gain>0 && (bass.grid||4)===4 && ['lock','groove','peak','outro'].includes(name)){
    const low=bass.pattern.trim().split(/\s+/);
    const mids=['midbass','midbass_ans'].map(voice).filter(Boolean).map(p=>({id:p.id,line:edits[p.id]??p.pattern.trim().split(/\s+/)}));
    if(low.length===bars*16)for(const {id,line} of mids){
      if(line.length!==low.length)continue;
      for(let i=0;i<line.length;i++){
        if(!tone.test(line[i]) || low[i]==='.')continue;
        let n=1;while(line[i+n]==='-')n++;
        const bar=i>>4, end=(bar+1)*16, accent=motif[(bar+(id==='midbass_ans'?2:0))%4];
        let best=-1,score=-Infinity;
        for(let j=i+1;j+n<=end && j<=i+6;j++){
          if(tone.test(line[j]))break;
          if(j%4===0 || drum.kick?.[bar]?.split(' ')[j%16]!=='.')continue;
          let free=true;
          for(let k=j;k<j+n;k++)if(low[k]!=='.'||mids.some(m=>!(m.line===line && k<i+n)&&m.line[k]!=='.')){free=false;break;}
          if(!free)continue;
          const rank=(j%4===accent?1.7:0)+(low[j-1]==='.'?1:0)+(low[j+n]==='.'?1:0)-(j-i)*.65;
          if(rank>score){score=rank;best=j;}
        }
        if(best<0)continue;
        const note=line[i];line.fill('.',i,i+n);line[best]=note;line.fill('-',best+1,best+n);
        edits[id]=line;i=best+n-1;
      }
    }
  }
  if(bass?.playing && (bass.grid||4)===4){
    const low=bass.pattern.trim().split(/\s+/), kicks=drum.kick?.join(' ').split(' ')??[];
    const mids=['midbass','midbass_ans'].map(voice).filter(Boolean);
    for(const p of mids){
      const line=edits[p.id]??p.pattern.trim().split(/\s+/);
      if(line.length!==low.length || !line.some((t,i)=>tone.test(t)&&low[i]!=='.'))continue;
      const other=mids.find(q=>q!==p), side=other?(edits[other.id]??other.pattern.trim().split(/\s+/)):[];
      const runs=[];
      for(let i=0;i<line.length;i++)if(tone.test(line[i])){
        const src=i;while(line[i+1]==='-')i++;
        runs.push({src,n:i-src+1});
      }
      const free=j=>j%4!==0 && low[j]==='.' && (!kicks[j]||kicks[j]==='.');
      let stop=line.length;
      for(let k=runs.length-1;k>=0;k--){
        const r=runs[k];stop-=r.n;
        while(stop>=0&&!free(stop)&&!(stop===r.src&&low[stop]==='.'))stop--;
        r.last=stop;
      }
      if(stop<0)continue;
      const out=Array(line.length).fill('.');let lo=0;
      for(const {src,n,last} of runs){
        let best=last,min=Infinity;
        const center=Math.max(lo,Math.min(last,src));
        for(let d=0;d<=min && d<=Math.max(center-lo,last-center);d++)for(const j of d?[center+d,center-d]:[center]){
          if(j<lo||j>last)continue;
          if(j===src&&low[j]==='.'){best=j;min=0;break;}
          if(!free(j))continue;
          let cost=Math.abs(j-src)+(j<src?1:0)+((j>>4)!==(src>>4)?6:0)+(j%4===motif[(src>>4)%4]?0:1)+(tone.test(side[j])?4:0);
          for(let t=1;t<n;t++)if(low[j+t]!=='.')cost+=2;
          if(cost<min){min=cost;best=j;}
        }
        out[best]=line[src];out.fill('-',best+1,best+n);lo=best+n;
      }
      edits[p.id]=out;
    }
  }
  for(const id in edits)edits[id]=edits[id].join(' ');
  return edits;
}
function buildParts(r, A, G, el, me) {
  const params=r.audio.params, hatSwing=params.kit?.hits?.hat?.fx?.sw;
  const prog = c01((el - A.x.start) / (A.x.bars * 240 / A.x.bpm));
  const parts = (A.out.parts ?? []).filter((p) => !deadSwell(p)).map((p) => { const sw = {}; for (const k in p.sweeps ?? {}) sw[k] = r3(GEN.sweepAt(p.sweeps[k], prog * A.x.bars, A.x.bars));
    return { id: p.id, gain: p.id === "zapfx" && ZAP.on ? r2(Math.pow(10, (ZAP.peak_db + (((p.patch?.s ?? p.s) ?? 1) === 0 ? ZAP.perc_db : 0) - ((p.patch?.osc1_wave ?? p.osc1_wave) === 0 ? ZAP.sine_db : ZAP.rich_db)) / 20)) : r2((p.gain ?? 0.3) * A.g.mix.parts * (A.out.trim?.[p.id] ?? 1) * (UNI_LIFT[p.id] ?? 1)), rest_s: restOf(p), voice: p.bars === "beatbox" ? p.voice : slotOf(p.id, p.voice ?? p.id + "_song12"), fallback: p.fallback ?? p.id + "_song12", bpm: A.x.bpm, swing: hatSwing ?? A.out.swing ?? A.g.swing ?? 0, origin: Math.round(A.origin + (+A.g.pocket_ms || 0) + leanMs(A,p.id)), pattern: p.pattern ?? REST, playing: !!p.pattern, mods: p.mods ?? [], ...(p.grid ? { grid: p.grid } : {}), ...(p.patch ?? {}), ...sw }; }).map(clean);
  const st = A.out.bass?.pal_steps, bb = me.bbase;
  if (st?.length && bb?.playing && bb.voice === SLOT.bass) { const k = stepOf(A, el, A.out.bass?.pal_bars) % st.length; if (k !== me.bstep) { me.bstep = k; const q = st[k]; params.bass = clean({ ...bb, ...q.t, id: "bass", hpf: Math.max(bb.hpf ?? 0, +q.t.hpf || 0), gain: r2(bb.gain * dbg(q.db)), timbre: q.name }); } }
  { const bsw = A.out.bass?.sweeps, cur = params.bass; if (bsw && cur?.playing) { let d = null; for (const k in bsw) { const v = r3(GEN.sweepAt(bsw[k], prog * A.x.bars, A.x.bars)); if (Math.abs((cur[k] ?? -1e9) - v) > 0.002) (d ??= {})[k] = v; } if (d) params.bass = { ...cur, ...d }; } }
  const bp = params.bass;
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
    if(A.x.name==='peak' && A.g.root_hz>0){
      const hz=A.x.bpm/60, key=Math.round(69+12*Math.log2(A.g.root_hz/440))%12;
      const seed=(Math.floor(A.x.idx/6)*37+11)%60, colour=(key*7+Math.round(A.x.bpm)+seed)%12;
      {const key=['c','db','d','eb','e','f','gb','g','ab','a','bb','b'].indexOf(acid.pattern.match(/[a-g]b?/)?.[0]??'c');
      acid.lfo1_rate=hz*(1.5+key*.09+seed*.007);
      acid.lfo1_pitch=7+seed%11;
      acid.pitch_env=((seed+key)%2?1:-1)*(.16+seed*.005);
      acid.pitch_time=(.09+key*.009)/hz;
      }
      const beats=[3,4,6,8,5,12][colour%6], ratio=[2,3,1.5,2.5][(key+seed)%4];
      const depth=Math.round(Math.min(1600,acid.cutoff)*(0.32+0.012*key)+2*seed);
      acid.mods=[...(acid.mods||[]),
        {id:'prism',src:colour<6?'sine':'tri',to:'cutoff',rate:hz/beats,depth},
        {id:'glint',src:'sine',to:'cutoff',rate:hz*ratio/beats,depth:depth*(0.12+seed*0.003)}];
    }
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
  if(A.x.name==='peak'&&G.next.name==='outro'){
    const slot=(Math.floor(A.x.idx/6)*37+11)%60, shape=slot%5, tint=Math.floor(slot/5);
    const span=[12,8,6,10,4][shape]+2*(tint%3), left=(1-prog)*A.x.bars;
    if(left<span){
      const arc=(x,a,b)=>0.5-0.5*Math.cos(Math.PI*c01((x-a)/(b-a)));
      for(const p of parts){
        if(!p.playing||p.id==='sub')continue;
        const lead=p.id==='acid', bed=p.id==='bed', low=p.id.startsWith('midbass');
        const x=c01((span-left)/(span-(bed?1:lead?0:0.5)));
        const bend=[arc(x,0,1),arc(x,.38,1),arc(x,0,.66),.62*arc(x,0,.34)+.38*arc(x,.62,1),arc(x,.18,.94)][shape];
        const breath=arc(x,.43,.68)-arc(x,.68,.93);
        const fall=(.78+tint*.052)*(bend-[.09,.16,.22,.3,.42][shape]*breath);
        const amount=fall*(lead?1:bed?.58:low?.32:.68);
        const hz=p.cutoff??(bed?600:0);
        if(hz>0)p.cutoff=r3(Math.max(Math.min(hz,low?380:bed?330:680),hz*2**(-amount)));
        if(p.post_lpf>0)p.post_lpf=r3(Math.max(Math.min(p.post_lpf,2200),p.post_lpf*2**(-amount*.73)));
      }
    }
  }
  if(A.x.name==='outro'){
    const kit=params.kit, pace=A.x.bpm, swing=kit.swing??0;
    const slot=(Math.floor(A.x.idx/6)*37+17)%60;
    const space=Math.max(0,Math.min(1,(134-pace)/12+(swing-.024)*17+(slot%5-2)*.095));
    const steps=[9,7,6,4,3,2,1][Math.round(space*6)];
    const gap=10+(slot-29.5)*.008;
    for(const p of parts)if(p.id==='glass'||p.id==='hush'){
      const src=p.pattern.split(' '), notes=Array(24).fill('.');
      notes[0]=src[src.length-14];notes[steps]=src[src.length-4];
      p.origin+=(src.length-14)*15000/pace;
      p.pattern=notes.join(' ');p.grid=4*steps/gap;p.swing=0;
      if(p.id==='hush'){
        const pc=['c','db','d','eb','e','f','gb','g','ab','a','bb','b'].indexOf(notes[0].replace(/[^a-g]/g,''));
        const kind=(pc+12+Math.round(pace)+slot)%3;
        kit.ring={at:p.origin,d:Math.round(48000*60/pace*[.052,.21,.085][kind]+slot*4+pc*13),g:[.57,.92,.96][kind]+slot*.00035};
      }

    }
  }
  if(A.x.name==='groove'||A.x.name==='peak'){
    const peak=A.x.name==='peak', slot=(Math.floor(A.x.idx/6)*37+9)%60;
    const pace=A.x.bpm, swing=params.kit.swing??0, bar=prog*A.x.bars;
    const swell=(pace+slot+Math.round(swing*1000))%2===Number(peak);
    const span=pace>131?.34:.51, phase=bar%1, turn=Math.floor(bar)%4;
    const lift=.5-.5*Math.cos(Math.PI*c01((phase-1+span)/span));
    const weight=(1.9+slot*.028+swing*14)*(turn===3?1.26:turn===1?1:.68);
    const db=weight*(swell?lift-.25: .12-lift);
    for(const p of parts)if(p.id!=='sub')p.gain=r3(p.gain*10**((p.id==='zapfx'?4+db*.25:db)/20));
  }
  A.replyMap ??= weaveReplies(A,params.kit,bp,parts);
  for(const p of parts)if(A.replyMap[p.id])p.pattern=A.replyMap[p.id];
  if(!A.hatsSet){settleTails(A,params.kit.A,parts);clearPlucks(params.kit,params.bass,parts);A.hatsSet=true;}
  const echo=(A.cyc*37+13)%60, shade=Math.floor(echo/5);
  if(A.x.name==='peak'&&acid&&!(acid.delay_wet>0)){
    acid.delay_time=r3([3,2,5,3,4][echo%5]*15/A.x.bpm);
    acid.delay_fb=.24+.012*shade;
    acid.delay_wet=r3(.042+.006*(echo%5));
  }
  for(const p of parts)if((p.id==='zapfx'||p.id==='acid')&&p.delay_wet>0){
    p.delay_lpf=2400+shade*220+(echo%5)*75;
    p.delay_fb=r3(Math.min(.82,(p.delay_fb??.35)*(.78+.019*shade+.012*(echo%5))));
  }
  const sectionSlot=(A.x.idx+186)%360;
  if([20, 26, 33, 39, 50, 63, 93, 105, 116, 142, 153, 159, 176, 212, 224, 250, 266, 278, 285, 302, 322, 333, 351, 357].includes(sectionSlot)){
    const pad=parts.find(p=>p.id==='pivot'&&p.playing);
    if(pad){
      const notes=pad.pattern.split(' '),tone=/^[a-g][b#]?-?\d/i;
      let home=notes.find(v=>tone.test(v));
      if(home){
        for(let j=0;j<notes.length;j+=16){
          const phrase=notes.slice(j,j+16),next=phrase.find(v=>tone.test(v));
          home=next??home;
          if(!next)notes[j+2]=home;
          let sounding=false;
          for(let k=j;k<j+16;k++){
            if(tone.test(notes[k]))sounding=true;
            else if(sounding&&notes[k]==='.'&&k<j+14)notes[k]='-';
          }
        }
        pad.pattern=notes.join(' ');pad.gain=.34;pad.r=1.3;pad.a=.085;pad.delay_wet=.14;pad.delay_time=45/A.x.bpm;pad.delay_fb=.38;
      }
    }
  }
  for(const q of parts){
    if(!q.playing)continue;
    const wash=q.id==='sweep'||q.id==='bloom'||q.shep>0;
    if(!wash&&q.id!=='zapfx'&&q.id!=='dew')continue;
    const room={intro:.44,lock:.23,groove:.33,break:.64,peak:.19,outro:.46}[A.x.name]??.35;
    const song=hashOf(A.g.seed,'ricochet',Math.floor(A.x.idx/6));
    const pace=A.x.bpm, spaces=room>.4?[3,5,6]:[2,3,3];
    if(wash){
      A.drops??={};
      if(!A.drops[q.id]){
        const line=q.pattern.trim().split(/\s+/);
        for(let j=0;j<line.length;j++)if(line[j]==='-'&&(!j||line[j-1]==='.'))line[j]='.';
        const hit=line.findIndex(v=>/^[a-g]/.test(v));
        if(hit>=0){
          const token=line[hit],low=token.replace(/([a-g]b?)([4-7])/g,(_,a,b)=>a+(+b-1));
          const gap=spaces[song%3];
          for(let i=hit+gap;i<line.length-1&&line[i]==='-';i+=gap+2){line[i]=low;break;}
        }
        A.drops[q.id]=line.join(' ');
      }
      q.pattern=A.drops[q.id];
      Object.assign(q,{shep:0,transpose:0,noise:.035,a:.014,d:.21,s:.16,r:.28,fa:.006,fd:.145,fs:.12,envmod:.73,cutoff:940+song%520,pitch_env:0,lfo1_pitch:0,post_lpf:3600});
    }
    const air=room*(1-.32*c01(A.x.energy??.5));
    q.delay_time=r3(spaces[(song+A.x.idx)%3]*15/pace);
    q.delay_wet=r3(.048+air*.27);q.delay_fb=r3(.13+air*.55);
    q.delay_lpf=1600+song%900+Math.round(air*1500);
    q.reverb_wet=r3(.03+air*.18);
  }
  if(A.x.name==='peak'){
    const p=parts.find(p=>p.id==='acid'&&p.playing);
    if(p){
      if(!A.leadSentence){
        const steps=32+(A.cyc*23+7)%60,line=p.pattern.trim().split(/\s+/);
        for(let j=0;j<line.length;j+=steps){
          const end=Math.min(line.length,j+steps),hits=[];
          for(let k=j;k<end;k++)if(/^[a-g]/.test(line[k]))hits.push(k);
          if(!hits.length)continue;
          const last=hits.at(-1);
          line[last]=line[last].replace(/[!?]?$/,'?');
          if(line[end]!=='-')for(let t=end-1;t>=Math.max(last+1,end-3);t--)if(line[t]==='-')line[t]='.';
          if(hits.length>2){
            const i=hits[0];if(line[i+1]==='.'&&line[i+2]==='.'&&i+2<end)line[i+1]='-';
          }
        }
        A.leadSentence=line.join(' ');
      }
      p.pattern=A.leadSentence;
    }
  }
  air400(A,params.kit,parts,{"psy":true,"dub":true,"voice":true,"air":true});
  if(!A.tailRoom){
    const beats=kitSnareRoom(params.kit),room={};
    for(const p of parts){
      if(!['reed','bubble','zapfx','pivot','bloom'].includes(p.id)||!p.playing||!(p.r>.055)||!p.pattern||(p.grid||4)!==4)continue;
      const line=p.pattern.split(/\s+/),step=15/A.x.bpm;
      let pressure=0,notes=0;
      for(let j=0;j<line.length;j++)if(/^[a-g]/.test(line[j])){
        notes++;let end=j+1;while(line[end]==='-')end++;
        for(let d=0;d<4&&d*step<p.r;d++)if(beats[end+d]){pressure+=beats[end+d]*(1-d*step/p.r);break}
      }
      if(pressure>0)room[p.id]=1-Math.min(.29,.42*Math.sqrt(pressure/notes));
    }
    A.tailRoom=room;
  }
  for(const p of parts)if(p.r>.055&&A.tailRoom[p.id])p.r=r3(Math.max(.05,p.r*A.tailRoom[p.id]));
  if(A.x.name==='break'){
    const voice=parts.find(p=>p.id==='pivot'&&p.playing);
    if(voice&&params.bass?.playing){
      if(!A.pivotAnswer){
        const line=voice.pattern.trim().split(/\s+/),bass=params.bass.pattern.trim().split(/\s+/).slice(-16);
        const mark=t=>/^[a-g]/.test(t),hit=line.findLastIndex(mark),start=line.length-16;
        const gaps=[];
        for(let j=3;j<=13;j++)if(bass[j]==='.'&&mark(bass[j-1])&&bass[j+1]==='.')gaps.push(j);
        if(hit>=0&&gaps.length){
          const pos=gaps[(A.cyc*7+1)%gaps.length];
          let tone=line[hit].replace(/[!?]?$/,'?');
          const pitch=t=>{const m=/^([a-g]b?)(\d)/.exec(t||'');return m?12*(1+Number(m[2]))+NAMES.indexOf(m[1]):null};
          const next=pitch(me.B?.out?.bass?.pattern?.split(/\s+/).find(mark)),prev=pitch(tone);
          const sc=A.g.scale,ch=A.out.chords?.[A.x.bars-1]?.tones;
          if(Array.isArray(sc)&&sc.length&&ch?.length&&prev&&next){
            const home=Math.round(69+12*Math.log2(A.g.root_hz/440))+(A.g.track_info?.transpose??0);
            let best=Infinity;
            for(const d of ch){
              const pc=(home+sc[(d%sc.length+sc.length)%sc.length])%12;
              const step=Math.abs((pc-next+126)%12-6);
              for(let n=48+pc;n<=76;n+=12){
                if(step>2||Math.abs(n-prev)>7)continue;
                const cost=Math.abs(n-prev)*.15+(step===0?3:Math.abs(step-2)*.4);
                if(cost<best){best=cost;tone=NAMES[pc]+(Math.floor(n/12)-1)+'?'}
              }
            }
          }
          if(hit>=start)line.fill('.',hit);
          let k=start+pos-1;while(k>=start&&line[k]==='-')line[k--]='.';
          line.fill('.',start+pos);line[start+pos]=tone;
          if(bass[pos+2]==='.')line[start+pos+1]='-';
        }
        A.pivotAnswer=line.join(' ');
      }
      voice.pattern=A.pivotAnswer;
      if(A.replyShade===undefined){
        const j=voice.pattern.split(' ').slice(-16).findLastIndex(t=>/^[a-g]/.test(t));
        const low=params.bass.pattern.split(' ').slice(-16);
        let rest=0;
        if(j>0&&/^[a-g]/.test(low[j-1]))while(low[j+rest]==='.')rest++;
        A.replyShade=rest>=2?Math.min(.24,.06+.22*rest*15/A.x.bpm):0;
      }
      if(A.replyShade&&voice.envmod>0)voice.envmod=r3(voice.envmod*(1-A.replyShade));
      if(A.answerAttack===undefined){
        const end=voice.pattern.split(' ').slice(-16),j=end.findLastIndex(t=>/^[a-g]/.test(t));
        A.answerAttack=j>=0&&end[j+1]!== '-' ? 15/A.x.bpm*.68 : 0;
      }
      if(A.answerAttack&&voice.a>A.answerAttack)voice.a=r3(A.answerAttack);
      if(A.answerRelease===undefined){
        const tail=voice.pattern.split(' ').slice(-16),last=tail.findLastIndex(t=>t!=='.');
        const down=params.kit.B?.tracks?.kick?.[0]?.split(' ')[0];
        A.answerRelease=last>=0&&/^[Xx]$/.test(down)?Math.max(.105,(15-last)*15/A.x.bpm*.88):0;
      }
      if(A.answerRelease&&voice.r>A.answerRelease)voice.r=r3(A.answerRelease);
      if(A.answerSpace===undefined){
        const end=voice.pattern.split(' ').slice(-16),last=end.findLastIndex(t=>t!=='.');
        const beats=last<0?4:(15-last)/4;
        A.answerSpace=.68+.32*Math.min(1,beats/1.5);
      }
      if(A.answerSpace<1&&voice.reverb_wet>.03)voice.reverb_wet=r3(Math.max(.03,voice.reverb_wet*A.answerSpace));
    }
  }
  if(A.x.name==='groove'&&acid?.playing&&acid.fd>0&&acid.envmod>0){
    if(A.longSweep===undefined){
      const line=acid.pattern.split(' ');
      let notes=0,held=0,beats=0;
      for(let i=0;i<line.length;i++)if(/^[a-g]/.test(line[i])){
        notes++;let end=i+1;while(line[end]==='-')end++;
        if(end-i>=3){held++;beats+=end-i;}
      }
      A.longSweep=held>=2&&held>=notes*.14?Math.min(.38,.11+held/notes*.65+(beats/held-3)*.035):0;
    }
    if(A.longSweep)acid.fd=r3(acid.fd*(1+A.longSweep));
  }
  if(A.x.name==='groove'&&acid?.playing&&acid.envmod>0){
    if(A.reach===undefined){
      const line=acid.pattern.split(' ');
      let lift=0,weight=0;
      for(let i=0;i<line.length;i++)if(/^[a-g]/.test(line[i])){
        const w=line[i].endsWith('!')?2:line[i].endsWith('?')?.5:1;
        weight+=w;
        lift+=w*(i%4===0?-1:i%4===3?1:i%4===2?.55:-.35);
      }
      A.reach=weight?Math.max(0,Math.min(.115,(lift/weight-.1)*.28)):0;
    }
    if(A.reach)acid.envmod=r3(acid.envmod*(1+A.reach));
  }
  if(HOT.has(sectionSlot)){
    for(const p of parts){
      if(p.osc2_mix>0&&p.osc2_mix<.95){p.osc2_mix=0;p.osc2_wave=0;}
      if(p.chorus>0)p.chorus=0;
      if(p.reverb_wet>0&&(p.delay_wet>0||p.id==='bubble'))p.reverb_wet=0;
      if(p.id==='zapfx'||p.id==='midbass_ans')p.delay_wet=0;
      if([25, 26, 27, 28, 31, 34, 35, 36, 38, 40, 49, 51, 52, 76].includes(sectionSlot)&&p.delay_wet>0&&p.delay_wet<.15&&p.id!=='bubble')p.delay_wet=0;
      if(!(p.r>.4)&&!p.delay_wet&&!p.reverb_wet)p.shortLayer=true;
    }
  }
  return parts;
}
function kitSnareRoom(kit){
  const rows=kit.A.tracks.snare??[],mask=new Float32Array(rows.length*16);
  for(let b=0;b<rows.length;b++){
    const row=rows[b].split(' ');
    for(let j=0;j<row.length;j++)if(/^[XxDd]$/.test(row[j]))mask[16*b+Math.round(j*16/row.length)]=row[j]==='X'?1:.75;
  }
  return mask;
}
export class Director {
  constructor({ bands, gen, kits, snares }) {
    BAND = bands; GEN = gen; KITS = kits; SNARES = snares;
    this.me = {};
    this.params = { kit: null, bass: null, parts: [] };
  }
  step({ G, m, now }) {
  const me = this.me, key = G.n + "|" + G.cur.idx, el = (now - m.at) / 1000;
  let live = null;
  if (me.key !== key || !this.params.kit) {
    const build = (x) => { const { plan, section } = GEN; const sec = plan(G.guide, x.idx, x.bar0); return phrase400(score({ x, g: sec.g, cyc: sec.cycle ?? 0, out: section(sec), origin: Math.round(m.at + x.start * 1000) })); };
    if (me.pendKey !== key) {
      me.pendKey = key;
      const hit = me.B && me.B.x.idx === G.cur.idx && me.B.x.bar0 === G.cur.bar0;
      me.A2 = hit ? me.B : build(G.cur); me.B = null;
      if (!hit) return { sleep: 0.05, live, params: this.params };
    }
    if (!me.B || me.B.x.idx !== G.next.idx) me.B = build(G.next);
    me.key = key;
    const A = me.A = me.A2, kit = buildKit(A, me.B, G, m), bass = buildBass(A, G, kit);
    perform(A,kit,bass);
    hands400(A,kit,bass);
    handPocket(A,kit);
    kit.B.tracks={...kit.B.tracks};
    tailThrow(A,kit.A);tailThrow(me.B,kit.B);settleTails(me.B,kit.B,me.B.out.parts??[]);
    if(A.x.name==="outro")outroReplies(A,kit);
    if(bass.playing && ['lock','groove','peak'].includes(A.x.name)){
      const notes=bass.pattern.trim().split(/\s+/), pitched=/^[a-g][b#]?\d/i;
      const other=A.out.parts.filter(p=>p.playing!==false).map(p=>(p.pattern||'.').trim().split(/\s+/));
      for(let j=0;j+15<notes.length;j+=16){
        if(notes.slice(j,j+16).some(t=>pitched.test(t)||t==='-'))continue;
        if(other.some(a=>notes.slice(j,j+16).some((_,i)=>pitched.test(a[(j+i)%a.length])||a[(j+i)%a.length]==='-')))continue;
        const answer=notes.slice(j+16).find(t=>pitched.test(t))||notes.find(t=>pitched.test(t));
        if(answer&&notes[j+2]==='.')notes[j+2]=answer;
      }
      bass.pattern=notes.join(' ');
    }
    const drums=kit.A.tracks,backbeat=drums.snare;
    if(backbeat?.length)for(const id of HAND){
      const rows=drums[id],hit=kit.hits[id];
      if(!rows||!hit?.x?.length||!hit.X?.length||!(hit.x[0].g>0&&hit.x[0].g<hit.X[0].g))continue;
      let out=null;
      for(let b=1;b<rows.length-1;b+=2){
        const row=rows[b].split(' '),sn=(backbeat[b]||'').split(' ');
        if(sn.length!==16||row.length!==16||!rows[b-1].includes('X'))continue;
        const choices=[];
        for(let j=2;j<16;j++)if(row[j]==='X'&&![sn[j],sn[j-1]].some(t=>t==='X'||t==='x')&&sn.slice(Math.max(0,j-5),j-1).some(t=>t==='X'||t==='x'))choices.push(j);
        if(!choices.length)continue;
        row[choices[hashOf(A.g.seed,A.cyc,id,b)%choices.length]]='x';
        (out??=rows.slice())[b]=row.join(' ');
      }
      if(out)drums[id]=out;
    }
    hatBreath(A,kit,bass);
    const form=A.g.arc,prior=form?.[(A.x.idx+form.length-1)%form.length];
    if((prior?.name??prior)==='break'&&bass.playing&&drums.hat?.length&&kit.hits.hat?.o&&kit.hits.hat?.x){
      const low=bass.pattern.split(' '),row=drums.hat[0].split(' ');
      const first=low.findIndex(t=>/^[a-g]/.test(t));
      if(first>=0&&first<16){
        for(let i=0;i<16;i++){
          if(!['X','x'].includes(row[i]))continue;
          if(i<=first||/^[a-g]/.test(low[i])||/^[a-g]/.test(low[i+1]))row[i]=row[i]==='X'?'x':'o';
        }
        drums.hat=[row.join(' '),...drums.hat.slice(1)];
      }
    }
    if(A.x.name==='intro' && drums.hat && kit.hits.hat?.o && kit.hits.hat?.x){
      const seed=hashOf(A.g.seed,A.cyc,'firstStep')>>>0;
      const span=2+seed%3, offset=(seed>>>5)%4, turn=(seed>>>9)%3+1;
      drums.hat=drums.hat.map((bar,b)=>{
        if(b===0||b>=drums.hat.length-2)return bar;
        const row=bar.split(' '),kick=drums.kick?.[b]?.split(' '),sn=backbeat?.[b]?.split(' ');
        const beat=(offset+(b%span===span-1?turn:0)+Math.floor(b/(span*2)))%4;
        let from=-1,to=-1,best=-1;
        for(let j=1;j<16;j++){
          if(row[j]!=='o'||j%4===0||kick&&kick[j]!=='.'||sn&&sn[j]!=='.')continue;
          for(let i=0;i<16;i++){
            if(row[i]!=='x'||Math.abs(i-j)<3)continue;
            const rank=(Math.floor(j/4)===beat?5:0)+(j%4===2?1:0)+(j>i?.5:0)-Math.abs(i-j)*.08;
            if(rank>best){best=rank;from=i;to=j;}
          }
        }
        if(to<0||best<4&&b%span!==span-1)return bar;
        row[from]='o';row[to]='x';return row.join(' ');
      });
    }

    if(A.x.name==='outro' && kit.hits.hat && drums.hat?.length){
      const hats=kit.hits.hat,rows=drums.hat;
      const density=rows.reduce((n,r)=>n+(r.match(/[Xxog]/g)?.length??0),0)/(16*rows.length);
      const space=Math.max(0,Math.min(1,1-density*2.5)),beat=132/A.x.bpm;
      const shape=(hashOf(A.g.seed,A.cyc,'brass')>>>0)%23/22;
      for(const [mark,time] of [['X',1+.12*space+.09*shape],['x',.87+.14*space+.06*shape],['o',.56+.16*space+.12*shape]]){
        if(hats[mark])hats[mark]=hats[mark].map(h=>h.p?.d>0?{...h,p:{...h.p,d:h.p.d*time*beat}}:h);
      }
    }

    if(A.x.name==='peak'&&kit.A.tracks.hat?.[23]==='. . g g o g . X . o . x . g o o'){
      const hats=kit.A.tracks.hat.slice();hats[23]=hats[23].replace(' X ',' x ');kit.A.tracks.hat=hats;
    }
    if((A.x.idx+186)%360===112 && A.x.name==="peak")bass.gain*=.68;
    if((A.x.idx+186)%360===334 && A.x.name==="peak")bass.gain*=.65;
    if(bass.playing&&['lock','groove'].includes(A.x.name)){
      const slot=(A.cyc*37+17)%60, line=bass.pattern.trim().split(/\s+/),kick=kit.A.tracks.kick??[];
      const accents=[1,2,3,5,6,7,9,10,11,13,14,15];
      for(let start=16;start+32<=line.length;start+=16){
        const bar=start/16,phase=bar%4,beat=kick[bar]?.split(' ')??[];
        const want=accents[(slot%12+phase*(1+Math.floor(slot/12))*2)%12];
        let best=0,src,dst;
        for(let j=1;j<16;j++){
          const k=start+j;if(!/^[a-g]/.test(line[k])||line[k+1]==='-'||j===want)continue;
          for(const d of [-1,1]){
            const t=j+d,q=k+d;
            if(t<=0||t>=16||t%4===0||phase===3&&t>=12||line[q]!=='.'||beat[t]&&beat[t]!=='.'||line[q+d]!=='.')continue;
            const cost=Math.abs(j-want)-Math.abs(t-want)+(t===want?4:0)+(t%4===2?.5:0);
            if(cost>best){best=cost;src=k;dst=q}
          }
        }
        if(best>0){line[dst]=line[src];line[src]='.'}
      }
      bass.pattern=line.join(' ');
    }
    if(A.x.name==='break'&&bass.playing){
      const line=bass.pattern.trim().split(/\s+/),tail=line.slice(-16),notes=tail.filter(x=>/^[a-g]/.test(x));
      if((notes.length===3||notes.length===4)&&!tail.includes('-')){
        const slot=(A.cyc*37+17)%60;
        const start=slot%3, end=11+Math.floor(slot/15), mid=Math.floor(slot/3)%5;
        const at=notes.length===4?[start,4+mid%3,7+Math.floor(mid/2),end]:[start,5+mid,end];
        if(at[2]-at[1]<2)at[2]++;
        if(at.every(j=>tail[j]!=='.'))at[0]=3;
        const out=Array(16).fill('.');notes.forEach((x,j)=>out[at[j]]=x);
        bass.pattern=line.slice(0,-16).concat(out).join(' ');
      }
    }
    me.bstep = -1; me.bbase = { ...bass };
    this.params = { ...this.params, kit, bass };
    live = { kit: kit.surface, song: "endless", section: G.cur.name, next: G.next.name, idx: G.cur.idx, bpm: A.x.bpm, energy: G.cur.energy, drums: Object.keys(kit.A.tracks).length, bass: bass.playing, parts: (A.out.parts ?? []).filter((p) => !deadSwell(p)).map((p) => p.id) };
  }
  const A = me.A;
  if (A) { const rr = { audio: { params: this.params } }; const parts = buildParts(rr, A, G, el, me); this.params = { ...rr.audio.params, parts }; }
  const left = G.next.start - el;
  const moving = (A?.out?.parts ?? []).some((p) => Object.values(p.sweeps ?? {}).some((e) => e.length > 2));
  const pb = A?.out?.bass?.pal_bars, period = A?.out?.bass?.pal_steps?.length ? phraseS(A, pb) : null, ph = period === null ? 99 : period - ((el - A.x.start) % period + period) % period + 0.03;
  return { sleep: Math.min(A?.out?.parts?.some(p=>p.id==="acid") ? 0.2 : moving ? 0.4 : 2, Math.max(0.03, ph), Math.max(0.25, left + 0.05)), live, params: this.params };
  }
}
