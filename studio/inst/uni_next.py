import re
"""studio/inst/uni.py: THE UNIVERSAL VOICE (lanmower 11-24: "all the synths must have maximum in place patchability so
that we only have to rebuild them for feature changes"). ONE Faust program, compiled once per lane count (mono K=1,
poly K=4), where EVERY synth.py knob is a live input, the discrete ones too (oscillator waves, filter mode, lfo shapes,
sub wave, ping-pong). A preset is no longer code: patch(params, bpm) turns any synth.py params (preset, morph, explore,
macros, explicit knobs) into the input values the page sends through audio params, and a change lands while it plays.
A new FEATURE (a new wave, a new fx) is the only thing that rebuilds the binary.

  python3 studio/inst/uni.py --check              # compile both binaries, print input count and size
  python3 studio/inst/uni.py --patch squelch_acid_psy

Inputs: per lane (freq Hz, gate = vel + 2 on an accent), then c_<knob> for KNOBS in sorted order (wasm.py's contract).
"""
import sys, os, json
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import synth as S

WAVES = ['off', 'saw', 'square', 'pulse', 'tri', 'sine', 'fm', 'noise', 'ks']
WAVE_ALIAS = {'supersaw': 'saw', 'pluck': 'ks', 'none': 'off'}
FILTERS = ['off', 'lp24', 'lp12', 'hp', 'bp', 'notch', 'diode']
FILTER_ALIAS = {'none': 'off', 'ladder': 'lp24', 'korg35': 'lp12', 'oberheim': 'lp12'}
LFOS = ['sine', 'tri', 'saw', 'rampdown', 'square', 'sh', 'smooth']
LFO_ALIAS = {'rampup': 'saw', 'sawdown': 'rampdown', 's&h': 'sh', 'random': 'sh'}

KNOBS = dict(
    osc1_wave=1, osc2_wave=0, osc2_mix=0.0, osc2_semi=0.0, osc2_cents=0.0, sub=0.0, sub_wave=0, noise=0.0, pw=0.5,
    uni1=0.0, detune=20.0, spread=0.6, osc1_ratio=1.0, osc1_index=0.0, osc2_ratio=2.0, osc2_index=0.0,
    fm_env=0.6, fm_decay=0.6, fm_fb=0.0, transpose=0.0, fine=0.0, pitch_env=0.0, pitch_time=0.1,
    filter_mode=1, cutoff=2000.0, reso=0.2, keytrack=0.3, envmod=2.0, drive=0.0,
    a=0.003, d=0.3, s=0.7, r=0.2, fa=0.002, fd=0.3, fs=0.0, fr=0.2, accent=0.5, accent_decay=0.2, vel_to=0.4,
    lfo1_shape=0, lfo1_rate=5.0, lfo1_depth=1.0, lfo1_delay=0.0, lfo1_pitch=0.0, lfo1_cutoff=0.0, lfo1_amp=0.0,
    lfo1_pw=0.0, lfo1_pan=0.0, lfo1_vowel=0.0,
    lfo2_shape=1, lfo2_rate=0.3, lfo2_depth=1.0, lfo2_delay=0.0, lfo2_pitch=0.0, lfo2_cutoff=0.0, lfo2_amp=0.0,
    lfo2_pw=0.0, lfo2_pan=0.0, lfo2_vowel=0.0,
    formant=0.0, vowel=0.0, vowel_env=0.0, chorus=0.0, crush=0.0, decimate=0.0, post_drive=0.0, post_lpf=18000.0,
    hpf=25.0, low_shelf=0.0, hiss=0.0, delay_wet=0.0, delay_time=0.33, delay_fb=0.35, delay_lpf=3500.0, delay_pp=1.0,
    reverb_wet=0.0, reverb_size=0.5, reverb_damp=0.5, width=1.0, character=0.5, phaser=0.0, phaser_rate=0.25,
    phaser_fb=0.6, key_lvl=0.0, body=0.0, body_lvl=1.0, tape=0.0, pluck_damp=0.5, pluck_bright=0.6, level=1.0, lv=0.0, ratch=0.0, ratch_r0=4.0, ratch_r1=60.0, ratch_t=1.0, dop=0.0, dop_rate=0.5, shep=0.0, shep_t=8.0, smear=0.0, smear_hz=130.0,
    mod1_shape=0, mod1_rate=0.25, mod1_depth=0.0, mod1_dst=0, mod2_shape=0, mod2_rate=0.25, mod2_depth=0.0, mod2_dst=0,
    mod3_shape=0, mod3_rate=0.25, mod3_depth=0.0, mod3_dst=0, mod4_shape=0, mod4_rate=0.25, mod4_depth=0.0, mod4_dst=0,
)
NAMES = sorted(KNOBS)
from uni_blocks import UNI_BLOCK_KNOBS, MOD_SOURCES, MOD_TARGETS, MOD_SCALE
PM_KNOBS = {k for k in UNI_BLOCK_KNOBS if k.startswith('pm_')}
def knobs(tier):
    if tier <= 0: return dict(KNOBS)
    return {**KNOBS, **{k: v for k, v in UNI_BLOCK_KNOBS.items() if tier >= 2 or k not in PM_KNOBS}}
def names(tier): return sorted(knobs(tier))
def tier_of(pv):
    used = {k for k, d in UNI_BLOCK_KNOBS.items() if k in pv and k not in KNOBS and abs(float(pv[k]) - float(d)) > 1e-9}
    if any(k in used for k in PM_KNOBS) and float(pv.get('pm_mix', 0)) > 0: return 2
    return 1 if used else 0

def _ix(table, alias, v):
    v = str(v).lower(); v = alias.get(v, v)
    return float(table.index(v)) if v in table else 0.0

