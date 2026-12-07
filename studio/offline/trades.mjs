const C = await import("./capscan.mjs");
const W = new URL("../../", import.meta.url), plan = await import(new URL("scripts/live/gen/plan.js", W)), g = await import(new URL("scripts/live/gen/index.js", W));
const fs = await import("fs"), guide = JSON.parse(fs.readFileSync(new URL("scripts/lib/data/guide.json", W), "utf8")), G0 = plan.resolve(guide, {});
const from = +(process.argv[2] || 3880), to = +(process.argv[3] || 4000), LEAD = ["lock", "groove", "peak"];
const M = {};
for (const r of C.walk(to).filter((r) => r.idx >= from && LEAD.includes(r.name))) {
  const sec = g.plan(G0, r.idx, r.bar0), out = g.section(sec), J = sec.g.melody?.jobs ?? {}, hid = sec.g.melody?.lead_id, aid = Object.keys(J).find((k) => J[k]?.job === "answer");
  const n = sec.g.steps || 16, note = (t) => /^[a-g]/.test(t ?? ""), P = (id) => (out.parts ?? []).find((p) => p.id === id)?.pattern?.trim().split(/\s+/) ?? [];
  const H = P(hid), A = P(aid), AB = new Set(out.arrange?.answer_bars ?? []), seq = [];
  for (let b = 0; b < r.bars; b++) { const h = H.slice(b * n, b * n + n).some(note), a = A.slice(b * n, b * n + n).some(note);
    const who = AB.has(b) ? "a" : h && a ? "both" : h ? "h" : a ? "a" : null; if (who) seq.push(who); }
  if (process.env.V && 0) console.log(r.idx, r.mood, r.name, r.bars, (out.parts ?? []).map((p) => p.id).join(","), "AB" + AB.size, seq.map((x) => x === "both" ? "B" : x).join(""));
  let tr = 0; for (let i = 1; i < seq.length; i++) if (seq[i] !== seq[i - 1] && seq[i] !== "both" && seq[i - 1] !== "both") tr++;
  const m = (M[r.mood] ??= { secs: 0, bars: 0, hook: 0, ans: 0, both: 0, trades: 0, ansSecs: 0 }); m.secs++; m.bars += r.bars; m.hook += seq.filter((x) => x === "h").length; m.ans += seq.filter((x) => x === "a").length; m.both += seq.filter((x) => x === "both").length; m.trades += tr; if (seq.includes("a")) m.ansSecs++;
}
for (const [k, m] of Object.entries(M)) console.log(k, JSON.stringify({ ...m, tradesPer16: +(m.trades / m.bars * 16).toFixed(2), ansShare: +(m.ans / Math.max(1, m.hook + m.ans + m.both)).toFixed(2) }));
