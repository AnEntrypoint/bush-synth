import { converse } from './converse.js';
import { ink } from './signature.js';
import { NAMES, tok } from './seed.js';

const note = t => /^[a-g]/.test(t);
const pc = n => (n % 12 + 12) % 12;
const spell = n => NAMES[pc(n)] + (Math.floor(n / 12) - 1);

function landing(sec,out) {
  const T=out.tracks;
  for(const bar of new Set([(sec.bars-1)%64,sec.bars-1]))
  for(const id of ['snare','kick']) {
    const rows=T?.[id]; if(!rows?.[bar])continue;
    const t=tok(rows[bar]); if(t.length!==16)continue;
    const gate=sec.name==='outro'&&id==='kick'?12:sec.name==='lock'||sec.name==='intro'?14:13;
    const slots=id==='kick'?[10,6,2]:[11,10,9,7,6,5];
    const free=slots.filter(i=>t[i]==='.').reverse();
    const tail=[];
    for(let i=gate;i<16;i++)if(/^[xXog]$/.test(t[i]))tail.push(i);
    if(!tail.length||tail.length>free.length)continue;
    const dest=free.slice(-tail.length);
    tail.forEach((j,i)=>{t[dest[i]]=t[j];t[j]='.'});
    rows[bar]=t.join(' ');
  }
}
function pivot(g,sec,out){
  if(!g.root_hz||!out.parts||!g.scale?.length)return;
  const home=Math.round(69+12*Math.log2(g.root_hz/440))+24;
  const bars=sec.bars|0,n=g.steps||16,t=Array(bars*n).fill('.');
  const put=(b,step,len,d)=>{
    const i=b*n+Math.round(step*n/16);
    if(i>=t.length)return;
    t[i]=spell(home+d);
    for(let j=i+1;j<Math.min(t.length,i+Math.round(len*n/16));j++)t[j]='-';
  };
  const third=g.scale.includes(8)&&g.scale.includes(3)?8:g.scale.includes(3)&&g.scale.includes(10)?3:0;
  for(let b=0;b<bars;b+=8){
    const late=b+8>=bars;
    put(b,2,23,5);
    put(b+2,6,8,third);
    put(b+3,3,11,5);
    if(!late&&bars>16&&b%16===0)continue;
    put(b+4,2,21,5);
    put(b+5,12,6,third);
    put(b+6,3,9,g.scale.includes(10)?-2:5);
    if(!late)put(b+7,6,6,0);
  }
  const reserved={screech:'uni1_c',zapfx:'uni1_d',bubble:'uni1_e'};
  const voice=Object.values(reserved).find(v=>!out.parts.some(p=>p.voice===v||reserved[p.id]===v))??'sweep_song13';
  out.parts.push({id:'pivot',voice,pattern:t.join(' '),gain:out.parts.some(p=>p.id==='bed')?0.075:out.parts.some(p=>p.id==='bubble')?0.018:0.032,patch:{osc1_wave:4,osc2_wave:5,osc2_mix:0.46,osc2_semi:7,a:0.16,d:0.9,s:0.54,r:0.66,hpf:100,cutoff:910,reso:0.12,envmod:0.19,fa:0.42,fd:1.2,fs:0.1,delay_wet:0,reverb_wet:0.12,level:0.85}});
}
export function fourBar(g, sec, out) {
  const lead=out.parts?.find(p=>p.id===g.melody?.lead_id);
  if((g.steps||16)===16&&lead?.pattern&&(!lead.grid||lead.grid===4)){
    const line=tok(lead.pattern);
    for(let b=0;b+16<=line.length;b+=16){
      const hits=[];
      for(let j=b;j<b+16;j++)if(note(line[j]))hits.push(j);
      if(hits.length<4)continue;
      let best=-1,start,end;
      for(let j=0;j<hits.length-2;j++){
        const a=hits[j],m=hits[j+1],c=hits[j+2];
        if(c-a>6||c-a<3||/[!~+]/.test(line[m])||/[~+]/.test(line[a])||line.slice(a,m).includes('~'))continue;
        const score=(line[a].includes('!')?5:line[a].includes('?')?0:3)+(line[m].includes('?')?3:0)+(line[a].replace(/[!?]/g,'')===line[c].replace(/[!?]/g,'')?1:0);
        if(score>best){best=score;start=a;end=c;}
      }
      if(best<2)continue;
      line.fill('-',start+1,end-1);line[end-1]='.';
    }
    lead.pattern=line.join(' ');
  }
  if((g.steps||16)===16)landing(sec,out);
  if (sec.name==='break') { ink(g,sec,out); pivot(g,sec,out); }
  if ((g.steps || 16) !== 16 || sec.name === 'break' || !g.scale?.length || !g.root_hz) return;
  const home = Math.round(69 + 12 * Math.log2(g.root_hz / 440));
  const scale = g.scale, pitch = d => home + scale[(d % scale.length + scale.length) % scale.length];
  function tone(bar, upper, color) {
    const ch = sec.chords?.[bar], d = ch?.degree ?? sec.centres?.[bar] ?? 0;
    const root = 28 + pc(pitch(d) - 28);
    if (!upper) return spell(root);
    const high = ch?.tones?.[color ? 1 : 2] ?? d + (color ? 2 : 4);
    return spell(root + 12 + pc(pitch(high) - root));
  }
  function line(p, upper) {
    if (!p?.pattern || (p.grid && p.grid !== 4)) return;
    const t = tok(p.pattern), pickup = upper ? 3 : 1;
    for (let s = 0; s + 64 <= t.length; s += 64) {
      const bar = s / 16, end = s + 64, color = bar % 8 === 0;
      const first = t.slice(s, end).findIndex(note);
      if (first < 0) continue;
      if (first < 16 || (s > 0 && t[s - 1] === "-")) {
        const tag = first < 16 && t[s + first].includes('!') ? '!' : '';
        if (first < 16) {
          t[s + first] = '.';
          for (let j = s + first + 1; t[j] === '-'; j++) t[j] = '.';
        }
        t.fill('.', s, s + pickup);
        t[s + pickup] = tone(bar, upper, !color) + tag;
      }
      t.fill('.', end - 6, end - 4);
      t[end - 4] = tone(bar + 3, upper, color);
      t.fill('-', end - 3, end);
      for (let j = end; t[j] === '-'; j++) t[j] = '.';
    }
    p.pattern = t.join(' ');
  }
  line(out.bass, false);
  line(out.parts?.find(p => p.id === 'midbass'), true);
  ink(g,sec,out);
  converse(g,sec,out);
  skipBeat(g,sec,out);
  dew(sec,out,home,scale);
  function skipBeat(g,sec,out){
    if(sec.name!=='peak'||g.track_info?.style!=='bush-prog'||g.bpm<134||!g.scale?.includes(8)||!out.bass?.pattern)return;
    if(/[Xxog]/.test(out.tracks?.hat?.[0]??""))return;
    const low=tok(out.bass.pattern),kick=out.tracks?.kick;
    for(let b=0;b<Math.min(kick?.length??0,64)-1;b++){
      if(b%4!==0&&b%4!==2)continue;
      const row=tok(kick[b]);
      if(row.length!==16||!/[Xx]/.test(row[15])||!/[Xx]/.test(row[8])||![7,9].every(i=>row[i]==='.'&&low[b*16+i]==='.'))continue;
      row[7]=row[8];row[9]=row[15];row[8]=row[15]='.';
      kick[b]=row.join(' ');
    }
  }
}

