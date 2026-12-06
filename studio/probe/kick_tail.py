import sys, json, os, numpy as np
from scipy import signal
d = sys.argv[1]; bpm = float(sys.argv[2]); z = np.load(os.path.join(d, 'stems.npz')); j = json.load(open(os.path.join(d, 'stems.json'))); sr = j['sr']; k = z['stem_kick'].mean(0)
hi = signal.sosfilt(signal.butter(4, 2000, 'high', fs=sr, output='sos'), k); beat = int(sr * 60 / bpm); env = np.abs(k); pk = signal.find_peaks(env, height=env.max() * 0.5, distance=int(beat * 0.8))[0][2:40]
def db(x): return 20 * np.log10(max(float(np.sqrt(np.mean(np.square(x)))), 1e-9))
r = [(db(hi[p:p + int(.008 * sr)]) - db(k[p:p + int(.05 * sr)]), db(hi[p + int(.04 * sr):p + int(.15 * sr)]) - db(k[p:p + int(.05 * sr)]), db(k[p + int(.2 * sr):p + int(.35 * sr)]) - db(k[p:p + int(.05 * sr)])) for p in pk]
r = np.median(np.array(r), 0); print(f"kick alone, {len(pk)} hits: highs above 2 kHz in the first 8 ms {r[0]:+.1f} dB against the body; highs 40-150 ms after the hit {r[1]:+.1f} dB; whole signal 200-350 ms after {r[2]:+.1f} dB")
