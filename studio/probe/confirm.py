import sys, json, os, numpy as np
from scipy import signal
def db(x): return 20 * np.log10(max(float(x), 1e-9))
def rms(x): return float(np.sqrt(np.mean(np.square(x)) + 1e-18))
def load(d):
    z = np.load(os.path.join(d, 'stems.npz')); j = json.load(open(os.path.join(d, 'stems.json'))); return z, j
def rows(clips):
    v = next(iter((clips or {}).values()), []); return [str(r).split() for r in v] if isinstance(v, list) else []
def bp(x, lo, hi, sr): return signal.sosfilt(signal.butter(4, [lo, hi], 'band', fs=sr, output='sos'), x)
def bars_of(z, j):
    k = next(iter(j['clips'])); n = len(rows(j['clips'][k])); return n
def vacuum(d, bpm):
    z, j = load(d); sr = j['sr']; front = z['front'].mean(0); bar = int(round(sr * 240 / bpm)); e8 = bar // 8; nb = len(rows(j['clips']['kick']))
    kit = [k for k, v in j['kinds'].items() if v.startswith('kit')]
    out = []
    for b in range(nb):
        written = sum(1 for k in kit for t in rows(j['clips'][k])[b][14:16] if t not in ('.', '_')) if all(len(rows(j['clips'][k])) > b for k in kit) else -1
        before = sum(1 for k in kit for t in rows(j['clips'][k])[b][12:14] if t not in ('.', '_'))
        a = front[(b + 1) * bar - e8:(b + 1) * bar]; p = front[(b + 1) * bar - 2 * e8:(b + 1) * bar - e8]
        if len(a) == e8: out.append((b, written, before, db(rms(a)) - db(rms(p)), db(rms(a))))
    cut = [o for o in out if o[1] == 0 and o[2] > 0]; rest = [o for o in out if o[1] > 0]
    print(f"  bars {nb}; bars whose last eighth is written empty after a played eighth: {[o[0] + 1 for o in cut]}")
    for o in cut: print(f"    bar {o[0] + 1}: dry path last eighth {o[4]:.1f} dBFS, {o[3]:+.1f} dB against the eighth before it")
    if rest: print(f"    other bars: last eighth {np.mean([o[4] for o in rest]):.1f} dBFS mean, {np.mean([o[3] for o in rest]):+.1f} dB against the eighth before")
def peel(d, bpm):
    z, j = load(d); sr = j['sr']; bar = int(round(sr * 240 / bpm)); nb = len(rows(j['clips']['kick'])); last = {}
    for k in j['kinds']:
        st = z['stem_' + k].mean(0); pk = max(1e-9, np.abs(st).max()); lb = 0
        for b in range(nb):
            seg = st[b * bar:(b + 1) * bar]
            if len(seg) and np.abs(seg).max() > pk * 0.05 and any(t not in ('.', '_', '-') for t in rows(j['clips'][k])[b]): lb = b + 1
        last[k] = lb
    order = sorted(last.items(), key=lambda x: x[1]); print(f"  bars {nb}; last bar each layer plays an onset in: {order}")
    exits = sorted(set(v for v in last.values() if v < nb)); print(f"  exit bars {exits}; gaps between exits {list(np.diff(exits))}")
def chords(d, bpm, lead='acid'):
    z, j = load(d); sr = j['sr']
    if 'stem_bed' not in z or 'stem_' + lead not in z: print('  no bed+lead here', list(j['kinds'])); return
    bed = z['stem_bed'].mean(0); ld = z['stem_' + lead].mean(0); n = min(len(bed), len(ld)); bed, ld = bed[:n], ld[:n]
    def cen(x): f, p = signal.welch(x, sr, nperseg=8192); return float((f * p).sum() / p.sum())
    on = np.abs(signal.sosfilt(signal.butter(2, 10, 'low', fs=sr, output='sos'), np.abs(ld))); act = on > on.max() * 0.1
    both = act & (np.abs(signal.sosfilt(signal.butter(2, 10, 'low', fs=sr, output='sos'), np.abs(bed))) > 1e-5)
    print(f"  lead {lead}: centroid {cen(ld):.0f} Hz, bed centroid {cen(bed):.0f} Hz; lead sounds {100 * act.mean():.0f}% of the section, both sound {100 * both.mean():.0f}%")
    for lo, hi in ((130, 600), (600, 3500), (3500, 9000)):
        a = rms(bp(ld, lo, hi, sr)[both]) if both.any() else 0; b = rms(bp(bed, lo, hi, sr)[both]) if both.any() else 0
        print(f"    {lo}-{hi} Hz while both sound: lead {db(a):.1f} dBFS, bed {db(b):.1f} dBFS, bed is {db(b) - db(a):+.1f} dB against the lead")
def back(d, bpm, lead='acid'):
    z, j = load(d); sr = j['sr']; full = z['full'].mean(0); front = z['front'].mean(0); n = min(len(full), len(front)); bk = full[:n] - front[:n]
    if 'stem_' + lead not in z: print('  no lead here', list(j['kinds'])); return
    ld = z['stem_' + lead].mean(0)[:n]; lp = signal.butter(2, 8, 'low', fs=sr, output='sos'); env = np.abs(signal.sosfilt(lp, np.abs(ld))); act = env > env.max() * 0.15; rest = env < env.max() * 0.02
    B = bp(bk, 600, 3500, sr); L = bp(ld, 600, 3500, sr); F = bp(front[:n], 600, 3500, sr)
    print(f"  back space (bus output minus its dry front), 600-3500 Hz: {db(rms(B[act])):.1f} dBFS while the lead sounds, {db(rms(B[rest])):.1f} dBFS while it rests ({db(rms(B[act])) - db(rms(B[rest])):+.1f} dB)")
    print(f"    lead in that band while sounding {db(rms(L[act])):.1f} dBFS: the back space sits {db(rms(B[act])) - db(rms(L[act])):+.1f} dB against the lead; whole front {db(rms(F[act])):.1f} dBFS")
    print(f"    full band: back {db(rms(bk)):.1f} dBFS, front {db(rms(front[:n])):.1f} dBFS")
if __name__ == '__main__':
    what, d, bpm = sys.argv[1], sys.argv[2], float(sys.argv[3]); globals()[what](d, bpm, *sys.argv[4:])
