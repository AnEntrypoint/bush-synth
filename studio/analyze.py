#!/usr/bin/env python3
"""studio/analyze.py: EARS WITH NUMBERS. One row per section of a mix (or per 8 bars).
  python3 studio/analyze.py <wav|mp3|ogg|/cdn/url> [--sections scripts/lib/data/stems.yml] [--bpm 128]
Columns: rms dB, crest dB, bands dB (sub<60 bass<200 lowmid<800 mid<3k high<8k air), width (side/mid),
onsets/bar, flux vs previous section (0 = same spectrum), tonal (0 noise .. 1 few pure partials),
motion (how much the spectrum moves inside the section). Flags name what a listener would call naive.
Targets, psy-prog / funky house: crest 8-12, sub within 6 dB of bass, width .25-.6, flux > .12 at
every section change, tonal < .55, motion > .18."""
import sys, os, subprocess, argparse, tempfile, urllib.request
import numpy as np, yaml
from scipy import signal
from scipy.io import wavfile
SR = 22050
EDGES = [20, 60, 200, 800, 3000, 8000, 11000]; NAMES = ['sub', 'bass', 'lowmid', 'mid', 'high', 'air']

def load(src):
    if src.startswith('/cdn/'):
        base = os.environ.get('SPAWN_CDN', 'https://www.spawn.co'); tmp = tempfile.mktemp(suffix=os.path.splitext(src)[1])
        r = subprocess.run(['spawn', 'fetch', src, tmp], capture_output=True, text=True)
        if not os.path.exists(tmp): urllib.request.urlretrieve(base + src, tmp)
        src = tmp
    wav = tempfile.mktemp(suffix='.wav')
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', src, '-ar', str(SR), '-ac', '2', '-c:a', 'pcm_s16le', wav], check=True)
    _, x = wavfile.read(wav); os.remove(wav)
    return (x.astype(np.float32) / 32768).T

def db(v): return 20 * np.log10(v + 1e-9)

# ---- THE METER PRIMITIVES: one band / rms / crest for every listening tool (this file's measure(), studio/listen.py's
# report(), studio/roll.py --measure through measure()). A band is a (lo, hi) pair in Hz, None = open-ended.
def rms(x, axis=None, eps=0.0):
    """root mean square (linear); eps rides under the root (listen.py's 10 ms valley frames use 1e-12)"""
    return np.sqrt((np.asarray(x) ** 2).mean(axis) + eps)

def crest(x):
    """peak over rms of one channel, dB"""
    return db(np.abs(x).max()) - db(float(rms(x)))

def bandpass(x, lo, hi, sr):
    """4th-order butterworth: band (lo, hi), lowpass (None, hi) or highpass (lo, None)"""
    if lo and hi: sos = signal.butter(4, [lo, hi], 'bandpass', fs=sr, output='sos')
    elif hi: sos = signal.butter(4, hi, 'lowpass', fs=sr, output='sos')
    else: sos = signal.butter(4, lo, 'highpass', fs=sr, output='sos')
    return signal.sosfilt(sos, x)

def bands(edges, x=None, sr=SR, spec=None):
    """linear energy per (lo, hi) band. spec=(f, power) sums the spectrum's bins in [lo, hi) (measure() below);
    else x is filtered per band and its squares summed (listen.py)"""
    if spec is not None:
        f, P = spec
        return np.array([P[(f >= lo) & (f < hi)].sum() for lo, hi in edges])
    return np.array([(bandpass(x, lo, hi, sr) ** 2).sum() for lo, hi in edges])

def bright_pct(bands_db):
    """share of mid + high + air in a measure() band row, percent"""
    e = [10 ** (v / 10) for v in bands_db]
    return 100 * (e[3] + e[4] + e[5]) / (sum(e) or 1)