def patch(params, bpm=132.0):
    m, _, _, _ = S.build(dict(params or {}), {}, 0)
    out = {}
    for k in NAMES:
        if k in m and isinstance(m[k], (int, float)) and not isinstance(m[k], bool): out[k] = float(m[k])
        else: out[k] = float(KNOBS[k])
    out['osc1_wave'] = _ix(WAVES, WAVE_ALIAS, m['osc1']); out['osc2_wave'] = _ix(WAVES, WAVE_ALIAS, m['osc2'])
    if out['osc2_wave'] == 0: out['osc2_mix'] = 0.0
    out['filter_mode'] = _ix(FILTERS, FILTER_ALIAS, m['filter'])
    out['sub_wave'] = 0.0 if m['sub_wave'] == 'sine' else 1.0
    out['uni1'] = 1.0 if int(m['unison']) > 1 or str(m['osc1']).lower() == 'supersaw' else 0.0
    for i in (1, 2):
        out[f'lfo{i}_shape'] = _ix(LFOS, LFO_ALIAS, m[f'lfo{i}_shape'])
        out[f'lfo{i}_rate'] = float(S._rate(m[f'lfo{i}_rate'], bpm))
    out['phaser_rate'] = float(S._rate(m['phaser_rate'], bpm))
    dt = m['delay_time']; out['delay_time'] = float(dt) if isinstance(dt, (int, float)) else float(S.beats_to_s(dt, bpm))
    out['delay_pp'] = 1.0 if m['delay_pingpong'] else 0.0
    out['level'] = float(m.get('gain', 1.0))
    for k in UNI_BLOCK_KNOBS:
        if k in KNOBS: continue
        v = m.get(k, (params or {}).get(k))
        if isinstance(v, str) and (k.endswith('_src') or k.endswith('_via')): v = MOD_SOURCES.index(v) if v in MOD_SOURCES else 0
        if isinstance(v, str) and k.endswith('_rate'): v = float(S._rate(v, bpm))
        if isinstance(v, str) and k.endswith('_dst'): v = MOD_TARGETS.index(v) if v in MOD_TARGETS else 0
        if isinstance(v, (int, float)) and not isinstance(v, bool): out[k] = float(v)
    t = tier_of(out)
    full = {k: float(out.get(k, d)) for k, d in knobs(t).items()}
    mono = bool(m['mono']) or float(m['glide']) > 0
    return {k: round(v, 6) for k, v in full.items()}, mono, t

def _mod(t, tier):
    if tier <= 0 or t not in MOD_TARGETS: return '0.0'
    return f'MOD({MOD_TARGETS.index(t)})*{float(MOD_SCALE.get(t, 1.0))}'

BASS_FIXED = frozenset(k for k in KNOBS if re.match(r'(chorus|crush|decimate|delay_|reverb_|phaser|lfo2_|hiss|ratch|dop|shep|mod\d_|tape$|noise$|body|pluck_|key_lvl|low_shelf|post_drive|drive$|lfo1_(pitch|amp|pw|pan|vowel)$)', k))

LEAD_FIXED = {'sub': 0.0, 'sub_wave': 0.0, 'noise': 0.0, 'pw': 0.5, 'spread': 1.0, 'osc2_ratio': 1.0, 'transpose': 0.0, 'fine': 0.0, 'drive': 0.0, 'fa': 0.001, 'accent': 0.0, 'accent_decay': 0.18, 'vel_to': 0.6, 'lfo1_shape': 0.0, 'lfo1_depth': 1.0, 'lfo1_delay': 0.0, 'lfo1_amp': 0.0, 'lfo1_pw': 0.0, 'lfo1_pan': 0.0, 'lfo2_depth': 1.0, 'lfo2_delay': 0.0, 'lfo2_pitch': 0.0, 'lfo2_cutoff': 0.0, 'lfo2_amp': 0.0, 'lfo2_pw': 0.0, 'lfo2_vowel': 0.0, 'vowel': 0.0, 'crush': 0.0, 'decimate': 0.0, 'post_drive': 0.0, 'low_shelf': 0.0, 'hiss': 0.0, 'delay_lpf': 4200.0, 'delay_pp': 1.0, 'reverb_size': 0.9, 'reverb_damp': 0.5, 'width': 1.7, 'character': 0.5, 'phaser_rate': 0.25, 'phaser_fb': 0.6, 'tape': 0.0, 'level': 1.0}
LEAD_FIXED = {k: v for k, v in LEAD_FIXED.items() if k in KNOBS}

MIDBASS_FIXED = {"sub_wave": 0.0, "noise": 0.0, "uni1": 1.0, "spread": 0.6, "osc2_ratio": 2.0, "fm_fb": 0.0, "transpose": 0.0, "fine": 0.0, "reso": 0.15, "drive": 0.0, "fs": 0.0, "accent_decay": 0.2, "lfo1_depth": 1.0, "lfo1_delay": 0.0, "lfo1_pitch": 0.0, "lfo1_amp": 0.0, "lfo1_pw": 0.0, "lfo1_pan": 0.0, "lfo1_vowel": 0.0, "lfo2_depth": 1.0, "lfo2_delay": 0.0, "lfo2_pitch": 0.0, "lfo2_cutoff": 0.0, "lfo2_amp": 0.0, "lfo2_pw": 0.0, "lfo2_vowel": 0.0, "crush": 0.0, "decimate": 0.0, "post_drive": 0.0, "low_shelf": 0.0, "hiss": 0.0, "delay_lpf": 3500.0, "reverb_size": 0.5, "reverb_damp": 0.5, "key_lvl": 0.0, "body": 0.0, "body_lvl": 1.0, "tape": 0.0, "level": 1.0, "lv": 0.0, "ratch": 0.0, "ratch_r0": 4.0, "ratch_r1": 60.0, "ratch_t": 1.0, "dop": 0.0, "dop_rate": 0.5, "shep": 0.0, "shep_t": 8.0, "smear": 0.0, "smear_hz": 130.0, "mod1_shape": 0.0, "mod1_rate": 0.25, "mod1_depth": 0.0, "mod1_dst": 0.0, "mod2_shape": 0.0, "mod2_rate": 0.25, "mod2_depth": 0.0, "mod2_dst": 0.0, "mod3_shape": 0.0, "mod3_rate": 0.25, "mod3_depth": 0.0, "mod3_dst": 0.0, "mod4_shape": 0.0, "mod4_rate": 0.25, "mod4_depth": 0.0, "mod4_dst": 0.0}
MIDBASS_FIXED = {k: v for k, v in MIDBASS_FIXED.items() if k in KNOBS and not k.startswith('mod')}

