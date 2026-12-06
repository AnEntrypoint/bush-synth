import fs from "fs";
const W = new URL("../../", import.meta.url);
const plan = await import(new URL("scripts/live/gen/plan.js", W));
const g = await import(new URL("scripts/live/gen/index.js", W));
const M = await import("./mkcap.mjs");
const guide = JSON.parse(fs.readFileSync(new URL("scripts/lib/data/guide.json", W), "utf8"));
const G0 = plan.resolve(guide, {}); let bar0 = 100304; const rows = [];
const TO = +(process.argv[2] || 3400);
const first = (p) => { const t = (p.pattern ?? "").trim().split(/\s+/); const i = t.findIndex((x) => /^[a-g]/.test(x)); return i < 0 ? 1e9 : i; };
const cont = (p) => { const t = (p.pattern ?? "").trim().split(/\s+/), n = t.length || 1, q = [0, 0, 0, 0]; t.forEach((x, i) => { if (/^[a-g]/.test(x)) q[Math.min(3, Math.floor(4 * i / n))]++; }); return q.map((v) => (v ? 1 : 0)).join(""); };
for (let idx = 2694; idx <= TO; idx++) { const s = g.plan(G0, idx, bar0);
  if (s.name === "break") { const c = M.capFor(idx, bar0); const parts = (c.cap?.parts ?? []);
    rows.push({ idx, cycle: s.cycle, mood: s.mood, layers: [...parts].sort((a, b) => first(a) - first(b)).map((p) => p.id).join(">"), sig: parts.map((p) => p.id + (p.texture ? ":" + p.texture : "") + "/" + cont(p)).join(">") }); }
  bar0 += s.bars; }
let adjLayers = 0, adjSig = 0; const lay = {}; const ex = [];
rows.forEach((r, i) => { lay[r.layers] = (lay[r.layers] ?? 0) + 1; if (i) { if (rows[i - 1].layers === r.layers) { adjLayers++; if (ex.length < 5) ex.push(rows[i - 1].idx + "/" + r.idx + " " + r.layers); } if (rows[i - 1].sig === r.sig) adjSig++; } });
console.log(JSON.stringify({ breaks: rows.length, sameLayersAsPrev: adjLayers, sameLayersAndContourAsPrev: adjSig, distinctLayerOrders: Object.keys(lay).length, distinctSigs: new Set(rows.map((r) => r.sig)).size }));
console.log(Object.entries(lay).sort((a, b) => b[1] - a[1]).slice(0, 8).map((x) => x[1] + " " + x[0]).join("\n"));
for (const e of ex) console.log("ex", e);