def measure(x, bpm):
    m = x.mean(0); s = (x[0] - x[1]) / 2
    f, t, Z = signal.stft(m, SR, nperseg=2048, noverlap=1024); P = np.abs(Z) ** 2
    spec = P.mean(1)
    bnd = [10 * np.log10(e + 1e-12) for e in bands(zip(EDGES, EDGES[1:]), spec=(f, spec))]
    r = float(rms(m)); cr = crest(m)
    width = float(rms(s) / (r + 1e-9))
    logP = np.log1p(P * 1e4); d = np.maximum(0, np.diff(logP, axis=1)).sum(0)
    thr = np.median(d) * 1.5 + d.std() * 0.5; pk, _ = signal.find_peaks(d, height=thr, distance=3)
    bars = len(m) / SR / (240 / bpm)
    hi = spec[(f > 150) & (f < 8000)]; srt = np.sort(hi)[::-1]
    tonal = float(srt[:12].sum() / (hi.sum() + 1e-12))                      # energy held by the 12 strongest bins
    fr = logP / (np.linalg.norm(logP, axis=0, keepdims=True) + 1e-9)
    k = max(1, fr.shape[1] // 16); blocks = np.stack([fr[:, i * k:(i + 1) * k].mean(1) for i in range(16) if (i + 1) * k <= fr.shape[1]])
    motion = float(np.linalg.norm(np.diff(blocks, axis=0), axis=1).mean() / (np.linalg.norm(blocks, axis=1).mean() + 1e-9)) if len(blocks) > 1 else 0
    prof = np.log1p(spec * 1e4); prof /= np.linalg.norm(prof) + 1e-9
    return dict(rms=db(r), crest=cr, bands=bnd, width=width, onsets=len(pk) / max(bars, 1e-6), tonal=tonal, motion=motion, prof=prof)

def flags(r, flux, quiet):
    b = dict(zip(NAMES, r['bands'])); out = []
    if not quiet and b['sub'] < b['bass'] - 9: out.append('sub missing')
    if b['mid'] > b['lowmid'] + 3 and b['high'] > b['lowmid']: out.append('harsh / thin')
    if r['width'] < 0.12: out.append('mono')
    if r['width'] > 0.8: out.append('too wide')
    if flux is not None and flux < 0.12: out.append('no change from previous')
    if r['motion'] < 0.18: out.append('static timbre')
    if r['tonal'] > 0.55: out.append('chiptune risk')
    if r['crest'] < 6: out.append('crushed')
    if r['crest'] > 16 and not quiet: out.append('weak / unglued')
    return out

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('src'); ap.add_argument('--sections'); ap.add_argument('--bpm', type=float, default=128)
    ap.add_argument('--yml'); a = ap.parse_args()
    x = load(a.src); bpm = a.bpm; secs = None
    if a.sections:
        d = yaml.safe_load(open(a.sections)); bpm = d.get('bpm', bpm)
        secs = d.get('flat') or d.get('sections')
    bar = 240 / bpm * SR; rows = []; b0 = 0
    if not secs: secs = [dict(name=f'bar {i * 8 + 1}', bars=8) for i in range(max(1, int(round(x.shape[1] / bar / 8))))]
    print(f"{'section':12s} {'rms':>6} {'crest':>5}  " + ' '.join(f'{n:>6}' for n in NAMES) + f" {'width':>5} {'on/bar':>6} {'flux':>5} {'tonal':>5} {'motion':>6}  flags")
    prev = None; loud = None
    for s in secs:
        seg = x[:, int(b0 * bar):int((b0 + s['bars']) * bar)]; b0 += s['bars']
        if seg.shape[1] < 4096: continue
        r = measure(seg, bpm); flux = None if prev is None else float(np.linalg.norm(r['prof'] - prev)); prev = r['prof']
        loud = r['rms'] if loud is None else max(loud, r['rms']); fl = flags(r, flux, r['rms'] < loud - 8)
        print(f"{str(s['name'])[:12]:12s} {r['rms']:6.1f} {r['crest']:5.1f}  " + ' '.join(f'{v:6.1f}' for v in r['bands']) + f" {r['width']:5.2f} {r['onsets']:6.1f} {(flux if flux is not None else 0):5.2f} {r['tonal']:5.2f} {r['motion']:6.2f}  {', '.join(fl)}")
        rows.append(dict(name=s['name'], rms=round(float(r['rms']), 1), crest=round(float(r['crest']), 1), bands={n: round(float(v), 1) for n, v in zip(NAMES, r['bands'])},
                         width=round(r['width'], 2), onsets=round(r['onsets'], 1), flux=None if flux is None else round(flux, 2), tonal=round(r['tonal'], 2), motion=round(r['motion'], 2), flags=fl))
    if a.yml: yaml.safe_dump(dict(rows=rows), open(a.yml, 'w'), sort_keys=False)

if __name__ == '__main__': main()
