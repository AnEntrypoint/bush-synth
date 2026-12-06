import { harmonics } from "./bass.js";
import { merge } from "./seed.js";

export const DEFAULTS = {
  harm: { on: 1, voices: ["midbass_song12", "midbass_song13"] },
  answer: { on: 1, form: ["A", "B", "A", "C", "A", "B", "A", "D"], jobs: ["hook", "answer"] },
  dub: { on: 1, sections: ["break"], rim: "rim", rim_steps: [8], rim_hit: "X" },
  cap: { on: 1, max: 5, keep: ["kick", "bass", "snare", "midbass", "midbass_ans"], held_jobs: ["space"], held_ids: ["bed", "sweep"],
    sections: { peak: { late: 1, ties: 1, max: 5, kit_one: 1, keep: ["kit", "bass", "acid"], held_jobs: [], held_ids: [] } } },
};

const HIT = /[xXoDdgO]/, NOTE = /^[a-g]b?-?\d/;
const toks = (s) => (s ?? "").trim().split(/\s+/);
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
