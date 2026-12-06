import sys, os, glob, json, numpy as np
from scipy.io import wavfile
from scipy import signal
def chunks(path, n=6, secs=45):
    sr, w = wavfile.read(path, mmap=True); L = len(w); out = []
    for k in range(n):
        a = int(L * (0.12 + 0.76 * k / max(1, n - 1))); x = np.asarray(w[a:a + secs * sr], np.float32)
        if x.ndim > 1: x = x.mean(1)
        out.append((sr, x / (np.abs(x).max() + 1e-9)))
    return out
def track(x, sr, lo, hi, hop=0.03):
    f, t, Z = signal.stft(x, sr, nperseg=8192, noverlap=8192 - int(hop * sr)); m = (f >= lo) & (f <= hi); P = np.abs(Z[m]) ** 2; fr = f[m]
    pk = fr[np.argmax(P, 0)]; e = P.sum(0); on = e > np.percentile(e, 40)
    return 69 + 12 * np.log2(pk / 440.0), on, P, fr
def stats(x, sr, lo, hi):
    midi, on, P, fr = track(x, sr, lo, hi); n = np.round(midi[on]).astype(int)
    if len(n) < 20: return None
    pcs = np.bincount(n % 12, minlength=12) / len(n); root = int(np.argmax(pcs)); order = np.sort(pcs)[::-1]
    runs = []; c = 1
    for a, b in zip(n[:-1], n[1:]):
        if a == b: c += 1
        else: runs.append(c); c = 1
    runs.append(c); ch = np.diff(n); mv = ch[ch != 0]
    win = int(8 / 0.03); distinct = [len(set((n[i:i + win] % 12)[np.bincount(n[i:i + win] % 12, minlength=12)[n[i:i + win] % 12] > win * 0.04])) for i in range(0, len(n) - win, win)]
    rel = (n - root) % 12; hist = np.bincount(rel, minlength=12) / len(rel)
    return {'root_share': round(float(order[0]), 2), 'top2_share': round(float(order[:2].sum()), 2), 'top3_share': round(float(order[:3].sum()), 2), 'pcs_over_5pct': int((pcs > 0.05).sum()),
            'distinct_pcs_per_8s': round(float(np.mean(distinct)), 1) if distinct else None, 'hold_ms_median': round(float(np.median(runs)) * 30), 'range_semitones_p5_p95': int(np.percentile(n, 95) - np.percentile(n, 5)),
            'step_abs_median': float(np.median(np.abs(mv))) if len(mv) else 0, 'steps_le2_share': round(float((np.abs(mv) <= 2).mean()), 2) if len(mv) else None, 'octave_or_fifth_share': round(float(np.isin(np.abs(mv) % 12, [0, 5, 7]).mean()), 2) if len(mv) else None,
            'rel_hist': [round(float(v), 2) for v in hist]}
def agg(rows):
    rows = [r for r in rows if r]; out = {}
    for k in rows[0]:
        v = [r[k] for r in rows if r[k] is not None]
        out[k] = [round(float(np.mean([a[i] for a in v])), 2) for i in range(12)] if k == 'rel_hist' else round(float(np.median(v)), 2)
    return out
if __name__ == '__main__':
    res = {}
    for path in sys.argv[1:]:
        name = os.path.basename(path)[:40]; cs = chunks(path) if os.path.getsize(path) > 3e7 else [(lambda s, w: (s, (w.mean(1) if w.ndim > 1 else w).astype(np.float32) / (np.abs(w).max() + 1e-9)))(*wavfile.read(path))]
        res[name] = {'bass 40-130': agg([stats(x, sr, 40, 130) for sr, x in cs]), 'mid 250-2000': agg([stats(x, sr, 250, 2000) for sr, x in cs])}
        print(name, flush=True)
        for band, r in res[name].items(): print('  ', band, {k: v for k, v in r.items() if k != 'rel_hist'}); print('      semitones above the most-used note:', r['rel_hist'])
    json.dump(res, open(os.environ.get('NOTES_OUT', '/tmp/notes_ref.json'), 'w'), indent=1)
