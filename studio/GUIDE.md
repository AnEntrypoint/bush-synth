# STUDIO GUIDE: the endless set: generate, sound-design, arrange, mix (Bush Doof)
One document; the old fixed songs, their composer, briefs and docs are gone (lanmower 11-26 "get rid of all the old stuff"). Aim: the whole reach of Grouch, Dirty Hippy, Nervasystem, Electrypnose, Daft Punk, never the same section twice; nuanced and mature, never naive.

## 1. Pipeline
```
scripts/lib/data/guide.json             the steering (now / toward / morph); re-read by the clock every 3 s
  python3 studio/guide.py ...            set, toward, land, save/load snapshots (§11)
scripts/live/gen/{index,rhythm,bass,melody}.js   seeded plan(guide, idx, bar0) + section(sec): drums, bass, parts as patterns
places/main/sim.js                       the clock: always generated; place.state.music (gen: true) + place.state.gen {cur, next, guide}
scripts/live/gen-band.js                 current + next section -> the one rack row live-rack (kit, bass, parts params)
scripts/live/rack-next.program.js   the live Faust rack, built by:
  python3 studio/rack.py [--next]        from kit.program.js + preview.program.js + studio/voices.json voices; only for new FEATURES
  scripts/lib/data/live-band.yml         the rack's kit banks (drum hits per kit, read by gen-band.js); kit names song12/song13 are bank ids
studio/voices.json                       named voice patches compiled by studio/wasm.py; studio/instruments.json the kit/synth track params
scripts/live/rack-watch.js               per-page watchdog: beat log with kit level, silent-part timers, rack replace
OFFLINE PROOF (DawDreamer, before anything reaches the page)
  python3 studio/gen_proof.py ...        render generated sections, measure against studio/refs/measured.yml (§11)
  node studio/offline/harness.mjs        real rack.program.js on a virtual clock (RACK=next reads scripts/live/rack-next.program.js)
  python3 studio/rackprof.py             DSP cost per voice
  python3 studio/audition.py --preset P [--explore N] [--macro k=v] [--morph a,b] --notes '<bar>' --bpm B
  flock /tmp/studio-render.lock python3 studio/sweetspots.py search <role> --n 14 --seed 1
  python3 studio/refmeasure.py | refsections.py   measure the artists' own audio -> studio/refs/measured.yml, sections.yml
  python3 studio/status.py --run '<cmd>' wraps long jobs so the F8 overlay shows them
```
- Steer with guide.json; a new sound is a patch, a new pattern family a generator setting in `DEFAULTS`. The page takes every change in place; the clock never restarts.
- Render jobs share `/tmp/studio-render.lock`; `STUDIO_WORKERS=2`. Delete render files older than 1 h (disk rule); renders are proof, never played.
- Artist notes (sound, arrangement, sources): studio/refs/<artist>.md + .yml; measured spans: refs/measured.yml.

## 2. Rules that never bend
| Rule (creator) | Do |
|---|---|
| "we dont want to play samples we want to play live instruments from faust"; "get rid of any renders" | Page plays generated Faust DSP only. Renders exist to check, then are deleted. `sample:` params unused. |
| "the music should never stop, it should play while we make our changes" | Every change is a live patch or roll; sim.js clock never restarts. Rack replace only via `rackNext` in place. |
| "music must always have a current track and a destination track that its remixing over to" | The clock always holds `cur` and `next`; the rack plays A and B windows; `toward` + `morph` glide the settings across sections. |
| "our rule is no comments" | No comments in .py/.js/.yml code or data you write. Notes go here or in studio/AGENTS.md. |
| "I want nothing muted, so if they were silent by mistake, put them back. If it was on purpose, tell me the reason first." | Every track in tracks: is in some section's voices or arrangement; a planned silence is named in the return. Check zero-hit tracks after compose. |
| "the sound design of every track must be appropriate, not always the same" | New patch values per song (§5); never copy the previous song's sound: block. |
| "all the synths must have maximum in place patchability" | New sound = patch (params live). Rebuild rack only for a new feature. |
| "make sure the sound design is what we referenced" / "execute the artists we provided not dumb acid trance" | Every sound line traces to a reference row below. |
| "we dont liek synthwave" | No supersaw, hoover, chiptune, major/synthwave cadences, video-game registers. |
| "none of the referenced artists use distorted kicks or basses" | kick/bass `drive`, `post_drive`, `grit` effect on kick/bass, `sub_drop drive` = 0. Ref files listing kick drive .2-.3 or kick_daft_compressed bitcrush are overruled. |
| "32 is too short for a 'track'" | The arc reads as a track: 7-11 min (200-300 bars) psy, 4-7 min filter house, before it turns into the next. |
| "we dont want formulaic setups ... even genres" | Ranges, not presets. Genre may change per song. |
| "rendering must always happen as quickly as can be achieved, automatically" | Render the section you changed, 4-8 bars, not the whole song. |
| "we must continually hear our progress" | Every guide change goes live; listen before the next change. |
| Prove offline before live | gen_proof the changed setting (`--sweep`, `--corners`) + harness.mjs before pushing a new generator setting or instrument. |

## 3. Reach per artist (range the artist spans -> what reaches it)
Names in the tables below are sound targets; reach them through generator settings (§11 table, `guide.py list`).
Artist profiles: studio/refs/<artist>.yml + .md; measured spans in refs/measured.yml.

### Proven ranges (studio/refs/proof.yml; re-run: `GEN_PROOF_SPANS=sections python3 studio/gen_proof.py --corners --corner-sections 2 4 --seconds 58.5`)
Guides that land them: scripts/lib/data/guides/grouch.yml, dirty-hippy.yml. Columns: measure | Grouch span | Dirty Hippy span | default (groove/peak) | grouch guide | dirty-hippy guide | control.

- bpm: 127.9..135 | 131.8..138 | 131.9/132 | 132/132 | 136/135.9 | guide bpm
- kick_f0: 48.4..70.9 | 34.3..120 | 150.3/141.2 ✗ | 50.1/50.1 | 49.9/50 | rhythm.patch.kick tune/root_hz, decay, pitch_env, pitch_time (offline only; live kit kick fixed in kit bank)
- kick_knock_hz: 54.2..83.1 | 45.3..89.1 | 83.6/83.7 | 71.9/71.9 | 85.5/85.8 | rhythm.patch.kick tone, knock (knockHz=95*(0.4+tone))
- kick_tail_ms_-20dB: 27..225 | 21..250 | 80/80 | 224/224 | 196/197 | rhythm.patch.kick decay, sub
- kick_click_db: -24.9..-8.2 | -24.5..-6.5 | -11.3/-13.3 | -7.8/-5.4 ✗ | -9.8/-7 | rhythm.patch.kick click/click_ms/tone; kit hits stacked on kick steps (shaker/rim/wood/clap) dominate
- 16th_late_ms_odd: -45.1..51.6 | -54..50.3 | -12.4/-11 | -1.2/0.1 | -15.2/-15.1 | swing, rhythm.swing_scale/swing_offset
- 16th_late_ms_even: -45.5..-4.7 | -51.3..58.5 | -22.9/-22 | -13.5/-10.1 | -23.3/-22.2 | pocket_ms, swing
- offbeat_hat_late_ms: -46.1..-0.9 | -51.5..79.2 | -22.5/-22 | -12.4/-10 | -23.1/-22.2 | pocket_ms, swing
- bass_off_vs_on_db: -12.4..4.3 | -14.2..5 | -7.6/-7.5 | -8.2/-8.9 | -10.2/-10.4 | bass pattern/gaps, mix.bass
- centroid_hz: 85..1479 | 83..1266 | 633/701 | 327/364 | 374/403 | mix.parts, mix.kit, part patch cutoff
- band_20_60: -41.5..-1.4 | -40.2..-0.7 | -9.1/-9.6 | -2.1/-2.2 | -4/-4.2 | root_hz, kick tune, mix.bass
- band_60_130: -34.4..-2.8 | -26..-2 | -3.3/-3.4 | -6.8/-7 | -4.6/-4.5 | root_hz, mix.bass, kick knock
- band_130_400: -15..-3.9 | -17.5..-1.9 | -6.5/-6.2 | -10.7/-9.9 | -8.1/-7.9 | mix.parts, bass cutoff
- band_400_2500: -22.5..-2.3 | -22.5..-1.5 | -9.1/-9.3 | -12.3/-12.4 | -11.9/-12 | mix.parts, part patches
- band_2500_8000: -30.5..-6 | -29.1..-9.5 | -13.1/-12.4 | -16.2/-15.4 | -15.8/-15.3 | mix.kit hats/shaker, part patches
- band_8000_20000: -32.8..-13.8 | -50.5..-14.4 | -19/-18.3 | -22.2/-21.6 | -21.5/-20.9 | hat/ride tone, mix.kit
- side_20_130_db: -38.6..1.6 | -54.3..-10.5 | -33.3/-37.2 | -35.9/-39.7 ✗ | -37.8/-41 | kick stereo, bass width (bass width does not reach <130 Hz)
- side_130_1000_db: -16.4..1.4 | -17.7..2.1 | -11.3/-11.5 | -10.1/-10.8 | -12.6/-12.9 | part pan/width
- side_1000_5000_db: -12..0.4 | -12.6..0.9 | -4.3/-4.5 | -4.4/-4.6 | -4.4/-4.5 | part pan/width, kit pan_spread
- side_5000_20000_db: -18..-0.1 | -16.5..0.6 | -3/-3 | -3.4/-3.3 | -3.1/-3.1 | hat/shaker pan_spread
- crest_db: 7.5..21.3 | 8.1..21.4 | 10.2/10.3 | 8.6/8.8 | 9.2/9.3 | mix.kit vs mix.parts, bus

Open gaps: Grouch kick click runs hot (other kit hits stacked on kick steps set it, not the kick click); nothing controls width below 130 Hz; kick patches now reach the live kit through gen-band.js (tune/root_hz, pitch_env, pitch_time, decay, click, tone, sub), unheard live.

