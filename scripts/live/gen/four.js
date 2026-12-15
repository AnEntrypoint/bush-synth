import { converse } from './converse.js';
import { ink } from './signature.js';
import { NAMES, tok, hashOf } from './seed.js';

const TIDES = [23, 27, 29, 39, 43, 45, 46, 51, 53, 54, 57, 58, 71, 75, 77, 78, 83, 85, 86, 89, 90, 92, 99, 101, 102, 105, 106, 108, 113, 114, 116, 135, 139, 141, 142, 147, 149, 150, 153, 154, 156, 163, 165, 166, 169, 170, 172, 177, 178, 180, 184, 195, 197, 198, 201, 202, 204, 209, 210, 212, 216, 225, 226, 228, 232];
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
  phraseShape(g,sec,out);
  if(sec.name==='intro'&&out.tracks?.kick?.length>4){
    const reed=out.parts?.find(p=>p.id==='reed');
    if(reed){
      const song=Math.floor(sec.idx/(g.arc?.length||6)),v=(song*17+11)%60;
      const voice=v%5,turn=Math.floor(v/5)%4,late=v>=30;
      const [wave,second,mix,cut,dec,tail,env]=[[0,4,.28,1720,.26,.29,.85],[4,5,.2,910,.14,.12,1.65],[5,0,.32,1140,.21,.18,1.2],[4,0,.34,1950,.09,.085,.6],[0,5,.41,1270,.32,.38,1.18]][voice];
      const steps=[[0,6,11,19,26,35,41,54],[0,3,10,17,23,38,45,51],[0,9,14,21,29,34,47,55],[0,5,13,18,27,37,43,50]][turn];
      const phrase=tok(reed.pattern),notes=phrase.filter(note).map(t=>t.replace(/[?!]/g,''));
      if(notes.length>=7){
        const line=[0,1+v%2,2,3,4,5,1,6];
        phrase.fill('.',0,64);
        steps.forEach((s,j)=>{phrase[s]=notes[line[j]]+([2,6].includes(j)?'?':'');});
        reed.pattern=phrase.join(' ');
        const tint=Math.floor(v/5);
        reed.patch={...reed.patch,osc1_wave:wave,osc2_wave:second,osc2_semi:v%3===0?0:12,osc2_cents:2+tint*.45,osc2_mix:mix,cutoff:cut+23*tint,d:dec+.004*tint,r:tail+.006*tint,envmod:env,fd:dec*.65,a:voice===4?.016:.004};
        for(let i=0;i<(late?4:2);i++)out.tracks.kick[i]=Array(16).fill('.').join(' ');
      }
    }
  }
  if(out.bass?.pattern){
    const song=Math.floor(sec.idx/(g.arc?.length||6)),h=hashOf(g.seed,'grain',song)>>>0;
    const [d,s,fd,env,a]=[[.135,.15,.045,.98,.0016],[.21,.23,.094,.33,.0035],[.16,.19,.068,1.18,.0023],[.185,.19,.037,.54,.004]][song%4];
    const tint=p=>({...p,a,d:d+(h%21-10)*.001,s,fd:fd+((h>>>6)%13-6)*.001,envmod:env+((h>>>12)%21-10)*.009,fa:.001,r:d*.34,pitch_env:0,drive:0,post_drive:0,reso:.03});
    out.bass.patch=tint(out.bass.patch);
    if(out.bass.pal_steps)out.bass.pal_steps=out.bass.pal_steps.map(q=>({...q,t:tint(q.t)}));
  }
  if(out.bass?.pattern&&(g.steps||16)===16&&['groove','lock','peak'].includes(sec.name)){
    const song=Math.floor(sec.idx/(g.arc?.length||6)),a=tok(out.bass.pattern);
    const pocket=Array.from({length:4},(_,i)=>hashOf(g.seed,'skip',i,song));
    const replies=(out.parts??[]).filter(p=>p.id?.startsWith('midbass')&&p.pattern&&(!p.grid||p.grid===4)).map(p=>tok(p.pattern));
    const kicks=out.tracks?.kick??[];
    for(let b=0;b*16+16<=a.length;b++){
      const start=b*16,h=pocket[b%4],kick=tok(kicks[b%kicks.length]??'');
      const side=[-1,1,2,-2][(h>>>8)%4],focus=(h>>>12)%13+1;
      let best=0,from,to,len;
      for(let j=0;j<16;j++){
        const i=start+j;
        if(!note(a[i])||/[~+]/.test(a[i])||a[i-1]?.includes('~')||(b%4===3&&j>=12))continue;
        let n=1;while(a[i+n]==='-')n++;
        if(j+n>16)continue;
        for(const d of [side,Math.sign(side),-Math.sign(side),-side]){
          const k=j+d,t=i+d;
          if(k<1||k+n>(b%4===3?12:16)||k%4===0||kick[k]!=='.'||replies.some(p=>note(p[t]??'')))continue;
          if(d<0?a.slice(t,i).some(v=>v!=='.'):a.slice(i+n,t+n).some(v=>v!=='.'))continue;
          const score=(kick[j]!=='.'?20:0)+(d===side?5:d*side>0?3:1)+4-Math.abs(k-focus)*0.55-(a[t-1]!=='.'&&d<0?2:0)-(a[t+n]!=='.'&&d>0?2:0);
          if(score>best){best=score;from=i;to=t;len=n;}
        }
      }
      if(best>0){const hit=a[from];a.fill('.',from,from+len);a[to]=hit;a.fill('-',to+1,to+len);}
    }
    out.bass.pattern=a.join(' ');
  }
  const lead=out.parts?.find(p=>p.id===g.melody?.lead_id);
  if(lead?.pattern&&['lock','groove','peak'].includes(sec.name)&&sec.chords?.length&&g.scale?.length){
    const song=Math.floor(sec.idx/(g.arc?.length||6)),L=g.scale.length;
    const line=tok(lead.pattern),home=Math.round(69+12*Math.log2(g.root_hz/440));
    const path=[
      [-5,-2,1,5,9,6,2,-1], [7,3,0,-5,-7,-2,4,1],
      [-4,4,1,8,3,-2,-6,-2], [2,-3,2,-2,4,9,5,0],
      [8,6,2,4,-2,0,-6,-4], [-6,-4,-1,-3,2,4,1,8]
    ][(song%6+6)%6];
    const shape=path.map((v,k)=>v+((hashOf(g.seed,song,'trace',k)%7)-3));
    const center=sec.name==='peak'?76:sec.name==='lock'?68:72;
    const summit=94-([0,1,2,3,4].find(x=>g.scale.includes(pc(94-x-home)))??0);
    let hit=0;
    for(let i=0;i<line.length;i++){
      const m=/^([a-g]b?)(\d)([!?]*)$/.exec(line[i]);if(!m)continue;
      const n=(+m[2]+1)*12+NAMES.indexOf(m[1]);
      const chord=sec.chords[Math.floor(i/(4*(lead.grid||4)))];
      if(!chord?.tones?.length||n>=summit)continue;
      const j=hit++%16,k=j%8;
      const target=center+shape[k]+(j<8?0:k<4?2:-3);
      let best=n,cost=Infinity;
      for(const d of chord.tones){
        const key=home+g.scale[(d%L+L)%L];
        const t=key+12*Math.round((target-key)/12);
        const c=Math.abs(t-target)+0.18*Math.abs(t-n);
        if(t<summit&&c<cost){best=t;cost=c;}
      }
      line[i]=spell(best)+m[3];
    }
    if((lead.grid||4)===4){
      const span=32+((song*17)%60+60)%60;
      const key=t=>{const m=/^([a-g]b?)(\d)/.exec(t);return m?12*(1+Number(m[2]))+NAMES.indexOf(m[1]):-1;};
      const hits=line.filter(note).length;
      let left=hits;
      for(let end=span;end<line.length;end+=span){
        const from=end-5;
        if(!line.slice(end-span,from).some(note)||!line.slice(end,end+span-5).some(note))continue;
        if(line.slice(from-1,end).some(t=>/[~+]/.test(t)||(note(t)&&key(t)>=summit)))continue;
        const count=line.slice(from,end).filter(note).length;
        if(left-count<hits*.78)continue;
        left-=count;
        line.fill('.',from,end);
        for(let j=end;line[j]==='-';j++)line[j]='.';
      }
    }
    lead.pattern=line.join(' ');
  }
  const call=out.parts?.find(p=>p.id==='zapfx');
  if(call){
    const song=Math.floor(sec.idx/(g.arc?.length||6));
    const x=song*0.61803398875-Math.floor(song*0.61803398875);
    const y=song*0.41421356237-Math.floor(song*0.41421356237);
    const [wave,semi,bend,time,decay]=[
      [4,7,-6,0.069,1.09],
      [6,12,11,0.025,0.84],
      [2,0,-3,0.112,1.13],
      [5,12,5,0.046,0.93],
      [1,7,-10,0.032,0.88]
    ][(song%5+5)%5];
    const p=call.patch??={};
    Object.assign(p,{
      osc2_wave:wave,osc2_semi:semi,osc2_cents:Math.round(24*y-12),
      osc2_mix:+(0.17+0.1*x).toFixed(6),osc2_ratio:2.1+1.7*y,osc2_index:1.8+2*x,
      pitch_env:+((p.pitch_env??0)*0.72+bend*(0.8+0.4*y)).toFixed(3),
      pitch_time:+(time*(0.75+0.5*x)).toFixed(6),
      d:(p.d??0.22)*decay,level:(p.level??1)*1.14
    });
  }
  const sn=out.tracks?.snare;
  if(sn&&(g.steps||16)===16&&['lock','groove','peak'].includes(sec.name)){
    const song=Math.floor(sec.idx/(g.arc?.length||6)),group=Math.floor(song/5);
    const bar=[6,4,7,3,5][(song%5+2*group)%5];
    for(let end=7;end<Math.min(sn.length,sec.bars-1);end+=8){
      const to=end-8+bar;
      if(!sn[end]||!sn[to])continue;
      const a=tok(sn[end]),b=tok(sn[to]);
      if(a.length!==16||b.length!==16)continue;
      const steps=[8,9,10,11,13,14,15];
      const weight=t=>steps.reduce((v,j)=>v+(/[Xx]/.test(t[j])?3:/[og]/.test(t[j])?1:0),0);
      if(weight(a)<=weight(b))continue;
      for(const j of steps)[a[j],b[j]]=[b[j],a[j]];
      sn[end]=a.join(' ');sn[to]=b.join(' ');
    }
  }
  const sections=(g.arc??[]).map(a=>a.name??a),slot=sections[2]==='break'?3:2;
  if(sec.idx%sections.length===slot&&['groove','peak'].includes(sec.name)){
    const song=Math.floor(sec.idx/sections.length),seed=hashOf(g.seed,'hinge',song);
    const order=song%2?['snare','bass','hat']:song%4?['hat','bass','snare']:['bass','hat','snare'];
    const low=tok(out.bass?.pattern??''),limit=Math.min(sec.bars,64);
    for(const id of order){
      const rows=out.tracks?.[id],has=b=>id==='bass'?low.slice(b*16,b*16+16).some(note):/[Xxog]/.test(rows?.[b]??'');
      let best=-1,cut,back;
      for(let b=Math.floor(limit*.29);b<limit*.69;b++)for(let n=2;n<=4;n++){
        const end=b+n;
        if(end>=limit-2||!has(b-1)||!has(end)||!has(b)||!has(end-1))continue;
        if(sec.idx%360===188&&b<26&&end>=15)continue;
        if(!low.slice(b*16,end*16).some(note))continue;
        const score=(hashOf(seed,b,n)>>>0)/4294967296+(end%4===0?.35:end%2===0?.21:0)+(n===2+song%3?.32:0);
        if(score>best){best=score;cut=b;back=end;}
      }
      if(best<0)continue;
      if(id==='bass'){
        low.fill('.',cut*16,back*16);
        for(let j=back*16;low[j]==='-';j++)low[j]='.';
        out.bass.pattern=low.join(' ');
      }else{
        rows.fill(Array(16).fill('.').join(' '),cut,back);
        if(!rows[back].includes('X'))rows[back]=rows[back].replace(/[xog]/, 'X');
      }
      break;
    }
  }
  if((g.steps||16)===16&&out.tracks?.kick&&['lock','groove','peak'].includes(sec.name)){
    const rows=out.tracks.kick,song=Math.floor(sec.idx/(g.arc?.length||6));
    const bass=tok(out.bass?.pattern),shape=hashOf(g.seed,'tread',song)>>>0;
    const breath=[2,3,5,6][song%4],skip=[4,12,8][(shape>>>12)%3];
    for(let b=0;b<rows.length;b++){
      if(b===rows.length-1||b%64===63||(sec.idx%360===188&&b>=16&&b<24))continue;
      const row=tok(rows[b]);if(row.length!==16||row[0]!== 'X'||[4,8,12].some(i=>row[i]==='.'))continue;
      const bar=b%8;
      for(let i=1;i<16;i++)if(i%4&&!(bar===7&&i<14))row[i]='.';
      if(bar===breath)row[skip]='.';
      const hit=(shape>>>(bar*3))&7;
      if(bar!==breath&&bar!==0&&bar!==7&&(hit<5||bar===1)){
        const slot=[2,6,10,14][hit%4];
        for(const k of [slot,(slot+8)%16,(slot+4)%16,(slot+12)%16]){
          if(note(bass[b*16+k]??''))continue;
          row[k]='x';break;
        }
      }
      rows[b]=row.join(' ');
    }
  }
  const form=g.arc??[],finalPeak=form.map(a=>a.name??a).lastIndexOf('peak');
  if(sec.name==='peak'&&finalPeak===sec.idx%form.length){
    const song=Math.floor(sec.idx/form.length),slot=(song*23+13)%60;
    const pocket=(106+slot*6)/1000;
    out.feel={...out.feel};
    for(const id of ['hat','ohat','shaker','ride','congahi','congalo','rim','wood','wood_g','wood_a','wood_b','bongo','skank','clap','snare']){
      if(id!=='hat'&&!out.tracks?.[id])continue;
      const weight=['snare','clap'].includes(id)?.25:['hat','ohat','shaker','ride'].includes(id)?1:.7;
      out.feel[id]={...out.feel[id],sw:pocket*weight};
    }
    out.swing=pocket;
  }
  if(sec.name==='peak'&&finalPeak===sec.idx%form.length&&lead?.pattern&&sec.chords?.length&&g.scale?.length){
    const song=Math.floor(sec.idx/form.length),seed=hashOf(g.seed,'coil',song),line=tok(lead.pattern);
    const midi=t=>{const m=/^([a-g]b?)(\d)/.exec(t);return m?12*(1+Number(m[2]))+NAMES.indexOf(m[1]):-1;};
    const top=line.indexOf(line.reduce((a,b)=>midi(b)>midi(a)?b:a,'.'));
    const end=top-2,start=Math.max(0,end-16*(5+seed%4)),home=Math.round(69+12*Math.log2(g.root_hz/440));
    const tones=b=>(sec.chords[b]?.tones??[0]).map(d=>pc(home+g.scale[(d%g.scale.length+g.scale.length)%g.scale.length]));
    const targets=tones(Math.floor(top/16));
    let key=targets[0],best=-1;
    for(const k of targets){
      let score=(hashOf(song,k,'lean')%100)/40;
      for(let b=Math.floor(start/16);b<=Math.floor(top/16);b++)if(tones(b).includes(k))score++;
      if(score>best){best=score;key=k;}
    }
    const steps=[[8,6,4,3],[10,7,5,3],[12,8,5,4],[9,6,4,2]][song%4];
    const lift=(g.track_info?.transpose??0)+2,pedal=spell(60+pc(key+lift)-lift),t=Array(line.length).fill('.');
    for(let i=start;i<end;){
      const stage=Math.floor(4*(i-start)/(end-start)),gap=steps[stage];
      t[i]=pedal;t.fill('-',i+1,Math.min(end,i+gap-1));i+=gap;
    }
    if(start<end)out.parts.push({id:'coil',voice:'zapfx_song12',pattern:t.join(' '),gain:0.34,patch:{cutoff:1300+seed%600,osc1_index:0.38,reso:0.12}});
  }
  const shift=(g.track_info?.transpose??0)+(finalPeak>=0&&sec.idx%form.length>=finalPeak?2:0);
  if(shift){
    for(const part of [out.bass,...(out.parts??[])]){
      if(!part?.pattern)continue;
      part.pattern=part.pattern.replace(/([a-g]b?)(-?\d+)/g,(_,name,oct)=>{
        const n=(Number(oct)+1)*12+NAMES.indexOf(name)+shift;
        return spell(part===out.bass&&n<25?n+12:n);
      });
    }
  }
  if(out.bass?.pattern&&(g.steps||16)===16){
    const song=Math.floor(sec.idx/(form.length||6)),slot=((song*23)%60+60)%60;
    const line=tok(out.bass.pattern);
    for(let b=0;b*16<line.length;b++){
      const bar=b%8,turn=Math.floor(b/8)%2;
      if(!(TIDES[slot]&(1<<(turn?7-bar:bar))))continue;
      const aim=5+hashOf(g.seed,song,'tide',bar,turn)%10;
      let heard=false,at=-1,best=Infinity,next='';
      for(let j=0;j<16;j++){
        const i=b*16+j,t=line[i];if(!t||!note(t))continue;
        if(!heard){heard=true;continue;}
        const m=/^([a-g]b?)(\d)([!?]*)$/.exec(t);
        if(!m||line[i-1]?.includes('~')||line[i+2]==='-')continue;
        const n=12*(1+Number(m[2]))+NAMES.indexOf(m[1]);
        const dest=n>=39?n-12:n+12;
        if(dest<27||dest>50)continue;
        const cost=Math.abs(j-aim)+(dest>46?2:0)+(dest<29?2:0);
        if(cost<best){best=cost;at=i;next=spell(dest)+m[3];}
      }
      if(at>=0)line[at]=next;
    }
    out.bass.pattern=line.join(' ');
  }
  if(sec.name==='outro'&&out.bass?.pattern&&g.root_hz&&g.scale?.length>=5&&(g.steps||16)===16&&(!out.bass.grid||out.bass.grid===4)){
    const line=tok(out.bass.pattern),start=line.length-32;
    if(start>=0&&!line.slice(start).some(note)){
      const v=(Math.floor(sec.idx/(form.length||6))*17+7)%60;
      const root=Math.round(69+12*Math.log2(g.root_hz/440))+shift;
      const walk=[[0,2,4,2,0],[0,4,3,1,0],[4,2,0,1,0],[0,1,2,4,0],[2,0,4,3,0],[4,3,2,1,0]][v%6];
      const times=[1+v%3,5+Math.floor(v/3)%3,9+Math.floor(v/9)%2,13+Math.floor(v/18)%2,17+Math.floor(v/36)];
      times.forEach((t,i)=>{
        const midi=29+pc(root+g.scale[walk[i]]-29);
        line[start+t]=spell(midi)+'?';
      });
      out.bass.pattern=line.join(' ');
    }
  }
  if(sec.name==='break'&&out.bass?.pattern&&g.root_hz&&(g.steps||16)===16&&(!out.bass.grid||out.bass.grid===4)){
    const line=tok(out.bass.pattern),end=line.length;
    const id=(Math.floor(sec.idx/(form.length||6))*17+7)%60;
    const steps=[id%5,6+Math.floor(id/5)%4,11+Math.floor(id/20)];
    const root=28+pc(Math.round(69+12*Math.log2(g.root_hz/440))+shift-28);
    const fifth=g.scale?.includes(7)?7:0;
    const notes=[[0,fifth,0],[fifth,0,0],[0,0,fifth]][id%3];
    if(end>=16&&!line.slice(-16).some(note)){
      steps.forEach((s,i)=>{line[end-16+s]=spell(root+notes[i])+(i===id%3?'?':'');});
      out.bass.pattern=line.join(' ');
    }
  }
  if(lead?.pattern&&(lead.grid||4)===4&&(g.steps||16)===16){
    const a=tok(lead.pattern),song=Math.floor(sec.idx/(form.length||6)),shape=(song*31+17)%60;
    const cycle=5+shape%5,phase=Math.floor(shape/5)%4,reach=4+Math.floor(shape/20);
    let n=0;
    for(let i=0;i<a.length;i++){
      if(!note(a[i])||/[~+]/.test(a[i]))continue;
      const beat=(n++ + phase)%cycle;
      let old=1;while(a[i+old]==='-')old++;
      const want=beat===0?reach:beat===cycle-2?reach-1:beat===1||beat===2?1:2;
      if(want<old)a.fill('.',i+want,i+old);
      else if(want>old){
        let j=i+old;
        while(j<i+want&&(j>>4)===(i>>4)&&a[j]==='.'&&a[j+1]==='.'&&j%16<15){a[j++]='-';}
      }
    }
    lead.pattern=a.join(' ');
  }
  const bed=out.parts?.find(p=>p.id==='bed');
  if(sec.name==='peak'&&lead?.pattern&&out.bass?.pattern&&bed?.pattern&&(g.steps||16)===16&&(!lead.grid||lead.grid===4)&&(!out.bass.grid||out.bass.grid===4)){
    const song=Math.floor(sec.idx/(form.length||6)),code=(song*37%60+60)%60;
    const hi=tok(lead.pattern),lo=tok(out.bass.pattern),pad=tok(bed.pattern);
    const mids=out.parts.filter(p=>p.id?.startsWith('midbass')).map(p=>tok(p.pattern));
    const pitch=t=>{const m=/^([a-g]b?)(\d)/.exec(t);return m?12*(+m[2]+1)+NAMES.indexOf(m[1]):-1;};
    const top=hi.reduce((v,t)=>Math.max(v,pitch(t)),0),end=Math.min(hi.length,lo.length,64*16);
    const trim=(a,i,j)=>{a.fill('.',i,j);while(a[j]==='-')a[j++]='.';};
    for(let s=0;s+64<=end;s+=64){
      const turn=(s>>6)%2,shape=code%5,late=(Math.floor(code/5)+turn)%4;
      const gap=[2,3,4,5][late],width=[3,2,5,4,3][shape]+turn;
      const bar=(Math.floor(code/20)+turn*2)%3;
      let best=-Infinity,pair=null;
      for(let b=0;b<3;b++){
        const start=s+16*b,k=tok(out.tracks?.kick?.[(start>>4)]);
        const anchor=lo.slice(start,start+16).find(note);if(!anchor)continue;
        const first=start+lo.slice(start,start+16).findIndex(note);
        for(let c=start;c<start+11;c++){
          if(!note(hi[c])||/[~+]/.test(hi[c]))continue;
          let prev=c-1;while(prev>=Math.max(s,c-8)&&!note(hi[prev]))prev--;
          if(prev<Math.max(s,c-8))continue;
          for(let i=Math.max(first+2,c+2);i<=Math.min(start+13,c+6);i++){
            if(i%4===0||k[i-start]!=='.')continue;
            for(let j=i+2;j<=Math.min(start+15,i+6);j++){
              if(j%4===0||k[j-start]!=='.')continue;
              const high=hi.slice(c+1,j+1),low=lo.slice(Math.max(first+1,c),j+1);
              if(high.some(t=>pitch(t)===top||/[~+]/.test(t))||low.some(t=>/[~+]/.test(t)))continue;
              const score=-(b===bar?0:3)-Math.abs(i-c-gap)*1.6-Math.abs(j-i-width)*1.4-0.5*high.filter(note).length-Math.abs(low.filter(note).length-2)-mids.filter(a=>note(a[i])||note(a[j])).length*2-(note(lo[c])?1:0);
              if(score>best){best=score;pair={prev,c,i,j,first,anchor};}
            }
          }
        }
      }
      if(!pair)continue;
      const {prev,c,i,j,first,anchor}=pair;
      let h=i;while(h>0&&pad[h]==='-')h--;
      const chord=(pad[h]??'').split('+').map(pitch).filter(n=>n>=0).map(n=>28+pc(n-28));
      if(new Set(chord).size<2)continue;
      const root=28+pc(pitch(anchor)-28),last=pitch(hi[c]),delta=last-pitch(hi[prev]);
      const dir=(Math.sign(delta)||1)*([1,-1,1,-1,-1][shape])*(turn?-1:1);
      const nearest=(a,t)=>a.reduce((x,y)=>Math.abs(y-t)<Math.abs(x-t)?y:x);
      const echo=nearest(chord,28+pc(last-28)),span=Math.min(7,Math.max(3,Math.abs(delta)));
      let a=shape===2?root:shape===3?nearest(chord,root-dir*span):echo;
      let z=shape===0||shape===3?root:nearest(chord,a+dir*span);
      if(z===a)z=nearest(chord.filter(n=>n!==a),a-dir*span);
      if((shape===4||turn&&shape===1)&&z<36)z+=12;
      trim(hi,c+1,j+1);trim(lo,Math.max(first+1,c),j+1);
      lo[i]=spell(a)+(shape===1?'':'!');lo[j]=spell(z)+(shape===1?'!':'');
      if(width>=4&&i+2<j)lo[i+1]='-';
    }
    lead.pattern=hi.join(' ');out.bass.pattern=lo.join(' ');
  }
  if(sec.name==='peak'&&lead?.pattern&&g.scale?.length&&g.root_hz){
    const counts=[36,27,62,15,37,49,48,30,40,61,39,14,66,26,54,69,17,60,46,22,35,50,34,63,32,71,44,24,20,52,45,64,55,58,16,56,67,21,19,31,59,23,42,28,18,25,70,43,12,65,33,29,51,53,41,13,47,68,38,57];
    const song=Math.floor(sec.idx/(form.length||6)),goal=counts[(song%60+60)%60];
    const a=tok(lead.pattern),idx=[];
    for(let i=0;i<Math.min(1024,a.length);i++)if(note(a[i])&&!/[+~]/.test(a[i]))idx.push(i);
    const home=Math.round(69+12*Math.log2(g.root_hz/440))+shift;
    const pitch=t=>12*(Number(t.match(/\d+/)[0])+1)+NAMES.indexOf(t.match(/^[a-g]b?/)[0]);
    const pool=[...new Set(idx.map(i=>pitch(a[i])).filter(n=>g.scale.includes(pc(n-home))))];
    let j=0,done=0,prev=null;
    for(let group=0;done<goal&&pool.length>1;group++){
      const count=Math.min(goal-done,group<3?1+(((goal-12)>>(group*2))&3):3+(song+group)%3);
      if(j+(count+1)*2>idx.length)break;
      const x=pitch(a[idx[j]]),y=pitch(a[idx[j+1]]);
      let pair=null,best=Infinity;
      for(const p of pool)for(const q of pool){
        if(p===q||(prev&&prev[0]===p&&prev[1]===q))continue;
        const cost=Math.abs(p-x)+Math.abs(q-y)+2*Math.max(0,Math.abs(p-q)-7)+(prev&&prev[0]===p?5:0);
        if(cost<best){best=cost;pair=[p,q];}
      }
      if(!pair)break;
      for(let n=0;n<2*(count+1);n++){
        const i=idx[j++];a[i]=a[i].replace(/^[a-g]b?\d+/,spell(pair[n%2]));
      }
      prev=pair;done+=count;
    }
    lead.pattern=a.join(' ');
  }
  const held=!sec.chords?.length && sec.name==='peak' && bed?.held_pad && (g.steps||16)===16 ? tok(bed.pattern) : null;
  if(bed?.pattern&&(sec.chords?.length||held)&&g.scale?.length&&!out.parts.some(p=>p.voice==='bass_song12')){
    const song=Math.floor(sec.idx/(form.length||6)),kind=song%4,seed=hashOf(g.seed,'fold',song);
    const home=Math.round(69+12*Math.log2(g.root_hz/440))+shift;
    const targets=[[59,65],[55,72],[64,71],[57,77]][kind];
    const score=Array(sec.bars*16).fill('.');let prev=null;
    for(let b=0;b<sec.bars;b++){
      let pcs;
      if(held){
        if(b%2)continue;
        let i=b*16;
        while(i>0&&held[i]==='-')i--;
        pcs=(held[i]||'').split('+').map(t=>NAMES.indexOf(/^[a-g]b?/.exec(t)?.[0])).filter(n=>n>=0);
        if(pcs.length<2)continue;
      }else{
        const c=sec.chords[b];if(!c?.tones?.length||(!c.change&&b%2))continue;
        pcs=c.tones.map(d=>pc(home+g.scale[(d%g.scale.length+g.scale.length)%g.scale.length]));
      }
      const pool=[];for(let n=51;n<=80;n++)if(pcs.includes(pc(n)))pool.push(n);
      const turn=(b>>2)%2,aim=targets.map((v,j)=>v+((seed>>(j*4+turn*8))&7)-3);
      let pair=null,best=Infinity;
      for(const lo of pool)for(const hi of pool){
        if(hi-lo<3||hi-lo>24||pc(lo-hi)===0)continue;
        const cost=Math.abs(lo-aim[0])+Math.abs(hi-aim[1])+(prev?0.35*(Math.abs(lo-prev[0])+Math.abs(hi-prev[1])):0)+(pcs.length>2&&[pc(lo),pc(hi)].includes(pcs[0])?2:0);
        if(cost<best){pair=[lo,hi];best=cost;}
      }
      if(!pair)continue;
      const i=b*16+[2,6,3,2][kind];score[i]=pair.map(n=>spell(n-12)).join('+');
      score.fill('-',i+1,i+(turn?4:6));prev=pair;
    }
    const hue=(song*17)%60, [cut,edge,q]=[[680,0.16,0.08],[1680,0.65,0.18],[940,0.53,0.24],[1310,0.22,0.1]][hue%4]; if(prev)out.parts.push({id:'fold',voice:'bass_song12',pattern:score.join(' '),gain:0.09,patch:{cutoff:cut+hue*4,osc1_index:edge+hue*0.002,reso:q}});
  }
}

