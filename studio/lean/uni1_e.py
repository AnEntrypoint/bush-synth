import re

FOLD = {
 "accent": 0.5,
 "accent_decay": 0.2,
 "body": 0.0,
 "body_lvl": 1.0,
 "character": 0.55,
 "delay_pp": 1.0,
 "detune": 20.0,
 "drive": 0.0,
 "fa": 0.02,
 "fine": 0.0,
 "fm_decay": 0.06,
 "fm_env": 1.0,
 "fm_fb": 0.0,
 "fr": 0.08,
 "fs": 0.0,
 "fshift_hz": 0.0,
 "key_lvl": 1.0,
 "keytrack": 1.0,
 "level": 1.0,
 "lfo1_amp": 0.0,
 "lfo1_cutoff": 0.4,
 "lfo1_delay": 0.0,
 "lfo1_depth": 1.0,
 "lfo1_pan": 1.0,
 "lfo1_pitch": 0.0,
 "lfo1_pw": 0.0,
 "lfo1_shape": 6.0,
 "lfo1_vowel": 0.0,
 "lfo2_amp": 0.0,
 "lfo2_cutoff": 0.0,
 "lfo2_delay": 0.0,
 "lfo2_depth": 1.0,
 "lfo2_pan": 0.0,
 "lfo2_pw": 0.0,
 "lfo2_shape": 0.0,
 "low_shelf": 0.0,
 "lv": 0.0,
 "noise": 0.0,
 "osc1_index": 0.0,
 "osc1_ratio": 1.5,
 "osc2_cents": 0.0,
 "osc2_index": 0.0,
 "osc2_ratio": 2.0,
 "phaser": 0.0,
 "phaser_fb": 0.55,
 "phaser_rate": 0.55,
 "pluck_bright": 0.6,
 "pluck_damp": 0.5,
 "post_drive": 0.0,
 "pw": 0.5,
 "ratch": 0.0,
 "ratch_r0": 4.0,
 "ratch_r1": 60.0,
 "ratch_t": 1.0,
 "reverb_wet": 0.0,
 "s": 0.0,
 "shep": 0.0,
 "shep_t": 8.0,
 "smear": 0.0,
 "smear_hz": 130.0,
 "spread": 0.6,
 "sub": 0.0,
 "sub_wave": 0.0,
 "transpose": 0.0,
 "uni1": 0.0,
 "vel_to": 0.7,
 "vowel_env": 0.0,
 "width": 1.4
}

LEAN = {
    "math": "mod-bank shape picks only the live wave (enable-gated select instead of computing all six); the right channel of dirt and eq runs only when chorus/tape can make it differ from the left (bubble is mono into the post chain), else it copies the left",
    "fold": "bubble is the only part that rides uni1_e (93 of 93 rows, sections 2694-3240); knobs it never moves become constants: sub osc, noise, unison, fm, drive, post_drive, low shelf, vowel_env, phaser (off), body, ratchet, shepard, smear, frequency shift, lfo1/lfo2 routes it never uses; reverb_wet is always zeroed by MVoice.set; the mod bank stays live",
}


MATH = [
    ("  v = ba.selectn(6, int(max(0, min(5, sh))), fsn(t), 1 - 4*abs(t - 0.5), 2*t - 1, select2(t < 0.5, -1.0, 1.0), h, dv)",
     "  si5 = int(max(0, min(5, sh)));\n  v = select2(si5 == 5, esel(5, si5, fsn(t), 1 - 4*abs(t - 0.5), 2*t - 1, select2(t < 0.5, -1.0, 1.0), h), dv)"),
    ("st_dirt = dirt, dirt;",
     "MONO1 = c_chorus <= 0.0005;\nMONO2 = MONO1 & (c_tape <= 0.0005);\nst_dirt(l, r) = dl, select2(MONO1, enable(dirt(r), 1 - MONO1), dl) with { dl = dirt(l); };"),
    ("st_eq = eq, eq;",
     "st_eq(l, r) = el, select2(MONO2, enable(eq(r), 1 - MONO2), el) with { el = eq(l); };"),
]


def lean(src):
    for k, v in FOLD.items():
        src, n = re.subn(r'hslider\("%s", [^)]*\)' % re.escape(k), '%.6g' % v, src)
    for a, b in MATH:
        if src.count(a) == 1:
            src = src.replace(a, b)
    return src
