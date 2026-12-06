process.env.RACK ??= "next";
const H = await import("./harness.mjs");
import fs from "fs";
const S = JSON.parse(fs.readFileSync(process.argv[2]));
const V = process.argv[3] || "base";
for (const p of S.parts ?? []) if (p.patch && (V === "nodelay" || V === "no-" + p.id)) p.patch.delay_wet = 0;
if (V === "nodub") { S.dub = { ...(S.dub || {}), fb: 0 }; for (const L of Object.values(S.kit.A.hits ?? S.kit.hits ?? {})) for (const arr of Object.values(L)) if (Array.isArray(arr)) for (const e of arr) if (e && typeof e === "object") { e.dr = 0; e.ga = 0; } }
H.setRoom0(S.kit.A.origin - 500);
const A = H.startRack(S, "E");
const blk = []; let hooked = null;
const hook = () => { const p = A.node?.proc; if (!p || hooked === p) return; hooked = p; const f = p.process.bind(p); p.process = (i, o, x) => { const r = f(i, o, x); let e = 0; for (let k = 0; k < 128; k++) { const s = o[0][0][k] + o[1][0][k] + o[2][0][k] + o[3][0][k] + o[4][0][k]; e += s * s; } blk.push(e / 128); return r; }; };
const secs = +(process.env.SECS || 60);
await H.run(secs, hook);
const db = (v) => +(10 * Math.log10(v + 1e-20)).toFixed(1);
const w = blk.slice(Math.round(375 * 8)); const s = [...w].sort((a, b) => a - b);
const mean = w.reduce((a, b) => a + b, 0) / w.length;
console.log(JSON.stringify({ V, mean: db(mean), p20: db(s[Math.floor(s.length * 0.2)]), p50: db(s[s.length >> 1]), p90: db(s[Math.floor(s.length * 0.9)]) }));
