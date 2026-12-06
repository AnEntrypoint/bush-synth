"""studio/inst/presets.py: THE SIGNATURE VOICE LIBRARY (render.py contract).
song.yml:  inst: presets.<name>   params: { <knob>: value, ... }      e.g.  inst: presets.grouch_squelch  params: { talk: 1.2 }
           or inst: presets.voice  params: { preset: grouch_squelch, ... }
Cheat sheet: studio/inst/presets.md (one line each: use + the two knobs that matter). Sweet spots: SWEET below.
Every voice: drift/humanize ON by default (drift 0..1, humanize_ms), and something moving over bars
(_walk = a seeded random walk, a fresh target every few bars). Any knob may be swept from song.yml (sweeps:).
Common knobs: level (output peak, 0.5 = -6 dBFS), drift, humanize_ms, echo (wet), echo_time ('3/16'), echo_fb,
room (wet), room_t60, hpf. Peak-normalised to `level`; render.py applies gain, pan, duck.
"""
import numpy as np
from scipy.signal import butter, sosfilt, lfilter, fftconvolve
from .synths import _faust, _osc, _ctl, _mono, _ladder_nf, _chords

TAU = 2 * np.pi
COMMON = dict(level=0.5, drift=0.5, humanize_ms=3.0, hpf=25.0, echo=0.0, echo_time='3/16', echo_fb=0.4,
              echo_lp=3500.0, room=0.0, room_t60=2.5)

# ------------------------------------------------------------------ helpers
def _m(p, name):
    m = dict(COMMON); m.update(DEFAULTS[name]); m.update({k: v for k, v in p.items() if k != 'curves'}); return m
def _k(p, m, name, n):
    c = (p.get('curves') or {}).get(name)
    return np.asarray(c, np.float64)[:n] if c is not None else np.full(n, float(m[name]))
def _rng(p, salt): return np.random.default_rng((int(p.get('seed', 1)) * 7919 + salt) & 0xffffffff)
def _hz(m): return 440.0 * 2.0 ** ((np.asarray(m, np.float64) - 69) / 12.0)
def _bars(p, b): return b * p['bar'] / p['sr']
def _sec(v, bpm):
    if isinstance(v, (int, float)): return float(v)
    v = str(v)
    if v.endswith('bars') or v.endswith('bar'): return float(v.rstrip('bars') or 1) * 240.0 / bpm
    d = 1.5 if v.endswith('d') else 1.0; a, b = v.rstrip('d').split('/')
    return float(a) / float(b) * 240.0 / bpm * d
def _walk(n, sr, rng, period):
    """seeded smooth random walk in -1..1: a fresh target every `period` s, cosine-eased (the motion over bars)"""
    w = max(1e-3, period) * sr; pts = rng.uniform(-1, 1, int(n / w) + 3)
    x = np.arange(n) / w; i = x.astype(np.int64); f = 0.5 - 0.5 * np.cos(np.pi * (x - i))
    return pts[i] * (1 - f) + pts[i + 1] * f
def _sos(kind, f, sr, o=2): return butter(o, np.clip(f, 10, sr * 0.45), kind, fs=sr, output='sos')
def _lp(x, f, sr, o=2): return sosfilt(_sos('low', f, sr, o), x, axis=-1)
def _hp(x, f, sr, o=2): return sosfilt(_sos('high', f, sr, o), x, axis=-1)
def _bp(x, lo, hi, sr, o=2): return sosfilt(butter(o, [lo, min(hi, sr * 0.45)], 'band', fs=sr, output='sos'), x, axis=-1)
def _follow(x, sr, att, rel):
    """envelope follower: two one-poles (release then attack smoothing) over |x|"""
    a = np.exp(-1 / (rel * sr)); y = lfilter([1 - a], [1, -a], np.abs(x))
    b = np.exp(-1 / (att * sr)); return lfilter([1 - b], [1, -b], y)
def _add(out, shot, t):
    t = int(t); b = min(out.shape[-1], t + shot.shape[-1])
    if b > t >= 0: out[..., t:b] += shot[..., :b - t]
def _pan(x, pan):
    th = (np.clip(pan, -1, 1) + 1) * np.pi / 4; return np.stack([x * np.cos(th), x * np.sin(th)]) * np.sqrt(2)
def _ht(e, sr, rng, ms): return max(0, int(e['t'] + rng.normal(0, ms / 1000.0 * sr)))
def _bank(xs, cuts, q, sr, kind='moogLadder'):
    """K filter lanes (audio, cutoff Hz per sample) through one Faust program, summed: (n,)"""
    K = len(xs); n = len(xs[0]); ins = np.empty((2 * K, n), np.float32)
    for i in range(K): ins[2 * i] = xs[i]; ins[2 * i + 1] = _ladder_nf(np.asarray(cuts[i]))
    code = f"f(x, nf) = x : ve.{kind}(nf, {q:.4f});\nprocess = par(i, {K}, f) :> _ <: _, _;"
    return _faust(code, ins, n, sr)[0].astype(np.float64)
def _formant_tab(v):
    """vowel axis 0..4 = u o a e i -> F1..F4 (Hz), log-interpolated"""
    T = np.log(np.array([[300, 870, 2240, 3300], [570, 840, 2410, 3300], [730, 1090, 2440, 3400],
                         [530, 1840, 2480, 3500], [270, 2290, 3010, 3700]], np.float64))
    v = np.clip(v, 0, 4); i = np.minimum(v.astype(np.int64), 3); f = (v - i)[:, None]
    return np.exp(T[i] * (1 - f) + T[i + 1] * f).T