### Grouch (prog / psy-prog / dub)
| Axis | Range | Reach with |
|---|---|---|
| Tempo | 125-143 inside one track (measured); catalogue 80-135; In Dub 80-100 half-time | guide `bpm`; tempo ramp across a section boundary needs a new segment (one song = one bpm in set_live): split dub and prog halves into two songs blended `tempo: ramp` |
| Swing / timing | kick+bass straight; hats PUSHED early -13..-45 ms, odd 16ths +6..-34 ms; hand drums swing .08-.48 (54-62%) | `swing` .08-.40 on hats/perc only, track `nudge_ms` -10..-40 on hat, `pocket_ms`, kick/bass `swing: 0` |
| Kick | f0 49-56 Hz, knock body 58-78 Hz, tail 131-169 ms, click -9..-16 dB | kick_psy_prog, `root_hz` 49-52 (tune), `decay` .9-1.2, `knock_ms` 15-22, `click` .3-.55 |
| Bass | gapped off-beat (5-7.6 dB under kick slot) K.bb gallop (most), Kbbb (darker, ≥132), K..b; FM rubber or rolling saw; In Dub: sub808 glide on 1 & and-of-3 | sections `bass`, `bass_cap` 4-6, `colour` .2-.45, `fm_bite` .4-.7, bass duck .25-.7 |
| Perc / foley | percussionist first: conga/bongo call-response, wood, rim, shaker ghosts, offbeat open hat; no 16th closed hats | `busy` .5-.8, `ghost` .5-.8, perc_pool/perc_keep, `perc_poly` 3/5/7 |
| Leads / squelch / zaps | grouch_squelch S&H on 24 dB BP, talkbox gurgle 1-3 pitches answering bars 4 & 8, bubbling FM squiggle idx 2-4, plain sine sequence lead | `squelch` .6-.85, `talk` .5-.9, `wobble` 18-60, `lead_oct` 3-4 |
| Pads / atmos | barely any; one dub_chord_wash in the break (the only wide wet moment) | voices in break only, width 1.3 |
| Space / dub | dry core, throws on one hit per 4-8 bars, 3/16 pingpong fb .42-.55; In Dub: 1/8d sends .3 | `throw_every` 4-8, `wet` .4-.6, `feedback` .42-.6 |
| Arc | 230-290 bars: intro32 groove64 break16-32 build16 peak64-96 outro48; dub-to-prog morph inside one archive mix | sections bars/energy; peak adds sub weight + FM grit, not treble |
| Mix | crest 10.6-13.7, LUFS -11.4 (-18..-8.5), tilt +.2..+.4 crisp; 85% energy <500 Hz | master loudness -11..-9, ceiling -1.5, `dark` .35-.55 |

### Dirty Hippy (Zenon dark prog <-> downtempo cinematic)
| Axis | Range | Reach with |
|---|---|---|
| Tempo | dark prog 119-136 (median 128); downtempo/cinematic half-time 71-83 (reads 142-166) | `bpm`; half-time = kick on beats 1 & 3 (kick track or kick key) at 142-166, or bpm 71-83 four-floor |
| Swing / timing | near grid ±13 ms; swing .03-.06 | `swing` .02-.08, `pocket_ms` 0-4 |
| Kick | prog: tune ~50, decay .26, click .3; abyss: f0 41-67, tail 180-250 ms boomy, click -11..-14 | `root_hz` 41-67, `decay` 1.5-3.5 (abyss) / .8-1 (prog), `click` .25-.4, kick_house_round for the long tail |
| Bass | KbbbKbbb rolling, held root 16-32 bars, filter moves not notes; abyss: sustained under the kick (no gap) | `bass_cap` 3-4, `colour` .05-.2, bass fs>0 + duck .2 (held) or duck .8 (prog roll), cutoff 220-600 |
| Perc / foley | quiet 16ths in every register, perc_metal re-picked each 8 bars, glitch edits | `busy` .3-.5, `ghost` .3-.5, `mutate_every` 8 |
| Leads | almost none; squelch_acid morphing to bubbling FM over the peak, -14 dB under bass; gliss lead only in break | `talk` .2-.5, `lead_db` -4..-2, `squelch` .5-.7 |
| Pads / atmos | long dark pad + field/granular vox cloud; mids rise only in breaks | dark_pad space .85, voice.granular vox_cloud |
| Space | hall .7 tone .35, 1/8d fb .45-.5 lp 3500; width grows with frequency | `wet` .55-.8, `echo_lpf` 3000-3800, `width` .6-.85 |
| Arc | 210-257 bars intro32 groove64 break32 build16 peak64-80 outro18-32; one element per 8 bars; section dynamic range 1-19 dB | energy .15-.9 across sections; breaks drop kick+sub |
| Mix | darkest of all: 90% <150 Hz, centroid 162-251 (prog) 174-237 (abyss); LUFS -9.7; crest 9.5-12.8; tilt -.3..-.5 | `dark` .7-.95, master tilt -.4 |

### Nervasystem (goa / full-on long form)
| Axis | Range | Reach with |
|---|---|---|
| Tempo | 136-145 (median 139.5); older works slower | `bpm` |
| Swing | 0-.12; microtiming -.16..+.07 of a step; cross-rhythm from 3-step cells, not swing | `swing` 0-.1, `perc_poly` [3,...] |
| Kick | tight: tune 47, decay .05-.16 (~140 ms), click .4-.85, pitch_env 4-10 | kick_psy_tight, `decay` .6-.85, `click` .55-.85, `knock_ms` 10-15 |
| Bass | Kbbb (5/8 tracks), K.bb / K.b. / octave goa; saw lp24 cutoff 160-650 envmod 2.8-3.2 fd .06-.14; swept 500->1100 at peak | `bass_cap` 6, `colour` .1-.3, patch bass cutoff [500,1100] |
| Perc | metal perc 3/5 cells 3/16 delay, hats humanize_vel .04-.2, gate stutter at phrase end | `busy` .4-.6 |
| Leads | acid IS the hook: reso .75->.95, enters closed, opens over 32-64 bars (groove 300->1500, peak 700->3500); screech korg35 reso .88-.98 answers it; arp vs arp2 12-against-16 | `squelch` .75-.95, `talk` .7-1, `fm_bite` .6-.9, `lead_oct` 3-5 |
| Pads / atmos | ringmod/BP-noise sweeps panning wide, phaser dark pad, granular glitch spray in break | sweep voice lfo2_pan .4-1 |
| Space | 3/16 + 1/16 pingpong, returns HP 300-500 | `wet` .4-.6, `feedback` .4-.75 |
| Arc | intro32-64 (no kick) lock32 layer64-96 peak72-128 dissolve40-72; morph every 8; never silent breakdown or EDM riser | sections; `phrase` 8, `mutate_every` 8 |
| Mix | LUFS -9..-12, crest ~10.3; break centroid 190->2000 (mids light up) | `dark` .4-.6 groove, .2-.4 break |

### Electrypnose (modular jam, genre-hopping)
| Axis | Range | Reach with |
|---|---|---|
| Tempo | 120-145 (to 193); housey 125-128, psy 132-138 | `bpm`; hop per song |
| Swing | .04 psy; .06-.08 hats on house side; dnb/glitch fills | `swing` .03-.1 |
| Kick | kick_psy_prog sub .5 click .45 decay .2 | `decay` .8-1, `click` .4-.5 |
| Bass | K.bb gallop (4/9), fm_bass idx 1.5-5 swept, funk_bass fd .18 glide .04 on house side; genre hop = swap bass engine across a break, keep kick + acid | `fm_bite` .5-.9, section `bass` changes at break |
| Perc | snare_909 broken layer in peak; 32-token glitch fills at bars 8/16; halftime switch | `busy` .5-.8, `throw_every` 2-4 |
| Leads | quirky FM lead 3-5 notes wide leaps, index swept per phrase; acid303 reso .75-.78 one phrase 32+ bars, sweep groove 350->1400 peak 900->3200; zaps 1/8d | `talk` .6-.9, `bend` .5-.8, `fm_bite` |
| Pads / atmos | FM blips and pads wide in the mids (width 1.4-1.45 pingpong) | `width` .7-.9 |
| Space | pingpong 3/16, wide mids, narrow hats | `wet` .5-.7 |
| Arc | 7-11 min; intro32 groove64-96 break16-32 build8-16 peak64-96 outro32-80; 4-8 bar loops arranged by mute/unmute; odd 12-bar fill sections; surprise ~30% | `mutate_every` 4-16, `phrase` 4-12 |
| Mix | brightest: centroid 820-3190; LUFS -9..-13.7; air almost none | `dark` .2-.45 |

### Daft Punk (filter house face)
| Axis | Range | Reach with |
|---|---|---|
| Tempo | 111-126 (loop king at 120-124) | `bpm` |
| Swing | .02-.33 (median .12); clap -5 ms | `swing` .1-.2 hats, `pocket_ms` |
| Kick | round, pumped from the BUS (4:1, attack 9-10 ms, release to the next kick), never bitcrushed | kick_house_round, mixbus comp; kick drive 0 |
| Bass | funk_bass cutoff 700 fd .12 glide .04 K.b.K.b.K.bbK.b. octave disco; 60-150 Hz band carries | section `bass`, `colour` .3-.5 |
| Perc | hat_house_open offbeat 8ths choke, clap 2/4 dry, 3-5 fat parts only | `busy` .2-.4 |
| Leads | talkbox robot one phrase looped 60-80x; vocal_chop reordered each 8 bars; filter chord loop planed m7/maj7 | `talk` .5-.8, voice.talkbox robot, voice.vocal_chop |
| Pads | daft_filter_chords lpf 300->8000 over 16-32 bars reso .45, phaser 2 bars | patch chords cutoff [300,8000] |
| Space | near mono (width .05-.15), delay on the hook only | `width` .2-.35, `wet` .2-.4 |
| Arc | 4-7 min intro16 groove32 break16-56 (beatless) build8 peak48 outro16; loop never changes, only filter and mutes; new material every 32+ | `mutate_every` 32, sections |
| Mix | crest 15.6 (most dynamic), LUFS -7..-13 | master loudness -11 |
- Daft Punk is a FACE, not the base: disco Ebmaj7 chords, slap bass, latin hand drums in a psy song read as nu-disco (heard wrong). Use its filter sweeps, pump, loop-by-mute.
- Outer faces for wider reach: Merkaba 133-138 (acoustic kick transient, 5-note bass phrases), Kalya ~100 psybass, Kaminanda/Ott 92-95 dub tape, Desert Dwellers 100-123, Tipper 100 (32-token glitch bars), Hedflux 90-135 (dry vs wet drops, master -11 ceiling -1.5).

