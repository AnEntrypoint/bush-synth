# Electrypnose: what to copy, in our knobs
Swiss (Vince Lebarde). Jam-first: loops played live on controllers and modular, then edited in Cubase ([6AM](https://www.6amgroup.co/electrypnose-the-creation-of-his-latest-album-crooked-house/)).
Works 120-145 bpm and hops genres inside one hypnotic flow ([IDM Mag](https://idmmag.com/featured/electrypnose-our-minds-festival-interview/)).
Numbers: **measured** on 9 public 30 s previews (Deezer/iTunes API, numpy + ffmpeg ebur128, audio deleted afterwards);
**sourced** = Deezer metadata, [songbpm](https://songbpm.com/@electrypnose/hypnosis-is-mind-control), [tunebat](https://tunebat.com/Info/Deep-Zenonesque-Electrypnose/2vYhbT1t1xvYtnp0BdqQL8); **inferred** = marked as inferred. Profile: `electrypnose.yml`.

## Them vs our "twilight engine" (same analyzer)
| | Electrypnose (median of 9) | ours | do |
|---|---|---|---|
| LUFS integrated | -11.6 (range -13.7..-9.0) | -8.6 | master 3 dB quieter; keep crest ~11 dB |
| groove sub/bass/lowmid | .64/.29/.04 | .47/.14/.25 | cut 150-500 Hz; pads and leads `hpf` 180-250, bass `low_shelf` -2 dB at mud |
| air (6-16k) share | 0.001 | 0.083 | hats `lpf` 7-9k, `lift` 0, no 16th fizz layer |
| spectral centroid | ~1.9 kHz (820-3190) | ~4.5 kHz | `tone` macros 0.3-0.45 on everything but the acid peak |
| width mid / high | .39 / .38 | .08 / .51 | wide mids: FM blips/pads `width` 1.4, pingpong delay; hats narrower |
| onsets/bar low/mid/high | 14 / 9.6 / 8.6 | 13 / 13 / 13 | thin the mids and highs; let the bass do the 16ths |
| kick-bass | `K.bb` gallop (4 of 9) | `Kbbb` | bass rests on the kick step |
| bpm | 124.9-138 measured | 128 | fine; housey side 125-128, psy side 132-138 |

## Sounds (recipe rows in the yml)
1. **Gallop bass**: `synth.synth` `psy_rolling_bass`, cutoff 700, reso .35, envmod 2.5, fd .09, `character` .6, pattern `. . x x` per beat.
2. **Played acid**: `synth.synth` `squelch_acid_psy`, reso .78, accent .7, slide .07, `motion` .7. One phrase, 32+ bars; the change is
   `sweeps` on cutoff (groove 350→1400, peak 900→3200) and reso. Do not swap notes every 8 bars.
3. **Kick**: `kit.drum` `kick_psy_prog`, sub .5, click .45, decay .2. Sub carries the floor (64% of groove energy).
4. **Hat**: `kit.drum` `hat_psy_open_shuffle`, lpf 8000, tone .35, humanize_ms 3: offbeat plus a few ghosts. Highs are sparse.
5. **Psychedelic layer**: `synth.synth` `bubbling_fm_texture` + `kit.drum` `perc_metal_psy` with 3/16 pingpong echo, width 1.45,
   pan_spread .7, gain low (mids are only 2-4% of energy but ~40% side).
6. **Housey side** (Funked Up, Creative People, 124-128): `synth.synth` `funk_bass` fd .18, glide .04; swing .06-.08 on hats only.
7. **Break bed**: `synth.synth` `dark_pad` tone .3, phaser 3, width 1.4, reverb .35, hpf 180.
8. **Voice weirdness**: `voice.talkbox` `yoi` vowel_rate 1/16, one-off in the peak (glitch/DnB roots).
9. **Transitions**: `fx.noise_wash` cut 200→4000, tone .35. No white-noise riser + snare-roll EDM build.

## Groove
- Straight 16ths: swing 0-0.05 on psy tracks (inferred; preview microtiming was too noisy to measure), 0.06-0.08 hats-only on housey ones.
- Kick on the grid, gallop bass `K.bb`, open hat on 3/7/11/15, metal ticks in a 3-step cell over the bar (R10), reset every 4 bars.
- Low register 14 onsets/bar (bass 16ths), mids ~10, highs ~9: busy bottom, airy top.

## Arrangement (inferred from 392-649 s lengths = 210-360 bars at measured bpm)
- Long: 7-11 min. Intro 32 with the kick, groove 64-96, one break 16-32, build 8-16, peak 64-96, DJ outro 32-80.
- Something changes every ~16 bars (each 30 s preview showed one layer or filter move), but the loop under it stays.
- The peak adds the opened acid and the wide FM layer; it does not add brightness on top (peak centroid stays ≤ 3.2 kHz).
- Genre hop = change the bass engine (gallop psy ↔ funk bass) across a break, keep the kick and the acid.

## Tracks measured (bpm measured, length sourced)
An Important One Sorted (Klungsum 2015, 132.1, 473 s) · Deep Zenonesque (2015, 138.1, 576 s) · The Sun Winking at the Moon
(Crooked House 2021, 126.1, 554 s) · Hypnotrip (2025, 134.7, 649 s) · Funny Faces (E7 2014, 128, 444 s) · Creative People
(2019, 126.1, 463 s) · Hypnosis Is Mind Control (136.3) · lunatic yowie (Funked Up 2008, 124.9, 392 s) · Amalgam (2025, 150?, left out: likely tempo misread).
Keys: none verified. Caveat: previews are 30 s of groove or peak; break band shares are inferred.
