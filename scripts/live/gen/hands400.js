import {clamp,hashOf,r3,r4,tok} from './seed.js';

const skin=/^(?:congahi|congalo|bongo|rim|wood(?:_[abg])?|skank)$/;
const metal=/^(?:hat|ohat|shaker|ride)$/;
const hit=t=>/^[XxogDd]$/.test(t);
const main=t=>/^[XxDd]$/.test(t);
const note=t=>/^[a-g]b?\d/.test(t);
const free=t=>t==='.';
const strong=t=>t==='X'||t==='x';
const plain=t=>strong(t)||t==='o';
const loose=t=>note(t)&&!/[~+]/.test(t);
const gate=(a,i)=>{let n=1;while(a[i+n]==='-')n++;return n};
const turn=(a,i,j)=>{const t=a[i];a[i]=a[j];a[j]=t};

function lowVoice(C,bass){
  const {A,N,low,drum:D,mids,p,seed}=C;
  for(let i=0;i<N;i++)if(low[i]==='-'&&(i===0||free(low[i-1])))low[i]='.';
  const mid=new Uint8Array(N);
  for(const {line} of mids)for(let i=0;i<N;i++)if(!free(line[i]))mid[i]=1;
  const {name,bpm}=A.x,peak=name==='peak',open=name==='groove'||peak||name==='lock';
  const span=15000/bpm,tail=(bass.r??.05)*1000;
  const room=(tail+span*.25)/span, hold=p.space+(peak?-.12:.07);
  const sn=D.snare||[],kick=D.kick||[];
  if(open)for(let start=0;start<N-16;start+=16){
    const b=start>>4,u=b%4,phrase=b>>2,end=start+16;
    const cell=p.motif[(u+(seed&3))%4],late=(phrase+seed)%2;
    const voice=(p.motif[(phrase+1)%4]+u+late)%4;
    let first=-1,last=-1,moved=false;
    for(let i=start;i<end;i++){
      if(!note(low[i]))continue;
      if(first<0)first=i;
      last=i;
      if(moved||u===3||!loose(low[i])||low[i-1]?.includes('~')||low[i+1]?.includes('~'))continue;
      const beat=(i-start)>>2,n=gate(low,i);
      if(n!==1||i===0||i===end-1||i===start&&b%4===0)continue;
      const answer=main(sn[i-1])||main(sn[i-2]);
      const prompt=mid[i]||hit(kick[i])||main(sn[i])||answer&&!late;
      if(!prompt&&(u!==2||beat!==voice))continue;
      const want=answer?(late?1:3):u===2?3:cell;
      let at=i,weight=prompt?-2:0;
      for(let j=Math.max(i-2,start+1);j<=Math.min(i+2,end-2);j++){
        if(j%4===0||hit(kick[j])||hit(sn[j])||mid[j]||!free(low[j]))continue;
        if(j-1!==i&&!free(low[j-1])||j+1!==i&&!free(low[j+1]))continue;
        if(hit(kick[j+1])&&room>.8||!late&&main(sn[j-1]))continue;
        const v=(j%4===want?4:0)+(j%4===2?1:0)-(hit(kick[j+1])?room:0)-Math.abs(j-i)*.65;
        if(v>weight){at=j;weight=v}
      }
      if(at!==i){turn(low,i,at);moved=true;if(first===i)first=at;last=at;if(at>i)i=at}
    }
    if(last<0)continue;
    for(const i of first===last?[first]:[first,last]){
      const n=gate(low,i);
      if(!loose(low[i])||i+n>end||low[i-1]?.includes('~')||low[i+n]?.includes('~'))continue;
      const close=i===last,landing=u===3&&close,edge=landing&&i>=end-5;
      let target=n;
      if(edge)target=late?Math.max(1,Math.min(n,end-i-2)):Math.min(4,end-i);
      else if(close&&main(sn[i-1])&&late)target=Math.max(1,n-1);
      else if(u===0&&i===first&&hold>.42)target=Math.max(2,n);
      else if(u===2&&close&&hold<.5&&n>1)target=n-1;
      else if(close&&n>1&&hit(kick[i+n])&&room>.7&&!landing)target=n-1;
      if(target<n)low.fill('.',i+target,i+n);
      for(let j=i+n;j<i+target&&j<end;j++){
        if(!free(low[j])||mid[j]||hit(kick[j])||main(sn[j])||(!edge||late)&&(hit(kick[j+1])||note(low[j+1])))break;
        low[j]='-';
      }
    }
  }
  bass.pattern=low.join(' ');
}