## 4. Measured from the artists' own audio
Measured, 60 s windows, `python3 studio/refmeasure.py <wav...> --windows 4 [--artist grouch|dirty-hippy] [--against]`; numbers live in `studio/refs/measured.yml`. Status: measured, 2 named tracks below + 4 more in measured.yml (Grouch 3, Dirty Hippy 3); Nervasystem, Electrypnose, Daft Punk pending. Treat every number as a span to roll inside, never a point. Delete the audio after measuring.

### Grouch, Archive Part 1 Dub to Prog (8.7 min)
| Measure | Span | Means / set it with |
|---|---|---|
| Tempo | 125-143 bpm inside ONE track | tempo may move per section: a per-section guide bpm; a Grouch song may start dub-slow and end prog-fast |
| Kick f0 | 49-56 Hz | `root_hz` 49-56 (dial 40-67) |
| Kick knock | 58-78 Hz | `knock_ms` 15-25 (sweep ends lower, longer); `pitch_env` 3-6 |
| Kick tail to -20 dB | 131-169 ms | kick_psy_prog / kick_psy_tight; `decay` .2-.32, `sub` .3-.45; tail ends inside the 16th before the first bass note |
| Click | -9..-16 dB under kick peak | `click` dial .25-.6 |
| Off-beat hat | median -13..-45 ms vs grid (EARLY) | hat track `nudge_ms` -10..-40 (minus = ahead, clamp ±40); not `swing` |
| Odd 16ths | +6..-34 ms | perc `nudge_ms` -5..-30 plus `swing` .0-.08: pushed/rushed shuffle, late swing alone is wrong |
| Bass between kicks | 5-7.6 dB under kick slot | gapped off-beat bass: K.bb / K-b-b-b, `duck` .25-.5, bass `a`<3 ms `d` .09-.11 `s` 0 |
| Bands (dB of total) | 20-60 -3.5..-4.9 · 60-130 -3.6..-4.8 · 130-400 ~-10 · 400-2.5k ~-13 · 2.5-8k -12..-13.6 · 8-20k -15..-17 | low half dominant but the top is ALIVE: `dark` .35-.5, `tilt` +.2..+.4, hats `lift` up |
| Side vs mid | <130 Hz -23..-32 (mono) · 1-5 kHz -5..-12 (widest) · >5k ~-16 | master `mono` 120-140; width lives in 1-5 kHz (perc pans, squiggle, talk delay); air stays near centre |
| Crest | 10.6-11.3 dB | master glue .3, sat <= .3; do not limit past ~1.5 dB GR |
| Centroid | 580-780 Hz | brighter than any other measured track; reach it by percussion and squelch, not by bass |

### Dirty Hippy, The Abyss (preview; downtempo/cinematic face)
| Measure | Span | Means / set it with |
|---|---|---|
| Tempo | reads 142-166 = half-time 71-83 feel | guide bpm 140-166 with kick on 1 and 3 only, or bpm 71-83 straight; snare/clap on 3 |
| Kick f0 | 41-67 Hz | `root_hz` 41-67 (dial 40-67); tune kick to the song root, 2 octaves down |
| Kick tail | 180-250 ms (long, boomy) | kick_house_round or kick_psy_prog `decay` .35-.5 `sub` .5-.7; boom IS the bass in sparse bars |
| Click | -11..-14 dB | `click` .2-.35 |
| Timing | near grid ±13 ms | `swing` 0-.04, `nudge_ms` ±5, `pocket_ms` -4..4 |
| Bass vs kick | off-vs-on -1..+0.2 dB, flat 32nd profile | rolling/held bass UNDER the kick: sustained notes or 32nd rolls, `s` .5-.8, `duck` .6-.8 to carve, `bass_cap` 6 |
| Bands | 2.5-8k -18..-23 · 8-20k -24..-28 | `dark` .7-.9, `echo_lpf` 3000-3500, master `tilt` -.3..-.5, hats quiet or absent |
| Centroid | 174-237 Hz | the body lives under 250 Hz; leads sit low and filtered |
| Width | grows with frequency: side 1-5k -5..-10, 5k+ -5..-7 | beds and tails wide (`width` .7-1, synth width 1.3-1.5); lows mono |
| Section dynamics | 1-19 dB between quiet and loud | sections energy .1-1.0; breaks drop kick+bass AND level; `kit_db`/`synth_db` per section -6..+3 |
| Crest | 9.7-12.8 dB | light limiting; let breaks breathe |

### Per-artist envelopes (all measured tracks, measured.yml `dirty-hippy:` / `grouch:`)
| Measure | Grouch | Dirty Hippy |
|---|---|---|
| bpm | 125-147 | 130-166 (half-time faces included) |
| kick f0 / knock | 48-73 / 54-78 Hz | 36-78 / 45-82 Hz |
| kick tail | 24-225 ms (clipped to boomy) | 55-250 ms |
| click | -25..-9 dB | -21..-10 dB |
| off-beat hat | -47..-4 ms (always early) | -42..+14 ms (early to slightly late) |
| bass off-vs-on | -9.9..+4.5 dB (gapped to rolling) | -7.3..+0.2 dB |
| centroid | 104-782 Hz | 90-237 Hz |
| 8-20k | -37..-15 dB | -34..-21 dB |
| side <130 | -36..-23 dB | -38..-24 dB |
| crest | 7.6-11.6 dB | 9.2-13.1 dB |
| section dyn | 1.4-17 dB | 0.8-19 dB |
- Read: Grouch rushes hats on every track; Dirty Hippy spans live-prog (130 bpm, early hats, gapped bass, centroid 90-180) to cinematic (half-time, held bass). Both keep lows mono and push width into 1-5 kHz.
- Score a render against these: `python3 studio/refmeasure.py /tmp/out.wav --windows 4 --artist grouch --against` prints a verdict per measure.

## 5. Variety engine
The artist is a SPACE; each song is one roll inside it. Roll these per song (and re-roll per section where marked) from section 3/4 spans:

| Choice | Roll scope | How |
|---|---|---|
| Tempo | song; Grouch/Electrypnose also per section | guide `bpm`; a per-section guide bpm |
| Root / mode | song | guide `key`/`scale` (theory.py modes); kick `root_hz` follows the root |
| Swing sign + amount | song, hats re-rolled per section | `swing` dial 0-.62 (late); per-part `pocket_ms` -40..+40 (minus = early) |
| Kick tail / knock / click | song | `knock_ms` 10-25, `click` 0-1, kit `decay`/`sub` per track |
| Bass gap vs roll | song; flip once per song | gen core pattern K.bb / Kbbb / K..b / held; `duck`, `bass_cap`, `colour` |
| Brightness | per section | `dark` 0-1, `echo_lpf` 3000-6000, sweeps |
| Width curve | per section | `width` 0-1, `wet`, `feedback` |
| Arc shape | song | section list + energies (section 7 arcs) |
| Lead family | song | squelch / acid / talk / sine / FM zap / none (`talk`, `lead_oct`, `squelch`, `fm_bite`) |
| Perc palette | song | hand drums / metal ticks / wood / glitch (`busy`, `ghost`, `throw_every`) |
| Space type | song | dry tight / dub throws / cinematic wash (`wet`, `feedback`, `throw_every`) |

Rolling:
- Seed: guide `seed` (or section idx) = new dice; `guide.py set <path>=<v>` pins one choice.
- Explore timbre: synth `explore: {seed: <section index or new>, amount: .2-.4}` audible variation; .6-.85 for a new face; 0 = preset.
- Settings: `now` sets the centre, `toward` + `morph.bars` glide the set elsewhere. Write only what departs from default.
- Pick the dial value by drawing inside the artist span, not by copying the last song: e.g. Grouch hats `nudge_ms` uniform -40..-10, DH kick tail 55-250 ms.

Anti-sameness (check a new guide snapshot against the one before it):
- [ ] Shares no more than 3 of: tempo (±2 bpm), root, swing sign+amount (±.03), kick tail (±20 ms), bass gap/roll, brightness (`dark` ±.1), width curve, arc shape, lead family, perc palette, space type.
- [ ] Never same lead family AND same bass pattern.
- [ ] Never same arc shape twice in a row.
- [ ] Section energies differ in at least one peak position or valley depth.
- [ ] Tempo steps <5% between neighbours unless a cut/halftime blend is written (R18, set rules).
- [ ] Key same, a fifth or relative between neighbours (R18), but not the same mode AND root three songs running.

## 6. Instruments and FX
Every live sound is Faust on the page; these Python instruments are the offline proof of the same params.

### kit.drum (`inst: kit.drum`, `params: {preset, ...}`; tokens `X` accent `x` hit `o` ghost (-12 dB, darker))
| Param | Range · default | Sweet spot / rule |
|---|---|---|
| tune | Hz · kick 50 | kick = root 41-56 Hz (higher only for a punchy prog face, up to 73) |
| decay | .02-3 s | kick tail 130-250 ms per section 4; hats .03-.12; choke open hats |
| click | 0-1 · .5 | .25-.6 |
| pitch_env / pitch_time | 1-8 · .005-.1 s | ratio 3-8, time .015-.025 (knock) |
| sub | 0-1 | .3-.45 tight; .5-.7 boomy |
| drive / bitcrush | 0-1 | 0 on kick (creator: no drive on kicks or bass); perc only |
| tone | 0-1 | hats .35; metal .6 |
| lpf / hpf | 20-20000 / 20-2000 | hats hpf 300, lpf 8500-9000 |
| room / room_size | 0-1 | kick 0; perc <.3 |
| delay / delay_fb / delay_wet | '3/16' '1/8d'… / 0-.9 / 0-1 | perc 3/16 fb .4-.45 wet .3 |
| humanize_ms / humanize_vel | 0-10 / 0-.2 | hand drums 5-8 / .12 |
| variants | 1-8 | metal 4-6, re-pick every 8 bars |
| accent / accent_decay / vel_curve | 0-1 / .5-8 / .5-3 | open+closed on one track: accent_decay 6, choke |
| sweep / stutter / stutter_ms | zap 1-40 / 2-12 / 10-60 | zap 18 |
| pitch_by_note | bool | bubbles, toms follow notes |
| lift | dB | hats +5..+7, shaker +6 (noise voices vanish without it) |
Psy presets: kick_psy_prog (~170 ms), kick_psy_tight (~140 ms), kick_house_round (~300 ms), kick_daft_compressed (DP face only); hat_psy_open_shuffle, hat_house_open, hat_closed_soft; conga_house_hi/lo, bongo_house, perc_tribal_tom; perc_bubble, perc_metal_psy, perc_woodblock_psy, perc_rimclick_dry, snare_rim_ghost, clap_snap_dry; fx_zap_psy. Avoid in psy: ride_jazz (nu-jazz), kick_industrial, clap_big_room, trap/808 presets.

