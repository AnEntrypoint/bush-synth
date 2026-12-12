import fs from "fs";
const ROOT = process.env.GEN ?? "../../scripts/live/gen";
const plan = await import(ROOT + "/plan.js"), g = await import(ROOT + "/index.js");
const G0 = plan.resolve(JSON.parse(fs.readFileSync("../../scripts/lib/data/guide.json")), {});
const N = +(process.argv[2] ?? 60), n = 16, NM = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const pcOf = (tok) => { const m = /^([a-gA-G])([#b]?)-?\d/.exec(tok ?? ""); return m ? (NM.indexOf(m[1].toUpperCase()) + (m[2] === "#" ? 1 : m[2] === "b" ? 11 : 0)) % 12 : -1; };
const K = {}, per = (k) => (K[k] ??= { secs: 0, bars: 0, chg: 0, zt: 0, zNear: 0, pt: 0, pNear: 0, notes: 0, inChord: 0 });
let bar0 = 0, errs = 0, withChg = { t: 0, near: 0 }, all = { t: 0, near: 0 }, pitch = { n: 0, ok: 0 };
for (let i = 0; i < N; i++) {
  let s, o; try { s = g.plan(G0, i, bar0); bar0 += s.bars; o = g.section(s); } catch (e) { errs++; console.error(i, e.stack); continue; }
  const k = per(s.name), C = (o.chordChanges ?? []).filter((c) => c > 0), sc = s.g?.scale ?? G0.scale ?? [0, 2, 3, 5, 7, 8, 10];
  const root = Math.round(69 + 12 * Math.log2(((s.g ?? G0).root_hz || 49) / 440));
  k.secs++; k.bars += s.bars; k.chg += C.length;
  const L = sc.length, deg = (d) => sc[((d % L) + L) % L] + 12 * Math.floor(d / L);
  const chordPcs = (c) => new Set((o.chords?.[c]?.tones ?? []).map((d) => (((root + deg(d)) % 12) + 12) % 12));
  const near = (t) => C.find((c) => t >= c * n - 4 && t <= c * n + 4);
  const zap = (o.parts ?? []).find((p) => p.id === "zapfx"), ev = [];
  if (zap?.pattern && !(zap.psyfx ?? []).includes("shepard-riser")) { const t = zap.pattern.trim().split(/\s+/);
    for (let b = 0; b < s.bars; b++) { const on = []; for (let st = 0; st < n; st++) if (/^[a-gA-G]/.test(t[b * n + st] ?? "")) on.push(b * n + st);
      if (!on.length) continue; const nc = on.map(near).find((c) => c != null); ev.push({ z: 1, nc });
      if (nc != null) for (const x of on) if (Math.abs(x - nc * n) <= 4) { const P = chordPcs(nc); pitch.n++; k.notes++; if (P.has(pcOf(t[x]))) { pitch.ok++; k.inChord++; } } } }
  for (const e of o.psy ?? []) { let at = null;
    if (e.kind === "throw") at = e.bar * n + (e.step ?? 15); else if (["swell", "filter", "riser", "zap", "dub"].includes(e.kind)) at = (e.bar + (e.bars ?? 1)) * n - 1; else if (e.kind === "stutter") at = (e.bar + 1) * n - 1;
    if (at != null) ev.push({ z: 0, nc: near(at) }); }
  for (const e of ev) { if (e.z) k.zt++; else k.pt++; const ok = e.nc != null; if (ok) { if (e.z) k.zNear++; else k.pNear++; }
    all.t++; all.near += ok; if (C.length) { withChg.t++; withChg.near += ok; } }
}
const r = (x) => Math.round(x * 1000) / 1000;
for (const [nm, k] of Object.entries(K)) console.log(nm.padEnd(7), JSON.stringify({ secs: k.secs, changesPer8: r(k.chg * 8 / k.bars), zapThrowsPer8: r(k.zt * 8 / k.bars), zapNear: r(k.zNear / (k.zt || 1)), psyEvPer8: r(k.pt * 8 / k.bars), psyNear: r(k.pNear / (k.pt || 1)), pitchInNewChord: r(k.inChord / (k.notes || 1)) }));
console.log(JSON.stringify({ sections: N, errors: errs, nearShareAll: r(all.near / (all.t || 1)), nearShareInSectionsWithChanges: r(withChg.near / (withChg.t || 1)), throwsInChgSecs: withChg.t, pitchInNewChord: r(pitch.ok / (pitch.n || 1)), pitchNotes: pitch.n }));
