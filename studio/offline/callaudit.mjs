const C = await import("./capscan.mjs"); const fs = await import("fs");
const rows = C.walk(4000).filter((r) => r.idx >= 3880);
const dir = "/tmp/bdc" + (process.argv[2] || ""); fs.rmSync(dir, { recursive: true, force: true });
const N = ["c","db","d","eb","e","f","gb","g","ab","a","bb","b"], mid = (x) => { const m = /^([a-g]b?)(-?\d+)/.exec(x); return m ? N.indexOf(m[1]) + 12 * (+m[2] + 1) : null; };
let n = 0, notes = 0; const iv = {}, lag = {}, rh = new Set(); let bars = 0;
for (const r of rows) { const c = JSON.parse(fs.readFileSync(await C.capOf(r, dir))); const b = (c.bass?.pattern ?? "").trim().split(/\s+/);
  const a = (c.parts ?? []).find((p) => p.id === "midbass"); if (!a?.pattern) continue; n++; const t = a.pattern.trim().split(/\s+/);
  for (let i = 0; i < t.length; i++) { const m = mid(t[i]); if (m == null) continue; notes++; let j = i - 1; while (j >= 0 && mid(b[j]) == null) j--; if (j < 0) continue;
    const d = ((m - mid(b[j])) % 12 + 12) % 12; iv[d] = (iv[d] || 0) + 1; let e = j + 1; while (b[e] === "-") e++; lag[i - e] = (lag[i - e] || 0) + 1; }
  for (let i = 0; i + 16 <= t.length; i += 16) { const s = t.slice(i, i + 16); if (!s.some((x) => mid(x) != null)) continue; bars++; rh.add(s.map((x) => (mid(x) != null ? "x" : ".")).join("")); } }
const pct = (o) => Object.fromEntries(Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, +(v / notes).toFixed(2)]));
console.log(JSON.stringify({ sections: n, notes, intervalPcVsBass: pct(iv), stepsAfterBassEnds: pct(lag), bars, distinctRhythms: rh.size }));
