import sys,json,numpy as np
from scipy.io import wavfile
from scipy import signal
def sos(kind,f,sr): return signal.butter(4,f,kind,fs=sr,output='sos')
def analyse(x,sr):
    m=x.mean(1); R={}
    lo=signal.sosfiltfilt(sos('low',150,sr),m); env=np.abs(signal.hilbert(lo))
    envs=signal.sosfiltfilt(sos('low',40,sr),env)
    pk,_=signal.find_peaks(envs,height=envs.max()*0.35,distance=int(sr*0.3))
    if len(pk)>8:
        ioi=np.diff(pk)/sr; beat=np.median(ioi); R['bpm']=round(60/beat,1)
        f0s=[];tails=[];knock=[];clicks=[]
        for p in pk[2:-2][:200]:
            st=max(0,p-int(.01*sr)); seg=m[st:st+int(.25*sr)]
            l=lo[st:st+int(.25*sr)]; zc=np.where(np.diff(np.sign(l))>0)[0]
            if len(zc)>4:
                per=np.diff(zc)/sr; tz=zc[1:]/sr
                f=1/per; f0s.append(np.median(f[tz>0.06]) if (tz>0.06).any() else f[-1]); knock.append(np.median(f[(tz>0.012)&(tz<0.03)]) if ((tz>0.012)&(tz<0.03)).any() else np.nan)
            e=np.abs(signal.hilbert(l)); e0=e.max()
            below=np.where(e[np.argmax(e):]<e0*0.1)[0]; tails.append(below[0]/sr*1000 if len(below) else 250)
            hi=signal.sosfilt(sos('high',2500,sr),seg); clicks.append(20*np.log10(np.abs(hi[:int(.008*sr)]).max()/(np.abs(seg).max()+1e-9)+1e-9))
        R['kick_f0']=round(float(np.nanmedian(f0s)),1); R['kick_knock_hz']=round(float(np.nanmedian(knock)),1)
        R['kick_tail_ms_-20dB']=round(float(np.median(tails)),0); R['kick_click_db']=round(float(np.median(clicks)),1)
        hi=signal.sosfiltfilt(sos('high',7000,sr),m); he=signal.sosfiltfilt(sos('low',60,sr),np.abs(hi))
        hp,_=signal.find_peaks(he,height=he.max()*0.2,distance=int(sr*beat/6))
        ph=[];
        for h in hp:
            k=np.searchsorted(pk,h)-1
            if 0<=k<len(pk)-1:
                b=(h-pk[k])/(pk[k+1]-pk[k]); ph.append(b*4)
        ph=np.array(ph); 
        if len(ph):
            frac=ph-np.floor(ph); st=np.floor(ph)%2==1
            off=ph[(ph%1<0.35)|(ph%1>0.65)]
            R['hat_phase_hist']=np.histogram(ph%4,bins=16,range=(0,4))[0].tolist()
            n=np.round(ph); dev=(ph-n)*beat/4*1000
            R['16th_late_ms_odd_peak']=round(float(np.median(dev[n%2==1])),1) if (n%2==1).any() else None   # the old meter: smoothed-envelope peaks, kept to compare
            R['16th_late_ms_even_peak']=round(float(np.median(dev[n%2==0])),1) if (n%2==0).any() else None
            R['offbeat_hat_late_ms_peak']=round(float(np.median(dev[n%4==2])),1) if (n%4==2).any() else None
        # onset meter (2026-11-27, mrmustard #84xxx): each kick and hat is timed at its START, the steepest rise of a 1 ms
        # envelope just before its peak, so a long hat tail or a slow kick body no longer reads as late
        # the grid comes from the kick's own STARTS, phase-fitted over the window at the autocorrelated beat, never from
        # low-band peaks (those catch bass notes between kicks); each hat is timed at its steepest 1 ms rise
        dec=max(1,sr//2000); fs=sr/dec   # the decimated rate exactly, so a 44.1k file keeps its tempo
        def rise(x):
            e=signal.sosfilt(sos('low',500,sr),np.abs(x))[::dec]; return np.maximum(np.diff(e),0)
        kr=rise(signal.sosfilt(sos('low',120,sr),m)); hr=rise(signal.sosfilt(sos('high',7000,sr),m))
        t=np.arange(len(kr)); best=None
        for bpm_try in np.arange(100.0,170.0,0.05):   # comb-fit the kick starts at every tempo; a quarter-note grid wins over the bass's offbeats
            P=60*fs/bpm_try; z=(kr*np.exp(2j*np.pi*t/P)).sum(); z2=(kr*np.exp(4j*np.pi*t/P)).sum()
            sc_=abs(z)+0.5*abs(z2)
            if best is None or sc_>best[2]: best=(z,P,sc_)
        z,P,_=best
        ph0=(np.angle(z)/(2*np.pi))%1*P   # rough beat phase, then every kick and hat is timed at its 20% crossing
        ek=signal.sosfiltfilt(sos('low',150,sr),np.abs(signal.hilbert(signal.sosfilt(sos('low',120,sr),m))))[::dec]
        eh=signal.sosfiltfilt(sos('low',400,sr),np.abs(signal.hilbert(signal.sosfilt(sos('high',7000,sr),m))))[::dec]
        def start_in(e,a,b):
            a=max(0,int(a)); b=min(len(e),int(b))
            if b-a<4: return None
            w=e[a:b]; q=int(np.argmax(w)); lo_=int(np.argmin(w[:q+1])) if q else 0
            c=np.nonzero(w[lo_:q+1]>=w[lo_]+0.2*(w[q]-w[lo_]))[0]
            return a+lo_+int(c[0]) if len(c) else None
        ks=[];ki=[]
        for k in range(int((len(ek)-ph0)/P)):
            tk=ph0+k*P; st_=start_in(ek,tk-0.06*fs,tk+0.03*fs)
            if st_ is not None: ks.append(st_); ki.append(k)
        ks=np.array(ks,float); ki=np.array(ki,float)
        for _ in range(3):   # fit the grid to the kick starts, dropping the ones a bass note pulled off
            A=np.c_[ki,np.ones_like(ki)]; (P,b0),*_=np.linalg.lstsq(A,ks,rcond=None); r=ks-(P*ki+b0); keep=np.abs(r)<max(0.008*fs,2.5*np.std(r))
            ks,ki=ks[keep],ki[keep]
        hk,_=signal.find_peaks(hr,height=hr.max()*0.15,distance=int(P/6))
        hs=[start_in(eh,h-0.012*fs,h+0.004*fs) for h in hk]; hs=np.array([h for h in hs if h is not None],float)
        pos=(hs-b0)/P*4; n4=np.round(pos); dev=(pos-n4)*P/4/fs*1000
        R['beat_grid_bpm']=round(60*fs/P,2)
        R['16th_late_ms_odd']=round(float(np.median(dev[n4%2==1])),1) if (n4%2==1).any() else None
        R['16th_late_ms_even']=round(float(np.median(dev[n4%2==0])),1) if (n4%2==0).any() else None
        R['offbeat_hat_late_ms']=round(float(np.median(dev[n4%4==2])),1) if (n4%4==2).any() else None
        bb=np.abs(signal.sosfiltfilt(sos('band',[40,130],sr),m))
        on=[];off=[]
        for a,b in zip(pk[:-1],pk[1:]):
            L=b-a; on.append(bb[a:a+L//4].mean()); off.append(bb[a+L//4:b].mean())
        R['bass_off_vs_on_db']=round(20*np.log10(np.mean(off)/np.mean(on)),1)
        bph=[]
        for a,b in zip(pk[:-1],pk[1:]):
            L=b-a; s=bb[a:b]; bph.append(np.histogram(np.arange(L)/L*4,bins=8,range=(0,4),weights=s)[0]/max(s.sum(),1e-9))
        R['bass_32nd_profile']=np.round(np.mean(bph,0),3).tolist()
    f,p=signal.welch(m,sr,nperseg=8192); t=p.sum()
    R['centroid_hz']=round(float((f*p).sum()/t))
    for a,b in [(20,60),(60,130),(130,400),(400,2500),(2500,8000),(8000,20000)]: R[f'band_{a}_{b}']=round(10*np.log10(p[(f>=a)&(f<b)].sum()/t+1e-12),1)
    for a,b in [(20,130),(130,1000),(1000,5000),(5000,20000)]:
        y=signal.sosfilt(sos('band',[a,b],sr),x,axis=0); M=(y[:,0]+y[:,1])/2; S=(y[:,0]-y[:,1])/2
        R[f'side_{a}_{b}_db']=round(10*np.log10((S**2).mean()/((M**2).mean()+1e-12)+1e-12),1)
    rms=np.sqrt((x**2).mean()); R['rms_db']=round(20*np.log10(rms),1); R['crest_db']=round(20*np.log10(np.abs(x).max()/rms),1)
    w=int(.4*sr); sh=np.sqrt(np.array([(x[i:i+w]**2).mean() for i in range(0,len(x)-w,w)]))
    R['dyn_range_p95_p10_db']=round(20*np.log10(np.percentile(sh,95)/(np.percentile(sh,10)+1e-9)),1)
    return R
def load(fn):
    sr,W=wavfile.read(fn,mmap=True); sc=float(np.iinfo(W.dtype).max) if W.dtype.kind=='i' else 1.0
    return sr,W,sc
def windows(fn,count,seconds):
    sr,W,sc=load(fn); n=len(W); rows=[]
    for k in range(count):
        st=max(0,int(n*(k+0.5)/count)-int(seconds*sr/2)); x=np.asarray(W[st:st+int(seconds*sr)],dtype=np.float32)/sc
        if x.ndim==1: x=np.stack([x,x],1)
        if len(x)<sr*4: continue
        r=analyse(x,sr); r['at_min']=round(st/sr/60,1); rows.append(r)
    return rows
def spans(artist=None):
    import yaml,os
    M=yaml.safe_load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'refs','measured.yml')))
    return M['artists'][artist] if artist else M['all']
def verdict(row,span):
    out={}
    for k,(lo,hi) in span.items():
        v=row.get(k)
        if v is None: continue
        out[k]='in' if lo<=v<=hi else f'low by {round(lo-v,1)}' if v<lo else f'high by {round(v-hi,1)}'
    return out
if __name__=='__main__':
    import argparse
    a=argparse.ArgumentParser(); a.add_argument('wav',nargs='+'); a.add_argument('--windows',type=int,default=1); a.add_argument('--seconds',type=float,default=60); a.add_argument('--artist'); a.add_argument('--against',action='store_true')
    A=a.parse_args()
    for fn in A.wav:
        for r in windows(fn,A.windows,A.seconds):
            print(json.dumps(dict(file=fn,**{k:v for k,v in r.items() if k!='hat_phase_hist'}),default=float))
            if A.against or A.artist: print(json.dumps(dict(verdict=verdict(r,spans(A.artist)))))
