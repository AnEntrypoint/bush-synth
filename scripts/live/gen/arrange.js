import { harmonics } from "./bass.js";
import { merge, tok } from "./seed.js";

export const DEFAULTS = {
  harm: { on: 1, voices: ["midbass_song12", "midbass_song13"] },
  answer: { on: 1, form: ["A", "B", "A", "C", "A", "B", "A", "D"], jobs: ["hook", "answer"] },
  dub: { on: 1, sections: ["break"], rim: "rim", rim_steps: [8], rim_hit: "X" },
  cap: { on: 1, max: 5, keep: ["kick", "bass", "snare", "midbass", "midbass_ans"], held_jobs: ["space"], held_ids: ["bed", "sweep"],
    sections: { peak: { late: 1, ties: 1, max: 5, kit_one: 1, keep: ["kit", "bass", "acid"], held_jobs: [], held_ids: [] } } },
};

const HIT = /[xXoDdgO]/, NOTE = /^[a-g]b?-?\d/;
const toks = tok;
const tidy = (t) => { for (let i = 0; i < t.length; i++) if (t[i] === "-" && (i === 0 || t[i - 1] === ".")) t[i] = "."; return t; };

export function arrange(g, sec, R, out) {
  const C = merge(DEFAULTS, g.arrange ?? {}), n = g.steps || 16, bars = sec.bars | 0, tracks = out.tracks ?? {}, jobs = g.melody?.jobs ?? {}, report = {};
  const A = C.answer;
  if (A?.on && A.form?.length) {
    const L = A.form.length, first = {}; A.form.forEach((x, i) => { if (!(x in first)) first[x] = i; });
    const shaped = [];
    for (const p of out.parts ?? []) {
      if (!p.pattern || !(A.jobs ?? []).includes(jobs[p.id]?.job)) continue;
      const t = toks(p.pattern), src = t.slice(), speaks = (b) => src.slice(b * n, (b + 1) * n).some((x) => NOTE.test(x));
      for (let b = 0; b < bars; b++) {
        const k = b % L, from = b - k + first[A.form[k]];
        if (from === b || !speaks(b) || !speaks(from)) continue;
        for (let s = 0; s < n; s++) t[b * n + s] = src[from * n + s] ?? ".";
      }
      p.pattern = tidy(t).join(" "); shaped.push(p.id);
    }
    report.answer = { form: A.form.join(""), parts: shaped };
  }
  const D = C.dub;
  if (D?.on && (D.sections ?? []).includes(sec.name)) {
    if (tracks.kick) for (let b = 0; b < tracks.kick.length; b++) if (tracks.kick[b] != null) tracks.kick[b] = Array(n).fill(".").join(" ");
    const rim = tracks[D.rim];
    if (rim) for (let b = 0; b < bars; b++) { const t = Array(n).fill(rim.ring ? "_" : "."); for (const s of D.rim_steps ?? [8]) if (s < n) t[s] = D.rim_hit ?? "X"; rim[b] = t.join(" "); }
    report.dub = { kick: "out", rim: rim ? D.rim_steps : null, bass: out.bass?.pattern ? "kept" : "none" };
  }
  if (C.harm?.on && out.bass?.pattern) {
    const layers = harmonics(g, sec, out.bass);
    if (layers.length) {
      out.parts = [...(out.parts ?? []).filter((p) => !(C.harm.voices ?? []).includes(p.voice)), ...layers];
      report.harm = layers.map((l) => ({ id: l.id, kind: l.kind, role: l.role, bars: l.bars, pan: l.pan }));
    }
  }
  if (out.bass?.pattern) { const n = Math.max(1, g.steps ?? 16), lanes = [out.bass.pattern, ...(out.parts ?? []).filter((p) => ["midbass", "midbass_ans"].includes(p.id)).map((p) => p.pattern)].map((x) => String(x ?? "").trim().split(/\s+/)), len = Math.max(...lanes.map((t) => t.length)), gaps = [];
    for (let b = 0; b * n < len; b++) { const e = []; for (let st = 0; st < n; st++) { const i = b * n + st; if (!lanes.some((t) => /[a-g]/.test(t[i] ?? ".") || t[i] === "-")) e.push(st); } gaps.push(e); } out.bass.gaps = gaps; }
  const SC = C.cap?.sections?.[sec.name];
  if (SC && !SC.late) report.cap = capPass(g, sec, out, C.cap && { ...C.cap, ...SC });
  out.arrange = report;
  return out;
}

