import re

FOLD = {
 "accent": 0.5,
 "character": 0.2,
 "chorus": 0.12,
 "delay_fb": 0.35,
 "delay_pp": 1.0,
 "delay_time": 0.33,
 "detune": 20.0,
 "fa": 0.002,
 "filter_mode": 1.0,
 "fr": 0.2,
 "keytrack": 0.3,
 "lfo1_cutoff": 0.0,
 "lfo1_rate": 5.0,
 "lfo1_shape": 0.0,
 "lfo2_rate": 0.0,
 "lfo2_shape": 4.0,
 "osc1_ratio": 1.0,
 "osc2_semi": 0.0,
 "pluck_bright": 0.6,
 "pluck_damp": 0.5,
 "pw": 0.5,
 "r": 0.2,
 "reverb_wet": 0.0,
 "sub": 0.0,
 "vel_to": 0.4,
 "width": 0.8
}

LEAN = {
    "fold": "midbass and midbass_ans are the only parts on uni2_a/uni2_b (144 of 144 rows, sections 2694-3240), over MIDBASS_FIXED: knobs every row sends with one value or no row sends at all become constants (filter_mode, keytrack, chorus, width, character, lfo1, lfo2 rate/shape, delay time/fb, pluck, pw, sub, release, vel_to, fa, fr, accent); reverb_wet is always zeroed by MVoice.set; the mod bank stays live",
}


def lean(src):
    for k, v in FOLD.items():
        src, n = re.subn(r'hslider\("%s", [^)]*\)' % re.escape(k), '%.6g' % v, src)
    return src


import importlib.util as _ilu, os as _os
_s = _ilu.spec_from_file_location('_u1a', _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), 'uni1_a.py')); _m = _ilu.module_from_spec(_s); _s.loader.exec_module(_m)
LEAN['env_poles'] = _m.LEAN['env_poles']
_lean_fold = lean

def lean(src):
    src = _lean_fold(src)
    if '\nuvoice(f0' in src and 'fadsre(' not in src:
        src = src.replace('\nuvoice(f0', '\n' + _m.FADSRE + 'uvoice(f0', 1).replace('en.adsre(', 'fadsre(').replace('en.are(', 'fare(')
    return src