function dew(sec,out,home,scale) {
  if(sec.name!=='groove'||!out.parts||!out.bass?.pattern)return;
  const bars=Math.min(64,sec.bars),t=Array(bars*16).fill('.'),T=out.tracks;
  const bass=tok(out.bass.pattern), lines=out.parts.filter(p=>p.pattern&&(!p.grid||p.grid===4)&&['midbass','midbass_ans','acid','zapfx','bubble','screech'].includes(p.id)).map(p=>tok(p.pattern));
  for(let start=0;start<bars;start+=8){
    let found=false;
    for(const offset of [2,1,5,4,6]){
      const b=start+offset;if(b>=bars-1||!T?.kick?.[b])continue;
      const k=tok(T.kick[b]),sn=tok(T.snare?.[b]);
      for(const j of [10,6,2,9,5]){
        const i=b*16+j;
        if(k[j]!=='.'||k[j+1]!=='.'||(sn[j]&&sn[j]!=='.')||bass[i]!=='.'||!bass.slice(i-3,i).some(note)||lines.some(a=>a[i]&&a[i]!=='.'))continue;
        const d=sec.chords?.[b]?.degree??sec.centres?.[b]??0;
        t[i]=spell(60+pc(home+scale[((d+4)%scale.length+scale.length)%scale.length]));found=true;break;
      }
      if(found)break;
    }
  }
  if(t.some(note))out.parts.push({id:'dew',voice:'zapfx_song12',gain:0.34,pattern:t.join(' '),patch:{osc1_wave:6,osc1_ratio:2.71,osc1_index:2.6,fm_env:1,fm_decay:0.014,osc2_mix:0,pitch_env:14,pitch_time:0.018,a:0.002,d:0.058,s:0,r:0.026,hpf:270,post_lpf:4100,filter_mode:0,cutoff:3700,delay_wet:0,reverb_wet:0.035,level:0.72}});
}
