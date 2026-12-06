# fx.py: transitions cheat sheet

`inst: fx.<name>` on a `kind: drum` track. **One hit = one gesture.** Without `bars:` the gesture lasts as
long as the hit is held with `-` (or its default length). With `bars:` the gesture lasts exactly that many
bars from the hit, so a single `x` is enough. `anchor: end` makes the gesture *end* on the hit instead: put
the `x` on the downbeat of the drop and a reverse cymbal or riser lands exactly there.
Velocity (`X` vs `x` vs `o`) scales each gesture (0.6..1.0). Seeded per track id, so the same input always renders the same audio.
Each instrument's loudest moment peaks at 0.5; set the level with the track's `gain`.

The old three (`riser`, `impact`, `sweep`) produce exactly the same audio as before (bit-identical tested).

## Shared params (every new instrument)
| param | default | what |
|---|---|---|
| `bars` | per inst | gesture length in bars (sweepable: the value at the hit) |
| `anchor` | `start` | `end` = the gesture finishes on the hit |
| `space` | 0 | reverb send 0..1 |
| `size` | 0.6 | reverb size 0..1 (T60 0.6..8 s) |
| `tone` | 0.5 | dark..bright: reverb damping and the source's brightness |
| `width` | 1.0 | M/S: 0 mono, 1 as is, 2 extra wide. **Sweepable live** |
| `hp` | ~30 | high-pass Hz after the filter |
| `filter` | per inst | `lp` `bp` `hp` `lpbp` `bphp` |
| `note` | per inst | root (`f1`, `c5`, midi int); a note-track token overrides it |

Pitches are in semitones, filter values in Hz. A `from -> to` pair is the trajectory inside one gesture.
`sweeps:` on `cutoff`, `rate`, `pan`, `width` replaces the built-in trajectory with render.py's section curve (sample-accurate).
Any other swept param is read once, at the hit (e.g. sweep `pitch_to` across a section so every repeat drops further).

## downlifter  (default 2 bars, `lp`)
Bright noise plus a detuned saw body that falls in pitch and closes its filter: the exhale after a peak, or the bar before a breakdown.
`cut_from 12000` `cut_to 150` `curve 0.6` (<1 = closes fast early) `pitch_from 0` `pitch_to -24` `note c5`
`body 0.35` (saw level) `color 0.15` (0 white..1 dark noise) `reso 0.3` `decay 1.0` (higher = holds longer). Sweep: `cutoff`, `width`.

## reverse_cymbal  (default 1 bar)
A crash rendered backwards: it swells and ends on a hard cut. Use `anchor: end` with the `x` on the downbeat.
`tune 340` (ring Hz) `noise 0.55` (noise vs metal ring) `cut_from 1500` `cut_to 15000` `curve 1.2` `hp 300`.

## noise_wash  (default 4 bars, `bp`)
A filtered noise bed with a slowly swept band, stereo drift and fades. The long psy build, or the air under a blend.
`cut_from 300` `cut_to 9000` `curve 1.0` `reso 0.35` `motion 0.3` (wobble + L/R breathing) `motion_bars 1`
`fade_in 0.5` `fade_out 0.15` (fractions of the gesture) `color 0.2`. Sweep: `cutoff` (whole-section curve), `width`.

## tape_stop  (default 1 bar)
Varispeed slowdown, pitch and time falling together, applied to a built-in stand-in for the music:
`source groove` (psy kick + KBBB rolling bass + offbeat hats), `bass`, `chord`, `tone`, `noise`.
`hold 0.25` (fraction played at full speed first) `curve 1.4` (higher = drops sooner) `note f1` `tone 0.6`.
It cannot slow down the actual mix (each instrument renders alone); use it on its own over a muted bar, or pair it with a mute of the other tracks.

## vinyl_brake  (default 1 bar)
A turntable brake: a linear slowdown with crackle. `spinback: true` = the DJ rewind (the record runs fast backwards, then winds down).
`hold 0` `curve 1.0` `crackle 0.15` `spin 3.0` (rewind speed ×) `source groove` `note f1`.

