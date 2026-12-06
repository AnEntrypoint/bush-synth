import { PSY as DEFAULTS } from "./defaults.js";
import { seeded, merge, clamp, isObj } from "./seed.js";
export { DEFAULTS };

export const KINDS = ["throw", "filter", "bubble", "swell", "hole", "gate", "stutter"];

const sounds = (t) => t !== undefined && t !== "." && t !== "_";
const onset = (t) => sounds(t) && t !== "-";
const r4 = (v) => Math.round(v * 1e4) / 1e4;

export const settings = (g) => { const S = merge(DEFAULTS, g?.psy ?? {}), C = g?.character?.psy; if (!C) return S;
  for (const k of KINDS) if (C.kinds?.[k] != null && S[k]) S[k] = { ...S[k], weight: (S[k].weight ?? 0) * C.kinds[k] };
  if (Array.isArray(C.stutter_steps) && C.stutter_steps.length) S.figures = merge(S.figures, { stutter: { steps: C.stutter_steps } });
  return S; };

export function figures(g, S, sec) {
  const F = S.figures; if (!F?.on) return null;
  const r = seeded("psyfig", Math.imul((sec?.cycle ?? 0) + 1, 2654435761) >>> 0, g?.seed ?? 0); for (let i = 0; i < 4; i++) r(); const one = (a) => a[Math.min(a.length - 1, Math.floor(r() * a.length))], span = ([a, z]) => a + (z - a) * r();
  const w = {}; for (const k of KINDS) w[k] = one(F.weight_mult);
  return { w, filter: { bars: one(F.filter.bars), at: one(F.filter.at), close_to: r4(span(F.filter.close_to)), open_to: r4(span(F.filter.open_to)), curve: r4(span(F.filter.curve)), close_odds: r4(span(F.filter.close_odds)) },
    hole: { beats: one(F.hole.beats), from: one(F.hole.from) }, gate: { at: one(F.gate.at) }, throw: { from_step: one(F.throw.from_step), catch_steps: one(F.throw.catch_steps), at: one(F.throw.at ?? ["end"]) },
    stutter: { steps: one(F.stutter.steps), every: one(F.stutter.every), at: one(F.stutter.at) }, bubble: { bars: one(F.bubble.bars) } };
}

export function budget(g, sec) {
  const S = settings(g), e = clamp(sec.energy ?? 0.5, 0, 1);
  const scale = clamp(S.energy_low + (S.energy_high - S.energy_low) * e, 0, 1);
  const row = S.sections?.[sec.name] ?? S.sections?.default ?? 1;
  const per16 = Math.max(0, S.per_16_bars * clamp(S.rate, 0, 2) * scale * clamp(row, 0, 1));
  const phrase = Math.max(1, Math.round(S.phrase_bars)), bars = sec.bars | 0;
  return { per16, count: Math.floor((bars / 16) * per16 + 1e-9), gap: per16 > 0 ? Math.max(1, Math.ceil(16 / (phrase * per16) - 1e-9)) : Infinity, phrase };
}

export function sweepAt(entry, bar, secBars) {
  const [a, z, ...gestures] = entry, base = a + (z - a) * clamp(bar / Math.max(1, secBars), 0, 1);
  let v = base;
  for (const s of gestures) if (isObj(s) && bar >= s.at && bar < s.at + s.bars) v = base + (s.to - base) * Math.pow((bar - s.at) / s.bars, s.curve ?? 1);
  return v;
}

export function shape(part, bar, secBars) {
  const out = {};
  for (const k in part?.sweeps ?? {}) out[k] = sweepAt(part.sweeps[k], bar, secBars);
  return out;
}