ACID_FIXED = {"osc2_cents": 6.0, "sub": 0.0, "sub_wave": 0.0, "noise": 0.0, "pw": 0.5, "detune": 20.0, "spread": 1.0, "osc2_ratio": 1.0, "transpose": 0.0, "fine": 0.0, "drive": 0.0, "a": 0.001, "fa": 0.001, "accent": 0.0, "accent_decay": 0.18, "vel_to": 0.6, "lfo1_shape": 0.0, "lfo1_depth": 1.0, "lfo1_delay": 0.0, "lfo1_pitch": 0.0, "lfo1_amp": 0.0, "lfo1_pw": 0.0, "lfo1_pan": 0.0, "lfo2_depth": 1.0, "lfo2_delay": 0.0, "lfo2_pitch": 0.0, "lfo2_cutoff": 0.0, "lfo2_amp": 0.0, "lfo2_pw": 0.0, "lfo2_vowel": 0.0, "vowel": 0.0, "crush": 0.0, "decimate": 0.0, "post_drive": 0.0, "low_shelf": 0.0, "hiss": 0.0, "delay_lpf": 4200.0, "delay_pp": 1.0, "width": 1.7, "character": 0.5, "phaser_rate": 0.25, "phaser_fb": 0.6, "tape": 0.0}

def faust_code_ctl(K, tier=0, fixed=()):
    nm, kd = names(tier), knobs(tier)
    lanes = ', '.join(f'f{i}, g{i}' for i in range(K))
    fv = fixed if isinstance(fixed, dict) else {}
    sl = ', '.join((f'{float(fv.get(k, kd[k])):.6g}' if k in fixed else f'hslider("{k}", {float(kd[k]):.6g}, -1e6, 1e6, 0.000001)') for k in nm)
    return faust_code(K, tier).replace('process(', 'uvoice(', 1) + f'\nprocess({lanes}) = uvoice({lanes}, {sl});\n'

MODBANK = ('''
mbtick = (ba.time % 128) == 0; MBQ = 128*mbtick; MBH = ba.sAndH(mbtick);
''' if __import__('os').environ.get('UNI_MODHOLD') else '''
MBQ = 1; MBH = _;
''') + '''
mb_slot(sh, rate, dep, xr, xd, sd) = enable(MBH(v*(1 + xd)), dep) with {
  r = max(0.0, rate*(1 + xr)); t = (+(r*MBQ/ma.SR) : ma.frac) ~ _; w = (t < t') | (1 - 1');
  h = rnd(sd) : ba.sAndH(w); c = min(1.0, r*4.0/ma.SR); dv = (\\(p).(p + (h - p)*c)) ~ _;
  v = ba.selectn(6, int(max(0, min(5, sh))), sin(2*ma.PI*t), 1 - 4*abs(t - 0.5), 2*t - 1, select2(t < 0.5, -1.0, 1.0), h, dv); };
mb_bank(s1, r1, d1, t1, s2, r2, d2, t2, s3, r3, d3, t3, s4, r4, d4, t4) = core ~ si.bus(4) with {
  core(a1, a2, a3, a4) = mb_slot(s1, r1, d1, X(11), X(21), 5101), mb_slot(s2, r2, d2, X(12), X(22), 5203), mb_slot(s3, r3, d3, X(13), X(23), 5309), mb_slot(s4, r4, d4, X(14), X(24), 5407)
    with { X(i) = a1*(int(t1) == i) + a2*(int(t2) == i) + a3*(int(t3) == i) + a4*(int(t4) == i); }; };
'''

_PSIN = 'psin(t) = -4.0*v*(1.0-abs(v)) with { v = 2.0*ma.frac(t)-1.0; };\nfresonbp(fc, q, g) = fi.tf2(g*c/d, 0.0, -g*c/d, 2.0*(1.0 - c*c)/d, (1.0 - c/q + c*c)/d) with { x = ma.PI*fc/ma.SR; c = 1.0/(x*(1.0 + x*x*(0.33333333 + x*x*0.13333333))); d = 1.0 + c/q + c*c; };\nftanh(x) = y*(27.0+y*y)/(27.0+9.0*y*y) with { y = max(-3.0, min(3.0, x)); };\n'
_FSN = 'fsn(t) = 0.0 - z*(1.0 + z2*(-1.0/6 + z2*(1.0/120 + z2*(-1.0/5040 + z2*(1.0/362880 + z2*(-1.0/39916800)))))) with { x = ma.frac(t) - 0.5; y = select2(x > 0.25, select2(x < -0.25, x, -0.5 - x), 0.5 - x); z = 2*ma.PI*y; z2 = z*z; };\n'
def faust_code(K, tier=0):
    c = _faust_code(K, tier)
    c = re.sub(r'sin\(2\*ma\.PI\*(ph\([^()]*\))\)', r'psin(\1)', c).replace('ma.tanh(x*(1+k*4.0))', 'ftanh(x*(1+k*4.0))')
    c = c.replace('fi.resonbp(', 'fresonbp(')
    c = c.replace('pow(2.0, ', 'fexp2(')
    c = c.replace('c_keytrack*log(fq/261.63)/log(2.0)', 'select2(c_keytrack != 0.0, 0.0, enable(c_keytrack*log(fq/261.63)/log(2.0), c_keytrack != 0.0))')
    c = c.replace('loop(y) = sin(2*ma.PI*ph(fr,0.0) + fb*y);', 'loop(y) = fsc(ph(fr,0.0) + fb*y*0.159154943);').replace('sin(2*ma.PI*ph(f,p0) + i*fbsin(f*r, fb))', 'fsc(ph(f,p0) + i*fbsin(f*r, fb)*0.159154943)')
    c = c.replace('sin(2*ma.PI*t)', 'fsn(t)').replace('sin(ma.PI*pp)^2*sin(2*ma.PI*(', 'fsn(0.5*pp)^2*fsn((')
    c = c.replace('cos(2.0*ma.PI*rph)', 'fsn(rph + 0.25)').replace('sin(2*ma.PI*ph(max(0.01, c_dop_rate), 0.0))', 'fsn(ph(max(0.01, c_dop_rate), 0.0))')
    return c.replace('sel(n, i) =', _PSIN + _FSN + 'fexp2(x) = p*select2(e < 0, float(1 << max(0, e)), 1.0/float(1 << max(0, 0 - e))) with { xi = floor(max(-30.0, min(30.0, x))); e = int(xi); u = max(-30.0, min(30.0, x)) - xi; p = 1.0 + u*(0.6931472 + u*(0.2402265 + u*(0.0555041 + u*(0.0096181 + u*0.0013333)))); };\n' + 'fsc(t) = y + 0.225*(y*abs(y) - y) with { v = 2.0*(t - floor(t)) - 1.0; y = -4.0*v*(1.0 - abs(v)); };\n' + 'sel(n, i) =', 1)
