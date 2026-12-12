import re

FIXV = {'filter_mode': 1.0, 'sub_wave': 0.0, 'osc2_wave': 1.0, 'accent': 0.0, 'accent_decay': 0.2, 'lfo1_delay': 0.0, 'lfo1_depth': 1.0,
        'post_lpf': 18000.0, 'lv': 0.0, 'width': 1.0, 'level': 1.0, 'fs': 0.0, 'fine': 0.0, 'transpose': 0.0, 'osc2_semi': 0.0,
        'osc2_index': 0.0, 'osc2_ratio': 2.0, 'fm_fb': 0.0, 'vel_to': 0.4}

EDITS = [
    ('osc_bank',
     'wave(i, ff, p0, r, ix) = esel(9, i, 0.0, wsaw(ff,p0), wpulse(ff,p0,0.5), wpulse(ff,p0,pwm), wtri(ff,p0), wsine(ff,p0),\n    wfm(ff, p0, r, ix*ienv, c_fm_fb*(0.4+0.6*ienv)), nz, ks(ff));',
     'wave(i, ff, p0, r, ix) = esel(5, sel(9, i, 0, 0, 0, 1, 2, 3, 4, 0, 0), wsaw(ff,p0), wpulse(ff,p0,pwm), wtri(ff,p0), wsine(ff,p0),\n    wfm(ff, p0, r, ix*ienv, c_fm_fb*(0.4+0.6*ienv)));'),
    ('osc2_saw',
     'wave(c_osc2_wave, f*dr2*fexp2((c_osc2_semi + c_osc2_cents/100.0)/12.0), 0.5, c_osc2_ratio, c_osc2_index)',
     'wsaw(f*dr2*fexp2((c_osc2_semi + c_osc2_cents/100.0)/12.0), 0.5)'),
    ('filter_one_mode',
     None, 'filt(x) = x : mg2(min(0.96, R*0.96), cut);'),
    ('lfo1_two_shapes',
     'lfo1 = enable(lfosh(c_lfo1_shape, c_lfo1_rate, 1777 + 31*k), c_lfo1_depth != 0)*c_lfo1_depth;',
     'lfo1 = enable(select2(c_lfo1_shape > 0.5, fsn(ph(c_lfo1_rate, 0.0)), 4*abs(ma.frac(ph(c_lfo1_rate, 0.0)+0.25)-0.5)-1), c_lfo1_cutoff != 0)*c_lfo1_depth;'),
    ('lfo1_no_fade',
     'fade1 = select2(c_lfo1_delay > 0.0001, 1.0, enable(en.adsre(max(0.001, c_lfo1_delay), 0.01, 1.0, 0.3, gate), c_lfo1_delay > 0.0001));',
     'fade1 = 1.0;'),
    ('pitch_env_gated',
     'c_pitch_env*en.adsre(0.0, pt, 0.0, pt, gate)',
     'c_pitch_env*enable(en.adsre(0.0, pt, 0.0, pt, gate), c_pitch_env != 0)'),
    ('post_mono',
     ':> _, _ : post : lev',
     ':> _, _ : post2 : lev'),
    ('post_mono_def',
     '\npost = st_chorus',
     '\nUOG = c_uni1 > 0.0005;\npost2(l, r) = select2(UOG, m, sl), select2(UOG, m, sr) with { m = (l, l) : post : (_, !); s = (l, r) : post : enable(_, UOG), enable(_, UOG); sl = s : _, !; sr = s : !, _; };\npost = st_chorus'),
]

