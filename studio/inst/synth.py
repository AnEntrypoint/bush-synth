"""studio/inst/synth.py: ONE synth voice for every genre (render.py contract). INSTRUMENTS = {'synth': fn}.
song.yml:  inst: synth.synth   params: { preset: acid303, cutoff: 500, ... }   (explicit params override the preset)
Cheat sheet: studio/inst/synth.md.  Params may also nest: lfo1: {rate: '1/8', cutoff: 2}, amp: [a,d,s,r], fenv: [a,d,s,r].
How it works: numpy lays out per-voice control lanes (pitch in Hz with glide/slide, gate = vel + 2*accent), sample-exact;
one Faust program generated from the params runs K voice lanes (oscillators, envelopes, filter, LFOs) and the post chain
(formant, chorus, crush, drive, tone, delay, reverb, width). Any param in CURVABLE swept in song.yml (sweeps:) arrives as a
per-sample input channel; the rest are compiled in as constants. Output is normalised to peak `normalize` (0.5) * gain.
"""
import re
import numpy as np
import dawdreamer as dd

SR0 = 44100
DEFAULTS = dict(
    osc1='saw', osc2='off', osc2_mix=0.5, osc2_semi=0.0, osc2_cents=0.0, sub=0.0, sub_wave='sine', noise=0.0,
    pw=0.5, unison=0, unison2=0, detune=20.0, spread=0.6,
    osc1_ratio=1.0, osc1_index=0.0, osc2_ratio=2.0, osc2_index=0.0, fm_env=0.6, fm_decay=0.6, fm_fb=0.0,
    transpose=0.0, fine=0.0, pitch_env=0.0, pitch_time=0.1,
    filter='lp24', cutoff=2000.0, reso=0.2, keytrack=0.3, envmod=2.0, drive=0.0,
    a=0.003, d=0.3, s=0.7, r=0.2, fa=0.002, fd=0.3, fs=0.0, fr=0.2,
    accent=0.5, accent_decay=0.2, vel_to=0.4,
    mono=False, glide=0.0, slide=0.06, voices=8,
    lfo1_shape='sine', lfo1_rate=5.0, lfo1_depth=1.0, lfo1_delay=0.0,
    lfo1_pitch=0.0, lfo1_cutoff=0.0, lfo1_amp=0.0, lfo1_pw=0.0, lfo1_pan=0.0,
    lfo2_shape='tri', lfo2_rate=0.3, lfo2_depth=1.0, lfo2_delay=0.0,
    lfo2_pitch=0.0, lfo2_cutoff=0.0, lfo2_amp=0.0, lfo2_pw=0.0, lfo2_pan=0.0,
    formant=0.0, vowel=0.0, chorus=0.0, crush=0.0, decimate=0.0, post_drive=0.0, post_lpf=18000.0, hpf=25.0, low_shelf=0.0, hiss=0.0,
    delay_wet=0.0, delay_time='3/16', delay_fb=0.35, delay_pingpong=True, delay_lpf=3500.0,
    reverb_wet=0.0, reverb_size=0.5, reverb_damp=0.5, reverb_type='zita',
    width=1.0, gain=1.0, normalize=0.5,
    character=0.5, phaser=0.0, phaser_rate=0.25, phaser_fb=0.6, vowel_env=0.0, lfo1_vowel=0.0, lfo2_vowel=0.0,
    tape=0.0, pluck_damp=0.5, pluck_bright=0.6,
    split=0.0,   # mrmustard 11-26 brief §5: 115 Hz split: mono dry sub below, saturated mids above; 0 = off
)
# every continuous param a song.yml sweep may drive per sample
CURVABLE = ['cutoff', 'reso', 'envmod', 'drive', 'keytrack', 'osc2_mix', 'sub', 'noise', 'pw', 'detune',
            'osc1_index', 'osc2_index', 'transpose', 'fine', 'accent', 'vel_to',
            'lfo1_depth', 'lfo2_depth', 'lfo1_rate', 'lfo2_rate',
            'formant', 'vowel', 'chorus', 'crush', 'decimate', 'post_drive', 'post_lpf', 'hpf', 'low_shelf', 'hiss',
            'delay_wet', 'delay_fb', 'reverb_wet', 'width', 'gain', 'character', 'phaser', 'vowel_env', 'tape',
            'pluck_damp', 'pluck_bright']
ALIASES = {'attack': ['a'], 'decay': ['d', 'fd'], 'sustain': ['s'], 'release': ['r', 'fr'], 'room': ['reverb_wet'],
           'delay': ['delay_wet'], 'feedback': ['delay_fb'], 'res': ['reso'], 'resonance': ['reso'], 'lpf': ['cutoff'],
           'type': ['filter'], 'wave': ['osc1'], 'porta': ['glide'], 'reverb': ['reverb_wet']}

