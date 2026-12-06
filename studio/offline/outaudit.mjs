import fs from "fs";
const W = new URL("../../", import.meta.url);
const plan = await import(new URL("scripts/live/gen/plan.js", W));
const g = await import(new URL("scripts/live/gen/index.js", W));
const M = await import("./mkcap.mjs");
const guide = JSON.parse(fs.readFileSync(new URL("scripts/lib/data/guide.json", W), "utf8"));
const G0 = plan.resolve(guide, {}); let bar0 = 100304; const rows = [];
const TO = +(process.argv[2] || 3400);
const lastOnPart = (p, n) => { const t = (p.pattern ?? "").trim().split(/\s+/); let l = -1; t.forEach((x, i) => { if (/^[a-g]/.test(x)) l = i; }); return l < 0 ? -1 : Math.floor(l / n); };
const lastOnTrack = (r) => { let l = -1; (r ?? []).forEach((row, b) => { if (/[xXo]/.test(row ?? "")) l = b; }); return l; };
for (let idx = 2694; idx <= TO; idx++) { const s = g.plan(G0, idx, bar0);
  if (s.name === "outro") { const c = M.capFor(idx, bar0); const cap = c.cap ?? {}, n = 16, nb = c.bars;
    const ex = []; for (const p of cap.parts ?? []) ex.push([p.id, lastOnPart(p, n)]);
    const K = cap.kit ?? {}, slot = [K.A, K.B].filter(Boolean).sort((a, b) => (a.origin ?? 0) - (b.origin ?? 0))[0] ?? {}; for (const [id, r] of Object.entries(slot.tracks ?? {})) ex.push([id, lastOnTrack(r)]); if (cap.bass?.pattern) ex.push(["bass", lastOnPart(cap.bass, n)]);
    const live = ex.filter((x) => x[1] >= 0).sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1));
    const q = (b) => Math.min(7, Math.floor(8 * (b + 1) / nb));
    const order = live.map((x) => x[0]).join(">"), shape = live.map((x) => x[0] + "@" + q(x[1])).join(" "), tail = live.filter((x) => x[1] >= nb - 2).map((x) => x[0]).sort().join("+");
    rows.push({ idx, cycle: s.cycle, mood: s.mood, mode: c.live?.ending?.name ?? cap.ending?.name, order, shape, tail }); }
  bar0 += s.bars; }
const cnt = (k) => { const m = {}; rows.forEach((r) => (m[r[k]] = (m[r[k]] ?? 0) + 1)); return m; };
let adjTail = 0, adjShape = 0; rows.forEach((r, i) => { if (i && rows[i - 1].tail === r.tail) adjTail++; if (i && rows[i - 1].shape === r.shape) adjShape++; });
const tails = cnt("tail"), shapes = cnt("shape");
console.log(JSON.stringify({ outros: rows.length, distinctShapes: Object.keys(shapes).length, distinctLastVoices: Object.keys(tails).length, sameLastVoicesAsPrev: adjTail, sameShapeAsPrev: adjShape, sharingLastVoices: Object.values(tails).filter((v) => v > 1).reduce((a, b) => a + b, 0) }));
console.log(Object.entries(tails).sort((a, b) => b[1] - a[1]).slice(0, 8).map((x) => x[1] + " ends on " + x[0]).join("\n"));
console.log(JSON.stringify(cnt("mode")));
if (process.argv[4]) rows.forEach((r, i) => { if (i && rows[i - 1].tail === r.tail) console.log("REP", rows[i - 1].idx, rows[i - 1].cycle, r.idx, r.cycle, r.tail); });
if (process.argv[3]) for (const r of rows.slice(0, 6)) console.log(r.idx, r.mode, "|", r.shape);
