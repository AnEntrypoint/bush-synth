import { clamp, r3, r4, tok } from './seed.js';

const note = x => /^[a-g]/.test(x);
const strike = x => /^[XxogDd]$/.test(x);
const hand = /^(wood(?:_[abg])?|rim|conga(?:hi|lo)|bongo|skank)$/;
const metal = /^(hat|ohat|shaker|ride)$/;
const empty = Array(16).fill('.');
const row = (t,b) => t?.[b] ? t[b].split(' ') : empty;

function pluck(A,bass,p,energy) {
  if (!bass.playing) return;
  const source = A.out.bass?.patch ?? bass;
  const pace = 132 / A.x.bpm;
  const spring = .45*p.pocket + .35*p.lift + .2*energy;
  const shape = source => ({
    a:r4(clamp((source.a ?? .003)*.68 + .00088 + p.wood*.0005,.0018,.004)),
    d:r4(clamp((source.d ?? .165)*pace*(.98 - spring*.16),.104,.23)),
    s:r3(clamp((source.s ?? .19)*(.96 - p.space*.12),.1,.28)),
    r:r4(clamp((source.r ?? .06)*pace*(.91 - p.tension*.21),.029,.065)),
    fd:r4(clamp((source.fd ?? .062)*pace*(.78 + p.wood*.29),.03,.105)),
    envmod:r3(clamp((source.envmod ?? .45)*(.88 + .21*spring),.16,.98)),
    pitch_env:0, drive:0, post_drive:0, reso:.03, delay_wet:0, reverb_wet:0
  });
  Object.assign(bass,shape(source));
  const steps = A.out.bass?.pal_steps;
  if (steps?.length) A.out.bass.pal_steps = steps.map((s,i) => {
    const amp = shape({...source,...s.t});
    const reply = s.space !== 'home' && i%2;
    return {...s,t:{...s.t,...amp,...(reply ? {fd:r4(amp.fd*(.97-.15*p.tension)),d:r4(amp.d*(.93-.05*p.space))} : {})}};
  });
}

function stroke(A,kit,p,energy) {
  const air = .46*p.lift + .36*energy + .18*p.tension;
  const spread = .06 + .13*p.wood;
  for (const id in kit.hits) {
    const skin = hand.test(id), top = metal.test(id), lane = kit.hits[id];
    if (!(skin || top || id==='snare') || !lane || !kit.A.tracks[id]) continue;
    const fx = {...lane.fx};
    const lean = (kit.push ?? 0)*22;
    if (id==='snare') {
      fx.nu = r3(10-lean+clamp(((fx.nu??10)+lean-10)*.3,-1,1));
      kit.hits[id] = {...lane,fx};
      continue;
    }
    const side = (fx.p ?? 0) ? Math.sign(fx.p) : (/lo|_b|rim|ohat|shaker/.test(id) ? -1 : 1)*(p.seed%2 ? 1 : -1);
    const baseSwing = fx.sw ?? kit.swing ?? 0;
    if (skin) fx.sw = r3(clamp(baseSwing + .04*(p.pocket-.24),0,.5));
    fx.nu = r3(clamp((fx.nu ?? 0) + (skin ? (p.pocket-.32)*6 + side*1.25 : 1.5 - 3*p.pocket),-13,13));
    fx.p = r3(clamp((fx.p ?? 0)*.76 + side*(skin ? .16+.15*p.wood : .1),-.6,.6));
    fx.pan = r3(Math.max(fx.pan ?? 0,skin ? spread : spread*.47));
    fx.hv = r3(clamp((fx.hv ?? .07)*.74+.02+.037*p.wood,.055,.15));
    fx.hm = r3(clamp((fx.hm ?? 2)*.76+.5+(skin?1.4:.72)*p.pocket,1,4));
    const out = {...lane,fx};
    for (const token of ['X','x','o']) if (Array.isArray(lane[token])) out[token] = lane[token].map(h => {
      if (!h?.p) return h;
      const q = {...h.p};
      if (top) {
        if (q.d>0) q.d = r4(Math.max(Math.min(.06,q.d),q.d*(132/A.x.bpm)*(.83+.27*air+.09*p.space)));
        if (q.hp>0) q.hp = Math.round(Math.min(Math.max(5000,q.hp),q.hp*(.94+.1*air)));
        if (q.lp>0) q.lp = Math.round(q.lp*(.82+.17*air));
        if (q.base>0) q.base = r3(q.base*(1.01+.05*air-.085*p.wood));
        if (q.nw!=null) q.nw = r3(clamp(q.nw+(p.wood-.5)*.12,0,1));
      } else {
        const ring = .85+.15*p.wood+.09*p.space;
        for (const key in q) if (/^mt\d$/.test(key)) q[key] = r4(q[key]*ring);
      }
      return {...h,p:q};
    });
    kit.hits[id] = out;
  }
}

