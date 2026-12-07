import assert from "assert";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { createClock } from "../scripts/live/clock.js";
import { Director } from "../scripts/live/director.js";
import * as gen from "../scripts/live/gen/index.js";
import * as psy from "../scripts/live/gen/psy.js";
import * as plan from "../scripts/live/gen/plan.js";
import * as H from "../studio/offline/harness.mjs";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), "utf8"));
const guide = read("scripts/lib/data/guide.json");
const clock = createClock({ plan: plan.plan, resolve: plan.resolve });
const director = new Director({
  bands: read("scripts/lib/data/live-band.json"),
  gen: { plan: gen.plan, section: gen.section, sweepAt: psy.sweepAt, STYLES: gen.STYLES },
  kits: read("scripts/lib/data/kits.json"),
  snares: read("scripts/lib/data/snares.json"),
});
const seconds = Number(process.env.SECONDS_AT || 60);
for (let t = 0; t <= seconds * 1000; t += 500) {
  const { G } = clock.tick(t / 1000, guide);
  director.step({ G, m: { at: 0 }, now: t });
}
const params = JSON.parse(JSON.stringify(director.params));
H.setRoom0(params.kit.A.origin - 24000);
const A = H.startRack(params, "bush-synth");
{ const t0 = performance.now(); while (!A.node?.proc?.host?.w && performance.now() - t0 < 30000) { await H.run(0.02); await new Promise((r) => setImmediate(r)); } }
await H.run(Math.max(0.05, 24 - H.now() / 1000));
const seconds2 = 6, blocks = Math.round(seconds2 * 48000 / 128), meter = [];
let acc = 0;
for (let b = 0; b < blocks; b++) {
  await H.run(128 / 48000);
  for (const s of A.lastOut) acc += s * s;
  if ((b + 1) % 375 === 0) { meter.push(Math.round(10 * Math.log10(acc / (375 * 128) + 1e-20))); acc = 0; }
}
console.log("meter dB per second:", meter.join(" "));
const loud = Math.max(...meter);
assert.ok(loud > -40, "rack is silent: loudest second " + loud + " dB");
console.log("rack renders audio: loudest second", loud, "dB");
process.exit(0);
