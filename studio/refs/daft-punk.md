# Daft Punk: French filter house (Homework 1997, Discovery 2001, Human After All 2005)
Profile data: `daft-punk.yml`. Numbers: **M** measured (7 public 30 s Deezer previews, numpy, audio deleted), **S** sourced, **I** inferred.

## The numbers that matter
- Loudness -11.2 LUFS median (M; -7.2 Robot Rock to -13.2 HBFS), crest 15.6 dB (M): loud but the kick still punches.
- Energy lives at **60-150 Hz**: bass band .44 groove / .59 peak, sub only .07-.09 (M). Not a sub-weight genre.
- Near **mono**: side/mid low .01, mid .05, high .15 (M). Sampled loops + a mono drum loop.
- **Sparse**: onsets/bar low 8.4 / mid 7.2 / high 8.0 (M), about half of Grouch. 3-5 fat parts, never 15.
- Swing median .12 (M; ATW .02, Robot Rock .05, OMT .20, Aerodynamic .33): straighter than our .16 house default.
- Breaks: bass and sub go to **zero**, mids carry it (mid .48, himid .27) (M).
- Brightness moves by filter only: OMT 640 -> 935 Hz centroid in 30 s with no new parts (M).
- Tempos 111-124 bpm (S/M): Da Funk 111, Robot Rock 112, ATW 121, OMT/HBFS/Aerodynamic 123.

## Sounds: do this in our knobs
1. **Filtered disco chord loop** (OMT horns, Revolution 909): `synth.synth preset: daft_filter_chords, cutoff: 500,
   lfo1_rate: '16bars', lfo1_cutoff: 1.4, reso: .45, phaser: .6, phaser_rate: '2bars', drive: .3, width: .3, duck: .6`.
   One 1-2 bar chord chop, looped for minutes. The cutoff sweep IS the arrangement.
2. **Pumping compressed kick** (the Alesis 3630 sound, S): `kit.drum preset: kick_daft_compressed, drive: .65,
   bitcrush: .08, lpf: 7000`, and every melodic track gets `duck` .5-.6 so the loop breathes on the kick.
3. **Rubber offbeat funk bass** (Around the World): `synth.synth preset: funk_bass, cutoff: 700, envmod: 2, fd: .12,
   d: .14, glide: .04, mono: true, width: 0`. Pattern `K.b.K.b.K.bbK.b.` (M, ATW). Octave jumps, no sub layer.
4. **Talkbox hook**: `voice.talkbox preset: robot, words: "a-round the world", glide: .05, shift: .95`. One phrase, repeated
   80+ times, it is the song.
5. **Vocoder word-chop** (HBFS, DigiTech Talker, S): `voice.vocal_chop words: "work it make it do it makes us",
   vowel_rate: '1/8'`, recombine the word order each 8 bars.
6. **Auto-tuned human vocal** (OMT, Romanthony, S): `voice.talkbox preset: speak, glide: .01` over the beatless loop.
7. **Mono riff wall** (Robot Rock, Da Funk): `synth.synth preset: talkbox_lead, drive: .7, width: .1, vowel_env: .6`,
   1-bar riff for 60+ bars, varied only by mutes.
8. **Disco top**: `kit.drum preset: hat_house_open, decay: .1, swing: .12, choke: true` on offbeat 8ths, dry clap on 2/4,
   air stays ~3.5% of energy (M). No ride/shaker clutter.
9. **Drop entry**: `fx.gate_stutter bars: .5, filter: lp` on the last bar, then everything at once.
10. **Beatless break**: `fx.downlifter bars: 2` into 16-56 bars of loop + vocal only; kick/bass return = the peak.

## Grooves
- Four-on-floor kick, bass between kicks, open hat on every offbeat, clap 2 and 4. That's the whole drum loop.
- Robot Rock doubles the kick under the riff (`KKbbKKbK`, M). Da Funk: half-speed swagger at 111, darkest centroid 507 Hz.
- Keep swing .05-.12 on drums; only hats/guitar chops get .2-.33 (Aerodynamic).

## Arrangement moves
- Section grid (I): intro 16, groove 32, break 16 (OMT: 56), build 8, peak 48, outro 16 bars. 4-7 min tracks (S).
- Change something every 8 bars (I) but by **subtraction or filter**: mute the bass, drop the kick, close the LP,
  open the phaser. New musical material only every 32+ bars.
- Around the World: 5 parts (bass, guitar, synth, drum, talkbox) entering and leaving in 8-bar steps over one 4-bar loop.
- One More Time: groove 32 -> a 56-bar beatless vocal/phased break -> 8-bar filter build -> peak. The break is the anthem.
- Aerodynamic: guitar arpeggio break, kick out, centroid 897 -> 1910 Hz (M), then the full loop slams back.

## Not us (yet)
- We layer 12-15 changing tracks; they run 3-5 fat parts on one loop.
- We weight 20-60 Hz and keep tops wide; they sit at 60-150 Hz, near mono.
- We vary by writing new notes; they vary by filter, mutes and drum drops.
- We swing everything .16+; their grid is straighter (.02-.12).
- We use vocals as texture; they make one vocal phrase the hook of the whole track.
- Master ceiling: their decoded previews clip (+0.8..+3.4 dBFS, M); we keep -0.1 dB and get density from drum-bus drive.

## Sources
- Homework gear (Alesis 3630, TB-303, Juno): https://www.musicradar.com/news/daft-punk-homework-25-synths-drum-machines-sampler
- Gear + 2001 interview quotes: https://equipboard.com/pros/daft-punk
- Vocal effects (talkbox, Auto-Tune + phaser, DigiTech Talker): https://bjango.com/articles/daftpunkvocaleffects/
- One More Time vocal: https://www.songfacts.com/facts/daft-punk/one-more-time
- Basslines: https://www.attackmagazine.com/technique/passing-notes/daft-punk-basslines-the-ultimate-guide/
- Around the World: https://daftpunk.fandom.com/wiki/Around_the_World
- Keys/bpm: https://tunebat.com/Info/Harder-Better-Faster-Stronger-Daft-Punk/5W3cjX2J3tjhG8zb6u0qHn , https://tunebat.com/Info/Robot-Rock-Daft-Punk/4zu9wo2FXoBSsKjO6tRB3R
- Previews: api.deezer.com tracks 3129775, 3129772, 3135553, 3129771, 3135556, 3428759, 3135554 (30 s each, analysed and deleted)
