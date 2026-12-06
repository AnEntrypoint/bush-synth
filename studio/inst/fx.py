"""studio/inst/fx.py: transition FX (riser, impact, sweep) and the DJ/psy transitions toolkit (see fx.md).
numpy builds the sources and their control curves (seeded noise, phase-accumulated detuned saws,
envelopes, filter trajectories); one Faust program per instrument runs the time-varying filters and the
reverb over the span the events cover (DawDreamer, automation at audio rate). Each returns (2, n),
normalised so its loudest hit peaks at 0.5.
"""
import numpy as np
import dawdreamer as dd

BS = 256
PEAK = 0.5


def _faust(code, inputs, autos, sr):
    """inputs: (ch, L) float32 fed through a playback processor; autos: {slider: (L,) array}."""
    L = inputs.shape[1]
    eng = dd.RenderEngine(sr, BS)
    play = eng.make_playback_processor('play', inputs.astype(np.float32))
    fp = eng.make_faust_processor('dawdreamer')
    fp.set_dsp_string(code)
    if not fp.compile():
        raise RuntimeError('faust compile failed')
    for k, v in autos.items():
        fp.set_automation('/dawdreamer/' + k, np.ascontiguousarray(v, dtype=np.float32))
    eng.load_graph([(play, []), (fp, ['play'])])
    eng.render(L / sr)
    a = eng.get_audio()[:, :L]
    if a.shape[1] < L:
        a = np.pad(a, ((0, 0), (0, L - a.shape[1])))
    return a


def _curve(p, name, default, n):
    c = (p.get('curves') or {}).get(name)
    if c is not None:
        return np.asarray(c, np.float32)
    return np.full(n, float(p.get(name, default)), np.float32)


def _finish(seg, a, n, norm=True):
    out = np.zeros((2, n), np.float32)
    L = min(seg.shape[1], n - a)
    out[:, a:a + L] = seg[:, :L]
    out -= out.mean(axis=1, keepdims=True) * 0  # DC handled by the highpass in each chain
    m = float(np.abs(out).max())
    if norm and m > 1e-9:
        out *= PEAK / m
    return out


def _saws(freq, sr, voices, detune_c, rng):
    """detuned saw stack: freq (L,) Hz, detune curve in cents (L,), returns (2, L) spread."""
    L = len(freq)
    out = np.zeros((2, L), np.float32)
    offs = np.linspace(-1, 1, voices)
    for i, o in enumerate(offs):
        f = freq * 2 ** (o * detune_c / 1200.0)
        ph = (rng.random() + np.cumsum(f) / sr) % 1.0
        s = (2 * ph - 1).astype(np.float32)
        pan = 0.5 + 0.45 * o
        out[0] += s * np.sqrt(1 - pan)
        out[1] += s * np.sqrt(pan)
    return out / voices


# ---------------------------------------------------------------- riser
RISER_DSP = '''
import("stdfaust.lib");
bf = hslider("bf", 800, 20, 20000, 0.01);
hf = hslider("hf", 80, 20, 20000, 0.01);
lf = hslider("lf", 600, 20, 20000, 0.01);
q  = hslider("q", 3, 0.5, 30, 0.001);
rv = hslider("rv", 0.3, 0, 1, 0.001);
ch(n, t) = (n : fi.highpass(2, hf) <: fi.resonbp(bf, q, 1) * 1.1 + _ * 0.3)
         + (t : fi.resonlp(lf, 2.2, 1) : fi.highpass(1, 40));
wet = re.zita_rev1_stereo(45, 220, 3800, 4.2, 3.4, 44100) : fi.lowpass(2, 6000), fi.lowpass(2, 6000);
process(a, b, c, d) = ch(a, c), ch(b, d) <: (_, _), (*(rv), *(rv) : wet) :> _, _;
'''


