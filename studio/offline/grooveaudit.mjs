import fs from "fs";
const ROOT = process.env.GEN ?? "../../scripts/live/gen";
const plan = await import(ROOT + "/plan.js"), g = await import(ROOT + "/index.js");
const G0 = plan.resolve(JSON.parse(fs.readFileSync("../../scripts/lib/data/guide.json")), {});
const N = +(process.argv[2] ?? 60), struck = (t) => t && t !== "." && t !== "_" && t !== "-";
const K = {}, songs = {}; let bar0 = 0, throws = 0, hard = 0, bars = 0, coll = 0, lanes16 = 0, keys = null;
const per = (k) => (K[k] ??= { secs: 0, bars: 0, ghosts: 0, acc: 0, accOff: 0, hits: 0, off: 0, snBars: 0, handBars: 0 });
for (let i = 0; i < N; i++) {
  let s, o; try { s = g.plan(G0, i, bar0); bar0 += s.bars; o = g.section(s); } catch (e) { throws++; console.error(i, e.message); continue; }
  keys ??= Object.keys(s);
  const T = o.tracks ?? {}, k = per(s.name), kick = T.kick ?? [], nb = s.bars; k.secs++; k.bars += nb; bars += nb;
  const map = [];
  for (let b = 0; b < nb; b++) {
    const kr = (kick[b] ?? "").split(" "); let hb = false, sn = false, hand = false;
    for (const id in T) { if (id === "kick") continue; const r = (T[id][b] ?? "").split(" "); if (r.length !== 16) continue;
      const n = r.filter(struck).length, nx = r.filter((t) => /[xXDd]/.test(t)).length;
      if (["hat", "shaker", "ride"].includes(id) && n >= 14) { if (nx >= 8) hb = true; lanes16++; }
      if (id === "snare" && nx) sn = true; if (/conga|bongo/.test(id) && n) hand = true;
      r.forEach((t, st) => { if (!struck(t)) return; k.hits++; if (st % 4) k.off++;
        if (t === "o" || t === "g") { k.ghosts++; if (struck(kr[st])) coll++; else k.gOff = (k.gOff ?? 0) + 1; if (b < 8) map.push(id + st + ":" + (b % 2)); }
        if (t === "X" || t === "D") { k.acc++; if (st % 4) k.accOff++; } }); }
    if (hb) hard++; if (sn) k.snBars++; if (hand) k.handBars++;
  }
  ((songs[s.cycle] ??= { maps: new Set(), secs: 0 })).secs++; songs[s.cycle].maps.add(s.name + "|" + map.sort().join(","));
  songs[s.cycle].maps2 ??= new Set(); songs[s.cycle].maps2.add(map.sort().join(","));
}
const r = (x) => Math.round(x * 1000) / 1000;
for (const [n, k] of Object.entries(K)) console.log(n.padEnd(7), JSON.stringify({ secs: k.secs, ghostPerBar: r(k.ghosts / k.bars), accOffShare: r(k.accOff / (k.acc || 1)), offShare: r(k.off / (k.hits || 1)), hitsPerBar: r(k.hits / k.bars), snareBarShare: r(k.snBars / k.bars), handBarShare: r(k.handBars / k.bars) }));
for (const [n, k] of Object.entries(K)) console.log(n.padEnd(7), JSON.stringify({ secs: k.secs, ghostPerBar: r(k.ghosts / k.bars), offKickGhostPerBar: r((k.gOff ?? 0) / k.bars), accOffShare: r(k.accOff / (k.acc || 1)), offShare: r(k.off / (k.hits || 1)), hitsPerBar: r(k.hits / k.bars), snareBarShare: r(k.snBars / k.bars), handBarShare: r(k.handBars / k.bars) }));
const S = Object.values(songs); console.log(JSON.stringify({ sections: N, throws, hard16BarShare: r(hard / bars), dense16LaneBars: lanes16, kickCollisions: coll, songs: S.length, distinctGhostMapsPerSong: S.map((x) => x.maps2.size + "/" + x.secs).join(" ") }));
if (process.env.KEYS) console.log(keys);
