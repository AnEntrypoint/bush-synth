const C = await import("./capscan.mjs"); const fs = await import("fs");
const rows = C.walk(4000).filter((r) => r.idx >= 3880 && ["groove", "peak", "lock", "intro", "build", "outro"].includes(r.name));
const dir = "/tmp/bda" + (process.argv[2] || ""); fs.rmSync(dir, { recursive: true, force: true });
const pc = (x) => { const m = /^([a-g]#?)(-?\d)/i.exec(x); return m ? m[1].toLowerCase() : null; };
let n = 0, ans = 0, same = 0, samePc = 0, bars = 0, copyBars = 0; const rh = new Set(), rhAll = [];
for (const r of rows) { const c = JSON.parse(fs.readFileSync(await C.capOf(r, dir))); const b = (c.bass?.pattern ?? "").trim().split(/\s+/);
  const a = (c.parts ?? []).find((p) => p.id === "midbass_ans"); if (!a) continue; n++; const t = a.pattern.trim().split(/\s+/);
  for (let i = 0; i < t.length; i++) if (pc(t[i])) { ans++; if (pc(b[i])) { same++; if (pc(b[i]) === pc(t[i])) samePc++; } }
  for (let i = 0; i + 16 <= t.length; i += 16) { const ab = t.slice(i, i + 16), bb = b.slice(i, i + 16); if (!ab.some(pc)) continue; bars++;
    const ra = ab.map((x) => (pc(x) ? "x" : x === "-" ? "-" : ".")).join(""); rhAll.push(ra); rh.add(ra);
    if (ab.every((x, k) => !!pc(x) === !!pc(bb[k]) && (!pc(x) || pc(x) === pc(bb[k])))) copyBars++; } }
console.log(JSON.stringify({ sections: n, answerNotes: ans, onBassStep: +(same / ans).toFixed(2), unisonPc: +(samePc / ans).toFixed(2), answerBars: bars, verbatimCopyBars: +(copyBars / bars).toFixed(2), distinctAnswerRhythms: rh.size }));