def _riser(events, n, p):
    sr = int(p['sr']); step = p['step']
    if not events:
        return np.zeros((2, n), np.float32)
    rng = np.random.default_rng(int(p['seed']))
    bright = _curve(p, 'brightness', 0.8, n)
    tail = int(3.5 * sr)
    a = min(e['t'] for e in events); b = min(n, max(e['t'] + e['dur'] for e in events) + tail)
    L = b - a
    src = np.zeros((4, L), np.float32)
    auto = {k: np.full(L, v, np.float32) for k, v in (('bf', 300), ('hf', 60), ('lf', 300), ('q', 2), ('rv', 0.25))}
    noise = rng.standard_normal((2, L)).astype(np.float32) * 0.5
    for e in events:
        s = e['t'] - a; D = max(int(e['dur']), int(step * 4)); D = min(D, L - s)
        if D <= 0:
            continue
        x = np.linspace(0, 1, D, endpoint=False, dtype=np.float32)
        br = float(np.clip(bright[e['t']], 0, 1))
        top = 2000 + 7000 * br                      # where the band ends up
        # level: a dB-linear swell (-36 dB -> 0), soft-started, a 6 ms cut at the downbeat
        amp = 10 ** (-(1 - x) ** 1.25 * 1.8)
        amp *= np.minimum(1, x * 40)
        cut = int(0.006 * sr); amp[-cut:] *= np.linspace(1, 0, cut) ** 2
        # 16th -> 32nd -> 64th tremolo that tightens as it climbs (depth grows): the snare-roll pressure
        beats = D / step
        rate = 1 + 3 * x ** 2                         # pulses per 16th, accelerating
        ph = np.cumsum(rate) / step
        trem = 1 - (0.5 * np.clip((x - 0.55) / 0.45, 0, 1) ** 1.5) * (0.5 - 0.5 * np.cos(2 * np.pi * ph)) ** 2
        env_n = amp * trem
        src[0:2, s:s + D] = noise[:, s:s + D] * env_n
        # the tone: F2 -> F4 detuned saws with a fifth (C) above, warm not metallic,, detune widening, entering late, smoothly
        semis = 24 * x ** 1.6
        f = 87.307 * 2 ** (semis / 12)
        tone = (_saws(f, sr, 7, 8 + 28 * x, rng) + 0.55 * _saws(f * 1.4983, sr, 5, 10 + 24 * x, rng)) * (amp * np.clip(x * 1.6 - 0.05, 0, 1) * 0.75)
        src[2:4, s:s + D] = tone
        # filter trajectories (exponential in frequency)
        auto['bf'][s:s + D] = 250 * (top / 250) ** (x ** 1.4)
        auto['hf'][s:s + D] = 60 * ((600 + 1400 * br) / 60) ** (x ** 1.8)
        auto['lf'][s:s + D] = 300 * ((1200 + 3800 * br) / 300) ** (x ** 1.5)
        auto['q'][s:s + D] = 1.2 + 3.0 * x
        auto['rv'][s:s + D] = 0.3 + 0.3 * x
        # hold the last values through the tail
        for k in auto:
            auto[k][s + D:] = auto[k][s + D - 1]
    seg = _faust(RISER_DSP, src, auto, sr)
    return _finish(seg, a, n, False)


# ---------------------------------------------------------------- impact
IMPACT_DSP = '''
import("stdfaust.lib");
t60 = hslider("t60", 5, 1, 12, 0.001);
dk  = hslider("dk", 2500, 500, 8000, 0.01);
wet = re.zita_rev1_stereo(40, 160, dk, t60, t60 * 0.8, 44100) : fi.lowpass(3, dk * 1.4), fi.lowpass(3, dk * 1.4) : fi.highpass(2, 45), fi.highpass(2, 45);
process(dl, dr, sl, sr) = dl, dr, (sl, sr : wet) :> fi.highpass(1, 18), fi.highpass(1, 18);
'''


def impact(events, n, p):
    sr = int(p['sr'])
    if not events:
        return np.zeros((2, n), np.float32)
    rng = np.random.default_rng(int(p['seed']))
    size = float(np.clip(p.get('size', 0.9), 0, 1))
    tail = int((3.0 + 3.0 * size) * sr)
    a = max(0, min(e['t'] for e in events) - 64); b = min(n, max(e['t'] for e in events) + tail)
    L = b - a
    src = np.zeros((4, L), np.float32)
    H = min(int(4.5 * sr), L)
    t = np.arange(H) / sr
    # sub boom: 160 Hz -> 35 Hz pitch dive, sine through soft drive, long decay
    f = 35 + 125 * np.exp(-t * 14) + 18 * np.exp(-t * 2.5)
    ph = 2 * np.pi * np.cumsum(f) / sr
    benv = np.exp(-t / (0.9 + 0.8 * size)) * np.minimum(1, t / 0.002)
    boom = np.tanh(2.2 * np.sin(ph) * benv) * 0.9
    # crash: noise burst, bright transient falling dark, two decays
    from scipy.signal import butter, sosfilt
    nz = rng.standard_normal((2, H))
    hp = sosfilt(butter(2, 400, 'hp', fs=sr, output='sos'), nz)
    lo = sosfilt(butter(2, 1800, 'lp', fs=sr, output='sos'), nz)
    cenv = np.exp(-t * 7) * np.minimum(1, t / 0.001)
    cenv2 = np.exp(-t * 1.6)
    crash = hp * cenv * 0.55 + lo * cenv2 * 0.25
    # a short hard click/snap on top so it hits through a full kit
    snap = sosfilt(butter(2, [1500, 6000], 'bp', fs=sr, output='sos'), nz) * np.exp(-t * 60) * 0.9
    sub_send = sosfilt(butter(2, 220, 'lp', fs=sr, output='sos'), boom)
    for e in events:
        s = e['t'] - a; h = min(H, L - s)
        if h <= 0:
            continue
        v = 0.6 + 0.4 * e['vel']
        src[0, s:s + h] += v * (boom[:h] + crash[0, :h] + snap[0, :h])
        src[1, s:s + h] += v * (boom[:h] + crash[1, :h] + snap[1, :h])
        src[2, s:s + h] += v * (crash[0, :h] * 1.2 + sub_send[:h] * 0.5 + snap[0, :h])
        src[3, s:s + h] += v * (crash[1, :h] * 1.2 + sub_send[:h] * 0.5 + snap[1, :h])
    auto = {'t60': np.full(L, 2.5 + 6.0 * size, np.float32), 'dk': np.full(L, 1800 + 1500 * (1 - size), np.float32)}
    seg = _faust(IMPACT_DSP, src, auto, sr)
    return _finish(seg, a, n)


