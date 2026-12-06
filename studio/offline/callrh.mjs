const C = await import("./capscan.mjs"); const fs = await import("fs");
const rows = C.walk(4000).filter((r) => r.idx >= 3880);
const dir = "/tmp/bdr" + (process.argv[2] || ""); fs.rmSync(dir, { recursive: true, force: true });
const N = ["c","db","d","eb","e","f","gb","g","ab","a","bb","b"], mid = (x) => { const m = /^([a-g]b?)(-?\d+)/.exec(x); return m ? N.indexOf(m[1]) + 12 * (+m[2] + 1) : null; };
let n = 0, bars = 0, same = 0, perSec = 0, notes = 0, sour = 0; const all = new Set(), offb = {};
for (const r of rows) { const c = JSON.parse(fs.readFileSync(await C.capOf(r, dir))); const b = (c.bass?.pattern ?? "").trim().split(/\s+/);
  const a = (c.parts ?? []).find((p) => p.id === "midbass"); if (!a?.pattern) continue; n++; const t = a.pattern.trim().split(/\s+/); const S = new Set(); let prev = null;
  for (let i = 0; i < t.length; i++) { const m = mid(t[i]); if (m == null) continue; notes++; let j = i; while (j >= 0 && mid(b[j]) == null) j--; if (j >= 0) { const d = ((m - mid(b[j])) % 12 + 12) % 12; if ([1, 6, 11].includes(d)) sour++; } offb[i % 4] = (offb[i % 4] || 0) + 1; }
  for (let i = 0; i + 16 <= t.length; i += 16) { const s = t.slice(i, i + 16); if (!s.some((x) => mid(x) != null)) { prev = null; continue; } bars++; const k = s.map((x) => (mid(x) != null ? "x" : ".")).join(""); S.add(k); all.add(k); if (k === prev) same++; prev = k; }
  perSec += S.size; }
console.log(JSON.stringify({ sections: n, bars, sameAsPrevBar: +(same / bars).toFixed(2), distinctPerSection: +(perSec / n).toFixed(1), distinctAll: all.size, notes, sourShare: +(sour / notes).toFixed(3), stepInBeat: Object.fromEntries(Object.entries(offb).map(([k, v]) => [k, +(v / notes).toFixed(2)])) }));
