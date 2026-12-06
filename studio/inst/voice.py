"""studio/inst/voice.py: TALKING LEADS, GRAIN AND ORGANIC PLUCKS (render.py contract, pure numpy/scipy: no Faust compile).
song.yml:  inst: voice.talkbox | voice.vocal_chop | voice.granular | voice.organic_pluck    params: { preset: ..., <overrides> }
Cheat sheet: studio/inst/voice.md.
  talkbox      rich saw/pulse carrier (unison, drive) through a moving 5-formant vocal tract (STFT, frame-exact) driven by
               phoneme strings per note (`words: 'yo wa ee-oh tok'`): vowels glide, consonants (s t k p w y m n l r ...) are
               real noise bursts / closures. Mono legato pitch with glide, `~` slides, delayed vibrato.
  vocal_chop   the same tract, polyphonic, short: 'ah / oh / ee' stabs with formant shift and an end-of-note fall.
  granular     grain cloud over a per-note source (supersaw, saw, sine, pitched noise, pluck, voice, or a wav file):
               size, density, pitch spray, octave shimmer, position/scan/freeze, reverse, stereo spread, tempo-synced grains.
  organic_pluck Karplus-Strong string + modal bars/tines + body resonance: kalimba, oud, hang, marimba, koto, ...
Every instrument: preset, then any explicit param wins; swept params (song.yml sweeps:) are read per frame / per note.
Output peak = normalize (0.5) * gain.
"""
import os, re
import numpy as np
from scipy.signal import stft, istft, lfilter, butter, sosfilt

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

def beats_to_s(v, bpm):
    """'1/16' '1/8d' '1/4t' '3/16' '2bars' or a number of seconds."""
    if isinstance(v, (int, float)): return float(v)
    s = str(v).strip().lower()
    m = re.fullmatch(r'(\d+(?:\.\d+)?)\s*bars?', s)
    if m: return float(m.group(1)) * 240.0 / bpm
    m = re.fullmatch(r'(\d+)/(\d+)([dt.]?)', s)
    if not m: raise ValueError(f'voice: bad tempo value {v!r}')
    w = float(m.group(1)) / float(m.group(2)) * 240.0 / bpm
    return w * (1.5 if m.group(3) in ('d', '.') else 2 / 3 if m.group(3) == 't' else 1)

# ---------------------------------------------------------------- shared plumbing
def _cfg(p, defaults, presets, first):
    m = dict(defaults)
    name = p.get('preset', first)
    if name not in presets: raise ValueError(f'voice: unknown preset {name!r}; have {sorted(presets)}')
    m.update(presets[name])
    m.update({k: v for k, v in p.items() if k not in ('curves', 'preset')})
    return m

class _Val:
    """a param read as a constant or, when swept, at sample index/indices."""
    def __init__(self, m, curves): self.m, self.c = m, curves or {}
    def __call__(self, k, at=None):
        if k in self.c and at is not None:
            a = np.asarray(self.c[k], np.float32)
            v = a[np.clip(np.asarray(at, int), 0, len(a) - 1)]
            return np.where(v == 0, float(self.m[k]), v) if np.ndim(v) else (float(self.m[k]) if v == 0 else float(v))
        return float(self.m[k])

def _hz(note): return 440.0 * 2.0 ** ((np.asarray(note, np.float64) - 69) / 12.0)

def _blep(t, dt):
    out = np.zeros_like(t)
    a = t < dt; x = t[a] / dt[a]; out[a] = 2 * x - x * x - 1
    b = t > 1 - dt; x = (t[b] - 1) / dt[b]; out[b] = x * x + 2 * x + 1
    return out

def _saw(ph, dt):
    t = ph % 1.0
    return 2 * t - 1 - _blep(t, dt)

def _carrier(freq, m, rng, side):
    """band-limited saw/pulse unison stack (+sub, +drive) over a per-sample frequency lane."""
    sr = m['sr']; uni = max(1, int(m['unison'])); det = float(m['detune']); pw = float(m['pw'])
    out = np.zeros(len(freq), np.float64)
    for v in range(uni):
        off = 0.0 if uni == 1 else (v / (uni - 1) - 0.5) * 2 * det
        off += side * det * 0.15                       # L/R not identical: width from the stack itself
        f = freq * 2 ** (off / 1200.0)
        dt = np.clip(f / sr, 1e-6, 0.5)
        ph = np.cumsum(dt) + rng.random()
        s = _saw(ph, dt)
        if m['pulse'] > 0: s = s * (1 - m['pulse']) + m['pulse'] * 0.5 * (s - _saw(ph + pw, dt))
        out += s
    out /= np.sqrt(uni)
    if m['sub'] > 0: out += m['sub'] * np.sin(2 * np.pi * np.cumsum(freq / sr / 2))
    if m['buzz'] > 0: out = np.tanh(out * (1 + 6 * m['buzz'])) / np.tanh(1 + 6 * m['buzz'])
    return out

def _filt(x, m, sr):
    if m.get('hpf', 0) and m['hpf'] > 20: x = sosfilt(butter(2, m['hpf'], 'hp', fs=sr, output='sos'), x, axis=-1)
    if m.get('lpf', 0) and m['lpf'] < sr * 0.45: x = sosfilt(butter(2, m['lpf'], 'lp', fs=sr, output='sos'), x, axis=-1)
    return x

