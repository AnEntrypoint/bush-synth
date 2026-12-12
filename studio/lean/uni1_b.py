import os

LEAN = {
    'unison_2': {
        'what': 'unison side oscillators 4 -> 2: the inner pair (detune +-0.5) is dropped, the outer pair (+-1.0) carries the unison at sqrt(2) gain so the spread keeps its level',
        'saves': '2 oscillators per sample while unison is on',
    },
    'side_1stage': {
        'what': 'side-channel copy of the 4-pole mg2 filter (filter_mode 1) runs its first biquad stage only; the mid keeps both stages',
        'saves': '1 biquad per sample on the side chain while unison is on',
    },
    'ph_n1': {
        'what': 'acid phaser 2 -> 1 allpass notch pair per ear: same rate, feedback, sweep range and 0.5 wet; one notch sweeps instead of two',
        'saves': '2 second-order allpasses per sample while phaser > 0',
    },
    'formant_2': {
        'what': 'formant bank 3 -> 2 band-passes: the third formant (0.3 weight, ~2.5-2.9 kHz) is dropped, its weight added to the second',
        'saves': '1 state-variable band-pass with its per-sample tan per sample while formant > 0',
    },
}

_SUBS = {
    'unison_2': [
        ('sB = enable(side(f*dn(-0.5), 0.71), UO); sC = enable(side(f*dn(0.5), 0.37), UO); ', ''),
        ('U*0.62*(sA*gl(-pn(1.0)) + sB*gl(pn(0.5)) + sC*gl(-pn(0.5)) + sD*gl(pn(1.0)))', 'U*0.87681*(sA*gl(-pn(1.0)) + sD*gl(pn(1.0)))'),
        ('U*0.62*(sA*gr(-pn(1.0)) + sB*gr(pn(0.5)) + sC*gr(-pn(0.5)) + sD*gr(pn(1.0)))', 'U*0.87681*(sA*gr(-pn(1.0)) + sD*gr(pn(1.0)))'),
    ],
    'side_1stage': [
        ('  oS = enable((sL - sR)*0.5*sG : filt, UO);', '  oS = enable((sL - sR)*0.5*sG : filtS, UO);'),
        ('  filt(x) = esel(7, c_filter_mode, x, (x : mg2(min(0.96, R*0.96), cut)),',
         '  mg1(res, fr) = fi.tf2np(b0/d1, 2.0*b0/d1, b0/d1, 2.0*(a01 - c2)/d1, (a01 - a11*c + c2)/d1)\n'
         '    with { c = 1.0/tnA(max(fr, 20.0)); c2 = c*c; k = sqrt(2.0)*0.99999*res; b0 = 1.0; s2k = sqrt(2.0)*k; a11 = 2.0 + s2k; a01 = 1.0 + s2k + k*k; d1 = a01 + a11*c + c2; };\n'
         '  filtS(x) = esel(7, c_filter_mode, x, (x : mg1(min(0.96, R*0.96), cut)), sLP(cut, 0.6 + R*14.0, x),\n'
         '    sHP(cut, 0.6 + R*10.0, x), sBP(cut, 0.8 + R*12.0, x), sNT(cut, 0.6 + R*4.0, x),\n'
         '    (x : ve.diodeLadder(nf(cut), 0.707 + R*18.0)));\n'
         '  filt(x) = esel(7, c_filter_mode, x, (x : mg2(min(0.96, R*0.96), cut)),'),
    ],
    'ph_n1': [
        ('pf.phaser2_stereo(2, 1000.0, 250.0, 1.6, 3500.0', 'pf.phaser2_stereo(1, 1000.0, 250.0, 1.6, 3500.0'),
    ],
    'formant_2': [
        ('\n    + 0.55*sBP(F1, max(1.0, F1/100.0), x) + 0.3*sBP(F2, max(1.0, F2/150.0), x))', '\n    + 0.85*sBP(F1, max(1.0, F1/100.0), x))'),
    ],
}

ON = [c for c in (os.environ.get('LEAN_UNI1_B') or '').split(',') if c]

def lean(src: str) -> str:
    for c in ON:
        for a, b in _SUBS[c]:
            assert src.count(a) == 1, (c, a[:60])
            src = src.replace(a, b)
    return src