export function psy(g, sec, R, dr, bs, parts) {
  const S0 = settings(g), FG = figures(g, S0, sec), S = FG ? merge(merge(S0, Object.fromEntries(KINDS.map((k) => [k, { weight: (S0[k]?.weight ?? 0) * FG.w[k] }]))), { filter: { bars: FG.filter.bars, close_to: FG.filter.close_to, open_to: FG.filter.open_to, curve: FG.filter.curve, close_odds: FG.filter.close_odds }, throw: FG.throw, bubble: { bars: FG.bubble.bars } }) : S0, B = budget(g, sec), n = g.steps || 16, bars = sec.bars | 0, P = B.phrase, K = Math.floor(bars / P), events = [];
  const skip = Math.max(1, Math.round(S.skip_phrases)), cands = K - skip;
  if (!(B.per16 > 0)) return events;
  const tracks = dr?.tracks ?? {}, list = parts ?? [], limits = g.melody?.limits ?? {}, jobs = g.melody?.jobs ?? {};
  const fit = (k, v) => { const l = limits[k]; return r4(Array.isArray(l) ? clamp(v, l[0], l[1]) : v); };
  const throwTok = S.throw.token || g.rhythm?.throw_token || "D";

  if (S.own_throws) for (const rows of Object.values(tracks)) for (let b = 0; b < rows.length; b++) {
    if (typeof rows[b] === "string" && /[Dd]/.test(rows[b])) rows[b] = rows[b].split(" ").map((t) => (t === "D" || t === throwTok ? "X" : t === "d" ? "x" : t)).join(" ");
  }

  const toks = new Map();
  const tokensOf = (p) => { if (!toks.has(p)) toks.set(p, (p.pattern ?? "").trim().split(/\s+/)); return toks.get(p); };
  const count = (p, from, to, test) => { const t = tokensOf(p); let c = 0; for (let i = from * n; i < Math.min(t.length, to * n); i++) if (test(t[i])) c++; return c; };
  const isMotion = (p) => (S.bubble.ids ?? []).includes(p.id) || (S.bubble.jobs ?? []).includes(jobs[p.id]?.job);
  const motion = list.filter((p) => p.pattern && isMotion(p) && count(p, 0, bars, onset) > 0);
  const others = list.filter((p) => p.pattern && !isMotion(p) && count(p, 0, bars, onset) > 0);
  const gated = S.bubble.weight > 0 && S.bubble.gate && others.length ? motion : [];
  const hook = others.find((p) => (S.bubble.hook_jobs ?? []).includes(jobs[p.id]?.job)) ?? others.find((p) => p.id !== "bed") ?? null;
  const windows = new Map(gated.map((p) => [p, []]));
  const valueAt = (p, k, bar) => (Array.isArray(p.sweeps?.[k]) ? sweepAt(p.sweeps[k], bar, bars) : p.patch?.[k]);
  const gesture = (p, k, at, len, to, curve) => {
    const v = p.patch[k];
    if (!p.sweeps) p.sweeps = {};
    if (!Array.isArray(p.sweeps[k])) p.sweeps[k] = [v, v];
    p.sweeps[k].push({ at, bars: len, to, curve });
  };
  const pick = (r, pool) => (pool.length ? pool[Math.min(pool.length - 1, Math.floor(r() * pool.length))] : null);
  const allowed = (ids, id) => !ids?.length || ids.includes(id);

  const make = {
    throw(k, r, last) {
      const bar = k * P + (S.throw.at === "mid" ? Math.floor(P / 2) - 1 : P - 1);
      if (bar + 1 >= bars) return null;
      const pool = [];
      for (const id of S.throw.lanes ?? []) {
        const rows = tracks[id];
        if (!rows || id === last || typeof rows[bar] !== "string" || typeof rows[bar + 1] !== "string") continue;
        const t = rows[bar].split(" ");
        let step = -1;
        for (let s = Math.max(0, Math.round(S.throw.from_step)); s < n; s++) if (t[s] === "X" || t[s] === "x") step = s;
        if (step >= 0) pool.push({ id, rows, t, step });
      }
      const c = pick(r, pool);
      if (!c) return null;
      const quiet = c.rows.ring ? "_" : ".";
      c.t[c.step] = throwTok;
      if (S.throw.clear_after) for (let s = c.step + 1; s < n; s++) c.t[s] = quiet;
      c.rows[bar] = c.t.join(" ");
      const nx = c.rows[bar + 1].split(" ");
      for (let s = 0; s < Math.min(n, Math.round(S.throw.catch_steps)); s++) nx[s] = quiet;
      c.rows[bar + 1] = nx.join(" ");
      return { kind: "throw", bar, bars: 2, target: c.id, step: c.step, catch: Math.round(S.throw.catch_steps) };
    },
    filter(k, r, last) {
      const len = clamp(Math.round(S.filter.bars), 1, P), fa = FG?.filter.at ?? "end", at = k * P + (fa === "start" ? 0 : fa === "mid" ? Math.max(0, Math.floor(P / 2) - len) : P - len), key = S.filter.param;
      const pool = list.filter((p) => p.pattern && p.id !== last && !gated.includes(p) && allowed(S.filter.parts, p.id) && typeof p.patch?.[key] === "number" && count(p, at, at + len, sounds) > 0);
      const p = pick(r, pool);
      if (!p) return null;
      const cur = valueAt(p, key, at), closes = r() < S.filter.close_odds;
      let to = fit(key, cur * (closes ? S.filter.close_to : S.filter.open_to)), dir = closes ? "close" : "open";
      if (Math.abs(to - cur) < cur * S.filter.min_move) { to = fit(key, cur * (closes ? S.filter.open_to : S.filter.close_to)); dir = closes ? "open" : "close"; }
      if (Math.abs(to - cur) < cur * S.filter.min_move) return null;
      gesture(p, key, at, len, to, S.filter.curve);
      return { kind: "filter", bar: at, bars: len, target: p.id, dir, to };
    },
    bubble(k, r, last) {
      const p = pick(r, gated.filter((x) => x.id !== last));
      if (!p) return null;
      const span = S.bubble.bars ?? [1, 2], lo = clamp(Math.round(span[0] ?? 1), 1, P), hi = clamp(Math.round(span[1] ?? lo), lo, P);
      const want = lo + Math.min(hi - lo, Math.floor(r() * (hi - lo + 1)));
      for (let len = want; len >= lo; len--) {
        const opts = [];
        for (let s = k * P; s + len <= k * P + P; s++) {
          if (count(p, s, s + len, onset) < 1) continue;
          opts.push([s, hook ? count(hook, s, s + len, onset) : 0]);
        }
        const lowest = Math.min(...opts.map((o) => o[1])), near = opts.filter((o) => o[1] <= lowest + 1), o = near.length ? near[Math.floor(r() * near.length)] : null, best = o ? o[0] : -1, cost = o ? o[1] : Infinity;
        if (best >= 0) { windows.get(p).push([best, best + len]); return { kind: "bubble", bar: best, bars: len, target: p.id, over: hook?.id ?? null, hook_onsets: cost }; }
      }
      return null;
    },
    swell(k, r, last) {
      if (k !== K - 1 || K * P !== bars) return null;
      const len = clamp(Math.round(S.swell.bars), 1, P), at = bars - len, hear = Math.max(len, Math.round(S.swell.listen_bars));
      const pool = list.filter((p) => p.pattern && p.id !== last && !gated.includes(p) && allowed(S.swell.parts, p.id) && typeof p.patch?.delay_fb === "number" && typeof p.patch?.delay_wet === "number" && count(p, bars - hear, bars, sounds) > 0);
      const p = pick(r, pool);
      if (!p) return null;
      const fb = valueAt(p, "delay_fb", at), wet = valueAt(p, "delay_wet", at), fbTo = fit("delay_fb", Math.max(fb, S.swell.fb_to)), wetTo = fit("delay_wet", wet + S.swell.wet_add);
      if (!(fbTo > fb) && !(wetTo > wet)) return null;
      if (fbTo > fb) gesture(p, "delay_fb", at, len, fbTo, S.swell.curve);
      if (wetTo > wet) gesture(p, "delay_wet", at, len, wetTo, S.swell.curve);
      return { kind: "swell", bar: at, bars: len, target: p.id };
    },
    // mrmustard 11-27 gesture audit: brief "contrast gating (space collapse)": every tail muted for one bar before the next phrase lands
    gate(k, r, last) {
      if (k >= K - 1) return null;
      const at = k * P + (FG?.gate.at === "mid" ? Math.floor(P / 2) - 1 : P - 1), hit = list.filter((p) => p.pattern && typeof p.patch?.delay_wet === "number" && valueAt(p, "delay_wet", at) > 0.02 && count(p, at, at + 1, sounds) > 0);
      if (!hit.length) return null;
      for (const p of hit) { gesture(p, "delay_wet", at, 1, 0, 0); if (typeof p.patch?.delay_fb === "number") gesture(p, "delay_fb", at, 1, 0, 0); }
      return { kind: "gate", bar: at, bars: 1, target: hit.map((p) => p.id).join(",") };
    },
    // mrmustard 11-27 gesture audit: brief "granular buffer stutters / micro-fills on the final beats of 8- and 16-bar phrases": a part's last note retriggers on each 16th of the bar's last beat, softening as it goes
    stutter(k, r, last) {
      const ns = FG?.stutter.steps ?? 4, ev = FG?.stutter.every ?? 1, ok = (b) => list.filter((p) => p.pattern && p.id !== last && p.id !== "bed" && !gated.includes(p) && count(p, b, b + 1, onset) > 0);
      let lb = k * P + (FG?.stutter.at === "mid" ? Math.floor(P / 2) - 1 : P - 1);
      if (lb >= bars) return null;
      if (!ok(lb).length && lb > k * P) lb--;
      const pool = ok(lb);
      const p = pick(r, pool);
      if (!p) return null;
      const t = tokensOf(p), b0 = lb * n;
      let src = null; for (let i = b0; i < b0 + n - ns; i++) if (onset(t[i])) src = t[i];
      if (!src) return null;
      const note = src.replace(/[!~?]/g, "");
      for (let i = b0 + n - ns; i < b0 + n; i++) t[i] = (i - (b0 + n - ns)) % ev === 0 ? note + "?" : ".";
      p.pattern = t.join(" ");
      return { kind: "stutter", bar: lb, bars: 1, target: p.id, steps: ns, every: ev };
    },
    hole(k, r, last) {
      if (k >= K - 1) return null;
      const from = k * P, pool = [];
      for (const id of S.hole.lanes ?? []) {
        const rows = tracks[id];
        if (!rows || id === last) continue;
        let hits = 0, back = 0;
        for (let b = from; b < from + P; b++) hits += (rows[b] ?? "").split(" ").filter(onset).length;
        for (let b = from + P; b < Math.min(bars, from + 2 * P); b++) back += (rows[b] ?? "").split(" ").filter(onset).length;
        if (hits >= S.hole.min_hits && (back > 0 || rows.ring)) pool.push({ id, rows });
      }
      const c = pick(r, pool);
      if (!c) return null;
      // mrmustard 11-27 gesture audit: the brief's phantom beat is a 2-beat drop on the phrase's last bar, not a whole phrase muted
      const lb = from + P - 1, q = c.rows.ring ? "_" : ".";
      if (typeof c.rows[lb] !== "string") return null;
      const hb = FG?.hole.beats ?? 2, hf = FG?.hole.from === "first" ? 0 : FG?.hole.from === "two" ? n / 4 : n - hb * n / 4;
      c.rows[lb] = c.rows[lb].split(" ").map((t, i) => (i >= hf && i < hf + hb * n / 4 ? q : t)).join(" ");
      return { kind: "hole", bar: lb, bars: 1, target: c.id, beats: hb, from: FG?.hole.from ?? "last" };
    },
  };

  const want = Math.min(B.count, cands > 0 ? 1 + Math.floor((cands - 1) / B.gap) : 0);
  if (want > 0) {
    const place = R("psy", "place");
    let slack = cands - 1 - (want - 1) * B.gap, k = skip, lastKind = null, lastTarget = null;
    for (let i = 0; i < want && k < K; i++) {
      const lead = Math.min(slack, Math.floor(place() * (slack + 1)));
      k += lead; slack -= lead;
      let ev = null;
      for (; k < K && !ev; ) {
        const r = R("psy", k), bag = KINDS.filter((kind) => (S[kind]?.weight ?? 0) > 0 && (S.repeat_kind || kind !== lastKind)).map((kind) => ({ kind, w: S[kind].weight * (kind === "swell" && k === K - 1 ? S.swell.final_bias : 1) }));
        while (bag.length && !ev) {
          let x = r() * bag.reduce((t, c) => t + c.w, 0), j = bag.length - 1;
          for (let q = 0; q < bag.length; q++) if ((x -= bag[q].w) < 0) { j = q; break; }
          const [c] = bag.splice(j, 1);
          ev = make[c.kind](k, r, lastTarget);
        }
        if (!ev) { if (slack > 0) { slack--; k++; } else break; }
      }
      if (!ev) break;
      events.push(ev); lastKind = ev.kind; lastTarget = ev.target;
      k += B.gap;
    }
  }

  for (const [p, wins] of windows) {
    const t = tokensOf(p), out = Array(t.length).fill(".");
    for (const [a, z] of wins) {
      let live = false;
      for (let i = a * n; i < Math.min(t.length, z * n); i++) { if (onset(t[i])) live = true; out[i] = t[i] === "-" && !live ? "." : t[i]; }
    }
    p.pattern = out.join(" ");
  }
  return events;
}
