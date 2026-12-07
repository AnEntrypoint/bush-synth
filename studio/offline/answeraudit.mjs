import { walk } from "./capscan.mjs";
import fs from "fs";
const W = new URL("../../", import.meta.url);
const plan = await import(new URL("scripts/live/gen/plan.js", W)), g = await import(new URL("scripts/live/gen/index.js", W)), { sweepAt } = await import(new URL("scripts/live/gen/psy.js", W));
const G0 = plan.resolve(JSON.parse(fs.readFileSync(new URL("scripts/lib/data/guide.json", W), "utf8")), {});
const from = +(process.argv[2] || 2900), to = +(process.argv[3] || 3000), V = process.env.V;
const on = (t) => /^[a-g]/.test(t ?? ""), DRV = ["lock", "groove", "peak"];
const val = (p, k, b, bars) => (Array.isArray(p.sweeps?.[k]) ? sweepAt(p.sweeps[k], b, bars) : +(p.patch?.[k] ?? 0));
let secs = 0, drv = 0, zp = 0, bars2 = 0, ans = 0, post = 0, clash = 0, hot = 0, blocks = 0, dlg = 0, cyc = new Set(), gains = [];
const per = {};
for (const r of walk(to).filter((r) => r.idx >= from)) {
  const s = g.plan(G0, r.idx, r.bar0), o = g.section(s), n = s.g?.steps || 16, bars = s.bars | 0; secs++; cyc.add(s.cycle);
  const B = (o.bass?.pattern ?? "").trim().split(/\s+/), parts = (o.parts ?? []).filter((p) => p.pattern && /(^|\s)[a-g]/.test(p.pattern));
  if (DRV.includes(s.name)) { drv++; bars2 += bars / 2; const z = parts.find((p) => p.id === "zapfx"); let a = 0;
    if (z) { zp++; gains.push(z.gain); const T = z.pattern.trim().split(/\s+/);
      if (o.bass?.gain && z.gain > o.bass.gain) hot++;
      for (let b = 0; b < bars; b++) { const zs = []; let lo = -1; for (let st = 0; st < n; st++) { if (on(T[b * n + st])) zs.push(st); if (on(B[b * n + st])) lo = st; }
        if (!zs.length) continue; const c = zs.some((st) => on(B[b * n + st])); if (c) clash++; if (zs[0] > lo && !c) { post++; a++; } } }
    ans += a; (per[s.name] ??= [0, 0]); per[s.name][0] += a; per[s.name][1] += bars / 2; }
  for (let b0 = 0; b0 + 8 <= bars; b0 += 8) { const st = [];
    for (const p of parts) { const T = p.pattern.trim().split(/\s+/); let snd = false; for (let i = b0 * n; i < (b0 + 8) * n; i++) if (on(T[i])) { snd = true; break; } if (!snd) continue;
      let rw = 0, dw = 0; for (let b = b0; b < b0 + 8; b++) { rw = Math.max(rw, val(p, "reverb_wet", b + 0.5, bars)); dw = Math.max(dw, val(p, "delay_wet", b + 0.5, bars)); }
      st.push({ id: p.id, wet: rw >= 0.15 || dw >= 0.2, dry: rw <= 0.1 && dw <= 0.1 }); }
    if (st.length < 2) continue; blocks++; const d = st.some((x) => x.wet) && st.some((x) => x.dry); if (d) dlg++;
    if (V) console.log(r.idx, s.name, b0, st.map((x) => x.id + (x.wet ? ":W" : x.dry ? ":D" : ":m")).join(" "), d ? "DLG" : ""); }
}
const med = gains.sort((a, b) => a - b)[gains.length >> 1];
console.log(JSON.stringify({ sections: secs, cycles: cyc.size, driving: drv, withZap: zp, answersPer2Bars: +(ans / bars2).toFixed(3), bySec: Object.fromEntries(Object.entries(per).map(([k, v]) => [k, +(v[0] / v[1]).toFixed(3)])), postBassBars: post, clashBars: clash, zapOverBass: hot, zapGainMed: med, blocks8: blocks, dialogue: +(dlg / Math.max(1, blocks)).toFixed(3) }));