def _echo(x, m, bpm, sr):
    """tempo echo, ping-pong, darkened repeats. x: (2, n)."""
    wet = float(m.get('delay_wet', 0))
    if wet <= 0: return x
    D = max(1, int(beats_to_s(m.get('delay_time', '3/16'), bpm) * sr)); fb = float(m.get('delay_fb', 0.35))
    mono = x.mean(0); n = len(mono)
    y = np.zeros(n + D); y[D:] = mono                        # y[k] = in[k-D] + fb*y[k-D]
    for k in range(D, n + D, D):
        e = min(k + D, n + D); y[k:e] += fb * y[k - D:e - D]
    y = y[:n]
    y = sosfilt(butter(1, [300, float(m.get('delay_lpf', 3500))], 'bp', fs=sr, output='sos'), y)
    half = D // 2
    l = y; r = np.concatenate([np.zeros(half), y[:-half or None]])[:n] if half else y
    return x + wet * np.stack([l * 1.0, r * 0.9])

def _finish(out, m, curves, n):
    out = np.nan_to_num(np.asarray(out, np.float64))
    if out.ndim == 1: out = np.stack([out, out])
    pk = float(np.abs(out).max())
    if pk > 1e-9: out *= float(m['normalize']) / pk
    g = curves.get('gain') if curves else None
    out *= np.where(np.asarray(g) == 0, float(m['gain']), g) if g is not None else float(m['gain'])
    return out[:, :n].astype(np.float32)

# ---------------------------------------------------------------- the vocal tract
# name: (F1..F5 Hz, amp dB, bw Hz, voiced 0..1, noise 0..1, noise centre Hz, noise width Hz, kind, length s)
# kind: v vowel (shares the note), g glide/nasal/liquid (short, voiced), f fricative, p plosive (closure + burst)
_V = lambda F, A, B: (F, A, B, 1.0, 0.0, 3000, 1000, 'v', 0)
PH = {
    'a':  _V([700, 1220, 2600, 3200, 3600], [0, -5, -9, -14, -24], [80, 90, 120, 130, 140]),
    'aa': _V([750, 1100, 2550, 3150, 3600], [0, -4, -10, -14, -24], [90, 90, 120, 130, 140]),
    'ae': _V([660, 1720, 2410, 3300, 3700], [0, -6, -10, -16, -24], [80, 90, 120, 130, 140]),
    'e':  _V([450, 1900, 2550, 3250, 3600], [0, -10, -12, -16, -24], [70, 80, 100, 120, 120]),
    'i':  _V([290, 2250, 2950, 3400, 3800], [0, -12, -14, -18, -28], [45, 90, 100, 120, 120]),
    'o':  _V([450, 800, 2600, 2900, 3300], [0, -6, -16, -18, -28], [60, 80, 100, 120, 120]),
    'u':  _V([320, 640, 2500, 2900, 3300], [0, -12, -20, -22, -30], [45, 60, 100, 120, 120]),
    'uh': _V([620, 1180, 2390, 3300, 3700], [0, -7, -12, -16, -24], [80, 90, 110, 130, 140]),
    'er': _V([480, 1300, 1650, 3200, 3700], [0, -8, -8, -18, -26], [70, 90, 100, 120, 140]),
    'w':  ([290, 610, 2150, 3000, 3300], [-3, -18, -26, -30, -34], [50, 60, 100, 120, 120], 0.8, 0, 3000, 1000, 'g', 0.06),
    'y':  ([260, 2300, 3050, 3500, 3900], [-3, -12, -14, -20, -28], [45, 90, 100, 120, 120], 0.8, 0, 3000, 1000, 'g', 0.05),
    'm':  ([260, 1000, 2200, 3000, 3500], [-6, -30, -30, -34, -40], [50, 120, 150, 150, 150], 0.55, 0, 3000, 1000, 'g', 0.07),
    'n':  ([260, 1700, 2600, 3200, 3600], [-6, -26, -26, -32, -40], [50, 120, 150, 150, 150], 0.55, 0, 3000, 1000, 'g', 0.06),
    'l':  ([360, 1250, 2800, 3300, 3700], [-3, -14, -18, -22, -30], [60, 90, 120, 120, 120], 0.8, 0, 3000, 1000, 'g', 0.05),
    'r':  ([420, 1250, 1600, 3200, 3700], [-3, -10, -10, -22, -30], [70, 90, 100, 120, 140], 0.8, 0, 3000, 1000, 'g', 0.06),
    's':  ([400, 1800, 2600, 3300, 3700], [-40] * 5, [80] * 5, 0.0, 1.0, 7200, 2400, 'f', 0.09),
    'z':  ([300, 1800, 2600, 3300, 3700], [-12, -30, -30, -30, -40], [80] * 5, 0.35, 0.7, 6800, 2400, 'f', 0.07),
    'sh': ([400, 1800, 2600, 3300, 3700], [-40] * 5, [80] * 5, 0.0, 1.0, 3300, 1400, 'f', 0.1),
    'f':  ([400, 1200, 2600, 3300, 3700], [-40] * 5, [80] * 5, 0.0, 0.45, 5500, 4500, 'f', 0.08),
    'v':  ([300, 1200, 2600, 3300, 3700], [-12, -30, -30, -30, -40], [80] * 5, 0.4, 0.35, 5000, 4000, 'f', 0.06),
    'h':  ([600, 1300, 2500, 3300, 3700], [-30] * 5, [100] * 5, 0.0, 0.5, 1600, 1500, 'f', 0.06),
    'th': ([400, 1400, 2600, 3300, 3700], [-40] * 5, [80] * 5, 0.0, 0.4, 6000, 5000, 'f', 0.06),
    'ch': ([400, 1800, 2600, 3300, 3700], [-40] * 5, [80] * 5, 0.0, 1.0, 3600, 1600, 'p', 0.09),
    't':  ([400, 1800, 2600, 3300, 3700], [-40] * 5, [80] * 5, 0.0, 1.0, 4500, 3000, 'p', 0.05),
    'k':  ([400, 1500, 2000, 3300, 3700], [-40] * 5, [80] * 5, 0.0, 1.0, 2200, 1200, 'p', 0.06),
    'p':  ([400, 800, 2300, 3300, 3700], [-40] * 5, [80] * 5, 0.0, 0.7, 1000, 1500, 'p', 0.04),
    'd':  ([300, 1800, 2600, 3300, 3700], [-20] * 5, [80] * 5, 0.3, 0.6, 4000, 3000, 'p', 0.035),
    'g':  ([300, 1500, 2000, 3300, 3700], [-20] * 5, [80] * 5, 0.3, 0.6, 2000, 1200, 'p', 0.04),
    'b':  ([300, 800, 2300, 3300, 3700], [-20] * 5, [80] * 5, 0.3, 0.4, 900, 1200, 'p', 0.03),
    '_':  ([500, 1500, 2500, 3300, 3700], [-60] * 5, [80] * 5, 0.0, 0.0, 3000, 1000, 'p', 0.05),
}
DIPH = {'ay': ['e', 'i'], 'ai': ['a', 'i'], 'ow': ['a', 'u'], 'oy': ['o', 'i'], 'ee': ['i'], 'oo': ['u'], 'ah': ['aa'],
        'oh': ['o'], 'eh': ['e'], 'ih': ['i'], 'yo': ['y', 'o'], 'x': ['k', 's'], 'q': ['_'], 'j': ['d', 'sh'], 'c': ['k']}