### synth (`bank: synth`, 38 presets, `params: {preset, ...}`; `~` = sweepable)
| Group | Params |
|---|---|
| Macros 0-1 | `tone` dark-bright · `motion` still-alive · `grit` clean-dirty · `space` dry-huge · `weight` thin-fat |
| Morph / explore | `morph: [A, B, 0-1]` (sweep it across a section) · `explore: {seed, amount}` (.2-.4 variation, 1 full reach) |
| Osc | osc1/osc2 saw square pulse tri sine noise supersaw fm pluck · osc2_mix 0-.85 · semi/cents · unison 1-9 · detune 0-55 c · pw · sub · noise · osc_ratio/index 0-9 · fm_env · fm_decay |
| Filter | lp24 lp12 hp bp notch ladder diode korg35 oberheim · cutoff 45-15000 · reso 0-.93 · keytrack · envmod -6..+7 oct · fa fd fs fr · drive |
| Amp / play | a d s r · accent · vel_to · mono · glide · slide (`~`) · voices · pitch_env/time · transpose |
| LFO x2 | shape sine tri saw square s&h · rate Hz or '1/16' '1/8d' '2bars' · depth 0-2 · targets _pitch _cutoff _amp _pw _pan _vowel |
| Colour | formant · vowel 0-4 · vowel_env · chorus · phaser · character · tape · post_drive · crush 0-6 (>=1.5 = silence) · decimate · hiss · post_lpf · hpf · low_shelf |
| Space | delay_wet · delay_time · delay_fb 0-.82 · pingpong · delay_lpf · reverb_wet · reverb_size · reverb_type zita/jpverb · width .5-1.5 · gain |
Psy presets: psy_rolling_bass, squelch_acid_psy, acid303, fm_bass, sub808; psy_lead_gliss, talkbox_lead, hoover; bubbling_fm_texture, dub_stab, dub_chord_wash; dark_pad, vocal_formant_pad, drone, riser_tone. Faces only: funk_bass, slap_bass, daft_filter_chords, chord_stab_house (Daft Punk); reese, wobble (outer reach). Avoid: supersaw_lead, chiptune_square, organ, strings/brass in psy (trance/synthwave/disco reads).

### Sweet spots (`python3 studio/sweetspots.py search <role> --n 14 --seed 1` under `flock /tmp/studio-render.lock`; `play <role> '<json>'` to audition)
| Role | Keeper | Bounds |
|---|---|---|
| Rolling bass | `{preset: psy_rolling_bass, explore:{seed:160,amount:.35}, space:.32}` | cutoff 120-520 (900 = electric bass), space <.4, no drive |
| Acid | `{preset: acid303, explore:{seed:227,amount:.6}, tone:.75, motion:.1, weight:.6, space:.67}` / `{preset: squelch_acid_psy, explore:{seed:725,amount:.6}, grit:.47, weight:.73, space:.29}` | reso .7->.93 = scream; must open over 16 bars |
| Pad | `{preset: vocal_formant_pad, explore:{seed:311,amount:.85}, tone:.49, motion:.71, weight:.75}`; softer `morph:[dark_pad,vocal_formant_pad,.67]` | vowel 0 a -> 3 o/u darker |
| Lead | `{preset: hoover}`; dirtier `explore{731,.6}, tone .55, grit .76, weight .2, space .68`; `psy_lead_gliss glide .12` | cutoff sweep 500-2600 |
| Talkbox | `{preset: talkbox_lead, osc1:saw, unison:2, formant:1, vowel:1.5, vowel_env:-2.5, lfo2_vowel:1.5, lfo2_rate:'1bar', chorus:.35, tape:.3, post_lpf:4800}` | lfo2_rate = how often it speaks; low gain, wet |
| Arp | `{preset: squelch_acid_psy, mono:false, d:.18, s:0, reso:.7, delay_wet:.4}` f2-c3; Grouch rattle `{preset: bubbling_fm_texture, tone:.4, grit:.6}` | keep <= c3 |
| Stab (provisional) | `{morph:[dub_stab,vocal_formant_pad,.5], d:.4, s:0, r:.3, grit:.6}` | dub_stab cutoff <=1400 = woodblock |
| Pluck (provisional) | `{morph:[bubbling_fm_texture,trance_pluck,.4], grit:.6}` | f3-f4 plucks = video game |
| Bell (borderline) | `{morph:[fm_bell,vocal_formant_pad,.5], tone:.4, space:.8}` f3-c4 held | integer FM c5+ = chime: ratio 3.5, index 2-3.5 |
| Riser / vocal sweep | `{preset: riser_tone}`; `{morph:[riser_tone,vocal_formant_pad,.41]}` | morph across the build |
- REGISTER is the toy switch: above c4 = toy; f2-c3 = psy. Judge stabs and plucks in the mix, not solo.

### voice (`inst: voice.<name>`, `params: {preset, ...}`)
| Inst | Presets | Key params |
|---|---|---|
| talkbox | robot, zapp, speak, yoi (1/16 vowel step), grouch_gurgle (4-voice 1/32 wobble), growl, whisper | `words` (phonemes, `_` silence, `-` joins), glide .06, `vowel_rate`, `shift` .85-1.2, sharp, breath, buzz, unison, detune, vib, mono |
| vocal_chop | ah_stab, oh_house, ee_chop, diva_stack, psy_vox (`fall`) | chords allowed; same tract |
| granular | cloud, shimmer, freeze_pad, glitch_spray, noise_wash, vox_cloud, pluck_dust | size, density, spray st, octaves, position, scan, freeze, reverse, spread, sync, sync_prob |
| organic_pluck | kalimba, oud, hang, marimba, koto, nylon, harp, mbira_buzz, psy_wood, steel_drum | string/modes, ratios, decay, damping, brightness, body, buzz |
- Talkbox in psy: tone .2, space .8, low gain, 1-3 pitches answering bars 4 and 8; a loud dry talkbox = pop vocal chop.
- organic_pluck/karplus in a psy peak = guitar/banjo; use psy_wood short with 1/8d echo, or keep for downtempo faces.

### fx (`inst: fx.<name>` on a `kind: drum` track; one hit = one gesture; `bars:` sets length; `anchor: end` lands on the hit)
| Gesture | Default | Key params |
|---|---|---|
| noise_wash | 4 bars bp | cut_from 300 cut_to 9000, reso .35, motion .3 (the psy build; air under a blend) |
| gate_stutter | 1 bar | rate_from 1/16 -> rate_to 1/32, mode repeat/chop, pitch_to, source chord, chord phrygian (the roll into the drop) |
| downlifter | 2 bars | cut 12000->150, pitch_to -24 (exhale after a peak) |
| reverse_cymbal | 1 bar | anchor end on the downbeat |
| sub_drop | 1 bar mono | note f1, pitch 19->-5 (keep drive low) |
| whoosh | 1 bar | pan -1->1, peak .65 |
| tape_stop / vinyl_brake | 1 bar | stand-in source only: pair with mutes |
| riser / impact / sweep | legacy | brightness; impacts rarely in psy |
Shared: space, size, tone, width (live-sweepable), hp, filter, note. Use psy transitions (wash, stutter, filter, subtraction), never EDM white-noise risers + impact as the main tension.

### presets (`inst: presets.<name>`; level .5 = -6 dBFS; drift + humanize default)
| Name | Use | Sweet knobs |
|---|---|---|
| grouch_squelch | talky FM/formant squelch lead | talk .6-1.6, reso .55-.85 |
| grouch_bubble | pitched FM blips, dub echo | bubble .7-2, echo .2-.45 |
| dh_rolling_bass | filtered rolling 16ths, cutoff walk | cutoff 220-600, roll .5-1.4 |
| dh_morph_pad | dark morphing atmos | morph .2-.8, room .3-.6 |
| ep_acid | 303-ish, `!` accent `~` slide | cutoff 250-900, envmod 1.5-4 |
| ep_glitch | repeat-slices, crush, steps | rate 1-3, crush .2-.7 |
| nv_laser | pitch-dive FM zap lead | zap 1-4, twist .3-.9 |
| psy_kick / psy_sub | matched kick + off-beat sub | length .14-.17 / .08-.12 s; sub drive 0 (no-drive rule) |
| hand_perc | conga/bongo/tabla strokes | tune -5..5 st, bright .3-.8 |
| drift_stab | analogue-drift poly stab | detune 6-20 c, cutoff 500-2500 |
| dp_disco_chords / dp_talkbox / fh_drums | Daft Punk face | cutoff 600-3000, pump .35-.7 / vowel 1-3 / squash .4-.8 |
| reverse_swell / downlifter | transitions | tone .2-.8 / fall 12-36 st |