def _chorus(x, sr, rng, base_ms=11.0, depth_ms=2.5, rate=0.35, mix=0.35):
    """two drifting fractional delays: width and analogue wobble, (n,) or (2,n) -> (2,n)"""
    n = x.shape[-1]; t = np.arange(n); outs = []
    for c, ph in ((0, 0.0), (1, 0.27)):
        d = (base_ms + depth_ms * (0.7 * np.sin(TAU * (rate * t / sr + ph + rng.random())) + 0.3 * _walk(n, sr, rng, 1.7))) * sr / 1000
        idx = t - d; i0 = np.floor(idx).astype(np.int64); f = idx - i0
        i0c = np.clip(i0, 0, n - 1); i1c = np.clip(i0 + 1, 0, n - 1)
        s = x if x.ndim == 1 else x[c]
        outs.append(s * (1 - mix) + mix * (s[i0c] * (1 - f) + s[i1c] * f))
    return np.stack(outs)
def _echo(st, m, p):
    wet = float(m['echo'])
    if wet <= 0: return st
    sr = p['sr']; n = st.shape[1]; D = max(1, int(_sec(m['echo_time'], p['bpm']) * sr)); fb = float(m['echo_fb'])
    src = _hp(_lp(st.mean(0), float(m['echo_lp']), sr), 300, sr); taps = np.zeros((2, n)); g = 1.0
    for k in range(1, 14):
        if k * D >= n or g < 0.01: break
        taps[k % 2][k * D:] += g * src[:n - k * D]; g *= fb; src = _lp(src, float(m['echo_lp']) * 0.8, sr, 1)
    return st + wet * taps
def _room(st, m, p):
    wet = float(m['room'])
    if wet <= 0: return st
    t60 = float(m['room_t60']); sr = p['sr']
    code = f"process = re.zita_rev1_stereo(25, 220, 5200, {t60 * 0.8:.3f}, {t60:.3f}, {int(sr)});"
    return st * (1 - 0.25 * wet) + wet * _faust(code, np.asarray(st, np.float32), st.shape[1], sr)
def _finish(x, m, p, n):
    st = np.nan_to_num(np.asarray(x, np.float64))
    if st.ndim == 1: st = np.stack([st, st])
    st = _room(_echo(st, m, p), m, p)
    st = _hp(st, float(m['hpf']), p['sr'])
    pk = np.max(np.abs(st)) + 1e-12
    out = np.zeros((2, n), np.float32); L = min(n, st.shape[1]); out[:, :L] = st[:, :L] / pk * float(m['level'])
    return out
def _voices(events, n, sr, K):
    """round-robin poly lanes: [(lane, e)]"""
    ev = sorted([e for e in events if e.get('note') is not None], key=lambda e: e['t'])
    return [(i % K, e) for i, e in enumerate(ev)]

# ------------------------------------------------------------------ the voices
def grouch_squelch(events, n, p):
    """talky squelch lead: saw + PM operator -> resonant ladder -> two formants whose vowel FOLLOWS the envelope"""
    m = _m(p, 'grouch_squelch'); sr = p['sr']; rng = _rng(p, 1); dr = float(m['drift'])
    pitch, amp, fenv, aenv, onset = _mono(events, n, p, float(m['glide']), 0.6, 0.45, 0.004, 0.03, 0.22, 0.12, 1.0, 0.65)
    hz = _hz(pitch + dr * 0.07 * _walk(n, sr, rng, 0.6))
    ph = np.cumsum(hz / sr); ratio = 1.5 + 0.5 * _walk(n, sr, rng, _bars(p, 4))
    idx = _k(p, m, 'fm', n) * (0.3 + 1.6 * fenv + aenv)
    x = (0.55 * _osc(hz, sr, rng.random()) + 0.6 * np.sin(TAU * ph + idx * np.sin(TAU * np.cumsum(hz * ratio / sr)))) * amp
    env = _follow(amp * (0.4 + fenv), sr, 0.004, 0.07); env /= env.max() + 1e-9
    v = _k(p, m, 'vowel', n) + _k(p, m, 'talk', n) * (2.4 * env - 0.9) + 0.7 * dr * _walk(n, sr, rng, _bars(p, 2)) + 0.6 * aenv
    F = _formant_tab(v)
    cut = _k(p, m, 'cutoff', n) * 2 ** (3.0 * fenv + 1.6 * aenv + 0.6 * dr * _walk(n, sr, rng, _bars(p, 8)))
    q = 0.707 + 16 * float(m['reso']) ** 1.4; dg = 1 + 5 * float(m['drive'])
    code = f"""process(x, nf, f1, f2) = x : ve.moogLadder(nf, {q:.3f}) <: (fi.resonbp(f1, 5, 1.0), fi.resonbp(f2, 8, 0.8), *(0.3)) :> *({dg:.3f}) : ma.tanh : fi.dcblocker <: _, _;"""
    y = _faust(code, np.stack([x, _ladder_nf(cut), F[0], F[1]]).astype(np.float32), n, sr)[0]
    return _finish(_chorus(y, sr, rng, 9, 1.2, 0.2, 0.25), m, p, n)

def grouch_bubble(events, n, p):
    """bubbling perc squiggle: water-drop PM blips that chirp up (or down), scattered in pitch and pan, 3/16 echo"""
    m = _m(p, 'grouch_bubble'); sr = p['sr']; rng = _rng(p, 2); dr = float(m['drift'])
    out = np.zeros((2, n)); wk = _walk(n, sr, rng, _bars(p, 4)); bub = _k(p, m, 'bubble', n)
    for e in events:
        t = _ht(e, sr, rng, float(m['humanize_ms']))
        if t >= n: continue
        base = (e['note'] if e.get('note') is not None else float(m['note']))
        f0 = _hz(base + rng.choice([0, 3, 5, 7, 10, 12, 15]) * (0.5 + 0.5 * dr))
        size = bub[t] * (1 + 0.45 * wk[t]); L = int((0.045 + 0.06 * rng.random()) * sr * (0.7 + 0.5 * size))
        tt = np.arange(L) / sr; dirn = 1 if rng.random() < 0.78 else -1
        f = f0 * 2 ** (dirn * size * (1 - np.exp(-tt / 0.018)))
        ph = np.cumsum(f / sr); ix = float(m['index']) * (0.6 + 0.4 * wk[t]) * np.exp(-tt / 0.02)
        s = np.sin(TAU * ph + ix * np.sin(TAU * ph * 2.0)) * np.minimum(1, tt / 0.0015) * np.exp(-tt / (L / sr / 3.5))
        _add(out, _pan(s * e['vel'] * (0.85 + 0.3 * rng.random()), rng.uniform(-0.75, 0.75)), t)
    return _finish(out, m, p, n)

