const C = await import(process.cwd()+"/capscan.mjs"); const fs = await import("fs");
const rows = C.walk(4000).filter((r) => r.idx >= 3880);
const dir = "/tmp/mla"; 
const ids = new Set(); const caps = [];
for (const r of rows) { const c = JSON.parse(fs.readFileSync(await C.capOf(r, dir))); caps.push([r, c]); for (const p of c.parts ?? []) ids.add(p.id); if (c.bass?.pattern) ids.add("bass"); }
for (const id of ids) { let n = 0, bars = 0, ub = 0, ph = 0, uph = 0; const shapes = new Map(), bshapes = new Map();
  for (const [r, c] of caps) { const p = id === "bass" ? c.bass : (c.parts ?? []).find((x) => x.id === id); if (!p?.pattern) continue; const t = p.pattern.trim().split(/\s+/); if (!t.some(x=>/^[a-g]/.test(x))) continue; n++;
    const B = []; for (let i = 0; i + 16 <= t.length; i += 16) B.push(t.slice(i, i + 16).join(" ")); const live = B.filter((x) => /[a-g]/.test(x)); bars += live.length; ub += new Set(live).size;
    const rhy = (x) => x.split(" ").map((s) => (/^[a-g]/.test(s) ? "x" : s === "-" ? "-" : ".")).join("");
    for (const x of new Set(live.map(rhy))) bshapes.set(x, (bshapes.get(x)||0)+1);
    const P = []; for (let i = 0; i + 4 <= B.length; i += 4) { const q = B.slice(i, i + 4).join("|"); if (/[a-g]/.test(q)) P.push(q); } ph += P.length; uph += new Set(P).size;
    const rh = live.slice(0, 4).map(rhy).join("|"); shapes.set(rh, (shapes.get(rh) || 0) + 1); }
  if (!n) continue; const top = [...bshapes.entries()].sort((a,b)=>b[1]-a[1]).slice(0,3);
  console.log(id, JSON.stringify({ sections: n, distinctBarsPerSection: +(ub / n).toFixed(1), distinctPhraseShare: +(uph / ph).toFixed(2), openingsShared: [...shapes.values()].filter((v) => v > 1).reduce((a, b) => a + b, 0), topBarRhythms: top })); }