### Synthesis patches to reach for (build from synth params)
| Patch | Recipe |
|---|---|
| Grouch squelch | saw -4 oct, S&H 1/16 on pitch (~half) + 24 dB BP cutoff (~3/4), verb after; sparse 1/4-bar slices |
| Liquid squelch | BP reso .65-.85, filter env a 15-40 ms d 80-150 ms, + 1/16T LFO |
| Zap | pitch_env +12..+24 st over 15-35 ms; formant or 2-12 ms comb; ±3-15 Hz shift; gated verb tail |
| Dub siren | sine 24 st drawn sweep, fold, post HP, chorus, 65 ms delay into verb |
| FM pluck | sine mod an octave down, filter env sharper than amp, s 0 |
| Pad wash | saw 2 unison undetuned, HP 25-30%, light drive, reverb rising to ~75% across the note; reversed = riser |
| Goa acid | saw/square 16ths, accents + slides, high reso, cutoff swept over 32-64 bars, enters closed |
| Screech | hard-sync or metallic FM, reso near self-osc, answers the arp |
| Bush bass | few notes (5 per phrase), K-B- / K-BB / dotted 8ths / octave jumps; FM +1/+2 oct sine 12-28%, FM decay 45-75 ms, ladder 950->110 over 65-110 ms |
| Mid-bass split | below 120-150 mono dry; 150-1.5k talking vowel layer |
| Generative motion | 2-3 stepped S&H LFOs (1/16, 1/8, dotted 1/16) on FM index / BP cutoff / vowel |

## 7. Arrangement

### Section shapes (what the generator's arc rows and settings should reach)
- Lengths multiples of 8 (16/32/64); DJs cue on 32/64/128 beats. `energy` 0..1 drives layer count, ghost rate, conductor and visions.
- Breaks: kick off, bass off or dub; drop beat 1 every N bars with a rim + sub swell. Quiet 20-45% velocity layers on odd cycles (3/5/7) across the barline.
- Tension cycle: 12 bars poly, 13-15 HP 200->1.5k, last 2 beats of bar 16 muted. Odd-cycle perc accents rotate 5/16 -> 7/16 -> 3/8.
- The floor (hat, shaker, tuned wood) never rotates; one other perc rotates per phrase; ONE parameter mutates per 16 bars.
- Silence 1/16-1/8 before each section change, tails included. Call/response between lead, bubbles, zaps; dub texture and send throws in breaks.

### Arc shapes (roll one per song; never reuse the previous song's)
| Arc | Bars (scale to tempo; keep proportions) | Moves |
|---|---|---|
| Zenon journey (Grouch / DH prog) | invocation 32 · lock 32 · conversation 48 · dub break 32 · climax by complexity 48 · deconstruction 32 (=224-256) | sub enters at 17 WITHOUT kick; kick drops on 1 of lock; no flashy lead for a minute; break: no kick, dub bass, sub bends down a 5th; return after a 1-beat vacuum, no roll; climax = 4-5 deeply expressive parts; leads leave first |
| Bush prog | intro 32-64 · groove A 32-64 · dub-out 16-32 · groove B 32-64 · outro 32 | groove B: shifted bass, darker lead, unexpected return |
| Goa voyage (Nervasystem) | atmos 1-2 min · lock-in · layering 32-64 · peak by counterpoint · deconstruction (8-11 min) | acid/arp enter closed, open over 32-64 bars |
| Classic two-peak (taste R31) | intro 0-14% (0.25-0.6) · build to 0.85-0.9 by 45% · break 45-60% (0.2-0.4) · drop/2nd peak 0.95-1.0 to 85% · strip to 0.3 | second peak adds something the first lacked |
| Jam drift (Electrypnose) | no fixed form; 16-bar blocks where one module is re-patched each block; genre may turn mid-track | tempo may move inside the track |
| Filter-house (Daft Punk) | 1-2 bar loop · 16-32 bar `lpf` sweep 300->8000 · drop-out of everything but the loop · return | pump `duck` .7-.9 |
| Downtempo cinematic (DH Abyss face) | long quiet/loud contrast: sections 1-19 dB apart | half-time feel, held bass, long tails |

