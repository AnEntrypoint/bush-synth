import fs from "fs";
const W = new URL("../../", import.meta.url);
const plan = await import(new URL("scripts/live/gen/plan.js", W)), g = await import(new URL("scripts/live/gen/index.js", W));
const G0 = plan.resolve(JSON.parse(fs.readFileSync(new URL("scripts/lib/data/guide.json", W), "utf8")), {});
const N = +(process.argv[2] || 60), I0 = +(process.argv[3] || 0), HAND = /^(conga|bongo|merk|djembe|tabla)/, DRV = ["lock", "groove", "peak"], GP = ["groove", "peak"];
const hit = (t) => !!t && /[xXoDdgO]/.test(t), at = (row, s) => { const t = row.split(" "), n = t.length; const out = new Set(); t.forEach((x, i) => { if (hit(x)) out.add(Math.floor(i * 16 / n)); }); return out.has(s); };
const steps = (row) => { const t = row.split(" "), n = t.length, o = []; t.forEach((x, i) => { if (hit(x)) o.push(i * 16 / n); }); return o; };
const R = { secs: 0, cycles: new Set(), ids: {}, trk: {}, hand: 0, handGP: 0, bassOn: 0, dbl: 0, turnSlots: 0, turnDrop: 0, turnFill: 0, handBarOn: 0, secOn: 0, secDbl: 0, hOn: 0, hOff: 0, handBarDbl: 0, turnHit: 0, rollSlots: 0, rollHit: 0, rollStray: 0, snBars: 0, drvBars: 0 };
let bar0 = 0;
for (let i = 0; i < I0 + N; i++) { const s = g.plan(G0, i, bar0); bar0 += s.bars; if (i < I0) continue; const o = g.section(s); R.secs++; R.cycles.add(s.cycle);
  const T = o.tracks ?? {}, bars = s.bars, key = s.cycle + ":" + s.mood; for (const id in T) R.ids[id] = 1;
  const tk = (R.trk[key] ??= { mood: s.mood, drv: 0, fof: 0, fofX: 0 });
  for (const id in T) if (HAND.test(id)) for (const row of T[id]) if (row) { const n = steps(row).length; R.hand += n; if (GP.includes(s.name)) R.handGP += n; }
  if (!DRV.includes(s.name)) continue;
  const K = T.kick ?? [], SN = T.snare ?? [];
  for (let b = 0; b < bars; b++) { const row = K[b] ?? ""; const f = [0, 4, 8, 12].every((q) => at(row, q)); tk.drv++; R.drvBars++; if (f) tk.fof++; if (f || b % 8 === 7) tk.fofX++; if (SN[b] && steps(SN[b]).length) R.snBars++; }
  if (!GP.includes(s.name)) continue;
  const BT = (o.bass?.pattern ?? "").trim().split(/\s+/), hands = Object.keys(T).filter((id) => HAND.test(id) && T[id].some((row) => row && steps(row).length));
  if (BT.length > 1) for (let b = 0; b < bars; b++) for (let q = 0; q < 16; q++) { const x = BT[(b * 16 + q) % BT.length]; if (!/^[a-g]/.test(x)) continue; R.bassOn++; const hb = hands.some((id) => T[id][b] && steps(T[id][b]).length), d = hands.some((id) => T[id][b] && at(T[id][b], q)); if (d) R.dbl++; if (hb) { R.handBarOn++; if (d) R.handBarDbl++; } if (hands.length) { R.secOn++; if (d) R.secDbl++; } }
  if (BT.length > 1) for (const id of hands) T[id].forEach((row, b) => { if (row) for (const q of steps(row)) /^[a-g]/.test(BT[(b * 16 + Math.round(q)) % BT.length]) ? R.hOn++ : R.hOff++; });
  const body = (b) => [...Object.keys(T)].map((id) => T[id][b] ?? "").join("|");
  for (let b = 7; b < bars; b += 8) { R.turnSlots++; const kd = K[b] && ![0, 4, 8, 12].every((q) => at(K[b], q)), sn = SN[b] ? steps(SN[b]).length : 0, snPrev = SN[b - 1] ? steps(SN[b - 1]).length : 0; if (kd) R.turnDrop++; else if (sn > snPrev) R.turnFill++; if (kd || sn > snPrev) R.turnHit++; }
  const roll = (row) => row && steps(row).filter((q) => q >= 10).length >= 3;
  for (let b = 0; b < bars; b++) { const r = roll(SN[b]); if (b % 16 === 15) { R.rollSlots++; if (r) R.rollHit++; } else if (r) R.rollStray++; }
}
const tr = Object.values(R.trk), full = tr.filter((t) => t.drv && t.fof === t.drv).length, fullX = tr.filter((t) => t.drv && t.fofX === t.drv).length, pc = (a, b) => b ? +(100 * a / b).toFixed(1) : null;
console.log(JSON.stringify({ sections: R.secs, cycles: R.cycles.size, tracks: tr.length, fof_tracks_all_bars_pct: pc(full, tr.length), fof_tracks_bar8_exempt_pct: pc(fullX, tr.length), fof_bars_pct: pc(tr.reduce((a, t) => a + t.fof, 0), R.drvBars), snare_bars_pct: pc(R.snBars, R.drvBars),
  hand_hits_all: R.hand, hand_hits_gp: R.handGP, gp_bass_onsets: R.bassOn, doubled_pct: pc(R.dbl, R.bassOn), doubled_in_hand_sections_pct: pc(R.secDbl, R.secOn), hand_on_bass: R.hOn, hand_off_bass: R.hOff, doubled_in_hand_bars_pct: pc(R.handBarDbl, R.handBarOn), turn8_pct: pc(R.turnHit, R.turnSlots), turn8_drop: R.turnDrop, turn8_fill: R.turnFill, turn8_slots: R.turnSlots, roll16_pct: pc(R.rollHit, R.rollSlots), roll16_slots: R.rollSlots, rolls_off_phrase_end: R.rollStray, moods: [...new Set(tr.map((t) => t.mood))].map((m) => { const q = tr.filter((t) => t.mood === m); return m + ":" + q.filter((t) => t.drv && t.fof === t.drv).length + "/" + q.length; }).join(" ") }));