ROLL = np.array([-0.35, 0.05, 0.45, 0.85])   # per-16th cutoff (octaves): the roll opens across the 3 off-16ths
def dh_rolling_bass(events, n, p):
    """rolling dark bass: short notes, ladder LP, cutoff set PER NOTE by its 16th position + random, sine sub under"""
    m = _m(p, 'dh_rolling_bass'); sr = p['sr']; rng = _rng(p, 3); dr = float(m['drift'])
    dec = float(m['decay'])
    pitch, amp, fenv, aenv, onset = _mono(events, n, p, 0.0, 0.45, dec, 0.002, 0.012, 0.07, 0.1, 1.0, 0.8)
    hz = _hz(pitch + dr * 0.04 * _walk(n, sr, rng, 0.4))
    lane = np.zeros(n); ev = sorted([e for e in events if e.get('note') is not None], key=lambda e: e['t'])
    roll = _k(p, m, 'roll', n)
    for i, e in enumerate(ev):
        a = min(n, e['t']); b = min(n, ev[i + 1]['t']) if i + 1 < len(ev) else n
        lane[a:b] = roll[a] * ROLL[e['step'] % 4] + rng.normal(0, 0.18 * dr) + (0.4 if e['accent'] else 0)
    cut = _k(p, m, 'cutoff', n) * 2 ** (lane + 2.0 * fenv + 0.55 * dr * _walk(n, sr, rng, _bars(p, 8)))
    x = (0.7 * _osc(hz, sr, rng.random()) + 0.35 * _osc(hz * 1.004, sr, rng.random(), 'pulse', 0.42)) * amp
    q = 0.707 + 8 * float(m['reso']) ** 1.3
    y = _bank([x], [cut], q, sr)
    y = np.tanh(y * (1 + 3 * float(m['drive']))) + float(m['sub']) * np.sin(TAU * np.cumsum(hz / sr)) * amp
    return _finish(y, m, p, n)

def dh_morph_pad(events, n, p):
    """morphing atmosphere: drifting saw stack (ladder) <-> formant-sung pulse <-> breath; the morph walks over 8 bars"""
    m = _m(p, 'dh_morph_pad'); sr = p['sr']; rng = _rng(p, 4); dr = float(m['drift'])
    A = np.zeros(n); B = np.zeros(n); G = np.zeros(n); att, rel = float(m['attack']), float(m['release'])
    for t, dur, vel, acc, notes in _chords(events):
        if t >= n: continue
        L = min(n - t, int(dur + rel * sr)); tt = np.arange(L) / sr; g = int(min(dur, L))
        env = np.minimum(1, (tt / att)) ** 2; env[g:] *= np.cos(np.linspace(0, np.pi / 2, L - g)) ** 2
        G[t:t + L] = np.maximum(G[t:t + L], env)
        for nt in notes:
            f = _hz(nt)
            for c in (-1, 0, 1):
                cents = c * float(m['detune']) + dr * 6 * _walk(L, sr, rng, 0.9)
                A[t:t + L] += _osc(f * 2 ** (cents / 1200), sr, rng.random())[:L] * env * vel
            B[t:t + L] += _osc(f * 2 ** (dr * 4 * _walk(L, sr, rng, 1.3) / 1200), sr, rng.random(), 'pulse', 0.3)[:L] * env * vel
    mo = np.clip(_k(p, m, 'morph', n) + float(m['morph_depth']) * 0.6 * _walk(n, sr, rng, _bars(p, 8)), 0, 1)
    nz = rng.normal(0, 1, n) * G * (0.12 + 0.3 * mo)
    F = _formant_tab(1.2 + 2.0 * (0.5 + 0.5 * _walk(n, sr, rng, _bars(p, 4))))
    cut = _k(p, m, 'cutoff', n) * 2 ** (1.2 * mo + 0.4 * _walk(n, sr, rng, _bars(p, 2)))
    code = """process(a, b, z, nf, f1, f2) = (a : ve.moogLadder(nf, 1.6)) + (b <: fi.resonbp(f1, 6, 1.0), fi.resonbp(f2, 9, 0.7) :> _) + (z : fi.resonbp(f2 * 1.6, 2.5, 1.0)) <: _, _;"""
    y = _faust(code, np.stack([A * np.cos(mo * np.pi / 2), B * np.sin(mo * np.pi / 2) * 1.6, nz, _ladder_nf(cut), F[0], F[1]]).astype(np.float32), n, sr)[0]
    return _finish(_chorus(y, sr, rng, 14, 4.0, 0.18, 0.5), m, p, n)

def ep_acid(events, n, p):
    """303-ish acid: diode ladder, accents stack a sweep (the 303 accent cap), slides glide without retrigger"""
    m = _m(p, 'ep_acid'); sr = p['sr']; rng = _rng(p, 5); dr = float(m['drift'])
    dec = float(m['decay'])
    pitch, amp, fenv, aenv, onset = _mono(events, n, p, float(m['glide']), 0.55, 1.6, 0.003, 0.008, dec * 0.6, 0.09, 1.0, 0.55)
    hz = _hz(pitch + dr * 0.05 * _walk(n, sr, rng, 0.5))
    x = (_osc(hz, sr, rng.random(), 'pulse' if m['wave'] == 'square' else 'saw') * 0.55) * amp
    cut = _k(p, m, 'cutoff', n) * 2 ** (_k(p, m, 'envmod', n) * fenv + _k(p, m, 'accent', n) * 2.6 * aenv
                                       + 0.65 * dr * _walk(n, sr, rng, _bars(p, 8)) + 0.25 * dr * _walk(n, sr, rng, _bars(p, 1)))
    q = 0.707 + 20 * float(m['reso']) ** 1.3
    y = _bank([x], [cut], q, sr, 'diodeLadder')
    y = np.tanh(y * (1 + 7 * float(m['drive']))); y = _lp(_hp(y, 60, sr), 9000, sr)
    return _finish(y, m, p, n)