PRESETS = {
    'acid303': dict(osc1='saw', filter='diode', cutoff=330, reso=0.84, envmod=3.4, keytrack=0.25, drive=0.55,
                    a=0.002, d=1.4, s=0.35, r=0.015, fa=0.001, fd=0.28, fs=0.0, fr=0.05, accent=0.85, accent_decay=0.22,
                    vel_to=0.0, mono=True, slide=0.06, post_drive=0.35, delay_wet=0.16, delay_time='3/16', delay_fb=0.38,
                    delay_lpf=2500, reverb_wet=0.07, hpf=35),
    'reese': dict(osc1='saw', unison=2, detune=16, spread=0.35, osc2='saw', osc2_cents=-11, osc2_mix=0.45, sub=0.55,
                  filter='ladder', cutoff=520, reso=0.22, envmod=0.6, fd=0.6, fs=0.4, keytrack=0.4, drive=0.5,
                  a=0.004, d=1.0, s=1.0, r=0.07, mono=True, glide=0.025, lfo1_shape='tri', lfo1_rate='2bars',
                  lfo1_cutoff=0.9, chorus=0.25, post_drive=0.3, vel_to=0.1),
    'hoover': dict(osc1='supersaw', unison=5, detune=38, spread=0.8, osc2='pulse', osc2_semi=-12, osc2_mix=0.45, pw=0.3,
                   lfo2_shape='sine', lfo2_rate=0.8, lfo2_pw=0.18, pitch_env=-4, pitch_time=0.16,
                   filter='lp12', cutoff=3200, reso=0.15, envmod=1.0, fd=0.35, fs=0.6, keytrack=0.2,
                   a=0.004, d=0.4, s=0.9, r=0.25, mono=True, glide=0.11, chorus=0.85, drive=0.35, post_drive=0.2,
                   reverb_wet=0.18, reverb_size=0.6, width=1.2),
    'supersaw_lead': dict(osc1='supersaw', unison=7, detune=26, spread=0.9, osc2='saw', osc2_semi=12, osc2_mix=0.22,
                          filter='lp12', cutoff=5200, reso=0.1, envmod=0.8, fd=0.45, fs=0.6, keytrack=0.3,
                          a=0.004, d=0.4, s=0.85, r=0.35, chorus=0.2, delay_wet=0.22, delay_time='1/8d', delay_fb=0.35,
                          reverb_wet=0.28, reverb_size=0.7, width=1.25, vel_to=0.2),
    'trance_pluck': dict(osc1='supersaw', unison=5, detune=17, spread=0.75, filter='lp24', cutoff=420, reso=0.25,
                         envmod=4.6, keytrack=0.5, fa=0.001, fd=0.17, fs=0.0, fr=0.2, a=0.001, d=0.38, s=0.0, r=0.28,
                         delay_wet=0.3, delay_time='3/16', delay_fb=0.45, delay_lpf=4500, reverb_wet=0.3,
                         reverb_size=0.65, width=1.2, vel_to=0.4),
    'dub_stab': dict(osc1='saw', osc2='saw', osc2_cents=7, osc2_mix=0.5, filter='lp24', cutoff=520, reso=0.3,
                     envmod=3.0, keytrack=0.4, fa=0.001, fd=0.13, fs=0.0, fr=0.12, a=0.001, d=0.28, s=0.0, r=0.2,
                     delay_wet=0.55, delay_time='3/16', delay_fb=0.62, delay_lpf=1700, delay_pingpong=True,
                     reverb_wet=0.32, reverb_size=0.8, hpf=140, chorus=0.2, vel_to=0.3),
    'chord_stab_house': dict(osc1='saw', osc2='square', osc2_semi=12, osc2_mix=0.35, filter='korg35', cutoff=1300,
                             reso=0.32, envmod=2.4, keytrack=0.3, fa=0.001, fd=0.16, fs=0.12, fr=0.1,
                             a=0.001, d=0.22, s=0.25, r=0.12, chorus=0.3, drive=0.2, reverb_wet=0.17,
                             reverb_size=0.4, hpf=110, width=1.1, vel_to=0.3),
    'deep_pad': dict(osc1='supersaw', unison=5, detune=10, spread=0.85, osc2='tri', osc2_semi=-12, osc2_mix=0.3,
                     filter='lp24', cutoff=850, reso=0.15, envmod=1.0, keytrack=0.3, fa=1.5, fd=2.0, fs=0.6, fr=2.0,
                     a=1.2, d=1.0, s=0.9, r=2.2, lfo1_shape='sine', lfo1_rate=0.15, lfo1_cutoff=0.35,
                     chorus=0.5, reverb_wet=0.45, reverb_size=0.85, width=1.2, vel_to=0.1),
    'dark_pad': dict(osc1='supersaw', unison=5, detune=15, spread=0.85, osc2='saw', osc2_semi=-12, osc2_mix=0.4,
                     noise=0.03, filter='ladder', cutoff=420, reso=0.35, envmod=0.6, fa=2.0, fd=2.0, fs=0.7, fr=3.0,
                     keytrack=0.2, a=2.0, d=1.0, s=1.0, r=3.0, lfo2_shape='tri', lfo2_rate='4bars', lfo2_cutoff=0.8,
                     reverb_wet=0.55, reverb_size=0.9, reverb_type='jpverb', width=1.3, vel_to=0.0, chorus=0.25),
    'glass_pad': dict(osc1='fm', osc1_ratio=4.0, osc1_index=1.1, fm_env=0.5, fm_decay=2.2, osc2='tri', osc2_semi=12,
                      osc2_mix=0.35, filter='lp12', cutoff=7000, reso=0.08, envmod=0.0, keytrack=0.0,
                      a=0.7, d=2.0, s=0.8, r=2.5, chorus=0.6, delay_wet=0.2, delay_time='3/8', delay_fb=0.4,
                      reverb_wet=0.55, reverb_size=0.85, reverb_type='jpverb', width=1.3, vel_to=0.3),
    'warm_lead': dict(osc1='saw', osc2='pulse', pw=0.35, osc2_cents=6, osc2_mix=0.45, filter='oberheim', cutoff=1700,
                      reso=0.25, envmod=1.5, fd=0.3, fs=0.4, keytrack=0.5, a=0.01, d=0.3, s=0.8, r=0.25,
                      mono=True, glide=0.04, lfo1_shape='sine', lfo1_rate=5.2, lfo1_pitch=12, lfo1_delay=0.35,
                      drive=0.3, delay_wet=0.18, delay_time='1/8d', reverb_wet=0.2, vel_to=0.4),
    'singing_lead': dict(osc1='saw', osc2='saw', osc2_cents=5, osc2_mix=0.5, filter='lp12', cutoff=2600, reso=0.3,
                         envmod=0.6, fd=0.4, fs=0.5, keytrack=0.5, formant=0.45, vowel=0.0, mono=True, glide=0.09,
                         lfo1_shape='sine', lfo1_rate=5.5, lfo1_pitch=24, lfo1_delay=0.4, a=0.03, d=0.3, s=0.9, r=0.35,
                         delay_wet=0.15, delay_time='1/4', reverb_wet=0.3, reverb_size=0.7, vel_to=0.3),
    'fm_bell': dict(osc1='fm', osc1_ratio=2.76, osc1_index=2.4, fm_env=0.8, fm_decay=1.8, fm_fb=0.25, osc2='fm',
                    osc2_ratio=1.0, osc2_index=0.8, osc2_semi=-12, osc2_cents=6, osc2_mix=0.35, filter='lp12', cutoff=3800,
                    reso=0.15, envmod=0.8, fa=0.001, fd=0.9, fs=0.2, fr=1.2, keytrack=0.5, a=0.003, d=3.2, s=0.0, r=2.2,
                    lfo1_shape='sine', lfo1_rate=0.23, lfo1_pitch=6, chorus=0.3, tape=0.2, delay_wet=0.3, delay_time='3/8',
                    delay_fb=0.45, delay_lpf=2200, reverb_wet=0.5, reverb_size=0.9, reverb_type='jpverb', vel_to=0.6),
    'fm_bass': dict(osc1='fm', osc1_ratio=1.0, osc1_index=2.6, fm_env=0.8, fm_decay=0.22, sub=0.5, filter='lp24',
                    cutoff=2600, reso=0.1, envmod=0.0, keytrack=0.3, a=0.001, d=0.5, s=0.6, r=0.07, mono=True,
                    drive=0.3, post_drive=0.2, vel_to=0.5),
    'sub808': dict(osc1='sine', osc2='off', pitch_env=12, pitch_time=0.09, filter='lp24', cutoff=3000, reso=0.0,
                   envmod=0.0, keytrack=0.0, a=0.001, d=2.4, s=0.45, r=0.25, mono=True, glide=0.07, legato=True,
                   post_drive=0.55, vel_to=0.2, hpf=22),
    'wobble': dict(osc1='supersaw', unison=3, detune=12, spread=0.4, osc2='square', osc2_semi=-12, osc2_mix=0.5,
                   sub=0.6, filter='lp24', cutoff=700, reso=0.45, envmod=0.0, keytrack=0.2, drive=0.6,
                   lfo1_shape='sine', lfo1_rate='1/8', lfo1_cutoff=2.8, a=0.003, d=0.3, s=1.0, r=0.05,
                   mono=True, post_drive=0.4, vel_to=0.0),
    'funk_bass': dict(osc1='pulse', pw=0.4, osc2='saw', osc2_cents=-6, osc2_mix=0.4, sub=0.4, filter='lp24',
                      cutoff=280, reso=0.45, envmod=2.7, keytrack=0.3, fa=0.001, fd=0.14, fs=0.1, fr=0.05,
                      a=0.002, d=0.3, s=0.7, r=0.05, mono=True, slide=0.05, accent=0.6, vel_to=0.5, drive=0.25),
    'slap_bass': dict(osc1='saw', osc2='fm', osc2_ratio=2.0, osc2_index=3.0, fm_env=1.0, fm_decay=0.07, osc2_mix=0.4,
                      noise=0.03, filter='lp12', cutoff=620, reso=0.3, envmod=3.4, keytrack=0.4, fa=0.001, fd=0.09,
                      fs=0.25, fr=0.05, a=0.001, d=0.5, s=0.5, r=0.06, mono=True, accent=0.7, vel_to=0.7,
                      post_drive=0.15),
    'organ': dict(osc1='sine', osc2='sine', osc2_semi=12, osc2_mix=0.42, sub=0.65, filter='off', a=0.004, d=0.1,
                  s=1.0, r=0.05, lfo1_shape='sine', lfo1_rate=6.4, lfo1_amp=0.12, lfo1_pan=0.3, chorus=0.6,
                  drive=0.25, post_drive=0.25, reverb_wet=0.2, vel_to=0.0, noise=0.006),
    'brass': dict(osc1='saw', osc2='saw', osc2_cents=8, osc2_mix=0.5, filter='oberheim', cutoff=800, reso=0.1,
                  envmod=2.1, keytrack=0.4, fa=0.06, fd=0.5, fs=0.5, fr=0.2, a=0.04, d=0.3, s=0.9, r=0.2,
                  lfo1_shape='sine', lfo1_rate=5.0, lfo1_pitch=8, lfo1_delay=0.4, chorus=0.2, reverb_wet=0.25,
                  vel_to=0.6, voices=4),
    'strings': dict(osc1='supersaw', unison=5, detune=14, spread=0.9, osc2='saw', osc2_semi=12, osc2_mix=0.2,
                    filter='lp12', cutoff=3400, reso=0.05, envmod=0.5, fa=0.5, fd=1.0, fs=0.7, keytrack=0.3,
                    a=0.45, d=0.5, s=0.9, r=0.9, lfo1_shape='sine', lfo1_rate=4.8, lfo1_pitch=6, lfo1_delay=0.5,
                    chorus=0.8, reverb_wet=0.4, reverb_size=0.75, width=1.2, vel_to=0.2, hpf=90),
    'choir_ah': dict(osc1='supersaw', unison=3, detune=10, spread=0.7, osc2='pulse', pw=0.3, osc2_mix=0.3,
                     noise=0.03, filter='lp12', cutoff=3200, reso=0.05, envmod=0.0, formant=0.9, vowel=0.0,
                     a=0.5, d=0.5, s=1.0, r=1.0, lfo1_shape='sine', lfo1_rate=4.5, lfo1_pitch=9, lfo1_delay=0.5,
                     chorus=0.6, reverb_wet=0.5, reverb_size=0.8, width=1.2, vel_to=0.1),
    'arp_pluck': dict(osc1='pulse', pw=0.3, osc2='saw', osc2_cents=9, osc2_mix=0.4, filter='lp24', cutoff=650,
                      reso=0.35, envmod=3.5, keytrack=0.6, fa=0.001, fd=0.12, fs=0.0, fr=0.1, a=0.001, d=0.26, s=0.0,
                      r=0.2, delay_wet=0.3, delay_time='3/16', delay_fb=0.4, reverb_wet=0.25, vel_to=0.4),
    'chiptune_square': dict(osc1='pulse', pw=0.25, filter='off', a=0.001, d=0.12, s=0.75, r=0.02,
                            lfo1_shape='tri', lfo1_rate=6.0, lfo1_pitch=18, lfo1_delay=0.2, lfo2_shape='square',
                            lfo2_rate='1/16', lfo2_pw=0.12, crush=0.5, decimate=0.35, delay_wet=0.12,
                            delay_time='1/8', delay_fb=0.25, vel_to=0.2),
    'lofi_keys': dict(osc1='fm', osc1_ratio=1.0, osc1_index=0.9, fm_env=0.7, fm_decay=1.0, osc2='tri', osc2_semi=12,
                      osc2_mix=0.22, filter='lp12', cutoff=2200, reso=0.05, envmod=0.4, fd=0.6, keytrack=0.3,
                      a=0.006, d=1.6, s=0.3, r=0.4, lfo1_shape='sine', lfo1_rate=0.55, lfo1_pitch=14,
                      lfo2_shape='sine', lfo2_rate=7.0, lfo2_pitch=4, post_lpf=4200, crush=0.25, decimate=0.12,
                      post_drive=0.25, hiss=0.25, chorus=0.3, reverb_wet=0.25, vel_to=0.5),
    'rhodes_ish': dict(osc1='fm', osc1_ratio=1.0, osc1_index=1.8, fm_env=0.9, fm_decay=0.9, osc2='fm', osc2_ratio=14.0,
                       osc2_index=0.9, osc2_mix=0.22, filter='lp12', cutoff=6000, reso=0.0, envmod=0.0,
                       a=0.001, d=2.8, s=0.15, r=0.35, lfo1_shape='sine', lfo1_rate=4.5, lfo1_amp=0.25,
                       lfo1_pan=0.45, chorus=0.2, reverb_wet=0.2, vel_to=0.7, post_drive=0.1),
    'drone': dict(osc1='supersaw', unison=3, detune=6, spread=0.8, osc2='saw', osc2_semi=7, osc2_mix=0.35, sub=0.3,
                  noise=0.02, filter='ladder', cutoff=600, reso=0.4, envmod=0.0, keytrack=0.2,
                  lfo1_shape='tri', lfo1_rate=0.05, lfo1_cutoff=1.2, lfo2_shape='s&h', lfo2_rate='2bars',
                  lfo2_cutoff=0.4, a=3.0, d=1.0, s=1.0, r=4.0, delay_wet=0.2, delay_time='3/8', delay_fb=0.5,
                  reverb_wet=0.6, reverb_size=0.95, reverb_type='jpverb', width=1.3, vel_to=0.0),
    'riser_tone': dict(osc1='supersaw', unison=7, detune=35, spread=0.9, noise=0.3, filter='lp12', cutoff=280,
                       reso=0.4, envmod=5.5, fa=6.0, fd=1.0, fs=1.0, fr=1.0, pitch_env=-12, pitch_time=6.0,
                       a=2.5, d=1.0, s=1.0, r=1.0, lfo1_shape='sine', lfo1_rate=8.0, lfo1_amp=0.3,
                       delay_wet=0.3, delay_time='1/8', reverb_wet=0.5, reverb_size=0.8, width=1.3, vel_to=0.0),
    # --- psychedelic / progressive / funky house & techno (Grouch, Dirty Hippie, Nervasystem, Electrypnose, Daft Punk)
    'psy_rolling_bass': dict(osc1='fm', osc1_ratio=2.0, osc1_index=1.6, fm_env=1.0, fm_decay=0.06, osc2='sine', osc2_mix=0.0,
                             sub=0.3, filter='lp24', cutoff=110, reso=0.12, envmod=3.1, keytrack=0.3, fa=0.002, fd=0.085, fs=0.0, fr=0.03,
                             a=0.001, d=0.12, s=0.0, r=0.03, drive=0.0, character=0.0, vel_to=0.6, hpf=30, post_drive=0.0, voices=2),
    'squelch_acid_psy': dict(osc1='saw', filter='diode', cutoff=700, reso=0.95, envmod=3.0, keytrack=0.5, drive=0.32,
                             a=0.002, d=1.2, s=0.4, r=0.02, fa=0.001, fd=0.3, fs=0.02, fr=0.05, accent=0.95, mono=True,
                             slide=0.07, lfo1_shape='tri', lfo1_rate='4bars', lfo1_cutoff=1.4, lfo2_shape='sine',
                             lfo2_rate=0.11, lfo2_cutoff=0.5, phaser=0.3, phaser_rate='2bars', post_drive=0.28,
                             delay_wet=0.22, delay_time='3/16', delay_fb=0.45, delay_lpf=2400, reverb_wet=0.12,
                             character=0.6, vel_to=0.0, hpf=40),
    'daft_filter_chords': dict(osc1='saw', osc2='pulse', pw=0.4, osc2_semi=12, osc2_mix=0.35, osc2_cents=4,
                               filter='lp24', cutoff=1100, reso=0.38, envmod=0.6, fd=0.15, fs=0.6, keytrack=0.2,
                               lfo1_shape='square', lfo1_rate='1/16', lfo1_amp=0.55, lfo2_shape='sine',
                               lfo2_rate='8bars', lfo2_cutoff=1.9, a=0.002, d=0.3, s=0.85, r=0.08, phaser=0.5,
                               phaser_rate='2bars', chorus=0.3, tape=0.35, crush=0.18, decimate=0.2, post_lpf=10000,
                               post_drive=0.35, hpf=140, character=0.75, vel_to=0.2, reverb_wet=0.1),
    'talkbox_lead': dict(osc1='saw', osc2='pulse', pw=0.3, osc2_mix=0.4, osc2_cents=-5, filter='lp12', cutoff=4200,
                         reso=0.1, envmod=0.0, formant=1.0, vowel=4.0, vowel_env=-4.0, fa=0.07, fd=0.35, fs=0.3,
                         fr=0.15, mono=True, glide=0.05, a=0.01, d=0.3, s=0.9, r=0.12, lfo1_shape='sine',
                         lfo1_rate=5.4, lfo1_pitch=14, lfo1_delay=0.3, drive=0.5, post_drive=0.3,
                         delay_wet=0.16, delay_time='1/8d', reverb_wet=0.15, character=0.55, vel_to=0.3),
    'psy_lead_gliss': dict(osc1='supersaw', unison=5, detune=22, spread=0.8, osc2='saw', osc2_semi=12, osc2_mix=0.25,
                           filter='lp12', cutoff=3600, reso=0.3, envmod=0.9, fd=0.4, fs=0.5, keytrack=0.3,
                           mono=True, glide=0.13, lfo1_shape='sine', lfo1_rate=5.6, lfo1_pitch=16, lfo1_delay=0.3,
                           a=0.01, d=0.3, s=0.85, r=0.3, phaser=0.25, phaser_rate=0.15, drive=0.35,
                           delay_wet=0.38, delay_time='3/16', delay_fb=0.55, delay_lpf=3000, reverb_wet=0.3,
                           reverb_size=0.7, width=1.25, character=0.6, vel_to=0.2),
    'bubbling_fm_texture': dict(osc1='fm', osc1_ratio=1.5, osc1_index=3.2, fm_env=1.0, fm_decay=0.14, fm_fb=0.9,
                                pitch_env=14, pitch_time=0.025, filter='bp', cutoff=1100, reso=0.78, keytrack=0.8, envmod=2.2,
                                fa=0.02, fd=0.11, fs=0.0, fr=0.08, a=0.002, d=0.22, s=0.0, r=0.12,
                                lfo1_shape='s&h', lfo1_rate='1/16', lfo1_pan=0.75, lfo2_shape='smooth', lfo2_rate='1/8d',
                                lfo2_cutoff=1.1, phaser=0.35, phaser_rate='1bars', phaser_fb=0.55, delay_wet=0.45,
                                delay_time='3/16', delay_fb=0.55, delay_lpf=2600, reverb_wet=0.3, reverb_size=0.7,
                                character=0.55, vel_to=0.7, voices=6, hpf=180),
    'organic_pluck': dict(osc1='pluck', pluck_damp=0.45, pluck_bright=0.6, osc2='pluck', osc2_cents=7, osc2_mix=0.3,
                          filter='lp12', cutoff=5500, reso=0.05, envmod=0.0, keytrack=0.2, a=0.001, d=3.0, s=1.0,
                          r=0.35, chorus=0.15, delay_wet=0.15, delay_time='3/16', delay_fb=0.3, reverb_wet=0.25,
                          character=0.4, vel_to=0.5, hpf=80),
    'dub_chord_wash': dict(osc1='saw', osc2='saw', osc2_cents=9, osc2_mix=0.5, sub=0.0, filter='lp24', cutoff=650,
                           reso=0.3, envmod=2.2, keytrack=0.4, fa=0.002, fd=0.2, fs=0.1, fr=0.2, a=0.002, d=0.4,
                           s=0.1, r=0.35, lfo2_shape='tri', lfo2_rate='8bars', lfo2_cutoff=0.7, chorus=0.5, tape=0.25,
                           delay_wet=0.6, delay_time='3/16', delay_fb=0.7, delay_lpf=1400, reverb_wet=0.5,
                           reverb_size=0.9, reverb_type='jpverb', hpf=220, width=1.3, character=0.6, vel_to=0.3),
    'vocal_formant_pad': dict(osc1='supersaw', unison=5, detune=12, spread=0.8, osc2='pulse', pw=0.35, osc2_mix=0.3,
                              noise=0.02, filter='lp12', cutoff=4000, envmod=0.0, formant=0.85, vowel=1.0,
                              lfo2_shape='tri', lfo2_rate='4bars', lfo2_vowel=1.5, lfo1_shape='sine', lfo1_rate=4.6,
                              lfo1_pitch=8, lfo1_delay=0.6, a=0.8, d=0.5, s=1.0, r=1.5, chorus=0.5, reverb_wet=0.5,
                              reverb_size=0.85, width=1.25, character=0.5, vel_to=0.1),
    'wobbly_tape_keys': dict(osc1='fm', osc1_ratio=1.0, osc1_index=1.5, fm_env=0.85, fm_decay=0.8, osc2='sine',
                             osc2_semi=12, osc2_mix=0.15, filter='lp12', cutoff=3500, reso=0.05, envmod=0.3,
                             a=0.003, d=2.2, s=0.2, r=0.35, lfo1_shape='sine', lfo1_rate=4.0, lfo1_amp=0.2,
                             tape=0.85, hiss=0.35, post_lpf=5200, crush=0.1, post_drive=0.3, chorus=0.25,
                             reverb_wet=0.22, character=0.75, vel_to=0.6),
}
FORMANTS = [(800, 1150, 2900), (400, 1600, 2700), (350, 1700, 2700), (450, 800, 2830), (325, 700, 2530)]  # a e i o u

