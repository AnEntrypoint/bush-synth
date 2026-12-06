"""studio/mixbus.py: THE MIX. Stems in, one mastered stereo mix out. Cheat sheet: studio/mixbus.md.

  process(stems, tracks, song, sr, master=True, wrap=True) -> float32 (2, n)
     stems  {trackId: (2, n) float32}, already panned and sidechained, fader NOT applied
     tracks the song's track dicts: gain, mute, solo + optional eq, comp, sat, width, sends, bus
     song   the song dict: optional busses: {...}, master: {...}
     master=False returns the summed busses before the master (for blending songs into a set)
     wrap=True folds the verb/delay tails past the end onto the top (the song is a seamless loop)
  master_only(x, cfg, sr) -> float32 (2, n): glue, M/S EQ (mono lows), soft clip, true-peak limiter,
     driven to cfg.loudness (integrated, K-weighted, gated: LUFS-ish).
  LAST: meters of the last call (loudness, peak, limiter/glue gain reduction, seconds).

Channel strip order: eq -> comp -> sat -> width -> fader (gain/mute/solo) -> group bus / sends (post-fader).
Engine: numpy/scipy (biquads, block-rate envelopes at 32 samples) + Faust re.zita_rev1_stereo for reverbs.
"""
import os
import time
import numpy as np
from scipy.signal import sosfilt, butter
from numpy.lib.stride_tricks import sliding_window_view

B = 32                      # envelope block (0.73 ms at 44.1k)
LAST = {}

DEFAULT_BUSSES = {
    'drums': {'kind': 'group', 'glue': 0.3},                      # a little glue on the kit
    'verb': {'kind': 'plate', 'size': 0.5, 'tone': 0.5},          # shared plate, every send 0 by default
    'delay': {'kind': 'delay', 'time': '3/16', 'feedback': 0.38, 'pingpong': True, 'duck': 0.6},
}
DEFAULT_MASTER = {'loudness': -9.0, 'ceiling': -1.0, 'glue': 0.3, 'tilt': 0.0, 'width': 1.0,
                  'mono': 120.0, 'sat': 0.35, 'release': 120.0, 'lookahead': 5.0}
VERBS = {   # rdel ms, t60 low, t60 mid, damping Hz, input hp, input lp
    'plate': (12, 1.9, 1.6, 7000, 250, 11000),
    'room': (4, 0.9, 0.7, 6000, 200, 9000),
    'hall': (35, 3.6, 2.8, 5000, 180, 9000),
}

# ---------------------------------------------------------------- filters
def _biquad(kind, f, sr, gain_db=0.0, q=0.707):
    A = 10 ** (gain_db / 40); w = 2 * np.pi * min(f, sr * 0.45) / sr; c, s = np.cos(w), np.sin(w); al = s / (2 * q)
    if kind == 'peak':
        b = [1 + al * A, -2 * c, 1 - al * A]; a = [1 + al / A, -2 * c, 1 - al / A]
    elif kind == 'low':
        r = 2 * np.sqrt(A) * al
        b = [A * ((A + 1) - (A - 1) * c + r), 2 * A * ((A - 1) - (A + 1) * c), A * ((A + 1) - (A - 1) * c - r)]
        a = [(A + 1) + (A - 1) * c + r, -2 * ((A - 1) + (A + 1) * c), (A + 1) + (A - 1) * c - r]
    elif kind == 'high':
        r = 2 * np.sqrt(A) * al
        b = [A * ((A + 1) + (A - 1) * c + r), -2 * A * ((A - 1) + (A + 1) * c), A * ((A + 1) + (A - 1) * c - r)]
        a = [(A + 1) - (A - 1) * c + r, 2 * ((A - 1) - (A + 1) * c), (A + 1) - (A - 1) * c - r]
    elif kind == 'hp':
        b = [(1 + c) / 2, -(1 + c), (1 + c) / 2]; a = [1 + al, -2 * c, 1 - al]
    else:  # lp
        b = [(1 - c) / 2, 1 - c, (1 - c) / 2]; a = [1 + al, -2 * c, 1 - al]
    return np.array([[*(np.array(b) / a[0]), 1.0, a[1] / a[0], a[2] / a[0]]])

