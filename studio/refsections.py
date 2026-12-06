import sys,os,glob,json,numpy as np
from scipy import signal
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import refmeasure as R
REFS='/workspace/scratch/refs'
CACHE='/workspace/scratch/spans'
BANDS=[(20,60),(60,130),(130,400),(400,2500),(2500,8000),(8000,20000)]
def features(fn,hop=1.0):
    sr,W,sc=R.load(fn); n=len(W); H=int(hop*sr)
    f=np.fft.rfftfreq(H,1/sr); masks=[(f>=a)&(f<b) for a,b in BANDS]
    lp=R.sos('band',[40,120],sr); zi=signal.sosfilt_zi(lp)*0
    rows=[];env=[]
    dec=sr//200
    for st in range(0,n-H+1,H):
        x=np.asarray(W[st:st+H],dtype=np.float32)/sc; m=x.mean(1) if x.ndim>1 else x
        p=np.abs(np.fft.rfft(m*np.hanning(H)))**2; t=p.sum()+1e-12
        s=(x[:,0]-x[:,1])/2 if x.ndim>1 else m*0
        rows.append([10*np.log10(t)]+[10*np.log10(p[k].sum()/t+1e-12) for k in masks]+[(f*p).sum()/t,10*np.log10((s**2).mean()/((m**2).mean()+1e-12)+1e-12)])
        y,zi=signal.sosfilt(lp,m,zi=zi); e=np.abs(y)
        env.append(e[:len(e)//dec*dec].reshape(-1,dec).mean(1))
    return np.array(rows),np.concatenate(env)
def pulse(env,fs=200,win=8.0,hop=1.0):
    on=np.maximum(np.diff(np.log(env+1e-6)),0); out=[]
    L=int(win*fs); lags=np.arange(int(0.36*fs),int(0.56*fs))
    for st in range(0,len(on)-L+1,int(hop*fs)):
        o=on[st:st+L]-on[st:st+L].mean(); ac=np.correlate(o,o,'full')[L-1:]; ac=ac/(ac[0]+1e-12)
        k=lags[np.argmax(ac[lags])]
        lo=max(k-3,1);hi=k+4; kk=lo+np.argmax(ac[lo:hi]); a,b,c=ac[kk-1],ac[kk],ac[kk+1]; d=0.5*(a-c)/(a-2*b+c+1e-12)
        out.append([60*fs/(kk+d),ac[k]])
    return np.array(out)
def cached(i,fn):
    p=f'{CACHE}/feat{i}.npz'
    if not os.path.exists(p):
        F,E=features(fn); P=pulse(E); np.savez(p,F=F,P=P)
    z=np.load(p); return z['F'],z['P']
FILES={0:('dirty-hippy','abyss'),1:('dirty-hippy','guatemala-2020'),2:('grouch','dub-to-prog'),3:('grouch','world-of-the-future'),4:('grouch','open-up'),5:('dirty-hippy','star-surfing-tetrahedron')}
ABYSS=[0,78,174,252,354,462,558,654]
KEYS=['bpm','kick_f0','kick_knock_hz','kick_tail_ms_-20dB','kick_click_db','16th_late_ms_odd','16th_late_ms_even','offbeat_hat_late_ms','bass_off_vs_on_db','centroid_hz','band_20_60','band_60_130','band_130_400','band_400_2500','band_2500_8000','band_8000_20000','side_20_130_db','side_130_1000_db','side_1000_5000_db','side_5000_20000_db','crest_db']
KICKKEYS=['kick_f0','kick_knock_hz','kick_tail_ms_-20dB','kick_click_db','16th_late_ms_odd','16th_late_ms_even','offbeat_hat_late_ms','bass_off_vs_on_db']
def framez(F,B):
    n=len(F)//B
    return np.array([np.r_[F[i*B:(i+1)*B,0].mean(),F[i*B:(i+1)*B,1:7].mean(0),np.log(F[i*B:(i+1)*B,7].mean()+1)*6,F[i*B:(i+1)*B,8].mean()] for i in range(n)])
def novelty(X,K):
    Z=(X-X.mean(0))/(X.std(0)+1e-9); out=np.zeros(len(Z))
    for i in range(2,len(Z)-2):
        a=Z[max(0,i-K):i];b=Z[i:i+K]; out[i]=np.linalg.norm(a.mean(0)-b.mean(0))
    return out
def live_cuts(F):
    X=framez(F,16); nv=novelty(X,8)
    pk,_=signal.find_peaks(nv,distance=12,height=1.8)
    cuts=[0]+[int(p*16) for p in pk if p*16>120 and p*16<len(F)-120]
    return cuts
def snap(F,c,r=8):
    lo=max(9,c-r);hi=min(len(F)-9,c+r)
    if hi<=lo: return c
    best=max(range(lo,hi),key=lambda t:np.abs(F[t-8:t,[0,1,2,6]].mean(0)-F[t:t+8,[0,1,2,6]].mean(0)).sum())
    return best
def subsections(F,P,a,b,minlen):
    seg=F[a:b]; X=framez(seg,4)
    kick=(X[:,1]>-12)&(X[:,0]>X[:,0].max()-14)
    X=np.c_[X,kick*4.0]
    nv=novelty(X,max(3,minlen//8))
    pk,_=signal.find_peaks(nv,distance=max(2,minlen//4),height=np.percentile(nv,70))
    cuts=sorted(set([0]+[int(p*4) for p in pk if minlen<=p*4<=len(seg)-minlen]))
    while len(cuts)<3:
        ed=cuts+[len(seg)]; L=np.diff(ed); k=int(np.argmax(L)); s,e=ed[k],ed[k+1]
        mid=s+L[k]//2
        cand=[t for t in range(s+L[k]//4,e-L[k]//4)]
        mid=max(cand,key=lambda t:abs(seg[max(s,t-8):t,6].mean()-seg[t:min(e,t+8),6].mean())+abs(seg[max(s,t-8):t,0].mean()-seg[t:min(e,t+8),0].mean())) if cand else mid
        cuts=sorted(set(cuts+[mid]))
    sn=[a]
    for c in cuts[1:]:
        t=snap(F,a+c,min(8,minlen//3))
        if t-sn[-1]>=minlen*0.6 and b-t>=minlen*0.6: sn.append(t)
    if len(sn)<3: sn=[a+c for c in cuts]
    return sn
def describe(F,P,s,e):
    f=F[s:e]; p=P[min(s,len(P)-1):max(min(e,len(P)),min(s,len(P)-1)+1)]
    kf=float(((f[:,1]>-12)).mean())
    return dict(rms=float(f[:,0].mean()),b20=float(f[:,1].mean()),b60=float(f[:,2].mean()),hi=float(f[:,6].mean()),cent=float(f[:,7].mean()),kick=kf,pbpm=float(np.median(p[:,0])),clar=float(np.median(p[:,1])))
def name(D):
    n=len(D); kinds=[None]*n; ks=[i for i in range(n) if D[i]['kick']>=0.5]
    E=[D[i]['rms']+0.35*D[i]['hi']+2*np.log10(D[i]['cent']+1) for i in range(n)]
    for i in range(n):
        if D[i]['kick']<0.5: kinds[i]='breakdown'
    for i in range(n):
        if kinds[i]!='breakdown': break
        kinds[i]='intro'
    for i in range(n-1,-1,-1):
        if kinds[i] not in ('breakdown','intro'): break
        if kinds[i]=='breakdown': kinds[i]='outro'
    if ks:
        pk=max(ks,key=lambda i:E[i])
        for i in ks:
            if i==pk and 0<i: kinds[i]='peak'
            elif i==0: kinds[i]='intro' if n>1 and E[0]<E[1]-1.5 else 'groove'
            elif i==n-1 and (E[i]<E[i-1]-1.5 or D[i]['rms']<D[i-1]['rms']-2): kinds[i]='outro'
            elif i+1<n and i+1==pk and E[i]<E[pk]: kinds[i]='build'
            elif i>0 and kinds[i-1]=='breakdown' and i+1<n and E[i+1]>E[i]: kinds[i]='build'
            else: kinds[i]='groove'
        if kinds[pk] is None: kinds[pk]='peak'
    return kinds
def measure(W,sc,sr,s,e,cap=64):
    L=e-s; c=(s+e)/2; h=min(L,cap)/2
    x=np.asarray(W[int((c-h)*sr):int((c+h)*sr)],dtype=np.float32)/sc
    r=R.analyse(x,sr); return r
def run():
    import yaml
    files=sorted(glob.glob(REFS+'/*.wav')); out={}
    for i,fn in enumerate(files):
        artist,track=FILES[i]; F,P=cached(i,fn); sr,W,sc=R.load(fn); T=len(F)
        if i==0: cuts=ABYSS
        elif i==1: cuts=[c if c==0 else snap(F,c,24) for c in live_cuts(F)]
        else: cuts=[0]
        bounds=list(zip(cuts,cuts[1:]+[T]))
        pieces=[]
        for pi,(a,b) in enumerate(bounds):
            minlen=12 if i==0 else 32
            sc_=subsections(F,P,a,b,minlen); sb=list(zip(sc_,sc_[1:]+[b]))
            D=[describe(F,P,s,e) for s,e in sb]; K=name(D)
            pb=float(np.median(P[a:min(b,len(P))][P[a:min(b,len(P)),1]>0.15,0])) if (P[a:min(b,len(P)),1]>0.15).any() else float(np.median(P[a:min(b,len(P)),0]))
            secs=[]
            for (s,e),d,k in zip(sb,D,K):
                r=measure(W,sc,sr,s,e)
                kb=d['pbpm']; row=dict(kind=k,start_s=int(s),length_s=int(e-s),bars=round((e-s)*(kb if d['clar']>0.15 else pb)/240,1))
                row['kick']='present' if d['kick']>=0.5 else 'absent'
                row['bass']='on' if d['b60']>-12 else 'off'
                row['kick_spacing_bpm']=round(kb,1); row['pulse_clarity']=round(d['clar'],2)
                for key in KEYS: row[key]=None if r.get(key) is None else round(float(r[key]),1)
                if row['kick']=='absent':
                    for key in KICKKEYS: row[key]=None
                bpm=row['bpm']; rel=bpm is not None and abs(bpm-kb)/kb<0.02 and d['clar']>=0.15
                row['bpm_reliable']=bool(rel)
                if not rel and bpm is not None: row['bpm_note']=f'detected {bpm} vs kick spacing {round(kb,1)} clarity {round(d["clar"],2)}'
                ed={}
                if s>a+8:
                    for side,(u,v) in (('before',(s-8,s)),('after',(s,s+8))):
                        x=np.asarray(W[int(u*sr):int(v*sr)],dtype=np.float32)/sc; q=R.analyse(x,sr)
                        ed[side]={k2:round(float(q[k2]),1) for k2 in ('band_20_60','band_60_130','band_8000_20000','centroid_hz','rms_db') if q.get(k2) is not None}
                if ed: row['edge_8s']=ed
                secs.append(row)
            pieces.append(dict(piece=f'{track}-{pi+1}' if len(bounds)>1 else track,start_s=int(a),length_s=int(b-a),tempo_bpm=round(pb,1),sections=secs))
            print(i,pi,[(s['kind'],s['start_s'],s['length_s']) for s in secs],flush=True)
        out[track]=dict(artist=artist,file=os.path.basename(fn),pieces=pieces)
    json.dump(out,open(CACHE+'/sections.json','w'))
def spans_of(rows):
    res={}
    for key in ['bars','kick_spacing_bpm']+KEYS:
        vals=[(r[key],r['_src'],r['kind']) for r in rows if r.get(key) is not None and (key!='bpm' or r['bpm_reliable'])]
        if not vals: continue
        lo=min(vals,key=lambda v:v[0]); hi=max(vals,key=lambda v:v[0])
        res[key]=dict(lo=lo[0],hi=hi[0],lo_from=lo[1],hi_from=hi[1],lo_kind=lo[2],hi_kind=hi[2],n=len(vals))
    return res
def write():
    import yaml
    S=json.load(open(CACHE+'/sections.json'))
    allrows=[];by={}
    for track,t in S.items():
        for p in t['pieces']:
            for j,s in enumerate(p['sections']):
                r=dict(s); r['_src']=f"{track}/{p['piece']}/{j+1}-{s['kind']}"
                allrows.append(r); by.setdefault(t['artist'],[]).append(r)
    class Flow(dict): pass
    yaml.SafeDumper.add_representer(Flow,lambda d,v:d.represent_mapping('tag:yaml.org,2002:map',v.items(),flow_style=True))
    sp={a:{k:Flow(v) for k,v in spans_of(rows).items()} for a,rows in sorted(by.items())}
    al={k:Flow(v) for k,v in spans_of(allrows).items()}
    tracks={}
    for track,t in S.items():
        tracks[track]=dict(artist=t['artist'],file=t['file'],pieces=[dict(piece=p['piece'],start_s=p['start_s'],length_s=p['length_s'],tempo_bpm=p['tempo_bpm'],sections=[Flow({k:(Flow({a:Flow(b) for a,b in v.items()}) if k=='edge_8s' else v) for k,v in s.items()}) for s in p['sections']]) for p in t['pieces']])
    doc=dict(spans=sp,all=al,tracks=tracks)
    open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'refs','sections.yml'),'w').write(yaml.safe_dump(doc,sort_keys=False,width=100000,allow_unicode=True))
if __name__=='__main__':
    if 'write' not in sys.argv: run()
    write()
