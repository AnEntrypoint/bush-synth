import fs from "fs";
import { execFile } from "child_process";
const REST = new Set([".", "-", "_", ""]);
const one = async (capA, capB, boot) => {
  process.env.RACK ??= "next";
  const H = await import("./harness.mjs");
  const S = JSON.parse(fs.readFileSync(capA)), S2 = capB && capB !== "-" ? JSON.parse(fs.readFileSync(capB)) : null;
  const barMs = 240000 / S.kit.bpm, bars = S.kit.A.bars, org = S.kit.A.origin;
  H.setRoom0(org - 500);
  const A = H.startRack(S, "A");
  const perBar = [], lanesBar = [], resets = [], sheds = new Set(), msgHits = new Set(); let prev = {}, prevSum = 0, wrapped = null, swapped = 0, quietFrom = null, worstQuiet = 0, worstAt = 0, lastOnAt = 0, voicesSeen = new Set();
  const total = bars + (S2 ? Math.min(16, S2.kit.A.bars) : 0);
  const wrap = () => { const p = A.node?.proc; if (!p || wrapped === p) return; wrapped = p; const g = p.process.bind(p);
    if (boot) p.boot = +boot;
    const f = A.node.port.onmessage; const pm = p.port.postMessage.bind(p.port); p.port.postMessage = (m) => { if (m.type === "load") for (const s of m.shed || []) sheds.add(s); if (m.unit === "kit" && m.type === "level") msgHits.add(String(m.hits)); return pm(m); };
    p.process = (i, o, x) => { const r = g(i, o, x); const t = H.now() - 500, bar = Math.floor(t / barMs); const oc = p.kit?.oc || {}; let sum = 0;
      for (const id in oc) { const n = oc[id].n; voicesSeen.add(id); if (prev[id] != null && n < prev[id]) resets.push({ bar, id, from: prev[id], to: n }); if (bar >= 0 && bar < total && n > (prev[id] ?? 0)) { (lanesBar[bar] ??= {})[id] = ((lanesBar[bar] ??= {})[id] || 0) + n - (prev[id] ?? 0); perBar[bar] = (perBar[bar] || 0) + n - (prev[id] ?? 0); } prev[id] = n; sum += n; }
      for (const id in prev) if (!(id in oc)) { resets.push({ bar, id, gone: true }); delete prev[id]; }
      if (sum !== prevSum) { prevSum = sum; lastOnAt = t; } else if (t > 0 && t < total * barMs && t - lastOnAt > worstQuiet) { worstQuiet = t - lastOnAt; worstAt = lastOnAt; }
      if (S2 && !swapped && t > (bars - 4) * barMs) { swapped = 1; const P = JSON.parse(JSON.stringify(S)); P.kit.B = { ...S2.kit.A, origin: org + bars * barMs }; A.api.update(P, false); }
      if (S2 && swapped === 1 && t > bars * barMs) { swapped = 2; const P = JSON.parse(JSON.stringify(S2)); P.kit.A = { ...S2.kit.A, origin: org + bars * barMs }; if (P.kit.B) P.kit.B = { ...P.kit.B, origin: P.kit.A.origin + P.kit.A.bars * 240000 / P.kit.bpm }; for (const q of [P.bass, ...(P.parts || [])]) if (q && q.origin != null) q.origin += P.kit.A.origin - S2.kit.A.origin; A.api.update(P, false); }
      return r; }; };
  const t0 = performance.now();
  await H.run(total * barMs / 1000 + 0.6, wrap); wrap();
  const score = []; const sc = (T, off) => { for (const id in T) T[id].forEach((bar, b) => { if (off + b >= total) return; const n = bar.split(" ").filter((x) => !REST.has(x)).length; score[off + b] = (score[off + b] || 0) + n; }); };
  for (let b = 0; b < total; b++) score[b] = 0; sc(S.kit.A.tracks, 0); if (S2) sc(S2.kit.A.tracks, bars);
  for (let b = 0; b < total; b++) perBar[b] ||= 0;
  const emptyScore = [], lost = [], zeroRun = []; let run = 0, runMax = 0, runAt = 0;
  for (let b = 0; b < total; b++) { if (!score[b]) emptyScore.push(b); if (score[b] && !perBar[b]) lost.push(b); if (!perBar[b]) { run++; if (run > runMax) { runMax = run; runAt = b - run + 1; } } else run = 0; }
  const st = (a) => a.reduce((x, y) => x + y, 0);
  console.log(JSON.stringify({ cap: capA.split("/").pop(), next: S2 ? capB.split("/").pop() : null, boot: +boot || 0, bpm: S.kit.bpm, bars: total, swapAtBar: S2 ? bars : null, lanes: [...voicesSeen], scoreHits: st(score), counted: st(perBar), ratio: +(st(perBar) / Math.max(1, st(score))).toFixed(3), scoreEmptyBars: emptyScore, barsScoredButZeroCounted: lost, longestZeroCountBars: runMax, longestZeroCountAtBar: runMax ? runAt : null, longestQuietMs: Math.round(worstQuiet), longestQuietAtBar: +(worstAt / barMs).toFixed(2), counterResets: resets.slice(0, 8), shed: [...sheds], kitMsgHitsValues: [...msgHits], minBar: Math.min(...perBar), minScoreBar: Math.min(...score), swapBars: S2 ? [bars - 2, bars - 1, bars, bars + 1].map((b) => ({ b, score: score[b], counted: perBar[b] })) : null, renderS: +((performance.now() - t0) / 1000).toFixed(1), logs: H.logs.slice(0, 4) }));
};
if (process.argv[2] === "--one") { await one(process.argv[3], process.argv[4], process.argv[5]); process.exit(0); }
const { walk, capOf } = await import("./capscan.mjs");
const to = +(process.argv[2] || 2800), mood = process.argv[3] || "dirty-hippy", name = process.argv[4] || "groove", max = +(process.env.MAX || 6);
const rows = walk(to + 1), picks = rows.filter((r) => r.mood === mood && r.name === name).slice(0, max);
const jobs = []; for (const r of picks) { const a = await capOf(r), nx = rows.find((x) => x.idx === r.idx + 1), b = nx ? await capOf(nx) : "-"; jobs.push([r, a, b, 0]); if (process.env.BOOT) jobs.push([r, a, "-", +process.env.BOOT]); }
const W = +(process.env.JOBS || 6); let k = 0;
await Promise.all(Array.from({ length: W }, async () => { while (k < jobs.length) { const [r, a, b, boot] = jobs[k++];
  await new Promise((res) => execFile(process.execPath, [process.argv[1], "--one", a, b, String(boot)], { maxBuffer: 1 << 24 }, (err, out, se) => { console.log(`idx ${r.idx} bar0 ${r.bar0} ${r.mood}/${r.name} next=${rows.find((x) => x.idx === r.idx + 1)?.name}: ` + (out.trim().split("\n").pop() || String(err || se).slice(0, 400))); res(); })); } }));
