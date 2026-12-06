"""studio/inst/synths.py: the melodic instruments of the dark techno kit (render.py contract).
numpy draws the oscillators and envelopes sample-exact; Faust (DawDreamer) runs every filter, delay and
reverb, its control signals (cutoff, Q) fed in as extra audio channels so they move per sample.
  acid  TB-303: one band-limited saw (or square), diode ladder 24 dB, env/decay/accent/slide, drive, 3/16 ping-pong
  stab  dub-techno chord stab: detuned saws, plucked LP, ping-pong delay darkening each pass, big reverb
  pad   cold supersaw pad: 7 detuned saws a note, slow attack/release, 4-pole LP, chorus, long reverb
  lead  cold arp lead: pulse+saw pluck, 2-pole LP, 3/16 ping-pong, reverb
"""
import numpy as np
import dawdreamer as dd

# ---------------------------------------------------------------- helpers
def _faust(code, ins, n, sr):
    """Run Faust `code` over ins (channels, n): returns (2, n) float32."""
    eng = dd.RenderEngine(sr, 512)
    pl = eng.make_playback_processor('pl', np.ascontiguousarray(ins, dtype=np.float32))
    fx = eng.make_faust_processor('fx')
    fx.set_dsp_string('import("stdfaust.lib");\n' + code)
    if not fx.compile(): raise RuntimeError('faust compile failed')
    eng.load_graph([(pl, []), (fx, ['pl'])])
    eng.render((n + 1024) / sr)
    a = eng.get_audio()
    if a.shape[1] < n: a = np.pad(a, ((0, 0), (0, n - a.shape[1])))
    return np.nan_to_num(a[:2, :n]).astype(np.float32)

def _hz(note): return 440.0 * 2 ** ((note - 69) / 12.0)

def _blep(ph, dt):
    r = np.zeros_like(ph)
    m = ph < dt; x = ph[m] / dt[m]; r[m] = x + x - x * x - 1
    m = ph > 1 - dt; x = (ph[m] - 1) / dt[m]; r[m] = x * x + x + x + 1
    return r

def _saw_ph(ph, dt): return 2 * ph - 1 - _blep(ph, dt)

def _osc(freq, sr, phase0=0.0, kind='saw', pw=0.5):
    """Band-limited saw / pulse for a per-sample (or scalar) frequency."""
    freq = np.broadcast_to(np.asarray(freq, np.float64), np.shape(freq) or (1,))
    dt = np.clip(freq / sr, 1e-6, 0.45)
    ph = (phase0 + np.cumsum(dt)) % 1.0
    s = _saw_ph(ph, dt)
    if kind == 'saw': return s
    p2 = (ph + pw) % 1.0
    return 0.5 * (s - _saw_ph(p2, dt)) + (2 * pw - 1) * 0.0

def _chords(events):
    """Events sharing t form a chord: [(t, dur, vel, accent, [notes])]."""
    out = {}
    for e in events:
        if e.get('note') is None: continue
        c = out.setdefault(e['t'], [e['t'], e['dur'], e['vel'], e['accent'], []])
        c[1] = max(c[1], e['dur']); c[4].append(e['note'])
    return [out[k] for k in sorted(out)]

def _ctl(p, name, n, default):
    c = (p.get('curves') or {}).get(name)
    if c is not None: return np.asarray(c, np.float32)[:n]
    return np.full(n, float(p.get(name, default)), np.float32)

def _fade_env(L, a, r, hold):
    """attack a samples, sustain to hold, release r samples (raised-cosine edges, clickless)."""
    env = np.ones(L, np.float32); a = max(int(a), 16); r = max(int(r), 16)
    a = min(a, L); env[:a] = np.sin(np.linspace(0, np.pi / 2, a)) ** 2
    hold = min(max(int(hold), a), L)
    rl = L - hold
    if rl > 0:
        k = np.cos(np.linspace(0, np.pi / 2, rl)) ** 2
        env[hold:] = env[hold - 1] * k if hold > 0 else k
    return env

PINGPONG = '''
pp(d, fb, lp, hp) = loop ~ (_,_) : (_,_) with {
  loop(fbl, fbr, x) = (x + fbr*fb : fi.highpass(1,hp) : fi.lowpass(1,lp) : de.delay(262144, d)),
                      (fbl : de.delay(262144, d));
};
'''

