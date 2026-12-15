import { NAMES, clamp, hashOf, tok } from './seed.js';

const mod=(v,m)=>(v%m+m)%m;
const pc=n=>mod(n,12);
const spell=n=>NAMES[pc(n)]+(Math.floor(n/12)-1);
const note=/^([a-g]b?)([0-9])$/;
const rhythm=[[0,3,6],[0,2,6],[0,3,5],[0,2,5],[0,4,7],[0,2,7]];
const roles=['pursuit','contrary','imitation','interruption','restraint'];
const endStyle=['clipped','hanging','delayed','answered','settled'];
const aim=[68,74,70,72,66];
const act=['chases the low line','turns against the upper chord','quotes its last reply','cuts across the answer','waits for the bass'];

function read(part,size){
  if(!part?.pattern||(part.grid||4)!==4)return null;
  const line=tok(part.pattern), hits=[];
  if(line.length!==size)return null;
  for(let i=0;i<size;i++){
    const t=line[i];if(t==='.'||t==='-')continue;
    const tag=t.match(/[?!~]+$/)?.[0]??'', chord=t.slice(0,t.length-tag.length).split('+');
    const keys=[];
    for(const token of chord){
      const m=note.exec(token);if(!m||NAMES.indexOf(m[1])<0)return null;
      keys.push(12*(1+Number(m[2]))+NAMES.indexOf(m[1]));
    }
    const at=i;
    while(line[i+1]==='-')i++;
    hits.push({at,len:i-at+1,keys,tag,locked:tag.includes('~')||!!hits[hits.length-1]?.tag.includes('~')});
  }
  return hits.length?{part,line,hits}:null;
}
function finish(v){
  if(!v)return;
  const {hits,line,part}=v;
  line.fill('.');
  for(const h of hits){
    line[h.at]=h.keys.map(spell).join('+')+h.tag;
    line.fill('-',h.at+1,h.at+h.len);
  }
  part.pattern=line.join(' ');
}
function story(A){
  const {g,pulse,cyc}=A, seed=hashOf(g.seed,'cane',cyc), song=mod(cyc,60);
  const role=mod(song*3+hashOf(g.seed,'answer'),5), hand=mod(song*5+hashOf(g.seed,'cell'),6);
  const dir=role===1||role===4?-1:1, stride=dir*(2+((seed>>>2)+pulse.motif[1])%3);
  const release=mod(song*3+Math.floor(song/12)+Math.floor(g.track_info?.hue??0),5);
  const home=aim[role]+pulse.motif[2]-2, tag=(seed>>>6)%3;
  const span=clamp(pulse.cycle,4,16), apex=.47+.07*((seed>>>13)%5);
  const interval=[0,stride,stride-dir], offsets=rhythm[hand].slice();
  const answer=mod(Math.floor(song/6)*7+hashOf(g.seed,'breath'),10);
  return {role,answer,relation:roles[role],interval,offsets,home,span,apex,release,ending:endStyle[release],landing:tag,
    premise:`A ${dir>0?'rising':'falling'} ${offsets[1]}+${offsets[2]-offsets[1]} hook ${act[role]} and leaves a ${endStyle[release]} ending.`,
    cueBars:[],leadSteps:[],path:[],turns:0,bassAnswers:0,transfers:0};
}
function harmony(A,c){
  const {x,g,out}=A, scale=g.scale,L=scale.length, arc=(g.arc??[]).map(a=>a.name??a), k=mod(x.idx,arc.length||1);
  const peak=arc.lastIndexOf('peak'), up=peak>=0&&k>=peak;
  const tonic=Math.round(69+12*Math.log2(g.root_hz/440))+(g.track_info?.transpose??0)+(up?2:0);
  const pitch=d=>tonic+scale[mod(d,L)]+12*Math.floor(d/L);
  const bars=[];
  for(let b=0;b<x.bars;b++){
    const q=out.chords[b], root=pc(pitch(q.degree??0)), pcs=[];
    let bits=0;
    for(const d of q.tones){
      const n=pc(pitch(d));if(!(bits&(1<<n)))pcs.push(n);
      bits|=1<<n;
    }
    if(!b||bits!==bars[b-1].bits||root!==bars[b-1].root)c.path.push([b+1,root,q.quality??'',root===pc(tonic)?'home':bits&(1<<pc(tonic))?'pivot':'away']);
    bars.push({root,bits,pcs,d:q.degree??0});
  }
  const after=arc[k-1]==='break', before=arc[k+1]==='break', open=x.name==='break', high=x.name==='peak', end=x.name==='outro';
  const target=pc(tonic+(k+1===peak?2:0));
  return {tonic:pc(tonic),target,pitch,bars,after,before,open,high,end,finalPeak:k===peak};
}
function shared(h,H){
  const b=h.at>>4, z=(h.at+h.len-1)>>4;
  let bits=H.bars[b].bits;
  for(let j=b+1;j<=z;j++)bits&=H.bars[j].bits;
  return bits||H.bars[b].bits;
}
function fit(bits,target,lo,hi,avoid=-1){
  let best=Infinity,choice=null;
  for(let n=lo;n<=hi;n++)if((bits>>pc(n))&1){
    const cost=Math.abs(n-target)+(n===avoid?4:0);
    if(cost<best){best=cost;choice=n;}
  }
  return choice;
}
function put(h,H,target,lo,hi,want,avoid){
  if(!h||h.locked||h.keys.length!==1)return;
  const bits=shared(h,H), held=want!=null?bits&(1<<pc(want)):0;
  const n=fit(held||bits,target,lo,hi,avoid)??fit(bits,target,lo,hi);
  if(n!=null){h.keys[0]=n;h.changed=true;}
}
function call(v,H,c,drums,bass){
  if(!v)return;
  const hits=v.hits, n=hits.length;
  if(!H.end&&n>=6){
    const set=(i,at)=>place(v,i,at,drums,bass);
    set(1,hits[0].at+c.offsets[1]);
    set(2,hits[0].at+c.offsets[2]);
    set(3,17+c.answer%3);
    set(4,23+[0,2,3,4][Math.floor(c.answer/3)]);
    set(5,33+(c.answer+2)%3);
  }
  if(H.end&&n>=3){
    const h=hits[n-1];
    if(c.release===2)place(v,n-1,h.at+2,drums,bass);
    if(c.release===0)place(v,n-1,h.at-2,drums,bass);
    if(c.release===3&&!h.tag&&!h.locked)h.tag='?';
  }
  for(let i=0;i<n;i++){
    const h=hits[i],ch=H.bars[h.at>>4];
    const close=i===n-1, head=!i||i===3&&!H.end;
    const dir=i>=3&&H.end?-1:1;
    const d=[0,c.interval[1],c.interval[2],0,c.interval[1],-1,0,1][i%8]*dir;
    let want=pc(H.pitch(ch.d+d));
    if(close)want=H.end&&c.release%2?ch.pcs[ch.pcs.length-1]:ch.root;
    else if(head)want=H.tonic;
    const mid=H.end?60+c.landing:clamp(c.home-11,56,62);
    const trend=mid+(H.pitch(ch.d+d)-H.pitch(ch.d))*.78;
    put(h,H,head||close?mid:trend,51,72,want,head?null:hits[i-1]?.keys[0]);
  }
}
function place(v,index,at,drums,bass,other){
  const a=v.hits[index],l=v.hits[index-1],r=v.hits[index+1];
  if(!a||a.locked||at===a.at||at<0||!Number.isInteger(at))return false;
  if((at>>4)!==(a.at>>4)||((at+a.len-1)>>4)!==(at>>4)||((a.at+a.len-1)>>4)!==(at>>4))return false;
  if((l&&l.at+l.len>=at)||(r&&at+a.len>=r.at))return false;
  if(at%4===0||drums[at]||other?.[at]||/^[a-g]/.test(bass?.[at]??''))return false;
  a.at=at;return true;
}
function melody(v,A,H,c,drums,bass){
  if(!v)return null;
  const {x,pulse}=A,{hits,line}=v, voice=new Int16Array(line.length);
  const crown=H.high?hits.reduce((a,b)=>a.keys[0]>=b.keys[0]?a:b):null;
  if(crown)crown.locked=true;
  const hi=crown?Math.min(85,crown.keys[0]-1):83;
  const center=clamp(c.home+(H.high?3:H.open?-3:0),64,78);
  const span=c.span*16, reveal=H.after?0:(pulse.motif[0]-1)*8;
  const gap=H.open?2:1;
  let i=0,cell=0;
  for(let s=0;s<line.length;s+=span){
    const end=Math.min(s+span,line.length),start=i;
    while(i<hits.length&&hits[i].at<end)i++;
    if(i<=start)continue;
    const phase=(s+span*.5)/line.length, apex=H.high&&Math.abs(phase-c.apex)<span*.5/line.length;
    const reverse=H.open||H.after&&cell===0||cell%4===2;
    const mid=center+(apex?2:cell%4===3?-3:0)+Math.round((pulse.lift-.5)*4);
    const aimAt=cell===0?s+reveal:s+(c.role===3?span*.4:cell%2?span*.24:0);
    let at=-1,score=Infinity;
    for(let j=start;j+2<i;j++){
      const a=hits[j],b=hits[j+1],d=hits[j+2];
      if(a.locked||b.locked||d.locked||d.at-a.at>40)continue;
      const cost=.11*Math.abs(a.at-aimAt)+.32*Math.abs(d.at-a.at-gap*c.offsets[2])+(j&&a.at-hits[j-1].at<3?4:0);
      if(cost<score){score=cost;at=j;}
    }
    if(at>=0){
      const a=hits[at],b=hits[at+1],d=hits[at+2];
      const ch=H.bars[a.at>>4], first=cell===0||apex||H.after, dir=reverse?-1:1;
      const anchor=first?ch.root:ch.pcs[(c.landing+(cell>>1))%ch.pcs.length];
      put(a,H,mid,57,hi,anchor);
      const dist=(H.pitch(ch.d+c.interval[1])-H.pitch(ch.d))*dir;
      const step=dist>0?-1:1;
      const earlier=cell%4===1&&c.role===0?1:0;
      const one=a.at+Math.max(2,gap*c.offsets[1]-earlier),two=a.at+gap*c.offsets[2];
      if(two>d.at)place(v,at+2,two,drums,bass);
      place(v,at+1,one,drums,bass);
      if(two<d.at)place(v,at+2,two,drums,bass);
      put(b,H,a.keys[0]+dist,57,hi,null,a.keys[0]);
      put(d,H,b.keys[0]+step*2,57,hi,null,b.keys[0]);
      const short=b.len===1&&b.at%4&&d.at===b.at+2&&a.at>>4===d.at>>4;
      if(short&&b.changed&&d.changed&&H.pitch(1)-H.pitch(0)===1&&pc(d.keys[0])===H.tonic&&d.keys[0]+1<=hi)b.keys[0]=d.keys[0]+1;
      if(b.changed&&a.keys[0]===b.keys[0]&&b.tag==='')b.tag='?';
      c.cueBars.push((a.at>>4)+1);
    }
    const last=hits[i-1], prev=hits[i-2], ch=H.bars[last.at>>4];
    let target=ch.pcs[(c.landing+(cell&1))%ch.pcs.length],home=mid;
    if(i===hits.length&&H.before){target=H.tonic;home=62;}
    else if(i===hits.length&&H.open){target=ch.pcs.find(p=>[1,2,10,11].includes(pc(p-H.target)))??ch.root;}
    else if(apex||i===hits.length&&c.release%2===0)target=ch.root;
    else if(!last.locked&&bass&&prev&&c.role!==2){
      const stop=Math.min(last.at+last.len+6,hits[i]?.at??line.length,line.length);
      for(let u=last.at+last.len+1;u<stop;u++){
        const m=note.exec((bass[u]??'').replace(/[!?~]/g,''));if(!m)continue;
        const low=NAMES.indexOf(m[1]);
        if(low<0||!(ch.bits&(1<<low)))continue;
        const lean=ch.pcs.find(p=>[2,3,5,7,9,10].includes(pc(p-low)));
        if(lean!=null){target=lean;c.bassAnswers++;}break;
      }
    }
    if(!last.changed||i===hits.length)put(last,H,home,57,hi,target,prev?.keys[0]);
    if(prev&&i===hits.length&&H.open&&c.role===3&&!prev.changed&&!prev.locked)put(prev,H,mid+3,57,hi,ch.pcs[1]);
    cell++;
  }
  if(bass)for(let j=0;j+1<hits.length;j++){
    const h=hits[j];if(!h.changed||h.locked||h.keys.length!==1)continue;
    const end=h.at+h.len, stop=Math.min(end+6,hits[j+1].at,bass.length);
    for(let u=end+1;u<stop;u++){
      const m=note.exec(bass[u].replace(/[!?~]/g,''));if(!m)continue;
      const low=NAMES.indexOf(m[1]),key=h.keys[0];
      const consonant=n=>[2,3,5,7,9,10].includes(pc(n-low));
      if(low<0||consonant(key))break;
      const bits=shared(h,H);
      for(const d of [1,-1,2,-2,3,-3,4,-4]){
        const n=key+d;
        if(n<57||n>hi||!(bits&(1<<pc(n)))||!consonant(n)||n===hits[j-1]?.keys[0]||n===hits[j+1].keys[0])continue;
        h.keys[0]=n;c.bassAnswers++;break;
      }
      break;
    }
  }
  for(const h of hits){
    if(h.changed)c.leadSteps.push(h.at);
    for(let j=0;j<h.len;j++)voice[h.at+j]=h.keys[0];
  }
  return voice;
}
function counter(v,H,c,lead,drums,bass){
  if(!v)return;
  const {hits}=v;
  let prev=62, hand=0;
  for(let i=0;i<hits.length;i++){
    const h=hits[i],b=h.at>>4,ch=H.bars[b];
    if(h.locked)continue;
    const pivot=v.part.id==='pivot', busy=!!lead?.[h.at];
    if(!pivot&&busy){
      const choices=c.role===3?[-2,1,2,-1]:[2,1,3,-2,-1];
      for(const d of choices)if(place(v,i,h.at+d,drums,bass,lead)){c.turns++;break;}
    }
    let j=h.at-1;
    while(j>=0&&j>=h.at-16&&!lead?.[j])j--;
    const when=j>=0&&j>=h.at-16&&lead?.[j]?j:-1;
    const phrase=Math.floor(b/c.span), sign=phrase%2?1:-1;
    const room=pivot?62:clamp(c.home-9,59,67);
    const step=c.interval[hand%3]*sign;
    let aim=room+.45*(prev-room)+step, want;
    if(pivot&&!i){want=H.tonic;aim=62;}
    else if(pivot&&i===hits.length-1)want=ch.pcs.find(p=>pc(p-H.target)===10||pc(p-H.target)===2)??ch.root;
    else if(when>=0&&h.at-when<=4&&(c.role===2||H.open&&phrase%2===0)){
      const caller=lead[when];
      if(caller>=54&&caller<=72&&(shared(h,H)&(1<<pc(caller)))){want=pc(caller);aim=caller;c.transfers++;}
    }else if(when>=0){
      const distance=lead[when]-c.home;
      aim+=clamp((c.role===0?distance:-distance)*.65,-5,5);
    }
    if(!pivot&&i>0&&c.role===2&&hand%3===1){
      const at=hits[i-1].at+c.offsets[1];
      if(Math.abs(at-h.at)<=3)place(v,i,at,drums,bass,lead);
    }
    put(h,H,aim,54,72,want,prev);
    prev=h.keys[0];hand++;
  }
}
function pad(v,H,c,lead){
  if(!v)return;
  let prior=null;
  for(const h of v.hits){
    if(h.locked)continue;
    const b=h.at>>4,ch=H.bars[b],n=h.keys.length,prev=prior;
    if(n<2||n>5)continue;
    const chord=ch.pcs.slice().sort((a,b)=>a-b);
    if(!chord.length)continue;
    const common=shared(h,H), early=H.after&&b<4;
    const arc=Math.max(0,1-Math.abs(b/H.bars.length-c.apex)*4), open=H.high||early;
    const width=(open?15:H.open?9:11)+(n-3)*2+arc*(open?3:1);
    const turn=(Math.floor(b/4)+c.role)%4, contour=[0,3,1,-2][turn];
    const low=(c.role%2?55:53)+(H.open?3:0);
    let hook=0;
    if(lead)for(let k=h.at;k<h.at+Math.min(12,h.len);k++)if(lead[k]){hook=lead[k];break;}
    const high=low+width+contour-(hook?clamp(.42*(hook-c.home),-3,3):0);
    let best=Infinity,take=null;
    for(let r=0;r<chord.length;r++){
      const keys=[];
      for(let k=0;k<n;k++){
        const floor=k?keys[k-1]+1:49;
        keys.push(floor+pc(chord[(r+k)%chord.length]-floor));
      }
      for(let variant=0;variant<=(n+1);variant++){
        const line=keys.slice();
        if(variant>n)for(let k=0;k<n;k++)line[k]+=12;
        else if(variant){line[variant-1]+=12;line.sort((a,b)=>a-b);}
        if(line[n-1]>81)continue;
        let cost=Math.abs(line[0]-low)+.95*Math.abs(line[n-1]-high)+.76*Math.abs(line[n-1]-line[0]-width);
        if(!(common&(1<<pc(line[0]))))cost+=4;
        if(c.role%2===0&&pc(line[0])===ch.root)cost-=2.6;
        if((turn===1||early)&&pc(line[n-1])===pc(H.pitch(ch.d+c.interval[1])))cost-=3;
        if(early&&ch.pcs.includes(pc(ch.root+7))&&pc(line[n-1]-ch.root)===7)cost-=3;
        for(let k=0;k<n;k++){
          const p=line[k], same=prev?.[k];
          if(k&&p===line[k-1]){cost=Infinity;break;}
          if(k&&p-line[k-1]<=2&&p<62)cost+=10;
          if(hook&&Math.abs(hook-p)<=1)cost+=4;
          if(same!=null){
            const leap=Math.abs(same-p);
            cost+=(k===n-1?.36:.78)*leap+(leap===0?-2:0)+Math.max(0,leap-6);
            if(k&&leap&&prev[k-1]-line[k-1]===same-p)cost+=.85;
          }
        }
        if(cost<best){best=cost;take=line;}
      }
    }
    if(take){h.keys=take;prior=take;}
  }
}
export function phrase400(A){
  const {x,out,g,pulse}=A;
  if(!pulse||!Number.isInteger(A.cyc)||!g?.scale?.length||!(g.root_hz>0)||!out?.parts||out.chords?.length!==x.bars||!out.chords.every(q=>q?.tones?.length))return A;
  const c=A.colour=story(A),H=harmony(A,c),size=x.bars*16;
  const take=id=>read(out.parts.find(p=>p.id===id),size);
  const reed=take('reed'),acid=take('acid'),dew=take('dew'),pivot=take('pivot'),bed=take('bed');
  const bass=out.bass?.pattern?tok(out.bass.pattern):null,drums=new Uint8Array(size);
  if(acid||dew||reed)for(const name of ['kick','snare']){
    const rows=out.tracks?.[name]??[];
    for(let b=0;b<rows.length&&b<x.bars;b++){
      if(!rows[b])continue;
      const row=tok(rows[b]);if(row.length!==16)continue;
      for(let u=0;u<16;u++)if(row[u]!=='.')drums[b*16+u]=1;
    }
  }
  call(reed,H,c,drums,bass);
  const lead=melody(acid,A,H,c,drums,bass);
  counter(dew,H,c,lead,drums,bass);
  counter(pivot,H,c,lead,drums,bass);
  pad(bed,H,c,lead);
  for(const v of [reed,acid,dew,pivot,bed])finish(v);
  return A;
}
