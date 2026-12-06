import fs from "fs";
const f = (p) => { const b = fs.readFileSync(p); return new Float32Array(b.buffer, b.byteOffset, b.length >> 2); };
const a = f(process.argv[2]), b = f(process.argv[3]), n = Math.min(a.length, b.length), o = []; let last = null;
for (let k = 0; k < n / 128 && o.length < 40; k++) { let ea = 0, eb = 0; for (let i = k * 128; i < k * 128 + 128; i++) { ea += a[i] * a[i]; eb += b[i] * b[i]; } if (ea < 1e-7) continue; const r = +(Math.sqrt(eb / ea)).toFixed(2); if (r !== last) { o.push(k + ":" + r); last = r; } }
console.log(o.join(" "));