### Layering and mutation
- Voices: intro 4-6, groove 8-12, peak 14-18 rhythmic voices; Zenon face: peak <= 5 at once (`peak_voices`). Pick per arc; never more than 8 syncopating (LHL >= 4).
- Change every 4 bars (a token, a ghost), every 8 (fill / layer in or out), every 16 (section-level: new part, filter state, bass variant).
- Bar-to-bar likeness 55-97%: write A A A A'. 100% for > 16 bars with no sweep = dead.
- Phrase ends 4/8/16 differ in one drum voice (drop kick's last hit, `o x X` pickup 14-16, 1-beat silence); bar 16 > 8 > 4.
- Surprise budget per 8 bars: 10-30% of parts play something unique; exactly one true one-off (zap, glitch, octave jump, dropout).
- Entrances staggered 4-8 bars, <= 2 per barline; subtract 1-2 bars before an upgrade.
- Brightness is the energy listeners hear: open `lpf` through builds (400 -> 6000 over 8-16 bars), close at the break; no lead filter fixed > 16 bars.
- Drive/resonance/FM index at peaks only; breaks clean, wet, wide; drops dry.
- Make variations by deleting: keep the best 1-2 bar slices of a long take, spread them sparse.
- Tension: subtraction, polyrhythm, filter opening, rising delay feedback. Zenon/Grouch faces: NO white-noise risers, 32-bar snare rolls, bass drops; kick returns without warning. Goa/Nervasystem and Daft Punk faces may use taste R33 (riser + doubling roll 4ths -> 8ths -> 16ths, 1-2 beats of near silence) once per track.

### Call and response
- Nobody talks over anybody. 4-bar frame: bar 1 grounded call (dry kick, off-beat sub, wood phrase) · bar 2 alien answer (perc steps back, wet squelch off dotted-16th delay) · bar 3 displacement (kick out 2 beats, dub rim echo, pad swell) · bar 4 vacuum and reset.
- Answer keeps the call's rhythm, changes pitch or timbre. Pairs: pluck <-> squelch, bubble <-> zap, wood <-> metal on the 4, grunt <-> zap.
- Masking: parts within 7 semitones may not share > 60% of steps for > 8 bars: move one 12 up or make them trade. Registers: bass 24-43, mid lead 43-60, chords 48-67, hook 60-79, sparkle 72+.
- Hook: 1-2 bars, stated 4x before varying, vary only the last 2-4 tokens every 4th bar, tease 16-32 bars before, expose alone in the break, whole on the drop; none in first/last 16 bars. A one/two-pitch hook is fine if its timbre moves.

### Dub breakdown
- Kick and bass out 8-32 bars (Zenon: 32), energy < 60% of peak; dub bass + spring rims + polyrhythm carry it; one exposed hook + pad.
- Throw-and-catch: send at -inf 15 of 16 steps, 0 dB on ONE hit (beat 4 of bar 4); feedback rides to .65 over two beats, chopped before the next section (`dub.fb`, `D`/`d` tokens).
- Dub-out swirl: automate delay feedback AND time together; sine-modulated time = whoop; S&H on time = per-hit variants.
- Room up as the kick leaves, down a bar before it returns.

### Hand-over between sections (always a current and a destination)
- Pick the glide by tempo gap: <= 8% apart: 32-64 bars, phrase multiples; > 8%: 8 bars or a ramp. Keep neighbours < 5% apart, same key or a 5th/relative.
- Default moves: incoming tops fade in (exp) before the phrase line; on it kick+bass swap on the downbeat (never two kicks or two basses); outgoing music leaves on a 3/16 echo, HP to 650 Hz.

## 8. Mix

### Targets (ranges; pick per song inside the artist's measured span)
| Measure | Grouch face | Dirty Hippy cinematic | General bound |
|---|---|---|---|
| 20-60 Hz / 60-130 Hz (dB of total) | -3.5..-4.9 / -3.6..-4.8 | louder, held under kick | kick + sub own < 120 Hz |
| 130-400 / 400-2.5k | ~-10 / ~-13 | darker mids | pads HP 180-250, returns HP 280-500 |
| 2.5-8k / 8-20k | -12..-13.6 / -15..-17 | -18..-23 / -24..-28 | brightness rises with energy |
| Centroid | 580-780 Hz | 174-237 Hz | move it across sections |
| Side vs mid < 130 Hz | -23..-32 dB | mono | master `mono: 120` (100-150) |
| Widest band | 1-5 kHz (-5..-12) | width grows to 5k+ (-5..-7) | zones: fore 0-15%, mid 35-70% asym, horizon 85-100% |
| Crest | 10.6-11.3 dB | 9.7-12.8 dB | >= 8-9 dB minimum; spikes and valleys, never a brick |
| Section dynamics | small | 1-19 dB | |
| Loudness | | | -9.5..-7 LUFS integrated (Zenon: -8.5..-9.5), ceiling -1, soft clip 1-2 dB, master HP 22-28 Hz |
| Perc levels | foreground 10-12 dB under kick peak; ghost layer 14-18 dB under; hats ~13 dB under | | measure with a peak render, then fix `gain` |

### Ducking and EQ
- Multiband, never whole-mix pumping (except Daft Punk face): sub 20-120 Hz to kick (0 attack, 90 ms release); 150-500 Hz -2..-3 dB to kick+snare; pads 1-5 kHz -3..-4 dB to the lead, ~400 Hz under perc.
- High-pass all but kick/sub at 100-150 Hz; notch FM squelch 2-5 kHz if harsh; wet returns HP 280 / LP 4.5k.
- No drive on kicks or bass. Drum bus: tape glue 1-2 dB, parallel crush 15-25% wet.

### Mixbus chain (`studio/mixbus.py`; offline renders, live rack mirrors gains/sends/pans)
- Per track: `gain` 0..1 (0.5) -> `eq {hp, lp, low, mid: [Hz, dB, Q], high}` -> `comp` (0.4 or dict, auto threshold) -> `sat` (drive, tape|tube) -> `width` 0..2 -> `sends {verb, delay}` -> `bus` (kind: drum -> `drums`).
- Song `busses:` `drums {kind: group, glue .3, attack 15, release 120}` · `verb {kind: plate|room|hall, size .5, tone .5, predelay}` (hall 2.8 s, plate 1.6, room 0.7, x(0.5+size)) · `delay {time 3/16|1/8d|1/4t|ms, feedback .38, pingpong, hp 300, lp 4500, duck .6}` · any new name with a kind = another bus.
- Song `master:` `{loudness -9, ceiling -1, glue .3, tilt 0, width 1, mono 120, sat .35, lookahead 5, release 120}`: M/S (sides HP at `mono`) -> 22 Hz HP + tilt (pivot 700 Hz) + eq -> glue (30/200 ms) -> soft clip -> lookahead limiter solved to `loudness`.
- Live: the page pans kit tracks only; a synth/bass seat is heard in renders, not yet live. Check live readouts after every push.

## 9. Proof (offline first, then live, then the creator's ear)
| Step | Command | Pass means |
|---|---|---|
| Generated sections | `python3 studio/gen_proof.py --sections 6` | every metric inside the artists' measured span |
| Setting reach | `python3 studio/gen_proof.py --sweep <path> ...` / `--corners` | every setting moves the audio (no dead dials) |
| Live == offline | `node studio/offline/harness.mjs` (`RACK=next` for --next) | every part produces output; the live voice measures like its offline render |
| Measure artists | `python3 studio/refmeasure.py` -> `studio/refs/measured.yml` | add tracks; widen ranges, never narrow to one |
- One render at a time (`flock /tmp/studio-render.lock`); renders are proof, never played on the page; delete render files when done.
- A score number catches faults; it never picks the winner. The verdict is the creator's listen on the page: push, say what changed and where (section, bar), ask for the ear.
- Every instrument 100% working: after a push, check every part's live readout (rack-watch beat logs kit level; quiet timers); a silent part is a bug unless the section has no such part (a bass-less section reads -100 dB by design).

## 10. Critique checklist (run per section; fix order: palette > peak clutter > static filters > width)
- [ ] Heard as the reference artist, not synth-pop, EDM, chiptune, arcade, latin pile, electric guitar, synthwave or acid trance (cause: wrong preset palette, karplus plucks, disco chords, bright arps).
- [ ] Bass loud AND syncopated; bass on step 1 or 9 at least every 2nd bar (or hidden-1 by design); kick and bass lock in mono < 120 Hz.
- [ ] Syncopation per part in range (bass 3-9, perc 3-10, lead 3-8, kick 0, hats 0-3); section mean 2.0-5.0.
- [ ] Three timing zones present; microtiming within +-30 ms; ghosts 25-60%, accents 8-20%, 2-bar dynamic cycle.
- [ ] Mute-one test on the busiest 16 bars: a part whose mute makes it heavier goes.
- [ ] No sound static > 16 bars: every lead has a moving filter/FM/formant (a sound that never moves is a sample).
- [ ] Each sound owns a band; nothing masks; tails trimmed 10-15%; black between hits.
- [ ] Every track in some section's `voices`; nothing muted, gated off or at gain 0 by mistake (state the reason before any deliberate mute).
- [ ] Peak flux: the second peak differs from the first (new part, filter state, bass variant).
- [ ] Breaks wet/wide, drops dry; brightness curve rises with energy.
- [ ] DJ edges: kick unbroken first/last 16-32 bars, no lead/chord change there.
- [ ] This song's sound design differs from the last song's (section 5 checklist).
- [ ] Rendered offline, pushed live, every live part audible, music never stopped during the push.

## 11. The endless set

The set is a generator: `plan(guide, idx, bar0)` walks `arc` forever and `section(sec)` writes that section's drums, bass and synth parts as patterns the live rack plays. Pure and seeded: same guide, same section index, same music. No style lives in the logic; every musical choice is a number or list in the settings tree (`BASE`), so steering is editing numbers. Section N+1 keeps the motifs of N (keyed on the arc cycle); each cycle differs.

### File map
| file | holds |
|---|---|
| `scripts/live/gen/index.js` | `BASE` (the settings tree), `resolve`, `morphAt`, `plan`, `section` |
| `scripts/live/gen/rhythm.js` `bass.js` `melody.js` | one `DEFAULTS` block + one function each: `g.rhythm`, `g.bass`, `g.melody` |
| `scripts/lib/data/guide.json` | the steering file, re-read by the clock every 3 s |
| `scripts/lib/data/guides/<name>.yml` | saved override snapshots (`guide.py save` / `load`) |
| `places/main/sim.js` | the clock: always generated; publishes current + next section |
| `scripts/live/gen-band.js` | plays those sections on the live rack |
| `studio/guide.py` | the steering CLI |
| `studio/gen_proof.py` | offline render + measurement of generated sections |

### guide.json
```json
{ "on": false, "now": { "bpm": 128, "bass": { "roll": 0.8 } }, "toward": { "melody": { "squelch": 1.6 } }, "morph": { "bars": 64, "from_bar": 0 } }
```
`now` overrides `BASE`. `toward` is where the settings glide to over `morph.bars` bars, starting at `morph.from_bar`: numbers blend, lists and names switch at the end. `on` hands the clock to the generator; no tool flips it. `ctx.world.state.guide` (same shape) merges over the file at once, for steering from inside the game. A change lands at the next section; the music never stops.

### Steering
```
python3 studio/guide.py list [prefix]                      every settable path = its default
python3 studio/guide.py show [prefix]                      the resolved tree, default beside each changed value
python3 studio/guide.py set bass.roll=0.8 bpm=128 rhythm.ghost=0.2
python3 studio/guide.py toward melody.squelch=1.6 --bars 64
python3 studio/guide.py land                               toward becomes now, the morph ends
python3 studio/guide.py unset bass.roll                    back to its default
python3 studio/guide.py reset                              now, toward, morph cleared; on untouched
python3 studio/guide.py save <name> | load <name> | guides snapshots in scripts/lib/data/guides/
```
Lists are JSON (`rhythm.drums.kick.steps=[0,6,10]`). A path outside `BASE` is refused with the nearest valid ones; open rows (`bass.patch_extra`, section `levels`, `enter`, `parts`) take new keys. In the game: `ctx.world.state.guide = { now: { bpm: 100 } }`. Snapshots are plain settings a session arrived at, not genre templates; none ship until the generator lanes report the two artist corners.

### Proof offline
```
python3 studio/gen_proof.py --sections 6                   render default sections, measure against the artist spans
python3 studio/gen_proof.py --guide '{"bpm":100}' --from 2 any guide, any start
python3 studio/gen_proof.py --sweep bass.roll melody.space move a setting to its extremes, show what changed
python3 studio/gen_proof.py --corners                      default + each corner, in/out per measured metric
```
Spans come from `studio/refs/measured.yml`; corners from `studio/gen_proof.json` merged with `guides/<name>.yml` when it exists.

### Settings
Generated from the live `DEFAULTS` of all three lanes (none pending). `<drum>` `<part>` `<name>` `<kit>` `<param>` stand for every id under that row; `guide.py list` prints each one. `rhythm.drum_default.<key>` is the row every drum inherits and takes the same keys as `rhythm.drums.<drum>`; its default is the one shown. `sections.<name>` rows fall back to `sections.default`, so a new arc name works unedited. `varies` = differs per id.

| path | default | usable span | what it moves |
|---|---|---|---|
| `bpm` | `132` | 95..138 measured, 60..180 usable | tempo; delays and lfo steps follow it |
| `energy` | `1` | 0.3..1.5 | multiplies every arc row energy: one dial for restrained to peak density |
| `mutate_bars` | `16` | 4..64 | bars between small motif mutations in every lane |
| `pocket_ms` | `5` | -15..15 ms | ms the bass sits behind (+) or ahead of (-) the kick when bass.nu is unset |
| `root_hz` | `43.65` | 32.7..65.4 | the root note of bass and parts (43.65 = F1) |
| `scale` | `[0,1,3,5,7,8,10]` | any list of semitones 0..11 | the mode every degree list is read in |
| `seed` | `1` | any integer | the whole piece: every motif, fill and arc wobble re-rolls |
| `steps` | `16` | 8..32 | steps per bar: 16 straight, 12 triplet feel, 32 double-time grid |
| `swing` | `0.38` | 0..0.6 | how late the off 16ths land (0 straight, 0.38 house, 0.6 heavy shuffle) |
| `variety` | `0.5` | 0..1 | how far motifs, mutations, jumps and the arc energy stray |
| `voices` | `3` | 0..5 | how many synth parts may sound at once |
| `mix.bass` | `0.85` | 0..1.5 | bass bus level |
| `mix.kit` | `0.42` | 0..1 | drum bus level |
| `mix.parts` | `3.5` | 0..6 | synth parts bus level |
| `arc` | `[{"name":"intro","bars":32,"energy":0.3},...` | list of { name, bars, energy } | the section order that loops forever; any name works, unknown names read the default rows |
| `rhythm.bed` | `0` | 0..1 | level of the kit ambience bed |
| `rhythm.density` | `1` | 0.2..1.5 | share of every drum motif hit that survives (silence to full) |
| `rhythm.drop_frequency` | `1` | 0..2 | odds of a drum taking its alt bar |
| `rhythm.dub_amount` | `1` | 0..3 | scales every section dub feedback: dry to drenched |
| `rhythm.dub_feedback_max` | `0.9` | 0..0.95 | ceiling of dub feedback |
| `rhythm.ease_bars` | `4` | 0..16 | bars a section takes to reach full density |
| `rhythm.ease_floor` | `0.7` | 0..1 | density share on the first bar of a section |
| `rhythm.energy_pivot` | `0.5` | 0..1 | the energy where gains read zero |
| `rhythm.fill_frequency` | `1` | 0..2 | odds of a fill at a turn |
| `rhythm.ghost` | `1` | 0..3 | all ghost notes: 0 none, 3 dense polyrhythmic chatter |
| `rhythm.ghost_energy_gain` | `0.6` | 0..2 | how much section energy adds ghosts |
| `rhythm.kit` | `"song12"` | a key of rhythm.kit_ids | which compiled drum kit plays (its kick tune, tail and timbres) |
| `rhythm.mutate_memory` | `3` | 0..8 | how many past mutation epochs stay in the motif |
| `rhythm.mutate_reach` | `1` | 0..4 | how many steps a mutated hit may move |
| `rhythm.phrase_bars` | `4` | 1..8 | bars per drum phrase (masks and alt bars count in it) |
| `rhythm.swing_max` | `0.6` | 0..0.75 | ceiling of drum swing |
| `rhythm.swing_offset` | `0` | -0.3..0.3 | added to drum swing after scaling |
| `rhythm.swing_scale` | `1` | 0..2 | multiplies the global swing for drums |
| `rhythm.throw_token` | `"X"` | "X", "x" or "o" | the hit a drum with throw_every sends into the dub delay |
| `rhythm.turn_bars` | `8` | 2..32 | a fill is offered on the last bar of each turn |
| `rhythm.kit_ids.<kit>` | `varies` | list of drum ids | the drums that kit owns; a drum outside it stays silent |
| `rhythm.drums.<drum>.alt_bar` | `2` | 0..phrase_bars-1 | which bar of the phrase turns alt |
| `rhythm.drums.<drum>.alt_chance` | `1` | 0..1 | odds an eligible alt bar happens |
| `rhythm.drums.<drum>.alt_min_energy` | `0.45` | 0..1 | energy needed for alt bars |
| `rhythm.drums.<drum>.energy_out` | `1` | 0..1 | section energy above which the drum is out |
| `rhythm.drums.<drum>.fill_pickup_chance` | `0.5` | 0..1 | odds the pickup plays |
| `rhythm.drums.<drum>.pool` | `[2,3,5,6,7,9,10,11,13,14,15]` | list of steps | steps scatter may choose |
| `rhythm.drums.<drum>.shift` | `0` | 0..steps-1 | rotates the whole pattern later |
| `rhythm.drums.<drum>.accent_head` | `0` | 0 or 1 | accent the first hit of the euclid cycle |
| `rhythm.drums.<drum>.cross` | `0` | 0 or 1 | 1 lets the euclid cycle run across bar lines |
| `rhythm.drums.<drum>.energy_in` | `0` | 0..1 | section energy below which the drum is out |
| `rhythm.drums.<drum>.euclid` | `[0,16]` | [hits, length] | an even spread of hits over length steps; length off the bar gives polyrhythm |
| `rhythm.drums.<drum>.fill_roll` | `0` | 0..1 | odds the fill is a roll rather than a cut |
| `rhythm.drums.<drum>.level` | `1` | 0..1.5 | share of this drum motif kept |
| `rhythm.drums.<drum>.phrase_mask` | `[1]` | list of 0/1 per phrase bar | which bars of the phrase the drum speaks in (call and answer) |
| `rhythm.drums.<drum>.roll_from` | `8` | 0..steps-1 | step the roll starts |
| `rhythm.drums.<drum>.energy_gain` | `0.3` | -1..1 | density gained per energy above the pivot |
| `rhythm.drums.<drum>.mutate` | `1` | 0..3 | hits moved per mutation (times variety) |
| `rhythm.drums.<drum>.steps` | `[]` | list of steps 0..steps-1 | fixed hits: the kick pattern lives here (four-floor, half-time [0,8], broken [0,6,10]) |
| `rhythm.drums.<drum>.accents` | `[]` | list of steps | steps that hit loud |
| `rhythm.drums.<drum>.ghost` | `0` | 0..1 | odds of a quiet hit on each ghost_pool step |
| `rhythm.drums.<drum>.scatter` | `0` | 0..1 | odds each pool step joins the motif |
| `rhythm.drums.<drum>.mirror` | `0` | 0 or 1 | plays the bar reversed |
| `rhythm.drums.<drum>.roll_stride` | `1` | 1..4 | steps between roll hits |
| `rhythm.drums.<drum>.share` | `""` | a drum id or "" | borrows that drum motif seed so two drums move as a pair |
| `rhythm.drums.<drum>.drop_rest` | `0.5` | 0..1 | odds the drum rests through the section drop span |
| `rhythm.drums.<drum>.alt_every` | `0` | 0..8 | the alt bar comes every Nth phrase; 0 never |
| `rhythm.drums.<drum>.alt_steps` | `[8]` | list of steps | the alternate bar (kick drop, half bar) |
| `rhythm.drums.<drum>.fill_cut_from` | `16` | 0..steps | step where a fill bar goes silent for this drum |
| `rhythm.drums.<drum>.fill_pickup` | `[]` | list of steps | hits placed after a cut |
| `rhythm.drums.<drum>.motif_bars` | `2` | 1..4 | bars before the drum motif repeats |
| `rhythm.drums.<drum>.throw_every` | `0` | 0..16 | every Nth hit is thrown to the dub delay; 0 never |
| `rhythm.drums.<drum>.ghost_pool` | `[1,3,5,7,9,11,13,15]` | list of steps | where ghosts may fall |
| `rhythm.sections.<name>.density` | `varies` | 0..1.5 | drum density in that section |
| `rhythm.sections.<name>.drop_span` | `varies` | [from, to] as shares 0..1 | the stretch of the section where resting drums fall out (a breakdown) |
| `rhythm.sections.<name>.dub.fb` | `varies` | 0..0.95 | dub delay feedback there |
| `rhythm.sections.<name>.dub.time` | `varies` | 1..8 steps | dub delay time in 16ths |
| `rhythm.sections.<name>.fill` | `varies` | 0..2 | fill odds in that section |
| `rhythm.sections.<name>.drop` | `1` | 0..2 | alt-bar odds in that section |
| `rhythm.sections.<name>.enter` | `{}` | { drum: 0..1 } | per-drum late entry there (open row) |
| `rhythm.sections.<name>.levels` | `{}` | { drum: number } | per-drum density there (open row) |
| `rhythm.sections.<name>.enter.<drum>` | `varies` | 0..1 | share of the section before that drum enters |
| `rhythm.sections.<name>.levels.<drum>` | `0.8` | 0..1.5 | per-drum density there; 0 removes the drum |
| `bass.accent` | `0.06` | 0..0.6 | odds a root note is accented |
| `bass.bar_variation` | `0.5` | 0..1 | how much later motif bars differ from the first |
| `bass.colour` | `0.1` | 0..0.6 | odds a note leaves the root for a colour degree |
| `bass.colour_degrees` | `[1,6,4]` | list of scale degrees | the colour notes |
| `bass.colour_late_bias` | `0.8` | 0..1 | pushes colour toward the end of the phrase |
| `bass.colour_semitones` | `[]` | list of semitones | chromatic colour notes outside the scale |
| `bass.cutoff_high` | `200` | 90..2000 | that param at energy 1 (bright) |
| `bass.cutoff_low` | `95` | 60..400 | that param at energy 0 (dark) |
| `bass.cutoff_param` | `"cutoff"` | a voice param name or "" | the param section energy opens |
| `bass.drop` | `0.5` | 0..1 | odds the bass falls out at the end of a section |
| `bass.drop_steps` | `4` | 0..16 | length of that fall-out |
| `bass.energy_pivot` | `0.5` | 0..1 | energy where gains read zero |
| `bass.fallback` | `"bass_song12"` | a compiled bass voice | used when voice is not loaded |
| `bass.fill` | `0.75` | 0..1 | odds of a bass fill at a turn |
| `bass.fill_accent` | `0.4` | 0..1 | odds the last fill note is accented |
| `bass.fill_breath` | `1` | 0..4 | silent steps before the fill |
| `bass.fill_end_step` | `14` | 0..steps-1 | step the fill lands on |
| `bass.fill_lines` | `[[1,0],[6,0],[4,6,0],[0,7],[1,0,7],[6,7]]` | list of degree lists | the fill shapes |
| `bass.fill_slide` | `0.9` | 0..1 | odds fill notes glide |
| `bass.fill_stride` | `1` | 1..4 | steps between fill notes |
| `bass.follow_drum` | `"kick"` | a drum id | the drum whose steps the bass leaves room for |
| `bass.gain` | `0.33` | 0..1 | bass voice level |
| `bass.gap_after_kick` | `1` | 0..4 | silent steps after each kick: 1 offbeat, 2+ wide rubbery gaps |
| `bass.ghost` | `0.05` | 0..0.5 | odds of extra passing root notes |
| `bass.ghost_energy_gain` | `1` | 0..2 | ghosts added per energy |
| `bass.hold` | `0` | 0..1 | odds a note is held: plucks to long dub tones |
| `bass.hold_steps` | `3` | 1..12 | how long a held note lasts |
| `bass.hold_through_kick` | `1` | 0..1 | odds a hold carries across a kick |
| `bass.jump_energy_gain` | `1` | 0..2 | jumps added per energy |
| `bass.jump_octaves` | `1` | -1..2 | the size of that jump |
| `bass.kick_steps` | `[]` | list of steps | overrides follow_drum with explicit steps |
| `bass.min_energy` | `0` | 0..1 | sections under this energy have no bass |
| `bass.motif_bars` | `2` | 1..4 | bars before the bass motif repeats |
| `bass.mutate_events` | `2` | 0..6 | notes changed per mutation |
| `bass.mutate_jump` | `0.35` | 0..1 | share of pitch flips that are octave jumps |
| `bass.mutate_memory` | `2` | 0..8 | past mutation epochs kept |
| `bass.mutate_move` | `0.7` | 0..1 | share of mutations that move a note (the rest flip its pitch) |
| `bass.notes_cap` | `12` | 1..16 | most notes in a bar |
| `bass.notes_energy_gain` | `0.8` | 0..2 | notes added per energy |
| `bass.notes_per_bar` | `4` | 1..12 | notes per bar at pivot energy when roll is 0 |
| `bass.nu` | `5` | -15..15 ms | ms the bass sits behind (+) or ahead of (-) the kick; overrides pocket_ms |
| `bass.octave_accent` | `0.85` | 0..1 | odds a jumped note is accented |
| `bass.octave_jump` | `0.14` | 0..0.6 | odds a note jumps octaves |
| `bass.octave_shift` | `0` | -1..2 | whole-line octave |
| `bass.on_kick` | `0` | 0..1 | odds a note may land on the kick step |
| `bass.phrase_bars` | `4` | 1..8 | bars per bass phrase |
| `bass.phrase_end_slide` | `0.5` | 0..1 | odds the phrase ends on a glide |
| `bass.placement_jitter` | `0.8` | 0..2 | how much dice bend that preference |
| `bass.roll` | `0.12` | 0..1 | 0 sparse plucks, 1 every open step: the dense rolling sub line |
| `bass.since_kick_weight` | `[0,0.2,1,0.6]` | list of weights by steps since kick | where in the beat notes prefer to fall |
| `bass.slide` | `0.3` | 0..1 | odds of a glide between two different notes |
| `bass.turn_bars` | `8` | 2..32 | a fill is offered on the last bar of each turn |
| `bass.variety_pivot` | `0.5` | 0.1..1 | the variety that reads as 1x stray |
| `bass.voice` | `"bass_song12"` | a compiled bass voice | which bass synth plays |
| `bass.patch_extra` | `{}` | { param: number } | extra bass voice params sent every section (open row: `set bass.patch_extra.reso=0.3`) |
| `bass.sections.<name>.density` | `varies` | 0..1.5 | note count there |
| `bass.sections.<name>.drop` | `varies` | 0..2 | drop odds there |
| `bass.sections.<name>.hold` | `varies` | -1..1 | added to bass.hold there |
| `bass.sections.<name>.jump` | `varies` | 0..3 | octave jump odds there |
| `bass.sections.<name>.roll` | `varies` | -1..1 | added to bass.roll there |
| `bass.sections.<name>.colour` | `1` | 0..3 | colour odds there |
| `bass.sections.<name>.enter_share` | `varies` | 0..1 | share of the section before the bass enters |
| `bass.sections.<name>.exit_share` | `varies` | 0..1 | share of the section after the bass leaves |
| `bass.sections.<name>.fill` | `varies` | 0..2 | fill odds there |
| `bass.sections.<name>.gap` | `0` | -2..3 | added to gap_after_kick there |
| `bass.sections.<name>.level` | `1` | 0..1.5 | bass level there |
| `bass.sections.<name>.play` | `1` | 0..1 | odds the bass plays in that section |
| `melody.accent` | `1` | 0..3 | multiplies every part accent odds |
| `melody.brightness` | `1` | 0.2..4 | multiplies every cutoff (dark to bright) |
| `melody.conversation` | `1` | 0..1 | odds a lead rests on a bar another lead already took (1 = strict call and response) |
| `melody.density` | `1` | 0.2..3 | notes per motif, all parts (sparse-with-silence to dense) |
| `melody.density_high_energy` | `1.3` | 0..3 | density multiplier at energy 1 |
| `melody.density_low_energy` | `0.6` | 0..2 | density multiplier at energy 0 |
| `melody.drive` | `0` | 0..1 | post drive added to every part |
| `melody.envmod_high_energy` | `1.3` | 0..3 | envelope depth multiplier at energy 1 |
| `melody.envmod_low_energy` | `0.7` | 0..2 | envelope depth multiplier at energy 0 |
| `melody.feedback` | `1` | 0..2 | multiplies delay feedback |
| `melody.fm` | `1` | 0..3 | multiplies the fm_params of every patch |
| `melody.fm_high_energy` | `1.25` | 0..3 | fm multiplier at energy 1 |
| `melody.fm_low_energy` | `0.7` | 0..2 | fm multiplier at energy 0 |
| `melody.fm_params` | `["osc1_index","osc2_index"]` | list of patch param names | which patch params count as fm depth |
| `melody.level` | `1` | 0..2 | gain of every part |
| `melody.mutate_events` | `2` | 0..8 | events changed per mutation |
| `melody.mutate_move` | `0.5` | 0..1 | share of mutations that move a step (rest change a pitch) |
| `melody.octave_shift` | `0` | -2..2 | moves every part by octaves |
| `melody.parts_high_energy` | `5` | 0..6 | parts sounding at energy 1 (restrained to peak-density arrangement) |
| `melody.parts_low_energy` | `1` | 0..6 | parts sounding at energy 0 |
| `melody.phrase_bars` | `4` | 2..16 | bars in a melodic phrase; speak_bars and solo_bars count inside it |
| `melody.reverb` | `0` | 0..0.9 | reverb wet added to every part |
| `melody.slide` | `1` | 0..3 | multiplies every part slide odds |
| `melody.space` | `1` | 0..4 | multiplies delay and reverb wet (dry to drenched dub space) |
| `melody.space_high_energy` | `0.6` | 0..3 | wet multiplier at energy 1 |
| `melody.space_low_energy` | `1.5` | 0..3 | wet multiplier at energy 0 |
| `melody.squelch` | `1` | 0..2 | multiplies resonance and envelope depth |
| `melody.variety_pivot` | `0.5` | 0.1..1 | the variety value at which mutation and leaps run at face value |
| `melody.limits.<param>` | `varies` | [low, high] | hard clamp on that patch param after all scaling |
| `melody.parts.<part>.accent` | `varies` | 0..1 | odds of an accent |
| `melody.parts.<part>.cell_degrees` | `varies` | list of scale degrees | the pitches the motif draws from; first is home |
| `melody.parts.<part>.cell_size` | `varies` | 1..16 | notes in the pitch cell before it repeats |
| `melody.parts.<part>.closed_share` | `varies` | 0..1 | closed end of a section sweep, as a share of open |
| `melody.parts.<part>.cutoff_high` | `varies` | 40..12000 Hz | open cutoff at energy 1 |
| `melody.parts.<part>.cutoff_low` | `varies` | 40..12000 Hz | open cutoff at energy 0 |
| `melody.parts.<part>.cycle_steps` | `varies` | 4..128 | motif length in steps; off 16/32 gives polyrhythm against the bar |
| `melody.parts.<part>.delay_steps` | `varies` | 1..8 | delay time in steps (3 = dotted 8th) |
| `melody.parts.<part>.drop` | `varies` | 0..1 | odds the phrase end falls silent instead |
| `melody.parts.<part>.drop_steps` | `varies` | 0..16 | length of that silence |
| `melody.parts.<part>.energy_high` | `varies` | 0..1 | highest section energy the part plays at |
| `melody.parts.<part>.energy_low` | `varies` | 0..1 | lowest section energy the part plays at |
| `melody.parts.<part>.enter_share` | `varies` | 0..1 | share of the section before the part enters |
| `melody.parts.<part>.euclid` | `varies` | 0..1 | 0 = weighted dice, 1 = evenly spread hits |
| `melody.parts.<part>.fallback` | `varies` | a compiled voice id | the voice used when voice is not loaded |
| `melody.parts.<part>.fill` | `varies` | 0..1 | odds of a fill line at the phrase end |
| `melody.parts.<part>.fill_lines` | `varies` | list of degree lists | the fills it may play |
| `melody.parts.<part>.fill_stride` | `varies` | 1..4 | steps between fill notes |
| `melody.parts.<part>.gain` | `varies` | 0..1 | part level |
| `melody.parts.<part>.hits` | `varies` | 1..cycle_steps | notes per cycle before density |
| `melody.parts.<part>.hold_steps` | `varies` | 1..16 | note length in steps; a fraction is the odds of one more |
| `melody.parts.<part>.lead` | `varies` | 0 or 1 | 1 = a lead: takes turns with other leads; 0 = texture |
| `melody.parts.<part>.leap` | `varies` | 0..1 | odds of an octave leap |
| `melody.parts.<part>.leap_octaves` | `varies` | -2..2 | size of the leap |
| `melody.parts.<part>.octave` | `varies` | 0..7 | octaves above the root note |
| `melody.parts.<part>.odds` | `varies` | 0..1 | chance the part plays in a section |
| `melody.parts.<part>.phrase_accent` | `varies` | 0..1 | accent odds on the first note of a phrase and the last of a fill |
| `melody.parts.<part>.reso_high` | `varies` | 0..0.95 | resonance reached by the section end at energy 1 |
| `melody.parts.<part>.reso_low` | `varies` | 0..0.95 | resonance at the section start |
| `melody.parts.<part>.sample_hold` | `varies` | 0..1 | odds a note takes a random pool pitch instead of the cell (bubbling) |
| `melody.parts.<part>.slide` | `varies` | 0..1 | odds a note glides into the next |
| `melody.parts.<part>.slide_reach` | `varies` | 1..16 | longest gap in steps a slide may cross |
| `melody.parts.<part>.solo_bars` | `varies` | list of bars in the phrase | extra bars it takes when it is the only lead |
| `melody.parts.<part>.solo_keep` | `varies` | 0..1 | share of notes kept on solo bars |
| `melody.parts.<part>.solo_octave` | `varies` | -2..2 | octave shift on solo bars |
| `melody.parts.<part>.speak_bars` | `varies` | list of bars in the phrase | bars where the part plays its motif in full |
| `melody.parts.<part>.step_weight` | `varies` | list of weights | which steps the dice favour, cycled (offbeats, 3-against-4 ...) |
| `melody.parts.<part>.voice` | `varies` | a compiled voice id | the Faust voice that plays the part |
| `melody.parts.<part>.window` | `varies` | [from, to] steps | the stretch of the cycle notes may land in; the rest is silence |
| `melody.parts.<part>.lfo1_steps` | `varies` | 0..64 | lfo period in steps, 0 = leave the patch rate |
| `melody.parts.<part>.patch.<param>` | `varies` | the voice param span | the part sound: any universal-voice param (studio/inst/uni.py), sent live |
| `melody.sections.<name>.density` | `varies` | 0..2 | note density there |
| `melody.sections.<name>.parts.<part>` | `varies` | 0..4 | odds multiplier for that part there; 0 keeps it out |
| `melody.sections.<name>.space` | `varies` | 0..4 | wet multiplier there |
| `melody.sections.<name>.space_rise` | `varies` | 0..4 | delay wet at the section end relative to its start (dub throw into a break) |
| `melody.sections.<name>.sweep` | `varies` | -1..1 | + opens the filter across the section, - closes it, 0 holds |
| `melody.sections.<name>.bright` | `varies` | 0.2..3 | cutoff multiplier there |
| `melody.sections.<name>.drop` | `1` | 0..2 | phrase-end silence odds there |
| `melody.sections.<name>.enter_share` | `varies` | 0..1 | share of the section before parts enter |
| `melody.sections.<name>.fill` | `varies` | 0..2 | fill odds there |
| `melody.sections.<name>.level` | `1` | 0..1.5 | part level there |
| `melody.sections.<name>.parts` | `{}` | { part: number } | per-part odds multipliers there (open row) |
| `melody.sections.<name>.play` | `1` | 0..2 | multiplies every part odds there |
