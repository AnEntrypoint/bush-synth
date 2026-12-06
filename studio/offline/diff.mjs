import fs from "fs";
const f = (p) => { const b = fs.readFileSync(p); return new Float32Array(b.buffer, b.byteOffset, b.length >> 2); };
const a = f(process.argv[2]), b = f(process.argv[3]), n = Math.min(a.length, b.length), s0 = Math.round(+(process.argv[4] || 0) * 48000);
let ea = 0, ed = 0; for (let i = s0; i < n; i++) { ea += a[i] * a[i]; const d = a[i] - b[i]; ed += d * d; }
console.log(JSON.stringify({ refdB: +(10 * Math.log10(ea / (n - s0) + 1e-30)).toFixed(2), diffdB: +(10 * Math.log10(ed / (n - s0) + 1e-30)).toFixed(2), relDb: +(10 * Math.log10((ed + 1e-30) / (ea + 1e-30))).toFixed(2) }));
