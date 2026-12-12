import { NAMES, tok } from './seed.js';
const hit = x => /^[a-g]/.test(x);
const pc = n => (n%12+12)%12;
const midi = x => { const a = /^([a-g]b?)(\d)/.exec(x); return a ? NAMES.indexOf(a[1])+12*(+a[2]+1) : 0; };
const name = n => NAMES[pc(n)]+(Math.floor(n/12)-1);
const flag = x => x.match(/[!?~]+$/)?.[0] ?? '';
export function converse(g,sec,out) {
  const high=out.parts?.find(p=>p.id==='midbass'),low=out.bass;
  if(!high?.pattern || !low?.pattern || !['lock','groove','peak'].includes(sec.name) || (high.grid&&high.grid!==4) || (low.grid&&low.grid!==4))return;
  const a=tok(low.pattern), b=tok(high.pattern), aux=tok(out.parts.find(p=>p.id==='midbass_ans')?.pattern);
  const n=Math.min(a.length,b.length),sc=g.scale, root=Math.round(69+12*Math.log2(g.root_hz/440));
  const mod=i=>(i%sc.length+sc.length)%sc.length;
  const degree=i=>sec.chords?.[i>>4]?.degree ?? sec.centres?.[i>>4] ?? 0;
  const pitch=(i,d)=>root+sc[mod(degree(i)+d)];
  const motif=g.track_info?.motif ?? [0,1,3];
  const gap=([3,5,3,6,5])[g.track_info?.hue] ?? 3;
  const free=(v,i)=>v[i]==='.' && !hit(v[i-1]) && !hit(v[i+1]);
  for(let s=0;s+64<=n;s+=64){
    const flip=!!(s&64), turn=(s>>7)%4;
    if(!a.slice(s,s+58).some(hit)||!b.slice(s,s+58).some(hit))continue;
    const call=flip?b:a, reply=flip?a:b, lo=flip?5:6;
    const notes=[];
    for(let j=1;j<32;j++)if(hit(call[s+j]))notes.push(j);
    const lead=notes[0]; if(lead==null)continue;
    const span=notes.find(j=>j>=lead+3&&j<=lead+7);
    const width=span==null?gap:span-lead;
    const offset=turn===2?14:turn===3?32:16;
    const pocket=s+offset+((lead??1)%8);
    const want=[pocket,pocket+width];
    for(let k=0;k<2;k++){
      const from=[];
      for(let i=s+lo;i<s+58;i++){
        if(!hit(reply[i])||reply[i+1]==='-'||reply[i].includes('~')||reply[i].includes('+')||reply[i].includes('!')||want.slice(0,k).includes(i))continue;
        if(flip&&((i%16)===0 || i%16===2))continue;
        from.push(i);
      }
      const priority=i=>(hit(call[i])?80:0)+(i<s+offset?20:0)-Math.abs(i-want[k])*.25;
      from.sort((i,j)=>priority(j)-priority(i));
      const old=from[0]; if(old==null)break;
      const target=[0,2,-2,1,-1,3,-3].map(d=>want[k]+d).find(i=>i>=s+lo&&i<s+58&&i%4!==0&&free(reply,i)&&call[i]==='.'&&!hit(aux[i])&&(k===0||i>want[0]+1));
      if(target==null)continue;
      const src=call[s+(notes[k]??lead??1)],dist=midi(src)-midi(call[s+(lead??1)]);
      const dir=Math.sign(dist)||Math.sign(motif[1]-motif[0])||1;
      const d=flip?(k===0?0:dir>0?2:sc.length-1):(k===0?(turn===1?2:Math.min(4,sc.length-1)):dir>0?2:0);
      const p=pitch(target,d),base=flip?28:43;
      reply[target]=name(base+pc(p-base))+flag(reply[old]); reply[old]='.'; want[k]=target;
    }
    for(let i=s+3;i<s+58;i++){
      if(!hit(a[i])||!hit(b[i]))continue;
      const move=i===s+3||flip?a:b,other=move===a?b:a;
      if(move[i+1]==='-'||move[i].includes('~')||move[i].includes('+'))continue;
      const to=[2,3,-2,5,-3,1,-1].map(x=>i+x).find(j=>j>s+3&&j<s+58&&j%4!==0&&(j>>4)===(i>>4)&&free(move,j)&&other[j]==='.'&&!hit(aux[j]));
      if(to!=null){move[to]=move[i];move[i]='.';}
    }
    if(!flip){
      const bar=s+32;
      for(let j=bar+2;j<bar+10;j++){
        if(!hit(a[j])||!hit(b[j])||b[j+1]!=='-'||b[j+2]==='-'||/[~+!]/.test(b[j]))continue;
        const last=a.slice(bar,bar+16).reduce((r,x,h)=>hit(x)||x==='-'?h:r,-1);
        const k=bar+13;
        if(last<j-bar+1||last>11||!b.slice(j+2,k+3).every(x=>x==='.')||aux.slice(k-1,k+3).some(x=>hit(x)||x==='-'))continue;
        b[k]=b[j];b[k+1]='-';b[j]=b[j+1]='.';break;
      }
    }
    const bar=s/16+1, kit=out.tracks;
    if(kit?.hat?.[bar] && kit.kick?.[bar]){
      const h=tok(kit.hat[bar]),dr=tok(kit.kick[bar]);
      const busy=j=>[a,b,aux].some(v=>hit(v[s+16+j])||v[s+16+j]==='-');
      for(let j=14;j>=2;j--){
        if(!/^[Xxo]$/.test(h[j])||!busy(j))continue;
        const k=[j+1,j+2,j+3].find(t=>t<16&&t%4!==0&&h[t]==='.'&&dr[t]==='.'&&!busy(t)&&[t-1,t+1].every(u=>u===j||!h[u]||h[u]==='.'));
        if(k==null)continue;
        h[k]=h[j];h[j]='.';kit.hat[bar]=h.join(' ');break;
      }
    }
  }
  const dir0=(g.track_info?.motif?.[1]??1)<(g.track_info?.motif?.[0]??0)?-1:1;
  for(let i=124;i+7<n;i+=128){
    const pair=(i-124)/128;
    if(pair%4===1 || !hit(a[i]) || !hit(b[i]) || b.slice(i+1,i+4).join('')!=='---')continue;
    const target=midi(b[i+7]);
    if(!target || midi(b[i])!==target || b.slice(i+4,i+7).some(hit))continue;
    const dir=pair%4===2?-dir0:dir0;
    for(const delta of [dir,2*dir,-dir,-2*dir]){
      const v=target+delta;
      if(v<40 || v>56 || !sc.includes(pc(v-root)) || [0,1,6,11].includes(pc(v-midi(a[i]))))continue;
      b[i]=name(v)+flag(b[i]);break;
    }
  }
  low.pattern=a.join(' ');high.pattern=b.join(' ');
}