NAMES = list(PH)
_TAB = {k: np.array([PH[nm][i] for nm in NAMES], np.float64) for i, k in enumerate(['F', 'A', 'B'])}
_TAB.update({k: np.array([PH[nm][i] for nm in NAMES], np.float64) for i, k in [(3, 'vo'), (4, 'nz'), (5, 'nf'), (6, 'nb'), (8, 'len')]})
_KIND = [PH[nm][7] for nm in NAMES]

def phonemes(word):
    """'yo-wa' -> ['y','o','w','a'] ; longest match first over PH and DIPH ; '-' '.' ',' separate."""
    w = str(word).lower(); out = []; i = 0
    keys = sorted(set(PH) | set(DIPH), key=len, reverse=True)
    while i < len(w):
        for k in keys:
            if w.startswith(k, i):
                out += DIPH.get(k, [k]); i += len(k); break
        else: i += 1
    return out or ['a']

def _items(m):
    w = m.get('words') or m.get('vowels') or 'a'
    return [str(x) for x in w] if isinstance(w, (list, tuple)) else str(w).split()

def _timeline(evs, m, sr, bpm):
    """(start_sample, phoneme_index, gate_end) segments: each note speaks its item; vowels share the note,
    consonants keep their own length (x `consonant`). vowel_rate: '1/16' steps the item's sounds on the grid instead."""
    items = [phonemes(x) for x in _items(m)]; segs = []; cs = float(m['consonant'])
    rate = m.get('vowel_rate'); rate = beats_to_s(rate, bpm) * sr if rate else None
    starts = sorted({e['t'] for e in evs}); first = {}
    for e in evs: first.setdefault(e['t'], e)
    for i, t in enumerate(starts):
        e = first[t]; ph = items[i % len(items)]; dur = max(e['dur'], 1)
        if rate:
            k = 0; tt = t
            while tt < t + dur:
                segs.append((tt, NAMES.index(ph[k % len(ph)]))); tt += rate; k += 1
            continue
        clen = [(PH[x][8] * cs * sr if _KIND[NAMES.index(x)] != 'v' else 0) for x in ph]
        nv = sum(1 for x in ph if _KIND[NAMES.index(x)] == 'v') or 1
        vlen = max(dur - sum(clen), 0.03 * sr) / nv
        tt = t
        for x, c in zip(ph, clen):
            segs.append((int(tt), NAMES.index(x))); tt += c if c else vlen
    return segs