# ---------------------------------------------------------------- mono voice control (acid, funk, lead)
def _mono(events, n, p, glide, gate_frac, vca_tau, att, rel, decay, acc_decay, acc_lvl=1.0, base_lvl=0.62):
    """A monosynth's control lanes: pitch (midi, glides into slid notes), amp (VCA), fenv (filter env,
    retriggered only by a chain head: a slide never retriggers), aenv (accent sweep, stacks), onset
    (seconds since the last pitch change, for vibrato)."""
    sr = p['sr']; step = p['step']
    ev = sorted([e for e in events if e.get('note') is not None], key=lambda e: e['t'])
    pitch = np.zeros(n, np.float64); amp = np.zeros(n, np.float32)
    fenv = np.zeros(n, np.float32); aenv = np.zeros(n, np.float32); onset = np.zeros(n, np.float32)
    if ev: pitch[:] = ev[0]['note']
    att, rel = int(att * sr), int(rel * sr)
    i = 0
    while i < len(ev):
        j = i
        while j + 1 < len(ev) and ev[j + 1]['slide'] and ev[j + 1]['t'] <= ev[j]['t'] + ev[j]['dur'] + 2: j += 1
        t0 = ev[i]['t']; last = ev[j]
        if t0 >= n: break
        gate_end = last['t'] + (last['dur'] - int((1 - gate_frac) * step) if last['dur'] > step * 1.5 else int(gate_frac * last['dur']))
        nxt = ev[j + 1]['t'] if j + 1 < len(ev) else n
        end = min(n, gate_end + rel, nxt + 96)
        L = end - t0; tt = np.arange(L) / sr
        vca = np.exp(-tt / vca_tau).astype(np.float32)
        a_ = max(1, min(att, L)); vca[:a_] *= np.sin(np.linspace(0, np.pi / 2, a_)) ** 2
        g = gate_end - t0
        if 0 < g < L: vca[g:] *= np.cos(np.linspace(0, np.pi / 2, L - g)) ** 2
        lvl = np.empty(L, np.float32)
        for k in range(i, j + 1):
            ta = ev[k]['t']; a = ta - t0; b = (ev[k + 1]['t'] - t0) if k < j else L
            lvl[a:b] = (acc_lvl if ev[k]['accent'] else base_lvl) * (0.9 + 0.1 * ev[k]['vel'])
            nb = min(n, (ev[k + 1]['t'] if k < j else nxt))
            seg = np.arange(max(0, nb - ta)) / sr
            if k == i: pitch[ta:nb] = ev[k]['note']
            else: pitch[ta:nb] = ev[k]['note'] + (ev[k - 1]['note'] - ev[k]['note']) * np.exp(-seg / (glide / 3))
            onset[ta:nb] = seg
            if ev[k]['accent']:
                Lk = min(n - ta, int(0.6 * sr)); s = np.arange(Lk) / sr
                aenv[ta:ta + Lk] += ((1 - np.exp(-s / 0.010)) * np.exp(-s / acc_decay)).astype(np.float32)
        lvl = np.convolve(np.pad(lvl, 32, mode='edge'), np.ones(64) / 64, 'same')[32:-32].astype(np.float32)
        amp[t0:end] = np.maximum(amp[t0:end], vca * lvl)
        fd = acc_decay * 2 if ev[i]['accent'] else decay
        Lf = min(n - t0, int(fd * 6 * sr) + 1, max(1, nxt - t0 + int(0.002 * sr))); s = np.arange(Lf) / sr
        fenv[t0:t0 + Lf] = np.exp(-s / (fd / 3)) * (1 - np.exp(-s / 0.002))
        i = j + 1
    return pitch, amp, fenv, aenv, onset

def _ladder_nf(cut): return ((np.log10(np.clip(cut, 30, 15000) / 2.0) - 1) / 3.0).astype(np.float32)

