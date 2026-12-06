process.env.RACK ??= "next";
const H = await import("./harness.mjs");
import fs from "fs";
const P = JSON.parse(fs.readFileSync("./params.json"));
H.setRoom0(P.kit.A.origin + 2000);
const A = H.startRack(P, "A");
await H.run(20);   // first plays record the drums
const h = A.node.proc.host; let t = 0; const f = h.seg.bind(h);
h.seg = (a, c) => { const t0 = performance.now(); f(a, c); t += performance.now() - t0; };
const kp = A.node.proc.kit.process.bind(A.node.proc.kit); let tk = 0;
A.node.proc.kit.process = (i, o) => { const t0 = performance.now(); const r = kp(i, o); tk += performance.now() - t0; return r; };
await H.run(10);
console.log("faust instance", (t / 100).toFixed(1) + "%", "kit+host", (tk / 100).toFixed(1) + "% of realtime", "baked hits", A.node.proc.kit.baked.size, "MB", (A.node.proc.kit.bakedBytes / 1e6).toFixed(1));