export function capPass(g, sec, out, K) {
  { const L = g.melody?.lead_id; if (K && L && (g.melody?.lead_in ?? []).includes(sec.name) && !(K.keep ?? []).includes(L)) K = { ...K, keep: [...(K.keep ?? []).slice(0, 3), L, ...(K.keep ?? []).slice(3)] }; }
  if (!K?.on) return null;
  const n = g.steps || 16, bars = sec.bars | 0, tracks = out.tracks ?? {}, jobs = g.melody?.jobs ?? {};
  {
    const voices = [];
    if (K.kit_one) { const rs = Object.values(tracks); if (rs.length) voices.push({ id: "kit", bar: (b) => rs.some((rows) => HIT.test(rows[b] ?? "")), clear: () => {} }); }
    else for (const [id, rows] of Object.entries(tracks)) voices.push({ id, bar: (b) => HIT.test(rows[b] ?? ""), clear: (b) => { if (rows[b] != null) rows[b] = Array(n).fill(rows.ring ? "_" : ".").join(" "); } });
    const lined = (id, o) => { let t = null; const get = () => (t ??= toks(o.pattern));
      return { id, bar: (b) => { const s = get().slice(b * n, (b + 1) * n); return (K.ties && s[0] === "-") || s.some((x) => NOTE.test(x)); },
        clear: (b) => { const u = get(); for (let s = b * n; s < Math.min(u.length, (b + 1) * n); s++) u[s] = "."; let q = (b + 1) * n; while (u[q] === "-") u[q++] = "."; o.pattern = u.join(" "); } }; };
    if (out.bass?.pattern) voices.push(lined("bass", out.bass));
    for (const p of out.parts ?? []) if (p.pattern && !(K.held_ids ?? []).includes(p.id) && !(K.held_jobs ?? []).includes(jobs[p.id]?.job)) voices.push(lined(p.id, p));
    const entry = (v) => { for (let b = 0; b < bars; b++) if (v.bar(b)) return b; return bars; };
    voices.forEach((v, i) => { v.at = entry(v); v.i = i; });
    const dropped = {};
    for (let b = 0; b < bars; b++) {
      const on = voices.filter((v) => v.bar(b));
      if (on.length <= K.max) continue;
      const out2 = on.filter((v) => !(K.keep ?? []).includes(v.id)).sort((x, y) => y.at - x.at || y.i - x.i).slice(0, on.length - K.max);
      for (const v of out2) { v.clear(b); (dropped[v.id] ??= []).push(b); }
    }
    return { max: K.max, dropped };
  }
}
export function lateCap(g, sec, out) {
  const C = merge(DEFAULTS, g.arrange ?? {}), SC = C.cap?.sections?.[sec.name];
  if (SC?.late && out.arrange) out.arrange.cap = capPass(g, sec, out, { ...C.cap, ...SC });
  return out;
}

const PCN = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }, NNM = ["c", "db", "d", "eb", "e", "f", "gb", "g", "ab", "a", "bb", "b"], NOTJ = /^([a-g])(b?)(\d)(.*)$/;
const tks = tok, noted = (p) => tks(p.pattern).some((x) => NOTJ.test(x));
const blankRow = (row) => (row == null ? row : row.split(" ").map(() => ".").join(" "));
function keepSpan(t, n, from, to) { for (let i = 0; i < t.length; i++) { const b = Math.floor(i / n); if (b < from || b >= to) t[i] = "."; }
  for (let i = from * n; i < t.length && t[i] === "-"; i++) t[i] = "."; return t; }
