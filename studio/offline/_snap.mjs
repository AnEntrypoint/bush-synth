import fs from "fs"; import crypto from "crypto";
const plan=await import(process.cwd()+"/../../scripts/live/gen/plan.js"), g=await import(process.cwd()+"/../../scripts/live/gen/index.js");
const G0=plan.resolve(JSON.parse(fs.readFileSync("../../scripts/lib/data/guide.json")),{});
let bar0=0,h=crypto.createHash("sha1");
for(let i=0;i<150;i++){const s=g.plan(G0,i,bar0); h.update(JSON.stringify(g.section(s))); bar0+=s.bars;}
console.log(h.digest("hex"));