function answers(C){
  const {low,mids,drum:D,N,p}=C;
  const busy=new Uint8Array(N);
  for(const {line} of mids)for(let i=0;i<N;i++)if(!free(line[i]))busy[i]++;
  for(const {part,line} of mids){
    for(let i=0;i<N;i++){
      if(!note(line[i]))continue;
      const n=gate(line,i),end=(i|15)+1;
      if(!loose(line[i])||i+n>end||line[i-1]?.includes('~')||line[i+n]?.includes('~'))continue;
      const collision=!free(low[i])||busy[i]>1;
      const held=low[i]==='-'||low[i-1]==='-';
      if(!collision&&!held)continue;
      for(let k=i;k<i+n;k++)busy[k]--;
      const limit=held&&n<=2?1:n;
      let best=i,len=limit,score=collision?-Infinity:0;
      if(collision){
        const aim=p.motif[((i>>4)+(part.id==='midbass_ans'?2:0))%4];
        let left=i,right=i+n;
        while(left>end-16&&free(line[left-1]))left--;
        while(right<end&&free(line[right]))right++;
        for(let j=left;j<right;j++){
          if(j===i||!free(low[j])||busy[j]||hit(D.kick?.[j])||main(D.snare?.[j]))continue;
          if(j===0||j===N-1||j-1!==i&&note(line[j-1])||j+1!==i&&note(line[j+1]))continue;
          let size=1;
          while(size<limit&&j+size<right&&free(low[j+size])&&!busy[j+size])size++;
          const s=(j%4===aim?1.6:0)+(j>i?1:0)+(low[j-1]==='-'?2:0)+(j%4===0?-4:0)+size*.5-Math.abs(j-i)*.68;
          if(s>score){best=j;len=size;score=s}
        }
      }
      if(i!==best||len!==n){const t=line[i];line.fill('.',i,i+n);line[best]=t;line.fill('-',best+1,best+len)}
      for(let j=best;j<best+len;j++)busy[j]++;
      if(best>i)i=best+len-1;
    }
    part.pattern=line.join(' ');
  }
}

function ghosts(C){
  const {drum:D,N,occupied,seed,p,A}=C,sn=D.snare;
  if(!sn||A.x.name==='break')return;
  const call=(seed>>3)&1;
  for(let a=0;a<N-16;a+=16){
    const b=a>>4,beat=a+(((b&1)^call)?12:4);
    if(!strong(sn[beat]))continue;
    const edge=b%p.cycle===p.cycle-1;
    const dst=beat+(edge?-3:b%4===2?-1:b%2?2:-2);
    if(!free(sn[dst])||occupied[dst]||hit(D.kick?.[dst]))continue;
    let from=-1;
    for(let i=a+1;i<a+16;i++){
      if(sn[i]!=='o'||i%8===4||Math.abs(i-beat)>6)continue;
      if(!edge&&!occupied[i]&&!main(D.kick?.[i])&&b%4!==2)continue;
      if(hit(sn[dst-1])&&dst-1!==i||hit(sn[dst+1])&&dst+1!==i&&dst+1!==beat)continue;
      if(dst+1===beat&&!hit(sn[i-1])&&!hit(sn[i+1]))continue;
      from=i;break;
    }
    if(from>=0)turn(sn,from,dst);
  }
}

