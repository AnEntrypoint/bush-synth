import sys, json, random
import numpy as np
sys.path.insert(0, '..')
from inst import kit
sr = 48000
def env(x, w=96):
    m = np.abs(x).max(0) if x.ndim == 2 else np.abs(x)
    n = len(m) // w; return np.sqrt((m[:n * w].reshape(n, w) ** 2).mean(1)), w / sr
def meas(p):
    kit._DD.pop('snare', None)
    L = int(0.8 * sr); o = kit._dd_hit('snare', {}, 1, 0, random.Random(1), sr, L, p)
    e, dt = env(o); pk = e.argmax(); edb = 20 * np.log10(np.maximum(e, 1e-9) / e[pk])
    def tto(th):
        idx = np.where(edb[pk:] < th)[0]; return round(1000 * idx[0] * dt, 1) if len(idx) else None
    m = o.mean(0); S = np.abs(np.fft.rfft(m * np.hanning(len(m)))) ** 2; f = np.fft.rfftfreq(len(m), 1 / sr)
    band = lambda a, b: 10 * np.log10(S[(f >= a) & (f < b)].sum() / S.sum() + 1e-12)
    lo = (f > 100) & (f < 400)
    return dict(peak=round(float(np.abs(o).max()), 3), rms50=round(float(20 * np.log10(np.sqrt((o[:, :2400] ** 2).mean()) + 1e-9)), 1), t20=tto(-20), t40=tto(-40), t60=tto(-60), bodyHz=round(float(f[lo][S[lo].argmax()]), 0),
                body_db=round(float(band(120, 400)), 1), snap_db=round(float(band(2000, 6000)), 1), hiss_db=round(float(band(7000, 24000)), 1))
CASES = json.loads(sys.argv[1]) if len(sys.argv) > 1 else {
  'default': dict(tune=205, d=0.11, sn=0.5, tone=0.4, b2=1.5),
  'bamboo':  dict(tune=205 * 0.85, d=0.11, sn=0.5 * 0.6, tone=0.4, b2=1.5),
  'skin':    dict(tune=205 * 0.95, d=0.11, sn=0.5 * 0.8, tone=0.4, b2=1.5),
  'steel':   dict(tune=205 * 1.1, d=0.11, sn=0.5 * 1.2, tone=0.4 * 1.2, b2=1.5),
  'glass':   dict(tune=205 * 1.2, d=0.11 * 0.8, sn=0.5, tone=0.4 * 1.3, b2=1.5),
  'long':    dict(tune=180, d=0.14, sn=0.65, tone=0.55, b2=1.5) }
for k, p in CASES.items(): print(k, json.dumps(meas(p)))
