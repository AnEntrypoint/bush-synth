import fs from "fs";
const ROOT = process.env.GEN ?? "../../scripts/live/gen";
const plan = await import(ROOT + "/plan.js"), g = await import(ROOT + "/index.js");
const G0 = plan.resolve(JSON.parse(fs.readFileSync("../../scripts/lib/data/guide.json")), {});
const N = +(process.argv[2] ?? 18), DUMP = process.argv.includes("--dump"), NM = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const pcOf = (t) => { const m = /^([a-gA-G])(#|b(?=-?\d))?-?\d/.exec(t ?? ""); return m ? (NM.indexOf(m[1].toUpperCase()) + (m[2] === "#" ? 1 : m[2] ? 11 : 0)) % 12 : -1; };
const K = {}, per = (k) => (K[k] ??= { secs: 0, bars: 0, chg: 0, roots: 0, maxHold: 0, wide: 0, bbars: 0, bFirst: 0, bAny: 0, bIn: 0 });
const D = { drops: 0, landChange: 0, firstMove: [], approach: {} };
let bar0 = 0, errs = 0, prevLast = null;
for (let i = 0; i < N; i++) {
  let s, o; try { s = g.plan(G0, i, bar0); bar0 += s.bars; o = g.section(s); } catch (e) { errs++; console.error(i, e.stack); continue; }
  const G = s.g ?? G0, sc = G.scale ?? [0, 2, 3, 5, 7, 8, 10], L = sc.length, deg = (d) => sc[((d % L) + L) % L] + 12 * Math.floor(d / L);
  const root = Math.round(69 + 12 * Math.log2((G.root_hz || 49) / 440)), ch = o.chords ?? [], k = per(s.name), n = G.steps ?? 16;
  const rpc = (c) => (((root + deg(c.degree)) % 12) + 12) % 12, tpc = (c) => new Set(c.tones.map((d) => (((root + deg(d)) % 12) + 12) % 12));
  const sig = (c) => c ? c.degree + ":" + c.quality : "-";
  k.secs++; k.bars += s.bars; k.chg += (o.chordChanges ?? []).filter((b) => b > 0).length; k.roots += new Set(ch.map((c) => c.degree)).size;
  let run = 0; for (let b = 0; b < ch.length; b++) { run = b && ch[b].degree === ch[b - 1].degree ? run + 1 : 1; k.maxHold = Math.max(k.maxHold, run); }
  k.wide += ch.length ? ch.reduce((t, c) => t + (deg(c.tones[c.tones.length - 1]) - deg(c.tones[0])), 0) / ch.length : 0;
  const prevName = i % 6 ? G.arc[(i % 6) - 1]?.name : null;
  if (["peak", "groove"].includes(s.name) && prevName === "break") { D.drops++; if (prevLast && ch[0] && sig(prevLast) !== sig(ch[0])) D.landChange++; const fm = ch.findIndex((c, b) => b > 0 && c.change); D.firstMove.push(fm); D.approach[prevLast?.quality ?? "-"] = (D.approach[prevLast?.quality ?? "-"] ?? 0) + 1; }
  prevLast = ch[ch.length - 1];
  const bt = (o.bass?.pattern ?? "").trim().split(/\s+/);
  for (let b = 0; b < ch.length; b++) { const ns = bt.slice(b * n, b * n + n).map(pcOf).filter((p) => p >= 0); if (!ns.length) continue; k.bbars++; const R = rpc(ch[b]), T = tpc(ch[b]); if (ns[0] === R) k.bFirst++; if (ns.includes(R)) k.bAny++; k.bIn += ns.filter((p) => T.has(p)).length / ns.length; }
  if (DUMP) { const seq = []; for (const c of ch) if (c.change) seq.push(c.bar + ":" + NM[rpc(c)] + (c.quality ?? "")); console.log(i, s.name.padEnd(6), s.bars, G.mood, (o.harmony?.family ?? ""), seq.join(" ")); }
}
const r = (x) => Math.round(x * 1000) / 1000;
for (const [nm, k] of Object.entries(K)) console.log(nm.padEnd(7), JSON.stringify({ secs: k.secs, changesPer8: r(k.chg * 8 / k.bars), rootsPerSec: r(k.roots / k.secs), maxHold: k.maxHold, spanSemis: r(k.wide / k.secs), bassFirstOnRoot: r(k.bFirst / (k.bbars || 1)), bassHitsRoot: r(k.bAny / (k.bbars || 1)), bassInChord: r(k.bIn / (k.bbars || 1)) }));
console.log(JSON.stringify({ sections: N, errors: errs, drops: D.drops, dropLandsOnChange: D.landChange, dropFirstMoveBar: D.firstMove, approachQuality: D.approach }));