# ---------------------------------------------------------------- acid (TB-303)
def acid(events, n, p):
    sr = p['sr']; step = p['step']; rng = np.random.default_rng(p['seed'])
    reso = float(p.get('reso', 0.85)); envmod = float(p.get('envmod', 0.6))
    decay = float(p.get('decay', 0.25)); drive = float(p.get('drive', 0.7))
    wet = float(p.get('delay', 0.25)); wave = p.get('wave', 'saw')
    accamt = float(p.get('accent', 0.8)); hpf = float(p.get('hpf', 70)); glide = float(p.get('glide', 0.06))
    base = _ctl(p, 'cutoff', n, 700)
    # bounce: non-accent notes snap shut (0.6 x decay) and sit quieter; accents slam open and loud
    pitch, amp, fenv, aenv, _ = _mono(events, n, p, glide, 0.55, 1.6, 0.003, 0.008, decay * 0.6, 0.09, 1.0, 0.5)
    freq = 440.0 * 2 ** ((pitch - 69) / 12.0)
    osc = _osc(freq, sr, rng.random(), 'saw' if wave == 'saw' else 'pulse', 0.5).astype(np.float32)
    cut = base * 2 ** (envmod * 4.2 * fenv + accamt * 2.8 * aenv + 0.6 * envmod * aenv)
    q = 0.707 + 21.0 * reso ** 1.3
    dsec = 3 * step / sr
    code = PINGPONG + f'''
dg = {1 + drive * 9:.4f};
sat = *(dg) : ma.tanh : *(1/ma.tanh(dg)^0.5);
voice(x, nf, a) = x*0.55 : ve.diodeLadder(nf, {q:.4f}) : *(a) : fi.highpass(2, {hpf}) : sat : fi.lowpass(2, 9000) : fi.dcblocker;
process(x, nf, a) = voice(x, nf, a) <: _, _, pp(ba.sec2samp({dsec:.6f}), 0.42, 2600, 250) : (_,_,*({wet}),*({wet})) : ro.interleave(2,2) : +, + ;
'''
    out = _faust(code, np.stack([osc, _ladder_nf(cut), amp]), n, sr)
    return (out * float(p.get('level', 0.45))).astype(np.float32)

# ---------------------------------------------------------------- funk (rubber bass)
def funk(events, n, p):
    """Rubber bass: square+saw into a 24 dB ladder (moderate Q: squelch, not scream), fast filter env,
    short bouncy VCA so the rests stay dry, 40 ms slides, accents punch, light drive. Mono, no fx."""
    sr = p['sr']; rng = np.random.default_rng(p['seed'])
    envmod = float(p.get('envmod', 0.7)); decay = float(p.get('decay', 0.18)); drive = float(p.get('drive', 0.4))
    reso = float(p.get('reso', 0.45)); glide = float(p.get('glide', 0.04))
    base = _ctl(p, 'cutoff', n, 900)
    pitch, amp, fenv, aenv, _ = _mono(events, n, p, glide, 0.5, 0.16, 0.002, 0.012, decay, 0.07, 1.0, 0.68)
    freq = 440.0 * 2 ** ((pitch - 69) / 12.0)
    ph = rng.random()
    osc = (0.3 * _osc(freq, sr, ph, 'pulse', 0.5) + 0.7 * _osc(freq, sr, ph)).astype(np.float32)
    sub = np.sin(2 * np.pi * np.cumsum(freq / sr) + ph * 6.283).astype(np.float32)
    cut = base * 0.35 * 2 ** (envmod * 3.4 * fenv + 1.4 * aenv)
    q = 0.707 + 14.0 * reso ** 1.2
    dg = 1 + drive * 4
    code = f'''
voice(x, s, nf, a) = (x*0.5 : ve.diodeLadder(nf, {q:.4f})) + s*0.35 : *(a) : *({dg:.3f}) : ma.tanh : *({1 / np.tanh(dg) ** 0.6:.4f})
                   : fi.highpass(2, 32) : fi.lowpass(2, 2200) : fi.peak_eq(3, 800, 300) : fi.dcblocker;
process(x, s, nf, a) = voice(x, s, nf, a) <: _, _;
'''
    out = _faust(code, np.stack([osc, sub, _ladder_nf(cut), amp]), n, sr)
    return (out * float(p.get('level', 1.3))).astype(np.float32)

