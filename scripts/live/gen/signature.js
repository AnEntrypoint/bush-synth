import { hashOf, NAMES, r2, tok } from './seed.js';

const mod = (x,n) => (x%n+n)%n;
const pace10 = [
  1307,1331,1347,1352,1336,1320,1299,1283,1300,1285,
  1308,1287,1280,1293,1317,1337,1353,1348,1321,1295,
  1309,1332,1311,1288,1301,1323,1339,1355,1340,1324,
  1312,1333,1349,1356,1341,1325,1303,1284,1304,1289,
  1313,1291,1281,1296,1319,1343,1357,1351,1327,1297,
  1315,1335,1316,1292,1305,1328,1344,1360,1345,1329
];
const routes = [[4,9,6,8,5,7],[4,7,5,9,6,8],[4,8,5,7,9,6],[4,7,9,5,8,6]];
const shades = [
  ['open ninth', [14,3,7,12]], ['quartal', [5,10,15,12]], ['seventh', [10,3,7,12]],
  ['suspended fourth', [5,7,12,14]], ['sixth', [9,3,7,12]]
];
const spell = n => NAMES[mod(n,12)] + (Math.floor(n/12)-1);
export function signature(out,info,style,cycle,T) {
  const seed = out.seed ?? 1, phase = hashOf(seed,'tonics')%6 + cycle;
  const route = routes[hashOf(seed,'path',Math.floor(phase/6))%routes.length];
  const key = route[mod(phase,6)], root = r2(55 * 2**((key-9)/12));
  const kick = out.rhythm?.patch?.kick, ratio = root/out.root_hz;
  if (kick) {
    const tuned = {...kick};
    for (const k of ['tune','root_hz']) if (typeof kick[k]==='number') tuned[k]=r2(kick[k]*ratio);
    out.rhythm={...out.rhythm,patch:{...out.rhythm.patch,kick:tuned}};
  }
  out.root_hz=root; info.key=mod(7*cycle+7,12);
  info.transpose=mod(info.key-key+6,12)-6;
  const [lo,hi]=style?.bpm ?? [124,138], cap=Math.min(T.bpm_max ?? 138,138);
  const lane=mod(cycle+hashOf(seed,'stride'),4), center=lo+(hi-lo)*(hashOf(seed,'pace',cycle)%1000)/999;
  const pulse=4*Math.round((center-lane)/4)+lane;
  out.paceSeed=pulse>cap ? cap-mod(cap-lane,4) : pulse;
  info.bpm=out.bpm=(pace10[mod(cycle,pace10.length)]-Math.max(0,1360-Math.floor(cap*10)))/10;
  const col=mod(cycle+(Number.isFinite(+seed)?+seed-1:hashOf(seed)),5);
  info.hue=col; info.colour=shades[col][0];
}
export function ink(g,sec,out) {
  const col=g.track_info?.hue, sc=g.scale;
  if (col==null || !Array.isArray(sc) || !sc.length) return;
  const L=sc.length, root=Math.round(69+12*Math.log2(g.root_hz/440));
  const at=d=>sc[mod(d,L)]+12*Math.floor(d/L);
  const closest=(ns,n)=>ns.reduce((a,b)=>Math.abs(a-n)<=Math.abs(b-n)?a:b);
  const bed=out.parts?.find(p=>p.id==='bed');
  if (bed?.pattern) {
    const t=tok(bed.pattern); let prev=58;
    for (let i=0;i<t.length;i++) {
      if (!/^[a-g]/.test(t[i]) || !t[i].includes('+')) continue;
      const b=Math.floor(i/(g.steps||16)),d=sec.chords?.[b]?.degree ?? sec.centres?.[b] ?? 0;
      const steps=Array.from({length:L},(_,k)=>at(d+k)-at(d));
      const shape=shades[col][1], back=Math.floor(b/4)%4, pedal=g.axes?.harmony<=0.012;
      const turn=pedal?0:back===3?1:back===1?2:0;
      const tones=[];
      for (const j of [turn,0,1,2,3]) {
        const pitch=root+at(d)+closest(steps,mod(shape[j],12));
        if (!tones.some(n=>mod(n-pitch,12)===0)) tones.push(pitch);
      }
      const chord=[];
      for (const n of tones) {
        const low=chord.length?chord[0]+3:51;
        const first=low+mod(n-low,12);
        chord.push(!chord.length && first+12<=69 && Math.abs(first+12-prev)<Math.abs(first-prev)?first+12:first);
      }
      chord.sort((a,b)=>a-b);prev=chord[0];t[i]=chord.slice(0,t[i].split('+').length).map(spell).join('+')+(t[i].match(/[!?~]+$/)?.[0]??'');
    }
    bed.pattern=t.join(' ');
  }
  const mid=out.parts?.find(p=>p.id==='midbass');
  if(!mid?.pattern || sec.name==='break' || (g.steps||16)!==16 || (mid.grid&&mid.grid!==4))return;
  const m=tok(mid.pattern);
  for(let i=60;i<m.length;i+=128) {
    if(!/^[a-g]/.test(m[i]) || m[i+1]!=='-')continue;
    const b=Math.floor(i/16),d=sec.chords?.[b]?.degree ?? sec.centres?.[b] ?? 0;
    const inc=closest(Array.from({length:L-1},(_,k)=>at(d+k+1)-at(d)),mod(shades[col][1][0],12));
    m[i]=spell(40+mod(root+at(d)+inc-40,12));
  }
  mid.pattern=m.join(' ');
}
