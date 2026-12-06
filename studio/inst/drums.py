"""studio/inst/drums.py: the dark-techno drum kit. INSTRUMENTS = {kick, rumble, clap, hatc, hato, ride, perc}.
Contract: fn(events, n, p) -> float32 (2, n). One-shots are numpy (cached per velocity/variant, summed at
each hit); the spaces (rumble reverb + drive + lowpass, clap room, perc dotted-eighth ping-pong) are Faust
run over the whole track continuously through a playback processor so tails flow across bars.
Every output is normalised to peak 0.5 (-6 dBFS), DC-blocked, faded at both ends of every one-shot."""
import numpy as np
from scipy import signal
import dawdreamer as dd

PEAK = 0.5


# ---------- helpers ----------
def _cur(p, k, d, n):
    c = (p.get('curves') or {}).get(k)
    return np.asarray(c, np.float32)[:n] if c is not None else np.full(n, float(p.get(k, d)), np.float32)

def _sos(kind, f, sr, order=2):
    f = np.atleast_1d(f).astype(float); f = np.clip(f, 10, sr * 0.45)
    return signal.butter(order, f if len(f) > 1 else f[0], kind, fs=sr, output='sos')

def _filt(x, kind, f, sr, order=2):
    return signal.sosfilt(_sos(kind, f, sr, order), x, axis=-1)

