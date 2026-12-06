import fs from "fs";
const f = (p) => { const b = fs.readFileSync(p); return new Float32Array(b.buffer, b.byteOffset, b.length >> 2); };
const a = f(process.argv[2]), b = f(process.argv[3]), W = 2400, n = Math.floor(Math.min(a.length, b.length) / W);
const z = (x, k) => { let c = 0, e = 0; for (let i = k * W + 1; i < (k + 1) * W; i++) { if ((x[i - 1] < 0) !== (x[i] < 0)) c++; e += x[i] * x[i]; } return [c, e]; };
let sd = 0, sa = 0, ed = 0, ea = 0, m = 0; for (let k = 0; k < n; k++) { const [ca, xa] = z(a, k), [cb, xb] = z(b, k); if (xa < 1e-6) continue; sd += Math.abs(ca - cb); sa += ca; ed += Math.abs(Math.sqrt(xa) - Math.sqrt(xb)); ea += Math.sqrt(xa); m++; }
console.log(JSON.stringify({ windows: m, zcMeanRelDiff: +(sd / sa).toFixed(4), envRelDiffDb: +(20 * Math.log10(ed / ea + 1e-12)).toFixed(1) }));