# ---------------------------------------------------------------- sweep (downlifter)
SWEEP_DSP = '''
import("stdfaust.lib");
lf = hslider("lf", 8000, 20, 20000, 0.01);
q  = hslider("q", 4, 0.5, 30, 0.001);
rv = hslider("rv", 0.5, 0, 1, 0.001);
ch(x) = x : fi.resonlp(lf, q, 1) : fi.highpass(2, 35);
wet = re.zita_rev1_stereo(30, 200, 3500, 4.5, 3.5, 44100) : fi.lowpass(2, 5000), fi.lowpass(2, 5000);
process(a, b) = ch(a), ch(b) <: (_, _), (*(rv), *(rv) : wet) :> _, _;
'''


def _sweep(events, n, p):
    sr = int(p['sr']); step = p['step']
    if not events:
        return np.zeros((2, n), np.float32)
    rng = np.random.default_rng(int(p['seed']))
    bright = _curve(p, 'brightness', 0.7, n)
    tail = int(3.5 * sr)
    a = min(e['t'] for e in events); b = min(n, max(e['t'] + e['dur'] for e in events) + tail)
    L = b - a
    src = np.zeros((2, L), np.float32)
    auto = {'lf': np.full(L, 150, np.float32), 'q': np.full(L, 2, np.float32), 'rv': np.full(L, 0.4, np.float32)}
    noise = rng.standard_normal((2, L)).astype(np.float32) * 0.5
    for e in events:
        s = e['t'] - a; D = max(int(e['dur']), int(step * 4)); D = min(D, L - s)
        if D <= 0:
            continue
        x = np.linspace(0, 1, D, endpoint=False, dtype=np.float32)
        br = float(np.clip(bright[e['t']], 0, 1))
        top = 3000 + 13000 * br
        # level: hits at the downbeat, a dB-linear fall to silence by the end
        amp = 10 ** (-x ** 1.5 * 2.0) * np.minimum(1, x * D / (0.004 * sr)) * (1 - x) ** 0.5
        # falling tone underneath (F5 -> F2) for body, quiet
        f = 698.46 * 2 ** (-36 * x ** 0.7 / 12)
        tone = _saws(f, sr, 3, 15, rng) * 0.25
        src[:, s:s + D] = (noise[:, s:s + D] + tone) * amp
        auto['lf'][s:s + D] = top * (120 / top) ** (x ** 0.6)
        auto['q'][s:s + D] = 2.5 + 4.5 * (1 - x)
        auto['rv'][s:s + D] = 0.35 + 0.3 * x
        for k in auto:
            auto[k][s + D:] = auto[k][s + D - 1]
    seg = _faust(SWEEP_DSP, src, auto, sr)
    return _finish(seg, a, n, False)


def _each(fn):
    """one Faust pass per event: fresh filter state, short spans, then one shared normalisation"""
    def run(events, n, p):
        out = np.zeros((2, n), np.float32)
        for k, e in enumerate(events):
            out += fn([e], n, dict(p, seed=int(p['seed']) + k))
        m = float(np.abs(out).max())
        return out * (PEAK / m) if m > 1e-9 else out
    return run


riser = _each(_riser)
sweep = _each(_sweep)

# ================================================================ THE TRANSITIONS TOOLKIT (fx.md is the cheat sheet)
# One event (a token, held with -) = one gesture. Length: `bars` when set, else max(held length, the
# instrument's default bars). `anchor: end` makes the gesture END on its token (write it on the downbeat it
# lands on). Every numeric param is read at the gesture's first sample from its sweep curve when swept, so
# a section sweep changes each next gesture; the LIVE params (cutoff, rate, pan, width) also follow their
# curve sample by sample inside a gesture. numpy builds sources, trajectories and envelopes; one Faust pass
# per gesture runs the time-varying filter + reverb (FXCHAIN). Seeded from the track id: same song, same audio.
from scipy.signal import butter, sosfilt

