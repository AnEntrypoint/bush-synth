import fs from "fs";
const W = new URL("../../", import.meta.url);
const C = await import("./capscan.mjs"), M = await import("./mkcap.mjs");
const plan = await import(new URL("scripts/live/gen/plan.js", W)), G = await import(new URL("scripts/live/gen/index.js", W)), D = await import(new URL("scripts/live/gen/defaults.js", W));
const guide = JSON.parse(fs.readFileSync(new URL("scripts/lib/data/guide.json", W), "utf8"));
const FROM = +(process.argv[2] || 3880), TO = +(process.argv[3] || 4000), S = D.RHYTHM.shadow ?? {}, HAND = S.voices ?? [], OFF = { now: { rhythm: { shadow: { on: 0 } } } };
const rows = C.walk(TO).filter((r) => r.idx >= FROM), med = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.floor((s.length - 1) / 2)] : null; };
const note = (t) => /^[a-g]/.test(t ?? "."), hit = (t) => t && t !== "." && t !== "_", r3 = (v) => (v == null ? null : Math.round(v * 1e3) / 1e3);
const click = (cap) => { const k = cap?.kit?.hits?.kick; const p = k?.X?.[0]?.p ?? Object.values(k ?? {})[0]?.[0]?.p; return p?.click ?? null; };
const fullRuns = (cap) => { let bars = 0, full = 0; for (const [id, tr] of Object.entries(cap?.kit?.A?.tracks ?? {})) { if (id === "kick") continue; for (const row of tr) { const t = row.split(" "); bars++; if (t.length >= 16 && t.every(hit)) full++; } } return [bars, full]; };
const hard = (cap) => { let steps = 0, run = 0; for (const [id, tr] of Object.entries(cap?.kit?.A?.tracks ?? {})) { if (id === "kick") continue; for (const row of tr) { const t = row.split(" "); steps += t.length; for (let i = 0; i < t.length; i++) if (hit(t[i]) && (hit(t[i - 1]) || hit(t[i + 1])) && (hit(t[i - 2]) && hit(t[i - 1]) || hit(t[i - 1]) && hit(t[i + 1]) || hit(t[i + 1]) && hit(t[i + 2]))) run++; } } return [steps, run]; };
let throws = 0, ran = 0, touched = 0, enabled = 0, withHand = 0, onsets = 0, onsetsHand = 0, doubled = 0, rolls = 0, rollHits = 0, rollOnBass = 0, stray = 0, gained = 0, barsT = 0, clickMoved = 0, maxClick = 0;
const used = [], clickA = [], clickB = [], fa = [0, 0], fb = [0, 0], ha = [0, 0], hb = [0, 0], byStyle = {};
for (const r of rows) {
  let a, b, out;
  try { a = M.capFor(r.idx, r.bar0, OFF).cap; b = M.capFor(r.idx, r.bar0).cap; out = G.section(G.plan(plan.resolve(guide, {}), r.idx, r.bar0)); ran++; } catch (e) { throws++; continue; }
  const ta = a?.kit?.A?.tracks ?? {}, tb = b?.kit?.A?.tracks ?? {};
  for (const id of Object.keys(tb)) if (!ta[id]) gained++;
  { const x = fullRuns(a), y = fullRuns(b); fa[0] += x[0]; fa[1] += x[1]; fb[0] += y[0]; fb[1] += y[1]; const p = hard(a), q = hard(b); ha[0] += p[0]; ha[1] += p[1]; hb[0] += q[0]; hb[1] += q[1]; }
  const ca = click(a), cb = click(b); if (ca != null && cb != null) { clickA.push(ca); clickB.push(cb); if (ca !== cb) clickMoved++; maxClick = Math.max(maxClick, Math.abs(cb / ca - 1)); }
  const on = (S.sections ?? []).includes(r.name) && (S.styles ?? []).includes(r.style); if (!on) { if (JSON.stringify(ta) !== JSON.stringify(tb)) stray++; continue; }
  enabled++; const BT = (b?.bass?.pattern ?? "").trim().split(/\s+/), hands = HAND.filter((id) => ta[id]); let secOn = 0;
  for (let i = 0; i < BT.length; i++) if (note(BT[i])) secOn++;
  onsets += secOn; if (hands.length) { withHand++; onsetsHand += secOn; }
  const rollSet = new Set(); for (const [id, bar, steps] of out.shadow?.roll_at ?? []) for (const s of steps) rollSet.add(id + ":" + bar + ":" + s);
  const ids = new Set(); let diff = 0;
  for (const id of Object.keys(tb)) { const A = ta[id] ?? [], B = tb[id]; for (let bar = 0; bar < B.length; bar++) { if (A[bar] === B[bar]) continue; const x = (A[bar] ?? "").split(" "), y = B[bar].split(" ");
    for (let s = 0; s < y.length; s++) { if (x[s] === y[s]) continue; diff++; if (hit(x[s]) || !hit(y[s]) || !HAND.includes(id)) { stray++; continue; } ids.add(id);
      if (rollSet.has(id + ":" + bar + ":" + s)) { rollHits++; if (note(BT[bar * 16 + s])) rollOnBass++; } else if (note(BT[bar * 16 + s])) doubled++; else stray++; } } }
  if (diff) { touched++; used.push(ids.size); barsT += r.bars; rolls += (out.shadow?.roll_at ?? []).length; (byStyle[r.style] ??= [0, 0])[0]++; } else (byStyle[r.style] ??= [0, 0])[1]++;
}
console.log(JSON.stringify({ range: [FROM, TO], sections: rows.length, ran, throws, enabled_sections: enabled, enabled_with_hand_drum: withHand, sections_touched: touched, touched_vs_untouched_by_style: byStyle,
  bass_onsets_doubled_share: r3(onsets ? doubled / onsets : 0), doubled_share_where_hand_drum_present: r3(onsetsHand ? doubled / onsetsHand : 0), distinct_drum_tracks_per_section_median: med(used),
  rolls_per_8_bars: r3(barsT ? rolls / (barsT / 8) : 0), rolls, roll_hits: rollHits, roll_hits_on_bass_onset_share: rollHits ? r3(rollOnBass / rollHits) : 0, stray_changes: stray, sections_gaining_a_track: gained,
  full_16th_bar_share: { before: r3(fa[1] / Math.max(1, fa[0])), after: r3(fb[1] / Math.max(1, fb[0])) }, steps_in_3plus_16th_runs_share: { before: r3(ha[1] / Math.max(1, ha[0])), after: r3(hb[1] / Math.max(1, hb[0])) },
  kick_click_median: { before: med(clickA), after: med(clickB) }, kick_click_sections_moved: clickMoved, kick_click_max_change: r3(maxClick) }));
