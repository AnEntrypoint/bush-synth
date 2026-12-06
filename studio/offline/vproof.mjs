import fs from "fs";
const H = await import("./harness.mjs");
const params = JSON.parse(fs.readFileSync(new URL("./live-params.json", import.meta.url), "utf8"));
H.setRoom0(0);
const r = H.startRack(params, "proof"); await H.flush();
const secs = +(process.env.SECS || 20), out = new Float32Array(Math.round(secs * 48000 / 128) * 128);
for (let i = 0; i < out.length / 128; i++) { await H.run(128 / 48000); out.set(r.lastOut, i * 128); }
fs.writeFileSync(process.env.OUT, Buffer.from(out.buffer));
let e = 0, pk = 0; for (const s of out) { e += s * s; pk = Math.max(pk, Math.abs(s)); }
console.log(JSON.stringify({ rmsDb: +(10 * Math.log10(e / out.length + 1e-30)).toFixed(2), peak: +pk.toFixed(4) }));