FXCHAIN_DSP = '''
import("stdfaust.lib");
cf  = hslider("cf", 18000, 20, 19000, 0.01);
q   = hslider("q", 0.7, 0.3, 30, 0.001);
wl  = hslider("wl", 1, 0, 1, 0.001);
wb  = hslider("wb", 0, 0, 1, 0.001);
wh  = hslider("wh", 0, 0, 1, 0.001);
hp  = hslider("hp", 25, 10, 8000, 0.01);
rv  = hslider("rv", 0, 0, 1, 0.001);
t60 = hslider("t60", 3, 0.3, 20, 0.01);
dk  = hslider("dk", 4000, 500, 14000, 0.01);
flt(x) = x <: fi.resonlp(cf, q, 1) * wl, fi.resonbp(cf, q, 1) * wb, fi.resonhp(cf, q, 1) * wh :> fi.highpass(2, hp);
wet = re.zita_rev1_stereo(25, 180, dk, t60, t60 * 0.75, 44100) : fi.highpass(2, 90), fi.highpass(2, 90);
process(a, b) = flt(a), flt(b) <: (_, _), (*(rv), *(rv) : wet) :> _, _;
'''
_MODES = {'lp': (1, 0, 0), 'bp': (0, 1, 0), 'hp': (0, 0, 1), 'lpbp': (0.7, 0.6, 0), 'bphp': (0, 0.6, 0.7)}
_PC = {'c': 0, 'd': 2, 'e': 4, 'f': 5, 'g': 7, 'a': 9, 'b': 11}
_CHORDS = {'minor': [0, 7, 12, 15, 19], 'major': [0, 7, 12, 16, 19], 'sus': [0, 7, 12, 14, 19], 'fifth': [0, 7, 12, 19],
           'phrygian': [0, 1, 7, 12, 15], 'dark': [0, 3, 6, 12, 15]}
_METAL = [1.0, 1.3420, 1.2312, 1.6532, 1.9523, 2.1523]


def _midi(v, default):
    if v is None:
        v = default
    if isinstance(v, (int, float)):
        return float(v)
    import re as _re
    m = _re.fullmatch(r'([a-g])([#b]?)(-?\d)', str(v).strip().lower())
    if not m:
        raise ValueError(f'fx: bad note {v!r}')
    l, acc, o = m.groups()
    return 12 * (int(o) + 1) + _PC[l] + (1 if acc == '#' else -1 if acc == 'b' else 0)


def _hz(m):
    return 440.0 * 2 ** ((m - 69) / 12.0)


def _div(v):
    """divisions per bar: 16, '1/16', '1/32', '1/8t' (12), '1/16t' (24), '1/8d' (5.33)"""
    if isinstance(v, (int, float)):
        return float(v)
    s = str(v).strip().lower(); mul = 1.0
    if s.endswith('t'):
        s, mul = s[:-1], 1.5
    elif s.endswith('d'):
        s, mul = s[:-1], 2 / 3
    a, b = s.split('/')
    return float(b) / float(a) * mul


class _G:
    """one gesture's view of the params: num() at the first sample, live() per sample, x = 0..1 across it"""
    def __init__(s, p, e, t0, L, rng):
        s.p, s.e, s.t0, s.L, s.rng = p, e, t0, L, rng
        s.sr = int(p['sr']); s.bar = float(p['bar']); s.curves = p.get('curves') or {}
        s.x = np.linspace(0, 1, L, endpoint=False, dtype=np.float32)

    def num(s, k, d):
        c = s.curves.get(k)
        if c is not None and len(c):
            return float(c[min(max(s.t0, 0), len(c) - 1)])
        v = s.p.get(k, d)
        return float(d if v is None else v)

    def raw(s, k, d):
        v = s.p.get(k, d)
        return d if v is None else v

    def live(s, k, n=None):
        """the swept curve over this gesture (n samples from its start), or None when not swept"""
        c = s.curves.get(k)
        if c is None or not len(c):
            return None
        idx = np.clip(np.arange(s.t0, s.t0 + (n or s.L)), 0, len(c) - 1)
        return np.asarray(c[idx], np.float32)

    def note(s, default):
        return _midi(s.e.get('note') if s.e.get('note') is not None else s.p.get('note'), default)

    def tail(s):
        return int(s.sr * (0.08 + (min(7.0, 0.7 * s.t60() + 0.4) if s.num('space', 0) > 0 else 0)))

    def t60(s):
        return 0.6 + 7.4 * float(np.clip(s.num('size', 0.6), 0, 1)) ** 1.3


def _glide(a, b, x, curve=1.0):
    """exponential (Hz) trajectory a -> b across x 0..1, shaped by x**curve"""
    a = max(float(a), 1.0); b = max(float(b), 1.0)
    return (a * (b / a) ** (x ** max(curve, 1e-3))).astype(np.float32)


def _hold(arr, M):
    arr = np.asarray(arr, np.float32)
    return np.pad(arr, (0, M - len(arr)), mode='edge') if len(arr) < M else arr[:M]


def _chain(g, src, cf, q=0.7, mode='lp', hp=25.0):
    """time-varying filter + reverb send over src (2, M); cf/q/hp scalars or arrays (held past their end)"""
    M = src.shape[1]
    A = lambda v: _hold(np.atleast_1d(np.asarray(v, np.float32)), M)
    wl, wb, wh = _MODES.get(str(mode), _MODES['lp'])
    tone = float(np.clip(g.num('tone', 0.5), 0, 1))
    autos = dict(cf=np.clip(A(cf), 20, 19000), q=np.clip(A(q), 0.3, 30), wl=A(wl), wb=A(wb), wh=A(wh),
                 hp=np.clip(A(hp), 10, 8000), rv=A(float(np.clip(g.num('space', 0), 0, 1)) * 0.8),
                 t60=A(g.t60()), dk=A(1500 + 9000 * tone))
    return _faust(FXCHAIN_DSP, src, autos, g.sr)


