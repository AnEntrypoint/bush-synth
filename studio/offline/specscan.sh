#!/bin/bash
# studio/offline/specscan.sh: sequential groove/break/peak scan of the first 7 cycles (sequential: parallel runs skew the warm-up)
cd "$(dirname "$0")"
node --input-type=module -e 'import fs from "fs"; const plan=await import("../../scripts/live/gen/plan.js"); const g=await import("../../scripts/live/gen/index.js"); const G=plan.resolve(JSON.parse(fs.readFileSync("../../scripts/lib/data/guide.json","utf8")),{}); let b=0; for(let i=0;i<=40;i++){const s=g.plan(G,i,b); if(["groove","break","peak"].includes(s.name)) console.log(i,b,s.mood); b+=s.bars;}' | while read i b m; do
  node specband.mjs $i $b 2>/dev/null | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const r=JSON.parse(s.trim().split("\n").pop()); console.log([r.idx,r.name,"'$m'",r.kit,"sub41_55="+r.sub41_55,"b20_60="+(r.b20_41+r.sub41_55+r.b55_60).toFixed(3),"top2_16k="+r.top2_16k,"crest="+r.crest,"rms="+r.rmsdB].join(" "))})'
done