def _fade(x, sr, out_ms=4.0, in_ms=0.0):
    L = x.shape[-1]; k = min(int(out_ms * 1e-3 * sr), L // 2)
    if k > 1: x[..., -k:] *= 0.5 + 0.5 * np.cos(np.linspace(0, np.pi, k))
    k = min(int(in_ms * 1e-3 * sr), L // 2)
    if k > 1: x[..., :k] *= 0.5 - 0.5 * np.cos(np.linspace(0, np.pi, k))
    return x

def _place(out, shot, t):
    n = out.shape[-1]
    if t >= n: return
    L = min(shot.shape[-1], n - t); out[..., t:t + L] += shot[..., :L]

def _norm(a, peak=PEAK):
    m = float(np.abs(a).max())
    return (a * (peak / m)).astype(np.float32) if m > 1e-9 else a.astype(np.float32)

def _stereo(a):
    return np.stack([a, a]) if a.ndim == 1 else a

def _faust(code, audio, sr, autos=None):
    """Run stereo audio (2, n) through a Faust effect; autos {name: per-sample array}."""
    n = audio.shape[-1]
    eng = dd.RenderEngine(sr, 256)
    play = eng.make_playback_processor('play', np.ascontiguousarray(audio, np.float32))
    fx = eng.make_faust_processor('fx'); fx.set_dsp_string(code)
    if not fx.compile(): raise RuntimeError('faust compile failed')
    for k, v in (autos or {}).items(): fx.set_automation('/dawdreamer/' + k, np.ascontiguousarray(v, np.float32))
    eng.load_graph([(play, []), (fx, ['play'])]); eng.render(n / sr + 0.05)
    o = eng.get_audio()[:, :n]
    if o.shape[1] < n: o = np.pad(o, ((0, 0), (0, n - o.shape[1])))
    return o.astype(np.float32)

RATIOS_808 = np.array([1.0, 1.4827, 1.8003, 2.5460, 2.6303, 3.8968])   # 205.3 304.4 369.6 522.7 540 800 Hz

def _metal(L, sr, base, rng, ratios=RATIOS_808):
    t = np.arange(L) / sr; s = np.zeros(L)
    for r in ratios: s += np.sign(np.sin(2 * np.pi * base * r * t + rng.uniform(0, 2 * np.pi)))
    return s / len(ratios)

def _hits(events, n, sr, make, seed, variants=4, jitter_ms=0.0, vel_hum=0.0):
    """Sum cached stereo one-shots: make(vel, accent, rng) -> (2, L).
    Played, not gridded: jitter_ms = timing spread (sd, slightly late-leaning), vel_hum = level spread,
    both drawn from the track seed so every render is identical."""
    out = np.zeros((2, n)); cache = {}; pick = np.random.default_rng(seed + 7)
    for e in events:
        v = int(pick.integers(variants)); key = (round(e['vel'], 2), e['accent'], v)
        dt = int(np.clip(pick.normal(0.6, jitter_ms), -2.5 * jitter_ms, 2.5 * jitter_ms) * 1e-3 * sr) if jitter_ms else 0
        g = float(np.clip(1 + pick.normal(0, vel_hum), 0.8, 1.1)) if vel_hum else 1.0
        if key not in cache:
            kseed = (seed * 31 + int(key[0] * 100) * 7 + int(key[1]) * 3 + key[2]) % (2 ** 31)
            cache[key] = _stereo(make(e['vel'], e['accent'], np.random.default_rng(kseed)))
        _place(out, cache[key] * g, max(0, e['t'] + dt))
    return out


# ---------- kick: pitch-swept sine body, knock chirp, click, tanh drive ----------
def kick(events, n, p):
    sr = p['sr']; tune = float(p.get('tune', 46)); punch = float(p.get('punch', 0.8))
    decay = float(p.get('decay', 0.42)); drive = float(p.get('drive', 0.55)); click = float(p.get('click', 0.5))
    rng = np.random.default_rng(p['seed'])
    L = int((decay * 1.6 + 0.05) * sr); t = np.arange(L) / sr
    tau = 0.055 - 0.04 * punch                                       # pitch env speed
    f = tune + tune * (1.5 + 2.5 * punch) * np.exp(-t / tau) + tune * 5 * punch * np.exp(-t / 0.0022)
    ph = 2 * np.pi * np.cumsum(f) / sr; ph -= ph[0]                  # phase 0 at every hit
    env = np.exp(-2.3 * (t / decay) ** 2.4)                          # holds, then falls -20 dB at `decay`
    body = np.sin(ph) * env
    g = 1 + drive * 2.6                                              # tight and deep: warmth, not grind
    sat = np.tanh(g * body + 0.08 * drive * body ** 2) / np.tanh(g)  # warehouse grit + a touch of 2nd harmonic
    sat = sat * (0.6 + 0.4 * np.exp(-t / 0.08)) + body * 0.0
    # click: filtered noise tick + a tiny saw blip
    cl = rng.standard_normal(L) * np.exp(-t / 0.0016)
    cl = _filt(cl, 'band', [1500, 5500], sr)
    saw = (2 * ((t * 1650) % 1) - 1) * np.exp(-t / 0.0012)
    x = sat + click * (0.7 * cl / (np.abs(cl).max() + 1e-9) + 0.25 * saw)
    x = _filt(x, 'low', 7500, sr); x = _filt(x, 'high', 24, sr)
    x = _fade(x, sr, out_ms=20, in_ms=0.15) / np.abs(x).max()
    out = np.zeros(n)
    gh = x * np.exp(-np.arange(L) / (sr * decay * 0.35)) * 0.55     # ghost kick: shorter, -5 dB
    for e in events: _place(out, x * e['vel'] if e['vel'] > 0.6 else gh, e['t'])
    return _norm(np.stack([out, out]))


# ---------- rumble: kick-ish hits -> dark zita reverb -> tanh drive -> lowpass ----------
REV = """import("stdfaust.lib");
T = %(t60)f;
pre = fi.highpass(1, 30) : fi.lowpass(2, 420);
process = pre, pre : re.zita_rev1_stereo(25, 110, 700, T*1.25, T, 48000);
"""
DRIVE = """import("stdfaust.lib");
lpf = hslider("lpf", 170, 30, 4000, 0.01) : si.smoo;
drv = hslider("drive", 0.6, 0, 1, 0.0001) : si.smoo;
g = 1 + drv*16;
sat(x) = (ma.tanh(g*x + 0.2*drv) - ma.tanh(0.2*drv)) / ma.tanh(g) ;
post = fi.lowpass(2, lpf) : fi.lowpass(2, lpf) : fi.dcblocker : fi.highpass(2, 28);
process = par(i, 2, sat : post);
"""
def rumble(events, n, p):
    sr = p['sr']; note = p.get('note', 29); size = float(p.get('size', 0.85))
    f0 = 440 * 2 ** (((note if note is not None else 29) - 69) / 12)
    L = int(0.32 * sr); t = np.arange(L) / sr
    f = f0 + f0 * 2.2 * np.exp(-t / 0.018)
    ph = 2 * np.pi * np.cumsum(f) / sr; ph -= ph[0]
    hit = np.tanh(2.2 * np.sin(ph) * np.exp(-t / 0.11)); hit = _fade(hit, sr, 30, 0.3)
    dry = np.zeros(n)
    for e in events: _place(dry, hit * e['vel'], e['t'])
    wet = _faust(REV % {'t60': 1.5 + size * 6.0}, np.stack([dry, dry]), sr)
    wet += 0.35 * dry                                           # the hits themselves push the cloud
    wet *= 0.7 / (np.sqrt((wet ** 2).mean()) * 3.0 + 1e-9)      # calibrated level into the drive
    o = _faust(DRIVE, wet, sr, {'lpf': _cur(p, 'lpf', 170, n), 'drive': _cur(p, 'drive', 0.6, n)})
    return _norm(o, 0.42)


# ---------- clap: 4 bandpassed noise bursts + crack, stereo spread, zita room ----------
ROOM = """import("stdfaust.lib");
W = %(wet)f; T = %(t60)f;
process = _,_ <: _,_, (re.zita_rev1_stereo(14, 250, 4500, T, T*0.8, 48000) : fi.highpass(2,350), fi.highpass(2,350)) : \\(a,b,c,d).(a + c*W, b + d*W);
"""
def clap(events, n, p):
    sr = p['sr']; tone = float(p.get('tone', 1300)); room = float(p.get('room', 0.35)); spread = float(p.get('spread', 0.6))
    def make(vel, acc, rng):
        L = int(0.32 * sr); t = np.arange(L) / sr
        offs = np.array([0, 0.0095, 0.0195, 0.031]) + rng.uniform(-0.0012, 0.0012, 4) * [0, 1, 1, 1]
        env = np.zeros(L)
        for k, o in enumerate(offs):
            tt = t - o; m = tt >= 0
            dec = 0.0045 if k < 3 else 0.085
            env[m] += np.exp(-tt[m] / dec) * (0.85 if k < 3 else 1.0) * (1 - np.exp(-tt[m] / 0.0004))
        ch = []
        for c in range(2):
            nz = rng.standard_normal(L)
            body = _filt(nz, 'band', [tone * 0.62, tone * 1.6], sr)
            crack = _filt(nz, 'band', [tone * 2.2, tone * 5.5], sr) * 0.45
            ch.append((body + crack) * env)
        mid = (ch[0] + ch[1]) / 2; side = (ch[0] - ch[1]) / 2
        s = np.stack([mid + spread * side, mid - spread * side])
        s = _filt(s, 'high', 300, sr)
        return _fade(s / np.abs(s).max() * vel ** 0.9, sr, 25)
    dry = _hits(events, n, sr, make, p['seed'], 4, 1.5, 0.05)
    o = _faust(ROOM % {'wet': room * 1.6, 't60': 0.5 + room * 2.0}, dry, sr)
    return _norm(o)


# ---------- hats: 808 six-square metal + noise, bandpassed/highpassed ----------
def _hat(sr, tone, decay, vel, acc, rng, metal_mix):
    d = decay * (0.55 + 0.45 * vel) * (1.15 if acc else 1.0)
    L = int((d * 5 + 0.01) * sr); t = np.arange(L) / sr
    m = _metal(L, sr, 330 * (0.97 + 0.06 * rng.random()), rng)
    bright = 0.7 + 0.3 * vel + (0.08 if acc else 0)               # harder = brighter
    m = _filt(m, 'band', [tone * 0.8 * bright, min(tone * 1.9 * bright, sr * 0.45)], sr, 2)
    ch = []
    for c in range(2):
        nz = rng.standard_normal(L)
        x = metal_mix * m / (np.abs(m).max() + 1e-9) + (1 - metal_mix) * nz / 3.0
        x = _filt(x, 'high', tone * (0.62 + 0.38 * vel), sr, 4)       # ghosts darker, softer
        if vel < 0.9: x = _filt(x, 'low', min(sr * 0.45, tone * (1.2 + 1.2 * vel)), sr, 2)
        env = np.exp(-t / d) * (1 - np.exp(-t / 0.0003))
        ch.append(x * env)
    s = np.stack([0.8 * ch[0] + 0.2 * ch[1], 0.8 * ch[1] + 0.2 * ch[0]])
    return _fade(s / (np.abs(s).max() + 1e-9) * vel ** 1.05, sr, 6)   # o = -7 dB: heard, quiet

def hatc(events, n, p):
    sr = p['sr']; tone = float(p.get('tone', 9000)); decay = float(p.get('decay', 0.045))
    return _norm(_hits(events, n, sr, lambda v, a, r: _hat(sr, tone, decay, v, a, r, 0.6), p['seed'], 4, 2.2, 0.06))

def hato(events, n, p):
    sr = p['sr']; tone = float(p.get('tone', 8000)); decay = float(p.get('decay', 0.22))
    return _norm(_hits(events, n, sr, lambda v, a, r: _hat(sr, tone, decay, v, a, r, 0.7), p['seed'], 4, 2.0, 0.05))


# ---------- ride: bell partials + ring-modulated metal wash ----------
BELL = np.array([0.105, 0.149, 0.2013, 0.2442, 0.3056, 0.4171])
def ride(events, n, p):
    sr = p['sr']; tone = float(p.get('tone', 5200)); decay = float(p.get('decay', 0.6))
    def make(vel, acc, rng):
        L = int((decay * 3.2) * sr); t = np.arange(L) / sr
        bell = np.zeros(L)
        for k, r in enumerate(BELL):
            f = tone * r * (1 + rng.uniform(-0.004, 0.004))
            bell += np.sin(2 * np.pi * f * t + rng.uniform(0, 6.28)) * np.exp(-t / (decay * (0.9 - 0.1 * k))) / (1 + 0.3 * k)
        a = _metal(L, sr, 470, rng); b = _metal(L, sr, 610, rng, RATIOS_808[::-1] * 0.93)
        wash = _filt(a * b + 0.5 * rng.standard_normal(L) * 0.3, 'band', [tone * 0.7, min(tone * 2.6, sr * 0.45)], sr)
        wash = wash / (np.abs(wash).max() + 1e-9) * (np.exp(-t / (decay * 0.45)) * 0.65 + 0.35 * np.exp(-t / 0.02))
        bell = _filt(bell, 'high', 400, sr); bell /= np.abs(bell).max() + 1e-9
        ping = np.exp(-t / 0.004) * _filt(rng.standard_normal(L), 'band', [tone, min(tone * 2.5, sr * 0.45)], sr) * 0.5
        mono = 0.55 * wash + 0.32 * bell + ping
        s = np.stack([mono, mono * 0.92 + 0.08 * np.roll(mono, 17)])
        return _fade(s * (1 - np.exp(-t / 0.0003)) / (np.abs(s).max() + 1e-9) * vel ** 1.2, sr, 40)
    return _norm(_hits(events, n, sr, make, p['seed'], 3))


# ---------- perc: FM + modal clang, driven, dotted-eighth ping-pong ----------
PING = """import("stdfaust.lib");
D = %(d)d; FB = %(fb)f; MIX = %(mix)f;
loop = fi.highpass(2, 320) : fi.lowpass(2, 2600);
A = \\(fl, fr, il, ir).(fr + (il + ir)*0.5, fl) : (de.delay(262144, D) : loop), (de.delay(262144, D) : loop);
wet = A ~ (*(FB), *(FB));
process = _,_ <: _,_, wet : \\(a,b,c,d).(a + c*MIX, b + d*MIX);
"""
def perc(events, n, p):
    sr = p['sr']; tune = float(p.get('tune', 380)); metal = float(p.get('metal', 0.6)); dmix = float(p.get('delay', 0.3))
    harm = np.array([1, 2, 3, 4, 5.0]); bar = np.array([1, 2.756, 5.404, 8.933, 13.34])
    ratios = harm + metal * (bar - harm)
    def make(vel, acc, rng):
        L = int(0.45 * sr); t = np.arange(L) / sr
        f1 = tune * (1 + rng.uniform(-0.02, 0.02))
        glide = 1 + 0.12 * np.exp(-t / 0.01)
        x = np.zeros(L)
        for k, r in enumerate(ratios):
            ph = 2 * np.pi * np.cumsum(f1 * r * glide) / sr
            x += np.sin(ph + rng.uniform(0, 0.3)) * np.exp(-t / (0.16 / (1 + 0.9 * k))) / (1 + 0.5 * k)
        mi = 2.5 * metal * (0.45 + 0.55 * vel) * np.exp(-t / 0.03)                          # FM clang on the attack
        ph = 2 * np.pi * np.cumsum(f1 * glide) / sr
        x += 0.7 * np.sin(ph + mi * np.sin(ph * 1.414)) * np.exp(-t / 0.07)
        x += 0.5 * vel * _filt(rng.standard_normal(L), 'band', [tune * 3, tune * 12], sr) * np.exp(-t / 0.003)
        if vel < 0.9: x = _filt(x, 'low', tune * (5 + 10 * vel), sr, 2)                 # ghosts duller
        x = np.tanh((1.2 + 1.3 * vel) * x / (np.abs(x).max() + 1e-9))
        x = _filt(x, 'high', 120, sr)
        x = _fade(x * (1 - np.exp(-t / 0.0004)), sr, 30)
        return x / (np.abs(x).max() + 1e-9) * vel ** 0.9
    dry = _hits(events, n, sr, make, p['seed'], 4, 3.0, 0.07)
    d = int(round(3 * p['step']))                                     # dotted eighth
    o = _faust(PING % {'d': d, 'fb': 0.52, 'mix': dmix * 2.2}, dry, sr)
    return _norm(o)


INSTRUMENTS = {'kick': kick, 'rumble': rumble, 'clap': clap, 'hatc': hatc, 'hato': hato, 'ride': ride, 'perc': perc}