# ---------------------------------------------------------------- params
def _flatten(raw):
    out = {}
    for k, v in (raw or {}).items():
        if k in ('lfo1', 'lfo2') and isinstance(v, dict):
            for kk, vv in v.items(): out[f'{k}_{kk}'] = vv
        elif k == 'amp' and isinstance(v, (list, tuple)): out.update(zip(['a', 'd', 's', 'r'], v))
        elif k == 'fenv' and isinstance(v, (list, tuple)): out.update(zip(['fa', 'fd', 'fs', 'fr'], v))
        elif k in ('delay', 'reverb') and isinstance(v, dict):
            for kk, vv in v.items(): out[f'{k}_{kk}'] = vv
        elif k in ALIASES and not isinstance(v, dict):
            for kk in ALIASES[k]: out.setdefault(kk, v)
        else: out[k] = v
    return out

MACROS = ('tone', 'motion', 'grit', 'space', 'weight')
CTRL = ('sr', 'bpm', 'bar', 'step', 'seed', 'curves', 'preset', 'morph', 'explore') + MACROS

def resolve(p):
    """defaults < preset|morph < explore < macros < explicit. Scalars only (mean of any curve). -> (merged, explicit keys)."""
    m, ex, _, _ = build(p, {}, 0)
    return m, ex