def _width(g, seg):
    """M/S width (0 mono .. 1 as is .. 2 wide), live when swept"""
    M = seg.shape[1]
    w = g.live('width', M)
    w = np.float32(g.num('width', 1.0)) if w is None else w
    m = (seg[0] + seg[1]) * 0.5; sd = (seg[0] - seg[1]) * 0.5 * w
    return np.stack([m + sd, m - sd]).astype(np.float32)


def _blep_saw(freq, sr, ph0=0.0):
    dt = np.clip(np.asarray(freq, np.float64) / sr, 1e-7, 0.45)
    ph = (ph0 + np.cumsum(dt)) % 1.0
    y = 2 * ph - 1
    m = ph < dt; t = ph[m] / dt[m]; y[m] -= t + t - t * t - 1
    m = ph > 1 - dt; t = (ph[m] - 1) / dt[m]; y[m] -= t * t + t + t + 1
    return y.astype(np.float32)


def _stack(freq, sr, voices, cents, rng, spread=0.8):
    """band-limited detuned saw stack, (2, L), equal-power spread"""
    freq = np.asarray(freq, np.float64); out = np.zeros((2, len(freq)), np.float32)
    for o in np.linspace(-1, 1, voices) if voices > 1 else [0.0]:
        s = _blep_saw(freq * 2 ** (o * cents / 1200.0), sr, rng.random())
        pan = 0.5 + 0.5 * spread * o
        out[0] += s * np.sqrt(1 - pan); out[1] += s * np.sqrt(pan)
    return out / np.sqrt(max(voices, 1))


def _lp(x, f, sr, order=2):
    return sosfilt(butter(order, min(f, sr * 0.45), 'lp', fs=sr, output='sos'), x, axis=-1).astype(np.float32)


def _hpf(x, f, sr, order=2):
    return sosfilt(butter(order, f, 'hp', fs=sr, output='sos'), x, axis=-1).astype(np.float32)


def _noise(g, M, color=0.0):
    """stereo noise: color 0 white .. 1 dark (brown-leaning)"""
    w = g.rng.standard_normal((2, M)).astype(np.float32)
    if color <= 0:
        return w * 0.5
    d = _lp(w, 250 + 2000 * (1 - color), g.sr, 1) * (1 + 3 * color)
    return (w * (1 - color) + d * color) * 0.5


def _source(g, kind, D, root):
    """the stand-in for 'the music' that tape_stop / vinyl_brake / gate_stutter bend: (2, D) at playback rate 1.
    groove: psy kick + KBBB rolling bass + offbeat hats · bass: the roll alone · chord · tone · noise"""
    sr, bar = g.sr, g.bar; tone = float(np.clip(g.num('tone', 0.5), 0, 1))
    f0 = _hz(root); out = np.zeros((2, D), np.float32)
    if kind in ('groove', 'bass'):
        six = bar / 16
        saw = _blep_saw(np.full(D, f0), sr) * 0.6 + _blep_saw(np.full(D, f0 * 1.003), sr, 0.3) * 0.4
        bright = _lp(saw, 500 + 3500 * tone, sr); dark = _lp(saw, 160, sr)
        env = np.zeros(D, np.float32); m = int(six * 0.92); tt = np.arange(m) / sr
        shape = (np.exp(-tt * 26) * np.minimum(1, tt / 0.0015)).astype(np.float32)
        for b in range(int(D / six) + 1):
            a = int(round(b * six))
            if a >= D:
                break
            if b % 4 == 0 and kind == 'groove':
                continue
            h = min(m, D - a); env[a:a + h] = shape[:h] * (1.0 if b % 4 != 2 else 0.9)
        bass = np.tanh(1.6 * (dark * env + (bright - dark) * env ** 3)) * 0.75
        out += bass
        if kind == 'groove':
            beat = bar / 4; K = int(0.32 * sr); t = np.arange(K) / sr
            fk = 46 + 125 * np.exp(-t * 36) + 28 * np.exp(-t * 8)
            kick = (np.tanh(2.6 * np.sin(2 * np.pi * np.cumsum(fk) / sr) * np.exp(-t * 8) * np.minimum(1, t / 0.0008)) * 0.95).astype(np.float32)
            H = int(0.07 * sr); th = np.arange(H) / sr
            hat = _hpf(g.rng.standard_normal(H).astype(np.float32), 7000, sr) * np.exp(-th * 45).astype(np.float32) * 0.28
            for b in range(int(D / beat) + 1):
                a = int(round(b * beat))
                if a < D:
                    h = min(K, D - a); out[:, a:a + h] += kick[:h]
                a2 = int(round(b * beat + beat / 2))
                if a2 < D:
                    h = min(H, D - a2); out[0, a2:a2 + h] += hat[:h] * 0.8; out[1, a2:a2 + h] += hat[:h]
    elif kind == 'chord':
        iv = g.raw('chord', 'minor'); iv = _CHORDS.get(iv, _CHORDS['minor']) if isinstance(iv, str) else list(iv)
        for k, s in enumerate(iv):
            out += _stack(np.full(D, f0 * 2 ** (s / 12)), sr, 3, 14, g.rng) / len(iv) ** 0.5
        out = _lp(out, 900 + 6000 * tone, sr)
    elif kind == 'tone':
        out = _lp(_stack(np.full(D, f0), sr, 7, 22, g.rng), 1200 + 9000 * tone, sr)
    else:
        out = _lp(_hpf(_noise(g, D), 150, sr), 2000 + 15000 * tone, sr)
    return out