def _pair(v, f0):
    """eq shelf value: dB | [Hz, dB]"""
    return (float(v[0]), float(v[1])) if isinstance(v, (list, tuple)) else (f0, float(v))

def eq_sos(eq, sr):
    """eq: { hp: Hz|[Hz, order], lp: Hz|[Hz, order], low: dB|[Hz, dB], mid: [Hz, dB, Q] | [[..], ..], high: dB|[Hz, dB] }"""
    if not eq: return None
    secs = []
    for key, kind in (('hp', 'highpass'), ('lp', 'lowpass')):
        v = eq.get(key)
        if v:
            f, order = (v[0], int(v[1])) if isinstance(v, (list, tuple)) else (v, 4)
            secs.append(butter(max(1, order), min(float(f), sr * 0.45), kind, fs=sr, output='sos'))
    if eq.get('low'):
        f, g = _pair(eq['low'], 120.0); secs.append(_biquad('low', f, sr, g, 0.7))
    if eq.get('high'):
        f, g = _pair(eq['high'], 8000.0); secs.append(_biquad('high', f, sr, g, 0.7))
    mids = eq.get('mid')
    if mids:
        for m in (mids if isinstance(mids[0], (list, tuple)) else [mids]):
            secs.append(_biquad('peak', float(m[0]), sr, float(m[1]), float(m[2]) if len(m) > 2 else 1.0))
    return np.vstack(secs) if secs else None

def _filt(sos, x):
    """float32 cascade (half the memory and time of float64; scipy runs it without the GIL)"""
    return x if sos is None else sosfilt(np.asarray(sos, np.float32), np.asarray(x, np.float32), axis=-1)

