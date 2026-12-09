import re
import numpy as np
from scipy import signal
import dawdreamer as dd

PEAK = 0.5

COMMON = dict(model='kick', tune=None, decay=None, tone=0.5, drive=0.0, click=0.5, pitch_env=1.0, pitch_time=0.03,
              sub=0.0, snappy=0.6, body2=1.62, bursts=4, spread_ms=10.0, bell=0.3, noise=0.3, ratio=1.41, index=3.0,
              sweep=1.0, stutter=6, stutter_ms=28.0, vel_curve=1.4, accent=0.3, accent_decay=1.15, humanize_ms=0.0,
              humanize_vel=0.0, pan_spread=0.0, room=0.0, room_size=0.4, room_tone=0.5, delay=None, delay_fb=0.4,
              delay_wet=0.0, lpf=20000.0, hpf=20.0, bitcrush=0.0, choke=False, pitch_by_note=False, variants=4, jingle=0.0,
              wood=0.0, air=0.0, stereo=0.0, ghost_bright=0.0, crest=0.0, metal=0.0, env2=0.0, pan_bias=0.0, lift=0.0)
MODEL_TUNE = dict(kick=50, snare=185, clap=0, rim=1700, tom=110, hat=205, cymbal=230, ride=260, crash=210, cowbell=540,
                  shaker=0, conga=200, bongo=420, clave=2500, woodblock=900, zap=110, laser=110, fm_perc=300, rumble=45,
                  noise_burst=0, glitch=420, drop=520)
MODEL_DECAY = dict(kick=0.45, snare=0.18, clap=0.12, rim=0.03, tom=0.35, hat=0.05, cymbal=1.2, ride=0.9, crash=1.8,
                   cowbell=0.22, shaker=0.06, conga=0.3, bongo=0.18, clave=0.05, woodblock=0.07, zap=0.22, laser=0.22,
                   fm_perc=0.25, rumble=0.25, noise_burst=0.15, glitch=0.2, drop=0.08)
HIT_KEYS = ('tune', 'decay', 'tone', 'drive', 'click', 'pitch_env', 'pitch_time', 'sub', 'snappy', 'body2', 'bursts',
            'spread_ms', 'bell', 'noise', 'ratio', 'index', 'sweep', 'stutter', 'stutter_ms', 'vel_curve', 'accent',
            'accent_decay', 'jingle')
STYLE_KEYS = ('wood', 'air', 'stereo', 'ghost_bright', 'crest', 'metal', 'env2')
FX_KEYS = ('lpf', 'hpf', 'bitcrush', 'room', 'room_size', 'delay_fb', 'delay_wet', 'drive')

PRESETS = {
    'clap_909':         dict(model='clap', bursts=4, spread_ms=10, tone=0.5, decay=0.11, room=0.25, room_size=0.3),
    'hat_909_closed':   dict(model='hat', tune=210, decay=0.065, tone=0.6, noise=0.55, drive=0.2, vel_curve=0.75, humanize_ms=2.0, humanize_vel=0.05,
                             pan_spread=0.45, variants=8, air=1.0, stereo=1.0, ghost_bright=1, crest=5.0, metal=1, lift=7.0),
    'hat_909_open':     dict(model='hat', tune=210, decay=0.32, tone=0.6, noise=0.5, choke=True, humanize_ms=2.0),
    'ride_jazz':        dict(model='ride', tune=250, decay=1.4, bell=0.55, tone=0.45, noise=0.2, humanize_ms=4.0, humanize_vel=0.08),
    'ride_techno':      dict(model='ride', tune=280, decay=0.7, bell=0.3, tone=0.7, noise=0.35, delay='1/8d', delay_wet=0.15, delay_fb=0.3),
    'crash':            dict(model='crash', tune=210, decay=2.2, bell=0.1, tone=0.6, noise=0.6, room=0.2, room_size=0.6),
    'rim_808':          dict(model='rim', tune=1700, decay=0.03, tone=0.6, drive=0.3),
    'conga_hi':         dict(model='conga', tune=330, decay=0.26, tone=0.55, humanize_ms=3.0, humanize_vel=0.06),
    'shaker':           dict(model='shaker', decay=0.065, tone=0.6, humanize_ms=4.0, humanize_vel=0.1, pan_spread=0.15),
    'perc_metal':       dict(model='fm_perc', tune=310, ratio=1.414, index=4.5, decay=0.22, drive=0.4, tone=0.6, delay='1/8d', delay_wet=0.25, delay_fb=0.45),
    'rumble_techno':    dict(model='rumble', tune=45, decay=0.25, pitch_env=3.0, room_size=0.85, drive=0.6, lpf=180),
    'zap':              dict(model='zap', tune=90, sweep=24, pitch_time=0.035, decay=0.2, tone=0.4, room=0.15, room_size=0.4),
    'bongo':            dict(model='bongo', tune=440, decay=0.16, tone=0.6, humanize_ms=2.5),
    'clave':            dict(model='clave', tune=2500, decay=0.05, tone=0.5, room=0.12, room_size=0.3),
    'woodblock':        dict(model='woodblock', tune=880, decay=0.07, tone=0.5),
    'noise_burst':      dict(model='noise_burst', tone=0.55, decay=0.18, room=0.2),
    'glitch':           dict(model='glitch', tune=420, stutter=7, stutter_ms=24, sweep=0.82, tone=0.6, bitcrush=0.4),
    'kick_psy_prog':     dict(model='kick', tune=49, decay=0.11, pitch_env=8.5, pitch_time=0.018, click=0.7, sub=0.1, drive=0.0, tone=0.6, lpf=9000),
    'kick_daft_compressed': dict(model='kick', tune=55, decay=0.36, pitch_env=3.8, pitch_time=0.018, click=0.6, drive=0.65, tone=0.5, bitcrush=0.08, lpf=7000),
    'snare_rim_ghost':   dict(model='rim', tune=2050, decay=0.03, tone=0.7, drive=0.0, vel_curve=0.9, room=0.07, room_size=0.15, humanize_ms=3.0, humanize_vel=0.12,
                             variants=8, pan_spread=0.4, wood=2, stereo=0.8, ghost_bright=1, crest=1.6),
    'hat_psy_open_shuffle': dict(model='hat', tune=225, decay=0.16, tone=0.72, noise=0.6, choke=True, humanize_ms=3.0, humanize_vel=0.08, pan_spread=0.2, variants=6),
    'hat_house_open':    dict(model='hat', tune=205, decay=0.24, tone=0.66, noise=0.6, drive=0.15, choke=True, humanize_ms=2.5, humanize_vel=0.06, room=0.12, room_size=0.3,
                             pan_spread=0.35, variants=8, air=0.9, stereo=1.0, ghost_bright=1, crest=4.0, metal=1, lift=5.0),
    'shaker_live':       dict(model='shaker', decay=0.11, tone=0.7, vel_curve=0.8, humanize_ms=7.0, humanize_vel=0.16, pan_spread=0.55, variants=8, room=0.12, room_size=0.3,
                             air=0.8, stereo=0.9, ghost_bright=1, crest=5.0, env2=1, lift=6.0),
    'conga_house_hi':    dict(model='conga', tune=345, decay=0.22, tone=0.6, humanize_ms=5.0, humanize_vel=0.12, pan_spread=0.2, pan_bias=0.45, room=0.15, room_size=0.3, variants=6, stereo=0.7),
    'conga_house_lo':    dict(model='conga', tune=215, decay=0.3, tone=0.5, humanize_ms=5.0, humanize_vel=0.12, pan_spread=0.2, pan_bias=-0.45, room=0.15, room_size=0.3, variants=6, stereo=0.7),
    'bongo_house':       dict(model='bongo', tune=470, decay=0.13, tone=0.65, humanize_ms=4.0, humanize_vel=0.12, pan_spread=0.2, pan_bias=0.6, room=0.12, room_size=0.3, variants=6, stereo=0.7),
    'perc_tribal_tom':   dict(model='tom', tune=130, decay=0.32, pitch_env=1.6, tone=0.45, humanize_ms=4.0, humanize_vel=0.1, room=0.22, room_size=0.45, pitch_by_note=True),
    'perc_bubble':       dict(model='drop', tune=520, sweep=1.8, pitch_time=0.022, decay=0.09, tone=0.5, pitch_by_note=True, delay='3/16', delay_wet=0.3, delay_fb=0.45, pan_spread=0.6, variants=8, lpf=9000, room=0.25, room_size=0.45),
    'perc_metal_psy':    dict(model='fm_perc', tune=420, ratio=2.76, index=3.2, decay=0.1, drive=0.2, tone=0.5, lpf=12000, room=0.15, room_size=0.4, delay='3/16', delay_wet=0.28, delay_fb=0.5, pan_spread=0.5, variants=6),
    'perc_woodblock_psy': dict(model='woodblock', tune=760, decay=0.06, tone=0.55, humanize_ms=3.0, humanize_vel=0.1, delay='1/8d', delay_wet=0.22, delay_fb=0.4, pan_spread=0.5),
    'fx_zap_psy':        dict(model='zap', tune=140, sweep=30, pitch_time=0.05, decay=0.28, tone=0.45, ratio=2.13, lpf=9000, delay='3/16', delay_wet=0.35, delay_fb=0.55, room=0.2, room_size=0.6),
    'perc_wood_knock':   dict(model='rim', tune=1050, decay=0.045, tone=0.35, drive=0.12, humanize_ms=4.0, humanize_vel=0.12, variants=6, pan_bias=-0.6),
    'perc_metal_clank':  dict(model='fm_perc', tune=320, ratio=2.76, index=2.6, decay=0.12, drive=0.1, tone=0.4, lpf=8000, room=0.22, room_size=0.35, delay='3/16', delay_wet=0.25, delay_fb=0.45, pan_bias=0.6, variants=6),
    'perc_bamboo':       dict(model='rim', tune=2300, decay=0.02, tone=0.6, humanize_ms=5.0, humanize_vel=0.15, variants=6, pan_spread=0.5),
    'kick_psy_tight':    dict(model='kick', tune=52, decay=0.14, pitch_env=6.5, pitch_time=0.007, click=0.9, drive=0.3, tone=0.65, lpf=11000),
    'hat_closed_soft':   dict(model='hat', tune=215, decay=0.03, tone=0.55, noise=0.8, vel_curve=1.6, humanize_ms=2.5, humanize_vel=0.08, pan_spread=0.15, variants=6),
    'perc_rimclick_dry': dict(model='rim', tune=1950, decay=0.018, tone=0.75, drive=0.0, humanize_ms=2.0, humanize_vel=0.08, variants=6, delay='3/16', delay_wet=0.32),
    'clap_snap_dry':     dict(model='clap', bursts=3, spread_ms=7, tone=0.68, decay=0.07, drive=0.1, humanize_ms=1.0, variants=6),
    'snare_dub':         dict(model='snare', tune=196, decay=0.12, snappy=0.45, tone=0.4, drive=0.0, humanize_ms=3.0, humanize_vel=0.12, room=0.08, room_size=0.2),
    'perc_shaker_egg':   dict(model='shaker', decay=0.045, tone=0.45, humanize_ms=5.0, humanize_vel=0.15, pan_spread=0.25, variants=8),
}

def _filt(x, kind, f, sr, order=2):
    f = np.clip(np.atleast_1d(np.asarray(f, float)), 15, sr * 0.45)
    return signal.sosfilt(signal.butter(order, f if len(f) > 1 else f[0], kind, fs=sr, output='sos'), x, axis=-1)