def _bend(src, pos):
    """read src (2, D) at fractional sample positions pos (varispeed: pitch and time together)"""
    i = np.arange(src.shape[1])
    pos = np.clip(pos, 0, src.shape[1] - 1)
    return np.stack([np.interp(pos, i, src[0]), np.interp(pos, i, src[1])]).astype(np.float32)


def _tail_pad(seg, g):
    return np.pad(seg, ((0, 0), (0, g.tail())))


# ---------------------------------------------------------------- downlifter
def _downlifter(g):
    sr, L, x = g.sr, g.L, g.x
    cf = _glide(g.num('cut_from', 12000), g.num('cut_to', 150), x, g.num('curve', 0.6))
    lv = g.live('cutoff');  cf = np.where(lv > 0, lv, cf) if lv is not None else cf
    root = g.note('c5'); semis = g.num('pitch_from', 0) + (g.num('pitch_to', -24) - g.num('pitch_from', 0)) * x ** 0.7
    body = _stack(_hz(root) * 2 ** (semis / 12), sr, 5, 18, g.rng) * g.num('body', 0.35)
    amp = 10 ** (-2.2 * x ** (1 / max(g.num('decay', 1.0), 0.1))) * (1 - x) ** 0.4 * np.minimum(1, np.arange(L) / (0.004 * sr))
    src = _tail_pad((_noise(g, L, g.num('color', 0.15)) + body) * amp, g)
    q = 0.7 + 8 * np.clip(g.num('reso', 0.3), 0, 1) * (1 - x * 0.5)
    return _width(g, _chain(g, src, cf, q, g.raw('filter', 'lp'), g.num('hp', 30)))


# ---------------------------------------------------------------- reverse_cymbal
def _reverse_cymbal(g):
    sr, L = g.sr, g.L; t = np.arange(L) / sr; tone = float(np.clip(g.num('tone', 0.5), 0, 1))
    f = g.num('tune', 340) * (1 + 0.4 * tone)
    sq = sum(np.sign(np.sin(2 * np.pi * f * r * t + g.rng.random() * 6.283)) for r in _METAL).astype(np.float32) / 6
    metal = _hpf(sq, 2500 + 2000 * tone, sr, 4)
    nz = _hpf(g.rng.standard_normal((2, L)).astype(np.float32), 5000, sr, 2)
    mix = g.num('noise', 0.55)
    env = np.exp(-t / max(L / sr / 4.5, 0.05)) * np.minimum(1, t / 0.0005)
    fwd = (np.stack([metal, metal * 0.97]) * (1 - mix) + nz * mix) * env
    x = g.x  # filter trajectory in OUTPUT time (rising), run backwards in the forward pass
    cf = _glide(g.num('cut_from', 1500), g.num('cut_to', 15000), x, g.num('curve', 1.2))[::-1].copy()
    wet = _chain(g, fwd, cf, 0.8, 'lp', g.num('hp', 300))[:, :L]
    out = wet[:, ::-1].copy()
    out[:, -int(0.002 * sr):] *= np.linspace(1, 0, int(0.002 * sr), dtype=np.float32)   # the sharp end on the downbeat
    out *= np.minimum(1, np.arange(L) / (0.02 * sr))
    return _width(g, out)


# ---------------------------------------------------------------- noise_wash
def _noise_wash(g):
    sr, L, x = g.sr, g.L, g.x
    cf = _glide(g.num('cut_from', 300), g.num('cut_to', 9000), x, g.num('curve', 1.0))
    mo = g.num('motion', 0.3)
    if mo > 0:
        cf = cf * 2 ** (mo * 0.6 * np.sin(2 * np.pi * np.arange(L) / (g.bar * g.num('motion_bars', 1)) + g.rng.random() * 6.283)).astype(np.float32)
    lv = g.live('cutoff'); cf = np.where(lv > 0, lv, cf) if lv is not None else cf
    fi_, fo = max(g.num('fade_in', 0.5), 1e-3), max(g.num('fade_out', 0.15), 1e-3)
    amp = np.minimum(np.clip(x / fi_, 0, 1) ** 2, np.clip((1 - x) / fo, 0, 1) ** 1.5)
    nz = _noise(g, L, g.num('color', 0.2))
    if mo > 0:   # a slow stereo drift: the bed breathes left/right
        d = (0.5 + 0.5 * mo * np.sin(2 * np.pi * np.arange(L) / (g.bar * 2) + g.rng.random() * 6.283)).astype(np.float32)
        nz = np.stack([nz[0] * np.sqrt(1.5 - d), nz[1] * np.sqrt(0.5 + d)])
    src = _tail_pad(nz * amp, g)
    q = 0.7 + 10 * np.clip(g.num('reso', 0.35), 0, 1)
    return _width(g, _chain(g, src, cf, q, g.raw('filter', 'bp'), g.num('hp', 40)))