def _tract(car, noise, segs, gate, m, V, sr):
    """car, noise: (n,) ; returns the voiced+noise output through the formant bank, frame-exact (hop 128)."""
    n = len(car); nper, hop = 512, 128
    f, tf, C = stft(car, sr, nperseg=nper, noverlap=nper - hop)
    _, _, N = stft(noise, sr, nperseg=nper, noverlap=nper - hop)
    fs = (tf * sr).astype(int)
    if segs:
        st = np.array([s[0] for s in segs]); ix = np.array([s[1] for s in segs])
        order = np.argsort(st, kind='stable'); st, ix = st[order], ix[order]
        j = np.clip(np.searchsorted(st, fs, 'right') - 1, 0, len(st) - 1)
        ph = ix[j]
        # sounds hold after the note: in a rest the last vowel stays put, consonants do not repeat
    else:
        ph = np.full(len(fs), NAMES.index('a'))
    a1 = np.exp(-hop / (max(float(m['vowel_glide']), 0.002) * sr))
    a2 = np.exp(-hop / (0.006 * sr))
    sm = lambda x, a: lfilter([1 - a], [1, -a], x, axis=0, zi=(x[:1] * a))[0]
    shv = V('shift', fs); F = np.exp(sm(np.log(_TAB['F'][ph]), a1)) * (np.asarray(shv)[:, None] if np.ndim(shv) else shv)
    A = 10 ** (sm(_TAB['A'][ph], a1) / 20); B = sm(_TAB['B'][ph], a1) * float(m['bw'])
    vo = sm(_TAB['vo'][ph], a2); nz = sm(_TAB['nz'][ph], a2); nf = sm(_TAB['nf'][ph], a2); nb = sm(_TAB['nb'][ph], a2)
    g = gate[np.clip(fs, 0, n - 1)]
    sharp = V('sharp', fs); tilt = V('tilt', fs)
    fr = f[None, :, None]
    env = (A[:, None, :] / (1 + ((fr - F[:, None, :]) / (B[:, None, :] * 0.5)) ** 2)).sum(-1) + 0.004
    env = env ** (np.asarray(sharp)[:, None] if np.ndim(sharp) else sharp)
    env *= (np.maximum(f, 60)[None, :] / 1000.0) ** ((np.asarray(tilt)[:, None] if np.ndim(tilt) else tilt) / 6.02)
    nenv = np.exp(-0.5 * ((f[None, :] - nf[:, None]) / (nb[:, None] * 0.5)) ** 2) * (nz * g)[:, None] * 3.0
    br = V('breath', fs); nenv += env * ((np.asarray(br) * g)[:, None] if np.ndim(br) else br * g[:, None]) * 0.6
    Y = C * env.T * vo[None, :] + N * nenv.T
    _, y = istft(Y, sr, nperseg=nper, noverlap=nper - hop)
    y = y[:n] if len(y) >= n else np.pad(y, (0, n - len(y)))
    return y

TALK_DEFAULTS = dict(
    words='a', consonant=1.0, vowel_glide=0.05, vowel_rate=None, shift=1.0, bw=1.0, sharp=1.3, tilt=2.0, breath=0.05,
    unison=3, detune=9.0, pulse=0.3, pw=0.35, sub=0.0, buzz=0.35, transpose=0.0,
    glide=0.06, slide=0.09, a=0.008, r=0.12, vib=18.0, vib_rate=5.2, vib_delay=0.25, mono=True, fall=0.0, fall_time=0.12,
    drive=0.25, hpf=90.0, lpf=9000.0, delay_wet=0.0, delay_time='3/16', delay_fb=0.35, delay_lpf=3500.0,
    width=1.0, normalize=0.5, gain=1.0, octave=0)
TALK_PRESETS = {
    'robot':        dict(words='wa ow yeah oh', glide=0.05, vib=10, buzz=0.4, sharp=1.4),
    'zapp':         dict(words='mo-ore yeah-ah oh-wo ba-by', glide=0.09, vib=22, vib_rate=5.5, unison=2, detune=6, pulse=0.15, buzz=0.25, sharp=1.25, delay_wet=0.15),
    'yoi':          dict(words='yoi', vowel_rate='1/16', vowel_glide=0.03, buzz=0.6, drive=0.5, sharp=1.6, tilt=3, vib=0, glide=0.04, delay_wet=0.2),
    'grouch_gurgle': dict(words='wau-ow-ou wo-wa', vowel_rate='1/32', vowel_glide=0.025, unison=4, detune=14, buzz=0.55, sharp=1.5, vib=30, vib_rate=7, drive=0.4, delay_wet=0.22, delay_time='3/16'),
    'growl':        dict(words='o-u-a', vowel_glide=0.12, sub=0.4, buzz=0.8, drive=0.7, sharp=1.8, tilt=0, lpf=5000, unison=3, detune=18, shift=0.85),
    'whisper':      dict(words='ha shee-ah', breath=0.9, buzz=0.0, unison=1, sharp=1.2, vib=0, drive=0.0),
    'speak':        dict(words='tok tu mi', consonant=1.2, vowel_glide=0.035, sharp=1.5, tilt=2.5, unison=1, pulse=0.0, buzz=0.2, vib=6),
}
CHOP_PRESETS = {
    'ah_stab':   dict(words='ah', a=0.004, r=0.08, unison=3, detune=12, shift=1.12, sharp=1.4, vib=0, mono=False, glide=0, drive=0.15),
    'oh_house':  dict(words='oh', a=0.006, r=0.15, unison=4, detune=16, shift=1.18, sharp=1.3, vib=0, mono=False, glide=0, delay_wet=0.15),
    'ee_chop':   dict(words='ee', a=0.002, r=0.05, unison=2, detune=8, shift=1.25, sharp=1.5, vib=0, mono=False, glide=0, tilt=3),
    'diva_stack': dict(words='ah oh ee ah', a=0.01, r=0.2, unison=5, detune=18, shift=1.3, sharp=1.35, vib=12, vib_delay=0.1, mono=False, glide=0, delay_wet=0.2),
    'psy_vox':   dict(words='yo ah wa', a=0.003, r=0.1, unison=3, detune=10, shift=1.0, sharp=1.6, buzz=0.5, fall=-5, fall_time=0.15, vib=0, mono=False, glide=0, delay_wet=0.25),
}

