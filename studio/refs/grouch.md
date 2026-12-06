# Grouch: what to copy (profile: studio/refs/grouch.yml)
Numbers: 8 public 30 s previews measured in numpy (audio deleted), metadata from Deezer/Beatport. m = measured, s = sourced, i = inferred.

## The mix is low and dark (biggest gap)
- Groove band shares (m): sub .21 · bass .42 · lowmid .22 · mid .085 · himid .043 · air .022. Over 85% of the energy sits under 500 Hz.
- Peak (m): sub .38 + bass .53, everything else under 10%. Peaks get heavier, not brighter. Centroid: groove 513 Hz, peak 217 Hz.
- Do: lead/talk parts `gain` ~.6-.7 under the bass; hats `lpf: 9000`, `tone: .35`; no shimmer pads in grooves. R13 brightness sweeps
  ride the lead filter, not the whole mix.
- Width (m) S/M: low .005 · mid .115 · high .146. So master `mono: 140`, `width: 1.0`; width comes from one panned FX or perc voice
  (`lfo2_pan`, `pan_spread`), not the bed. One track (Quantumplation mix) goes wide up top (1.2): wide is an event.

## Loudness: let it breathe
- Integrated -11.35 LUFS (m, median; range -18 to -8.5), loudest 3 s -9.5 (m), crest 13.7 dB (m), true peak about -1.5 dBFS.
- Do: master `loudness: -11`, `ceiling: -1.5`, `sat` ≤ .25. refs.md 3.1's `loudness: -9` is too hot for this face.

## Groove
- Kick-bass (m): gallop `K.bb K.bb K.bb K.bb` in 4 of 8 tracks, rolling `Kbbb` in 2, `K..b` in 1. Pick one per track; don't use Kbbb everywhere.
  This changes taste A1 (which says Kbbb): use K.bb by default, Kbbb for the darker, faster ones (Orientation Station, Lumination ≥132).