# ---------------------------------------------------------------- envelopes and dynamics
def _blocks(x, how='rms'):
    """x (2,n) or (n,) -> per-block level in dB"""
    m = x if x.ndim == 1 else (np.abs(x).max(0) if how == 'peak' else np.sqrt((x.astype(np.float32) ** 2).mean(0)))
    if how != 'peak' and x.ndim == 1: m = np.abs(m)
    nb = -(-len(m) // B); m = np.pad(m, (0, nb * B - len(m)))
    v = m.reshape(nb, B)
    v = v.max(1) if how == 'peak' else np.sqrt((v.astype(np.float32) ** 2).mean(1))
    return 20 * np.log10(v + 1e-9)

def _follow(lvl, att_ms, rel_ms, sr):
    """asymmetric one-pole in dB, block rate"""
    aa = 1 - np.exp(-B / (sr * max(att_ms, 0.05) / 1000)); ar = 1 - np.exp(-B / (sr * max(rel_ms, 1) / 1000))
    out = [0.0] * len(lvl); e = -120.0
    for i, v in enumerate(lvl.tolist()):
        e += (aa if v > e else ar) * (v - e); out[i] = e
    return np.array(out, np.float32)

def _to_samples(gdb, n):
    """block gains (dB) -> per-sample linear gain, linear between block centres"""
    pos = (np.arange(len(gdb)) + 0.5) * B
    return np.interp(np.arange(n, dtype=np.float32), pos, 10 ** (np.asarray(gdb) / 20)).astype(np.float32)  # linear between blocks: one pow per block, not per sample

def _auto_thr(env, amount):
    act = env[env > env.max() - 30]
    return float(np.percentile(act, 90)) - 2 - 8 * amount if act.size else -20.0

def compress(x, sr, threshold=None, ratio=None, attack=10.0, release=120.0, makeup=None, knee=6.0, amount=0.3, detect='rms', key=None):
    """feed-forward soft-knee compressor. threshold None = auto from the signal (amount 0..1 sets the depth);
    makeup None = auto (gives back ~70% of the typical reduction). Returns (y, mean gain reduction dB while active)."""
    lvl = _blocks(x if key is None else key, detect)
    env = _follow(lvl, attack, release, sr)
    thr = _auto_thr(env, amount) if threshold is None else float(threshold)
    r = float(ratio) if ratio else 1.5 + 2.5 * amount
    over = env - thr; k = max(knee, 0.01)
    gr = np.where(over <= -k / 2, 0.0, np.where(over >= k / 2, over * (1 / r - 1), (1 / r - 1) * (over + k / 2) ** 2 / (2 * k)))
    act = lvl > lvl.max() - 40
    mean_gr = float(gr[act].mean()) if act.any() else 0.0
    mk = -0.7 * mean_gr if makeup is None else float(makeup)
    return (x * _to_samples(gr + mk, x.shape[-1])).astype(np.float32), mean_gr

def saturate(x, drive, mode='tape', sr=44100):
    """drive 0..1 -> up to ~18 dB into the curve, level-matched. tape: symmetric tanh; tube: asymmetric (even harmonics)."""
    if drive <= 0: return x
    G = 10 ** (drive * 18 / 20); rin = np.sqrt((x ** 2).mean()) + 1e-12
    if mode == 'tube':
        b = 0.15 * drive
        y = np.tanh(G * x + b) - np.tanh(b)
        y = _filt(butter(1, 12, 'highpass', fs=sr, output='sos'), y)
    else:
        y = np.tanh(G * x)
    y *= rin / (np.sqrt((y ** 2).mean()) + 1e-12)
    return y.astype(np.float32)

def widen(x, w, below=None, sr=44100):
    """M/S width: 0 mono, 1 as is, 2 double sides. below Hz: sides high-passed there (mono lows)."""
    m = (x[0] + x[1]) * 0.5; s = (x[0] - x[1]) * 0.5 * w
    if below: s = _filt(butter(2, below, 'highpass', fs=sr, output='sos'), s)
    return np.stack([m + s, m - s]).astype(np.float32)

# ---------------------------------------------------------------- loudness and limiter
def loudness(x, sr):
    """integrated loudness, BS.1770-style (K-weighting, 400 ms blocks, -70 / -10 gates). LUFS-ish."""
    sos = np.vstack([_biquad('high', 1681.97, sr, 4.0, 0.7072), _biquad('hp', 38.13, sr, 0, 0.5003)])
    y = _filt(sos, x)
    p = (y.astype(np.float32) ** 2).sum(0)
    hop = int(0.1 * sr); nb = len(p) // hop
    if nb < 4: return float(10 * np.log10(p.mean() + 1e-12) - 0.691)
    c = p[:nb * hop].reshape(nb, hop).mean(1)
    blk = sliding_window_view(c, 4).mean(1)
    l = -0.691 + 10 * np.log10(blk + 1e-12)
    g = blk[l > -70]
    if not g.size: return -70.0
    rel = -0.691 + 10 * np.log10(g.mean()) - 10
    g = blk[(l > -70) & (l > rel)]
    return float(-0.691 + 10 * np.log10(g.mean() + 1e-12))

def true_peak_env(x):
    """per-sample peak including the half-sample point (cubic), both channels; float32, in place"""
    x = np.asarray(x, np.float32); a = np.abs(x[0]); np.maximum(a, np.abs(x[1]), out=a)
    for c in (0, 1):
        v = x[c]; t = v[1:-2] + v[2:-1]; t *= 9; t -= v[:-3]; t -= v[3:]; np.abs(t, out=t); t *= 0.0625
        np.maximum(a[1:-2], t, out=a[1:-2])
    return a

def limit(x, sr, ceiling_db=-1.0, lookahead_ms=5.0, release_ms=120.0):
    """lookahead true-peak-ish brickwall: the gain ramps down across the lookahead before a peak, recovers over release."""
    n = x.shape[1]; ceil = 10 ** (ceiling_db / 20)
    need = np.minimum(1.0, ceil / np.maximum(true_peak_env(x), 1e-9))
    nb = -(-n // B); need = np.pad(need, (0, nb * B - n), constant_values=1.0).reshape(nb, B).min(1)
    La = max(1, int(round(lookahead_ms * sr / 1000 / B)))
    nd = 20 * np.log10(sliding_window_view(np.pad(need, (0, La), constant_values=1.0), La + 1).min(1))
    r = float(np.exp(-B / (sr * release_ms / 1000)))
    g = [0.0] * nb; e = 0.0
    for i, v in enumerate(nd.tolist()):
        e *= r
        if v < e: e = v
        g[i] = e
    g = np.array(g)
    cs = np.concatenate([np.zeros(La), np.cumsum(np.concatenate([np.zeros(La), g]))])
    y = (cs[2 * La:] - cs[La:-La]) / La if La else g                 # mean over [b-La+1 .. b] (<= need at b)
    y = np.minimum(y, g)
    z = np.minimum(np.concatenate([[y[0]], y]), np.concatenate([y, [y[-1]]]))  # block edges: never above either side
    gs = np.interp(np.arange(n, dtype=np.float32), np.arange(nb + 1) * B, z)
    out = x * (10 ** (gs / 20)).astype(np.float32)
    return np.clip(out, -ceil, ceil).astype(np.float32), float(-g.min()), float(-np.mean(g[nd > -60]) if (nd > -60).any() else 0)

def softclip(x, ceil, sat):
    """linear below the knee, tanh-rounded above; asymptote 3 dB over the ceiling (the limiter takes the rest)"""
    if sat <= 0: return x
    k = ceil * 10 ** (-(1 + 7 * sat) / 20); top = ceil * 1.41
    a = np.abs(x); o = a > k
    y = x.copy()
    y[o] = np.sign(x[o]) * (k + (top - k) * np.tanh((a[o] - k) / (top - k)))
    return y

# ---------------------------------------------------------------- fx returns
def _verb(x, cfg, sr):
    import dawdreamer as dd
    kind = cfg.get('kind', 'plate'); rd, tl, tm, damp, hp, lp = VERBS.get(kind, VERBS['plate'])
    size = float(cfg.get('size', 0.5)); tone = float(cfg.get('tone', 0.5))
    sc = 0.5 + size; tl *= sc; tm *= sc; damp *= 0.6 + 0.8 * tone; lp *= 0.6 + 0.8 * tone
    x = _filt(np.vstack([butter(2, float(cfg.get('hp', hp)), 'highpass', fs=sr, output='sos'),
                         butter(2, min(float(cfg.get('lp', lp)), sr * 0.45), 'lowpass', fs=sr, output='sos')]), x)
    eng = dd.RenderEngine(sr, 512)
    play = eng.make_playback_processor('play', np.ascontiguousarray(x, np.float32))
    fp = eng.make_faust_processor('verb')
    fp.set_dsp_string(f'import("stdfaust.lib"); process = re.zita_rev1_stereo({float(cfg.get("predelay", rd))},200,{damp:.1f},{tl:.3f},{tm:.3f},{sr});')
    if not fp.compile(): raise RuntimeError('mixbus: faust verb compile failed')
    eng.load_graph([(play, []), (fp, ['play'])]); eng.render(x.shape[1] / sr)
    a = eng.get_audio()[:, :x.shape[1]]
    if a.shape[1] < x.shape[1]: a = np.pad(a, ((0, 0), (0, x.shape[1] - a.shape[1])))
    return a.astype(np.float32)

def note_len(v, bpm, sr):
    """'3/16' (of a bar), '1/8d' (dotted), '1/4t' (triplet), or ms number -> samples"""
    if isinstance(v, (int, float)): return int(v * sr / 1000)
    s = str(v).strip(); mul = 1.5 if s.endswith('d') else 2 / 3 if s.endswith('t') else 1.0
    a, b = s.rstrip('dt').split('/')
    return int(round(float(a) / float(b) * 4 * 60 / bpm * sr * mul))

def _delay(x, dry, cfg, sr, bpm):
    D = max(1, note_len(cfg.get('time', '3/16'), bpm, sr)); fb = min(float(cfg.get('feedback', 0.38)), 0.95)
    sos = np.vstack([butter(1, float(cfg.get('hp', 300)), 'highpass', fs=sr, output='sos'),
                     butter(1, float(cfg.get('lp', 4500)), 'lowpass', fs=sr, output='sos')])
    n = x.shape[1]; out = np.zeros_like(x); pp = cfg.get('pingpong', True)
    cur = (x[0] + x[1]) * 0.5 if pp else x.copy(); g = 1.0
    for k in range(1, 40):
        cur = _filt(sos, cur); off = k * D
        if off >= n or g < 0.002: break
        if pp: out[(k - 1) % 2, off:] += cur[:n - off] * g * 1.4
        else: out[:, off:] += cur[:, :n - off] * g
        g *= fb
    duck = float(cfg.get('duck', 0.6))
    if duck > 0 and dry is not None:                    # the repeats step aside while the dry plays
        env = _follow(_blocks(dry, 'rms'), 5, 250, sr)
        ref = np.percentile(env[env > env.max() - 30], 90) if (env > -100).any() else 0
        dd_ = -duck * 12 * np.clip((env - (ref - 18)) / 18, 0, 1)
        out *= _to_samples(dd_, n)
    return out

# ---------------------------------------------------------------- the mix
def _fader(tr, tracks):
    if tr.get('mute'): return 0.0
    if any(t.get('solo') for t in tracks) and not tr.get('solo'): return 0.0
    return float(tr.get('gain', 0.5))

def strip(x, tr, sr):
    """one track's channel strip, pre-fader"""
    x = _filt(eq_sos(tr.get('eq'), sr), x)
    c = tr.get('comp')
    if c:
        c = {'amount': float(c)} if isinstance(c, (int, float)) else c
        x, _ = compress(x, sr, c.get('threshold'), c.get('ratio'), c.get('attack', 5), c.get('release', 80),
                        c.get('makeup'), c.get('knee', 6), c.get('amount', 0.4), c.get('detect', 'peak'))
    s = tr.get('sat')
    if s:
        s = {'drive': float(s)} if isinstance(s, (int, float)) else s
        x = saturate(x, float(s.get('drive', 0.3)), s.get('mode', 'tape'), sr)
    if tr.get('width') is not None and float(tr['width']) != 1.0: x = widen(x, float(tr['width']))
    return x

def process(stems, tracks, song, sr, master=True, wrap=True):
    t0 = time.time(); song = song or {}
    busses = {k: dict(v) for k, v in DEFAULT_BUSSES.items()}
    for k, v in (song.get('busses') or {}).items(): busses[k] = dict(busses.get(k, {}), **(v or {}))
    n = max(s.shape[1] for s in stems.values())
    tail = int(6 * sr)
    out = np.zeros((2, n), np.float32); groups, sends = {}, {}
    explicit = any('bus' in t for t in tracks)
    live = [(tr, _fader(tr, tracks)) for tr in tracks if stems.get(tr['id']) is not None]
    live = [(tr, g) for tr, g in live if g > 0]
    def run(item):
        tr, g = item
        st = np.asarray(stems[tr['id']])[:, :n]
        if not any(tr.get(k) for k in ('eq', 'comp', 'sat')) and tr.get('width') in (None, 1, 1.0):
            x = st * np.float32(g)                       # plain fader: one pass; a stray inf is cleaned on the bus sum
            return widen(x, float(tr['width'])) if tr.get('width') not in (None, 1, 1.0) else x
        x = np.clip(np.nan_to_num(np.asarray(st, np.float32), nan=0.0, posinf=0.0, neginf=0.0), -4, 4)  # a stray inf never reaches the strip
        x = strip(x, tr, sr); x *= np.float32(g); return x
    from concurrent.futures import ThreadPoolExecutor
    pool = ThreadPoolExecutor(int(os.environ.get('MIXBUS_THREADS', 2)))
    for tr, x in zip([t for t, _ in live], pool.map(run, live)):   # strips run 4 at a time, summed in order as they finish
        bus = tr.get('bus') if explicit else ('drums' if tr.get('kind') == 'drum' and not str(tr.get('inst', '')).startswith('fx.') else None)
        if bus and bus in busses and busses[bus].get('kind', 'group') == 'group':
            groups.setdefault(bus, np.zeros((2, n), np.float32))[:, :x.shape[1]] += x
        else:
            out[:, :x.shape[1]] += x
        for name, lv in (tr.get('sends') or {}).items():
            if float(lv) > 0 and name in busses:
                s = sends.setdefault(name, [np.zeros((2, n + tail), np.float32), np.zeros((2, n), np.float32)])
                s[0][:, :x.shape[1]] += x * float(lv); s[1][:, :x.shape[1]] += x
    pool.shutdown()
    meters = {}
    for x in [out] + list(groups.values()) + [v for pair in sends.values() for v in pair]:
        np.nan_to_num(x, copy=False, nan=0.0, posinf=0.0, neginf=0.0); np.clip(x, -8, 8, out=x)
    for name, x in groups.items():
        c = busses[name]
        y, gr = compress(x, sr, c.get('threshold'), c.get('ratio'), c.get('attack', 15), c.get('release', 120),
                         c.get('makeup'), c.get('knee', 6), float(c.get('glue', 0.3)))
        out += y * float(c.get('level', 1.0)); meters[name + '_gr'] = round(gr, 2)
    for name, (x, dry) in sends.items():
        c = busses[name]; kind = c.get('kind', 'plate')
        y = _delay(x, np.pad(dry, ((0, 0), (0, tail))), c, sr, float(song.get('bpm', 120))) if kind == 'delay' else _verb(x, c, sr)
        y = _filt(eq_sos(c.get('eq'), sr), y) * float(c.get('level', 1.0))
        out += y[:, :n]
        if wrap:
            L = min(tail, n); out[:, :L] += y[:, n:n + L]
    LAST.clear(); LAST.update(meters)
    if not master:
        LAST['seconds'] = round(time.time() - t0, 2); return out
    m = master_only(out, song.get('master') or {}, sr)
    LAST['seconds'] = round(time.time() - t0, 2)
    return m

def master_only(x, cfg, sr):
    cfg = dict(DEFAULT_MASTER, **(cfg or {}))
    x = np.clip(np.nan_to_num(np.asarray(x, np.float32), nan=0.0, posinf=0.0, neginf=0.0), -8, 8)
    ceil_db = float(cfg['ceiling']); ceil = 10 ** (ceil_db / 20); target = float(cfg['loudness'])
    x = widen(x, float(cfg['width']), below=float(cfg['mono']) or None, sr=sr)       # M/S: mono lows, side width
    sos = [butter(2, 22, 'highpass', fs=sr, output='sos')]
    t = float(cfg['tilt'])
    if t: sos += [_biquad('low', 700, sr, -t / 2, 0.5), _biquad('high', 700, sr, t / 2, 0.5)]
    e = eq_sos(cfg.get('eq'), sr)
    if e is not None: sos.append(e)
    x = _filt(np.vstack(sos), x)
    gr = 0.0
    if float(cfg['glue']) > 0:
        x, gr = compress(x, sr, cfg.get('threshold'), cfg.get('ratio'), cfg.get('attack', 30), cfg.get('release', 200),
                         0.0, 8, float(cfg['glue']))
    sat, la, rel = float(cfg['sat']), float(cfg['lookahead']), float(cfg['release'])
    def drive(src, gdb):
        y = softclip(src * np.float32(10 ** (gdb / 20)), ceil, sat)
        return limit(y, sr, ceil_db, la, rel)
    seg = int(2 * sr); nseg = x.shape[1] // seg
    probe = x if nseg < 24 else np.concatenate([x[:, i * seg:(i + 1) * seg] for i in range(0, nseg, 3)], 1)  # long mixes: find the drive on every 3rd 2 s slice
    fixed = cfg.get('drive_db')
    gain = float(fixed) if fixed is not None else target - loudness(probe, sr)
    for _ in range(0 if fixed is not None else 5):                                  # drive into clip + limiter until it reads the target
        l1 = loudness(drive(probe, gain)[0], sr)
        if abs(l1 - target) < 0.1: break
        gain += (target - l1) * 1.1
    for _ in range(2):                                  # the whole mix, one correction at most
        y, lim_max, lim_avg = drive(x, gain) if probe is not x or _ == 0 else (y, lim_max, lim_avg)
        l1 = loudness(y, sr)
        if abs(l1 - target) < 0.25 or probe is x or fixed is not None: break
        gain += (target - l1)
    LAST.update(loudness=round(l1, 2), peak=round(20 * np.log10(np.abs(y).max() + 1e-9), 2),
                true_peak=round(20 * np.log10(true_peak_env(y).max() + 1e-9), 2), drive_db=round(gain, 2),
                glue_gr=round(gr, 2), limiter_max_gr=round(lim_max, 2), limiter_avg_gr=round(lim_avg, 2))
    return y.astype(np.float32)
