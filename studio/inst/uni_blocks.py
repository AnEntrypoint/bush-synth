"""uni_blocks.py: the knob list for uni_blocks.lib, read by uni.py's generator.
Each knob becomes a live process input c_<name> (float; selectors read with int()). Defaults are exact bypass:
a patch that never names a block sounds the way it did before the block existed.
Lane blocks (osc/shape/filter/mod) take (k, f, gate, vel); post fx st_<name>(l, r) are wet-gated by c_<name>.
"""
UNI_BLOCK_KNOBS = {
    # oscillator extras (per lane)
    'wt_mix': 0.0, 'wt_pos': 2.0, 'wt_semi': 0.0,            # wavetable osc: level, scan 0..5, tuning
    'sync_mix': 0.0, 'sync_ratio': 2.0, 'sync_shape': 0.0,   # hard-sync osc: level, slave ratio 1..8, saw→square
    'pd_mix': 0.0, 'pd_amt': 0.5,                            # phase-distortion osc (CZ)
    # waveshaping and cross-mod, in signal order after the osc mix
    'fold': 0.0, 'fold_bias': 0.0,                           # wavefolder 0 = bypass
    'ring_mix': 0.0, 'ring_ratio': 1.5,                      # ring mod against f*ratio
    'am_depth': 0.0, 'am_ratio': 0.5,                        # amplitude mod
    'fshift_hz': 0.0,                                        # Bode frequency shift, 0 = bypass
    # resonators and filter extras
    'comb_mix': 0.0, 'comb_track': 1.0, 'comb_fb': 0.8, 'comb_damp': 0.3,   # comb at f*track
    'modal_mix': 0.0, 'modal_r2': 2.76, 'modal_r3': 5.4, 'modal_decay': 1.0,
    'formant_mix': 0.0, 'vowel': 0.0, 'formant_q': 0.5, 'formant_shift': 1.0,
    'svf_mix': 0.0, 'svf_morph': 0.0, 'svf_cut': 1200.0, 'svf_q': 0.3,     # lp→bp→hp→notch morph filter
    'dual_mix': 0.0, 'dual_cut': 700.0, 'dual_spread': 1.8, 'dual_q': 0.5,
    'dist_mode': 0.0, 'dist_drive': 0.0,                     # 0 tube 1 diode 2 hard 3 fold 4 crush; drive 0 = bypass
    # modulation: 3 extra lfos (live shape 0..5), chaos, 8-step lane, 2 extra envelopes, follower
    'xlfo1_rate': 1.0, 'xlfo1_shape': 0.0, 'xlfo2_rate': 0.25, 'xlfo2_shape': 1.0, 'xlfo3_rate': 4.0, 'xlfo3_shape': 4.0,
    'chaos_rate': 2.0, 'chaos_r': 3.8,
    'step_rate': 8.0, 'step_glide': 0.0, **{f'step{i}': 0.0 for i in range(8)},
    'env2_a': 0.005, 'env2_d': 0.3, 'env2_s': 0.0, 'env2_r': 0.2, 'env3_a': 0.5, 'env3_d': 1.0, 'env3_s': 0.5, 'env3_r': 1.0,
    # mod matrix: 8 slots; src and dst are integer ids from the tables below, amt bipolar
    **{f'mm{i}_{k}': 0.0 for i in range(1, 9) for k in ('src', 'dst', 'amt')},
    # PATCH GRAPH (mrmustard 11-24 #21307 "analog graphing ... put all of our dynamism in the synth"): each slot's depth
    # is itself patched: amt + via-source * vamt, so an xlfo at 32bars can open how far an env sweeps the cutoff.
    **{f'mm{i}_{k}': 0.0 for i in range(1, 9) for k in ('via', 'vamt')},
    # from the faust showcase: 303-style acid ladder (HCl idea), physical-model voices (level 0 = off), greyhole space
    'acid_mix': 0.0, 'acid_cut': 600.0, 'acid_res': 0.7, 'acid_drive': 0.3, 'acid_cream': 0.0,
    'pm_kind': 0.0, 'pm_mix': 0.0, 'pm_pos': 0.3, 'pm_mute': 0.5, 'pm_press': 0.6, 'pm_lips': 0.5,   # kind 0 guitar 1 e-guitar 2 brass 3 flute 4 bowed
    'greyhole': 0.0, 'greyhole_time': 0.6, 'greyhole_damp': 0.3, 'greyhole_size': 1.5, 'greyhole_fb': 0.6, 'greyhole_mod': 0.5,
    # post fx (stereo), wet 0 = exact bypass
    'flanger': 0.0, 'flanger_rate': 0.2, 'flanger_depth': 0.5, 'flanger_fb': 0.5,
    'uchorus': 0.0, 'uchorus_rate': 0.4, 'uchorus_depth': 0.5,
    'uphaser': 0.0, 'uphaser_rate': 0.3, 'uphaser_depth': 0.7, 'uphaser_fb': 0.4,
    'dub': 0.0, 'dub_time': 0.34, 'dub_fb': 0.55, 'dub_tone': 2500.0,
    'space': 0.0, 'space_size': 0.5, 'space_damp': 0.4,
}
MOD_SOURCES = ['off', 'lfo1', 'lfo2', 'xlfo1', 'xlfo2', 'xlfo3', 'chaos', 'steps', 'env1', 'env2', 'env3', 'vel', 'key', 'follow', 'mod_wheel']
MOD_TARGETS = ['off', 'pitch', 'cutoff', 'reso', 'wt_pos', 'sync_ratio', 'pd_amt', 'fold', 'ring_mix', 'fshift_hz', 'comb_fb', 'vowel',
               'svf_morph', 'svf_cut', 'dist_drive', 'pan', 'amp', 'pw', 'osc2_mix', 'flanger', 'dub', 'space', 'step_rate', 'xlfo1_rate']
# how one unit of mod moves each target (pitch in semitones, cutoffs in octaves, the rest in their own units)
MOD_SCALE = {'pitch': 12.0, 'cutoff': 4.0, 'svf_cut': 4.0, 'fshift_hz': 40.0, 'sync_ratio': 4.0, 'wt_pos': 2.5, 'vowel': 2.0,
             'svf_morph': 1.5, 'step_rate': 8.0, 'xlfo1_rate': 4.0}