function palms(C,skins){
  const {drum:D,occupied,N,upper,p,A,seed}=C;
  const sn=D.snare||[],hands=new Uint8Array(N);
  for(const id of skins)for(let i=0;i<N;i++)if(hit(D[id][i]))hands[i]++;
  for(let h=0;h<skins.length;h++){
    const id=skins[h],row=D[id],wood=id.startsWith('wood'),lo=id==='congalo';
    for(let a=0;a<N-16;a+=16){
      const b=a>>4,u=b%4,change=wood&&A.out.chords?.[b+1]?.change;
      const side=(seed+h+(b>>1))%2,ask=b%2===0;
      let best=-1,from=-1,rank=-Infinity;
      for(let i=a;i<a+16;i++){
        if(!plain(row[i]))continue;
        const clash=main(sn[i])||hands[i]>1;
        if(!clash&&!change&&!lo&&u!==2&&!(ask&&occupied[i]))continue;
        const motif=p.motif[(u+h)%4],phase=(i-a)%8;
        const aim=change?a+15:lo?a+8+motif:u===2?i+(side?1:-1):a+(phase<3?3:phase<6?6:0)+(i-a>=8?8:0);
        for(let j=Math.max(i-(clash?7:3),a+1);j<=Math.min(i+(change?6:clash?7:3),a+15);j++){
          if(j%4===0||occupied[j]||hands[j]||hit(sn[j])||hit(D.kick?.[j])||upper[j])continue;
          if(j-1!==i&&hit(row[j-1])||j+1!==i&&hit(row[j+1]))continue;
          if(!clash&&!change&&!lo&&j!==aim)continue;
          const echo=upper[j-2]||upper[j-3],copy=upper[j-16]&&j%4!==0;
          const s=(clash?18:0)+(echo&&lo?6:0)+(copy&&!ask?3:0)+(j===aim?4:0)+(j%4===motif?1:0)-Math.abs(j-i)*.62;
          if(s>rank){rank=s;best=j;from=i}
        }
      }
      if(rank>0){turn(row,from,best);hands[from]--;hands[best]++}
    }
    for(let i=0;i<N;i++){
      if(!plain(row[i]))continue;
      if(main(sn[i])||hands[i]>1){
        for(const d of [2,-2,3,-3,1,-1,5,-5]){
          const j=i+d;
          if((i>>4)!==(j>>4)||j%4===0||hit(sn[j])||hands[j]||occupied[j]||hit(D.kick?.[j])||upper[j])continue;
          if(j-1!==i&&hit(row[j-1])||j+1!==i&&hit(row[j+1]))continue;
          turn(row,i,j);hands[i]--;hands[j]++;break;
        }
      }
      if(strong(row[i])&&strong(row[i-1]))row[i]='o';
    }
  }
  return hands;
}

function bright(C,hands,id){
  const {drum:D,N,p,occupied,upper,seed}=C;
  const row=D[id],shake=id==='shaker',hat=id==='hat',sn=D.snare||[];
  const cross=(seed>>>6)%3,reverse=p.wood>.5;
  for(let a=0;a<N;a+=16){
    const b=a>>4,u=b%4,edge=b%p.cycle===p.cycle-1;
    const motif=p.motif[(u+(seed&3))%4];
    let count=0,best=-1,src=-1,srcRank=Infinity,dstRank=-Infinity;
    for(let i=a;i<a+16;i++){
      if(!plain(row[i]))continue;
      const q=i-a;
      const air=occupied[i]||main(sn[i])||(!hat&&main(D.hat?.[i]))||upper[i];
      const group=cross===0?[0,3,6].includes((q+8-(seed&1))%8):cross===1?(i%48)%12===motif:q%4===motif;
      const reply=shake?(reverse?q%4===1:q%4===3):b%2&&hands[i-2];
      const rank=(air?-12:0)+(reply?4:0)+(group?3:0)+(q%4===2?2:0)+(occupied[i-1]?1:0)+(edge&&q>=13?-8:0)+((q>>2)===(u+motif)%4?1:0);
      if(strong(row[i])){
        count++;
        if(rank<srcRank){src=i;srcRank=rank}
      }
      if(!air&&row[i]!=='X'&&rank>dstRank){best=i;dstRank=rank}
    }
    if(src>=0&&best>=0&&srcRank+1<dstRank&&(row[best]==='o'||row[src]==='X'))turn(row,src,best);
    for(let i=a;i<a+16;i++)if(strong(row[i])){
      if((hat||id==='ohat')&&occupied[i]||!hat&&main(D.hat?.[i])||edge&&i>=a+14&&count>1){row[i]='o';count--}
    }
  }
}

