const C = await import("./capscan.mjs"); const fs = await import("fs");
const rows = C.walk(4000).filter((r) => r.idx >= 3880);
const dir = "/tmp/mla" + (process.argv[2] || ""); fs.rmSync(dir, { recursive: true, force: true });
for (const id of ["acid", "screech"]) { let n = 0, bars = 0, ub = 0, ph = 0, uph = 0; const shapes = new Map();
  for (const r of rows) { const c = JSON.parse(fs.readFileSync(await C.capOf(r, dir))); const p = (c.parts ?? []).find((x) => x.id === id); if (!p) continue; const t = p.pattern.trim().split(/\s+/); n++;
    const B = []; for (let i = 0; i + 16 <= t.length; i += 16) B.push(t.slice(i, i + 16).join(" ")); const live = B.filter((x) => /[a-g]/.test(x)); bars += live.length; ub += new Set(live).size;
    const P = []; for (let i = 0; i + 4 <= B.length; i += 4) { const q = B.slice(i, i + 4).join("|"); if (/[a-g]/.test(q)) P.push(q); } ph += P.length; uph += new Set(P).size;
    const rh = live.slice(0, 4).map((x) => x.split(" ").map((s) => (/^[a-g]/.test(s) ? "x" : s === "-" ? "-" : ".")).join("")).join("|"); shapes.set(rh, (shapes.get(rh) || 0) + 1); }
  console.log(id, JSON.stringify({ sections: n, distinctBarsPerSection: +(ub / n).toFixed(1), distinctPhraseShare: +(uph / ph).toFixed(2), openingRhythmsShared: [...shapes.values()].filter((v) => v > 1).reduce((a, b) => a + b, 0) })); }
