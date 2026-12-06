const H = await import(process.cwd() + "/mkcap.mjs");
import fs from "fs";
const W = new URL("file://" + process.cwd() + "/../../");
const plan = await import(new URL("scripts/live/gen/plan.js", W));
const guide = JSON.parse(fs.readFileSync(new URL("scripts/lib/data/guide.json", W), "utf8"));
let [mood, dial, val, out] = process.argv.slice(2);
const set = (o, path, v) => { const ks = path.split("."); let c = o; for (const k of ks.slice(0, -1)) c = c[k] ??= {}; c[ks.at(-1)] = v; return o; };
const get = (o, path) => path.split(".").reduce((c, k) => c?.[k], o);
// find a groove section with the mood forced
const base = { now: { mood } }; let bar0 = 0, idx = 0;
const G0 = plan.resolve(guide, base);
for (let i = 0; i < 60; i++) { const s = plan.plan(G0, i, bar0); if (s.name === "groove") { idx = i; break; } bar0 += s.bars; }
const over = { now: { mood, moods: { [mood]: {} } } };
let was = null;
if (dial !== "base") { const g = plan.plan(G0, idx, bar0).g; was = get(g, dial); const op = val[0], n = +val.slice(1); let v = op === "*" ? was * n : op === "+" ? was + n : n; if (typeof was !== "number") v = op === "=" ? n : null; if (v == null) { console.log(JSON.stringify({ mood, dial, skip: "no number", was })); process.exit(0); } set(over.now.moods[mood], dial, Math.round(v * 1e4) / 1e4); val = String(Math.round(v*1e4)/1e4); }
const r = H.capFor(idx, bar0, over);
fs.writeFileSync(out, JSON.stringify(r.cap));
console.log(JSON.stringify({ mood, dial, val, was, idx, bar0, name: r.name, bpm: r.bpm, bars: r.bars, parts: r.cap?.parts?.map((p) => p.id) }));