function low(line,i,kick,sn,hat,block,aim,u,release) {
  const stop = u===3 ? 10 : 16;
  for (let j=0;j<stop;j++) {
    const from=i+j, hit=line[from];
    if (!note(hit) || /[~+]/.test(hit) || line[from-1]?.includes('~')) continue;
    if ((j%4===0 || u===0 && j===1) && !strike(kick[j])) continue;
    let n=1;
    while (line[from+n]==='-') n++;
    if (n>2 || j+n>stop || line[from+n]?.includes('~')) continue;
    const beat = j>>2, start=beat*4, want=start+aim[beat];
    let best=j, value=-100;
    for (let t=start+1;t<=start+3;t++) {
      const to=i+t;
      if (Math.abs(t-j)>2 || t+n>stop || strike(kick[t]) || (t!==j && block[to])) continue;
      if (t<j && (line[to]!=='.' || (j-t>1 && line[to+1]!=='.'))) continue;
      if (t>j && (line[from+n]!=='.' || (t-j>1 && line[from+n+1]!=='.'))) continue;
      const before=t<=j && (note(line[to-1]) || line[to-1]==='-'), after=t>=j && note(line[to+n]);
      if (t!==j && (before || after)) continue;
      const back=sn[t], edge=strike(kick[t+1] ?? kick[0]);
      const score = (t===want ? 4.6 : t%4===2 ? 2.5 : 0) + (j===t ? 1.8 : -.5*Math.abs(t-j))
        - ((before || after) ? 6 : 0) - (edge ? 1.3+release : 0)
        - (strike(back) ? /[Xx]/.test(back) ? 8 : 2.7 : 0) - (/[Xx]/.test(hat[t]) ? 1.5 : 0);
      if (score>value) {best=t; value=score;}
    }
    if (best===j) continue;
    line.fill('.',from,from+n);
    line[i+best]=hit;
    if (n===2) line[i+best+1]='-';
    j=Math.max(j,best+n-1);
  }
}

function reply(r,busy,aim,cue,stop,soft) {
  let source=-1, priority=-Infinity;
  for (let j=1;j<stop;j++) {
    if (soft ? !/^[og]$/.test(r[j]) : !/^[Xxog]$/.test(r[j])) continue;
    if (soft && (j===4 || j===12)) continue;
    const v=(busy[j] ? 8 : 0) + (/[Xx]/.test(r[j]) ? 3 : 0) - Math.abs(cue-j)*.33;
    if (v>priority) {source=j; priority=v;}
  }
  if (source<0) return;
  let best=source, score=0;
  for (let j=1;j<stop;j++) {
    if (j%4===0 || busy[j] || j!==source && r[j]!=='.') continue;
    if ((source!==j-1 && strike(r[j-1])) || (source!==j+1 && strike(r[j+1]))) continue;
    const v=6 + (j===cue ? 4 : (j%4===aim[j>>2] ? 1.8 : 0)) + (busy[j-2] ? 1.8 : 0)
      - Math.abs(cue-j)*.36 - Math.abs(source-j)*.37;
    if (v>score) {best=j; score=v;}
  }
  if (best!==source) {r[best]=r[source]; r[source]='.';}
}

function shimmer(h,busy,aim,focus,space,stop) {
  let first=-1, target=-1, weight=-Infinity, thin=-1, count=0;
  for (let j=0;j<stop;j++) {
    if (!strike(h[j])) continue;
    count++;
    if (h[j]==='g' || h[j]==='o') {
      if (busy[j] && (strike(h[j-1]) || strike(h[j+1]))) thin=j;
    }
    if (h[j]==='x' || h[j]==='X') {
      if (first<0 || h[j]==='X' && h[first]!=='X') first=j;
    }
    if (h[j]!=='x' && h[j]!=='o') continue;
    const v=(busy[j] ? -5 : 2) + (j%4===aim[j>>2] ? 3 : 0) + (busy[j-2] ? 2 : 0) - .37*Math.abs(j-focus);
    if (v>weight) {target=j; weight=v;}
  }
  if (space && count>=5 && thin>=0 && target!==thin && first>=0) h[thin]='.';
  if (first>=0 && target>=0 && weight>0 && first!==target) [h[first],h[target]]=[h[target],h[first]];
}

