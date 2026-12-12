import re

FOLD = {
 "accent": 0.5,
 "accent_decay": 0.2,
 "body": 0.0,
 "body_lvl": 1.0,
 "chorus": 0.0,
 "crush": 0.0,
 "decimate": 0.0,
 "delay_pp": 1.0,
 "dop": 0.0,
 "dop_rate": 0.5,
 "drive": 0.0,
 "fine": 0.0,
 "formant": 0.0,
 "fr": 0.2,
 "hiss": 0.0,
 "key_lvl": 0.0,
 "level": 1.0,
 "lfo1_amp": 0.0,
 "lfo1_cutoff": 0.0,
 "lfo1_depth": 1.0,
 "lfo1_pan": 0.0,
 "lfo1_pitch": 0.0,
 "lfo1_pw": 0.0,
 "lfo1_shape": 0.0,
 "lfo1_vowel": 0.0,
 "lfo2_amp": 0.0,
 "lfo2_delay": 0.0,
 "lfo2_depth": 1.0,
 "lfo2_pan": 0.0,
 "lfo2_pitch": 0.0,
 "lfo2_pw": 0.0,
 "lfo2_vowel": 0.0,
 "low_shelf": 0.0,
 "lv": 0.0,
 "noise": 0.0,
 "osc2_cents": 0.0,
 "phaser_fb": 0.6,
 "pluck_bright": 0.6,
 "pluck_damp": 0.5,
 "post_drive": 0.0,
 "ratch": 0.0,
 "ratch_r0": 4.0,
 "ratch_r1": 60.0,
 "ratch_t": 1.0,
 "reverb_damp": 0.5,
 "shep": 0.0,
 "shep_t": 8.0,
 "smear": 0.0,
 "smear_hz": 130.0,
 "sub": 0.0,
 "sub_wave": 0.0,
 "tape": 0.0,
 "transpose": 0.0,
 "uni1": 0.0,
 "vowel": 0.0,
 "vowel_env": 0.0,
 "width": 1.0
}

LEAN = {
    "fold": "screech is the only part that rides uni1_c (74 of 74 rows, sections 2694-3240); knobs it never moves become constants so Faust drops their blocks: sub osc, noise, unison side oscillators (uni1=0), formant/vowel bank, chorus, crush, decimate, drive, post_drive, tape, low shelf, hiss, body/pluck, ratchet, doppler, shepard, smear, lfo1/lfo2 routes other than lfo2 cutoff",
}


def lean(src):
    for k, v in FOLD.items():
        src, n = re.subn(r'hslider\("%s", [^)]*\)' % re.escape(k), '%.6g' % v, src)
    return src