def _legacy(p):
    p = dict(p)
    if isinstance(p.get('tone'), (int, float)) and float(p['tone']) > 1.5: p['post_lpf'] = p.pop('tone')   # old Hz meaning
    return p

def build(p, ucurves, n, side=None):
    """The whole param pipeline. ucurves: song.yml sweeps {param: array}. Returns (m scalars, explicit, curves{param: array}, dual)
    dual = a morph whose discrete params differ and whose amount crosses 0.5 (synth renders both sides and crossfades)."""
    p = _legacy(p)
    ex = _flatten({k: v for k, v in p.items() if k not in CTRL})
    explicit = set(ex) | {ALIASES.get(k, [k])[0] for k in ucurves}
    ctl = {k: p[k] for k in MACROS + ('morph', 'explore', 'preset') if k in p}
    for k, a in ucurves.items():
        if k in MACROS or k == 'morph': ctl[k] = a
    # base: preset or morph
    dual = False
    if 'morph' in ctl and 'morph' in p and isinstance(p['morph'], (list, tuple)):
        A, B, t0 = (list(p['morph']) + [0.5])[:3]
        t = ctl['morph'] if not isinstance(ctl['morph'], (list, tuple)) else float(t0)
        if isinstance(t, np.ndarray): t = np.clip(np.where(t == 0, float(t0), t), 0, 1)   # unswept sections hold the yml amount
        base, dual = _morph(_preset(A), _preset(B), t, side)
        pname = A if float(np.mean(t)) < 0.5 else B
    else:
        pname = p.get('preset', '')
        base = _preset(pname)
    # explore
    e = p.get('explore')
    if isinstance(e, dict) and float(e.get('amount', 0.5)) > 0:
        rng = np.random.default_rng(int(e.get('seed', 1)) * 7919 + 17)
        amt = float(np.sqrt(min(1.0, float(e.get('amount', 0.5)))))   # perceptual: .25 -> .5 of the reach (linear made .2-.4 inaudible); >1 clamps
        for k, (kind, sc) in sorted(EXPLORE.items()):
            u = float(rng.uniform(-1, 1)) * amt
            v = base.get(k)
            if k in explicit or isinstance(v, (str, bool)) or v is None: continue
            base[k] = _clip(k, _op(kind, v, sc, u), pname)
    # macros
    span = MACRO_SPAN.get(pname, {})
    for mac in MACROS:
        if mac not in ctl: continue
        x = ctl[mac]
        if isinstance(x, np.ndarray): x = np.where(x == 0, float(p.get(mac, 0.5)) if isinstance(p.get(mac), (int, float)) else 0.5, x) if mac not in p else x
        u = (np.clip(np.asarray(x, np.float64) if isinstance(x, np.ndarray) else float(x), 0, 1) - 0.5) * 2 * span.get(mac, 1.0)
        for k, kind, amt in MACRO_MAP[mac]:
            v = base.get(k)
            if k in explicit or isinstance(v, (str, bool)) or v is None: continue
            if k in ('unison', 'unison2'):
                if v: base[k] = int(np.clip(round(v + amt * float(np.mean(u))), 1, 9))
                continue
            base[k] = _clip(k, _op(kind, v, amt, u), pname)
    base.update(ex)
    if base['osc1'] == 'supersaw' and not base['unison']: base['unison'] = 7
    if base['osc2'] == 'supersaw' and not base['unison2']: base['unison2'] = 7
    m, curves = {}, {}
    for k, v in base.items():
        if isinstance(v, np.ndarray):
            if k in CURVABLE and n and len(v) >= n and float(np.ptp(v)) > 1e-6: curves[k] = v[:n].astype(np.float32)
            m[k] = float(np.mean(v))
        else: m[k] = v
    for k in ('unison', 'unison2', 'voices'): m[k] = int(round(float(m[k])))
    return m, explicit, curves, dual

def _preset(name):
    if name and name not in PRESETS: raise ValueError(f"synth: unknown preset {name!r}; have {sorted(PRESETS)}")
    m = dict(DEFAULTS); m.update(PRESETS.get(name, {}))
    return m

LOGI = {'cutoff', 'post_lpf', 'hpf', 'delay_lpf', 'a', 'd', 'r', 'fa', 'fd', 'fr', 'fm_decay', 'glide', 'slide',
        'lfo1_rate', 'lfo2_rate', 'phaser_rate', 'pitch_time', 'accent_decay'}
DISCRETE_NUM = {'unison', 'unison2', 'voices', 'osc1_ratio', 'osc2_ratio', 'osc2_semi', 'transpose'}

def _morph(A, B, t, side):
    """interpolate every continuous param A->B by t (scalar or per-sample); discrete switch at 0.5."""
    tm = float(np.mean(t)); dual = False; out = {}
    for k in set(A) | set(B):
        a, b = A.get(k, DEFAULTS.get(k)), B.get(k, DEFAULTS.get(k))
        if k.endswith('_rate') and (isinstance(a, str) or isinstance(b, str)):
            try: a, b = _rate(a, 132.0) if isinstance(a, str) else a, _rate(b, 132.0) if isinstance(b, str) else b
            except Exception: pass
        num = all(isinstance(z, (int, float)) and not isinstance(z, bool) for z in (a, b))
        if num and k not in DISCRETE_NUM:
            if a == b: out[k] = a; continue
            if k in LOGI and a > 0 and b > 0: out[k] = a * (b / a) ** t
            else: out[k] = a + (b - a) * t
            if not isinstance(out[k], np.ndarray): out[k] = float(out[k])
        else:
            if a != b and isinstance(t, np.ndarray) and t.min() < 0.5 < t.max(): dual = True
            pick = (side == 'B') if side else tm >= 0.5
            out[k] = b if pick else a
    return out, dual

def _op(kind, v, amt, u):
    if kind == 'oct': return v * 2.0 ** (amt * u)
    if kind == 'add': return v + amt * u
    if kind == 'mul': return v * (1 + amt * u)
    if kind == 'up': return v + amt * np.maximum(u, 0)
    if kind == 'down': return v + amt * np.minimum(u, 0)
    raise ValueError(kind)

def _clip(k, v, pname):
    lo, hi = PRESET_RANGES.get(pname, {}).get(k, RANGES.get(k, (-1e9, 1e9)))
    return np.clip(v, lo, hi) if isinstance(v, np.ndarray) else float(min(hi, max(lo, v)))

# safe ranges every macro / explore result is clamped into (per param; PRESET_RANGES narrows per preset)
RANGES = dict(cutoff=(45, 15000), reso=(0, 0.93), envmod=(-6, 7), keytrack=(0, 1), drive=(0, 1), post_drive=(0, 1),
              fd=(0.012, 4), d=(0.02, 8), detune=(0, 55), spread=(0, 1), osc2_cents=(-30, 30), osc2_mix=(0, 0.85),
              sub=(0, 0.9), pw=(0.1, 0.9), noise=(0, 0.25), osc1_index=(0, 9), osc2_index=(0, 9), fm_decay=(0.02, 4), fm_fb=(0, 1.5),
              chorus=(0, 1), phaser=(0, 0.9), delay_wet=(0, 0.7), delay_fb=(0, 0.82), reverb_wet=(0, 0.75),
              reverb_size=(0.15, 0.97), width=(0.5, 1.5), character=(0, 1), lfo1_depth=(0, 2), lfo2_depth=(0, 2),
              lfo1_cutoff=(-4, 4), lfo2_cutoff=(-4, 4), lfo1_pitch=(-40, 40), lfo2_pitch=(-40, 40), lfo1_rate=(0.02, 20),
              lfo2_rate=(0.02, 20), crush=(0, 0.6), decimate=(0, 0.5), hiss=(0, 0.45), tape=(0, 1), post_lpf=(900, 18500),
              hpf=(18, 420), low_shelf=(-5, 5), delay_lpf=(600, 9000), pluck_bright=(0, 1), pluck_damp=(0, 1),
              vowel=(0, 4), formant=(0, 1))