# ---------------------------------------------------------------- tape_stop / vinyl_brake: varispeed over a source
def _rate_stop(g, hold, curve, spin=0.0):
    x = g.x; xs = np.clip((x - hold) / max(1 - hold, 1e-6), 0, 1)
    if spin <= 0:
        return ((1 - xs) ** max(curve, 0.05)).astype(np.float32)
    a = 0.14   # spinback: forward speed reverses to -spin fast, then winds down
    return np.where(xs < a, 1 - (1 + spin) * (xs / a) ** 1.5, -spin * (1 - (xs - a) / (1 - a)) ** 2).astype(np.float32)


def _varispeed(g, rate, kind, default_note, crackle=0.0):
    sr, L = g.sr, g.L
    pre = int(g.bar) if (rate < 0).any() else 0
    pos = pre + np.cumsum(rate, dtype=np.float64)
    D = int(max(pos.max(), pre) + 8)
    src = _source(g, kind, D, g.note(default_note))
    out = _bend(src, pos)
    mag = np.abs(rate)
    out *= np.clip(mag * 6, 0, 1) ** 0.7          # no frozen DC when the platter stops
    if crackle > 0:
        k = int(crackle * 60 * L / sr) + 1
        imp = np.zeros((2, L), np.float32); at = g.rng.integers(0, L, k)
        imp[g.rng.integers(0, 2, k), at] = (g.rng.random(k) ** 3 * 2 - 0.3).astype(np.float32)
        imp = sosfilt(butter(2, [1200, 6000], 'bp', fs=sr, output='sos'), imp, axis=-1).astype(np.float32) * 3
        out += imp * crackle * np.clip(mag, 0.15, 1)
    cut = (1500 + 15000 * float(np.clip(g.num('tone', 0.6), 0, 1))) * np.clip(mag, 0.03, 1) ** 0.8
    return _width(g, _chain(g, _tail_pad(out, g), cut, 0.7, 'lp', g.num('hp', 28)))


def _tape_stop(g):
    rate = _rate_stop(g, g.num('hold', 0.25), g.num('curve', 1.4))
    return _varispeed(g, rate, g.raw('source', 'groove'), 'f1')


def _vinyl_brake(g):
    spin = g.num('spin', 3.0) if g.raw('spinback', False) else 0.0
    rate = _rate_stop(g, g.num('hold', 0.0), g.num('curve', 1.0), spin)
    return _varispeed(g, rate, g.raw('source', 'groove'), 'f1', g.num('crackle', 0.15))


# ---------------------------------------------------------------- gate_stutter
def _gate_stutter(g):
    sr, L, x = g.sr, g.L, g.x
    r0 = _div(g.raw('rate_from', '1/16')); r1 = _div(g.raw('rate_to', '1/32'))
    div = (r0 * (r1 / r0) ** (x ** g.num('curve', 1.5))).astype(np.float64)
    lv = g.live('rate'); div = np.where(lv > 0, lv, div) if lv is not None else div
    ph = np.cumsum(div / g.bar); k = np.floor(ph); fr = ph - k
    period = g.bar / div
    semis = g.num('pitch_from', 0) + (g.num('pitch_to', 0) - g.num('pitch_from', 0)) * x ** g.num('pitch_curve', 1.5)
    pr = 2 ** (semis / 12.0)
    if str(g.raw('mode', 'repeat')) == 'repeat':
        pos = fr * period * pr + g.num('offset', 0) * g.bar / 16    # every gate restarts the same slice (beat repeat)
    else:
        pos = np.cumsum(pr)                                            # chop: the source runs on, the gate cuts it
    src = _source(g, g.raw('source', 'chord'), int(pos.max()) + 8, g.note('f3' if g.raw('source', 'chord') in ('chord', 'tone') else 'f1'))
    out = _bend(src, pos)
    duty = np.clip(g.num('duty', 0.55), 0.05, 1.0); ramp = 0.0015 * sr
    gate = np.clip(fr * period / ramp, 0, 1) * np.clip((duty - fr) * period / ramp, 0, 1) if duty < 1 else np.clip(fr * period / ramp, 0, 1)
    lev = g.num('level_from', 1.0) + (g.num('level_to', 1.0) - g.num('level_from', 1.0)) * x
    out *= (gate * lev).astype(np.float32)
    cf = _glide(g.num('cut_from', 2500), g.num('cut_to', 9000), x, 1.0)
    lc = g.live('cutoff'); cf = np.where(lc > 0, lc, cf) if lc is not None else cf
    return _width(g, _chain(g, _tail_pad(out, g), cf, 0.7 + 6 * np.clip(g.num('reso', 0.2), 0, 1), g.raw('filter', 'lp'), g.num('hp', 30)))


