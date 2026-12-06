import sys, os, numpy as np
from scipy.io import wavfile
from scipy import signal
def onsets(x, sr, lo, hi):
    f, t, Z = signal.stft(x, sr, nperseg=1024, noverlap=768); m = (f >= lo) & (f < hi); E = np.log1p(40 * np.abs(Z[m]).sum(0)); d = np.maximum(0, np.diff(E)); thr = np.median(d) + 1.5 * d.std()
    pk, _ = signal.find_peaks(d, height=thr, distance=int(0.05 * sr / 256)); return len(pk) / (len(x) / sr), E
def quiet_share(E):
    e = E - E.min(); return float((e < 0.25 * np.percentile(e, 95)).mean())
for path in sys.argv[1:]:
    sr, w = wavfile.read(path, mmap=True); L = len(w); rows = []
    for k in range(6 if L > sr * 200 else 1):
        a = int(L * (0.15 + 0.7 * k / 5)) if L > sr * 200 else 0; x = np.asarray(w[a:a + 40 * sr], np.float32); x = x.mean(1) if x.ndim > 1 else x; x /= np.abs(x).max() + 1e-9
        r = []
        for lo, hi in ((300, 2000), (2000, 6000), (6000, 16000)): n, E = onsets(x, sr, lo, hi); r += [n, quiet_share(E)]
        rows.append(r)
    r = np.median(np.array(rows), 0)
    print(f"{os.path.basename(path)[:34]:34s} onsets/s 300-2k {r[0]:4.1f} (quiet {100*r[1]:2.0f}%) | 2-6k {r[2]:4.1f} (quiet {100*r[3]:2.0f}%) | 6-16k {r[4]:4.1f} (quiet {100*r[5]:2.0f}%)")