PRESET_RANGES = {
    'psy_rolling_bass': dict(cutoff=(90, 420), reso=(0.0, 0.15), fd=(0.04, 0.14), delay_wet=(0, 0.08), reverb_wet=(0, 0.06)),
    'sub808': dict(cutoff=(1200, 6000), post_drive=(0.2, 0.8), reverb_wet=(0, 0.05), delay_wet=(0, 0.05)),
    'acid303': dict(cutoff=(150, 1400), reso=(0.6, 0.93)), 'squelch_acid_psy': dict(cutoff=(180, 1600), reso=(0.65, 0.93)),
    'funk_bass': dict(cutoff=(140, 900), reverb_wet=(0, 0.12)), 'fm_bass': dict(reverb_wet=(0, 0.08)),
    'reese': dict(cutoff=(220, 1800)), 'organ': dict(drive=(0, 0.6)),
}
# what each macro moves: (param, kind, amount at the knob's end). kind: oct (x 2^amt), add, mul (x 1+amt), up/down (one side only)
MACRO_MAP = {
    'tone':   [('cutoff', 'oct', 1.4), ('envmod', 'mul', 0.3), ('post_lpf', 'oct', 1.0), ('osc1_index', 'mul', 0.45),
               ('osc2_index', 'mul', 0.45), ('pluck_bright', 'add', 0.25), ('delay_lpf', 'oct', 0.8), ('hpf', 'oct', 0.4),
               ('vowel', 'add', 0.6)],
    'motion': [('lfo1_depth', 'mul', 0.85), ('lfo2_depth', 'mul', 0.85), ('character', 'add', 0.3), ('fd', 'oct', 0.9),
               ('fm_decay', 'oct', 0.6), ('chorus', 'add', 0.22), ('phaser', 'mul', 0.6), ('tape', 'mul', 0.5),
               ('lfo1_rate', 'oct', 0.35), ('lfo2_rate', 'oct', 0.35)],
    'grit':   [('drive', 'add', 0.35), ('post_drive', 'add', 0.3), ('character', 'add', 0.35), ('crush', 'up', 0.16),
               ('decimate', 'up', 0.08), ('hiss', 'up', 0.1), ('noise', 'up', 0.025), ('reso', 'add', 0.06)],
    'space':  [('reverb_wet', 'add', 0.3), ('delay_wet', 'add', 0.22), ('reverb_size', 'add', 0.25),
               ('delay_fb', 'add', 0.15), ('width', 'add', 0.25)],
    'weight': [('sub', 'add', 0.35), ('detune', 'mul', 0.55), ('unison', 'add', 2), ('spread', 'add', 0.2),
               ('hpf', 'oct', -1.3), ('low_shelf', 'add', 3.5), ('osc2_mix', 'add', 0.08)],
}
# per preset: how far each macro reaches (1 = full map above). Basses stay dry, 808 keeps its tone, pads open wide.
_B = dict(space=0.3)
MACRO_SPAN = {
    'acid303': dict(space=0.6, weight=0.6), 'reese': dict(space=0.4), 'fm_bass': dict(_B, tone=0.7), 'sub808': dict(tone=0.3, space=0.15, weight=0.5, motion=0.4),
    'funk_bass': dict(_B), 'slap_bass': dict(_B), 'wobble': dict(space=0.4), 'psy_rolling_bass': dict(space=0.2, weight=0.5, motion=0.5),
    'squelch_acid_psy': dict(space=0.7), 'organ': dict(tone=0.6), 'organic_pluck': dict(grit=0.6), 'chiptune_square': dict(weight=0.5),
    'deep_pad': dict(tone=0.8), 'dark_pad': dict(tone=0.8), 'drone': dict(tone=0.8),
}
# explore: per param (kind, reach at amount 1); clamped into RANGES / PRESET_RANGES
EXPLORE = dict(cutoff=('oct', 0.75), reso=('add', 0.14), envmod=('mul', 0.35), fd=('oct', 0.55), d=('oct', 0.4),
               drive=('add', 0.2), post_drive=('add', 0.15), detune=('mul', 0.4), spread=('add', 0.15),
               osc2_cents=('add', 6), osc2_mix=('add', 0.15), sub=('mul', 0.4), pw=('add', 0.12), keytrack=('add', 0.15),
               osc1_index=('mul', 0.4), osc2_index=('mul', 0.4), fm_decay=('oct', 0.5), chorus=('add', 0.15),
               phaser=('mul', 0.4), delay_wet=('mul', 0.4), reverb_wet=('mul', 0.35), character=('add', 0.2),
               lfo1_cutoff=('mul', 0.4), lfo2_cutoff=('mul', 0.4), lfo1_pitch=('mul', 0.3), vowel=('add', 0.7),
               pluck_bright=('add', 0.2), tape=('mul', 0.4))

def beats_to_s(v, bpm):
    """'1/4' quarter, '1/8d' dotted, '1/8t' triplet, '3/16', '2bars', '1bar', '1/2.' ; a number = seconds-free Hz/sec caller's choice."""
    s = str(v).strip().lower()
    m = re.fullmatch(r'(\d+(?:\.\d+)?)\s*bars?', s)
    if m: return float(m.group(1)) * 4 * 60.0 / bpm
    m = re.fullmatch(r'(\d+)/(\d+)([dt.]?)', s)
    if not m: raise ValueError(f'synth: bad tempo value {v!r}')
    w = float(m.group(1)) / float(m.group(2)) * 4 * 60.0 / bpm
    return w * (1.5 if m.group(3) in ('d', '.') else 2 / 3 if m.group(3) == 't' else 1)

def _rate(v, bpm): return float(v) if isinstance(v, (int, float)) else 1.0 / beats_to_s(v, bpm)

def _f(x):
    x = float(x)
    if x == 0: return '0.0'
    s = '%.9f' % x if abs(x) < 1e-3 else '%.8g' % x
    if 'e' in s: s = '%.12f' % x
    return s if '.' in s else s + '.0'

# ---------------------------------------------------------------- Faust generation
LIB = '''
import("stdfaust.lib");
vglide(x) = abs(x) : si.smooth(select2(x < 0, 0.0, exp(-1.0/(0.02*ma.SR))));
ph(f, p0) = (+(f/ma.SR) : ma.frac) ~ _ : +(p0) : ma.frac;
blep(t,dt) = ba.if(t<dt, 2*(t/dt)-(t/dt)*(t/dt)-1, ba.if(t>1-dt, ((t-1)/dt)*((t-1)/dt)+2*((t-1)/dt)+1, 0.0));
dtf(f) = max(0.000001, min(0.45, f/ma.SR));
bsaw(t,dt) = 2*t-1-blep(t,dt);
wsaw(f,p0) = bsaw(ph(f,p0), dtf(f));
wpulse(f,p0,w) = 0.5*(bsaw(t,dt) - bsaw(ma.frac(t+w),dt)) with { t = ph(f,p0); dt = dtf(f); };
wtri(f,p0) = 4*abs(ph(f,p0)-0.5)-1;
wsine(f,p0) = sin(2*ma.PI*ph(f,p0));
fbsin(fr, fb) = loop ~ _ with { loop(y) = sin(2*ma.PI*ph(fr,0.0) + fb*y); };
wfm(f,p0,r,i,fb) = sin(2*ma.PI*ph(f,p0) + i*fbsin(f*r, fb));
lat(t,x) = loop ~ _ with { loop(prev) = select2(r, prev, x); r = (t>0) & (t' <= 0); };
nf(c) = max(0.0, min(0.995, log10(c/20.0)/3.0));
rnd(sd) = (+(sd)~*(1103515245))/2147483647.0;
drift(r, sd) = lat(ph(r, 0.0) < 0.5, rnd(sd)) : si.smooth(ba.tau2pole(0.6/r));
sat(x, k) = ma.tanh(x*(1+k*4.0))/(1+k*1.6) + 0.04*k*x*x;
'''

def _lfo_code(i, m, P, bpm, rng):
    shape = str(m[f'lfo{i}_shape']).lower()
    rate = P(f'lfo{i}_rate') if f'lfo{i}_rate' in P.curved else _f(_rate(m[f'lfo{i}_rate'], bpm))
    t = f'ph({rate}, 0.0)'
    if shape == 'sine': e = f'sin(2*ma.PI*{t})'
    elif shape == 'tri': e = f'(4*abs(ma.frac({t}+0.25)-0.5)-1)'
    elif shape in ('saw', 'rampup'): e = f'(2*{t}-1)'
    elif shape in ('rampdown', 'sawdown'): e = f'(1-2*{t})'
    elif shape == 'square': e = f'select2({t}<0.5, -1.0, 1.0)'
    elif shape in ('s&h', 'sh', 'random'):
        sd = int(rng.integers(1, 1 << 20))
        e = f'lat(({t}) < 0.5, (+({sd})~*(1103515245))/2147483647.0)'
    elif shape == 'smooth':
        sd = int(rng.integers(1, 1 << 20))
        e = f'(lat(({t}) < 0.5, (+({sd})~*(1103515245))/2147483647.0) : si.smooth(ba.tau2pole(0.25/{rate})))'
    else: raise ValueError(f'synth: bad lfo shape {shape!r}')
    return f'lfo{i} = {e} * {P(f"lfo{i}_depth")};'