# ---------------------------------------------------------------- stab (dub chord)
def stab(events, n, p):
    sr = p['sr']; step = p['step']; rng = np.random.default_rng(p['seed'])
    cutoff = _ctl(p, 'cutoff', n, 1800)
    wet = float(p.get('delay', 0.4)); fb = float(p.get('feedback', 0.55)); room = float(p.get('room', 0.5))
    dec = float(p.get('decay', 0.16)); detune = float(p.get('detune', 0.12))
    sig = np.zeros(n, np.float32); fenv = np.zeros(n, np.float32)
    for t, dur, vel, acc, notes in _chords(events):
        if t >= n: continue
        hold = min(dur, int(dec * 2.2 * sr)); L = min(n - t, hold + int(0.03 * sr))
        tt = np.arange(L) / sr
        env = np.exp(-tt / dec).astype(np.float32) * _fade_env(L, 0.002 * sr, 0.03 * sr, hold)
        v = np.zeros(L)
        for nt in notes:
            for c in (-detune, 0.0, detune):
                v += _osc(np.full(L, _hz(nt) * 2 ** (c / 12)), sr, rng.random())
        sig[t:t + L] += (v * env * vel / (3 * len(notes)) ** 0.7).astype(np.float32)
        Lf = min(n - t, int(0.4 * sr)); s = np.arange(Lf) / sr
        fenv[t:t + Lf] = np.maximum(fenv[t:t + Lf], np.exp(-s / 0.045))
    cut = np.clip(cutoff * 2 ** (1.3 * fenv), 40, 16000).astype(np.float32)
    dsec = 3 * step / sr; t60 = 1.5 + room * 6
    code = PINGPONG + f'''
filt(x, c) = x : fi.resonlp(c, 1.4, 1) : *(1.8) : ma.tanh : fi.highpass(2, 140) : fi.peak_eq(2.5, 450, 400);
rev = re.zita_rev1_stereo(20, 250, 4500, {t60:.3f}, {t60 * 0.75:.3f}, 48000);
process(x, c) = filt(x, c) <: (_,_), (pp(ba.sec2samp({dsec:.6f}), {fb}, 1800, 260) : *({wet}), *({wet}))
              : ro.interleave(2,2) : +, + <: (_,_), (rev : *({room * 0.55:.3f}), *({room * 0.55:.3f})) : ro.interleave(2,2) : +, + : fi.dcblocker, fi.dcblocker;
'''
    out = _faust(code, np.stack([sig, cut]), n, sr)
    return (out * float(p.get('level', 0.26))).astype(np.float32)

# ---------------------------------------------------------------- pad (cold supersaw)
def pad(events, n, p):
    sr = p['sr']; rng = np.random.default_rng(p['seed'])
    cutoff = _ctl(p, 'cutoff', n, 900)
    detune = float(p.get('detune', 0.3)); att = float(p.get('attack', 2.5)); rel = float(p.get('release', 3.0))
    room = float(p.get('room', 0.8)); voices = int(p.get('voices', 7))
    # the saws are drawn at sr/4 (the 4-pole LP never opens past ~4 kHz) and resampled up: 4x faster
    from scipy.signal import resample_poly
    D = 4; sr0 = sr; sr = sr0 // D; n0 = n; n = n0 // D + 2; cutoff0 = cutoff
    L_, R_ = np.zeros(n, np.float32), np.zeros(n, np.float32)
    spread = np.linspace(-1, 1, voices) * detune * 0.55     # semitones: 0.3 -> +-17 cents at the edges
    # a tone held across a chord change (same pitch, starting where it ended) keeps sounding: no re-attack
    held = {}
    for e in sorted([e for e in events if e.get('note') is not None], key=lambda e: e['t']):
        h = held.setdefault(e['note'], [])
        if h and abs(h[-1][0] + h[-1][1] - e['t']) < 64: h[-1][1] = e['t'] + e['dur'] - h[-1][0]
        else: h.append([e['t'], e['dur'], e['vel']])
    nchord = max(1, max((len(c[4]) for c in _chords(events)), default=1))
    for nt, segs in sorted(held.items()):
        f0 = _hz(nt)
        for t, dur, vel in segs:
            t //= D; dur //= D
            if t >= n: continue
            L = min(n - t, dur + int(rel * sr))
            env = _fade_env(L, att * sr, rel * sr, dur); tl = (t + np.arange(L)) / sr
            for k, d in enumerate(spread):
                drift = 2 ** ((0.06 * detune) * np.sin(2 * np.pi * (0.05 + 0.06 * rng.random()) * tl + rng.random() * 6.28) / 12)
                v = _osc(f0 * 2 ** (d / 12) * drift, sr, rng.random()).astype(np.float32) * env
                pan = (k / max(voices - 1, 1)) if voices > 1 else 0.5
                g = vel / (voices * nchord) ** 0.6
                L_[t:t + L] += v * g * np.cos(pan * np.pi / 2); R_[t:t + L] += v * g * np.sin(pan * np.pi / 2)
    L_ = resample_poly(L_, D, 1)[:n0].astype(np.float32); R_ = resample_poly(R_, D, 1)[:n0].astype(np.float32)
    if len(L_) < n0: L_ = np.pad(L_, (0, n0 - len(L_))); R_ = np.pad(R_, (0, n0 - len(R_)))
    n = n0; sr = sr0; cutoff = cutoff0
    # breathing: two slow LFOs on the cutoff (8 and 13 s), so the pad opens and closes under the sweep
    tt = np.arange(n) / sr
    cutoff = cutoff * 2 ** (0.35 * np.sin(2 * np.pi * tt / 8.0) * float(p.get('breathe', 1.0)) + 0.15 * np.sin(2 * np.pi * tt / 13.0 + 1.0))
    t60 = 2.5 + room * 7
    code = f'''
filt(c) = ve.moog_vcf_2bn(0.25, c) : fi.highpass(2, 110);
cho(r, ph) = _ <: _, de.fdelay(4096, ma.SR*(0.012 + 0.004*os.oscp(r, ph))) :> *(0.6);
rev = re.zita_rev1_stereo(40, 200, 3500, {t60:.3f}, {t60 * 0.8:.3f}, 48000);
process(l, r, c) = (l : filt(c) : cho(0.23, 0)), (r : filt(c) : cho(0.31, 1.7))
     <: (_,_), (rev : *({room * 0.7:.3f}), *({room * 0.7:.3f})) : ro.interleave(2,2) : +, + : fi.dcblocker, fi.dcblocker;
'''
    out = _faust(code, np.stack([L_, R_, np.clip(cutoff, 40, 16000)]), n, sr)
    return (out * float(p.get('level', 0.75))).astype(np.float32)