def _voice_engine(events, n, p, presets, first):
    m = _cfg(p, TALK_DEFAULTS, presets, first); curves = p.get('curves') or {}; V = _Val(m, curves)
    sr = int(p.get('sr', 44100)); bpm = float(p.get('bpm', 120)); m['sr'] = sr
    rng = np.random.default_rng(int(p.get('seed', 1)))
    evs = sorted([e for e in events if e.get('note') is not None or 'note' in m], key=lambda e: (e['t'], -(e['note'] or 0)))
    for e in evs:
        if e.get('note') is None: e['note'] = int(m['note'])
    tr = float(m['transpose']) + 12 * int(m['octave'])
    gate = np.zeros(n)
    for e in evs: gate[e['t']:e['t'] + e['dur']] = np.maximum(gate[e['t']:e['t'] + e['dur']], 1.0)
    segs = _timeline(evs, m, sr, bpm)
    ka = np.exp(-1 / (max(m['a'], 1e-4) * sr)); kr = np.exp(-1 / (max(m['r'], 1e-4) * sr))
    idx = np.arange(n)
    cars = [np.zeros(n), np.zeros(n)]
    if m['mono'] and evs:
        heads = {}
        for e in evs: heads.setdefault(e['t'], e)          # chords: the top note talks
        mono = [heads[t] for t in sorted(heads)]
        xs, ys = [], []; prev = mono[0]['note'] + tr
        for e in mono:
            s = e['note'] + tr; g = (m['slide'] if e.get('slide') else m['glide']) * sr
            if g > 0: xs += [e['t'], e['t'] + g]; ys += [prev, s]
            else: xs += [e['t'] - 0.5, e['t']]; ys += [prev, s]
            prev = s
        semi = np.interp(idx, xs, ys)
        on = np.array([e['t'] for e in mono]); j = np.clip(np.searchsorted(on, idx, 'right') - 1, 0, len(on) - 1)
        tau = (idx - on[j]) / sr
        vib = V('vib') * np.sin(2 * np.pi * m['vib_rate'] * idx / sr) * np.clip((tau - m['vib_delay']) / 0.25, 0, 1)
        freq = _hz(semi + vib / 100.0)
        velg = np.zeros(n)
        for e in mono: velg[e['t']:e['t'] + e['dur']] = np.maximum(velg[e['t']:e['t'] + e['dur']], e['vel'] / 0.75 * 0.8)
        eA = lfilter([1 - ka], [1, -ka], velg); eR = lfilter([1 - kr], [1, -kr], velg)
        env = np.maximum(eA, eR) if m['a'] <= m['r'] else np.minimum(eA, eR)
        for c, side in ((0, -1), (1, 1)): cars[c] = _carrier(freq, m, rng, side) * env
    else:
        for e in evs:
            L = min(n - e['t'], e['dur'] + int(m['r'] * sr * 4))
            if L <= 0: continue
            t = np.arange(L) / sr; d = e['dur'] / sr
            semi = e['note'] + tr + m['fall'] * np.clip((t - max(d - m['fall_time'], 0)) / max(m['fall_time'], 1e-3), 0, 1) ** 2
            semi = semi + V('vib') / 100 * np.sin(2 * np.pi * m['vib_rate'] * t) * np.clip((t - m['vib_delay']) / 0.2, 0, 1)
            env = np.clip(t / max(m['a'], 1e-4), 0, 1) * np.where(t < d, 1.0, np.exp(-(t - d) / max(m['r'], 1e-4))) * e['vel']
            for c, side in ((0, -1), (1, 1)): cars[c][e['t']:e['t'] + L] += _carrier(_hz(semi), m, rng, side) * env
    noise = rng.standard_normal(n) * 0.3
    out = np.stack([_tract(cars[c], np.roll(noise, c * 997), segs, gate, m, V, sr) for c in (0, 1)])
    dr = float(m['drive'])
    if dr > 0: out = np.tanh(out / (np.abs(out).max() + 1e-9) * (1 + 5 * dr))
    w = float(m['width']); mid = out.mean(0); side = (out[0] - out[1]) * 0.5 * w; out = np.stack([mid + side, mid - side])
    out = _filt(out, m, sr)
    out = _echo(out, m, bpm, sr)
    return _finish(out, m, curves, n)

def talkbox(events, n, p): return _voice_engine(events, n, p, TALK_PRESETS, 'robot')
def vocal_chop(events, n, p): return _voice_engine(events, n, p, CHOP_PRESETS, 'ah_stab')

# ---------------------------------------------------------------- organic pluck
PLUCK_DEFAULTS = dict(string=1.0, modes=0.0, ratios=[1.0], mode_amps=[1.0], mode_decays=[1.0], decay=1.5, decay_track=0.5,
                      damping=0.0, brightness=0.6, pick=0.15, click=0.0, body=0.5, bodies=[], choke='off', r=0.08,
                      buzz=0.0, spread=0.4, transpose=0.0, octave=0, hpf=40.0, lpf=16000.0, delay_wet=0.0, delay_time='3/16',
                      delay_fb=0.35, delay_lpf=3500.0, normalize=0.5, gain=1.0, ring=4.0)