class _P:
    def __init__(self, m, curved): self.m, self.curved = m, curved
    def __call__(self, k): return f'c_{k}' if k in self.curved else _f(self.m[k])

def _osc_code(kind, fexpr, m, P, rng, which, uni):
    """returns (list of (expr, gainL, gainR))"""
    if kind in ('off', 'none', None): return []   # an oscillator switched off adds no voice
    U = max(1, int(uni)) if kind in ('saw', 'square', 'pulse', 'tri', 'supersaw', 'sine') else 1
    voices = []
    for u in range(U):
        x = 0.0 if U == 1 else -1 + 2 * u / (U - 1)
        cents = f'{P("detune")}*{_f(x * (0.55 + 0.45 * abs(x)))}'
        ff = fexpr if U == 1 else f'({fexpr})*pow(2.0, {cents}/1200.0)'
        p0 = _f(rng.random())
        if kind in ('saw', 'supersaw'): e = f'wsaw({ff},{p0})'
        elif kind == 'square': e = f'wpulse({ff},{p0},0.5)'
        elif kind == 'pulse': e = f'wpulse({ff},{p0},pwm)'
        elif kind == 'tri': e = f'wtri({ff},{p0})'
        elif kind == 'sine': e = f'wsine({ff},{p0})'
        elif kind == 'fm': e = f'wfm({ff},{p0},{_f(m[f"osc{which}_ratio"])},{P(f"osc{which}_index")}*ienv,{_f(m["fm_fb"])}*(0.4+0.6*ienv))'
        elif kind == 'noise': e = 'nz'
        elif kind in ('pluck', 'ks'): e = f'ks({ff})'
        elif kind in ('czres', 'cztrap'): e = f'os.{"CZresSaw" if kind == "czres" else "CZresTrap"}(ph({ff},{p0}), 1.0 + {_f(float(m.get("cz_res", 4.0)))}*(0.15 + 0.85*fenv))'
        else: raise ValueError(f'synth: bad osc {kind!r}')
        g = 1.0 if U == 1 else (1.0 if abs(x) < 0.2 else 0.62)
        pan = 0.0 if U == 1 or abs(x) < 1e-6 else float(m['spread']) * (1 if u % 2 else -1) * (0.35 + 0.65 * abs(x))
        voices.append((e, g * np.sqrt((1 - pan) / 2) * np.sqrt(2), g * np.sqrt((1 + pan) / 2) * np.sqrt(2)))
    tot = sum(v[1] + v[2] for v in voices) / 2
    return [(e, gl / tot, gr / tot) for e, gl, gr in voices]

def _filter_code(m, P):
    t = str(m['filter']).lower(); R = P('reso')
    return {
        'lp24': f've.moog_vcf_2bn(min(0.96, {R}*0.96), cut)',
        'lp12': f'fi.svf.lp(cut, 0.6+{R}*14.0)',
        'hp': f'fi.svf.hp(cut, 0.6+{R}*10.0)',
        'bp': f'fi.svf.bp(cut, 0.8+{R}*12.0)',
        'notch': f'fi.svf.notch(cut, 0.6+{R}*4.0)',
        'ladder': f've.moogLadder(nf(cut), 0.707+{R}*18.0)',
        'diode': f've.diodeLadder(nf(cut), 0.707+{R}*18.0)',
        'korg35': f've.korg35LPF(nf(cut), 0.7+{R}*9.0)',
        'oberheim': f've.oberheimLPF(nf(cut), 0.5+{R}*9.0)',
        'off': '_', 'none': '_',
    }[t]