# ---------------------------------------------------------------- lead (singing mono)
def lead(events, n, p):
    """Singing mono lead: saw + soft pulse a hair apart, soft attack, portamento into slid notes, vibrato
    that swells in after ~300 ms, warm 2-pole LP, a long 3/8 ping-pong and a hall."""
    sr = p['sr']; step = p['step']; rng = np.random.default_rng(p['seed'])
    cutoff = _ctl(p, 'cutoff', n, 2500)
    wet = float(p.get('delay', 0.375)); room = float(p.get('room', 0.6)); glide = float(p.get('glide', 0.12))
    vib = float(p.get('vibrato', 0.18))  # semitones
    pitch, amp, fenv, aenv, onset = _mono(events, n, p, glide, 0.85, 4.0, 0.035, 0.25, 0.5, 0.25, 1.0, 0.8)
    t = np.arange(n) / sr
    swell = np.clip((onset - 0.3) / 0.6, 0, 1) ** 2
    pm = pitch + vib * swell * np.sin(2 * np.pi * 5.2 * t) + 0.04 * np.sin(2 * np.pi * 0.31 * t)
    freq = 440.0 * 2 ** ((pm - 69) / 12.0)
    ph2 = rng.random()
    tri = 2 * np.abs(2 * ((np.cumsum(freq * 0.5 / sr) + ph2) % 1.0) - 1) - 1   # a soft sub-octave triangle: body, no buzz
    osc = (0.5 * _osc(freq * 1.003, sr, rng.random()) + 0.32 * _osc(freq * 0.997, sr, rng.random()) + 0.35 * tri).astype(np.float32) * amp
    cut = np.clip(cutoff * (0.4 + 0.25 * fenv + 0.2 * aenv + 0.08 * swell), 60, 6000).astype(np.float32)
    dsec = 6 * step / sr; t60 = 2.5 + room * 4
    code = PINGPONG + f'''
filt(x, c) = x : ve.moog_vcf_2bn(0.3, c) : fi.highpass(2, 180) : fi.lowpass(2, 3800) : fi.peak_eq(-3, 2500, 1200);
rev = re.zita_rev1_stereo(45, 250, 3500, {t60:.3f}, {t60 * 0.8:.3f}, 48000);
process(x, c) = filt(x, c) <: (_,_), (pp(ba.sec2samp({dsec:.6f}), 0.5, 2400, 350) : *({wet}), *({wet}))
              : ro.interleave(2,2) : +, + <: (_,_), (rev : *({room * 0.6:.3f}), *({room * 0.6:.3f})) : ro.interleave(2,2) : +, + : fi.dcblocker, fi.dcblocker;
'''
    out = _faust(code, np.stack([osc, cut]), n, sr)
    return (out * float(p.get('level', 0.6))).astype(np.float32)

INSTRUMENTS = {'acid': acid, 'funk': funk, 'stab': stab, 'pad': pad, 'lead': lead}
