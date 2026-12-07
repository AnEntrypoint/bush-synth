import fs from "fs";
import crypto from "crypto";
import { fileURLToPath } from "url";
import path from "path";
import assert from "assert";
import { createClock } from "../scripts/live/clock.js";
import { Director } from "../scripts/live/director.js";
import * as gen from "../scripts/live/gen/index.js";
import * as psy from "../scripts/live/gen/psy.js";
import * as plan from "../scripts/live/gen/plan.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), "utf8"));
const golden = read("tests/fixtures/director.golden.json");
const guide = read("scripts/lib/data/guide.json");

const clock = createClock({ plan: plan.plan, resolve: plan.resolve });
const director = new Director({
  bands: read("scripts/lib/data/live-band.json"),
  gen: { plan: gen.plan, section: gen.section, sweepAt: psy.sweepAt, STYLES: gen.STYLES },
  kits: read("scripts/lib/data/kits.json"),
  snares: read("scripts/lib/data/snares.json"),
});
const h = (v) => crypto.createHash("sha256").update(JSON.stringify(v ?? null)).digest("hex");

let mismatches = 0;
for (const [t, want] of golden.hashes) {
  const { G } = clock.tick(t / 1000, guide);
  director.step({ G, m: { at: 0 }, now: t });
  const got = h(director.params.kit == null ? null : director.params);
  if (got !== want) { if (mismatches < 3) console.error("mismatch at", t); mismatches++; }
}
assert.equal(mismatches, 0, mismatches + " of " + golden.hashes.length + " ticks differ from upstream");
console.log("director matches upstream on", golden.hashes.length, "ticks");