def faust_code(m, curved, K, bpm, seed):
    rng = np.random.default_rng(seed)
    P = _P(m, curved)
    on = lambda k: k in curved or float(m[k]) != 0
    o1, o2 = str(m['osc1']).lower(), str(m['osc2']).lower()
    parts1 = _osc_code(o1, 'f', m, P, rng, 1, m['unison'])
    parts2 = [] if o2 in ('off', 'none') else _osc_code(o2, f'f*dr2*pow(2.0,({_f(m["osc2_semi"])}+{_f(m["osc2_cents"])}/100.0)/12.0)', m, P, rng, 2, m['unison2'])
    stereo = any(abs(gl - gr) > 1e-6 for _, gl, gr in parts1 + parts2)
    mix1 = '1.0' if not parts2 else f'(1-{P("osc2_mix")})'
    mix2 = P('osc2_mix')
    def side(ch):
        terms = [f'{e}*{_f(g[ch - 1])}*{mix1}' for e, *g in parts1] + [f'{e}*{_f(g[ch - 1])}*{mix2}' for e, *g in parts2]
        return ' + '.join(terms)
    extra = []
    if on('sub'): extra.append(f'{P("sub")}*' + ('wsine(f*0.5,0.0)' if m['sub_wave'] == 'sine' else 'wpulse(f*0.5,0.0,0.5)'))
    if on('noise'): extra.append(f'{P("noise")}*nz')
    ex = (' + ' + ' + '.join(extra)) if extra else ''
    lines = []
    for i in (1, 2):
        lines.append(_lfo_code(i, m, P, bpm, rng))
        dl = float(m[f'lfo{i}_delay'])
        lines.append(f'fade{i} = ' + (f'en.adsre({_f(dl)}, 0.01, 1.0, 0.3, gate);' if dl > 0 else '1.0;'))
    pitch_terms = [f'{P("transpose")}', f'{P("fine")}/100.0']
    if float(m['pitch_env']): pitch_terms.append(f'{_f(m["pitch_env"])}*en.adsre(0.0, {_f(max(0.005, m["pitch_time"]))}, 0.0, {_f(max(0.005, m["pitch_time"]))}, gate)')
    for i in (1, 2):
        if float(m[f'lfo{i}_pitch']): pitch_terms.append(f'lfo{i}*fade{i}*{_f(m[f"lfo{i}_pitch"])}/100.0')
    pw_terms = [P('pw')] + [f'lfo{i}*fade{i}*{_f(m[f"lfo{i}_pw"])}' for i in (1, 2) if float(m[f'lfo{i}_pw'])]
    cut_terms = [f'{P("keytrack")}*log(fq/261.63)/log(2.0)', f'{P("envmod")}*fenv*velg',
                 f'{P("accent")}*acc*(1.6*aenv2 + 0.6*fenv)']
    cut_terms += [f'lfo{i}*fade{i}*{_f(m[f"lfo{i}_cutoff"])}' for i in (1, 2) if float(m[f'lfo{i}_cutoff'])]
    amp_terms = [f'(1-{_f(m[f"lfo{i}_amp"])}*(0.5+0.5*lfo{i}*fade{i}))' for i in (1, 2) if float(m[f'lfo{i}_amp'])]
    a, d, s, r = (max(0.0015, float(m['a'])), max(0.002, float(m['d'])), float(m['s']), max(0.003, float(m['r'])))
    fa, fd, fs, fr = (max(0.0005, float(m['fa'])), max(0.002, float(m['fd'])), float(m['fs']), max(0.003, float(m['fr'])))
    fil = _filter_code(m, P)
    fmt = '_'
    if on('formant'):
        vt = [f'{P("vowel_env")}*fenv'] + [f'lfo{i}*fade{i}*{_f(m[f"lfo{i}_vowel"])}' for i in (1, 2) if float(m[f'lfo{i}_vowel'])]
        fx = [' + '.join(f'{_f(FORMANTS[v][j])}*max(0.0, 1-abs(VW-{v}))' for v in range(5)) for j in range(3)]
        bw = (80, 100, 150); gn = (1.0, 0.55, 0.3)
        bank = ' + '.join(f'fi.resonbp(F{j}, max(1.0, F{j}/{bw[j]}.0), {gn[j]})(x)' for j in range(3))
        fmt = f'fmt'
        lines.append(f'VW = max(0.0, min(4.0, {P("vowel")} + {" + ".join(vt)})); F0 = {fx[0]}; F1 = {fx[1]}; F2 = {fx[2]}; '
                     f'fmt(x) = x*(1-{P("formant")}) + {P("formant")}*2.2*({bank});')
    drv = f'\\(x).(sat(x, {P("drive")} + 0.25*{P("character")}))'
    DM = {'tanh1': 'aa.tanh1', 'hardclip': 'aa.hardclip', 'softclip': 'aa.softclipQuadratic1', 'asinh': '0.5*aa.asinh1'}.get(str(m.get('drive_mode', 'tanh')).lower())
    if DM: drv = f'\\(x).(sat_aa(x, {P("drive")} + 0.25*{P("character")})) with {{ sat_aa(x, k) = {DM}(x*(1+k*4.0))/(1+k*1.6) + 0.04*k*x*x; }}'
    sdseed = int(rng.integers(1, 1 << 20))
    RCH = '*chop' if float(m.get('ratch', 0) or 0) > 0.5 else ''   # savi 11-27 (mrmustard): the string bounce: retriggers speeding 4 -> 70 Hz until they fuse into a tone, in faust
    voice = f'''
voice(k, fq, graw) = (oL*amp, oR*amp) with {{
  gate = graw > 0;
  acc = lat(gate, graw > 1.5);
  vel = lat(gate, graw - 2*(graw > 1.5));
  velg = 1 - {P("vel_to")} + {P("vel_to")}*vel;
  aenv = en.adsre({_f(a)}, {_f(d)}, {_f(s)}, {_f(r)}, gate);
  fenv = en.adsre({_f(fa)}, {_f(fd)}, {_f(fs)}, {_f(fr)}, gate);
  aenv2 = en.adsre(0.002, {_f(m["accent_decay"])}, 0.0, 0.1, gate);
  ienv = (1-{_f(m["fm_env"])}) + {_f(m["fm_env"])}*en.adsre(0.001, {_f(max(0.005, m["fm_decay"]))}, 0.0, {_f(max(0.005, m["fm_decay"]))}, gate)*(0.5+0.5*velg);
  {" ".join(lines)}
  CH = {P("character")};
  dpit = drift(0.37 + 0.11*k, 101 + 7919*k)*CH*7.0 + drift(3.1 + 0.3*k, 211 + 104729*k)*CH*1.2;
  dr2 = pow(2.0, (drift(0.29 + 0.07*k, 307 + 15485863*k)*CH*6.0)/1200.0);
  f = fq*pow(2.0, ({" + ".join(pitch_terms)} + dpit/100.0)/12.0);
  trg = gate > gate';
  ks(kf) = (exc + _ : de.fdelay(4096, max(2.0, ma.SR/kf - 1.0))) ~ (lpf2 : *(0.94 + 0.0595*(1-{P("pluck_damp")}))) with {{
    exc = rnd(919 + 31*k) * en.ar(0.0003, 0.0015 + 0.004*(1-{P("pluck_bright")}), trg) : fi.lowpass(1, 1500.0 + 9000.0*{P("pluck_bright")}*velg);
    lpf2(x) = 0.5*x + 0.5*x'; }};
  pwm = max(0.05, min(0.95, {" + ".join(pw_terms)}));
  nz = rnd({sdseed} + 13*k);
  cut = max(25.0, min(0.45*ma.SR, {P("cutoff")}*pow(2.0, {" + ".join(cut_terms)} + drift(0.21 + 0.05*k, 401 + 7*k)*CH*0.22)));
  amp = aenv*velg*(1+{P("accent")}*0.7*acc){"".join("*" + t for t in amp_terms)}{RCH};
  tg = (+(1.0) : *(gate)) ~ _; rr = {_f(max(0.1, float(m.get("ratch_r0", 4))))}*pow({_f(max(1.0, float(m.get("ratch_r1", 60))))}/{_f(max(0.1, float(m.get("ratch_r0", 4))))}, min(1.0, tg/(ma.SR*{_f(max(0.05, float(m.get("ratch_t", 1))))})));
  rph = (\\(q).(ma.frac(q + rr/ma.SR)*gate)) ~ _; chop = pow(0.5 + 0.5*cos(2.0*ma.PI*rph), 3.0);
  sL = {side(1)}{ex} + CH*0.004*nz;
  sR = {side(2) + ex + " + CH*0.004*nz" if stereo else "sL"};
  oL = sL : {drv} : {fil} : {fmt};
  oR = {"sR : " + drv + " : " + fil + " : " + fmt if stereo else "oL"};
}};'''
    # post chain on the stereo sum
    post = []
    if on('chorus'):
        post.append(f'''st_chorus(l, r) = l*(1-0.25*C) + C*0.75*de.fdelay(4096, ma.SR*(0.011+0.0035*sin(2*ma.PI*ph(0.53,0.0))), l),
                 r*(1-0.25*C) + C*0.75*de.fdelay(4096, ma.SR*(0.013+0.0035*sin(2*ma.PI*ph(0.47,0.25))), r) with {{ C = {P("chorus")}; }};''')
    if on('decimate'):
        post.append(f'''dec(x) = x : (select2(trg) ~ _) with {{ t = ph(ma.SR*(1-0.92*{P("decimate")}), 0.0); trg = t < t'; }};
st_decimate = dec, dec;''')
    if on('crush'):
        post.append(f'''crs(x) = floor(x*q + 0.5)/q with {{ q = pow(2.0, 15-11*{P("crush")}); }};
st_crush = crs, crs;''')
    if on('post_drive'):
        post.append(f'''pdr(x) = ma.tanh(x*(1+{P("post_drive")}*5.0))/(1+{P("post_drive")}*1.2);
st_post_drive = pdr, pdr;''')
    post.append(f'gl(x) = sat(x, 0.12 + 0.35*{P("character")});\nst_glue = gl, gl;')
    if on('phaser'):
        post.append(f'st_phaser(l, r) = (l, r <: (_, _), pf.phaser2_stereo(4, 1000.0, 250.0, 1.6, 3500.0, {_f(_rate(m["phaser_rate"], bpm))}, 1.0, {_f(m["phaser_fb"])}, 0) : ro.interleave(2,2) : (_*(1-0.5*PH) + _*PH), (_*(1-0.5*PH) + _*PH)) with {{ PH = {P("phaser")}; }};')
    if on('tape'):
        post.append(f'''tw(x, o) = de.fdelay(2048, ma.SR*(0.006 + TP*(0.0022*sin(2*ma.PI*ph(0.6, o)) + 0.0004*sin(2*ma.PI*ph(5.7, o*0.5)) + 0.0006*drift(0.9, 77))), x) : fi.lowpass(1, 15000.0 - 9000.0*TP) : \\(y).(sat(y, TP*0.6)) with {{ TP = {P("tape")}; }};
st_tape(l, r) = tw(l, 0.0), tw(r, 0.07);''')
    if 'post_lpf' in curved or float(m['post_lpf']) < 17999:
        post.append(f'st_tone = fi.lowpass(2, max(100.0, {P("post_lpf")})), fi.lowpass(2, max(100.0, {P("post_lpf")}));')
    if on('low_shelf'):
        post.append(f'st_shelf = fi.low_shelf({P("low_shelf")}, 140.0), fi.low_shelf({P("low_shelf")}, 140.0);')
    if 'hpf' in curved or float(m['hpf']) > 20:
        post.append(f'st_hpf = fi.highpass(2, {P("hpf")}), fi.highpass(2, {P("hpf")});')
    if on('split'):   # mrmustard 11-25 zenon brief: below 130 Hz strictly mono and dry, above saturated
        post.append(f'''spl_m(x) = x : fi.highpass(4, 115.0) : *(1.0 + 3.0*{P("split")}) : ma.tanh : *(1.0/(1.0 + 1.2*{P("split")}));
st_split(l, r) = sl + spl_m(l), sl + spl_m(r) with {{ sl = (l + r)*0.5 : fi.lowpass(4, 115.0); }};''')
    if on('hiss'):
        post.append(f'hz(sd) = (+(sd)~*(1103515245))/2147483647.0 : fi.lowpass(1, 7000.0);\nst_hiss = +({P("hiss")}*0.03*hz(1777)), +({P("hiss")}*0.03*hz(9311));')
    if on('delay_wet'):
        D = max(1, int(round(beats_to_s(m['delay_time'], bpm) * SR0)) if not isinstance(m['delay_time'], (int, float)) else int(float(m['delay_time']) * SR0))
        lp = _f(m['delay_lpf']); FB = P('delay_fb')
        if m['delay_pingpong']:
            post.append(f'''ppd(x) = loop ~ (_,_) with {{ loop(fl, fr) = (x + fr*{FB} : fi.lowpass(1, {lp}) : fi.highpass(1, 150.0) : de.delay({D + 2}, {D - 1})), (fl : de.delay({D + 2}, {D})); }};
st_delay(l, r) = (l, r, ppd((l+r)*0.5)) : (_, _, *({P("delay_wet")}), *({P("delay_wet")})) : ro.interleave(2,2) : +, +;''')
        else:
            post.append(f'''sdl = (+ : de.delay({D + 2}, {D - 1})) ~ (*({FB}) : fi.lowpass(1, {lp}) : fi.highpass(1, 150.0));
st_delay(l, r) = (l, r, (l : sdl), (r : sdl)) : (_, _, *({P("delay_wet")}), *({P("delay_wet")})) : ro.interleave(2,2) : +, +;''')
    if on('reverb_wet'):
        sz = float(m['reverb_size']); dmp = float(m['reverb_damp'])
        if str(m['reverb_type']).lower() == 'jpverb':
            rv = f're.jpverb({_f(1 + sz * 9)}, {_f(dmp * 0.6)}, {_f(0.6 + sz * 2.4)}, 0.707, 0.1, 2.0, 1.0, 1.0, 0.85, 500.0, 2500.0)'
        else:
            rv = f're.zita_rev1_stereo({_f(20 + sz * 50)}, 200.0, {_f(9000 - dmp * 6000)}, {_f(1.2 + sz * 6)}, {_f(1 + sz * 5)}, 48000.0)'
        post.append(f'st_reverb = _, _ <: (_, _), ((*(0.35), *(0.35)) : {rv} : *({P("reverb_wet")}), *({P("reverb_wet")})) :> _, _;')
    pans = [f'plfo{i}*{_f(m[f"lfo{i}_pan"])}' for i in (1, 2) if float(m[f'lfo{i}_pan'])]
    if pans:
        prng = np.random.default_rng(seed + 5)
        for i in (1, 2):
            if float(m[f'lfo{i}_pan']): post.append(_lfo_code(i, m, P, bpm, prng).replace(f'lfo{i} =', f'plfo{i} =').replace(f'lfo{i}_depth', f'lfo{i}_depth'))
        post.append(f'st_pan(l, r) = l*sqrt(max(0.0, 1-pn)), r*sqrt(max(0.0, 1+pn)) with {{ pn = max(-1.0, min(1.0, {" + ".join(pans)})); }};')
    if 'width' in curved or float(m['width']) != 1:
        post.append(f'st_width(l, r) = (l+r)*0.5 + (l-r)*0.5*W, (l+r)*0.5 - (l-r)*0.5*W with {{ W = {P("width")}; }};')
    names = [mm.group(1) for mm in (re.search(r'^(st_\w+)', ln, re.M) for ln in post) if mm]
    chain = ' : '.join(names + ['fi.dcblocker, fi.dcblocker'])
    lanes = ', '.join(f'f{k}, g{k}' for k in range(K))
    cins = ''.join(f', c_{c}' for c in sorted(curved))
    vsum = ', '.join(f'voice({k}, vglide(f{k}), g{k})' for k in range(K))
    return LIB + f'''
process({lanes}{cins}) = ({vsum}) :> _, _ : {chain}
with {{
{"".join(_lfo_top for _lfo_top in [])}
{voice}
{chr(10).join(post)}
}};
'''