## gate_stutter  (default 1 bar, `lp`)
A rhythmic chop whose rate accelerates (e.g. 1/16 to 1/32), optionally rising in pitch: the classic psy roll into the drop.
`rate_from 1/16` `rate_to 1/32` (`1/8`, `1/16t`, `1/8d`, or a number per bar) `curve 1.5` `duty 0.55` (gate open fraction)
`mode repeat` (every gate replays the same slice = beat repeat) | `chop` (the source runs on, the gate cuts it) `offset 0` (16ths into the source)
`pitch_from 0` `pitch_to 0` `pitch_curve 1.5` `level_from 1` `level_to 1` `source chord` (`chord: minor|major|sus|fifth|phrygian|dark` or a semitone list)
`cut_from 2500` `cut_to 9000` `reso 0.2`. Sweep: `rate` (divisions/bar), `cutoff`, `width`.

## sub_drop  (default 1 bar, mono)
A sine boom that bends down in pitch, saturated, on the first beat of the drop.
`note f1` `pitch_from 19` `pitch_to -5` `curve 0.45` `release 0.45` (fraction that fades) `drive 0.35` `click 0.3` `tone 0.3` (how much harmonic grit gets through).

## whoosh  (default 1 bar, `bp`)
A doppler pass: a noise band (plus an optional tone) rises toward a peak and falls away, panning across the stereo field.
`pan_from -1` `pan_to 1` `peak 0.65` (where the closest moment sits) `cut_from 400` `cut_to 7000` `reso 0.45` `body 0.15` (doppler tone) `note c4` `color 0.1`.
Sweep: `pan` (replaces the pan path), `cutoff`, `width`.

## riser / impact / sweep (unchanged)
riser: `brightness 0.8` sweepable. impact: `size 0.9`. sweep: `brightness 0.7` sweepable. See the docstrings in fx.py.

## Copyable tracks
```yaml
  - id: wash
    name: wash
    kind: drum
    inst: fx.noise_wash
    gain: 0.35
    params: { bars: 16, cut_from: 250, cut_to: 11000, reso: 0.4, motion: 0.35, space: 0.5, size: 0.8, width: 1.4 }
    clips: { build: { once: ["x . . . . . . . . . . . . . . ."] } }

  - id: roll
    name: stutter roll
    kind: drum
    inst: fx.gate_stutter
    gain: 0.5
    params: { bars: 2, anchor: end, rate_from: 1/16, rate_to: 1/32, pitch_to: 12, source: chord, chord: phrygian, note: f3, space: 0.2 }
    clips: { drop: { once: ["x . . . . . . . . . . . . . . ."] } }   # ends on the drop's first beat

  - id: revcym
    name: reverse cymbal
    kind: drum
    inst: fx.reverse_cymbal
    gain: 0.4
    params: { bars: 1, anchor: end, space: 0.3 }
    clips: { drop: { once: ["x . . . . . . . . . . . . . . ."] } }

  - id: boom
    name: sub drop
    kind: drum
    inst: fx.sub_drop
    gain: 0.6
    params: { bars: 2, note: f1, pitch_from: 19, pitch_to: -5, drive: 0.4 }
    clips: { drop: { once: ["X . . . . . . . . . . . . . . ."] } }

  - id: fall
    name: downlifter
    kind: drum
    inst: fx.downlifter
    gain: 0.4
    params: { bars: 4, cut_from: 14000, cut_to: 120, pitch_to: -24, space: 0.6, size: 0.9 }
    clips: { break: { once: ["x . . . . . . . . . . . . . . ."] } }

  - id: pass
    name: whoosh
    kind: drum
    inst: fx.whoosh
    gain: 0.35
    params: { bars: 1, pan_from: -1, pan_to: 1, space: 0.3 }
    clips: { build: ["x . . . . . . . . . . . . . . .", ". . . . . . . . . . . . . . . .", ". . . . . . . . . . . . . . . .", ". . . . . . . . . . . . . . . ."] }   # one pass every 4 bars

  - id: brake
    name: vinyl brake
    kind: drum
    inst: fx.vinyl_brake
    gain: 0.5
    params: { bars: 1, crackle: 0.2 }          # spinback: true for the rewind
    clips: { break: { once: ["x . . . . . . . . . . . . . . ."] } }
```
Sweeping inside a section: `sweeps: { build: { rate: [8, 48], cutoff: [800, 14000] } }` on a `gate_stutter` with `bars: 8`.

Render speed: each gesture is numpy plus one short Faust pass; a 4-bar gesture renders in 0.3–0.8 s.
