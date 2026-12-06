# voice.py: talking leads, grain, organic plucks
Pure numpy/scipy (no Faust compile): each instrument renders a 4-bar clip in 0.1–0.7 s (talkbox's first call ~5 s, warm-up).
`inst: voice.<name>`, `params: { preset: <name>, ...overrides }`. The preset sets the defaults; any param you write wins.
Any numeric param can ride a `sweeps:` ramp (read per frame for talkbox/chop, per note for pluck/grain). Output peaks at `normalize` (0.5) × `gain`.
Tempo values (`delay_time`, `vowel_rate`, `sync`) take `'1/16' '1/8d' '1/4t' '2bars'` or seconds.

## talkbox: a carrier (saw/pulse unison + drive) through a moving 5-formant vocal tract
Each NOTE says the next item of `words` (space-separated, cycled). An item is phonemes: vowels `a aa ae e i o u uh er ah oh ee oo eh ih`,
diphthongs `ay ai ow oy yo`, consonants `s sh t th k p b d g m n l r w y h f v z ch j q x c`, `_` = silence, `-` separates (`'yo-wa'`, `'tok'`, `'mo-ore'`).
Vowels share the note and glide; consonants are real noise bursts/closures (`consonant` scales their length).
`vowel_rate: '1/16'` steps an item's sounds on the grid instead (the psy "yoi-yoi" gurgle). `~` on a note slides into it.
| preset | what |
|---|---|
| robot | default talkbox lead, "wa ow yeah oh" |
| zapp | funk talkbox, 2-voice, vibrato, small echo |
| speak | most intelligible: crisp consonants, 1 voice (blind transcriber wrote down words) |
| yoi | psy acid-voice: one vowel string stepped on 1/16 |
| grouch_gurgle | 4-voice detuned 1/32 vowel wobble, Grouch-ish |
| growl | low, driven, sub, dark formants |
| whisper | breath only, no pitch buzz |
Key params: `words` (alias `vowels`), `glide` 0.06 s, `slide`, `vowel_glide`, `consonant` 1.0, `shift` (formant scale: 0.85 bigger, 1.2 smaller),
`sharp` (formant resonance), `tilt`, `breath`, `buzz`, `drive`, `unison`, `detune` cents, `pulse` 0..1, `pw`, `sub`, `vib`/`vib_rate`/`vib_delay`,
`a`/`r`, `mono` (true = legato lead), `octave`, `hpf`/`lpf`, `delay_wet/time/fb/lpf`, `width`.
```yaml
- id: talk
  name: "talkbox"
  kind: note
  inst: voice.talkbox
  params: { preset: speak, words: "tok tu mi ya sa wey", delay_wet: 0.15 }
  clips: { lift: "c4 - - . eb4 - - . g4 - . f4 - - eb4 ." }
- id: yoi
  kind: note
  inst: voice.talkbox
  params: { preset: grouch_gurgle, words: "wau-ow-ou wo-wa" }
  sweeps: { drop: { shift: [0.85, 1.2] } }
  clips: { drop: "c3 - - - - - - - eb3~ - - - g2 - - -" }
```

## vocal_chop: the same tract, polyphonic, short stabs (chords work)
| preset | what |
|---|---|
| ah_stab | bright "ah" stab, 3 voices |
| oh_house | warm "oh", 4 voices, echo |
| ee_chop | short tight "ee" |
| diva_stack | wide 5-voice stack cycling ah oh ee ah, vibrato |
| psy_vox | "yo ah wa", buzzy, pitch falls at the end (`fall` semitones over `fall_time`) |
```yaml
- id: chop
  kind: note
  inst: voice.vocal_chop
  params: { preset: psy_vox, words: "yo ah wa" }
  clips: { drop: "c4+eb4+g4 . . c4+eb4+g4 . . bb3+d4+f4 . . . c4+eb4+g4 . . . . ." }
```

## granular: grain cloud over a per-note source
`source`: supersaw | saw | sine | noise (pitched) | pluck | voice (uses `vowels`) | or `sample: path.wav` (repo-relative).
| preset | what |
|---|---|
| cloud | slow drifting supersaw cloud |
| shimmer | long grains + octave-up shimmer, 3/8 echo |
| freeze_pad | frozen at one position, held pad |
| glitch_spray | tiny 1/32-synced grains, ±7 st spray, reverse |
| noise_wash | pitched-noise wash |
| vox_cloud | choir-ish grains from the vocal tract |
| pluck_dust | sparkling pluck fragments |
Key params: `size` s, `density` grains/s, `spray` semitones, `octaves` 0..1 (octave-jump chance), `position` 0..1, `jitter`, `scan` (position speed),
`freeze` true/false, `reverse` 0..1, `spread` 0..1 stereo, `window` (hann|perc|tri), `sync` ('1/16' grid grains) + `sync_prob`, `src_len`, `a`/`r`.
```yaml
- id: grains
  kind: note
  inst: voice.granular
  params: { preset: cloud, spray: 0.3 }
  sweeps: { breakdown: { density: [10, 60], size: [0.25, 0.05] } }
  clips: { breakdown: "c3+g3+eb4 - - - - - - - - - - - - - - -" }
```

## organic_pluck: Karplus-Strong string + modal bars/tines + body resonance
| preset | what |
|---|---|
| kalimba | tine modes 1:5.95:11.8 + click |
| oud | nylon-ish KS string, 4 body peaks |
| hang | harmonic shell modes, long ring |
| marimba | bar modes 1:4:9.2, short |
| koto | bright long string |
| nylon | soft guitar |
| harp | soft pluck, long |
| mbira_buzz | kalimba with buzzing rattle |
| psy_wood | short woody psy pluck + echo |
| steel_drum | pan modes |
Key params: `string` / `modes` (mix of KS string and modal resonators), `ratios`, `mode_amps`, `mode_decays`, `decay` s, `decay_track` (higher = shorter),
`damping` 0..1, `brightness` 0..1, `pick` (position), `click`, `body` 0..1 + `bodies: [[hz, q, db], ...]`, `buzz`, `spread`, `choke` ('off'|'mono'|'note'), `transpose`, `octave`.
```yaml
- id: kal
  kind: note
  inst: voice.organic_pluck
  params: { preset: kalimba, delay_wet: 0.2, delay_time: "3/16" }
  clips: { groove: "c5 . eb5 g5 . c6 . bb5 . g5 . eb5 f5 . g5 ." }
- id: oud
  kind: note
  inst: voice.organic_pluck
  params: { preset: oud, damping: 0.2, brightness: 0.65 }
  clips: { groove: "c3 c3 db3 . eb3 . f3 g3 . ab3 g3 . f3 eb3 db3 c3" }
```
Measured (4 bars, 128 bpm, C minor): every preset tested peaks −6.0 dBFS; RMS talkbox −24…−16, chop −21, granular −29…−22, plucks −22…−18 dB.
Audition (all ten, in order robot/speak/yoi/psy_vox/cloud/glitch/kalimba/oud/hang/marimba): /cdn/value.8353c0d29a44a90edbbffad9a689ae9dae25d939341a6c9aba9aa0f27c2e75ad.mp3