PLUCK_PRESETS = {
    'kalimba': dict(string=0.25, modes=1.0, ratios=[1, 5.95, 11.8], mode_amps=[1, 0.32, 0.1], mode_decays=[1, 0.22, 0.1],
                    decay=1.8, brightness=0.7, pick=0.3, click=0.35, bodies=[[420, 2.0, 7], [1150, 3.0, 4]]),
    'oud':     dict(string=1.0, decay=1.5, brightness=0.55, pick=0.12, click=0.1,
                    bodies=[[105, 2.5, 7], [240, 2.5, 6], [420, 3.0, 3], [2900, 2.0, 3]]),
    'hang':    dict(string=0.0, modes=1.0, ratios=[1, 2.0, 3.01, 5.02], mode_amps=[1, 0.45, 0.3, 0.06], mode_decays=[1, 0.8, 0.55, 0.3],
                    decay=3.5, decay_track=0.3, brightness=0.4, click=0.12, bodies=[[95, 3.0, 8], [620, 4.0, 3]], spread=0.6),
    'marimba': dict(string=0.0, modes=1.0, ratios=[1, 3.99, 9.2], mode_amps=[1, 0.35, 0.1], mode_decays=[1, 0.25, 0.08],
                    decay=0.9, decay_track=0.6, brightness=0.5, click=0.22, bodies=[[260, 2.0, 5]]),
    'koto':    dict(string=1.0, decay=2.4, brightness=0.8, pick=0.08, click=0.15, bodies=[[180, 2.0, 5], [900, 3.0, 4], [3500, 2.0, 3]]),
    'nylon':   dict(string=1.0, decay=2.0, brightness=0.45, pick=0.2, bodies=[[98, 2.0, 7], [205, 2.5, 5], [400, 3.0, 2]]),
    'harp':    dict(string=1.0, decay=3.0, brightness=0.5, pick=0.5, bodies=[[300, 1.5, 4]], spread=0.7),
    'mbira_buzz': dict(string=0.3, modes=1.0, ratios=[1, 5.6, 12.2], mode_amps=[1, 0.4, 0.12], mode_decays=[1, 0.3, 0.12],
                    decay=2.0, brightness=0.75, click=0.4, buzz=0.45, bodies=[[350, 2.0, 7], [1600, 3.0, 4]]),
    'psy_wood': dict(string=1.0, modes=0.4, ratios=[1, 2.76], mode_amps=[1, 0.3], mode_decays=[1, 0.3], decay=0.35,
                    brightness=0.9, pick=0.1, click=0.3, buzz=0.2, bodies=[[700, 2.0, 5], [2400, 3.0, 4]], delay_wet=0.25),
    'steel_drum': dict(string=0.0, modes=1.0, ratios=[1, 2.0, 3.0, 3.98], mode_amps=[1, 0.6, 0.25, 0.15], mode_decays=[1, 0.6, 0.4, 0.3],
                    decay=1.6, brightness=0.6, click=0.15, bodies=[[500, 2.0, 4]]),
}

def _ks(f, N, sr, t60, bright, pick, rng):
    s = float(np.clip(0.5 - 0.45 * bright, 0.03, 0.5))        # loop lowpass: 0.5 dark .. 0.05 bright
    P = sr / f; L = max(2, int(P - s)); fa = sr / (L + s); r = f / fa
    g = 10 ** (-3.0 / (max(t60, 0.02) * fa))
    M = int(np.ceil(N * r)) + 2
    exc = rng.uniform(-1, 1, L)
    ka = 0.15 + 0.8 * bright; exc = lfilter([ka], [1, -(1 - ka)], exc)   # pick hardness
    pp = int(pick * L)
    if pp > 0: exc = exc - np.roll(exc, pp)
    y = np.zeros(max(M, L + 1)); y[:L] = exc
    k = L
    while k < M:
        e = min(k + L, M)
        prev = y[k - L:e - L]
        pm1 = y[k - L - 1:e - L - 1] if k - L - 1 >= 0 else np.concatenate([[0.0], y[0:e - L - 1]])
        y[k:e] = g * ((1 - s) * prev + s * pm1); k = e
    return np.interp(np.arange(N) * r, np.arange(len(y)), y)

def _peak(f0, q, db, sr):
    A = 10 ** (db / 40); w = 2 * np.pi * f0 / sr; al = np.sin(w) / (2 * q)
    b = [1 + al * A, -2 * np.cos(w), 1 - al * A]; a = [1 + al / A, -2 * np.cos(w), 1 - al / A]
    return np.array(b) / a[0], np.array(a) / a[0]