def _faust_code(K, tier=0):
    F = S.FORMANTS
    NM = names(tier)
    M = lambda t: _mod(t, tier)
    BL = open(os.path.join(HERE, 'uni_blocks.lib')).read().replace('import("stdfaust.lib");', '') if tier >= 1 else ''
    modsrc = '' if tier < 1 else f'''
  xl1 = ub_lfo(c_xlfo1_rate, c_xlfo1_shape, 11 + k); xl2 = ub_lfo(c_xlfo2_rate, c_xlfo2_shape, 23 + k); xl3 = ub_lfo(c_xlfo3_rate, c_xlfo3_shape, 37 + k);
  chs = ub_chaos(c_chaos_rate, c_chaos_r);
  stp = ub_steps(c_step_rate, c_step_glide, c_step0, c_step1, c_step2, c_step3, c_step4, c_step5, c_step6, c_step7);
  e2 = ub_adsr(c_env2_a, c_env2_d, c_env2_s, c_env2_r, gate); e3 = ub_adsr(c_env3_a, c_env3_d, c_env3_s, c_env3_r, gate);
  key = log(max(20.0, fq)/261.63)/log(2.0)/4.0;
  src(i) = sel({len(MOD_SOURCES)}, i, 0.0, m1, m2, xl1, xl2, xl3, chs, stp, fenv, e2, e3, vel, key, aenv, 0.0);
  MOD(t) = ''' + ' + '.join(f'src(c_mm{i}_src)*(c_mm{i}_amt + src(c_mm{i}_via)*c_mm{i}_vamt)*(int(c_mm{i}_dst) == t)' for i in range(1, 9)) + ';'
    pmv = '' if tier < 2 else ' + c_pm_mix*sel(5, c_pm_kind, ub_pluck(f, c_pm_pos, gate), ub_epluck(f, c_pm_pos, c_pm_mute, gate), ub_brass(f, c_pm_lips, c_pm_press*aenv), ub_flute(f, c_pm_lips, c_pm_press*aenv), ub_bowed(f, c_pm_press, aenv*velg, c_pm_pos))'
    oscx = '' if tier < 1 else (f' + c_wt_mix*ub_wt(f*pow(2.0, c_wt_semi/12.0), c_wt_pos + {M("wt_pos")}) + c_sync_mix*ub_sync(f, max(1.0, c_sync_ratio + {M("sync_ratio")}), c_sync_shape)'
                                f' + c_pd_mix*ub_pd(f, max(0.0, min(1.0, c_pd_amt + {M("pd_amt")})))' + pmv)
    shp = 'shp(x) = x;' if tier < 1 else f'''shp(x) = x : byp(FO > 0.0005, ub_fold(FO, c_fold_bias)) : ub_ring(f, c_ring_ratio, max(0.0, min(1.0, c_ring_mix + {M("ring_mix")})))
    : ub_am(f, c_am_ratio, c_am_depth) : byp(abs(FS) > 0.01, ub_fshift(FS)) with {{ FO = max(0.0, c_fold + {M("fold")}); FS = c_fshift_hz + {M("fshift_hz")}; }};'''
    fx2 = 'fx2(x) = x;' if tier < 1 else f'''xf(mx, y, x) = x*(1 - mx) + y*mx;
  fx2(x) = x : (\\(y).(xf(c_comb_mix, ub_comb(f*c_comb_track, c_comb_fb + {M("comb_fb")}, c_comb_damp, y), y)))
    : (\\(y).(xf(c_modal_mix, ub_modal(f, c_modal_r2, c_modal_r3, c_modal_decay, y), y)))
    : ub_formant(c_vowel + {M("vowel")}, c_formant_q, c_formant_shift, c_formant_mix)
    : (\\(y).(xf(c_svf_mix, ub_svfmorph(c_svf_cut*pow(2.0, {M("svf_cut")}), c_svf_q, c_svf_morph + {M("svf_morph")}, y), y)))
    : (\\(y).(xf(c_dual_mix, ub_dualpeak(c_dual_cut, c_dual_spread, c_dual_q, y), y)))
    : (\\(y).(xf(c_acid_mix, ub_acid(c_acid_cut*pow(2.0, {M("cutoff")}), c_acid_res, c_acid_drive, c_acid_cream, y), y)))
    : byp(DD > 0.0005, ub_dist(c_dist_mode, DD)) with {{ DD = max(0.0, c_dist_drive + {M("dist_drive")}); }};'''
    postx = '' if tier < 1 else '''
mid(l, r) = (l + r)*0.5;
st_ufx(l, r) = l2, r2 with {
  fl = max(0.0, min(1.0, c_flanger + MODP(19))); l1 = l*(1-fl) + fl*ub_flanger(c_flanger_rate, c_flanger_depth, c_flanger_fb, l); r1 = r*(1-fl) + fl*ub_flanger(c_flanger_rate*1.07, c_flanger_depth, c_flanger_fb, r);
  ph = c_uphaser; la = l1*(1-ph) + ph*ub_phaser(c_uphaser_rate, c_uphaser_depth, c_uphaser_fb, l1); ra = r1*(1-ph) + ph*ub_phaser(c_uphaser_rate*1.05, c_uphaser_depth, c_uphaser_fb, r1);
  mo = mid(la, ra);
  cl = ub_chorus(c_uchorus_rate, c_uchorus_depth, 1.0, mo) : _, !; cr = ub_chorus(c_uchorus_rate, c_uchorus_depth, 1.0, mo) : !, _;
  dl = ub_dubdelay(c_dub_time, c_dub_fb, c_dub_tone, mo) : _, !; dr = ub_dubdelay(c_dub_time, c_dub_fb, c_dub_tone, mo) : !, _;
  sl = ub_space(c_space_size, c_space_damp, mo) : _, !; sr = ub_space(c_space_size, c_space_damp, mo) : !, _;
  gl = ub_greyhole(c_greyhole_time, c_greyhole_damp, c_greyhole_size, c_greyhole_fb, c_greyhole_mod, mo) : _, !;
  gr = ub_greyhole(c_greyhole_time, c_greyhole_damp, c_greyhole_size, c_greyhole_fb, c_greyhole_mod, mo) : !, _;
  DB = max(0.0, c_dub + MODP(20)); SP = max(0.0, c_space + MODP(21));
  l2 = la + c_uchorus*(cl - mo) + DB*dl + SP*sl + c_greyhole*gl;
  r2 = ra + c_uchorus*(cr - mo) + DB*dr + SP*sr + c_greyhole*gr;
};
psrc(i) = ba.selectn(15, int(max(0, min(14, i))), 0.0, 0.0, 0.0, ub_lfo(c_xlfo1_rate, c_xlfo1_shape, 911), ub_lfo(c_xlfo2_rate, c_xlfo2_shape, 923),
  ub_lfo(c_xlfo3_rate, c_xlfo3_shape, 937), ub_chaos(c_chaos_rate, c_chaos_r),
  ub_steps(c_step_rate, c_step_glide, c_step0, c_step1, c_step2, c_step3, c_step4, c_step5, c_step6, c_step7), 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0);
MODP(t) = ''' + ' + '.join(f'psrc(c_mm{i}_src)*(c_mm{i}_amt + psrc(c_mm{i}_via)*c_mm{i}_vamt)*(int(c_mm{i}_dst) == t)' for i in range(1, 9)) + ''';
st_mpan(l, r) = l*sqrt(max(0.0, 1-pn)), r*sqrt(max(0.0, 1+pn)) with { pn = max(-1.0, min(1.0, MODP(15))); };'''
    fx = [' + '.join(f'{F[v][j]}.0*max(0.0, 1-abs(VW-{v}))' for v in range(5)) for j in range(3)]
    ins = ', '.join([f'f{k}, g{k}' for k in range(K)] + [f'c_{n}' for n in NM])
    vsum = ', '.join((f'voice({k}, vglide(f{k}), g{k})' if K == 1 else f'(voice({k}, vglide(f{k}), g{k}) : enable(_, act(g{k})), enable(_, act(g{k})))') for k in range(K))
    return S.LIB + BL + MODBANK + f'''
sel(n, i) = ba.selectn(n, int(max(0, min(n-1, i))));
esel(n, i) = par(j, n, \\(x).(enable(x, int(max(0, min(n-1, i))) == j))) :> _;
lfosh(sh, rate, sd) = esel(7, sh, sin(2*ma.PI*t), (4*abs(ma.frac(t+0.25)-0.5)-1), (2*t-1), (1-2*t), select2(t<0.5, -1.0, 1.0),
    lat(t < 0.5, rnd(sd)), (lat(t < 0.5, rnd(sd+1)) : si.smooth(ba.tau2pole(0.25/max(0.01, rate))))) with {{ t = ph(rate, 0.0); }};
process({ins}) = ({vsum}) :> _, _ : post : lev
with {{
mbk = mb_bank(c_mod1_shape, c_mod1_rate, c_mod1_depth, c_mod1_dst, c_mod2_shape, c_mod2_rate, c_mod2_depth, c_mod2_dst, c_mod3_shape, c_mod3_rate, c_mod3_depth, c_mod3_dst, c_mod4_shape, c_mod4_rate, c_mod4_depth, c_mod4_dst);
mo1 = mbk : _, !, !, !; mo2 = mbk : !, _, !, !; mo3 = mbk : !, !, _, !; mo4 = mbk : !, !, !, _;
MT(t) = mo1*(int(c_mod1_dst) == t) + mo2*(int(c_mod2_dst) == t) + mo3*(int(c_mod3_dst) == t) + mo4*(int(c_mod4_dst) == t);
voice(k, fq, graw) = (oL*amp, oR*amp) with {{
  gate = graw > 0;
  acc = lat(gate, graw > 1.5);
  vel = lat(gate, graw - 2*(graw > 1.5));
  velg = 1 - c_vel_to + c_vel_to*vel;
  bhold = (c_body > 0.0005) & (ba.countdown(int(c_body*ma.SR), gate > gate') > 0);
  aenv = max(en.adsre(max(0.0015, c_a), max(0.002, c_d), c_s, max(0.003, c_r), gate), c_body_lvl * en.are(0.0015, max(0.002, c_d), bhold));
  fenv = en.adsre(max(0.0005, c_fa), max(0.002, c_fd), c_fs, max(0.003, c_fr), gate);
  aenv2 = en.adsre(0.002, max(0.002, c_accent_decay), 0.0, 0.1, gate);
  O2ON = (c_osc2_wave > 0.5) & (max(0.0, min(1.0, c_osc2_mix + {M('osc2_mix')})) > 0.0005);
  FMON = (int(c_osc1_wave) == 6) | ((int(c_osc2_wave) == 6) & O2ON);
  ienv = (1-c_fm_env) + c_fm_env*enable(en.adsre(0.001, max(0.005, c_fm_decay), 0.0, max(0.005, c_fm_decay), gate), FMON)*(0.5+0.5*velg);
  lfo1 = enable(lfosh(c_lfo1_shape, c_lfo1_rate, 1777 + 31*k), c_lfo1_depth != 0)*c_lfo1_depth;
  lfo2 = enable(lfosh(c_lfo2_shape, c_lfo2_rate, 3511 + 57*k), c_lfo2_depth != 0)*c_lfo2_depth;
  fade1 = select2(c_lfo1_delay > 0.0001, 1.0, enable(en.adsre(max(0.001, c_lfo1_delay), 0.01, 1.0, 0.3, gate), c_lfo1_delay > 0.0001));
  fade2 = select2(c_lfo2_delay > 0.0001, 1.0, enable(en.adsre(max(0.001, c_lfo2_delay), 0.01, 1.0, 0.3, gate), c_lfo2_delay > 0.0001));
  m1 = lfo1*fade1; m2 = lfo2*fade2;
{modsrc}
  CH = c_character;
  dpit = drift(0.37 + 0.11*k, 101 + 7919*k)*CH*7.0 + drift(3.1 + 0.3*k, 211 + 104729*k)*CH*1.2;
  dr2 = pow(2.0, (drift(0.29 + 0.07*k, 307 + 15485863*k)*CH*6.0)/1200.0);
  pt = max(0.005, c_pitch_time);
  f = fq*pow(2.0, (c_transpose + MT(1) + {M('pitch')} + c_fine/100.0 + c_pitch_env*en.adsre(0.0, pt, 0.0, pt, gate) + (m1*c_lfo1_pitch + m2*c_lfo2_pitch)/100.0 + dpit/100.0)/12.0);
  trg = gate > gate';
  ks(kf) = (exc + _ : de.fdelay(4096, max(2.0, ma.SR/kf - 1.0))) ~ (lpf2 : *(0.94 + 0.0595*(1-c_pluck_damp))) with {{
    exc = rnd(919 + 31*k) * en.ar(0.0003, 0.0015 + 0.004*(1-c_pluck_bright), trg) : fi.lowpass(1, 1500.0 + 9000.0*c_pluck_bright*velg);
    lpf2(x) = 0.5*x + 0.5*x'; }};
  pwm = max(0.05, min(0.95, c_pw + MT(4) + {M('pw')} + m1*c_lfo1_pw + m2*c_lfo2_pw));
  nz = rnd(4241 + 13*k);
  wave(i, ff, p0, r, ix) = esel(9, i, 0.0, wsaw(ff,p0), wpulse(ff,p0,0.5), wpulse(ff,p0,pwm), wtri(ff,p0), wsine(ff,p0),
    wfm(ff, p0, r, ix*ienv, c_fm_fb*(0.4+0.6*ienv)), nz, ks(ff));
  sidx = sel(9, c_osc1_wave, 0, 0, 1, 1, 2, 3, 0, 0, 0);
  side(ff, p0) = esel(4, sidx, wsaw(ff,p0), wpulse(ff,p0,pwm), wtri(ff,p0), wsine(ff,p0));
  dn(x) = pow(2.0, c_detune*x*(0.55 + 0.45*abs(x))/1200.0);
  U = c_uni1; ug = 1.0/(1.0 + U*4.0*0.62);
  pn(x) = c_spread*(0.35 + 0.65*abs(x));
  UO = U > 0.0005; sA = enable(side(f*dn(-1.0), 0.13), UO); sB = enable(side(f*dn(-0.5), 0.71), UO); sC = enable(side(f*dn(0.5), 0.37), UO); sD = enable(side(f*dn(1.0), 0.89), UO);
  o1 = wave(c_osc1_wave, f, 0.0, c_osc1_ratio, c_osc1_index);
  gl(x) = sqrt(max(0.0, (1 - x)/2))*sqrt(2.0); gr(x) = sqrt(max(0.0, (1 + x)/2))*sqrt(2.0);
  o1L = ug*(o1 + U*0.62*(sA*gl(-pn(1.0)) + sB*gl(pn(0.5)) + sC*gl(-pn(0.5)) + sD*gl(pn(1.0))));
  o1R = ug*(o1 + U*0.62*(sA*gr(-pn(1.0)) + sB*gr(pn(0.5)) + sC*gr(-pn(0.5)) + sD*gr(pn(1.0))));
  o2 = enable(wave(c_osc2_wave, f*dr2*pow(2.0, (c_osc2_semi + c_osc2_cents/100.0)/12.0), 0.5, c_osc2_ratio, c_osc2_index), O2ON);
  OM = max(0.0, min(1.0, c_osc2_mix + {M('osc2_mix')})); on2 = c_osc2_wave > 0.5; mix1 = 1 - OM*on2; mix2 = OM*on2;
  sb = c_sub*enable(select2(c_sub_wave > 0.5, wsine(f*0.5, 0.0), wpulse(f*0.5, 0.0, 0.5)), c_sub > 0.0005);
  ex = sb + c_noise*nz + CH*0.004*nz{oscx};
  {shp}
  {fx2}
  sph = (\\(q).(ma.frac(q + 1.0/(ma.SR*max(0.5, c_shep_t))))) ~ _;
  shv(i) = sin(ma.PI*pp)^2*sin(2*ma.PI*((+(f*0.25*pow(2.0, 3.0*pp)/ma.SR) : ma.frac) ~ _)) with {{ pp = ma.frac(sph + i/3.0); }};
  shpd = enable((shv(0) + shv(1) + shv(2))*0.6, c_shep > 0.5);
  sL = select2(c_shep > 0.5, o1L*mix1 + o2*mix2 + ex, shpd); sR = select2(c_shep > 0.5, o1R*mix1 + o2*mix2 + ex, shpd);
  cut = max(25.0, min(0.45*ma.SR, (c_cutoff + MT(2))*pow(2.0, c_keytrack*log(fq/261.63)/log(2.0) + c_envmod*fenv*velg
    + c_accent*acc*(1.6*aenv2 + 0.6*fenv) + m1*c_lfo1_cutoff + m2*c_lfo2_cutoff + {M('cutoff')} + drift(0.21 + 0.05*k, 401 + 7*k)*CH*0.22)));
  tg = (+(1.0) : *(gate)) ~ _; rr = c_ratch_r0*pow(max(1.0, c_ratch_r1)/max(0.1, c_ratch_r0), min(1.0, tg/(ma.SR*max(0.05, c_ratch_t))));
  rph = (\\(q).(ma.frac(q + rr/ma.SR)*gate)) ~ _; chop = select2(c_ratch > 0.5, 1.0, enable(pow(0.5 + 0.5*cos(2.0*ma.PI*rph), 3.0), c_ratch > 0.5));
  kl = select2(c_key_lvl > 0.0005, 1.0, enable(min(4.0, pow(1.0 + pow(max(10.0, c_hpf)/max(20.0, fq), 4.0), 0.25*c_key_lvl)), c_key_lvl > 0.0005));
  amp = kl*chop*max(0.0, 1 + {M('amp')})*aenv*velg*(1 + c_accent*0.7*acc)*(1 - c_lfo1_amp*(0.5 + 0.5*m1))*(1 - c_lfo2_amp*(0.5 + 0.5*m2));
  R = max(0.0, min(0.99, c_reso + {M('reso')}));
  tnA(fc) = w*(15.0 - w*w)/(15.0 - 6.0*w*w) with {{ w = ma.PI*min(fc, 0.45*ma.SR)/ma.SR; }};
  svc(fc, q, x) = (lp ~ si.bus(2)) : (!, !, _, _) with {{ g = tnA(fc); kq = 1.0/q; a1 = 1.0/(1.0 + g*(g + kq)); a2 = g*a1; a3 = g*a2;
    lp(i1, i2) = 2.0*v1 - i1, 2.0*v2 - i2, v1, v2 with {{ v3 = x - i2; v1 = a1*i1 + a2*v3; v2 = i2 + a2*i1 + a3*v3; }}; }};
  mg2(res, fr) = fi.tf2np(b0/d1, 2.0*b0/d1, b0/d1, 2.0*(a01 - c2)/d1, (a01 - a11*c + c2)/d1) : fi.tf2np(b0/d2, 2.0*b0/d2, b0/d2, 2.0*(a02 - c2)/d2, (a02 - a12*c + c2)/d2)
    with {{ c = 1.0/tnA(max(fr, 20.0)); c2 = c*c; k = sqrt(2.0)*0.99999*res; b0 = 1.0; s2k = sqrt(2.0)*k;
      a11 = 2.0 + s2k; a12 = 2.0 - s2k; a01 = 1.0 + s2k + k*k; a02 = 1.0 - s2k + k*k; d1 = a01 + a11*c + c2; d2 = a02 + a12*c + c2; }};
  sLP(fc, q, x) = svc(fc, q, x) : (!, _);
  sHP(fc, q, x) = svc(fc, q, x) : (\\(b, l).(x - b/q - l));
  sBP(fc, q, x) = svc(fc, q, x) : (_, !) : *(1.0/q);
  sNT(fc, q, x) = svc(fc, q, x) : (_, !) : \\(b).(x - b/q);
  filt(x) = esel(7, c_filter_mode, x, (x : mg2(min(0.96, R*0.96), cut)), sLP(cut, 0.6 + R*14.0, x),
    sHP(cut, 0.6 + R*10.0, x), sBP(cut, 0.8 + R*12.0, x), sNT(cut, 0.6 + R*4.0, x),
    (x : ve.diodeLadder(nf(cut), 0.707 + R*18.0)));
  VW = max(0.0, min(4.0, c_vowel + MT(5) + c_vowel_env*fenv + m1*c_lfo1_vowel + m2*c_lfo2_vowel));
  F0 = {fx[0]}; F1 = {fx[1]}; F2 = {fx[2]};
  fmt(x) = x*(1-c_formant) + enable(c_formant*2.2*(sBP(F0, max(1.0, F0/80.0), x)
    + 0.55*sBP(F1, max(1.0, F1/100.0), x) + 0.3*sBP(F2, max(1.0, F2/150.0), x)), c_formant > 0.0005);
  drv(x) = sat(x, c_drive + 0.25*CH);
  KD = c_drive + 0.25*CH; sG = (1 + KD*4.0)/(1 + KD*1.6);
  oM = (sL + sR)*0.5 : shp : drv : filt : fx2 : fmt;
  oS = enable((sL - sR)*0.5*sG : filt, UO);
  oL = oM + oS; oR = oM - oS;
}};
act(g) = (g > 0) : (max ~ *(exp(-1.0/(ma.SR*(max(0.003, c_r) + 0.25)/7.0)))) : >(0.001);
byp(on, fx, x) = select2(on, x, enable(fx(x), on));
st_chorus(l, r) = l*(1-0.25*C) + enable(C*0.75*de.fdelay(4096, ma.SR*(0.011+0.0035*sin(2*ma.PI*ph(0.53,0.0))), l), C > 0.0005),
                  r*(1-0.25*C) + enable(C*0.75*de.fdelay(4096, ma.SR*(0.013+0.0035*sin(2*ma.PI*ph(0.47,0.25))), r), C > 0.0005) with {{ C = c_chorus; }};
dec(x) = x : (select2(t < t') ~ _) with {{ t = ph(ma.SR*(1-0.92*c_decimate), 0.0); }};
crs(x) = floor(x*q + 0.5)/q with {{ q = pow(2.0, 15-11*c_crush); }};
pdr(x) = ma.tanh(x*(1+c_post_drive*5.0))/(1+c_post_drive*1.2);
glue(x) = sat(x, 0.12 + 0.35*c_character);
dirt = byp(c_decimate > 0.0005, dec) : byp(c_crush > 0.0005, crs) : byp(c_post_drive > 0.0005, pdr) : glue;
st_dirt = dirt, dirt;
PH = c_phaser;
st_phaser(l, r) = (l, r <: (_, _), (pf.phaser2_stereo(2, 1000.0, 250.0, 1.6, 3500.0, c_phaser_rate, 1.0, c_phaser_fb, 0) : enable(_, PH > 0.0005), enable(_, PH > 0.0005))
  : ro.interleave(2,2) : (_*(1-0.5*PH) + _*PH), (_*(1-0.5*PH) + _*PH));
TP = c_tape;
tw(x, o) = de.fdelay(2048, ma.SR*(0.006 + TP*(0.0022*sin(2*ma.PI*ph(0.6, o)) + 0.0004*sin(2*ma.PI*ph(5.7, o*0.5)) + 0.0006*drift(0.9, 77))), x)
  : fi.lowpass(1, 15000.0 - 9000.0*TP) : \\(y).(sat(y, TP*0.6));
st_tape(l, r) = select2(TP > 0.0005, l, enable(tw(l, 0.0), TP > 0.0005)), select2(TP > 0.0005, r, enable(tw(r, 0.07), TP > 0.0005));
tone(x) = select2(c_post_lpf < 17999.0, x, enable(fi.lowpass(2, max(100.0, c_post_lpf), x), c_post_lpf < 17999.0));
shelf(x) = select2(abs(c_low_shelf) > 0.0005, x, enable(fi.low_shelf(c_low_shelf, 140.0, x), abs(c_low_shelf) > 0.0005));
eq = tone : shelf : fi.highpass(2, max(10.0, c_hpf));
st_eq = eq, eq;
SM = c_smear;
dsp(x) = x : fi.highpass(2, max(60.0, c_smear_hz)) <: _, (fi.tf2(0.5022, -1.43, 1.0, -1.43, 0.5022) : fi.tf2(0.855, -1.85, 1.0, -1.85, 0.855)) : -;
smr(x) = x + SM*enable(dsp(x), SM > 0.0005)*(-1.0);
st_smear = smr, smr;
hz(sd) = rnd(sd) : fi.lowpass(1, 7000.0);
st_hiss(l, r) = l + c_hiss*0.03*enable(hz(1777), c_hiss > 0), r + c_hiss*0.03*enable(hz(9311), c_hiss > 0);
D = max(2.0, min(131000.0, c_delay_time*ma.SR + c_dop*ma.SR*0.025*sin(2*ma.PI*ph(max(0.01, c_dop_rate), 0.0)))); FB = c_delay_fb; PP = c_delay_pp;
dlf(x) = x : fi.lowpass(1, c_delay_lpf) : fi.highpass(1, 150.0);
ppd(xl, xr) = loop ~ (_, _) with {{
  loop(fl, fr) = (xl*(1-PP) + (xl+xr)*0.5*PP + (fl*(1-PP) + fr*PP)*FB : dlf : de.fdelay(131072, D)),
                 (xr*(1-PP) + fr*FB*(1-PP) + fl*PP : dlf : de.fdelay(131072, D)); }};
st_delay(l, r) = (l, r, (ppd(l, r) : enable(_, c_delay_wet > 0.0005), enable(_, c_delay_wet > 0.0005))) : (_, _, *(c_delay_wet), *(c_delay_wet)) : ro.interleave(2,2) : +, +;
st_reverb(l, r) = l + rl*c_reverb_wet, r + rr*c_reverb_wet with {{
  rv = (l*0.35, r*0.35) : re.zita_rev1_stereo(40.0, 200.0, 9000.0 - c_reverb_damp*6000.0, 1.2 + c_reverb_size*6.0, 1.0 + c_reverb_size*5.0, 48000.0) : enable(_, c_reverb_wet > 0.0005), enable(_, c_reverb_wet > 0.0005);
  rl = rv : _, !; rr = rv : !, _; }};
st_pan(l, r) = l*sqrt(max(0.0, 1-pn)), r*sqrt(max(0.0, 1+pn)) with {{
  pn = max(-1.0, min(1.0, MT(7) + enable(lfosh(c_lfo1_shape, c_lfo1_rate, 9001), c_lfo1_depth*c_lfo1_pan != 0)*c_lfo1_depth*c_lfo1_pan + enable(lfosh(c_lfo2_shape, c_lfo2_rate, 9003), c_lfo2_depth*c_lfo2_pan != 0)*c_lfo2_depth*c_lfo2_pan)); }};
st_width(l, r) = (l+r)*0.5 + (l-r)*0.5*c_width, (l+r)*0.5 - (l-r)*0.5*c_width;
st_level(l, r) = l*(c_level + MT(6)), r*(c_level + MT(6));
lev(l, r) = l*gm, r*gm with {{ p = enable((l*l + r*r)*0.5 : si.smooth(ba.tau2pole(4.0)), c_lv > 0); gr = select2(c_lv > 0, 1.0, max(0.25, min(4.0, c_lv / sqrt(max(p, 1e-9))))); gm = select2(c_lv > 0, 1.0, gr : ba.sAndH(p > 1e-7) : si.smooth(ba.tau2pole(3.0))); }};
{postx}
post = st_chorus : {'st_ufx : st_mpan : ' if tier >= 1 else ''}st_dirt : st_phaser : st_tape : st_smear : st_eq : st_hiss : st_delay : st_pan : st_width : st_level : fi.dcblocker, fi.dcblocker;
}};
'''

if __name__ == '__main__':
    if '--patch' in sys.argv:
        p, mono, t = patch({'preset': sys.argv[sys.argv.index('--patch') + 1]}); print(json.dumps(p, indent=0), 'mono', mono, 'tier', t); sys.exit()
    sys.path.insert(0, os.path.dirname(HERE)); from wasm import to_wasm
    import time
    for K, tr in [(int(a.split(':')[0]), int(a.split(':')[1])) for a in (sys.argv[sys.argv.index('--check') + 1:] or ['1:0', '4:0'])]:
        t = time.time(); w, meta = to_wasm(faust_code(K, tr)); print(f'K={K} tier={tr}: {len(w)} B, {2*K + len(names(tr))} inputs, {time.time()-t:.1f}s')