export function pocket(A,kit,bass) {
  const p=A.pulse, {name,bars,energy=A.out.energy??.55}=A.x;
  if (!p || (A.g.steps ?? 16)!==16) return;
  const drive=name==='groove'||name==='peak'||name==='lock';
  pluck(A,bass,p,energy);
  stroke(A,kit,p,energy);
  if (!drive) return;
  const t={...kit.A.tracks}, hands=Object.keys(t).filter(id=>hand.test(id) && !kit.A.rings?.[id]);
  for (const id of ['hat','snare',...hands]) if (t[id]) t[id]=t[id].slice();
  const line=bass.playing ? tok(bass.pattern) : [];
  const block=new Uint8Array(bars*16), busy=new Uint8Array(16);
  for (const part of A.out.parts ?? []) {
    if (!part.pattern || !/^(midbass|midbass_ans|dew)$/.test(part.id) || (part.grid && part.grid!==4)) continue;
    const a=tok(part.pattern);
    for (let j=0;j<a.length;j++) if (note(a[j])) block[j]=1;
  }
  const motif=p.motif, aim=[0,0,0,0], turn=p.seed%4;
  for (let b=0;b<bars-2;b++) {
    const i=b*16, u=b%4, cycle=Math.floor(b/p.cycle), second=b%p.cycle>=4;
    const kick=row(t.kick,b), sn=row(t.snare,b), hat=row(t.hat,b);
    if (kick.length!==16 || sn.length!==16 || hat.length!==16 || !kick.some(strike)) continue;
    const answer=u%2, reach=(turn + cycle + (second?2:0) + (name==='peak'?1:name==='lock'?0:2) + (A.x.idx%6))%4;
    for (let beat=0;beat<4;beat++) {
      let m=motif[(beat + (answer?turn+1:0))%4];
      if (answer && p.pocket>.38) m=4-m;
      if (beat===reach && (u>=2 || second)) m=motif[(beat+1+cycle)%4];
      if (beat===(reach+2)%4 && cycle%3===2) m=2;
      aim[beat]=m;
    }
    if (i+16<=line.length) low(line,i,kick,sn,hat,block,aim,u,p.space);
    const focus=(reach + (answer ? 1 : 0) + (u===2 ? 2 : 0))%4;
    const cue=4*focus+aim[focus];
    const fill=u===3 || sn.slice(8).some((v,k)=>k!==4 && /^[XxDd]$/.test(v));
    const stop=fill?8:16;
    for (let j=0;j<16;j++) busy[j]=+(strike(kick[j]) || note(line[i+j]) || block[i+j]===1);
    if (name!=='peak' && sn!==empty && !kit.A.rings?.snare && !fill && answer) {
      reply(sn,busy,aim,cue,stop,true);
      t.snare[b]=sn.join(' ');
    }
    for (let j=0;j<16;j++) if (strike(sn[j])) busy[j]=1;
    for (let h=0;h<hands.length;h++) {
      const id=hands[(h+cycle)%hands.length], r=row(t[id],b);
      if (r===empty || r.length!==16 || !r.some(strike)) continue;
      const target=(focus + h + (answer?0:2))%4;
      reply(r,busy,aim,4*target+aim[target],stop,false);
      for (let j=0;j<16;j++) if (strike(r[j])) busy[j]=1;
      t[id][b]=r.join(' ');
    }
    if (name!=='groove' && hat!==empty && !kit.A.rings?.hat) {
      shimmer(hat,busy,aim,cue,name==='peak' && (answer || (p.space>.57 && u===2)),stop);
      t.hat[b]=hat.join(' ');
    }
  }
  kit.A.tracks=t;
  if (line.length) bass.pattern=line.join(' ');
  if (kit.gaps!=null) kit.gaps=line.map(x=>x==='.'?'.':'x').join('');
}
