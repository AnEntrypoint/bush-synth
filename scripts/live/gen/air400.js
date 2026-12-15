import {clamp, c01, r3, hashOf, NAMES} from './seed.js';

const SYLLABLE=/^([a-g]b?)([0-8])([!?~]*)$/;
const hit=t=>!!t&&/^[a-g]/i.test(t);
const FX=new Set(['zapfx','coil','dew','bubble','bloom','sweep']);
const ROOM={intro:.65,lock:.19,groove:.34,break:.9,peak:.12,outro:.51};
const SPECTRA=[
  [1.5,.44,.8,.63,2050],
  [2,.77,.64,.92,3250],
  [3,.52,1.16,.72,2650],
  [2.5,.61,.92,.56,3850],
  [1,.35,1.24,1.12,1850]
];
const stage=new Set(['acid','reed','bubble','zapfx','pivot','bloom','dew','sweep','wall','bed','coil','fold']);
const near=new Set(['reed','acid','screech']);
const far=new Set(['bloom','sweep','wall','bed','dew']);
const patch=p=>/^uni1_[bcde]$/.test(p.voice);
const midi=x=>{const m=SYLLABLE.exec(x);return m?12*(+m[2]+1)+NAMES.indexOf(m[1]):-1};
const spell=(n,x)=>NAMES[n%12]+(Math.floor(n/12)-1)+SYLLABLE.exec(x)[3];
function harmony(A,size,words){
  const g=A.g,sc=g.scale,arc=g.arc??[],peak=arc.map(x=>x.name??x).lastIndexOf('peak');
  const root=Math.round(69+12*Math.log2((g.root_hz||49)/440))+(g.track_info?.transpose??0)+(peak>=0&&A.x.idx%arc.length>=peak?2:0);
  const bank=[],arrival=new Uint8Array(size),voices=['bed','pivot','reed','acid'].map(id=>words.get(id)).filter(Boolean);
  for(const c of A.out.chords??[]){
    const b=bank.length,k=b*16;
    const pcs=(Array.isArray(sc)&&sc.length?c.tones??[]:[]).map(d=>root+sc[(d%sc.length+sc.length)%sc.length]);
    bank.push(pcs);
    if(!b||!c.change)continue;
    for(let i=k;i<Math.min(k+16,size);i++)if(voices.some(w=>hit(w[i%w.length]))){arrival[i]=1;break}
  }
  function snap(j,n,lo,hi){
    let best=Infinity,result=null;
    for(const pc of bank[j>>4]??[]){
      const t=pc+12*clamp(Math.round((n-pc)/12),Math.ceil((lo-pc)/12),Math.floor((hi-pc)/12));
      const d=Math.abs(t-n);if(t>=lo&&t<=hi&&d<best){result=t;best=d}
    }
    return result;
  }
  return {snap,arrival};
}
function guide(A,kit,parts,psy){
  const {bars,name,bpm}=A.x,size=bars*16,seed=hashOf(A.g.seed,A.cyc,'canebrake'),family=seed%SPECTRA.length;
  const room=c01((ROOM[name]??.36)*.76+(A.pulse?.space??.46)*.24),fire=c01(A.x.energy??.56),step=15/bpm;
  const state={},words=new Map(),mask=new Uint8Array(size),hand=new Uint8Array(size),ghost=new Uint8Array(size),snare=new Uint8Array(size);
  for(const [id,rows]of Object.entries(kit.A.tracks)){
    if(!/^(kick|snare|rim|conga.*|bongo|wood.*|hat|clap)$/.test(id))continue;
    for(let b=0;b<bars&&b<rows.length;b++){
      const row=rows[b].split(' ');
      for(let k=0;k<row.length;k++){
        const t=row[k];if(!/^[XxodDg]$/.test(t))continue;
        const j=16*b+Math.round(k*16/row.length);
        if(id==='kick')mask[j]=1;
        else if(id==='snare'){
          if(t==='g'||t==='o')ghost[j]=1;
          else snare[j]=1;
        }else hand[j]=1;
      }
    }
  }
  for(const p of parts){
    if(!p.playing||!p.pattern||!(p.gain>0))continue;
    const id=p.id;if(!stage.has(id)&&!near.has(id)&&!id.startsWith('midbass'))continue;
    const w=p.pattern.trim().split(/\s+/),grid=p.grid||4,indices=[];
    let high=0,clash=0,soft=0;
    for(let i=0;i<w.length;i++)if(hit(w[i])){
      const j=Math.round(i*4/grid);indices.push(i);
      if(near.has(id))mask[j]=1;
      else if(id.startsWith('midbass'))hand[j]=1;
      if(snare[j])clash++;
      if(midi(w[i])>=72)high++;
      if(w[i].includes('?'))soft++;
    }
    if(!indices.length||grid!==4||!stage.has(id))continue;
    words.set(id,w);
    const density=indices.length/w.length,salt=hashOf(seed,id);
    state[id]={indices,salt,step,fire,room,family,name,density,side:((seed>>4)&1?1:-1)*(['bubble','reed','pivot','bloom'].includes(id)?-1:1),
      sparse:high*2>=indices.length&&density<.038,clash:clash/indices.length,soft:soft/indices.length,live:patch(p),wet:patch(p)&&p.delay_wet>0};
  }
  const {snap,arrival}=harmony(A,size,words);
  const bub=words.get('bubble'),z=words.get('zapfx'),ret=new Uint8Array(size);
  let duet=-1;
  if(psy&&bub?.length===size&&z?.length===size){
    const hits=state.zapfx.indices;
    let best=Infinity,source=-1,answer=-1,hi,lo;
    for(const k of state.bubble.indices){
      if(k<5||mask[k]||snare[k]||midi(bub[k])<0||bub[k+1]==='-'||bub[k].includes('~'))continue;
      if(!bub.slice(k-4,k).every(x=>x==='.'))continue;
      const low=snap(k,Math.max(61,midi(bub[k])-7),60,68);if(low==null)continue;
      for(let j=k-5;j>=Math.max(0,k-9);j--){
        if(mask[j]||snare[j]||ghost[j]||z[j]!=='.'||z[j-1]?.includes('~')||z[j+1]==='-'||!z.slice(j+1,k+1).every(x=>x==='.'))continue;
        if(!bub.slice(j,k).every(x=>x==='.'))continue;
        const high=snap(j,low+10,low+6,82);if(high==null)continue;
        for(let h=0;h<hits.length;h++){
          const a=hits[h],away=Math.abs(a-j);
          if(away>256||midi(z[a])<0||z[a+1]==='-'||z[a].includes('~')||z[a-1]?.includes('~'))continue;
          if((a>>4)!==(j>>4)&&!((h>0&&(hits[h-1]>>4)===(a>>4))||(h+1<hits.length&&(hits[h+1]>>4)===(a>>4))))continue;
          const cost=away+.5*(k-j)-6*mask[a]+4*hand[j];
          if(cost<best){best=cost;source=h;answer=k;duet=j;hi=high;lo=low}
        }
      }
    }
    if(source>=0){
      const a=hits[source];z[duet]=spell(hi,z[a]);z[a]='.';hits[source]=duet;hits.sort((a,b)=>a-b);
      bub[answer]=spell(lo,bub[answer]);state.bubble.reply=true;
    }
  }
  for(const id of ['zapfx','dew','coil','sweep','bloom','bubble']){
    const v=state[id];if(!v)continue;
    const w=words.get(id),hits=v.indices,N=w.length,loose=name==='break',canMove=psy&&N===size&&(id==='zapfx'||id==='dew');
    const options=v.wet?(loose?[6,5,7,3,4,2,8,9,1]:[3,2,5,4,6,1,7]):[0];
    const ends=hits.map(a=>{let k=a+1;while(w[k]==='-')k++;return k-a});
    let best=-Infinity,positions=hits;
    for(const d of options){
      let sum=0,last=-1,echo=-1;
      const trial=[];
      for(let h=0;h<hits.length;h++){
        const a=hits[h],len=ends[h],next=hits[h+1]??N,start=a-a%16;
        const roomFor=a!==duet&&canMove&&len<=4&&!w[a].includes('~')&&!w[a-1]?.includes('~');
        const from=roomFor?Math.max(last+1,start,a-6):a,to=roomFor?Math.min(next-len,start+15,a+6):a;
        let merit=-Infinity,chosen=a;
        for(let j=from;j<=to;j++){
          const e=j+d;
          let score=-Math.abs(j-a)*.95;
          if(canMove){
            score-=mask[j]*12+snare[j]*6+ghost[j]*4+hand[j]*.7+(j===echo?4:0)+(ret[j]?3:0);
            if(ghost[j-1]&&!mask[j])score+=4.6;
            if(arrival[j-1]||arrival[j-2])score+=1.6;
            if(id==='zapfx'&&bub&&len===1&&next>j+5&&hit(bub[j+5])&&!mask[j+5]&&bub.slice(j+1,j+5).every(x=>x==='.'))score+=10;
          }
          if(d){
            if(e>=size-1)score-=5000;
            else{
              score-=mask[e]*14+snare[e]*4+ghost[e]*3+hand[e]*.5+ret[e]*3;
              score+=e<next&&d>=len?3:-1.7;
              if(arrival[e-1]||arrival[e-2])score+=2;
              if(e+d<size-1&&e+d<next&&!mask[e+d])score+=room;
            }
          }
          if(score>merit){merit=score;chosen=j}
        }
        sum+=merit;last=chosen+len-1;echo=chosen+d;trial.push(chosen);
      }
      const aim=loose?6:room>.4?4:2.5;
      sum+=hits.length*(.06*((v.salt>>>d)&3)-Math.abs(d-aim)*.16-(d===1?.98:0));
      if(sum>best){best=sum;positions=trial;v.spacing=d}
    }
    const d=v.spacing;
    if(canMove&&d&&positions.at(-1)+d>=size-1){
      const packed=positions.slice();let right=size-1-d,ok=true;
      for(let h=packed.length-1;h>=0;h--){
        const j=Math.min(packed[h],right-ends[h]);
        if(j===packed[h])break;
        if(j<size-16||hits[h]===duet){ok=false;break}
        packed[h]=j;right=j;
      }
      if(ok)positions=packed;
    }
    let open=0,double=0,clashes=0;
    if(psy&&N===size){
      const notes=hits.map(a=>w[a]);
      for(let h=0;h<hits.length;h++)w.fill('.',hits[h],hits[h]+ends[h]);
      let reverse=false,paired=false;
      for(let h=0;h<hits.length;h++){
        const j=positions[h],old=notes[h],n=midi(old),prev=positions[h-1],tail=h===hits.length-1;
        let target=null;
        if(n>=0&&id!=='bubble'&&j!==duet){
          if(!reverse&&positions[h+2]!==duet&&id==='zapfx'&&h+2<hits.length&&positions[h+2]-j<=5&&j>>4===positions[h+2]>>4&&n<midi(notes[h+2])&&v.salt%2){
            const t=midi(notes[h+2]);notes[h+2]=spell(n,notes[h+2]);target=t;reverse=true;
          }else if(tail&&h>0&&j-prev<=12&&n>=midi(w[prev])&&midi(w[prev])>=60){
            const prior=midi(w[prev]);target=snap(j,prior-3,Math.max(54,prior-8),prior-1);
          }else if(id==='coil'||tail||arrival[j-1]||arrival[j-2]||d&&j>>4!==(j+d)>>4){
            target=snap(j,n,Math.max(43,n-5),Math.min(89,n+4));
          }
        }
        w[j]=target!=null?spell(target,old):old;w.fill('-',j+1,j+ends[h]);
        if(duet<0&&id==='zapfx'&&bub&&!paired&&ends[h]===1&&midi(w[j])>=68){
          for(let k=j+5;k<=j+9&&k<(positions[h+1]??N);k++){
            if(!hit(bub[k])||midi(bub[k])<0||mask[k]||snare[k]||!bub.slice(j+1,k).every(x=>x==='.'))continue;
            const low=snap(k,midi(w[j])-9,60,midi(w[j])-5);
            if(low!=null){bub[k]=spell(low,bub[k]);paired=true;state.bubble.reply=true;break}
          }
        }
      }
      v.line=w.join(' ');
    }
    if(!d)continue;
    for(let h=0;h<positions.length;h++){
      const j=positions[h],e=j+d,next=positions[h+1]??size;
      if(e>=size-1||mask[e]){clashes++;continue}
      ret[e]=1;
      if(e>=next||d<ends[h]||ghost[e]||snare[e])continue;
      open++;
      if(e+d<Math.min(size-1,next)&&!mask[e+d]&&!snare[e+d]&&!ghost[e+d])double++;
    }
    v.open=open/hits.length;v.double=double/hits.length;v.blocked=clashes/hits.length;
    v.edge=size-positions.at(-1)-ends.at(-1)<d*2+2;
  }
  for(const v of Object.values(state))delete v.indices;
  return state;
}
function dub(p,v){
  if(!v.spacing||!v.live||!(p.delay_wet>0))return;
  const diffuse=v.family%2===0,exposed=v.name==='break'||v.name==='intro',
    room=v.room*(1-.44*v.fire),clear=v.open*(1-v.blocked),edge=v.edge?.65:1;
  p.delay_time=r3(v.spacing*v.step);
  p.delay_fb=r3(clamp((.09+.14*room+.19*v.double+(diffuse?.04:0))*edge,.08,.44));
  p.delay_lpf=Math.round(1470+v.family*170+clear*(exposed?1250:820));
  p.delay_wet=r3(clamp(p.delay_wet*(.53+.46*clear+.15*room)*edge,.016,.23));
  p.delay_pp=r3(.28+.41*clear+(v.sparse?.13:0));
  if(p.reverb_wet>0)p.reverb_wet=r3(clamp(p.reverb_wet*(diffuse?.83+.22*room:.62+.16*room)*edge,.016,.21));
}
function spatial(p,v){
  if(!v.live)return;
  const distant=far.has(p.id),support=distant||['pivot','zapfx','bubble','reed'].includes(p.id);
  if(!support)return;
  const wide=v.sparse&&(distant||p.id==='zapfx')&&v.name!=='break';
  if(distant&&p.hpf!=null)p.hpf=Math.max(p.hpf,300);
  if(p.width>0)p.width=r3(clamp(p.width*(wide?1.12:v.name==='break'?.72:.88),.65,wide?1.48:1.16));
  if(p.reverb_wet>0)p.reverb_wet=r3(clamp(p.reverb_wet*(distant?1.02+.09*v.room:p.id==='reed'?.64:.81+.1*v.room),.016,.24));
  if(p.lfo1_pan!=null&&p.lfo1_depth>0&&p.lfo1_pan!==0)p.lfo1_pan=r3(v.side*clamp(Math.abs(p.lfo1_pan)*.52+(v.reply?.12:.04),.045,wide?.38:.19));
  if((v.fire>.7||v.clash>.06)&&p.post_lpf>0)p.post_lpf=Math.round(clamp(p.post_lpf*(distant?.81:.93),1200,4900));
  if(v.clash>.06&&p.id==='reed'&&p.cutoff>0)p.cutoff=r3(p.cutoff*.91);
  if(distant&&p.noise>0)p.noise=r3(p.noise*(.72+.21*v.room));
}
function voice(p,v){
  const [ratio,wood,press,release,cut]=SPECTRA[v.family];
  if(!v.live){
    if(p.id==='fold'&&p.osc1_index>0)p.osc1_index=r3(p.osc1_index*(.73+.24*v.fire));
    if(p.id==='coil'&&p.cutoff>0)p.cutoff=r3(p.cutoff*(.83+.19*wood));
    return;
  }
  const sung=p.id==='reed',grain=FX.has(p.id),acid=p.id==='acid';
  if(!grain&&!sung&&!acid)return;
  const force=clamp(.8+.22*v.fire+.07*press-.13*v.soft,.72,1.13);
  const contact=(v.name==='peak'||v.name==='lock')?.86:1;
  const duration=clamp((.66+.31*release)*contact*(1-.34*v.density)*force,.62,1.1);
  if(p.a>0)p.a=r3(clamp(p.a*(.87+wood*.2)/force,.002,.075));
  if(p.d>0)p.d=r3(clamp(p.d*(acid?.86+.14*duration:duration),.022,1.3));
  if(p.r>0)p.r=r3(clamp(p.r*(.7+.3*duration),.012,.8));
  if(p.fd>0)p.fd=r3(Math.max(.012,p.fd*(.7+.3*duration)));
  if((acid||sung)&&p.envmod>0)p.envmod=r3(p.envmod*(.72+.28*force));
  if(p.osc1_wave===6&&p.osc1_index>0){
    p.osc1_index=r3(clamp(p.osc1_index*(.74+.26*press*force),.02,8));
    if(grain&&p.osc1_ratio>0)p.osc1_ratio=r3(.7*p.osc1_ratio+.3*ratio);
    if(grain&&p.fm_decay>0)p.fm_decay=r3(clamp(v.step*(.17+.19*press),.012,.085));
  }
  if(p.vel_to>0)p.vel_to=r3(clamp(.86*p.vel_to+.11*press,.08,.93));
  if(grain&&p.post_lpf>0)p.post_lpf=Math.round(clamp(.82*p.post_lpf+.18*cut,1250,5400));
  if(p.formant>0&&p.lfo2_vowel)p.lfo2_vowel=r3(p.lfo2_vowel*(.67+.29*wood));
  if(p.phaser>0&&p.phaser_rate>0)p.phaser_rate=r3((.25/v.step)/(acid?6+v.family:11+v.family*2));
}
export function air400(A,kit,parts,move){
  if(!move)return;
  const key=move.psy?'phrased':'written';
  const plans=(A.canePlan??={})[key]??=guide(A,kit,parts,move.psy);
  for(const p of parts){
    const v=plans[p.id];if(!v||!p.playing)continue;
    if(move.psy&&FX.has(p.id)){
      if(v.line)p.pattern=v.line;
      if(p.shep>0)p.shep=0;
      if(v.live&&p.pitch_env){
        if(p.id!=='bubble'||p.pitch_time>.16)p.pitch_env=r3(Math.min(12,Math.abs(p.pitch_env)));
        if(p.pitch_time>0)p.pitch_time=r3(Math.min(p.pitch_time,v.step*1.25));
      }
    }
    if(move.dub)dub(p,v);
    if(move.voice)voice(p,v);
    if(move.air)spatial(p,v);
  }
}