LEAN = {
    'fixed_knobs': 'constants for knobs no bass recipe sends or moves over 407 sections (2694-3100): ' + ', '.join(f'{k}={v:g}' for k, v in FIXV.items()) + '; accent=0 drops the accent envelope, post_lpf=18000 drops the tone biquad, osc2_wave=1 leaves osc2 one saw',
    'osc_bank': 'osc1 wave bank 9 -> 5 branches (saw, pwm, tri, sine, fm: osc1_wave 1/3/4/5/6 are the only values played); drops silence, fixed pulse, noise and the Karplus delay-line oscillator',
    'osc2_saw': 'osc2 wave bank 9 -> one saw (osc2_wave is 1 whenever osc2_mix > 0)',
    'filter_one_mode': 'main filter 7 modes -> the 4-pole mg2 the bass always plays (filter_mode 1); drops the svf LP/HP/BP/notch and the diode ladder',
    'lfo1_two_shapes': 'lfo1 shape bank 7 -> 2 (sine, tri: lfo1_shape 0/1 only); runs only while lfo1_cutoff != 0, its only destination for this slot',
    'lfo1_no_fade': 'lfo1 delay envelope removed (lfo1_delay never set)',
    'pitch_env_gated': 'pitch envelope runs only while pitch_env != 0',
    'post_mono': 'without unison the voice is mono (oS = 0), so the post chain (glue, smear, eq, width, dc) runs once and feeds both channels; the stereo chain runs only while uni1 > 0',
}

def lean(src: str) -> str:
    for k, v in FIXV.items():
        src, n = re.subn(r'hslider\("' + k + r'", [^)]*\)', f'{v:.6g}', src)
        assert n == 1, ('fix', k, n)
    for name, old, new in EDITS:
        if old is None:
            m = re.search(r'\n  filt\(x\) = esel\(7, c_filter_mode,.*?\(x : ve\.diodeLadder\(nf\(cut\), 0\.707 \+ R\*18\.0\)\)\);', src, re.S)
            assert m, name
            src = src[:m.start()] + '\n  ' + new + src[m.end():]
            continue
        assert src.count(old) == 1, (name, src.count(old))
        src = src.replace(old, new)
    return src


FADSRE = """fadsre(a, d, s, r, gate) = target : si.smooth(pole) with { ugate = gate>0; samps = ugate : +~(*(ugate)); attPhase = (samps<int(a*ma.SR)) | (ugate:ba.impulsify);
  target = select2(ugate, 0.0, select2(attPhase, s*float(ugate), ugate)); pole = select2(ugate, ba.tau2pole(r/6.91), select2(attPhase, ba.tau2pole(d/6.91), ba.tau2pole(a/6.91))); };
fare(a, r, gate) = target : si.smooth(pole) with { ugate = gate>0; target = select2(ugate, 0.0, float(ugate)); pole = select2(ugate, ba.tau2pole(r/6.91), ba.tau2pole(a/6.91)); };
"""
POST2_OLD = 'post2(l, r) = select2(UOG, m, sl), select2(UOG, m, sr) with { m = (l, l) : post : (_, !); s = (l, r) : post : enable(_, UOG), enable(_, UOG); sl = s : _, !; sr = s : !, _; };'
POST2_NEW = """MONO = (1 - UOG) & (c_chorus == 0) & (c_phaser <= 0.0005) & (c_tape <= 0.0005) & (c_hiss <= 0) & (c_delay_wet <= 0.0005) & (c_lfo1_depth*c_lfo1_pan == 0) & (c_lfo2_depth*c_lfo2_pan == 0)
  & (c_mod1_depth == 0) & (c_mod2_depth == 0) & (c_mod3_depth == 0) & (c_mod4_depth == 0);
post2(l, r) = select2(MONO, sl, m), select2(MONO, sr, m) with { m = enable(l : dirt : smr : eq : *(c_level) : fi.dcblocker, MONO); s = (l, r) : post : enable(_, 1 - MONO), enable(_, 1 - MONO); sl = s : _, !; sr = s : !, _; };"""

LEAN['env_poles'] = 'adsre/are envelopes pick among three poles computed once per block (attack, decay, release) instead of an exp per sample per envelope; same values, bit-identical output'
LEAN['post_true_mono'] = 'the mono post chain (glue, smear, eq, level, dc) runs once: the old (l, l) : post still ran both channels because width mixes them; chorus, phaser, tape, hiss, delay, pan and mods must be off for the mono path, else the stereo chain runs; bit-identical output'

_lean0 = lean

def lean(src: str) -> str:
    src = _lean0(src)
    assert src.count('\nuvoice(f0') == 1
    src = src.replace('\nuvoice(f0', '\n' + FADSRE + 'uvoice(f0', 1)
    src = src.replace('en.adsre(', 'fadsre(').replace('en.are(', 'fare(')
    assert src.count(POST2_OLD) == 1
    return src.replace(POST2_OLD, POST2_NEW)