def _fade(x, sr, out_ms=5.0, in_ms=0.15):
    L = x.shape[-1]; k = min(int(out_ms * 1e-3 * sr), L // 2)
    if k > 1: x[..., -k:] *= 0.5 + 0.5 * np.cos(np.linspace(0, np.pi, k))
    k = min(int(in_ms * 1e-3 * sr), L // 2)
    if k > 1: x[..., :k] *= 0.5 - 0.5 * np.cos(np.linspace(0, np.pi, k))
    return x

def _nm(x):
    return x / (np.abs(x).max() + 1e-9)

def _ph(f, sr):
    ph = 2 * np.pi * np.cumsum(f) / sr
    return ph - ph[0]

def _tb(L, sr): return np.arange(L) / sr

RATIOS_808 = np.array([1.0, 1.4827, 1.8003, 2.5460, 2.6303, 3.8968])
BELL = np.array([1.0, 1.42, 1.92, 2.33, 2.91, 3.97])
MEMBRANE = np.array([1.0, 1.594, 2.136, 2.296, 2.653]); MEM_A = np.array([1.0, 0.38, 0.22, 0.14, 0.08])

def _metal(L, sr, base, rng, ratios=RATIOS_808):
    t = _tb(L, sr); s = np.zeros(L)
    for r in ratios: s += np.sign(np.sin(2 * np.pi * base * r * t + rng.uniform(0, 2 * np.pi)))
    return s / len(ratios)

def _hz(note): return 440.0 * 2 ** ((note - 69) / 12.0)

def _res(x, f, tau, sr):
    f = min(float(f), sr * 0.45); r = np.exp(-1.0 / (max(float(tau), 1e-4) * sr)); w = 2 * np.pi * f / sr
    return signal.lfilter([1 - r], [1, -2 * r * np.cos(w), r * r], x)

def _modes(exc, freqs, taus, amps, sr):
    return sum(a * _nm(_res(exc, f, tau, sr)) for f, tau, a in zip(freqs, taus, amps))

def _svf_sweep(exc, f, q, sr):
    g = 2 * np.sin(np.pi * np.clip(f, 20, 6000) / sr); dm = 1.0 / max(q, 0.5)
    lp = bp = 0.0; out = np.empty(len(exc)); e = exc.tolist(); gg = g.tolist()
    for i in range(len(e)):
        hp = e[i] - lp - dm * bp; bp += gg[i] * hp; lp += gg[i] * bp; out[i] = bp
    return out

def v_kick(h, vel, acc, rng, sr):
    d = h['decay'] * (0.6 + 0.4 * vel); tune = h['tune']; tone = h['tone']
    pe = max(h['pitch_env'], 1.0); pt = max(h['pitch_time'], 0.003)
    L = int((d * 1.5 + h['sub'] * d * 1.4 + 0.05) * sr); t = _tb(L, sr)
    f = tune * pe ** np.exp(-t / pt) + tune * 2.5 * h['click'] * np.exp(-t / 0.0012)
    env = np.exp(-2.3 * (t / d) ** 2.6) + h['sub'] * 0.6 * np.exp(-t / (d * 0.8)) * (1 - np.exp(-t / 0.04))
    body = np.tanh(1.8 * np.sin(_ph(f, sr)) * env) / np.tanh(1.8)
    nz = rng.standard_normal(L)
    snap = _filt(nz, 'band', [1500 + 2500 * tone, min(sr * 0.45, 7000 + 7000 * tone)], sr) * np.exp(-t / 0.0018)
    knock = _filt(nz, 'band', [160, 1200], sr) * np.exp(-t / 0.005)
    k = h['click'] * (1.0 if acc else 0.8)
    x = body + k * (0.3 * _nm(snap) + 0.22 * _nm(knock))
    x = np.tanh(1.3 * x) / np.tanh(1.3)
    return _filt(x, 'low', min(sr * 0.45, 3000 + tone * 12000), sr)

def v_snare(h, vel, acc, rng, sr):
    d = h['decay']; tune = h['tune'] * rng.uniform(0.99, 1.01); sn = h['snappy']; tone = h['tone'] * (0.6 + 0.4 * vel)
    L = int((d * 4 + 0.05) * sr); t = _tb(L, sr); drop = 1 + 0.22 * np.exp(-t / 0.007)
    body = np.sin(_ph(tune * drop, sr)) * np.exp(-t / (d * 0.55)) + 0.6 * np.sin(_ph(tune * h['body2'] * drop, sr)) * np.exp(-t / (d * 0.35))
    nd = d * (0.55 + 0.9 * sn)
    out = []
    for c in range(2):
        nz = rng.standard_normal(L)
        wires = _filt(nz, 'band', [900 + 2600 * tone, min(sr * 0.45, 5500 + 9000 * tone)], sr) + 0.25 * _filt(nz, 'high', 9000, sr)
        out.append((1 - 0.55 * sn) * _nm(body) + sn * 1.1 * _nm(wires) * np.exp(-t / nd) * (0.6 + 0.4 * np.exp(-t / 0.01)))
    return np.stack(out)

def v_clap(h, vel, acc, rng, sr):
    nb = max(1, int(round(h['bursts']))); sp = h['spread_ms'] * 1e-3; fc = 650 * 2 ** (h['tone'] * 2.2); tail = h['decay']
    L = int((tail * 5 + nb * sp + 0.05) * sr); t = _tb(L, sr)
    ch = []
    for c in range(2):
        offs = np.arange(nb) * sp + np.r_[0, rng.uniform(-0.15, 0.15, nb - 1) * sp]
        env = np.zeros(L)
        for o in offs[:-1]:
            tt = t - o; m = tt >= 0
            env[m] += 0.85 * rng.uniform(0.75, 1.1) * np.exp(-tt[m] / 0.0035) * (1 - np.exp(-tt[m] / 0.0003))
        o = offs[-1]; tt = t - o; m = tt >= 0
        env[m] += np.exp(-tt[m] / tail) * (1 - np.exp(-tt[m] / 0.0004))
        for j in range(36):
            oj = rng.uniform(0.0015, 0.03 + tail * 0.35); tj = t - o - oj; mj = tj >= 0
            env[mj] += 0.3 * np.exp(-oj / (tail * 0.9)) * rng.uniform(0.3, 1.0) * np.exp(-tj[mj] / 0.0025)
        nz = rng.standard_normal(L)
        x = _filt(nz, 'band', [fc * 0.6, fc * 1.7], sr) + 0.55 * _filt(nz, 'band', [fc * 2.1, min(sr * 0.45, fc * 6.5)], sr) \
            + 0.15 * _filt(nz, 'high', 9500, sr)
        ch.append(x * env)
    return _filt(np.stack(ch), 'high', 300, sr)

def _rim_wood(h, vel, acc, rng, sr):
    d = h['decay']; f = h['tune'] * rng.uniform(0.96, 1.04); L = int((d * 4 + 0.03) * sr); t = _tb(L, sr)
    tone = h['tone']; st = float(h.get('stereo', 0) or 0); top = sr * 0.45
    exc = rng.standard_normal(L) * np.exp(-t / 0.0018) * (1 - np.exp(-t / 0.00008))
    fr = f * np.array([0.42, 1.0, 1.83, 2.94, 4.1]) * rng.uniform(0.95, 1.05, 5)
    body = _modes(exc, fr, d * np.array([0.22, 0.3, 0.2, 0.13, 0.09]), (0.35, 1.0, 0.7, 0.5, 0.3), sr)
    body = _nm(_filt(body, 'band', [f * 0.35, min(top, f * 6)], sr)) * np.exp(-t / (d * 0.6))
    shared = rng.standard_normal(L); ch = []
    for c in range(2):
        nz = (1 - st) * shared + st * rng.standard_normal(L)
        crack = _filt(nz, 'band', [1800, min(top, 9000 + 6000 * tone)], sr) * np.exp(-t / 0.0011) * (1 - np.exp(-t / 0.00006))
        tick = _filt(nz, 'high', min(top * 0.9, 6000 + 5000 * tone), sr) * np.exp(-t / 0.0005)
        snap = _filt(nz, 'band', [f * 1.2, min(top, f * 5)], sr) * np.exp(-t / (d * 0.18))
        ch.append(0.8 * _nm(crack) + (0.35 + 0.4 * tone) * _nm(tick) + 0.55 * np.tanh(1.2 * body) + 0.3 * _nm(snap))
    return _filt(np.stack(ch), 'high', 420, sr)

def _rim_clave(h, vel, acc, rng, sr):
    f = h['tune'] * rng.uniform(0.9, 1.1); L = int(0.05 * sr); t = _tb(L, sr); top = sr * 0.45
    st = float(h.get('stereo', 0) or 0); tau = 0.0045 + 0.0025 * min(1.0, h['decay'] / 0.03) * rng.uniform(0.8, 1.2)
    exc = rng.standard_normal(L) * np.exp(-t / 0.0006)
    body = _modes(exc, (f, f * rng.uniform(1.45, 1.6), f * 2.7), (tau, tau * 0.6, tau * 0.35), (1.0, 0.45, 0.2), sr)
    body = _nm(body) * np.exp(-t / (tau * 1.4))
    shared = rng.standard_normal(L); ch = []
    for c in range(2):
        nz = (1 - st) * shared + st * rng.standard_normal(L)
        crack = _filt(nz, 'high', 2500, sr) * np.exp(-t / 0.0004)
        grain = _filt(nz, 'band', [f * 0.8, min(top, f * 3.5)], sr) * np.exp(-t / 0.003)
        ch.append(0.9 * _nm(crack) * (0.7 + 0.3 * h['tone']) + 0.85 * body + 0.22 * _nm(grain))
    return _filt(np.stack(ch), 'high', 900, sr)

def v_rim(h, vel, acc, rng, sr):
    if h.get('wood', 0) >= 2: return _rim_clave(h, vel, acc, rng, sr)
    if h.get('wood'): return _rim_wood(h, vel, acc, rng, sr)
    d = h['decay']; f = h['tune'] * rng.uniform(0.98, 1.02); L = int((d * 7 + 0.02) * sr); t = _tb(L, sr)
    exc = rng.standard_normal(L) * np.exp(-t / 0.0006); exc[0] += 3
    fr = f * np.array([0.268, 1.0, 1.57, 2.31]) * rng.uniform(0.97, 1.03, 4)
    shell = _modes(exc, fr, d * np.array([0.5, 0.42, 0.3, 0.22]), (0.5, 1.0, 0.6, 0.45), sr)
    nz = rng.standard_normal(L)
    crack = _filt(nz, 'band', [f * 0.8, min(sr * 0.45, f * 4.5)], sr) * np.exp(-t / (d * 0.35))
    click = _filt(nz, 'high', 3000 + 5000 * h['tone'], sr) * np.exp(-t / 0.0012)
    x = 0.55 * np.tanh(1.6 * _nm(shell)) + 0.7 * _nm(crack) + 0.55 * (0.4 + h['tone']) * _nm(click)
    return _filt(x, 'high', 250, sr)

def v_tom(h, vel, acc, rng, sr):
    d = h['decay']; L = int((d * 4 + 0.05) * sr); t = _tb(L, sr); f = h['tune'] * rng.uniform(0.99, 1.01)
    drop = 1 + (max(h['pitch_env'], 1.0) - 1) * np.exp(-t / 0.07)
    x = np.sin(_ph(f * drop, sr)) * np.exp(-t / d) + 0.3 * np.sin(_ph(f * 1.594 * drop, sr)) * np.exp(-t / (d * 0.4)) \
        + 0.15 * np.sin(_ph(f * 2.136 * drop, sr) + 1.0) * np.exp(-t / (d * 0.25))
    exc = rng.standard_normal(L) * np.exp(-t / 0.004)
    skin = _modes(exc, f * MEMBRANE[:3], (d * 0.4, d * 0.25, d * 0.15), (1, 0.6, 0.4), sr)
    nz = _filt(rng.standard_normal(L), 'band', [f * 3, min(sr * 0.45, f * 3 + 4000 * h['tone'] + 500)], sr) * np.exp(-t / 0.01)
    return np.tanh(1.3 * (x + 0.25 * _nm(skin) + 0.45 * h['tone'] * _nm(nz)))

def _hp_tone(tone): return 3000 * 2 ** (tone * 1.75)
HAT_BANDS = np.array([1.0, 1.34, 1.79, 2.41, 3.2])

HAT_SQ = np.array([1.0, 1.304, 1.466, 1.787, 1.932, 2.536])

def _hat_metal(h, vel, acc, rng, sr):
    d = h['decay'] * (0.6 + 0.4 * vel) * rng.uniform(0.88, 1.12); L = int((d * 5 + 0.02) * sr); t = _tb(L, sr)
    top = sr * 0.45; base = h['tune'] * 2.0 * rng.uniform(0.98, 1.02); nw = float(np.clip(h['noise'], 0, 1))
    lo = 3400 + 900 * h['tone']; pk = 6800 * rng.uniform(0.95, 1.05); ch = []
    for c in range(2):
        sq = np.zeros(L)
        for r in HAT_SQ: sq += np.sign(np.sin(2 * np.pi * base * r * rng.uniform(0.997, 1.003) * t + rng.uniform(0, 6.28)))
        nz = rng.standard_normal(L)
        src = (1 - 0.5 * nw) * _nm(sq) + (0.4 + 0.6 * nw) * nz / 3
        body = _filt(_filt(src, 'high', lo, sr, 4), 'low', min(top, 12500.0), sr, 2)
        shim = _filt(src, 'band', [pk / 1.25, pk * 1.25], sr)
        fizz = _filt(nz, 'band', [8500, min(top, 11500.0)], sr)
        x = _nm(body) + 0.6 * _nm(shim) + 0.9 * float(h.get('air', 0) or 0) * _nm(fizz)
        if d > 0.12: env = 0.55 * np.exp(-t / (d * 0.25)) + 0.45 * np.exp(-t / d)
        else: env = 0.75 * np.exp(-t / d) + 0.25 * np.exp(-t / 0.002)
        ch.append(x * env * (1 - np.exp(-t / 0.0002)))
    return np.stack(ch)

def v_hat(h, vel, acc, rng, sr):
    if h.get('metal'): return _hat_metal(h, vel, acc, rng, sr)
    d = h['decay'] * (0.6 + 0.4 * vel); L = int((d * 5 + 0.015) * sr); t = _tb(L, sr)
    top = min(sr * 0.45, 16500.0); hp = _hp_tone(h['tone']) * (0.78 + 0.22 * vel); nw = float(np.clip(h['noise'], 0, 1))
    metal = _nm(_filt(_filt(_metal(L, sr, h['tune'] * (0.985 + 0.03 * rng.random()), rng), 'high', hp, sr, 4), 'low', top, sr))
    ch = []
    for c in range(2):
        nz = rng.standard_normal(L); bands = np.zeros(L)
        for k, r in enumerate(HAT_BANDS):
            fc = hp * 1.05 * r * rng.uniform(0.94, 1.06)
            if fc * 1.12 >= top: break
            bands += _filt(nz, 'band', [fc / 1.12, fc * 1.12], sr) * 0.9 ** k
        air = _filt(nz, 'high', min(top * 0.8, max(hp * 1.7, 8000)), sr)
        sheen = _filt(nz, 'band', [hp, top], sr)
        ar = float(h.get('air', 0) or 0)
        if ar:
            fizz = _filt(nz, 'band', [max(hp * 2.2, 9500), min(sr * 0.45, 19000.0)], sr)
            x = 0.45 * _nm(bands) + (0.45 + 0.3 * ar) * _nm(air) + 0.5 * _nm(sheen) + 0.6 * ar * _nm(fizz) + (1 - nw) * 0.5 * metal
            dv = d * rng.uniform(0.85, 1.15)
            env = (0.8 * np.exp(-t / dv) + 0.25 * ar * np.exp(-t / (dv * 2.5)) + 0.35 * (1 - 0.6 * ar) * np.exp(-t / 0.0025)) * (1 - np.exp(-t / 0.00025))
        else:
            x = 0.5 * _nm(bands) + 0.45 * _nm(air) + 0.5 * _nm(sheen) + (1 - nw) * 0.5 * metal
            dv = d * rng.uniform(0.9, 1.1)
            env = (0.8 * np.exp(-t / dv) + 0.35 * np.exp(-t / 0.0025)) * (1 - np.exp(-t / 0.00025))
        ch.append(_filt(x, 'high', hp * 0.85, sr, 4) * env)
    st = float(h.get('stereo', 0) or 0)
    if st: return np.stack(ch)
    return np.stack([0.9 * ch[0] + 0.1 * ch[1], 0.9 * ch[1] + 0.1 * ch[0]])

def _cym(h, vel, acc, rng, sr, ping, swell):
    d = h['decay'] * (0.7 + 0.3 * vel); L = int((d * 3 + 0.05) * sr); t = _tb(L, sr); f = h['tune']
    a = _metal(L, sr, f * 1.9, rng); b = _metal(L, sr, f * 2.6, rng, RATIOS_808[::-1] * 0.93)
    hp = _hp_tone(h['tone']) * 0.8
    out = []
    for c in range(2):
        wash = _filt(a * b * (1 - h['noise']) + h['noise'] * rng.standard_normal(L) * 0.5, 'high', hp, sr, 2)
        wash = _filt(wash, 'low', min(sr * 0.45, hp * 4), sr)
        wenv = np.exp(-t / d) * (1 - np.exp(-t / swell)) if swell else np.exp(-t / d) * 0.75 + 0.25 * np.exp(-t / 0.03)
        out.append(_nm(wash) * wenv)
    bell = np.zeros(L)
    for k, r in enumerate(BELL):
        bell += np.sin(2 * np.pi * f * 4.1 * r * t * (1 + rng.uniform(-0.003, 0.003)) + rng.uniform(0, 6.28)) * np.exp(-t / (d * (0.7 - 0.08 * k))) / (1 + 0.4 * k)
    bell = _nm(bell) * h['bell']
    pg = ping * _nm(_filt(rng.standard_normal(L), 'band', [hp, min(hp * 2.5, sr * 0.45)], sr)) * np.exp(-t / 0.004)
    return np.stack([o + bell * (1 - 0.1 * c) + pg for c, o in enumerate(out)])

def v_cymbal(h, vel, acc, rng, sr): return _cym(h, vel, acc, rng, sr, 0.25, 0)
def v_ride(h, vel, acc, rng, sr): return _cym(h, vel, acc, rng, sr, 0.5, 0)
def v_crash(h, vel, acc, rng, sr): return _cym(h, vel, acc, rng, sr, 0.15, 0.006)

def v_cowbell(h, vel, acc, rng, sr):
    d = h['decay']; L = int((d * 5 + 0.03) * sr); t = _tb(L, sr); f = h['tune']
    sq = np.sign(np.sin(2 * np.pi * f * t)) + 0.8 * np.sign(np.sin(2 * np.pi * f * 1.4815 * t + 1.0))
    x = _filt(sq, 'band', [f * 0.9, f * (3.0 + 3 * h['tone'])], sr, 2)
    return x * (0.55 * np.exp(-t / 0.012) + 0.45 * np.exp(-t / d))

def v_shaker(h, vel, acc, rng, sr):
    d = h['decay']; tone = h['tone']; jing = float(h.get('jingle', 0) or 0)
    L = int((d * 5 + 0.04) * sr); t = _tb(L, sr); top = min(sr * 0.45, 16000.0)
    shape = (1 - np.exp(-t / (0.004 + 0.008 * (1 - vel)))) * np.exp(-t / d)
    lo = 2800 + 4200 * tone * (0.65 + 0.35 * vel)
    if h.get('env2'):
        d = d * rng.uniform(0.85, 1.15); a1 = rng.uniform(0.006, 0.014) * (1.3 - 0.4 * vel); t2 = a1 + rng.uniform(0.004, 0.009)
        rise = np.clip(t / a1, 0, 1) ** 2 * np.exp(-np.maximum(t - a1, 0) / 0.012) * 0.5
        hit = (t >= t2) * np.exp(-np.maximum(t - t2, 0) / d)
        shape = rise + hit; lo = 3200 * rng.uniform(0.92, 1.08) * (0.85 + 0.25 * vel); top = min(sr * 0.45, 11500.0)
    gk = np.exp(-1 / (0.0004 * sr)); ch = []
    for c in range(2):
        imp = (rng.random(L) < rng.uniform(2500, 4500) / sr) * rng.uniform(0.3, 1.0, L) * np.sign(rng.standard_normal(L))
        grains = signal.lfilter([1], [1, -gk], imp)
        nz = _nm(grains) + 0.25 * rng.standard_normal(L) / 3
        x = _nm(_filt(nz, 'band', [lo, min(top, lo * 2.6)], sr)) + 0.7 * _nm(_filt(nz, 'high', min(top * 0.85, lo * 2.2), sr))
        ar = float(h.get('air', 0) or 0)
        if ar: x = x + ar * 0.8 * _nm(_filt(nz, 'band', [max(lo * 1.6, 9000), min(sr * 0.45, 19000.0)], sr))
        x = x * shape
        if jing > 0:
            js = np.zeros(L)
            for f0 in (5300, 6800, 8400, 10500, 12600):
                f = min(f0 * rng.uniform(0.96, 1.04), top); tau = rng.uniform(0.03, 0.08) * (0.6 + 0.4 * vel) * (d / 0.05) ** 0.5
                for o, a in ((0.0, 1.0), (rng.uniform(0.003, 0.008), 0.6)):
                    tt = t - o; m = tt >= 0
                    js[m] += a * np.sin(2 * np.pi * f * tt[m] + rng.uniform(0, 6.28)) * np.exp(-tt[m] / tau)
            x = x + jing * 1.1 * _nm(js) * (1 - np.exp(-t / 0.0005))
        ch.append(x)
    return np.stack(ch)

def _membrane(h, vel, acc, rng, sr, slap):
    d = h['decay'] * (1.0 if vel >= 0.7 else 0.55); f = h['tune'] * rng.uniform(0.99, 1.01); tone = h['tone']
    L = int((d * 3.5 + 0.04) * sr); t = _tb(L, sr)
    bend = 1 + (0.05 + 0.06 * vel) * np.exp(-t / 0.015)
    x = np.zeros(L)
    for k, (r, a) in enumerate(zip(MEMBRANE, MEM_A)):
        x += a * np.sin(_ph(f * r * rng.uniform(0.985, 1.015) * bend, sr) + rng.uniform(0, 6.28)) * np.exp(-t / (d / (1 + 0.9 * k)))
    exc = rng.standard_normal(L) * np.exp(-t / 0.004)
    skin = _modes(exc, f * MEMBRANE[:3], (d * 0.5, d * 0.3, d * 0.2), (1, 0.55, 0.35), sr)
    s = slap * (0.5 + 0.5 * tone) * (1.3 if acc else 1.0) * (0.5 + 0.5 * vel)
    out = []
    for c in range(2):
        sl = _filt(rng.standard_normal(L), 'band', [1100 + 600 * tone, min(sr * 0.45, 4000 + 7000 * tone)], sr) * np.exp(-t / (0.004 + 0.006 * slap))
        st = float(h.get('stereo', 0) or 0)
        if st:
            sk = _modes(rng.standard_normal(L) * np.exp(-t / 0.004), f * MEMBRANE[:3] * rng.uniform(0.98, 1.02, 3), (d * 0.5, d * 0.3, d * 0.2), (1, 0.55, 0.35), sr)
            k = int(c * st * 0.0006 * sr)
            if k: sl = np.concatenate([np.zeros(k), sl[:-k]])
            air = _filt(rng.standard_normal(L), 'high', 6000, sr) * np.exp(-t / 0.006)
            out.append(np.tanh(1.1 * (_nm(x) + 0.3 * _nm((1 - st) * skin + st * sk) + s * _nm(sl) + 0.25 * st * s * _nm(air))))
        else:
            out.append(np.tanh(1.1 * (_nm(x) + 0.3 * _nm(skin) + s * _nm(sl))))
    return np.stack(out)

def v_conga(h, vel, acc, rng, sr): return _membrane(h, vel, acc, rng, sr, 0.55)
def v_bongo(h, vel, acc, rng, sr): return _membrane(h, vel, acc, rng, sr, 0.75)

def v_clave(h, vel, acc, rng, sr):
    d = h['decay']; f = h['tune'] * rng.uniform(0.99, 1.01); L = int((d * 6 + 0.01) * sr); t = _tb(L, sr)
    exc = rng.standard_normal(L) * np.exp(-t / 0.0004); exc[0] += 3
    return _modes(exc, (f, f * 2.76, f * 4.4), (d, d * 0.3, d * 0.15), (1.0, 0.12 + 0.2 * h['tone'], 0.05 * h['tone']), sr)

def v_woodblock(h, vel, acc, rng, sr):
    d = h['decay']; f = h['tune'] * rng.uniform(0.985, 1.015); L = int((d * 6 + 0.01) * sr); t = _tb(L, sr)
    exc = rng.standard_normal(L) * np.exp(-t / 0.0008); exc[0] += 2
    x = _modes(exc, (f, f * 2.57, f * 4.18), (d, d * 0.4, d * 0.2), (1.0, 0.4, 0.15), sr)
    return x + 0.3 * h['tone'] * _filt(rng.standard_normal(L), 'band', [f * 2, min(sr * 0.45, f * 9)], sr) * np.exp(-t / 0.0015)

def v_zap(h, vel, acc, rng, sr):
    d = h['decay']; L = int((d * 4 + 0.03) * sr); t = _tb(L, sr)
    f = h['tune'] * max(h['sweep'], 1.0001) ** np.exp(-t / max(h['pitch_time'], 0.002))
    I = (1.2 + 3.0 * h['tone']) * (1.2 if acc else 1.0) * np.exp(-t / (d * 0.35)); out = []
    for c in range(2):
        ph = _ph(f * (1 + (c - 0.5) * 0.008), sr)
        out.append(np.sin(ph + I * np.sin(ph * h['ratio'] + 0.7 * c)) * np.exp(-t / d))
    return np.stack(out)

def v_drop(h, vel, acc, rng, sr):
    d = h['decay']; L = int((d * 5 + 0.03) * sr); t = _tb(L, sr)
    f0 = h['tune'] * rng.uniform(0.97, 1.03); rise = max(h['sweep'], 1.0)
    f = f0 * rise ** (1 - np.exp(-t / max(h['pitch_time'], 0.003)))
    q = float(np.clip(np.pi * f0 * d * 0.7 * (1.2 - 0.6 * h['tone']), 6, 220)); out = []
    for c in range(2):
        exc = np.zeros(L); k = max(2, int(0.0008 * sr)); exc[:k] = rng.standard_normal(k); exc[0] += 1.5
        bp = _svf_sweep(exc, f * (1 + (c - 0.5) * 0.012), q, sr)
        plop = _filt(rng.standard_normal(L), 'band', [f0 * 1.5, min(sr * 0.45, f0 * 6)], sr) * np.exp(-t / 0.002)
        out.append((_nm(bp) + 0.12 * h['tone'] * _nm(plop)) * np.exp(-t / d))
    return np.stack(out)

def v_fm_perc(h, vel, acc, rng, sr):
    d = h['decay']; L = int((d * 5 + 0.03) * sr); t = _tb(L, sr); f = h['tune'] * rng.uniform(0.99, 1.01)
    idx = h['index'] * (0.5 + 0.5 * vel) * (1.25 if acc else 1) * np.exp(-t / (d * 0.3))
    bend = 1 + 0.06 * np.exp(-t / 0.006); out = []
    for c in range(2):
        ph = _ph(f * bend * (1 + (c - 0.5) * 0.005), sr)
        m = np.sin(ph * h['ratio'] + 0.6 * np.sin(ph * h['ratio'] * 2.03))
        x = np.sin(ph + idx * m) * np.exp(-t / d) + 0.3 * np.sin(ph * 2.76 + 0.5 * idx * m) * np.exp(-t / (d * 0.45))
        x += 0.35 * h['tone'] * _filt(rng.standard_normal(L), 'band', [f * 3, min(sr * 0.45, f * 24)], sr) * np.exp(-t / 0.002)
        out.append(x)
    return _filt(np.stack(out), 'high', 90, sr)

def v_rumble(h, vel, acc, rng, sr):
    L = int((h['decay'] * 2 + 0.1) * sr); t = _tb(L, sr); f = h['tune']
    ph = _ph(f * (1 + (h['pitch_env'] - 1) * np.exp(-t / 0.018)), sr)
    return np.tanh(2.2 * np.sin(ph) * np.exp(-t / (h['decay'] * 0.45)))

def v_noise_burst(h, vel, acc, rng, sr):
    d = h['decay']; L = int((d * 5 + 0.02) * sr); t = _tb(L, sr); fc = 150 * 2 ** (h['tone'] * 6.3)
    return np.stack([_filt(rng.standard_normal(L), 'band', [fc * 0.6, min(sr * 0.45, fc * 1.7)], sr) * (1 - np.exp(-t / 0.002)) * np.exp(-t / d) for _ in range(2)])

def v_glitch(h, vel, acc, rng, sr):
    reps = max(1, int(round(h['stutter']))); g = int(h['stutter_ms'] * 1e-3 * sr)
    gt = _tb(g, sr); out = np.zeros(g * reps + 16)
    for k in range(reps):
        f = h['tune'] * h['sweep'] ** k
        grain = 0.6 * np.sign(np.sin(2 * np.pi * f * gt)) + 0.4 * rng.standard_normal(g) * h['noise']
        grain *= np.exp(-gt / (g / sr * 0.5)) * (0.86 ** k)
        out[k * g:(k + 1) * g] += _fade(grain, sr, 1.5, 0.3)
    q = 2 ** 4; hold = 4
    out = np.round(out * q) / q; out = np.repeat(out[::hold], hold)[:len(out)]
    return _filt(out, 'low', 1500 + 12000 * h['tone'], sr)

VOICES = dict(kick=v_kick, snare=v_snare, clap=v_clap, rim=v_rim, tom=v_tom, hat=v_hat, cymbal=v_cymbal, ride=v_ride,
              crash=v_crash, cowbell=v_cowbell, shaker=v_shaker, conga=v_conga, bongo=v_bongo, clave=v_clave,
              woodblock=v_woodblock, zap=v_zap, laser=v_zap, fm_perc=v_fm_perc, rumble=v_rumble,
              noise_burst=v_noise_burst, glitch=v_glitch, drop=v_drop)
MODELS = tuple(VOICES)

DD_SYNTH = {
'snare': """import("stdfaust.lib");
gate = hslider("gate",0,0,1,1); vh = hslider("vh",1,0,1,0.0001); tune = hslider("tune",180,40,1000,0.001) * pow(2, 30*(vh-1)/1200); d = hslider("d",0.15,0.005,4,0.00001);
sn = hslider("sn",0.5,0,1,0.0001); tone = hslider("tone",0.5,0,1,0.0001); b2 = hslider("b2",1.5,0.5,4,0.0001);
sso = hslider("so",0,0,0.02,0.00001);   // mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
xpd = hslider("pd",0.6,0,2,0.0001); xpt = hslider("pt",0.012,0.002,0.08,0.00001); xgt = hslider("gt",0.085,0,0.5,0.0001); xgr = hslider("gr",0.014,0.002,0.2,0.0001);
xsl = hslider("sl",2000,500,6000,0.1); xsh = hslider("sh",5200,2000,12000,0.1); xsg = hslider("sg",1,0,4,0.0001); xst = hslider("st",1,0,2,0.0001); xwd = hslider("wd",1,0,2,0.0001);
tr = gate : ba.impulsify; t = ((+(1)) ~ *(1-tr)) : -(1) : /(ma.SR) : +(sso);
dec(T) = fb ~ _ with { fb(y) = y*kk*(1-tr) + tr*exp(0-min(sso, 0.3*T)/max(T, 0.00001)); kk = exp(-1.0/(max(T, 0.00001)*ma.SR)); };   // exp(0-t/T) as a one-pole: the exp runs at control rate (faustdoc: optimizing)
drop = 1 + xpd*dec(xpt);
gate_t = ba.if(xgt > 0, gfb ~ _, 1) with { kg = exp(-1.0/(max(xgr, 0.00001)*ma.SR)); gfb(y) = ba.if(t < xgt, 1.0, y*kg); };
ft(v) = y*(27.0 + y*y)/(27.0 + 9.0*y*y) with { y = max(-3.0, min(3.0, v)); };
psin(q) = 0.225*(y*abs(y) - y) + y with { x = 2.0*q - 1.0; y = 0.0 - 4.0*x*(1.0 - abs(x)); };
osc(fr) = psin((+(fr/ma.SR) : ma.frac) ~ *(1-tr));
body = (osc(tune*drop)*dec((d*0.55)) + 0.6*osc(tune*b2*drop)*dec((d*0.35)) + 0.3*xwd*osc(tune*2.31*drop)*dec((d*0.2))) : *(2.2) : ft : *(0.5);
nd = d*(0.3 + 0.4*sn);   // mrmustard 11-28: shorter, drier: wires ring about half as long
wk = 0.7 + 0.6*tone;
wires(n) = n : fi.bandpass(2, xsl*wk, min(ma.SR*0.45, xsh*wk)) : fi.lowpass(4, min(ma.SR*0.45, xsh*wk)) : *(4.2*1.4*xsg);
stick(n) = n : fi.highpass(2, 2200) : fi.lowpass(3, 6000) : *(4.0*0.8*xst*dec(0.0012));
ch(n) = ((1-0.55*sn)*body + sn*1.1*wires(n)*dec(nd)*dec(nd)*(0.5+0.8*dec(0.008)))*(1-0.85*dec(0.0018))*gate_t + stick(n);
process = no.multinoise(3) : \\(a,b,c).(ch(0.44*a+0.90*b), ch(0.44*a+0.90*c));   // savi 11-27 (mrmustard): ~19% shared by both ears; 40% overshot to -2.8/-3.1 dB side, this aims at the ~-1.3 reference
""",
'hat': """import("stdfaust.lib");
gate = hslider("gate",0,0,1,1); vh = hslider("vh",1,0,1,0.0001); base = hslider("base",400,50,4000,0.001) * pow(2, 30*(vh-1)/1200); d = hslider("d",0.05,0.002,4,0.00001);
hp = hslider("hp",7000,1000,16000,0.01); nw = hslider("nw",0.5,0,1,0.0001); air = hslider("air",0,0,1,0.0001);
sso = hslider("so",0,0,0.02,0.00001);   // mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
tr = gate : ba.impulsify; t = ((+(1)) ~ *(1-tr)) : -(1) : /(ma.SR) : +(sso);
dec(T) = fb ~ _ with { fb(y) = y*kk*(1-tr) + tr*exp(0-min(sso, 0.3*T)/max(T, 0.00001)); kk = exp(-1.0/(max(T, 0.00001)*ma.SR)); };   // exp(0-t/T) as a one-pole: the exp runs at control rate (faustdoc: optimizing)
lp = hslider("lp",20000,1000,20000,0.01); top = min(ma.SR*0.45, min(16500, lp));
psin(q) = 0.225*(y*abs(y) - y) + y with { x = 2.0*q - 1.0; y = 0.0 - 4.0*x*(1.0 - abs(x)); };
sq(r) = psin((+(min(ma.SR*0.45, base*r*8.0)/ma.SR) : ma.frac) ~ *(1-tr));
metal = (sq(1.0)*sq(1.304) + sq(1.466)*sq(1.787) + sq(1.932)*sq(2.536)) * 0.5 + (sq(1.0) + sq(1.466) + sq(1.932)) * 0.08;
env = (0.8*dec(d) + 0.25*air*dec((d*2.5)) + 0.35*dec(0.0025)) * (1 - dec(0.00025));
ch(n) = ((1-nw)*0.35*metal + (0.55+0.45*nw)*n*0.6) <: (fi.bandpass(2, hp, min(top, hp*1.9)) : *(2.0)), (fi.highpass(2, min(top*0.8, max(hp*1.7, 8000))) : *(1.2)), (fi.bandpass(1, hp, top) : *(1.5))
        :> fi.highpass(4, hp*0.85) <: _, fi.lowpass(2, top) : select2(lp < 19000) : *(env);
sd(n) = (0.55+0.45*nw)*n*0.6 : fi.highpass(2, hp*0.9) : *(2.2*env);
process = no.multinoise(3) : \\(a,b,c).(ch(0.44*a+0.45*(b+c)), sd(0.45*(b-c))) <: (+), (-);   // savi 12-06 (mrmustard "make the hats cheaper"): one filter bank for the middle, the ears split by one cheap high-passed side;   // savi 11-27 (mrmustard): ~19% shared by both ears; 40% overshot to -2.8/-3.1 dB side, this aims at the ~-1.3 reference
""",
}
KICK_WIDE_DSP = """import("stdfaust.lib");
gate = hslider("gate",0,0,1,1); tune = hslider("tune",50,10,400,0.001); pe = hslider("pe",4,1,40,0.001);
pt = hslider("pt",0.01,0.0005,1,0.00001); d = hslider("d",0.2,0.005,8,0.00001); sub = hslider("sub",0,0,4,0.0001);
click = hslider("click",0.5,0,4,0.0001); tone = hslider("tone",0.5,0,1,0.0001); acc = hslider("acc",0,0,1,1);
sso = hslider("so",0,0,0.02,0.00001);
shape = hslider("shape",2.6,0.5,6,0.0001); knock = hslider("knock",1,0,3,0.0001); sat = hslider("sat",1.8,0.05,6,0.0001);
chz = hslider("chz",3200,300,12000,0.01); cms = hslider("cms",1.5,0.2,20,0.0001);
tr = gate : ba.impulsify; t = ((+(1)) ~ *(1-tr)) : -(1) : /(ma.SR) : +(sso);
dec(T) = fb ~ _ with { fb(y) = y*kk*(1-tr) + tr*exp(0-min(sso, 0.3*T)/max(T, 0.00001)); kk = exp(-1.0/(max(T, 0.00001)*ma.SR)); };

knockHz = 95*(0.4 + tone)*knock; snapHz = max(0, tune*pe - tune - knockHz);
f = tune + knockHz*dec(pt*1.7) + snapHz*dec(pt*0.55)*dec(pt*0.55);
ph = (+(f/ma.SR) : ma.frac) ~ *(1-tr);
env = exp(-2.3*pow(t/d, shape)) + sub*0.6*dec((d*0.8))*(1-dec(0.04));
ft(v) = y*(27.0 + y*y)/(27.0 + 9.0*y*y) with { y = max(-3.0, min(3.0, v)); };
fsin(p) = 0.0 - z*(1.0 + z2*(-1.0/6 + z2*(1.0/120 + z2*(-1.0/5040 + z2*(1.0/362880 + z2*(-1.0/39916800)))))) with { x = p - 0.5; y = ba.if(x > 0.25, 0.5 - x, ba.if(x < -0.25, -0.5 - x, x)); z = 2*ma.PI*y; z2 = z*z; };
body = ft(sat*fsin(ph)*env)/ft(sat);
nz = no.noise;
snap = nz : fi.highpass(2, chz) : *(dec(cms*0.001)) : *(1.6);
k = click*(0.8 + 0.2*acc);
x = body + k*snap;
process = ft(1.3*x)/ft(1.3) : fi.lowpass(2, min(ma.SR*0.45, 3000+tone*12000)) <: _,_;
"""
DD_SYNTH['kick'] = KICK_WIDE_DSP
KICK_WIDE = dict(env_shape=2.6, knock=1.0, body_sat=1.8, click_hz=3200.0, click_ms=1.5)
KICK_WIDE_SLIDER = dict(env_shape='shape', knock='knock', body_sat='sat', click_hz='chz', click_ms='cms')
_DD = {}

def _dd_hit(model, h, vel, acc, rng, sr, L, params):
    ent = _DD.get(model)
    if ent is None:
        eng = dd.RenderEngine(sr, 256)
        syn = eng.make_faust_processor('syn'); syn.num_voices = 0; syn.set_dsp_string(KICK_WIDE_DSP if model == 'kick_wide' else DD_SYNTH[model])
        if not syn.compile(): raise RuntimeError('kit: dawdreamer synth compile failed: ' + model)
        eng.load_graph([(syn, [])])
        ent = _DD[model] = (eng, syn)
    eng, syn = ent
    gate = np.zeros(L + 512, np.float32); gate[:64] = 1.0
    syn.set_automation('/dawdreamer/gate', gate)
    for k, v in params.items(): syn.set_automation('/dawdreamer/' + k, np.full(L + 512, float(v), np.float32))
    eng.render(L / sr + 0.005)
    o = np.asarray(eng.get_audio(), float)[:, :L]
    if o.shape[1] < L: o = np.pad(o, ((0, 0), (0, L - o.shape[1])))
    return o

def dd_kick(h, vel, acc, rng, sr):
    d = h['decay'] * (0.6 + 0.4 * vel); L = int((d * 1.5 + h['sub'] * d * 1.4 + 0.05) * sr)
    params = dict(tune=h['tune'], pe=max(h['pitch_env'], 1.0), pt=max(h['pitch_time'], 0.003),
                   d=d, sub=h['sub'], click=h['click'], tone=h['tone'], acc=1 if acc else 0)
    wide = h.get('kick_wide')
    if not wide: return _dd_hit('kick', h, vel, acc, rng, sr, L, params)
    if wide['env_shape'] < 2.6: L = int((d * (1.5 + 2.0 * (2.6 - wide['env_shape'])) + h['sub'] * d * 1.4 + 0.05) * sr)
    params.update({KICK_WIDE_SLIDER[k]: v for k, v in wide.items()})
    return _dd_hit('kick_wide', h, vel, acc, rng, sr, L, params)

def dd_snare(h, vel, acc, rng, sr):
    d = h['decay']; L = int((d * 4 + 0.05) * sr)
    return _dd_hit('snare', h, vel, acc, rng, sr, L, dict(tune=h['tune'] * rng.uniform(0.99, 1.01), d=d, sn=h['snappy'],
                   tone=h['tone'] * (0.6 + 0.4 * vel), b2=h['body2']))

def dd_hat(h, vel, acc, rng, sr):
    d = h['decay'] * (0.6 + 0.4 * vel) * rng.uniform(0.9, 1.1); L = int((d * 5 + 0.015) * sr)
    hp = _hp_tone(h['tone']) * (0.78 + 0.22 * vel)
    if h.get('metal'): hp = 3400 + 900 * h['tone']
    return _dd_hit('hat', h, vel, acc, rng, sr, L, dict(base=h['tune'] * (2.0 if h.get('metal') else 1.0) * rng.uniform(0.985, 1.015), d=d,
                   hp=min(hp, 15000), nw=float(np.clip(h['noise'], 0, 1)), air=float(h.get('air', 0) or 0)))

DD_SYNTH['clap'] = """import("stdfaust.lib");
gate = hslider("gate",0,0,1,1); fc = hslider("fc",800,100,8000,0.01); tail = hslider("tail",0.1,0.005,2,0.00001);
sso = hslider("so",0,0,0.02,0.00001);   // mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
tr = gate : ba.impulsify; t = ((+(1)) ~ *(1-tr)) : -(1) : /(ma.SR) : +(sso);
o(i) = hslider("o%i",0,0,0.2,0.000001); g(i) = hslider("g%i",0,0,2,0.0001);
r(i) = hslider("r%i",0,0,1,0.000001); rg(i) = hslider("rg%i",0,0,2,0.0001); last = hslider("last",0,0,0.2,0.000001);
pos(x) = max(x, 0) * (x >= 0);
burst(i) = g(i) * (t >= o(i)) * exp(0-pos(t-o(i))/0.0035) * (1-exp(0-pos(t-o(i))/0.0003));
refl(i) = rg(i) * (t >= last + r(i)) * exp(0-pos(t-last-r(i))/0.0025);
env = sum(i, 6, burst(i)) + (t >= last)*exp(0-pos(t-last)/tail)*(1-exp(0-pos(t-last)/0.0004)) + sum(i, 16, refl(i));
ch(n) = n <: (fi.bandpass(2, fc*0.6, fc*1.7)), (fi.bandpass(2, fc*2.1, min(ma.SR*0.45, fc*6.5)) : *(0.55)), (fi.highpass(2, 9500) : *(0.15)) :> *(env) : fi.highpass(2, 300);
process = no.multinoise(3) : \\(a,b,c).(ch(0.44*a+0.90*b), ch(0.44*a+0.90*c));   // savi 11-27 (mrmustard): ~19% shared by both ears; 40% overshot to -2.8/-3.1 dB side, this aims at the ~-1.3 reference
"""
DD_SYNTH['rim'] = """import("stdfaust.lib");
gate = hslider("gate",0,0,1,1); te = hslider("te",0.0006,0.00005,0.05,0.000001); kick = hslider("kick",0,0,4,0.001);
mf(i) = hslider("mf%i",1000,20,20000,0.01); mt(i) = hslider("mt%i",0.01,0.0002,2,0.000001); ma_(i) = hslider("ma%i",0,0,2,0.0001);
mg = hslider("mg",0.55,0,2,0.0001); md = hslider("md",10,0.0002,10,0.000001);
clo = hslider("clo",1000,20,20000,0.01); chi = hslider("chi",4000,40,20000,0.01); ct = hslider("ct",0.001,0.00005,1,0.000001); cg = hslider("cg",0.7,0,2,0.0001);
kf = hslider("kf",3000,200,20000,0.01); kt = hslider("kt",0.001,0.00005,0.1,0.000001); kg = hslider("kg",0.5,0,2,0.0001);
hp = hslider("hp",250,20,5000,0.01); st = hslider("st",0,0,1,0.0001);
sso = hslider("so",0,0,0.02,0.00001);   // mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
tr = gate : ba.impulsify; t = ((+(1)) ~ *(1-tr)) : -(1) : /(ma.SR) : +(sso);
dec(T) = fb ~ _ with { fb(y) = y*kk*(1-tr) + tr*exp(0-min(sso, 0.3*T)/max(T, 0.00001)); kk = exp(-1.0/(max(T, 0.00001)*ma.SR)); };   // exp(0-t/T) as a one-pole: the exp runs at control rate (faustdoc: optimizing)
mode(i, x) = x : fi.resonbp(mf(i), max(0.5, ma.PI*mf(i)*mt(i)), 1) : *(ma_(i));
shell(x) = x <: par(i, 5, mode(i)) :> _ : *(8) : ma.tanh : *(dec(md));
aw = hslider("aw",0.14,0,1,0.0001); at = hslider("at",0.07,0.01,0.3,0.00001);   // brief 11-26 3-stage hit: click 0-6 ms, body 6-45 ms, then this chamber air 45-130 ms
cbu = max(chi, clo * 1.01); cbf = sqrt(clo * cbu); cbq = cbf / (cbu - clo); cbp = fi.svf.bp(cbf, cbq) : fi.svf.bp(cbf, cbq) : *(1.505);   // savi 12-08: the clo..chi band as two state-variable bands; fi.bandpass(2) under a per-hit chi was unstable (nan in double, rounding noise in float), so dawdreamer and the rack never nulled
ch(shared, own) = (1-st)*shared + st*own <: (shell((_*dec(te)) + kick*tr) : *(mg)), (cbp : *(dec(ct)) : *(cg*3)), (fi.highpass(2, kf) : *(dec(kt)) : *(kg*3)), (fi.bandpass(1, 700, 6000) : *(dec(at) * (1 - dec(0.012)) * aw)) :> fi.highpass(2, hp);
process = no.multinoise(3) : \\(a,b,c).(ch(a,b) <: _, select2(st > 0, _, enable(ch(a,c), st > 0)));   // savi 12-07 (mrmustard: "math way more efficient"): st 0 makes both ears the same chain, so it runs once
"""
DD_SYNTH['ohat'] = """import("stdfaust.lib");
gate = hslider("gate",0,0,1,1); vh = hslider("vh",1,0,1,0.0001); base = hslider("base",400,50,4000,0.001) * pow(2, 30*(vh-1)/1200); d = hslider("d",0.3,0.002,4,0.00001);
hp = hslider("hp",7000,1000,16000,0.01); nw = hslider("nw",0.5,0,1,0.0001); air = hslider("air",0,0,1,0.0001);
sso = hslider("so",0,0,0.02,0.00001);   // mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
tr = gate : ba.impulsify; t = ((+(1)) ~ *(1-tr)) : -(1) : /(ma.SR) : +(sso);
dec(T) = fb ~ _ with { fb(y) = y*kk*(1-tr) + tr*exp(0-min(sso, 0.3*T)/max(T, 0.00001)); kk = exp(-1.0/(max(T, 0.00001)*ma.SR)); };   // exp(0-t/T) as a one-pole: the exp runs at control rate (faustdoc: optimizing)
lp = hslider("lp",20000,1000,20000,0.01); top = min(ma.SR*0.45, min(16500, lp));
psin(q) = 0.225*(y*abs(y) - y) + y with { x = 2.0*q - 1.0; y = 0.0 - 4.0*x*(1.0 - abs(x)); };
sq(r) = psin((+(min(ma.SR*0.45, base*r*8.0)/ma.SR) : ma.frac) ~ *(1-tr));
metal = (sq(1.0)*sq(1.304) + sq(1.466)*sq(1.787) + sq(1.932)*sq(2.536)) * 0.5 + (sq(1.0) + sq(1.466) + sq(1.932)) * 0.08;
bright = dec((d*0.3));
env = (0.5*dec((d*0.3)) + 0.5*dec(d) + 0.2*air*dec((d*2)) + 0.3*dec(0.003)) * (1 - dec(0.0003));
ch(n) = ((1-nw)*0.35*metal + (0.55+0.45*nw)*n*0.6) <: (fi.bandpass(2, hp, min(top, hp*1.9)) : *(2.0)), (fi.highpass(2, min(top*0.8, max(hp*1.7, 8000))) : *(1.2+0.6*bright)), (fi.bandpass(1, hp, top) : *(1.5))
        :> fi.highpass(4, hp*0.85) <: _, fi.lowpass(2, top) : select2(lp < 19000) : *(env);
sd(n) = (0.55+0.45*nw)*n*0.6 : fi.highpass(2, hp*0.9) : *(2.2*env);
process = no.multinoise(3) : \\(a,b,c).(ch(0.44*a+0.45*(b+c)), sd(0.45*(b-c))) <: (+), (-);   // savi 12-06 (mrmustard "make the hats cheaper"): one filter bank for the middle, the ears split by one cheap high-passed side;   // savi 11-27 (mrmustard): ~19% shared by both ears; 40% overshot to -2.8/-3.1 dB side, this aims at the ~-1.3 reference
"""

def dd_clap(h, vel, acc, rng, sr):
    nb = min(6, max(1, int(round(h['bursts'])))); sp = h['spread_ms'] * 1e-3; tail = h['decay']
    L = int((tail * 5 + nb * sp + 0.05) * sr)
    offs = np.arange(nb) * sp + np.r_[0, rng.uniform(-0.15, 0.15, nb - 1) * sp]
    P = dict(fc=650 * 2 ** (h['tone'] * 2.2), tail=tail, last=max(0.0, offs[-1]))
    for i in range(6): P[f'o{i}'] = max(0.0, offs[i]) if i < nb - 1 else 0.0; P[f'g{i}'] = 0.85 * rng.uniform(0.75, 1.1) if i < nb - 1 else 0.0
    for j in range(16):
        oj = rng.uniform(0.0015, 0.03 + tail * 0.35); P[f'r{j}'] = oj; P[f'rg{j}'] = 0.55 * np.exp(-oj / (tail * 0.9)) * rng.uniform(0.3, 1.0)
    return _dd_hit('clap', h, vel, acc, rng, sr, L, P)

def dd_rim(h, vel, acc, rng, sr):
    top = sr * 0.45; tone = h['tone']; st = float(h.get('stereo', 0) or 0); w = h.get('wood', 0) or 0
    P = {f'ma{i}': 0.0 for i in range(5)}; P.update({f'mf{i}': 1000.0 for i in range(5)}); P.update({f'mt{i}': 0.01 for i in range(5)})
    def modes(fr, taus, amps):
        for i, (a, b, c) in enumerate(zip(fr, taus, amps)): P[f'mf{i}'] = min(top * 0.95, a); P[f'mt{i}'] = b; P[f'ma{i}'] = c
    if w >= 2:
        f = h['tune'] * rng.uniform(0.9, 1.1); L = int(0.05 * sr)
        tau = 0.0045 + 0.0025 * min(1.0, h['decay'] / 0.03) * rng.uniform(0.8, 1.2)
        modes((f, f * rng.uniform(1.45, 1.6), f * 2.7), (tau, tau * 0.6, tau * 0.35), (1.0, 0.45, 0.2))
        P.update(te=0.0006, kick=0, mg=0.85, md=tau * 1.4, clo=f * 0.8, chi=min(top, f * 3.5), ct=0.003, cg=0.22,
                 kf=2500, kt=0.0004, kg=0.9 * (0.7 + 0.3 * tone), hp=900, st=st)
    elif w:
        d = h['decay']; f = h['tune'] * rng.uniform(0.96, 1.04); L = int((d * 4 + 0.03) * sr)
        modes(f * np.array([0.42, 1.0, 1.83, 2.94, 4.1]) * rng.uniform(0.95, 1.05, 5), d * np.array([0.22, 0.3, 0.2, 0.13, 0.09]), (0.35, 1.0, 0.7, 0.5, 0.3))
        P.update(te=0.0018, kick=0, mg=0.55, md=d * 0.6, clo=1800, chi=min(top, 9000 + 6000 * tone), ct=0.0011, cg=0.8,
                 kf=min(top * 0.9, 6000 + 5000 * tone), kt=0.0005, kg=0.35 + 0.4 * tone, hp=420, st=st)
    else:
        d = h['decay']; f = h['tune'] * rng.uniform(0.98, 1.02); L = int((d * 7 + 0.02) * sr)
        modes(f * np.array([0.268, 1.0, 1.57, 2.31]) * rng.uniform(0.97, 1.03, 4), d * np.array([0.5, 0.42, 0.3, 0.22]), (0.5, 1.0, 0.6, 0.45))
        P.update(te=0.0006, kick=3, mg=0.55, md=10, clo=f * 0.8, chi=min(top, f * 4.5), ct=d * 0.35, cg=0.7,
                 kf=3000 + 5000 * tone, kt=0.0012, kg=0.55 * (0.4 + tone), hp=250, st=0)
    return _dd_hit('rim', h, vel, acc, rng, sr, L, P)

_OPEN_HAT = [False]
def dd_hat_or_open(h, vel, acc, rng, sr):
    if not _OPEN_HAT[0]: return dd_hat(h, vel, acc, rng, sr)
    d = h['decay'] * (0.6 + 0.4 * vel) * rng.uniform(0.9, 1.1); L = int((d * 5 + 0.015) * sr)
    hp = _hp_tone(h['tone']) * (0.78 + 0.22 * vel)
    return _dd_hit('ohat', h, vel, acc, rng, sr, L, dict(base=h['tune'] * rng.uniform(0.985, 1.015), d=d, hp=min(hp, 15000),
                   nw=float(np.clip(h['noise'], 0, 1)), air=float(h.get('air', 0) or 0)))

DD_SYNTH['shaker'] = """import("stdfaust.lib");
gate = hslider("gate",0,0,1,1); d = hslider("d",0.06,0.002,4,0.000001); att = hslider("att",0.005,0.0001,0.1,0.000001);
env2 = hslider("env2",0,0,1,1); a1 = hslider("a1",0.01,0.0001,0.1,0.000001); t2 = hslider("t2",0.02,0,0.2,0.000001);
dens = hslider("dens",3500,100,20000,0.01); gk = hslider("gk",0.95,0,0.9999,0.000001);
lo = hslider("lo",3000,100,20000,0.01); hi = hslider("hi",7000,100,20000,0.01); hp2 = hslider("hp2",6000,100,20000,0.01);
ar = hslider("ar",0,0,2,0.0001); arlo = hslider("arlo",9000,100,20000,0.01); arhi = hslider("arhi",19000,100,23000,0.01);
jing = hslider("jing",0,0,2,0.0001); jo = hslider("jo",0.005,0,0.05,0.000001);
jf(i) = hslider("jf%i",6000,100,20000,0.01); jt(i) = hslider("jt%i",0.05,0.0005,2,0.000001); jp(i) = hslider("jp%i",0,0,7,0.0001);
sso = hslider("so",0,0,0.02,0.00001);   // mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
tr = gate : ba.impulsify; t = ((+(1)) ~ *(1-tr)) : -(1) : /(ma.SR) : +(sso);
pos(x) = max(x, 0);
edec(T) = fb ~ _ with { fb(y) = y*kk*(1-tr) + tr*exp(0-sso/max(T, 0.00001)); kk = exp(-1.0/(max(T, 0.00001)*ma.SR)); };
fsin(p) = 0.0 - z*(1.0 + z2*(-1.0/6 + z2*(1.0/120 + z2*(-1.0/5040 + z2*(1.0/362880 + z2*(-1.0/39916800)))))) with { x = p - 0.5; y = ba.if(x > 0.25, 0.5 - x, ba.if(x < -0.25, -0.5 - x, x)); z = 2*ma.PI*y; z2 = z*z; };
shape1 = (1-edec(att))*edec(d);
shape2 = (min(t/a1,1))^2*select2(t < a1, edec(0.012)*exp(a1/0.012), 1)*0.5 + (t>=t2)*edec(d)*exp(t2/d);
shape = select2(env2>0.5, shape1, shape2);
jph(i) = (+(jf(i)/ma.SR) : ma.frac) ~ *(1-tr);
zil(i) = edec(jt(i))*(fsin(ma.frac(jph(i) + jf(i)*(sso - 1.0/ma.SR) + jp(i)/(2*ma.PI) + 64)) + 0.6*(t>=jo)*exp(jo/jt(i))*fsin(ma.frac(jph(i) + jf(i)*(sso - jo - 1.0/ma.SR) + jp(i)/(2*ma.PI) + 64)));
js = sum(i, 5, zil(i)) / 3 * (1-edec(0.0005));
ch(a, b, c) = x * shape + jing*1.1*js with {
  imp = (abs(a) < dens/ma.SR) * (0.3 + 0.7*abs(b)) * ma.signum(c);
  nz = (imp : fi.pole(gk)) * 0.35 + 0.25*c/3;
  x = (nz : fi.bandpass(2, lo, hi) : *(2.6)) + (nz : fi.highpass(2, hp2) : *(1.6)) + ar*0.8*(nz : fi.bandpass(2, arlo, arhi) : *(3.0));
};
process = no.multinoise(6) : \\(a,b,c,e,f,g).(ch(a,b,c), ch(0.7*a+0.7*e, 0.7*b+0.7*f, 0.7*c+0.7*g));   // savi 11-27 (mrmustard): ~50% shared grains (19% left it 0.5 dB wide): track three's shaker-only intro/break read +0.1 dB side above 5 kHz
"""
DD_SYNTH['membrane'] = """import("stdfaust.lib");
gate = hslider("gate",0,0,1,1); d = hslider("d",0.2,0.005,4,0.000001); bnd = hslider("bnd",0.08,0,1,0.00001);
mf(i) = hslider("mf%i",200,10,20000,0.001); mp(i) = hslider("mp%i",0,0,7,0.0001); zf(i) = hslider("zf%i",200,10,20000,0.001);
s = hslider("s",0.5,0,4,0.0001); sll = hslider("sll",1400,50,20000,0.01); slh = hslider("slh",8000,100,22000,0.01); slt = hslider("slt",0.007,0.0005,0.1,0.000001);
st = hslider("st",0,0,1,0.0001); dl = hslider("dl",0,0,64,1);
sso = hslider("so",0,0,0.02,0.00001);   // mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
tr = gate : ba.impulsify; t = ((+(1)) ~ *(1-tr)) : -(1) : /(ma.SR) : +(sso);
dec(T) = fb ~ _ with { fb(y) = y*kk*(1-tr) + tr*exp(0-min(sso, 0.3*T)/max(T, 0.00001)); kk = exp(-1.0/(max(T, 0.00001)*ma.SR)); };   // exp(0-t/T) as a one-pole: the exp runs at control rate (faustdoc: optimizing)
A(0) = 1.0; A(1) = 0.38; A(2) = 0.22; A(3) = 0.14; A(4) = 0.08;
bend = 1 + bnd*dec(0.015);
ph(i) = (+(mf(i)*bend/ma.SR) : ma.frac) ~ *(1-tr);
edec(T) = fb ~ _ with { fb(y) = y*kk*(1-tr) + tr*exp(0-sso/max(T, 0.00001)); kk = exp(-1.0/(max(T, 0.00001)*ma.SR)); };
fsin(p) = 0.0 - z*(1.0 + z2*(-1.0/6 + z2*(1.0/120 + z2*(-1.0/5040 + z2*(1.0/362880 + z2*(-1.0/39916800)))))) with { x = p - 0.5; y = ba.if(x > 0.25, 0.5 - x, ba.if(x < -0.25, -0.5 - x, x)); z = 2*ma.PI*y; z2 = z*z; };
x = sum(i, 5, A(i)*fsin(ma.frac(ph(i) + mp(i)/(2*ma.PI)))*edec(d/(1+0.9*i))) / 1.5;
tauS(0) = d*0.5; tauS(1) = d*0.3; tauS(2) = d*0.2; aS(0) = 1; aS(1) = 0.55; aS(2) = 0.35;
skin(n) = n*dec(0.004) <: par(i, 3, fi.resonbp(zf(i), max(0.5, ma.PI*zf(i)*tauS(i)), 1) : *(aS(i))) :> *(6);
slap(n) = n : fi.bandpass(2, sll, slh) : *(dec(slt)) : *(2.4);
air(n) = n : fi.highpass(2, 6000) : *(dec(0.006)) : *(2.4);
ch(shared, own, sn, an, k) = ma.tanh(1.1*(x + 0.3*((1-st)*skin(shared) + st*skin(own)) + s*(slap(sn) : de.delay(64, k)) + 0.25*st*s*air(an)));
process = no.multinoise(7) : \\(a,b,c,e,f,g,h).(ch(a,b,c,e,0), ch(a,f,g,h,dl));
"""

def dd_shaker(h, vel, acc, rng, sr):
    d = h['decay']; tone = h['tone']; jing = float(h.get('jingle', 0) or 0)
    L = int((d * 5 + 0.04) * sr); top = min(sr * 0.45, 16000.0)
    P = dict(att=0.004 + 0.008 * (1 - vel), env2=0, lo=2800 + 4200 * tone * (0.65 + 0.35 * vel))
    if h.get('env2'):
        d = d * rng.uniform(0.85, 1.15); a1 = rng.uniform(0.006, 0.014) * (1.3 - 0.4 * vel)
        P.update(env2=1, a1=a1, t2=a1 + rng.uniform(0.004, 0.009), lo=3200 * rng.uniform(0.92, 1.08) * (0.85 + 0.25 * vel)); top = min(sr * 0.45, 11500.0)
    lo = P['lo']; ar = float(h.get('air', 0) or 0)
    P.update(d=d, dens=rng.uniform(2500, 4500), gk=float(np.exp(-1 / (0.0004 * sr))), hi=min(top, lo * 2.6), hp2=min(top * 0.85, lo * 2.2),
             ar=ar, arlo=max(lo * 1.6, 9000), arhi=min(sr * 0.45, 19000.0), jing=jing, jo=rng.uniform(0.003, 0.008))
    for i, f0 in enumerate((5300, 6800, 8400, 10500, 12600)):
        P[f'jf{i}'] = min(f0 * rng.uniform(0.96, 1.04), top); P[f'jt{i}'] = rng.uniform(0.03, 0.08) * (0.6 + 0.4 * vel) * (d / 0.05) ** 0.5; P[f'jp{i}'] = rng.uniform(0, 6.28)
    return _dd_hit('shaker', h, vel, acc, rng, sr, L, P)

def _dd_membrane(h, vel, acc, rng, sr, slap):
    d = h['decay'] * (1.0 if vel >= 0.7 else 0.55); f = h['tune'] * rng.uniform(0.99, 1.01); tone = h['tone']
    L = int((d * 3.5 + 0.04) * sr); st = float(h.get('stereo', 0) or 0)
    P = dict(d=d, bnd=0.05 + 0.06 * vel, s=slap * (0.5 + 0.5 * tone) * (1.3 if acc else 1.0) * (0.5 + 0.5 * vel),
             sll=1100 + 600 * tone, slh=min(sr * 0.45, 4000 + 7000 * tone), slt=0.004 + 0.006 * slap, st=st, dl=int(st * 0.0006 * sr))
    for k, r in enumerate(MEMBRANE): P[f'mf{k}'] = f * r * rng.uniform(0.985, 1.015); P[f'mp{k}'] = rng.uniform(0, 6.28)
    for k in range(3): P[f'zf{k}'] = f * MEMBRANE[k]
    return _dd_hit('membrane', h, vel, acc, rng, sr, L, P)

def dd_conga(h, vel, acc, rng, sr): return _dd_membrane(h, vel, acc, rng, sr, 0.55)
def dd_bongo(h, vel, acc, rng, sr): return _dd_membrane(h, vel, acc, rng, sr, 0.75)

DD_SYNTH['cym'] = """import("stdfaust.lib");
gate = hslider("gate",0,0,1,1); d = hslider("d",0.7,0.005,8,0.00001); hp = hslider("hp",6000,500,16000,0.01); lp = hslider("lp",20000,500,23000,0.01);
nz = hslider("nz",0.5,0,1,0.0001); sw = hslider("sw",0,0,0.1,0.000001); bell = hslider("bell",0.2,0,2,0.0001); ping = hslider("ping",0.2,0,2,0.0001);
cpl = hslider("pl",6000,100,22000,0.01); cph = hslider("ph",12000,100,23000,0.01);
af(i) = hslider("af%i",500,10,20000,0.001); ap(i) = hslider("ap%i",0,0,1,0.0001); bf(i) = hslider("bf%i",500,10,20000,0.001); bp(i) = hslider("bp%i",0,0,1,0.0001);
qf(i) = hslider("qf%i",1000,10,22000,0.001); qp(i) = hslider("qp%i",0,0,7,0.0001);
sso = hslider("so",0,0,0.02,0.00001);   // mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
tr = gate : ba.impulsify; t = ((+(1)) ~ *(1-tr)) : -(1) : /(ma.SR) : +(sso);
acc(f) = (+(f/ma.SR) : ma.frac) ~ *(1-tr);
sqw(f, p) = ma.signum(sin(2*ma.PI*(acc(f) + p)));
a = sum(i, 6, sqw(af(i), ap(i))) / 6; b = sum(i, 6, sqw(bf(i), bp(i))) / 6;
wenv = select2(sw > 0, exp(0-t/d)*0.75 + 0.25*exp(0-t/0.03), exp(0-t/d)*(1-exp(0-t/max(sw, 0.000001))));
bl = sum(i, 6, sin(2*ma.PI*acc(qf(i)) + qp(i)) * exp(0-t/(d*(0.7-0.08*i))) / (1+0.4*i)) / 2.5 * bell;
ch(n, m, c) = ((a*b*(1-nz) + nz*n*0.5) : fi.highpass(2, hp) : fi.lowpass(2, lp) : *(2.2) : *(wenv)) + bl*(1-0.1*c) + ping*(m : fi.bandpass(2, cpl, cph) : *(2.4) : *(exp(0-t/0.004)));
process = no.multinoise(4) : \\(n1,m1,n2,m2).(ch(n1,m1,0), ch(n2,m2,1));
"""
DD_SYNTH['fm_perc'] = """import("stdfaust.lib");
gate = hslider("gate",0,0,1,1); vh = hslider("vh",1,0,1,0.0001); f = hslider("f",400,10,10000,0.001) * pow(2, 30*(vh-1)/1200); d = hslider("d",0.1,0.002,4,0.00001);
ix = hslider("ix",3,0,40,0.0001); rt = hslider("rt",1.4,0.01,20,0.0001); tone = hslider("tone",0.5,0,2,0.0001);
nlo = hslider("nlo",1200,10,22000,0.01); nhi = hslider("nhi",9000,10,23000,0.01);
sso = hslider("so",0,0,0.02,0.00001);   // mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
tr = gate : ba.impulsify; t = ((+(1)) ~ *(1-tr)) : -(1) : /(ma.SR) : +(sso);
bend = 1 + 0.06*exp(0-t/0.006);
idx = ix*exp(0-t/(d*0.3));
ch(n, c) = (sin(ph + idx*m)*exp(0-t/d) + 0.3*sin(ph*2.76 + 0.5*idx*m)*exp(0-t/(d*0.45))
           + 0.35*tone*(n : fi.bandpass(2, nlo, nhi) : *(2.4))*exp(0-t/0.002)) : fi.highpass(2, 90) with {
  ph = 2*ma.PI*((+(f*bend*(1 + (c-0.5)*0.005)/ma.SR)) ~ *(1-tr));
  m = sin(ph*rt + 0.6*sin(ph*rt*2.03));
};
process = no.multinoise(2) : \\(n1,n2).(ch(n1,0), ch(n2,1));
"""

def _dd_cym(h, vel, acc, rng, sr, ping, swell):
    d = h['decay'] * (0.7 + 0.3 * vel); L = int((d * 3 + 0.05) * sr); f = h['tune']; hp = _hp_tone(h['tone']) * 0.8
    P = dict(d=d, hp=hp, lp=min(sr * 0.45, hp * 4), nz=h['noise'], sw=swell, bell=h['bell'], ping=ping, pl=hp, ph=min(hp * 2.5, sr * 0.45))
    for i, r in enumerate(RATIOS_808): P[f'af{i}'] = f * 1.9 * r; P[f'ap{i}'] = rng.uniform(0, 1)
    for i, r in enumerate(RATIOS_808[::-1] * 0.93): P[f'bf{i}'] = f * 2.6 * r; P[f'bp{i}'] = rng.uniform(0, 1)
    for i, r in enumerate(BELL): P[f'qf{i}'] = min(sr * 0.45, f * 4.1 * r * (1 + rng.uniform(-0.003, 0.003))); P[f'qp{i}'] = rng.uniform(0, 6.28)
    return _dd_hit('cym', h, vel, acc, rng, sr, L, P)

def dd_ride(h, vel, acc, rng, sr): return _dd_cym(h, vel, acc, rng, sr, 0.5, 0)
def dd_crash(h, vel, acc, rng, sr): return _dd_cym(h, vel, acc, rng, sr, 0.15, 0.006)

def dd_fm_perc(h, vel, acc, rng, sr):
    d = h['decay']; L = int((d * 5 + 0.03) * sr); f = h['tune'] * rng.uniform(0.99, 1.01)
    return _dd_hit('fm_perc', h, vel, acc, rng, sr, L, dict(f=f, d=d, ix=h['index'] * (0.5 + 0.5 * vel) * (1.25 if acc else 1), rt=h['ratio'],
                   tone=h['tone'], nlo=f * 3, nhi=min(sr * 0.45, f * 24)))

DD_VOICES = dict(kick=dd_kick, snare=dd_snare, hat=dd_hat_or_open, clap=dd_clap, rim=dd_rim, shaker=dd_shaker, conga=dd_conga, bongo=dd_bongo, ride=dd_ride, crash=dd_crash, fm_perc=dd_fm_perc)

DD_SYNTH['bowl'] = """import("stdfaust.lib");
gate = hslider("gate",0,0,1,1); t60 = hslider("t60",1.2,0.02,30,0.0001); ex = hslider("ex",0,0,6,1);
lc = hslider("lc",4000,200,16000,0.01); sh = hslider("sh",0.5,0.01,1,0.0001);
process = pm.strikeModel(10,lc,sh,1,gate) : pm.standardBellModel(30,ex,t60,1,2.5) <: _,_;
"""

def dd_bowl(h, vel, acc, rng, sr):
    f = h['tune'] * rng.uniform(0.997, 1.003); k = f / 490.25; d = h['decay']; tone = h['tone']
    L = max(256, int((d * 2.5 + 0.05) * sr * k))
    P = dict(t60=min(30.0, max(0.02, 2.0 * d * k)), ex=int(round(tone * 6)), lc=min(16000.0, max(200.0, (500 + 6000 * tone) / k)),
             sh=min(1.0, 0.2 + 0.8 * h['click'] * (0.6 + 0.4 * vel)))
    x = _dd_hit('bowl', h, vel, acc, rng, sr, L, P)
    return signal.resample(x, max(64, int(round(L / k))), axis=1)

DD_VOICES['bowl'] = dd_bowl
VOICES['bowl'] = dd_bowl
MODELS = tuple(VOICES)
MODEL_TUNE['bowl'] = 490.25
MODEL_DECAY['bowl'] = 1.2
PRESETS['perc_bowl_ceramic'] = dict(model='bowl', tune=1180, decay=0.25, tone=0.35, click=0.7)
PRESETS['perc_singing_bowl'] = dict(model='bowl', tune=330, decay=3.0, tone=0.15, click=0.2)
PRESETS['perc_bowl_glass'] = dict(model='bowl', tune=1960, decay=0.9, tone=0.8, click=0.9)

def _shot(model, h, vel, acc, rng, sr):
    h = dict(h)
    if acc: h['decay'] *= h['accent_decay']
    x = np.asarray((DD_VOICES.get(model) or VOICES[model])(h, vel, acc, rng, sr), float)
    if x.ndim == 1: x = np.stack([x, x])
    x = _nm(x)
    dr = h['drive'] * (1.3 if acc else 1.0)
    if dr > 0.001 and model != 'rumble':
        g = 1 + dr * 6; x = np.tanh(g * x) / np.tanh(g)
    if vel < 0.7:
        bright = model in ('hat', 'cymbal', 'ride', 'crash', 'shaker', 'clave', 'glitch', 'noise_burst')
        if h.get('ghost_bright'): x = _filt(x, 'low', 9000 + 10000 * vel, sr)
        else: x = _filt(x, 'low', (6500 + 12000 * vel ** 2) if bright else (1500 + 17000 * vel ** 2.5), sr)
        x *= np.exp(-np.arange(x.shape[1]) / (sr * max(h['decay'], 0.02) * 3))
    x = _fade(x, sr, 6 if x.shape[1] > sr * 0.05 else 2)
    return x * vel ** h['vel_curve'] * (1 + h['accent'] if acc else 1.0)

_ENGINES = {}

def _sync(v, p):
    if v in (None, 0, False, '0', 'off'): return 0
    if isinstance(v, (int, float)): return int(v * p['sr'])
    m = re.fullmatch(r'\s*(\d+)/(\d+)([dt]?)\s*', str(v))
    if not m: raise ValueError(f"kit: bad delay {v!r} (use '1/8d', '1/16', '3/16', '1/4t' or seconds)")
    beats = int(m.group(1)) * 4.0 / int(m.group(2)) * (1.5 if m.group(3) == 'd' else 2 / 3 if m.group(3) == 't' else 1)
    return int(round(beats * 60.0 / p['bpm'] * p['sr']))

def _fx_code(P, D, crush, room):
    s = ['import("stdfaust.lib");',
         'hpf = hslider("hpf",20,10,20000,0.01) : si.smoo;', 'lpf = hslider("lpf",20000,30,20000,0.01) : si.smoo;']
    chain = ['fi.highpass(2,hpf) : fi.lowpass(2,lpf)']
    if crush:
        s += ['crush = hslider("bitcrush",0,0,1,0.0001);',
              'cr(x) = ba.sAndH(trig, floor(x*q + 0.5)/q) with { q = pow(2, 15 - 11*crush); ds = int(1 + crush*crush*20); trig = (ba.time % ds) == 0; };']
        chain.append('cr')
    body = 'process = par(i, 2, ' + ' : '.join(chain) + ')'
    if D:
        s += ['dfb = hslider("delay_fb",0.4,0,0.95,0.0001) : si.smoo;', 'dwet = hslider("delay_wet",0,0,1,0.0001) : si.smoo;',
              f'D = {D};', 'loop = fi.highpass(2, 250) : fi.lowpass(2, 5500);',
              'A = \\(fl, fr, il, ir).(fr + (il + ir)*0.5, fl) : (de.delay(1048576, D) : loop), (de.delay(1048576, D) : loop);',
              'pp = A ~ (*(dfb), *(dfb));']
        body += ' : (_,_ <: _,_, pp : \\(a,b,c,d).(a + c*dwet, b + d*dwet))'
    if room:
        damp = 1500 + 9000 * float(P['room_tone'])
        s += ['rwet = hslider("room",0,0,1,0.0001) : si.smoo;', 'rsz = hslider("room_size",0.4,0,1,0.0001) : si.smoo;',
              'T = 0.3 + rsz*rsz*7;',
              f'rv = re.zita_rev1_stereo(10 + rsz*50, 200, {damp:.0f}, T*1.2, T, 48000);']
        body += ' : (_,_ <: _,_, (fi.highpass(1,120), fi.highpass(1,120) : rv) : \\(a,b,c,d).(a + c*rwet, b + d*rwet))'
    return '\n'.join(s + [body + ' : fi.dcblocker, fi.dcblocker;'])

RUMBLE = """import("stdfaust.lib");
lpf = hslider("lpf",180,30,8000,0.01) : si.smoo;
drv = hslider("drive",0.6,0,1,0.0001) : si.smoo;
g = 1 + drv*16;
sat(x) = (ma.tanh(g*x + 0.2*drv) - ma.tanh(0.2*drv)) / ma.tanh(g);
process = par(i, 2, sat : fi.lowpass(2, lpf) : fi.lowpass(2, lpf) : fi.dcblocker : fi.highpass(2, 26));
"""
RUMBLE_REV = """import("stdfaust.lib");
rsz = hslider("room_size",0.85,0,1,0.0001) : si.smoo;
T = 1.5 + rsz*6;
pre = fi.highpass(1, 30) : fi.lowpass(2, 420);
process = pre, pre : re.zita_rev1_stereo(25, 110, 700, T*1.25, T, 48000);
"""

def _faust(code, audio, sr, autos):
    n = audio.shape[-1]; audio = np.ascontiguousarray(audio, np.float32)
    ent = _ENGINES.get(code)
    if ent is None:
        eng = dd.RenderEngine(sr, 256)
        play = eng.make_playback_processor('play', audio)
        fx = eng.make_faust_processor('fx'); fx.num_voices = 0; fx.set_dsp_string(code)
        if not fx.compile(): raise RuntimeError('kit: faust compile failed\n' + code)
        ent = _ENGINES[code] = (eng, play, fx)
    eng, play, fx = ent
    play.set_data(audio)
    for k, v in autos.items(): fx.set_automation('/dawdreamer/' + k, np.ascontiguousarray(v, np.float32))
    eng.load_graph([(play, []), (fx, ['play'])]); eng.render(n / sr + 0.02)
    o = eng.get_audio()[:, :n]
    if o.shape[1] < n: o = np.pad(o, ((0, 0), (0, n - o.shape[1])))
    return o.astype(np.float32)

def resolve(p):
    pre = p.get('preset')
    if pre is not None and pre not in PRESETS: raise ValueError(f"kit: unknown preset {pre!r}; one of {sorted(PRESETS)}")
    P = dict(COMMON); P.update(PRESETS.get(pre, {}))
    P.update({k: v for k, v in p.items() if k not in ('preset', 'curves') and v is not None})
    room, delay = P.get('room'), P.get('delay')
    if isinstance(room, dict): P['room'] = room.get('wet', 0.3); P['room_size'] = room.get('size', P['room_size'])
    if isinstance(delay, dict):
        P['delay'] = delay.get('time', '1/8d'); P['delay_fb'] = delay.get('fb', delay.get('feedback', P['delay_fb'])); P['delay_wet'] = delay.get('wet', 0.25)
    if P['model'] not in VOICES: raise ValueError(f"kit: unknown model {P['model']!r}; one of {MODELS}")
    if P.get('tune') is None: P['tune'] = MODEL_TUNE[P['model']]
    if P.get('decay') is None: P['decay'] = MODEL_DECAY[P['model']]
    if P['model'] == 'rumble' and 'lpf' not in PRESETS.get(pre, {}) and 'lpf' not in p: P['lpf'] = 180.0
    return P

def _q(v):
    return float('%.3g' % v) if isinstance(v, (int, float, np.floating)) else v

def drum(events, n, p):
    sr = int(p['sr']); P = resolve(p); curves = p.get('curves') or {}; model = P['model']
    _OPEN_HAT[0] = model == 'hat' and 'open' in str(p.get('preset') or '')
    rng0 = np.random.default_rng(int(p.get('seed', 0)) + 11)
    evs = sorted(events, key=lambda e: e['t'])
    times = sorted({e['t'] for e in evs})
    nxt = {t: (times[i + 1] if i + 1 < len(times) else None) for i, t in enumerate(times)}
    out = np.zeros((2, n), np.float64); cache = {}
    nvar = max(1, int(P['variants']))
    wide = {k: _q(float(P.get(k, v))) for k, v in KICK_WIDE.items()} if model == 'kick' else None
    if wide == KICK_WIDE: wide = None
    for e in evs:
        t0 = int(e['t'])
        h = {}
        for k in HIT_KEYS:
            c = curves.get(k)
            h[k] = _q(float(c[min(max(t0, 0), len(c) - 1)]) if c is not None else float(P[k]))
        if P['pitch_by_note'] and e.get('note') is not None:
            h['tune'] = _q(_hz(e['note']) * (1 if model in ('kick', 'tom', 'rumble', 'zap', 'laser', 'conga', 'bongo', 'fm_perc', 'drop') else h['tune'] / MODEL_TUNE.get(model, 1) if MODEL_TUNE.get(model) else 1))
        var = int(rng0.integers(nvar)); vel = round(float(e['vel']), 2); acc = bool(e['accent'])
        dt = 0; g = 1.0
        hm = float(P['humanize_ms'])
        if hm: dt = int(np.clip(rng0.normal(0.4, hm), -2.5 * hm, 2.5 * hm) * 1e-3 * sr)
        hv = float(P['humanize_vel'])
        if hv: g = float(np.clip(1 + rng0.normal(0, hv), 0.75, 1.12))
        pan = float(rng0.uniform(-1, 1)) * float(P['pan_spread'])
        if P.get('pan_bias'): pan = float(np.clip(pan + float(P['pan_bias']), -1, 1))
        key = (tuple(h[k] for k in HIT_KEYS), vel, acc, var)
        if wide: key += (tuple(wide.values()),); h['kick_wide'] = wide
        if key not in cache:
            ks = (int(p.get('seed', 0)) * 7919 + hash(key) % 1000003) % (2 ** 31)
            hs = {k: float(P[k]) for k in STYLE_KEYS if float(P[k] or 0)}
            cache[key] = _shot(model, dict(h, **hs) if hs else h, vel, acc, np.random.default_rng(ks), sr)
        x = cache[key] * g
        if pan:
            th = (pan + 1) * np.pi / 4; x = x * np.array([[np.cos(th)], [np.sin(th)]])
        t = max(0, t0 + dt)
        if t >= n: continue
        L = min(x.shape[1], n - t)
        nt = nxt.get(e['t'])
        if P['choke'] and nt is not None and nt - t < L:
            L = max(1, nt - t + int(0.006 * sr)); L = min(L, n - t, x.shape[1])
            x = _fade(x[:, :L].copy(), sr, 6, 0)
        out[:, t:t + L] += x[:, :L]
    out = signal.sosfilt(signal.butter(2, 18, 'high', fs=sr, output='sos'), out, axis=-1)

    def cur(k):
        c = curves.get(k)
        return np.asarray(c, np.float32)[:n] if c is not None else np.full(n, float(P[k]), np.float32)
    D = _sync(P.get('delay'), p)
    crush = bool(curves.get('bitcrush') is not None or float(P['bitcrush']) > 0)
    room = bool(curves.get('room') is not None or float(P['room']) > 0)
    filt = curves.get('lpf') is not None or curves.get('hpf') is not None or float(P['lpf']) < 19999 or float(P['hpf']) > 20.5
    if model == 'rumble':
        wet = _faust(RUMBLE_REV, out.astype(np.float32), sr, {'room_size': cur('room_size')}) + 0.35 * out
        wet *= 0.7 / (np.sqrt((wet ** 2).mean()) * 3.0 + 1e-9)
        out = _faust(RUMBLE, wet, sr, {'lpf': cur('lpf'), 'drive': cur('drive')})
        filt = curves.get('hpf') is not None or float(P['hpf']) > 20.5
        P = dict(P, lpf=20000.0); curves = {k: v for k, v in curves.items() if k != 'lpf'}
    if filt or crush or room or (D and (curves.get('delay_wet') is not None or float(P['delay_wet']) > 0)):
        code = _fx_code(P, D, crush, room)
        autos = {'hpf': cur('hpf'), 'lpf': cur('lpf')}
        if crush: autos['bitcrush'] = cur('bitcrush')
        if D: autos['delay_fb'] = np.clip(cur('delay_fb'), 0, 0.95); autos['delay_wet'] = cur('delay_wet')
        if room: autos['room'] = cur('room'); autos['room_size'] = cur('room_size')
        out = _faust(code, out.astype(np.float32), sr, autos)
    cr = float(P['crest'] or 0)
    if cr > 0:
        m = float(np.abs(out).max())
        if m > 1e-9: out = (np.tanh(cr * out / m) / np.tanh(cr)).astype(np.float32)
    m = float(np.abs(out).max())
    lift = 10 ** (float(P.get('lift') or 0) / 20)
    return (out * (PEAK * lift / m)).astype(np.float32) if m > 1e-9 else out.astype(np.float32)

INSTRUMENTS = {'drum': drum}
