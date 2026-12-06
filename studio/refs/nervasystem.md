# Nervasystem: reference card
Who: Mark Dressler, Bristol UK (not Australian/Zenon). Goa/twisted psy since 1996 (Discworld EP); labels Phantasm, Process, Suntrip, Anjuna, Matsuri.
Sources: https://nervasystem.bandcamp.com · interview https://www.psynews.org/forums/topic/72249-artist-nervasystem/ ·
Brainradio reviews https://www.discogs.com/master/1758779-Nervasystem-Brainradio · https://www.psynews.org/forums/topic/72245-nervasystem-brainradio-phantasm-rec/
Numbers: 8 public 30 s previews measured in numpy (LILA, Interference Patterns II, Mesh, Beyond the Brain, Hacking the Neuron,
Juddervision, Triple Edged Ektoplasmo' Funk, Cyborg Cybin Shakedown). Audio deleted after analysis.

## The numbers (measured)
- 136-144 bpm (median 139.5). Straight 16ths: swing 0.0 (microtiming -0.16..+0.07). Do: `bpm: 138`, `swing: 0`.
- Loudness -9.95 LUFS (2026 tracks -9, 1999 -12), crest 10.3 dB, ceiling -0.1.
- Groove bands sub .36 / bass .53 / lowmid .07 / mid .025 / himid .011 / air .002. Peak: sub .48 bass .44, everything above 500 Hz < 3%.
- Break: sub .004, bass .12, mid .41, himid .24, air .08: centroid jumps 190 Hz -> 2000 Hz.
- Width: low 0.00 (mono always), mid .12, high .21. Onsets/bar ~9 in every register.

## The sounds, as our knobs
1. Rolling bass, the engine: `synth.synth preset psy_rolling_bass`, Kbbb, `cutoff 650 reso .4 envmod 2.8 fd .08 s 0 drive .3 mono width 0`,
   `lfo1_rate '4bars' lfo1_cutoff .9`; peak sweep cutoff 500->1100. Measured Kbbb in 5/8; gallop K.bb / K.b. as per-track variation.
2. Kick: `kit.drum kick_psy_tight tune 47 decay .16 click .6 sub .45 drive .3`. Short, heavy, clipped.
3. 303 acid (Hardfloor/Drax lineage, his own words): `squelch_acid_psy reso .85 envmod 4 accent .8 slide .06 grit .7 hpf 180`,
   sweeps groove cutoff 300->1500, peak 700->3500 + reso .75->.92. The acid IS the hook (R28).
4. Glitch FM squiggles (Aphex/Autechre side): `bubbling_fm_texture osc1_index 5 fm_decay .06 crush 1.5`, s&h pan, 3-step cell, 3/16 delay.
5. Metal perc, not hand drums: `kit.drum perc_metal_psy delay {3/16, fb .45, wet .35} pan_spread .6 lpf 8500`.
6. Phrase-end edit: `fx.gate_stutter bars 1` instead of snare rolls.
7. Formant answer: `voice.talkbox preset yoi vowel_rate '1/8' delay_wet .3`, bars 4 and 8 only.
8. Break bed: `dark_pad tone .6 phaser 3 width 1.4 reverb_wet .45 hpf 250` + `voice.granular glitch_spray reverse .5`.
9. Build: `fx.noise_wash bars 16 cut_from 200 cut_to 5000`, no EDM riser.

## Grooves
- Kick on every quarter, bass on the other three 16ths, both mono. Nothing else in 20-150 Hz.
- Top is sparse and dark: one hat voice + metal ticks; air under 1% in the groove.
- Cross-rhythm comes from 3-step cells and 3/16 echoes (R10), never from swing.

## Arrangement moves (inferred from 7.5-11 min lengths)
- intro 32 · groove 64 · break 24-32 · build 16 · peak 72-128 · outro 40-72 bars. Long peaks.
- Something morphs every 8 bars (filter, FM index, an entry off the 16-grid); full section changes rarely.
- Break: kick AND bass gone (sub 0.4%), the mids light up; roll returns on bar 1 of the build.
- He "adds then cuts what doesn't work" and hates "same kick, same bassline": swap bass pattern per track.

## Not us (fix these first)
- Our swing .16 at 128-132 -> his straight 16ths at 136-144.
- Our melodies in 500 Hz-6 kHz -> his mids are 2-4% of a groove; the filter sweep is the melody.
- Our static timbres per section -> every voice on an 8-16 bar sweep.
- Our latin hand drums on top -> metal FM ticks in 3/16 echoes.
- Bass in our breaks -> his breaks are bass-free and bright.
