const W = new URL("../../", import.meta.url), fs = await import("fs");
const plan = await import(new URL("scripts/live/gen/plan.js", W)), g = await import(new URL("scripts/live/gen/index.js", W));
const C = await import("./capscan.mjs"), G0 = plan.resolve(JSON.parse(fs.readFileSync(new URL("scripts/lib/data/guide.json", W), "utf8")), {});
const from = +(process.argv[2] || 3700), to = +(process.argv[3] || 4000), V = process.env.V, note = (t) => /^[a-g]/.test(t ?? "");
const M = {}, cyc = new Set();
for (const r of C.walk(to).filter((r) => r.idx >= from && ["groove", "peak"].includes(r.name))) {
  const sec = g.plan(G0, r.idx, r.bar0), out = g.section(sec), J = sec.g.melody?.jobs ?? {}, hid = sec.g.melody?.lead_id, aid = Object.keys(J).find((k) => J[k]?.job === "answer"), n = sec.g.steps || 16; cyc.add(sec.cycle);
  const P = (id) => (out.parts ?? []).find((p) => p.id === id && !p.triplet)?.pattern?.trim().split(/\s+/) ?? [], H = P(hid), A = P(aid), AB = new Set(out.arrange?.answer_bars ?? []), two = H.some(note) && (A.some(note) || AB.size > 0), inHook = !A.some(note) && AB.size > 0;
  const m = (M[r.mood + " " + r.name] ??= { secs: 0, two: 0, inHook: 0, trading: 0, hookOnly: 0, ansOnly: 0, none: 0, on: 0, ov: 0, runs: [], sw: 0, tr: 0, ph: 0 }); m.secs++;
  if (inHook) m.inHook++; if (!two) { if (H.some(note)) m.hookOnly++; else if (A.some(note)) m.ansOnly++; else m.none++; if (V) console.log(r.idx, r.mood, r.name, "one", (out.parts ?? []).map((p) => p.id).join(",")); continue; }
  m.two++; let on = 0, ov = 0; for (let i = 0; i < Math.max(H.length, A.length); i++) { const h = note(H[i]) && !AB.has(Math.floor(i / n)), a = note(A[i]) || (note(H[i]) && AB.has(Math.floor(i / n))); if (h || a) on++; if (h && a) ov++; } m.on += on; m.ov += ov;
  const seq = []; for (let b = 0; b < r.bars; b++) { const a0 = AB.has(b), h = !a0 && H.slice(b * n, b * n + n).some(note), a = a0 || A.slice(b * n, b * n + n).some(note); seq.push(h && a ? "B" : h ? "h" : a ? "a" : "."); }
  const sp = seq.filter((x) => x !== "."), runs = []; let k = 0; for (let i = 0; i < sp.length; i++) { k++; if (i === sp.length - 1 || sp[i + 1] !== sp[i]) { runs.push(k); k = 0; } }
  m.runs.push(...runs); m.sw += runs.length - 1; m.tr += runs.length > 2 && ov / on < 0.15 ? 1 : 0; const core = runs.slice(1, -1); m.ph += runs.length > 2 && ov / on < 0.15 && core.filter((x) => x === 2 || x === 4).length >= 0.8 * core.length ? 1 : 0;
  if (V) console.log(r.idx, r.mood, r.name, "two", seq.join(""), "ov", (ov / on).toFixed(3));
}
const md = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : null; };
let all = { secs: 0, trading: 0, ph: 0, on: 0, ov: 0 };
for (const [k, m] of Object.entries(M)) { all.secs += m.secs; all.trading += m.tr; all.ph += m.ph; all.on += m.on; all.ov += m.ov;
  console.log(k, JSON.stringify({ secs: m.secs, phrasesTwo: m.two, ownVoice: m.two - m.inHook, tradingSecs: m.tr, phraseTradeSecs: m.ph, answerInHook: m.inHook, hookOnly: m.hookOnly, ansOnly: m.ansOnly, none: m.none, onsetOverlap: +(m.ov / Math.max(1, m.on)).toFixed(3), runMedianBars: md(m.runs), runs2or4: +(m.runs.filter((x) => x === 2 || x === 4).length / Math.max(1, m.runs.length)).toFixed(2), switchesPerSec: +(m.sw / Math.max(1, m.two)).toFixed(1) })); }
console.log("ALL", JSON.stringify({ cycles: cyc.size, secs: all.secs, tradingShare: +(all.trading / all.secs).toFixed(2), phraseTradeShare: +(all.ph / all.secs).toFixed(2), onsetOverlap: +(all.ov / Math.max(1, all.on)).toFixed(3) }));