function touch(C,kit,id){
  const {A,p,N,drum:D,upper,seed}=C,lane=kit.hits[id],fx={...lane.fx};
  const hand=skin.test(id),sn=id==='snare',hat=id==='hat',sh=id==='shaker',oh=id==='ohat',step=15/A.x.bpm;
  const drive=kit.push??0,drag=drive*22,wrist=(seed&4)!==0;
  let gap=N,prev=-N,fast=0,near=0,total=0;
  for(let i=0;i<N;i++)if(hit(D[id][i])){
    const d=i-prev;
    gap=Math.min(gap,d);fast+=+(d<=2);total++;prev=i;
    if(upper[i+1]||main(D.snare?.[i+1])||oh&&hit(D.hat?.[i+1]))near++;
  }
  if(!total)return;
  const pace=fast/total,room=near/total,peak=A.x.name==='peak';
  const depth=(.16+.28*p.pocket)*(1-.34*pace);
  const lean=sn?10:hand?4+3*p.wood-pace*2:sh?3+3*p.space:oh?3:1+p.tension*2;
  const hm=sn?.62:hand?1.08:.87;
  const swing=sn?.026:hand?depth*(wrist?1:.23):sh?depth*(wrist?.46:1):depth*.7;
  if(!hat&&kit.push==null)fx.sw=r3(clamp(swing,0,.36));
  fx.hm=hm;
  const lag=(kit.push??fx.sw??kit.swing??0)*step*500;
  fx.nu=r3(clamp(lean-.25*hm,0,Math.max(0,step*420-lag-2.5*hm))-drag);
  if(sn){fx.hv=r3(Math.min(.09,fx.hv??.09))}
  if(hand){fx.hv=r3(.06+.042*p.wood);fx.pan=r3(Math.min(.09,fx.pan??.08))}
  if(hat)fx.pan=r3(Math.min(.045,fx.pan??.045));
  if(sh||oh){fx.p=r3((wrist?1:-1)*(sh?.38:.26));fx.pan=sh?.13:.08}
  const out={...lane,fx};
  for(const t of ['X','x','o'])if(Array.isArray(lane[t]))out[t]=lane[t].map(v=>{
    if(!v?.p)return v;
    const q={...v.p};
    if(hat||oh){
      const wide=peak?1.045+p.lift*.055:A.x.name==='break'?1.06:.96;
      if(q.d>0)q.d=r4(Math.min(q.d*wide*(1-.28*room),step*(oh?1.38:.78),gap*step*.76));
      if(q.nw!=null)q.nw=r3(clamp(q.nw+(peak?.028:-.014)*p.wood,0,1));
    }
    if(sh&&q.dens>0)q.dens=r3(q.dens*(.92+.14*pace));
    if(hand){
      const pressure=.4*pace+.35*p.wood+.25*p.lift;
      const duration=gap>=3?1+.08*p.space:1-.15*pressure;
      for(let k=0;k<=4;k++){
        if(q['mt'+k]>0)q['mt'+k]=r4(q['mt'+k]*duration);
        if(q['mf'+k]>0&&q['mf'+k]<2000)q['mf'+k]=r3(q['mf'+k]*(1+.024*(pressure-.5)));
      }
    }
    if(sn&&q.tone!=null)q.tone=r3(clamp(q.tone*(.98+.04*p.wood),0,1));
    return {...v,p:q};
  });
  kit.hits[id]=out;
}

export function hands400(A,kit,bass){
  const p=A.pulse,T=kit.A?.tracks,N=A.x.bars*16;
  if(!p||!T||!N||(A.g.steps??16)!==16||!(A.x.bpm>0))return;
  const drum={},skins=[],tops=[];
  for(const id in T){
    if(id!=='kick'&&id!=='snare'&&!skin.test(id)&&!metal.test(id))continue;
    if(kit.A.rings?.[id]||!kit.hits[id]||T[id].length!==A.x.bars)continue;
    const row=T[id].join(' ').split(' ');
    if(row.length!==N)continue;
    drum[id]=row;
    if(skin.test(id))skins.push(id);
    if(metal.test(id))tops.push(id);
  }
  if(!drum.kick)return;
  const low=bass.playing?tok(bass.pattern):Array(N).fill('.');
  if(low.length!==N)return;
  const mids=[],upper=new Uint8Array(N),occupied=new Uint8Array(N);
  for(const part of A.out.parts??[]){
    if(!part.pattern||part.playing===false||(part.grid??4)!==4)continue;
    if(!/^(midbass|midbass_ans|acid|reed|dew|bubble|screech|zapfx)$/.test(part.id))continue;
    const line=tok(part.pattern);
    if(/^midbass/.test(part.id)){
      if(line.length===N)mids.push({part,line});
    }else for(let i=0;i<N;i++)if(note(line[i%line.length]))upper[i]=1;
  }
  const C={A,p,N,drum,low,mids,upper,occupied,seed:hashOf(A.cyc,p.seed,'wrist')};
  if(bass.playing){lowVoice(C,bass);answers(C)}
  for(let i=0;i<N;i++)if(note(low[i]))occupied[i]=1;
  for(const {line} of mids)for(let i=0;i<N;i++)if(note(line[i]))occupied[i]=1;
  ghosts(C);
  const hands=palms(C,skins);
  const tracks={...T};
  for(const id of ['hat','ohat','ride','shaker'])if(drum[id])bright(C,hands,id);
  for(const id of [...skins,...tops,'snare'])if(drum[id]){
    touch(C,kit,id);
    tracks[id]=T[id].map((_,b)=>drum[id].slice(16*b,16*b+16).join(' '));
  }
  kit.A.tracks=tracks;
  if(kit.gaps!=null&&bass.playing)kit.gaps=low.map(t=>free(t)?'.':'x').join('');
  if(kit.holes!=null&&drum.snare)kit.holes=drum.snare.map(t=>free(t)?'.':'x').join('');
}
