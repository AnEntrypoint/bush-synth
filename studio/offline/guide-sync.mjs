import fs from "fs";
const W = new URL("../../", import.meta.url), OUT = new URL("./guide-live.json", import.meta.url);
const { resolve } = await import(new URL("scripts/live/gen/plan.js", W));
const text = JSON.stringify(resolve(JSON.parse(fs.readFileSync(new URL("scripts/lib/data/guide.json", W), "utf8")), {}), null, 2) + "\n";
const old = fs.existsSync(OUT) ? fs.readFileSync(OUT, "utf8") : "";
if (process.argv.includes("--check")) { console.log(old === text ? "fresh" : "stale"); process.exit(old === text ? 0 : 1); }
if (old !== text) fs.writeFileSync(OUT, text);
console.log(old === text ? "unchanged" : "written", text.length);
