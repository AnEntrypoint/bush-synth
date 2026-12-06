process.env.RACK = "next";
let seed = 12345; Math.random = () => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return process.env.RND0 ? 0 : seed / 4294967296; };
const H = await import("./harness.mjs");
import fs from "fs";
const P = JSON.parse(fs.readFileSync(new URL("./params.json", import.meta.url)));
const mods = process.env.MODS ? JSON.parse(process.env.MODS) : undefined;
if (process.env.UNI) { const b = P.parts[0]; P.parts = [{ ...b, id: "uni", voice: process.env.UNI, fallback: null, pattern: "c4 . . g4 . . a#4 . c5 . . g4 . f4 . .", osc1_wave: 1, cutoff: 1800, reso: 0.3, level: 1, ...(mods ? { mods } : {}) }]; P.bass = { ...P.bass, playing: false, pattern: ". . . ." }; for (const W of [P.kit.A, P.kit.B]) W.tracks = {}; }
H.setRoom0(P.kit.A.origin + 2000);
const A = H.startRack(P, "A");
const secs = +(process.env.SECS || 20), blocks = Math.round(secs * 48000 / 128), out = new Float32Array(blocks * 128);
const spin = async (n) => { for (let i = 0; i < n; i++) { await H.flush(); await new Promise((r) => setImmediate(r)); } };
for (let i = 0; i < 3000 && !(A.node && A.node.proc); i++) await spin(20);
for (let i = 0; i < 12; i++) { await H.run(128 / 48000); await spin(400); }
const pr = () => A.node && A.node.proc; let t = 0, wrapped = false;
for (let b = 0; b < blocks; b++) { const p = pr(); if (p && !wrapped) { const pp = p.process.bind(p); p.process = (i, o, x) => { const t0 = performance.now(); const r = pp(i, o, x); t += performance.now() - t0; return r; }; wrapped = true; }
  await H.run(128 / 48000); out.set(A.lastOut, b * 128); }
let e = 0; for (const x of out) e += x * x;
fs.writeFileSync(process.env.OUT, Buffer.from(out.buffer));
console.log(JSON.stringify({ rmsdB: +(10 * Math.log10(e / out.length + 1e-20)).toFixed(2), cost: +(t / (secs * 10)).toFixed(2), state: A.api.readout().state, parts: Object.keys(A.api.readout().parts || {}) }));
for (const l of H.logs.slice(-4)) console.log("log", l.join(" "));
process.exit(0);