def ep_glitch(events, n, p):
    """glitch stutter: each event fires a PM chirp chopped into 1/32..1/128 repeats that pitch-ramp, crush, reverse, ping-pong"""
    m = _m(p, 'ep_glitch'); sr = p['sr']; rng = _rng(p, 6); step = p['step']
    out = np.zeros((2, n)); wk = _walk(n, sr, rng, _bars(p, 2)); crush = _k(p, m, 'crush', n)
    for e in events:
        t = _ht(e, sr, rng, float(m['humanize_ms']))
        if t >= n: continue
        f = _hz(e['note'] if e.get('note') is not None else float(m['note']) + rng.choice([0, 7, 12, -5]))
        G = int(step); tt = np.arange(G) / sr
        src = np.sin(TAU * np.cumsum(f * 2 ** (1.5 * np.exp(-tt / 0.02)) / sr) + 2.5 * np.sin(TAU * f * 2.71 * tt)) + 0.25 * rng.normal(0, 1, G) * np.exp(-tt / 0.01)
        k = int(np.clip(round(float(m['rate']) + 1.2 * wk[t] + rng.normal(0, 0.5)), 1, 4)); S = max(64, int(step / 2 ** (k - 1) / 2))
        D = max(S, int(e['dur'])); reps = max(1, D // S); up = 1 if rng.random() < 0.5 else -1
        bits = 16 - 12 * np.clip(crush[t] * (0.6 + 0.4 * wk[t]), 0, 1); hold = 1 + int(crush[t] * 6 * rng.random())
        for j in range(reps):
            r = 2 ** (up * float(m['pitch']) * j / max(1, reps - 1)); idx = np.arange(S) * r
            sl = np.interp(idx, np.arange(G), src, right=0.0)
            if rng.random() < 0.2: sl = sl[::-1]
            sl = np.repeat(sl[::hold], hold)[:S]; q = 2 ** (bits - 1); sl = np.round(sl * q) / q
            sl *= np.minimum(1, np.minimum(np.arange(S), S - np.arange(S)) / (0.0008 * sr)) * (0.94 ** j if up > 0 else 0.6 + 0.4 * j / reps)
            _add(out, _pan(sl * e['vel'], 0.6 if j % 2 else -0.6), t + j * S)
    return _finish(out, m, p, n)

def dp_disco_chords(events, n, p):
    """filtered disco chord loop: drifting saw+pulse voices, LPF swept over 8 bars, phaser, quarter-note pump"""
    m = _m(p, 'dp_disco_chords'); sr = p['sr']; rng = _rng(p, 7); dr = float(m['drift']); K = 6
    xs = [np.zeros(n) for _ in range(K)]; fl = [np.zeros(n) for _ in range(K)]
    for lane, e in _voices(events, n, sr, K):
        t = _ht(e, sr, rng, float(m['humanize_ms']))
        if t >= n: continue
        L = min(n - t, int(e['dur'] + 0.07 * sr)); tt = np.arange(L) / sr; f = _hz(e['note']); g = min(L, int(e['dur']))
        dc = float(m['detune']) * (1 + 0.3 * dr * rng.normal())
        o = sum(w * _osc(np.full(L, f * 2 ** (c / 1200)), sr, rng.random(), k, 0.42) for c, w, k in ((dc, 0.5, 'saw'), (-dc, 0.45, 'saw'), (1200 + dc / 2, 0.25, 'pulse')))
        env = np.minimum(1, tt / 0.004) * (0.6 + 0.4 * np.exp(-tt / float(m['decay']))); env[g:] *= np.linspace(1, 0, L - g) ** 2
        xs[lane][t:t + L] += o * env * e['vel']; fl[lane][t:t + L] = np.maximum(fl[lane][t:t + L], np.exp(-tt / 0.12) * (1.3 if e['accent'] else 1))
    tn = np.arange(n) / sr; P8 = _bars(p, 8)
    sweep = float(m['sweep']) * (0.5 - 0.5 * np.cos(TAU * tn / P8)) - float(m['sweep']) * 0.5
    cg = _k(p, m, 'cutoff', n) * 2 ** (sweep + 0.3 * dr * _walk(n, sr, rng, _bars(p, 2)))
    y = _bank(xs, [cg * 2 ** (1.0 * f_) for f_ in fl], 0.707 + 4 * float(m['reso']), sr)
    ph = float(m['phaser'])
    st = _faust(f"process = _ <: pf.phaser2_stereo(4, 1000, 350, 1.6, 3800, 0.11, {ph:.3f}, 0.55, 0);", y[None].astype(np.float32), n, sr).astype(np.float64)
    st = st * 0.6 + 0.4 * y
    beat = 60.0 / p['bpm']; ps = (tn % beat)
    pump = 1 - _k(p, m, 'pump', n) * np.exp(-ps / (0.22 * beat)) * np.minimum(1, ps / 0.004 + 0.3)
    return _finish(st * pump, m, p, n)

DIPH = [(1.0, 2.6), (2.0, 4.0), (0.2, 2.1), (3.0, 1.0), (2.2, 0.3), (2.0, 3.0), (0.5, 3.6)]   # o->a, a->i, u->a (wa), e->o, a->u (ow), a->e, o->i (oy)
def dp_talkbox(events, n, p):
    """talkbox that SINGS: tilted glottal pulse + breath, scoop and delayed vibrato with jitter, 4 formants gliding a
    diphthong per note, a consonant puff at each onset"""
    m = _m(p, 'dp_talkbox'); sr = p['sr']; rng = _rng(p, 8); dr = float(m['drift'])
    pitch, amp, fenv, aenv, onset = _mono(events, n, p, float(m['glide']), 0.85, 3.0, 0.018, 0.06, 0.3, 0.2, 1.0, 0.75)
    vib = float(m['vibrato']) * np.clip((onset - 0.16) / 0.35, 0, 1) * np.sin(TAU * (5.4 + 0.4 * _walk(n, sr, rng, 2.0)) * np.arange(n) / sr)
    hz = _hz(pitch + vib - 0.7 * np.exp(-onset / 0.05) + dr * (0.05 * _walk(n, sr, rng, 0.05) + 0.06 * _walk(n, sr, rng, 0.8)))
    ph = (np.cumsum(hz / sr) + rng.random()) % 1.0
    glot = lfilter([1 - 0.86], [1, -0.86], _osc(hz, sr, 0.0)) * 3.0          # -6 dB/oct tilt: a throat, not a buzzer
    shim = 1 + 0.06 * dr * _walk(n, sr, rng, 0.03)
    breath = _hp(rng.normal(0, 1, n), 900, sr) * (0.55 + 0.45 * np.cos(TAU * ph)) * float(m['breath'])
    v = np.full(n, float(m['vowel'])) + 0.6 * dr * _walk(n, sr, rng, _bars(p, 4)); puff = np.zeros(n)
    ev = sorted([e for e in events if e.get('note') is not None], key=lambda e: e['t']); mouth = _k(p, m, 'mouth', n)
    for i, e in enumerate(ev):
        a = min(n, e['t']); b = min(n, ev[i + 1]['t']) if i + 1 < len(ev) else n
        if b <= a: continue
        v0, v1 = DIPH[(i * 3 + e['bar']) % len(DIPH)]; L = b - a; u = np.clip(np.arange(L) / max(1, 0.7 * e['dur']), 0, 1)
        s = u * u * (3 - 2 * u); v[a:b] += mouth[a] * ((v0 + (v1 - v0) * s) - 2.0)
        if not e['slide']: Lp = min(L, int(0.02 * sr)); puff[a:a + Lp] += np.exp(-np.arange(Lp) / (0.005 * sr)) * 0.5
    F = _formant_tab(v) * float(m['shift'])
    x = (glot * shim + breath + puff * rng.normal(0, 1, n)) * amp
    code = """process(x, f1, f2, f3, f4) = x <: fi.resonbp(f1, 7, 1.0), fi.resonbp(f2, 11, 0.62), fi.resonbp(f3, 17, 0.3), fi.resonbp(f4, 20, 0.16), (fi.lowpass(2, 700) : *(0.12)) :> fi.dcblocker <: _, _;"""
    y = _faust(code, np.stack([x, F[0], F[1], F[2], F[3]]).astype(np.float32), n, sr)[0]
    return _finish(_chorus(y, sr, rng, 8, 0.8, 0.25, 0.2), m, p, n)

def _fh_kick(sr, vel, rng):
    L = int(0.32 * sr); tt = np.arange(L) / sr; f = 50 + 120 * np.exp(-tt / 0.03)
    return np.tanh(2.2 * np.sin(TAU * np.cumsum(f / sr)) * np.exp(-tt / 0.16)) * vel + _hp(rng.normal(0, 1, L), 3000, sr) * np.exp(-tt / 0.002) * 0.3
def _fh_clap(sr, vel, rng):
    L = int(0.25 * sr); tt = np.arange(L) / sr; z = _bp(rng.normal(0, 1, L), 900, 2600, sr)
    env = sum(np.where(tt >= d, np.exp(-(tt - d) / 0.006), 0) for d in (0, 0.009, 0.019)) + 0.6 * np.where(tt >= 0.026, np.exp(-(tt - 0.026) / 0.07), 0)
    return z * env * vel * 1.4
def _fh_hat(sr, vel, rng, tau):
    L = int((tau * 6 + 0.01) * sr); tt = np.arange(L) / sr
    met = sum(np.sign(np.sin(TAU * f * tt + rng.random() * TAU)) for f in (317, 422, 541, 633, 805, 1077))
    return _hp(0.5 * met + rng.normal(0, 1, L), 7000, sr, 4) * np.exp(-tt / tau) * vel * 1.1
def fh_drums(events, n, p):
    """french-house drum bus: one track plays the whole kit by 16th position (0/4/8/12 kick, 4/12 + clap, 2/6/10/14 open hat,
    the rest closed ghosts), then a pumping glue compressor, tape drive and a filter that closes and opens over 8 bars"""
    m = _m(p, 'fh_drums'); sr = p['sr']; rng = _rng(p, 9); dr = float(m['drift']); out = np.zeros((2, n))
    for e in events:
        s = e['step'] % 16 if e['step'] < 16 else e['step'] % 16; v = e['vel'] * (1 + 0.1 * dr * rng.normal())
        hm = float(m['humanize_ms'])
        if s % 4 == 0:
            _add(out, _pan(_fh_kick(sr, v, rng), 0), e['t'])
            if s in (4, 12): _add(out, _pan(_fh_clap(sr, v, rng), 0.05), _ht(e, sr, rng, hm))
        elif s % 2 == 0: _add(out, _pan(_fh_hat(sr, v * 0.8, rng, 0.05 + 0.03 * rng.random()), 0.25), _ht(e, sr, rng, hm))
        else: _add(out, _pan(_fh_hat(sr, v * 0.45, rng, 0.012), -0.2), _ht(e, sr, rng, hm))
    sq = float(m['squash']); mono = out.mean(0); env = _follow(mono, sr, 0.002, 0.11)
    thr = env.max() * 10 ** (-(6 + 16 * sq) / 20); ratio = 2 + 8 * sq
    gain = np.where(env > thr, (env / thr) ** (1 / ratio - 1), 1.0); st = out * gain
    st = np.tanh(st / (np.max(np.abs(st)) + 1e-9) * (1 + 3 * float(m['drive'])))
    tn = np.arange(n) / sr
    cut = _k(p, m, 'cutoff', n) * 2 ** (-_k(p, m, 'filter', n) * 4.0 * (0.5 - 0.5 * np.cos(TAU * tn / _bars(p, 8))) + 0.25 * dr * _walk(n, sr, rng, _bars(p, 2)))
    st = np.stack([_bank([st[c]], [cut], 1.1, sr) for c in (0, 1)])
    return _finish(0.75 * st + 0.25 * out / (np.max(np.abs(out)) + 1e-9), m, p, n)

def nv_laser(events, n, p):
    """twisted laser/zap lead: PM voice diving octaves into the note, ring-modded, through a swirling flanger, ping-pong"""
    m = _m(p, 'nv_laser'); sr = p['sr']; rng = _rng(p, 10); dr = float(m['drift']); out = np.zeros(n)
    wk = _walk(n, sr, rng, _bars(p, 4)); tw = _k(p, m, 'twist', n); zap = _k(p, m, 'zap', n)
    for e in sorted([e for e in events if e.get('note') is not None], key=lambda e: e['t']):
        t = _ht(e, sr, rng, float(m['humanize_ms']))
        if t >= n: continue
        L = min(n - t, int(e['dur'] + 0.12 * sr)); tt = np.arange(L) / sr; g = min(L, int(e['dur']))
        f = _hz(e['note']) * 2 ** (zap[t] * (1 + 0.3 * wk[t]) * np.exp(-tt / 0.03) + dr * 0.01 * np.sin(TAU * 6 * tt))
        ratio = 1.41 + 1.2 * tw[t] * (0.5 + 0.5 * wk[t]); cp = np.cumsum(f / sr)
        ix = float(m['index']) * (0.35 + np.exp(-tt / 0.07))
        s = np.sin(TAU * cp + ix * np.sin(TAU * cp * ratio))
        s *= 1 - 0.5 * tw[t] + 0.5 * tw[t] * np.sin(TAU * cp * (2.01 + tw[t]))
        env = np.minimum(1, tt / 0.001) * (0.55 + 0.45 * np.exp(-tt / 0.12)); env[g:] *= np.exp(-np.arange(L - g) / (0.03 * sr))
        out[t:t + L] += s * env * e['vel']
    st = _chorus(out, sr, rng, 2.5, 1.8, 0.25 + 0.5 * float(np.mean(tw)), 0.5)
    return _finish(st, m, p, n)

def psy_kick(events, n, p):
    """crisp psy-prog kick: two-stage pitch dive, body done by `length` (140-170 ms), clicky top that breathes over bars"""
    m = _m(p, 'psy_kick'); sr = p['sr']; rng = _rng(p, 11); dr = float(m['drift']); out = np.zeros(n)
    wk = _walk(n, sr, rng, _bars(p, 4)); Ln = _k(p, m, 'length', n)
    for e in events:
        t = max(0, int(e['t'] + rng.normal(0, 0.0004 * sr))) if dr else e['t']
        if t >= n: continue
        L = int(Ln[t] * sr); tt = np.arange(L) / sr; fe = float(m['tune']) * 2 ** (0.02 * dr * wk[t])
        f = fe + fe * float(m['punch']) * np.exp(-tt / 0.009) + fe * 0.9 * np.exp(-tt / 0.04)
        body = np.sin(TAU * np.cumsum(f / sr)) * np.exp(-tt / (Ln[t] * 0.55)) * np.clip((L - np.arange(L)) / (0.012 * sr), 0, 1)
        body = np.tanh(body * (1 + 3 * float(m['drive'])))
        ck = float(m['click']) * (_hp(rng.normal(0, 1, L), 2000 + 1500 * wk[t], sr) * np.exp(-tt / 0.0015) + 0.6 * np.sin(TAU * 3200 * tt) * np.exp(-tt / 0.003))
        _add(out, (body + 0.5 * ck) * e['vel'] * (1 + 0.03 * dr * rng.normal()), t)
    return _finish(out, m, p, n)

def psy_sub(events, n, p):
    """matching psy sub: short sines on the off-16ths, a 1.5-semi pitch flick at the head, 2nd harmonic drive that walks"""
    m = _m(p, 'psy_sub'); sr = p['sr']; rng = _rng(p, 12); dr = float(m['drift']); out = np.zeros(n)
    wk = _walk(n, sr, rng, _bars(p, 8)); Ln = _k(p, m, 'length', n)
    for e in events:
        if e.get('note') is None: continue
        t = _ht(e, sr, rng, float(m['humanize_ms']) * 0.3)
        if t >= n: continue
        L = int(min(Ln[t] * sr, e['dur'] * 1.6)); tt = np.arange(L) / sr
        f = _hz(e['note'] + 1.5 * np.exp(-tt / 0.008))
        s = np.sin(TAU * np.cumsum(f / sr)); d = float(m['drive']) * (1 + 0.5 * dr * wk[t])
        s = np.tanh(s * (1 + 2 * d)) + 0.3 * d * s * s
        env = np.minimum(1, tt / 0.003) * np.cos(np.clip((tt - Ln[t] * 0.45) / (Ln[t] * 0.55), 0, 1) * np.pi / 2) ** 2
        _add(out, s * env * e['vel'] * (1 + 0.04 * dr * rng.normal()), t)
    out = _lp(out - _lp(out, 3, sr, 1), float(m['tone']) * 2 ** (0.3 * dr * 0), sr, 2)
    return _finish(out, m, p, n)

def drift_stab(events, n, p):
    """analogue-drift poly stab: 3 saws a voice, each wandering its own cents, sloppy timing, per-note cutoff + global walk"""
    m = _m(p, 'drift_stab'); sr = p['sr']; rng = _rng(p, 13); dr = float(m['drift']); K = 6
    xs = [np.zeros(n) for _ in range(K)]; cl = [np.zeros(n) for _ in range(K)]
    gw = 0.7 * dr * _walk(n, sr, rng, _bars(p, 8)); base = _k(p, m, 'cutoff', n)
    for lane, e in _voices(events, n, sr, K):
        t = _ht(e, sr, rng, float(m['slop_ms']))
        if t >= n: continue
        L = min(n - t, int(e['dur'] + 0.25 * sr)); tt = np.arange(L) / sr; f = _hz(e['note'])
        o = sum(_osc(f * 2 ** ((c * float(m['detune']) * (1 + 0.3 * rng.random()) + dr * 9 * _walk(L, sr, rng, 0.35)) / 1200), sr, rng.random())[:L] for c in (-1, 0, 1)) / 2
        dec = float(m['decay']); env = np.minimum(1, tt / 0.002) * np.exp(-tt / (dec * 1.6)); g = min(L, int(e['dur']))
        env[g:] *= np.exp(-np.arange(L - g) / (0.06 * sr))
        xs[lane][t:t + L] += o * env * e['vel']
        cl[lane][t:t + L] = base[t] * 2 ** (0.35 * dr * rng.normal() + gw[t] + 2.6 * np.exp(-tt / dec) * e['vel'])
    y = _bank(xs, [np.maximum(c, 40) for c in cl], 0.707 + 6 * float(m['reso']), sr)
    return _finish(_chorus(y, sr, rng, 10, 2.0, 0.3, 0.4), m, p, n)

CONGA = [1, 1.59, 2.14, 2.30, 2.65, 2.92, 3.16]; TABLA = [1, 2.0, 3.01, 4.03, 5.05]
STROKES = {   # f0 Hz, ratios, mode tau s, slap noise, bend semis (+ = glides up: the bayan palm), pan
    'conga': (196, CONGA, 0.22, 0.25, -0.6, -0.3), 'tumba': (147, CONGA, 0.28, 0.2, -0.5, -0.4),
    'slap': (370, CONGA, 0.05, 0.9, -0.3, 0.35), 'bongo': (410, CONGA, 0.12, 0.35, -0.8, 0.4),
    'mute': (200, CONGA, 0.035, 0.5, 0, -0.3), 'na': (330, TABLA, 0.35, 0.3, 0, 0.15),
    'tin': (330, TABLA, 0.12, 0.2, 0, 0.15), 'ge': (86, [1, 1.5, 2.0], 0.4, 0.1, 3.0, 0.05)}
KITS = {'mix': ('conga', 'bongo', 'na'), 'conga': ('conga', 'slap', 'mute'), 'bongo': ('bongo', 'slap', 'bongo'),
        'tabla': ('ge', 'na', 'tin')}
def hand_perc(events, n, p):
    """organic hand drums: modal membranes (conga/bongo/tabla), stroke by token (X open/ge, x slap/na, o ghost),
    hands that wander in time, force and hardness"""
    m = _m(p, 'hand_perc'); sr = p['sr']; rng = _rng(p, 14); dr = float(m['drift']); out = np.zeros((2, n))
    wk = _walk(n, sr, rng, _bars(p, 4)); kit = KITS.get(m['drum'], KITS['mix']); tune = 2 ** (float(m['tune']) / 12)
    for i, e in enumerate(events):
        t = _ht(e, sr, rng, float(m['humanize_ms']))
        if t >= n: continue
        nm = kit[0] if e['accent'] else kit[1] if e['vel'] > 0.6 else kit[2]
        if nm == 'conga' and e['bar'] % 2 and e['step'] % 8 >= 4: nm = 'tumba'
        f0, rat, tau, slap, bend, pan = STROKES[nm]; hard = np.clip(float(m['bright']) + 0.35 * dr * wk[t], 0, 1)
        L = int(min(1.2, tau * 5 + 0.03) * sr); tt = np.arange(L) / sr; v = e['vel'] * (1 + 0.12 * dr * rng.normal())
        bend_c = bend * (float(m['tabla']) * 2 if nm == 'ge' else 1)
        fr = f0 * tune * 2 ** (rng.normal(0, 0.08 * dr) / 12) * 2 ** ((bend_c * (1 - np.exp(-tt / 0.09)) if bend_c > 0 else bend_c * -np.exp(-tt / 0.03) * -1) / 12)
        s = sum((0.8 ** k) * (hard if k else 1) * np.sin(TAU * np.cumsum(fr * r / sr) + rng.random()) * np.exp(-tt / (tau / (1 + 0.6 * k)))
                for k, r in enumerate(rat))
        hand = _lp(rng.normal(0, 1, L), 1500 + 5000 * hard, sr) * np.exp(-tt / 0.004) * slap
        _add(out, _pan((s * np.minimum(1, tt / 0.0007) + hand) * v, pan), t)
    return _finish(out, m, p, n)

def reverse_swell(events, n, p):
    """reverse swell: a chord+air burst smeared by a long diffuse tail, reversed so it sucks IN and lands on the
    note's end (write the note as long as the swell: `c4 - - - ...`)"""
    m = _m(p, 'reverse_swell'); sr = p['sr']; rng = _rng(p, 15); dr = float(m['drift']); out = np.zeros((2, n))
    wk = _walk(n, sr, rng, _bars(p, 8))
    for e in events:
        D = max(int(0.25 * sr), int(e['dur'])); t = e['t']
        if t >= n: continue
        B = int(0.06 * sr); tb = np.arange(B) / sr; f = _hz(e['note'] if e.get('note') is not None else float(m['note']))
        tone = sum(_osc(np.full(B, f * r * 2 ** (rng.normal(0, 6 * dr) / 1200)), sr, rng.random()) for r in (1, 1.5, 2, 3))
        bri = np.clip(float(m['bright']) + 0.3 * wk[t], 0.05, 1)
        burst = (float(m['tone']) * tone / 3 + (1 - float(m['tone'])) * rng.normal(0, 1, B)) * np.hanning(B)
        burst = _lp(burst, 800 + 9000 * bri, sr)
        td = np.arange(D) / sr
        st = np.stack([fftconvolve(burst, rng.normal(0, 1, D) * np.exp(-td / (D / sr / 3.0)))[:D] for _ in (0, 1)])
        st = st[:, ::-1]
        st *= np.minimum(1, np.arange(D) / (0.05 * sr))[None]; st[:, -int(0.004 * sr):] *= np.linspace(1, 0, int(0.004 * sr))
        _add(out, st * e['vel'], t)
    return _finish(out, m, p, n)

def downlifter(events, n, p):
    """downlifter: noise through a ladder that falls from air to mud plus a detuned tone diving `fall` semis, 1/8d echo"""
    m = _m(p, 'downlifter'); sr = p['sr']; rng = _rng(p, 16); dr = float(m['drift'])
    x = np.zeros(n); cut = np.full(n, 200.0); fall = _k(p, m, 'fall', n); nzk = _k(p, m, 'noise', n)
    for e in events:
        D = max(int(0.25 * sr), int(e['dur'])); t = e['t']
        if t >= n: continue
        L = min(n - t, D); u = np.arange(L) / D; f0 = _hz(e['note'] if e.get('note') is not None else float(m['note']))
        f = f0 * 2 ** (-fall[t] / 12 * u ** 0.75 + dr * 0.02 * _walk(L, sr, rng, 0.3))
        tone = (_osc(f, sr, rng.random())[:L] + _osc(f * 1.007, sr, rng.random())[:L]) * 0.5
        env = np.minimum(1, np.arange(L) / (0.008 * sr)) * (1 - u) ** 1.6
        x[t:t + L] += (nzk[t] * rng.normal(0, 1, L) + (1 - nzk[t]) * tone) * env * e['vel']
        cut[t:t + L] = 12000 * 2 ** (-5.5 * u ** 0.7 + 0.2 * dr * rng.normal())
    y = _bank([x], [cut], 2.2, sr)
    return _finish(_chorus(y, sr, rng, 6, 3.0, 0.4, 0.4), m, p, n)

# ------------------------------------------------------------------ the table
DEFAULTS = {
    'grouch_squelch': dict(cutoff=700, reso=0.7, talk=1.0, vowel=1.6, fm=1.1, glide=0.07, drive=0.5, echo=0.18, room=0.1),
    'grouch_bubble': dict(bubble=1.2, index=1.4, note=74, echo=0.32, echo_fb=0.48, room=0.15, humanize_ms=4),
    'dh_rolling_bass': dict(cutoff=320, roll=1.0, reso=0.35, decay=0.11, drive=0.4, sub=0.55, humanize_ms=0, hpf=28),
    'dh_morph_pad': dict(cutoff=900, morph=0.5, morph_depth=0.8, detune=11, attack=1.4, release=2.5, room=0.45, room_t60=4.5),
    'ep_acid': dict(cutoff=380, envmod=3.0, reso=0.8, accent=0.9, decay=0.3, drive=0.55, glide=0.07, wave='saw', echo=0.16),
    'ep_glitch': dict(rate=2.0, crush=0.45, pitch=0.7, note=72, echo=0.1, room=0.08),
    'dp_disco_chords': dict(cutoff=1300, sweep=2.2, pump=0.55, phaser=0.6, reso=0.2, decay=0.45, detune=7, room=0.12),
    'dp_talkbox': dict(vowel=2.0, mouth=1.0, breath=0.18, vibrato=0.25, glide=0.06, shift=1.0, echo=0.12, room=0.14),
    'fh_drums': dict(squash=0.6, filter=0.45, cutoff=14000, drive=0.35, humanize_ms=2.5),
    'nv_laser': dict(zap=2.5, twist=0.6, index=2.0, echo=0.25, echo_fb=0.45, room=0.15),
    'psy_kick': dict(length=0.155, tune=48, punch=7.0, click=0.5, drive=0.35, drift=0.3, hpf=20),
    'psy_sub': dict(length=0.1, drive=0.25, tone=220, hpf=22),
    'drift_stab': dict(cutoff=900, detune=12, slop_ms=4.0, decay=0.2, reso=0.3, drift=0.6, echo=0.15, room=0.18),
    'hand_perc': dict(drum='mix', tune=0.0, tabla=0.5, bright=0.5, humanize_ms=5.0, room=0.12),
    'reverse_swell': dict(tone=0.5, bright=0.6, note=60, room=0.12),
    'downlifter': dict(fall=24, noise=0.6, note=60, echo=0.2, echo_time='1/8d', room=0.2),
}
SWEET = {   # the two knobs that matter, and where they sing
    'grouch_squelch': {'talk': (0.6, 1.6), 'reso': (0.55, 0.85)}, 'grouch_bubble': {'bubble': (0.7, 2.0), 'echo': (0.2, 0.45)},
    'dh_rolling_bass': {'cutoff': (220, 600), 'roll': (0.5, 1.4)}, 'dh_morph_pad': {'morph': (0.2, 0.8), 'room': (0.3, 0.6)},
    'ep_acid': {'cutoff': (250, 900), 'envmod': (1.5, 4.0)}, 'ep_glitch': {'rate': (1, 3), 'crush': (0.2, 0.7)},
    'dp_disco_chords': {'cutoff': (600, 3000), 'pump': (0.35, 0.7)}, 'dp_talkbox': {'vowel': (1.0, 3.0), 'mouth': (0.5, 1.4)},
    'fh_drums': {'squash': (0.4, 0.8), 'filter': (0.2, 0.7)}, 'nv_laser': {'zap': (1.0, 4.0), 'twist': (0.3, 0.9)},
    'psy_kick': {'length': (0.14, 0.17), 'click': (0.3, 0.8)}, 'psy_sub': {'length': (0.08, 0.12), 'drive': (0.1, 0.5)},
    'drift_stab': {'detune': (6, 20), 'cutoff': (500, 2500)}, 'hand_perc': {'tune': (-5, 5), 'bright': (0.3, 0.8)},
    'reverse_swell': {'tone': (0.2, 0.8), 'bright': (0.3, 0.9)}, 'downlifter': {'fall': (12, 36), 'noise': (0.3, 0.8)},
}
INSTRUMENTS = {k: globals()[k] for k in DEFAULTS}
def voice(events, n, p): return INSTRUMENTS[p.get('preset', 'grouch_squelch')](events, n, p)
INSTRUMENTS['voice'] = voice
