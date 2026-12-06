# Signature voice library (studio/inst/presets.py)
In a song: `inst: presets.<name>` + `params: {…}` (or `inst: presets.voice`, `params: {preset: <name>}`).
Every preset: drift + humanize on by default (`drift` 0..1, `humanize_ms`), a seeded walk that moves timbre over bars,
peak-normalised to `level` (0.5 = -6 dBFS). Common knobs: level, drift, humanize_ms, hpf, echo, echo_time, echo_fb, room, room_t60.
Format: name | use | knob 1 (sweet spot) | knob 2 (sweet spot). Bench 8 bars @132: all peak -6.0 dBFS, crest 8.5–26 dB.

- grouch_squelch | talky FM/formant squelch lead, vowel follows the note envelope (Grouch) | talk 0.6–1.6 | reso 0.55–0.85
- grouch_bubble | bubbling perc squiggle, pitched FM blips with dub echo | bubble 0.7–2.0 | echo 0.2–0.45
- dh_rolling_bass | short filtered rolling 16th bass, per-note cutoff walk (Dirty Hippy) | cutoff 220–600 Hz | roll 0.5–1.4
- dh_morph_pad | dark morphing atmosphere pad, slow wave/vowel morph | morph 0.2–0.8 | room 0.3–0.6
- ep_acid | 303-ish acid, `!` accent and `~` slide in the pattern (Electrypnose) | cutoff 250–900 Hz | envmod 1.5–4.0
- ep_glitch | glitch stutter fx: repeat-slices, crush, pitch steps | rate 1–3 | crush 0.2–0.7
- dp_disco_chords | filtered disco chord loop: phaser + LPF sweep + pump (Daft Punk) | cutoff 600–3000 Hz | pump 0.35–0.7
- dp_talkbox | talkbox lead: glottal source through moving vowel formants, breath, vibrato (voice, not buzzer) | vowel 1.0–3.0 | mouth 0.5–1.4
- fh_drums | compressed french-house drum bus (kick/clap/hat squashed + filter) | squash 0.4–0.8 | filter 0.2–0.7
- nv_laser | twisted laser/zap lead, pitch-dive FM (Nervasystem) | zap 1.0–4.0 | twist 0.3–0.9
- psy_kick | crisp psy-prog kick 140–170 ms with click | length 0.14–0.17 s | click 0.3–0.8
- psy_sub | matching rolling sub for psy_kick (off-beat 16ths) | length 0.08–0.12 s | drive 0.1–0.5
- drift_stab | analogue-drift poly stab: detune, note slop, per-voice drift | detune 6–20 cents | cutoff 500–2500 Hz
- hand_perc | organic hand perc: conga/bongo/tabla-ish modal strokes (drum: mix/conga/bongo/tabla) | tune -5..5 st | bright 0.3–0.8
- reverse_swell | reverse swell into a downbeat (place the note one bar before the hit) | tone 0.2–0.8 | bright 0.3–0.9
- downlifter | falling noise+tone downlifter out of a peak | fall 12–36 st | noise 0.3–0.8