def organic_pluck(events, n, p):
    m = _cfg(p, PLUCK_DEFAULTS, PLUCK_PRESETS, 'kalimba'); curves = p.get('curves') or {}; V = _Val(m, curves)
    sr = int(p.get('sr', 44100)); bpm = float(p.get('bpm', 120)); rng = np.random.default_rng(int(p.get('seed', 1)))
    out = np.zeros((2, n)); tr = float(m['transpose']) + 12 * int(m['octave'])
    evs = sorted(events, key=lambda e: e['t']); last_end = {}
    for i, e in enumerate(evs):
        note = e['note'] if e.get('note') is not None else int(m.get('note', 60))
        f = float(_hz(note + tr)); t0 = e['t']
        damp = V('damping', t0); br = float(np.clip(V('brightness', t0) + (0.1 if e.get('accent') else 0), 0, 1))
        t60 = V('decay', t0) * (261.6 / f) ** m['decay_track'] * (1 - 0.95 * damp) ** 2
        N = min(n - t0, int(min(t60 * 1.2, m['ring']) * sr) + 1)
        if m['choke'] == 'mono':
            nxt = next((x['t'] for x in evs[i + 1:] if x['t'] > t0), None)
            if nxt is not None: N = min(N, nxt - t0 + int(0.02 * sr))
        if N <= 8: continue
        t = np.arange(N) / sr; x = np.zeros(N)
        if m['string'] > 0: x += m['string'] * _ks(f, N, sr, t60, br, m['pick'], rng)
        if m['modes'] > 0:
            for rr, aa, dd in zip(m['ratios'], m['mode_amps'], m['mode_decays']):
                fm = f * rr
                if fm > sr * 0.45: continue
                tau = max(t60 * dd, 0.01) / 6.9
                x += m['modes'] * aa * (0.4 + br * 0.6 if rr > 1 else 1) * np.sin(2 * np.pi * fm * t + rng.random() * 0.3) * np.exp(-t / tau)
            x *= np.clip(t / 0.0015, 0, 1)
        if m['click'] > 0:
            c = int(0.006 * sr); ck = rng.standard_normal(min(c, N)) * np.exp(-np.arange(min(c, N)) / (0.0012 * sr))
            ck = lfilter([0.3 + 0.6 * br], [1, -(0.7 - 0.6 * br)], ck); x[:len(ck)] += m['click'] * ck * 2
        if m['choke'] == 'note':
            d = e['dur']; rel = np.exp(-np.maximum(np.arange(N) - d, 0) / max(m['r'] * sr, 1)); x *= rel
        x *= np.clip(t[-1] - t, 0, 0.01) / 0.01 if N > 10 else 1
        x *= e['vel']
        pan = (rng.random() - 0.5) * m['spread']
        out[0, t0:t0 + N] += x * np.sqrt(0.5 - pan * 0.5) * 1.414
        out[1, t0:t0 + N] += x * np.sqrt(0.5 + pan * 0.5) * 1.414
    bd = (V('body', 0) / 0.5)
    for c, sk in ((0, 0.985), (1, 1.015)):
        for f0, q, db in m['bodies']:
            b, a = _peak(f0 * sk, q, db * bd, sr); out[c] = lfilter(b, a, out[c])
    if m['buzz'] > 0:
        k = 1 + 8 * m['buzz']; pk = np.abs(out).max() + 1e-9
        out = out * (1 - m['buzz']) + m['buzz'] * np.tanh(out / pk * k) * pk / np.tanh(k) * 0.8
    out = _filt(out, m, sr); out = _echo(out, m, bpm, sr)
    return _finish(out, m, curves, n)

# ---------------------------------------------------------------- granular
GRAIN_DEFAULTS = dict(source='supersaw', sample=None, src_len=2.0, size=0.12, density=40.0, spray=0.15, octaves=0.0,
                      position=0.3, jitter=0.1, scan=0.25, freeze=False, reverse=0.0, spread=0.8, window='hann',
                      sync=None, sync_prob=1.0, a=0.3, r=1.0, transpose=0.0, octave=0, vowels='a o',
                      hpf=80.0, lpf=12000.0, delay_wet=0.0, delay_time='3/16', delay_fb=0.4, delay_lpf=3500.0,
                      normalize=0.5, gain=1.0)
GRAIN_PRESETS = {
    'cloud':      dict(source='supersaw', size=0.14, density=36, spray=0.12, scan=0.3, spread=0.9, a=0.4, r=1.5),
    'shimmer':    dict(source='saw', size=0.22, density=28, spray=0.05, octaves=0.35, spread=1.0, a=0.6, r=2.5, lpf=14000, delay_wet=0.3, delay_time='3/8'),
    'freeze_pad': dict(source='supersaw', freeze=True, position=0.45, jitter=0.04, size=0.25, density=30, spray=0.08, a=1.0, r=2.0, spread=1.0),
    'glitch_spray': dict(source='saw', size=0.03, density=55, spray=7.0, reverse=0.35, jitter=0.5, spread=1.0, sync='1/32', sync_prob=0.6, a=0.005, r=0.2, delay_wet=0.2),
    'noise_wash': dict(source='noise', size=0.18, density=45, spray=2.0, scan=0.4, spread=1.0, a=0.8, r=2.5, lpf=9000),
    'vox_cloud':  dict(source='voice', vowels='a o i', size=0.16, density=32, spray=0.1, octaves=0.15, scan=0.35, spread=0.9, a=0.3, r=1.8),
    'pluck_dust': dict(source='pluck', size=0.06, density=40, spray=0.05, octaves=0.25, position=0.0, jitter=0.25, scan=0.05, spread=1.0, a=0.01, r=1.2),
}
_SAMPLE_CACHE = {}