function phraseShape(g,sec,out) {
  const lead=out.parts?.find(p=>p.id===g.melody?.lead_id);
  if(lead?.id==='acid'&&lead.pattern){
    const song=Math.floor(sec.idx/(g.arc?.length||6));
    const kind=((song%3)+3)%3;
    const [wave,semi,mix,cents]=[[6,12,0.19,-4],[2,0,0.20,7],[4,7,0.23,-6]][kind];
    const shade=(g.track_info?.hue??0)*0.008;
    lead.patch={...lead.patch,osc2_wave:wave,osc2_semi:semi,osc2_mix:mix+shade,osc2_cents:cents,...(kind===0?{osc2_ratio:2,osc2_index:0.95+shade*10}:{})};
    const articulation=((song%4)+4)%4;
    const [length,depth,vowel]=[[1.12,0.94,0.28],[0.64,1.16,0.85],[1.48,0.96,1.65],[0.83,1.08,2.25]][articulation];
    const patch=lead.patch;
    patch.fd=Math.max(0.035,Math.min(0.32,(patch.fd??0.14)*length));
    patch.envmod=(patch.envmod??1)*depth;
    patch.vowel_env=vowel;
  }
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
    const arc=g.arc??[],lastPeak=arc.map(a=>a.name??a).lastIndexOf('peak');
    const crest=sec.name==='peak'&&(lastPeak<0||sec.idx%arc.length===lastPeak);
    const root=Math.round(69+12*Math.log2(g.root_hz/440));
    const summit=94-([0,1,2,3,4].find(x=>g.scale?.includes(pc(94-x-root)))??0);
    const count=Math.min(line.length,1024);
    let top=-1,best=-Infinity;
    for(let i=0;i<line.length;i++){
      const m=/^([a-g]b?)(\d)(.*)$/.exec(line[i]);if(!m)continue;
      let n=12*(1+Number(m[2]))+NAMES.indexOf(m[1]);
      if(n>=summit){while(n>=summit)n-=12;line[i]=spell(n)+m[3];}
      if(!crest||i>=count||i<line.length-count||/[~+]/.test(m[3]))continue;
      const score=-(summit-n)*0.65-Math.abs(i-line.length*0.71)/12+(line[i+1]==='-'?6:0)+(i%4?1:0)+(line[i+2]==='.'?2:0);
      if(score>best){top=i;best=score;}
    }
    if(top>=0)line[top]=spell(summit)+'!';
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
  if(['lock','groove','peak'].includes(sec.name)&&out.bass?.pattern&&(!out.bass.grid||out.bass.grid===4)){
    const low=tok(out.bass.pattern), high=out.parts.filter(p=>p.id.startsWith('midbass')&&p.pattern).map(p=>tok(p.pattern));
    const key=t=>NAMES.indexOf(t?.match(/^([a-g]b?)/)?.[1]);
    for(let i=60;i+64<low.length;i+=128){
      const root=key(low[i]);
      if(root<0||key(low[i-59])!==root||key(low[i+5])!==root||low[i+1]!=='-')continue;
      const d=sec.chords?.[i>>4]?.degree??sec.centres?.[i>>4]??0;
      const from=28+pc(root-28);
      for(const step of [-1,1]){
        const n=28+pc(pitch(d+step)-28);
        if(Math.abs(n-from)>3||n===from||high.some(row=>row.slice(i,i+4).some(t=>note(t)&&[1,6,11].includes(pc(key(t)-n)))))continue;
        low[i]=spell(n);break;
      }
    }
    out.bass.pattern=low.join(' ');
  }
  skipBeat(g,sec,out);
  dew(sec,out,home,scale);
  if((sec.name==='intro'||sec.name==='outro')&&out.parts&&!out.parts.some(p=>p.voice==='uni1_c'||p.id==='screech')){
    const hue=g.track_info?.hue??0, riff=(g.track_info?.motif??[0,2,4]).map(Math.round);
    const beats=[[2,7,13,23,35,42,53],[3,6,17,26,34,39,55],[1,10,15,22,33,43,50],[2,9,19,25,38,45,51],[3,11,14,21,35,41,54]][hue];
    const t=Array(sec.bars*16).fill('.'),drums=['kick','snare'].map(k=>out.tracks?.[k]?.flatMap(r=>tok(r))??[]);
    const call=riff[1]||2,reply=riff[2]===call?4:riff[2];
    const close=sec.name==='outro', flute=close&&sec.cycle%2===1;
    if(close){
      const end=t.length, root=home+24;
      const approach=[1,3,1,3,1][hue];
      const turn=pitch(call)===pitch(approach)?-1:approach;
      const last=[end-13,end-10,end-7,end-4];
      const notes=[0,call,reply,call,turn,0];
      const slots=[end-32+beats[0],end-32+beats[1],...last];
      notes.forEach((d,j)=>{
        const at=slots[j],i=j===5?at:[at,at-1,at+1].find(k=>k%4&&k>slots[j-1]+1&&k<slots[j+1]-1&&drums.every(r=>!r[k]||r[k]==='.'))??at;
        const semis=pc(pitch(d)-home);
        t[i]=spell(root+(semis>7?semis-12:semis))+(j===3?'?':'');
        if(j===5)t.fill('-',i+1,end-1);
      });
    }else [0,call,reply,0,call,riff[3]??reply,0].forEach((d,j)=>{
      const at=beats[j],i=[at,at-1,at+1].find(s=>s>0&&s%4&&drums.every(r=>!r[s]||r[s]==='.'))??at;
      const n=pitch(d)+24;
      t[i]=spell(n>72?n-12:n)+(j===2||j===5?'?':'');
      if(j===3||j===6)t.fill('-',i+1,i+4);
    });
    out.parts.push({id:'reed',voice:'uni1_c',gain:0.12,pattern:t.join(' '),patch:{osc1_wave:4,osc2_wave:5,osc2_mix:0.23,osc2_semi:12,a:0.006,d:0.14,s:0.22,r:0.075,hpf:180,cutoff:760+170*hue,reso:0.27,envmod:1.42,fa:0.006,fd:0.095,fs:0.05,delay_wet:0,reverb_wet:0.04,level:0.78,...(close?{d:0.17,s:0.48,r:0.036}:{}),...(flute?{osc1_wave:0,osc2_mix:0.29,a:0.012}: {})}});
  }
  if(sec.name==='outro'){
    const reed=out.parts?.find(p=>p.id==='reed');
    if(reed){
      const v=(Math.floor(sec.idx/6)*19+11)%60, shade=Math.floor(v/6), air=shade%5;
      const [w,u,mix,semi,cut,edge,a,d,s,r,level]=[
        [4,5,.31,12,1120,.19,.004,.105,.32,.064,.93],
        [5,4,.24,12,1760,.14,.016,.21,.65,.083,.72],
        [6,5,.26,0,1460,.22,.003,.14,.44,.054,.78],
        [4,2,.16,12,870,.31,.008,.135,.47,.042,.78],
        [5,6,.28,12,1920,.16,.006,.17,.52,.072,.76],
        [4,1,.34,0,1040,.25,.011,.19,.55,.061,.81]
      ][v%6];
      Object.assign(reed.patch,{osc1_wave:w,osc2_wave:u,osc2_mix:mix+.034*(air-2),osc2_semi:semi,osc1_ratio:2,osc1_index:.46+.14*air,osc2_ratio:3,osc2_index:.36+.12*air,cutoff:Math.round(cut*2**((shade-4.5)/10)),reso:edge,envmod:shade<5?1.68:.76,fd:shade<5?.062:.156,a,d,s,r,level});
      const song=Math.floor(sec.idx/6), kind=(Math.floor(song/12)+song%12)%5;
      const third=scale.includes(3)?3:4, fifth=scale.includes(7)?7:6, seventh=scale.includes(10)?10:11;
      const [lo,hi]=[[third,fifth],[third,seventh],[5,fifth],[5,seventh],[fifth,seventh]][kind];
      const tonic=48+pc(home), low=spell(tonic), top=spell(tonic+lo+(kind===2?12:0))+'+'+spell(tonic+hi);
      const close=(id,voice,key,gain,cutoff)=>{
        const a=Array(sec.bars*16).fill('.');
        a[a.length-14]=key;a[a.length-13]='-';a[a.length-12]='-';
        a[a.length-4]=key+'?';a[a.length-3]='-';a[a.length-2]='-';
        out.parts.push({id,voice,gain,pattern:a.join(' '),patch:{cutoff,osc1_index:.22,reso:.12}});
      };
      close('hush','bass_song13',low,.058,860);
      close('glass','bass_song12',top,.074,1540);
      const bloom=(song*37+7)%60, span=3+bloom%6, tint=Math.floor(bloom/6);
      const held=Array(sec.bars*16).fill('.'), start=held.length-span*16+2;
      held[start]=spell(tonic+12);
      held.fill('-',start+1,held.length-14);
      const rise=((span-1)*16-16)*15/sec.bpm, swell=.43+.052*tint;
      out.parts.push({id:'bloom',voice:'uni1_e',gain:.052-.005*(span-3),pattern:held.join(' '),patch:{osc1_wave:5,osc2_wave:4,osc2_mix:.26,osc2_semi:12,osc2_cents:5,a:rise*swell,d:rise*.26,s:.69,r:.62,hpf:210,cutoff:490+29*tint,reso:.14,envmod:1.14,fa:rise*(1.25-swell*.68),fd:.52,fs:.6,post_lpf:2800,reverb_wet:.14,delay_wet:0,level:.81}});
    }
  }
  if(sec.name==='groove'&&out.tracks?.snare){
    const T=out.tracks,S=T.snare,low=tok(out.bass?.pattern??'');
    const lines=out.parts.filter(p=>p.pattern&&(!p.grid||p.grid===4)).map(p=>tok(p.pattern));
    const limit=Math.min(64,sec.bars,S.length);
    for(let s=0;s+7<limit;s+=8){
      const source=[s+3,s+7].find(b=>b<sec.bars-1&&tok(S[b]).some((v,j)=>v==='o'&&j!==4&&j!==12));
      if(source==null)continue;
      const row=tok(S[source]),from=row.findIndex((v,j)=>v==='o'&&j!==4&&j!==12);
      for(const b of [s+2,s+1,s]){
        const dst=tok(S[b]);
        const to=[10,7,2,9].find(j=>{
          const i=16*b+j;
          if(b+64<sec.bars&&(low[i+1024]!=='.'||lines.some(a=>a[i+1024]&&a[i+1024]!=='.')))return false;
          if((source+64<sec.bars)!==(b+64<sec.bars))return false;
          return dst[j]==='.'&&low[i]==='.'&&Object.values(T).every(rows=>!rows[b]||tok(rows[b])[j]==='.')&&lines.every(a=>!a[i]||a[i]==='.');
        });
        if(to==null)continue;
        row[from]='.';dst[to]='o';S[source]=row.join(' ');S[b]=dst.join(' ');break;
      }
    }
  }
  if(out.tracks?.hat && g.track_info?.hue!=null){
    const T=out.tracks, low=tok(out.bass?.pattern??'');
    const [mask,...order]=[[5,3,11,7],[6,9,13,5],[4,7,15,11],[3,5,13,9],[1,11,3,7]][g.track_info.hue];
    for(let b=0;b<Math.min(T.hat.length,sec.bars);b++){
      if(!(mask&(1<<(b%4)))||b===sec.bars-1)continue;
      const h=tok(T.hat[b]);if(h.length!==16)continue;
      const busy=['kick','snare','ohat'].map(id=>tok(T[id]?.[b]??''));
      for(const k of order){
        if(h[k]!=='.'||busy.some(row=>row[k]&&row[k]!=='.')||note(low[16*b+k]??''))continue;
        const j=[k-1,k+1,k-3,k+3,6,14,10,2,0,8].find(i=>/^[Xxo]$/.test(h[i])&&[k-1,k+1].every(u=>u===i||!h[u]||h[u]==='.'));
        if(j==null)continue;
        h[k]=h[j];h[j]='.';T.hat[b]=h.join(' ');break;
      }
    }
  }
  if(lead?.pattern&&['lock','groove','peak'].includes(sec.name)&&(!lead.grid||lead.grid===4)){
    const a=tok(lead.pattern),bass=tok(out.bass?.pattern??'');
    const pitch=t=>{const m=/^([a-g]b?)(\d)/.exec(t);return m?12*Number(m[2])+NAMES.indexOf(m[1]):-1;};
    const high=a.reduce((v,t)=>Math.max(v,pitch(t)),-1);
    const span=sec.name==='peak'?16:32;
    for(let block=0;block+256<=Math.min(1024,a.length);block+=256){
      const late=((g.track_info?.hue??0)+block/256)%2;
      for(const bar of late?[12,8,4]:[8,4,12]){
        const end=block+bar*16,start=end-span;
        if(!a.slice(start-16,start).some(note)||!a.slice(end,end+16).some(note)||!bass.slice(start,end).some(note))continue;
        if(!a.slice(start,end).some(note)||a.slice(start,end).some(t=>pitch(t)===high))continue;
        a.fill('.',start,end);
        for(let j=end;a[j]==='-';j++)a[j]='.';
        break;
      }
    }
    lead.pattern=a.join(' ');
  }
  if(sec.name==='groove'&&sec.idx%360===188&&sec.bars===56&&out.tracks?.kick&&out.bass?.pattern&&out.parts?.some(p=>p.id==='dew')){
    const empty=Array(16).fill('.').join(' ');
    for(const [id,rows] of Object.entries(out.tracks))rows.fill(id==='kick'?'X . . . X . . . X . . . X . . .':empty,16,24);
    for(const p of [out.bass,...out.parts]){
      if(!p.pattern)continue;
      const a=tok(p.pattern),n=(p.grid||4)*4;
      a.fill('.',16*n,24*n);
      if(p.id==='dew'){
        const calls=[[6,'ab4'],[13,'eb4'],[26,'gb4'],[38,'ab4'],[55,'b4'],[58,'ab4'],[70,'ab4'],[90,'gb4'],[99,'eb4'],[106,'gb4'],[118,'gb4']];
        for(const [i,t] of calls)a[256+i]=t;
      }
      p.pattern=a.join(' ');
    }
  }
  function skipBeat(g,sec,out){
    if(sec.name!=='peak'||g.track_info?.style!=='bush-prog'||(g.paceSeed??g.bpm)<134||!g.scale?.includes(8)||!out.bass?.pattern)return;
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
