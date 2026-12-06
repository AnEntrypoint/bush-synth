const H = await import("./harness.mjs");
import fs from "fs";
const P = JSON.parse(fs.readFileSync(process.env.CAP));
H.setRoom0(P.kit.A.origin + 2000);
const A = H.startRack(P, "A");
{ const t0 = performance.now(); while (!A.node?.proc?.host?.w && performance.now() - t0 < 30000) { await H.run(0.05); await new Promise((r) => setImmediate(r)); } }
const rows = []; let k = 0;
await H.run(+(process.env.SECS || 40), () => { if (++k % 2) return; const s = A.api.readout().kit?.snare; rows.push(s ? `${s.held}/${s.ride}` : "-"); });
console.log(JSON.stringify({ cap: process.env.CAP.split("/").pop(), held_ride: rows.join(" ") }));
process.exit(0);
