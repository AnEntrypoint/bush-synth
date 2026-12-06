import sys, json, os, glob, numpy as np
def db(x): return 20 * np.log10(max(float(x), 1e-9))
def act_rms(x, sr):
    w = int(0.05 * sr); n = len(x) // w; e = np.sqrt((x[:n * w].reshape(n, w) ** 2).mean(1)); a = e[e > e.max() * 0.1]
    return float(np.sqrt((a ** 2).mean())) if len(a) else 0.0, len(a) / max(1, n)
rows = {}
for d in sys.argv[1:]:
    z = np.load(os.path.join(d, 'stems.npz')); j = json.load(open(os.path.join(d, 'stems.json'))); sr = j['sr']
    if 'stem_kick' not in z: continue
    k, _ = act_rms(z['stem_kick'].mean(0), sr)
    for name in j['kinds']:
        st = z['stem_' + name]; m = st.mean(0)
        if np.abs(m).max() < 1e-7: continue
        r, share = act_rms(m, sr); rows.setdefault(name, []).append((db(r) - db(k), db(np.abs(st).max()) - db(np.abs(z['stem_kick']).max()), share))
print(f"{'voice':10s} {'n':>2s} {'level vs kick dB (while sounding)':>34s} {'min':>6s} {'max':>6s} {'peak vs kick':>13s} {'sounds %':>9s}")
for name, v in sorted(rows.items(), key=lambda x: -np.mean([a[0] for a in x[1]])):
    a = np.array(v); print(f"{name:10s} {len(v):2d} {a[:,0].mean():34.1f} {a[:,0].min():6.1f} {a[:,0].max():6.1f} {a[:,1].mean():13.1f} {100*a[:,2].mean():9.0f}")
json.dump({k: [list(map(float, x)) for x in v] for k, v in rows.items()}, open(os.environ.get('BAL_OUT', '/tmp/balance.json'), 'w'))