def _grain_source(m, f, sr, rng):
    L = int(m['src_len'] * sr); t = np.arange(L) / sr; s = m['source']
    if m.get('sample'):
        path = m['sample'] if os.path.isabs(m['sample']) else os.path.join(ROOT, m['sample'])
        if path not in _SAMPLE_CACHE:
            from scipy.io import wavfile
            rate, d = wavfile.read(path); d = d.astype(np.float64); d = d.mean(1) if d.ndim > 1 else d
            if rate != sr: d = np.interp(np.arange(int(len(d) * sr / rate)) * rate / sr, np.arange(len(d)), d)
            _SAMPLE_CACHE[path] = d / (np.abs(d).max() + 1e-9)
        d = _SAMPLE_CACHE[path]; root = float(_hz(m.get('root', 60))); r = f / root
        return np.interp(np.arange(L) * r, np.arange(len(d)), d, right=0)
    if s in ('supersaw', 'saw'):
        mm = dict(sr=sr, unison=7 if s == 'supersaw' else 1, detune=22.0, pw=0.5, pulse=0.0, sub=0.0, buzz=0.0)
        return _carrier(np.full(L, f), mm, rng, 0)
    if s == 'sine': return np.sin(2 * np.pi * f * t + 1.5 * np.sin(2 * np.pi * f * 2 * t) * np.exp(-t))
    if s == 'noise':
        b, a = _peak(min(f * 2, sr * 0.4), 6.0, 24, sr); return lfilter(b, a, rng.standard_normal(L)) * 0.2
    if s == 'pluck':
        return _ks(f, L, sr, 2.0, 0.7, 0.2, rng)
    if s == 'voice':
        car = _carrier(np.full(L, f), dict(sr=sr, unison=3, detune=10.0, pw=0.35, pulse=0.3, sub=0.0, buzz=0.3), rng, 0)
        ph = phonemes(m['vowels']); segs = [(int(i * L / len(ph)), NAMES.index(x)) for i, x in enumerate(ph)]
        mm = dict(TALK_DEFAULTS, vowel_glide=0.15)
        return _tract(car, np.zeros(L), segs, np.ones(L), mm, _Val(mm, {}), sr)
    raise ValueError(f'voice.granular: unknown source {s!r}')

def granular(events, n, p):
    m = _cfg(p, GRAIN_DEFAULTS, GRAIN_PRESETS, 'cloud'); curves = p.get('curves') or {}; V = _Val(m, curves)
    sr = int(p.get('sr', 44100)); bpm = float(p.get('bpm', 120)); rng = np.random.default_rng(int(p.get('seed', 1)))
    out = np.zeros((2, n)); tr = float(m['transpose']) + 12 * int(m['octave']); cache = {}
    sync = beats_to_s(m['sync'], bpm) * sr if m.get('sync') else None
    for e in events:
        note = e['note'] if e.get('note') is not None else int(m.get('note', 60))
        f = float(_hz(note + tr))
        if note not in cache: cache[note] = _grain_source(m, f, sr, rng)
        src = cache[note]; L = len(src)
        t0 = e['t']; t1 = min(n, t0 + e['dur'] + int(m['r'] * sr))
        if sync:
            times = np.arange(np.ceil(t0 / sync) * sync, t1, sync); times = times[rng.random(len(times)) < m['sync_prob']]
        else:
            dens = V('density', t0); cnt = rng.poisson(max(dens, 0.1) * (t1 - t0) / sr)
            times = np.sort(rng.uniform(t0, t1, cnt))
        for tg in times.astype(int):
            el = (tg - t0) / sr; d = e['dur'] / sr
            amp = min(el / max(m['a'], 1e-3), 1.0) * (1.0 if el < d else np.exp(-(el - d) / max(m['r'] / 3, 1e-3)))
            if amp < 1e-3: continue
            G = max(16, int(V('size', tg) * sr))
            semi = rng.standard_normal() * V('spray', tg) * 0.5
            if rng.random() < m['octaves']: semi += 12 * rng.choice([-1, 1, 1])
            ratio = 2 ** (semi / 12)
            pos = V('position', tg) + (0 if m['freeze'] else V('scan', tg) * el / m['src_len']) + rng.uniform(-1, 1) * V('jitter', tg) * 0.5
            start = (pos % 1.0) * L
            rd = start + np.arange(G) * ratio
            g = np.interp(rd % L, np.arange(L), src)
            if rng.random() < m['reverse']: g = g[::-1]
            w = np.hanning(G) if m['window'] == 'hann' else (np.exp(-np.arange(G) / (G / 5)) * np.clip(np.arange(G) / 40, 0, 1) if m['window'] == 'perc' else 1 - np.abs(np.linspace(-1, 1, G)))
            g = g * w * amp * e['vel']
            e2 = min(n, tg + G); g = g[:e2 - tg]
            pan = (rng.random() - 0.5) * V('spread', tg)
            out[0, tg:e2] += g * np.sqrt(0.5 - pan * 0.5); out[1, tg:e2] += g * np.sqrt(0.5 + pan * 0.5)
    out = _filt(out, m, sr); out = _echo(out, m, bpm, sr)
    return _finish(out, m, curves, n)

PRESETS = {'talkbox': TALK_PRESETS, 'vocal_chop': CHOP_PRESETS, 'granular': GRAIN_PRESETS, 'organic_pluck': PLUCK_PRESETS}
INSTRUMENTS = {'talkbox': talkbox, 'vocal_chop': vocal_chop, 'granular': granular, 'organic_pluck': organic_pluck}
