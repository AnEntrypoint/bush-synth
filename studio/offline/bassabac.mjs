const W = new URL("../../", import.meta.url), fs = await import("fs");
const plan = await import(new URL("scripts/live/gen/plan.js", W)), g = await import(new URL("scripts/live/gen/index.js", W));
const C = await import("./capscan.mjs"), G0 = plan.resolve(JSON.parse(fs.readFileSync(new URL("scripts/lib/data/guide.json", W), "utf8")), {});
const from = +(process.argv[2] || 3880), to = +(process.argv[3] || 4000), V = process.env.V;
const T = {}, S = { secs: 0, abacOk: 0, ans3: 0, maxAttackMs: 0, slowAtk: 0, noPal: 0 };
for (const r of C.walk(to).filter((r) => r.idx >= from && ["lock", "groove", "peak"].includes(r.name))) {
  const sec = g.plan(G0, r.idx, r.bar0), out = g.section(sec), b = out.bass ?? {}, st = b.pal_steps; S.secs++;
  if (!Array.isArray(st) || st.length < 2) { S.noPal++; if (V) console.log(r.idx, r.mood, r.name, "nopal"); continue; }
  const key = (x) => (x.name ?? "").split("~")[0].replace(/\+throw$/, ""), ans = st.filter((x, i) => i % 2 === 1).map(key), uniq = new Set(ans);
  let ok = ans.length >= 4; for (let i = 0; i + 4 <= ans.length; i += 4) { const [p, q, s, u] = ans.slice(i, i + 4); if (!(p === s && q !== p && u !== p && u !== q)) ok = false; }
  if (ok) S.abacOk++; if (uniq.size >= 3) S.ans3++;
  const atk = Math.max(...st.map((x) => (x.t?.a ?? b.patch?.a ?? 0) * 1000)); S.maxAttackMs = Math.max(S.maxAttackMs, atk); if (atk >= 10) S.slowAtk++;
  const tk = sec.cycle + ":" + (sec.track?.title ?? sec.mood); const t = (T[tk] ??= { mood: r.mood, secs: 0, ans: new Set(), ok: 0 }); t.secs++; uniq.forEach((x) => t.ans.add(x)); if (ok && uniq.size >= 3) t.ok++;
  if (V) console.log(r.idx, r.mood, r.name, "pal" + st.length, "ans:", ans.slice(0, 8).join(","), ok ? "ABAC" : "--", "atk", atk);
}
const tr = Object.entries(T); console.log(JSON.stringify({ ...S, tracks: tr.length, tracksAll3: tr.filter(([, t]) => t.ok === t.secs).length, perTrack: tr.map(([k, t]) => `${k}:${t.mood}:${t.secs}s:${t.ans.size}v:${t.ok}ok`) }));
