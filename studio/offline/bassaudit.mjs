const C = await import("./capscan.mjs"); const fs = await import("fs");
const rows = C.walk(4000).filter((r) => r.idx >= 3880 && ["groove", "peak", "lock"].includes(r.name));
const dir = "/tmp/bda" + (process.argv[2] || ""); fs.rmSync(dir, { recursive: true, force: true });
let bars = 0, ub = 0, ph = 0, uph = 0; const lines = new Set(); let n = 0;
for (const r of rows) { const c = JSON.parse(fs.readFileSync(await C.capOf(r, dir))); const t = (c.bass?.pattern ?? "").trim().split(/\s+/); if (t.length < 16) continue; n++;
  const B = []; for (let i = 0; i + 16 <= t.length; i += 16) B.push(t.slice(i, i + 16).join(" ")); const live = B.filter((x) => /[a-g]/.test(x));
  bars += live.length; ub += new Set(live).size; const P = []; for (let i = 0; i + 4 <= B.length; i += 4) P.push(B.slice(i, i + 4).join("|")); ph += P.length; uph += new Set(P).size; lines.add(live.slice(0, 2).join("|")); }
console.log(JSON.stringify({ sections: n, barsPlayed: bars, distinctBarsPerSection: +(ub / n).toFixed(1), phrases: ph, distinctPhraseShare: +(uph / ph).toFixed(2), distinctOpeningsAcrossSections: lines.size }));