- Swing (m) splits two ways: straight (0) on 3 tracks, .22-.48 on hats on 4 (Distance .37, Quantumplation .41, Mayan Toolkit .48).
  Do: song `swing: 0`, hats/perc override `.2-.4`, kick and bass 0 (R3 split, pushed further than R3's psy range).
- Onsets per bar (m): low 19.7 (kick + 16th bass), mid 17 (perc + talk), high 10.6. The top is sparser than the bottom:
  closed-hat 16ths stay off; offbeat open hat + shaker ghosts.
- Tempo (s/m): 125-135 bpm (Distance 125.2, Quantumplation 128, Orientation Station 132.9, Mayan Toolkit 132.9, Lumination 135.1);
  Grouch In Dub 80 bpm half-time (Lower Doses, m).

## The sounds (recipes in the yml; 11+ carry `adapt` rows: every number follows bpm, root, energy and section, none fixed)
1. Crispy gallop bass: `synth.synth psy_rolling_bass`, `d: .11 s: 0`, `fd: .09`, `envmod: 2.5`, `cutoff: 900`, `lfo1_rate: 2bars`
   `lfo1_cutoff: .8`, `mono`, `width: .5`. Short and dry: the gaps make the funk.
2. Kick: `kit.drum kick_psy_prog`, `tune: 48 decay: .32 sub: .35 click: .45`. Keep the transient (crest above).
3. Talky lead: `voice.talkbox grouch_gurgle`, `glide .06`, `delay_time 3/16`, 1-3 pitches, answers in bars 4 and 8 (R12, R28).
4. Bubbling FM squiggle: `synth.synth bubbling_fm_texture`, `osc1_index 4` (peaks only, R14), `fm_decay .08`, `lfo2 s&h 1/16 → pan .8`,
   on a 3-step cell (R10).
5. Lazy hand drums: `kit.drum conga_house_lo` + `bongo_house`, `humanize_ms 8`, `humanize_vel .12`, ghosts `o` 35-50% (R5).
6. Shuffled open hat: `kit.drum hat_psy_open_shuffle`, `tone .35 lpf 9000 choke`, swing .2+.
7. Wood answer: `voice.organic_pluck psy_wood`, `delay 1/8d`.
8. Break bed: `synth.synth dub_chord_wash`, `hpf 160`, `reverb_wet .45`, `width 1.3`. This is the only wide, wet moment.
9. Phrase-end edit: `fx.gate_stutter bars .25`, in place of a riser on bar 16.
10. Dub face: `synth.synth dub_stab`, `delay_time 3/8 fb .55`, under `sub808` on 1 and the "and" of 2, 80 bpm.

11. Saw pad wash: saw with unison 2 at zero detune, high-pass res .28, a pluck envelope, and reverb wet rising to .75 over the bar.
    Two takes: tail cut, for a break edge, and tail faded, for a groove. Reversed, it builds the tension, never a noise riser.
12. Hollow FM stab: a sine an octave down at level 0 FMs the saw. The filter envelope is shorter than the amp's, so the tail goes dark.
    Single-band comp on mix, light drive, random phase. Keep both octave takes.
13. Dub siren: sine, up to +24 st on a drawn curve, sine fold 9 dB, a high-pass riding the drive (megaphone), chorus, cut, 65 ms delay,
    reverb. Takes: whoop, long tail, warp.
14. Rhythmic grid: a saw two octaves down, unison 2 at 9%. A 1/8 envelope LFO drives both filters, then fold, chorus with feedback up,
    and a 24 dB filter on a sharp envelope eating the chorus tail. Two stepping notes make the transition. A long take reversed is the swell.
15. Squelches: dry, no effects. One LFO rides cutoff and transpose together, a second pans left and right. The second squelch is just
    another curve.
17. Zenonesque kick-on bass: a mono legato saw an octave down. It hits WITH the kick, every 2nd note one 16th off, both ducked.
    Harmonics 3-4 boosted for mid grind, a pluck accent on the shifted note, a slide at the bar end, low mids smeared round.
    Harmonics come from the oscillator, not distortion (clean bass rule).
18. Random squelch: a saw four octaves down, S&H 1/16 on pitch and on a 24 dB band-pass. Render dry, chop quarter-bar slices,
    keep the best, then place them sparsely in two groups (dense for energy, sparse for breaks). Effects go on after the chop.
19. Sine theme: plain sine, a little high-pass and reverb; the play is in the writing: off grid, ending in a six-note triplet run.
20. Dub delay into pad: a copy of the theme, 100% wet ping-pong, accelerates over the last 2 bars and rises into reverb. It becomes the pad.
21. Warped delay hits: delay time modulated by a ramp or an envelope follower, S&H re-triggered per hit, 2 in parallel. Chop and reverse.
    A hit on the beat with its tails around it makes a short polyrhythm.
22. Leads trade, never stack: halve each lead line, thin it into bursts with 3-4 step gaps, alternate the two leads.
    One delay sized to the gap blurs it; each lead goes up by the headroom. Calm phrases keep one burst, later ones add pieces back.
16. Method: bounce 2-4 takes of every patch, pick one per phrase and never the same one twice in a row.
    Variety comes from the takes, not new patches.

## Arrangement moves
- Tracks run 442-542 s (s) = 230-290 bars: intro 32 · groove 64 · break 16-32 · build 16 · peak 64-96 · outro 48 (i). Never 32-bar loops.
- Break (m, Soul Provider and Lumination): sub 0.00, bass .007, lowmid .62, mid .36. Kick and bass fully out for 8-16 bars;
  a lowmid pad and the talk voice stay. The kick comes back on bar 1 with no riser wash.
- Something changes every 8 bars (i): a perc voice in or out, the bass filter LFO phase, a talk phrase. The pitch hardly moves (R16).
- The peak doesn't add treble. It adds sub weight and FM grit (index up, `drive` up), and that's the energy curve.

## Sources
- Interview (Gaudi & Grouch, Future Relic): https://www.amorphia.gr/en/gaudi-grouch-future-relic-interview/
- Bio: https://www.muzic.nz/artists/grouch/
- Releases/bpm: https://www.beatport.com/artist/grouch/25178/releases
- Albums: https://grouchnz.bandcamp.com/album/grouch-corpus-callosum · https://grouchnz.bandcamp.com/album/further
- Zenon: https://zenonrecords.bandcamp.com/track/grouch-ride-the-snake
- Previews/metadata: Deezer API, artist 310197 (Grouch), 50856592 (Grouch In Dub)