# ---------------------------------------------------------------- sub_drop
def _sub_drop(g):
    sr, L, x = g.sr, g.L, g.x
    root = g.note('f1')
    semis = g.num('pitch_from', 19) + (g.num('pitch_to', -5) - g.num('pitch_from', 19)) * x ** g.num('curve', 0.45)
    ph = 2 * np.pi * np.cumsum(_hz(root) * 2 ** (semis / 12)) / sr
    rel = np.clip(g.num('release', 0.45), 0.02, 1)
    amp = np.where(x < 1 - rel, 1.0, 0.5 + 0.5 * np.cos(np.pi * (x - (1 - rel)) / rel)) * np.minimum(1, np.arange(L) / (0.001 * sr))
    dr = 1 + 6 * np.clip(g.num('drive', 0.35), 0, 1)
    y = (np.tanh(np.sin(ph) * dr) / np.tanh(dr) * amp).astype(np.float32)
    ck = g.num('click', 0.3)
    if ck > 0:
        C = int(0.004 * sr); y[:C] += (g.rng.standard_normal(C) * np.exp(-np.arange(C) / (0.0007 * sr)) * ck).astype(np.float32)
    src = _tail_pad(np.stack([y, y]), g)
    return _chain(g, src, 150 + 4000 * float(np.clip(g.num('tone', 0.3), 0, 1)) ** 2, 0.7, 'lp', g.num('hp', 22))


# ---------------------------------------------------------------- whoosh
def _whoosh(g):
    sr, L, x = g.sr, g.L, g.x
    pk = float(np.clip(g.num('peak', 0.65), 0.05, 0.95))
    bell = np.where(x < pk, (x / pk), ((1 - x) / (1 - pk))).astype(np.float32)
    amp = np.where(x < pk, bell ** 2.2, bell ** 1.4)
    cf = _glide(g.num('cut_from', 400), g.num('cut_to', 7000), bell, 1.3)
    lc = g.live('cutoff'); cf = np.where(lc > 0, lc, cf) if lc is not None else cf
    pan = g.num('pan_from', -1) + (g.num('pan_to', 1) - g.num('pan_from', -1)) * (0.5 - 0.5 * np.cos(np.pi * x))
    lp_ = g.live('pan'); pan = lp_ if lp_ is not None else pan
    mono = _noise(g, L, g.num('color', 0.1))[0]
    bd = g.num('body', 0.15)
    if bd > 0:   # a doppler tone: rises toward you, falls away
        semis = 7 * np.where(x < pk, bell, -1 + bell)
        mono = mono + _stack(_hz(g.note('c4')) * 2 ** (semis / 12), sr, 3, 25, g.rng)[0] * bd
    th = (np.clip(pan, -1, 1) + 1) * np.pi / 4
    src = _tail_pad(np.stack([mono * np.cos(th), mono * np.sin(th)]) * amp * np.sqrt(2), g)
    q = 0.7 + 8 * np.clip(g.num('reso', 0.45), 0, 1)
    return _width(g, _chain(g, src, cf, q, g.raw('filter', 'bp'), g.num('hp', 80)))


def _gesture(fn, default_bars):
    """events -> one gesture each, laid on the timeline (anchor start|end), velocity-weighted, peak 0.5 overall"""
    def run(events, n, p):
        out = np.zeros((2, n), np.float32)
        if not events:
            return out
        bar = float(p['bar']); sr = int(p['sr']); curves = p.get('curves') or {}
        for k, e in enumerate(events):
            t = int(e['t']); c = curves.get('bars')
            bars = float(c[min(t, len(c) - 1)]) if c is not None else p.get('bars')
            L = int(round(float(bars) * bar)) if bars else max(int(e['dur']), int(round(default_bars * bar)))
            L = max(L, int(0.02 * sr))
            s = t - L if str(p.get('anchor', 'start')) == 'end' else t
            if s >= n:
                continue
            seg = fn(_G(p, e, s, L, np.random.default_rng(int(p['seed']) * 31 + k)))
            skip = max(0, -s); s0 = max(0, s); seg = seg[:, skip:]
            m = min(seg.shape[1], n - s0)
            out[:, s0:s0 + m] += seg[:, :m] * (0.6 + 0.4 * float(e.get('vel', 1)))
        out = np.nan_to_num(out)
        mx = float(np.abs(out).max())
        return out * (PEAK / mx) if mx > 1e-9 else out
    return run


downlifter = _gesture(_downlifter, 2)
reverse_cymbal = _gesture(_reverse_cymbal, 1)
noise_wash = _gesture(_noise_wash, 4)
tape_stop = _gesture(_tape_stop, 1)
gate_stutter = _gesture(_gate_stutter, 1)
sub_drop = _gesture(_sub_drop, 1)
whoosh = _gesture(_whoosh, 1)
vinyl_brake = _gesture(_vinyl_brake, 0.5)

INSTRUMENTS = {'riser': riser, 'impact': impact, 'sweep': sweep,
               'downlifter': downlifter, 'reverse_cymbal': reverse_cymbal, 'noise_wash': noise_wash,
               'tape_stop': tape_stop, 'gate_stutter': gate_stutter, 'sub_drop': sub_drop,
               'whoosh': whoosh, 'vinyl_brake': vinyl_brake}