# ---------------------------------------------------------------- note lanes
def _hz(m): return 440.0 * 2.0 ** ((np.asarray(m, np.float64) - 69) / 12.0)

def _lanes_mono(evs, n, m, sr, step):
    by_t = {}
    for e in evs: by_t.setdefault(e['t'], e if e['note'] is not None else None)
    for e in evs:
        if e['t'] in by_t and e['note'] is not None and e['note'] > by_t[e['t']]['note']: by_t[e['t']] = e
    ev = [by_t[t] for t in sorted(by_t) if t < n]
    semi = np.empty(n, np.float64); gate = np.zeros(n, np.float32)
    if not ev: return [(np.full(n, 220.0, np.float32), gate)]
    glide, slide = float(m['glide']), float(m['slide'])
    semi[:ev[0]['t']] = ev[0]['note']
    prev_end, cur, phrase_g = -10 ** 9, float(ev[0]['note']), 0.0
    for i, e in enumerate(ev):
        t0 = e['t']; t1 = ev[i + 1]['t'] if i + 1 < len(ev) else n
        end = min(n, t0 + max(1, e['dur']))
        tie = i > 0 and ((e['slide'] and t0 - prev_end <= step) or (m.get('legato', True) and glide > 0 and t0 < prev_end))
        gt = glide if glide > 0 else (slide if e['slide'] else 0.0)
        tgt = float(e['note'])
        L = t1 - t0
        if gt > 0 and i > 0 and L > 0:
            k = np.arange(L, dtype=np.float64)
            semi[t0:t1] = tgt + (cur - tgt) * np.exp(-k / max(1.0, gt * sr / 3.0))
        else: semi[t0:t1] = tgt
        cur = semi[t1 - 1] if L > 0 else tgt
        g = e['vel'] + (2.0 if e['accent'] else 0.0)
        if tie:
            gate[max(0, prev_end):end] = phrase_g
        else:
            if prev_end > t0 - 48: gate[max(0, t0 - 48):t0] = 0
            gate[t0:end] = g; phrase_g = g
        prev_end = max(end, prev_end) if tie else end
    return [(_hz(semi).astype(np.float32), gate)]

def _lanes_poly(evs, n, m, sr):
    cap = max(1, int(m['voices'])); rel = int(max(0.003, float(m['r'])) * sr * 1.05)
    lanes = []  # [free_at, last_gate_end, notes[]]
    for e in sorted((e for e in evs if e['note'] is not None and e['t'] < n), key=lambda e: (e['t'], e['note'])):
        free = [l for l in lanes if l[0] <= e['t']]
        if free: l = min(free, key=lambda l: l[0])
        elif len(lanes) < cap: l = [0, -10 ** 9, []]; lanes.append(l)
        else: l = min(lanes, key=lambda l: l[0])
        end = min(n, e['t'] + max(1, e['dur']))
        l[2].append(e); l[0] = end + rel; l[1] = end
    out = []
    for _, _, notes in lanes or [[0, 0, []]]:
        fq = np.empty(n, np.float32); gate = np.zeros(n, np.float32)
        if not notes: fq[:] = 220.0; out.append((fq, gate)); continue
        fq[:notes[0]['t']] = _hz(notes[0]['note']); prev_end = -10 ** 9
        for i, e in enumerate(notes):
            t0 = e['t']; t1 = notes[i + 1]['t'] if i + 1 < len(notes) else n
            fq[t0:t1] = _hz(e['note'])
            if prev_end > t0 - 48: gate[max(0, t0 - 48):t0] = 0
            end = min(n, t0 + max(1, e['dur'])); gate[t0:end] = e['vel'] + (2.0 if e['accent'] else 0.0); prev_end = end
        out.append((fq, gate))
    return out

# ---------------------------------------------------------------- render
_CACHE = {}

def _run(code, ins, n, sr):
    eng = dd.RenderEngine(sr, 512)
    pl = eng.make_playback_processor('pl', ins)
    fx = eng.make_faust_processor('fx')
    fx.set_dsp_string(code)
    if not fx.compile(): raise RuntimeError('synth: faust compile failed')
    eng.load_graph([(pl, []), (fx, ['pl'])])
    eng.render((n + 512) / sr)
    a = eng.get_audio()
    if a.shape[1] < n: a = np.pad(a, ((0, 0), (0, n - a.shape[1])))
    return np.nan_to_num(a[:2, :n]).astype(np.float32)

def synth(events, n, p):
    sr = int(p.get('sr', SR0)); bpm = float(p.get('bpm', 120)); step = int(p.get('step', sr * 60 / bpm / 4))
    p = _legacy(p)
    raw = {}
    for k, arr in (p.get('curves') or {}).items():
        a = np.asarray(arr, np.float32)[:n]
        if k == 'tone' and float(np.max(a)) > 1.5: k = 'post_lpf'
        raw[k] = a
    m0, _, _, dual = build(p, raw, n)
    if not dual: return _synth_side(events, n, p, raw, sr, bpm, step, None)
    t = raw['morph']; t0 = float((list(p['morph']) + [0.5])[2]); t = np.clip(np.where(t == 0, t0, t), 0, 1)
    x = np.clip((t - 0.35) / 0.3, 0, 1); x = x * x * (3 - 2 * x)
    a = _synth_side(events, n, p, raw, sr, bpm, step, 'A'); b = _synth_side(events, n, p, raw, sr, bpm, step, 'B')
    return (a * np.sqrt(1 - x) + b * np.sqrt(x)).astype(np.float32)

def _gated(evs, gate_len, mono):
    onsets = sorted({e['t'] for e in evs}); out = []
    for e in evs:
        dur = max(1, int(round(e['dur'] * gate_len)))
        if mono and gate_len > 1.0:
            later = [t for t in onsets if t > e['t']]
            if later: dur = min(dur, later[0] - e['t'])
        out.append(dict(e, dur=dur))
    return out

def _beat_duck(n, sr, bpm, depth, beats, every, offset_ms, hold=0.0):
    beat = 60.0 / bpm * sr; att = max(1, int(0.003 * sr)); rel = max(1, int(beats * beat)); hld = max(0, int(hold * beat))
    shape = np.concatenate([np.linspace(1, 1 - depth, att), np.full(hld, 1 - depth), 1 - depth * (1 - np.linspace(0, 1, rel)) ** 2]).astype(np.float32)
    env = np.ones(n, np.float32); k = 0; off = offset_ms * 0.001 * sr
    while True:
        a = int(round(k * every * beat + off)); k += 1
        if a >= n: break
        if a < 0: continue
        b = min(n, a + len(shape)); env[a:b] = np.minimum(env[a:b], shape[:b - a])
    return env

def _synth_side(events, n, p, raw, sr, bpm, step, side):
    m, explicit, mcurves, _ = build(p, raw, n, side)
    evs = [dict(e, note=e['note'] if e.get('note') is not None else int(m.get('note', 48))) for e in events]
    mono = bool(m['mono']) or float(m['glide']) > 0
    gate_len = float(m.get('gate_len', 1.0))
    if gate_len != 1.0: evs = _gated(evs, gate_len, mono)
    lanes = _lanes_mono(evs, n, m, sr, step) if mono else _lanes_poly(evs, n, m, sr)
    curves = dict(mcurves)
    for k, a in raw.items():
        k2 = ALIASES.get(k, [k])[0] if k in ALIASES else k
        if k2 not in CURVABLE: continue
        a = a.copy()
        if k not in p and k2 not in p: a[a == 0] = float(m[k2])   # unswept sections: the resolved value
        curves[k2] = a
    gain_curve = curves.pop('gain', None)
    code = faust_code(m, set(curves), len(lanes), bpm, int(p.get('seed', 1)))
    ins = np.empty((2 * len(lanes) + len(curves), n), np.float32)
    for k, (fq, g) in enumerate(lanes): ins[2 * k] = fq; ins[2 * k + 1] = g
    for j, c in enumerate(sorted(curves)): ins[2 * len(lanes) + j] = curves[c]
    del lanes
    out = _run(code, ins, n, sr); del ins
    pk = float(np.abs(out).max())
    if pk > 1e-9: out *= float(m['normalize']) / pk
    out *= gain_curve if gain_curve is not None else float(m['gain'])
    depth = float(m.get('beat_duck', 0.0))
    if depth > 0: out *= _beat_duck(n, sr, bpm, depth, float(m.get('beat_duck_beats', 0.25)), float(m.get('beat_duck_every', 1.0)), float(m.get('beat_duck_ms', 0.0)), float(m.get('beat_duck_hold', 0.0)))
    return out

INSTRUMENTS = {'synth': synth}
