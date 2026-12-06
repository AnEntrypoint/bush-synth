# synth: one voice, 38 sounds  (`bank: synth` in song.yml, everything else under the track's params)
Pick a `preset`, then any key below overrides it. Swept (`sweeps: {section: {param: [a, b]}}`) = ~ marked.

## Macros (0..1, ~ all, default = preset's sweet spot ≈ 0.5; explicit params still win)
tone   dark→bright: cutoff ±1.4 oct, envmod, post_lpf, FM index, pluck brightness, vowel
motion still→alive: LFO depths/rates, drift (character), filter + FM env decay, chorus, phaser, tape wow
grit   clean→dirty: drive, post_drive, character, bitcrush/decimate, hiss, noise, a touch of reso
space  dry→huge: reverb wet + size, delay wet + feedback, width
weight thin→fat: sub, unison voices, detune, spread, hpf down, low shelf
Spans are scaled per preset (a bass's `space` stays tight, a pad's `tone` gentle), so every value sounds usable.

## Morph / explore
morph: [presetA, presetB, 0..1]  ~ amount. Continuous params blend; osc/filter type flip at 0.5 (both sides render, crossfade).
  e.g. sweeps: { drop: { morph: [0, 1] } } melts A into B across the drop.
explore: { seed: N, amount: 0..1 }  seeded jitter inside each preset's safe ranges, perceptual (.25 = half the reach, .2-.4 = audible variation, 1 = full). Same seed = same sound.
Audition: `flock /tmp/studio-render.lock python3 studio/audition.py --preset acid303 --explore 8` | `--macro tone,grit` |
  `--morph deep_pad,glass_pad` (+ a live 0→1 melt) | `--notes 'f2 . f2! f3~ ...' --bpm 140 --bars 2 --amount .6 --set '{"reso":.8}'`
  → one mp3 (uploaded), numbered `params:` lines: paste the one you like into song.yml.

## Params (default)  ~ = sweepable
osc1 saw|square|pulse|tri|sine|noise|supersaw|fm|pluck (saw) · osc2 same|off (off) · osc2_mix~ 0..0.85 (.5) · osc2_semi (0) · osc2_cents ±30 (0)
unison / unison2 1..9 (supersaw 7) · detune~ 0..55 c (20) · spread 0..1 (.6) · pw~ .1..9 (.5) · sub~ 0..9 (0) · sub_wave sine|square
noise~ 0..25 (0) · osc1_ratio/osc2_ratio (1/2) · osc1_index~/osc2_index~ 0..9 (0) · fm_env 0..1 (.6) · fm_decay s (.6)
transpose~ semis · fine~ cents · pitch_env semis (0) · pitch_time s (.1) · pluck_damp~ / pluck_bright~ 0..1 (.5/.6)
filter lp24|lp12|hp|bp|notch|ladder|diode|korg35|oberheim (lp24) · cutoff~ 45..15000 Hz (2000) · reso~ 0..93 (.2)
keytrack~ 0..1 (.3) · envmod~ −6..+7 oct (2) · drive~ 0..1 (0) · fa fd fs fr filter ADSR (.002 .3 0 .2) · a d s r amp ADSR (.003 .3 .7 .2)
accent 0..1 (.5: louder + envmod on `!`) · accent_decay s (.2) · vel_to~ 0..1 (.4) · mono (false) · glide s (0: >0 = mono legato) · slide s (.06 on `~`) · voices (8)
lfo1_/lfo2_: shape sine|tri|saw|square|s&h · rate~ Hz or '1/16' '1/8d' '1/4' '2bars' (5 / .3) · depth~ 0..2 (1) · delay s
   targets: _pitch cents · _cutoff oct · _amp · _pw · _pan · _vowel     e.g. lfo1_rate: '1/8', lfo1_cutoff: 2.5 = wobble
formant~ 0..1 · vowel~ 0..4 (a e i o u) · vowel_env~ (env sweeps the vowel) · chorus~ 0..1 · phaser~ 0..9 · phaser_rate · phaser_fb
character~ 0..1 (.5: analog drift, filter drift, noise floor, saturation stages) · tape~ 0..1 (wow/flutter/softness)
post_drive~ · crush~ 0..6 · decimate~ 0..5 · hiss~ · post_lpf~ 900..18500 · hpf~ 18..420 (25) · low_shelf~ ±5 dB
delay_wet~ 0..7 · delay_time '3/16' (any n/d, 'd' dotted, or s) · delay_fb~ 0..82 (.35) · delay_pingpong (true) · delay_lpf 600..9000 (3500)
reverb_wet~ 0..75 · reverb_size .15..97 (.5) · reverb_damp (.5) · reverb_type zita|jpverb · width~ .5..1.5 (1) · gain~ (1) · normalize (peak .5)
Aliases: lpf=cutoff res=reso attack/decay/sustain/release room=reverb delay feedback porta=glide wave=osc1

## Presets
bass: acid303 squelchy 303 (acid, psy) · squelch_acid_psy slow-morphing resonant LFO acid (psy, prog) · psy_rolling_bass tight offbeat-16th roll (psytrance, prog)
  reese detuned rolling saws (dnb, techno) · fm_bass growly FM (techno, electro) · sub808 long sine drop, saturated (trap, bass) · wobble synced LFO lowpass (dubstep, bass house)
  funk_bass rubbery filter-env bass (funky house, nu-disco) · slap_bass plucky FM slap (funk, disco)
leads: hoover rave hoover (hardcore, techno) · supersaw_lead (trance, EDM) · warm_lead analog mono (prog, synthwave) · singing_lead vibrato + porta (prog, melodic)
  talkbox_lead envelope-swept vowel (filter house, funk) · psy_lead_gliss gliding detuned + delay throw (psytrance) · chiptune_square (chip, 8-bit)
plucks/stabs/keys: trance_pluck · arp_pluck (melodic techno) · organic_pluck karplus string (organic house, downtempo) · dub_stab (dub techno) · chord_stab_house (house)
  daft_filter_chords chopped disco chord, big swept LP + phaser (filter house) · bubbling_fm_texture Grouch squiggle blips (psy, glitch)
  fm_bell (ambient, melodic) · rhodes_ish FM e-piano (deep house, lofi) · lofi_keys soft wobbly (lofi) · wobbly_tape_keys tape-warped keys (lofi, psychill) · organ (house, gospel)
pads/beds: deep_pad (deep house) · dark_pad (dark techno) · glass_pad (ambient, prog) · dub_chord_wash echoing dub-techno chord (dub, minimal) · vocal_formant_pad (prog, psychill)
  choir_ah (cinematic, trance) · strings (disco, cinematic) · brass (funk, disco) · drone (ambient, techno intros) · riser_tone (fx: builds)
All presets: rendered to peak .5, no DC, analog drift on by default; `character: 0` = clean, `1` = dirty and drifting.
