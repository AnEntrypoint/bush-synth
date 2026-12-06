"""studio/busprof.py: savi 11-26. Proves studio/inst/bus.py (the Faust mix bus) against the WebAudio chain it replaced:
the same IRs, RBJ biquads (WebAudio Q 1 dB) and tanh curve in numpy. Prints wet/dry RMS per path, the dB difference, the
calibrated reverb gains, and the bus's cpu share in DawDreamer.  python3 studio/busprof.py [--cal]"""
import sys, os, time, argparse
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, os.path.join(ROOT, 'studio', 'inst'))
import numpy as np, dawdreamer as dd, bus as BUS
from scipy.signal import lfilter, fftconvolve
SR, N = 48000, 48000 * 6
rs = np.random.default_rng(7)
def rbj(kind, f, x, q=10 ** (1 / 20)):
    w = 2 * np.pi * f / SR; al = np.sin(w) / (2 * q); c = np.cos(w)
    b = [(1 - c) / 2, 1 - c, (1 - c) / 2] if kind == 'lp' else [(1 + c) / 2, -(1 + c), (1 + c) / 2]
    return lfilter(b, [1 + al, -2 * c, 1 - al], x)
def ret(x): return rbj('lp', 4500, rbj('hp', 280, x))
def ir_room():
    n = int(SR * 1.8); out = []
    for c in range(2):
        r = rs.uniform(-1, 1, n); d = np.zeros(n); lp = 0.0; i = np.arange(n); k = 0.55 - 0.4 * i / n
        for j in range(n): lp += (r[j] - lp) * k[j]; d[j] = lp
        out.append(d * (1 - i / n) ** 3.2)
    pw = np.sqrt(sum((d * d).sum() for d in out) / (2 * n)); k = 1 / max(pw, 0.000125) * 0.00125 * 44100 / SR   # ConvolverNode normalize=true (Chrome's calibration)
    return [d * k for d in out]
def ir_hall():
    n = int(SR * 2.6); out = []; e = 0
    for c in range(2):
        r = rs.uniform(-1, 1, n); d = np.zeros(n); lp = 0.0; i = np.arange(n); k = 0.5 - 0.42 * i / n
        for j in range(n): lp += (r[j] - lp) * k[j]; d[j] = lp
        d = d * np.exp(-6.9 * i / n) * np.minimum(1, i / (0.012 * SR)); e += (d * d).sum(); out.append(d)
    k2 = 1 / np.sqrt(e / 2); return [d * k2 for d in out]
def hits():   # 16th-note noise hits at 132 bpm, -12 dB peaks, stereo
    x = np.zeros((2, N)); step = int(SR * 60 / 132 / 4)
    for s in range(0, N - 4000, step): e = np.exp(-np.arange(4000) / (0.03 * SR)); x[:, s:s + 4000] += 0.25 * rs.uniform(-1, 1, (2, 4000)) * e
    return x
def faust(src, ins, secs=N / SR):
    eng = dd.RenderEngine(SR, 128); pb = eng.make_playback_processor('in', ins); fp = eng.make_faust_processor('bus'); fp.set_dsp_string(src)
    assert fp.compile(), 'bus compile failed'; eng.load_graph([(pb, []), (fp, ['in'])]); t = time.perf_counter(); eng.render(secs); dt = time.perf_counter() - t
    return eng.get_audio(), dt / secs * 100
rms = lambda a: 20 * np.log10(np.sqrt(np.mean(np.square(a))) + 1e-12)
def path(ch, src):
    x = hits(); ins = np.zeros((10, N)); ins[2 * ch:2 * ch + 2] = x; y, cpu = faust(src, ins); return x, y, cpu
if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('--cal', action='store_true'); a = ap.parse_args()
    room, hall = ir_room(), ir_hall()
    rg, vg = BUS.ROOM_G, BUS.VERB_G
    if a.cal:   # match wet RMS with gain 1, then set the constants
        x, y, _ = path(1, BUS.code(1.0, 1.0)); ref = np.array([0.9 * ret(fftconvolve(x[c], room[c])[:N]) for c in range(2)]); rg = 10 ** ((rms(ref) - rms(y)) / 20)
        x, y, _ = path(4, BUS.code(1.0, 1.0)); ref = np.array([ret(fftconvolve(x[c], hall[c])[:N]) for c in range(2)]); vg = 10 ** ((rms(ref) - rms(y)) / 20)
        print('CAL ROOM_G = %.4f  VERB_G = %.4f' % (rg, vg))
    src = BUS.code(rg, vg)
    x, y, cpu = path(0, src); ref = np.tanh(0.75 * np.clip(x, -2, 2)) / np.tanh(0.75); print('kit dry  (sat+glue)  faust %6.2f dB  ref %6.2f dB  diff %+.2f dB  cpu %.2f%%' % (rms(y), rms(ref), rms(y) - rms(ref), cpu))
    x, y, _ = path(1, src); ref = np.array([0.9 * ret(fftconvolve(x[c], room[c])[:N]) for c in range(2)]); print('room ret (was conv)  faust %6.2f dB  ref %6.2f dB  diff %+.2f dB' % (rms(y), rms(ref), rms(y) - rms(ref)))
    x, y, _ = path(4, src); ref = np.array([ret(fftconvolve(x[c], hall[c])[:N]) for c in range(2)]); print('hall ret (was conv)  faust %6.2f dB  ref %6.2f dB  diff %+.2f dB' % (rms(y), rms(ref), rms(y) - rms(ref)))
    x, y, _ = path(2, src); d = int(0.35 * SR); ref = np.zeros((2, N))
    for c in range(2):   # the old delay loop sample by sample is slow: fb 0.45, the loop as an IIR on delayed taps
        h = ret(np.r_[1.0, np.zeros(SR)]) ; h = rbj('hp', 280, np.r_[1.0, np.zeros(SR)]); u = rbj('hp', 280, x[c]); acc = np.zeros(N); g = 1.0; tap = u.copy()
        for k in range(1, 12): tap = rbj('lp', 4500, np.r_[np.zeros(d), tap[:-d]]); acc += tap * g; tap = tap * 0.45; g = 1.0
        ref[c] = 0.8 * acc
    print('dub ret  (was delay)  faust %6.2f dB  ref %6.2f dB  diff %+.2f dB' % (rms(y), rms(ref), rms(y) - rms(ref)))
    x, y, _ = path(3, src); print('mel dry  (pass)      faust %6.2f dB  ref %6.2f dB  diff %+.2f dB' % (rms(y), rms(x), rms(y) - rms(x)))