export function journey(sec, out) {
  const g = sec.g ?? {}, n = g.steps || 16, bars = sec.bars | 0, nm = sec.name, T = out.tracks ?? {}, P = (out.parts ?? []).filter((p) => p.pattern && noted(p));
  const lead = (P.find((p) => /acid|lead|call/.test(p.id) && !p.held_pad) ?? P.find((p) => !p.held_pad && !["zapfx", "bed", "wall"].includes(p.id)));
  const hasBass = !!out.bass?.pattern && noted(out.bass);
  if (nm === "intro" || nm === "outro") {
    const S = bars >= 64 ? 16 : 8, drums = Object.keys(T).filter((id) => id !== "kick" && T[id]?.some((r) => r && /[xXo]/.test(r)));
    const L = nm === "intro" ? [...drums, ...(hasBass ? ["bass"] : []), ...P.map((p) => p.id)] : [...P.map((p) => p.id), ...(hasBass ? ["bass"] : []), ...drums.reverse()];
    L.forEach((id, i) => { const at = nm === "intro" ? Math.min(bars - 8, S * (i + 1)) : Math.max(8, bars - S * (L.length - i)), from = nm === "intro" ? at : 0, to = nm === "intro" ? bars : at;
      if (T[id]) { for (let b = 0; b < bars; b++) if (b < from || b >= to) T[id][b] = blankRow(T[id][b]); }
      else { const p = id === "bass" ? out.bass : P.find((x) => x.id === id); if (p) p.pattern = keepSpan(tks(p.pattern), n, from, to).join(" "); } });
    out.staged = { step: S, order: L };
  }
  if (nm === "break") { if (T.kick) for (let b = 0; b < bars; b++) T.kick[b] = blankRow(T.kick[b]); if (out.bass?.pattern) out.bass.pattern = tks(out.bass.pattern).map(() => ".").join(" "); out.kickless = true; }
  if (nm === "groove" && bars >= 24 && lead) { const off = P.filter((p) => p !== lead && tks(p.pattern).slice((bars - 8) * n).some((x) => NOTJ.test(x)));
    for (const v of off) v.pattern = keepSpan(tks(v.pattern), n, 0, bars - 8).join(" "); out.pre_break_out = off.map((v) => v.id); }
  const mot = (g.track_info?.motif ?? []).map((d) => Math.round(+d)), sc = Array.isArray(g.scale) ? g.scale : null;
  if (lead && sc && mot.length >= 3 && ["lock", "break", "peak"].includes(nm)) { const L = sc.length, deg = (d) => sc[((d % L) + L) % L] + 12 * Math.floor(d / L), t = tks(lead.pattern);
    for (let b0 = 0; b0 < bars; b0 += 32) { const on = []; for (let i = b0 * n; i < Math.min(t.length, (b0 + 16) * n) && on.length < mot.length; i++) if (NOTJ.test(t[i])) on.push(i); if (on.length < mot.length) continue;
      const m0 = NOTJ.exec(t[on[0]]), base = (+m0[3]) * 12 + PCN[m0[1]] - (m0[2] ? 1 : 0);
      on.forEach((i, j) => { const m = NOTJ.exec(t[i]), q = Math.max(base - 12, Math.min(base + 12, base + deg(mot[j]) - deg(mot[0]))); t[i] = NNM[q % 12] + Math.floor(q / 12) + m[4]; }); }
    lead.pattern = t.join(" "); out.hook = lead.id; }
  const J = { lock: [0.5, 0.75], groove: [0.75, 1], break: [0.45, 0.75], peak: [0.75, 1] }[nm];
  if (J) for (const p of out.parts ?? []) { if (!(p.held_pad || ["bed", "wall"].includes(p.id)) || !p.patch) continue; const key = p.patch.post_lpf ? "post_lpf" : "cutoff", c = +p.patch[key]; if (!c) continue;
    const sw = Array.isArray(p.sweeps?.[key]) ? p.sweeps[key].slice(2) : []; p.sweeps = { ...(p.sweeps ?? {}), [key]: [Math.round(c * J[0]), Math.round(c * J[1]), ...sw] }; }
  return out;
}
