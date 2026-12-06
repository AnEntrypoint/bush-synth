# Dirty Hippy: dark progressive psy (Zenon Records)
Profile: studio/refs/dirty-hippy.yml. Measured on Zenon's public SoundCloud album preview of *Section 12* (2019),
~2 min of each of 11 tracks, numpy, audio deleted after. Sources:
- preview: https://soundcloud.com/zenon-records/dirty-hippy-section-12-album-preview
- album page (lengths, date 2019-12-12): https://zenonrecords.bandcamp.com/album/section-12-24-bit
- studio/refs.md section 3 (S5 Bandcamp, S6 Beatport "Astral Funk Clusters" 135 bpm)

## The numbers that matter (measured unless marked)
- Tempo 119-133 bpm (median ~128); keys D/E/C minor; tracks 7:00-8:12 (sourced) = 210-257 bars.
- Loudness -9.7 LUFS integrated, loudest section -8.7, crest 9.5 dB. Not slammed: punch survives.
- Power: sub .54 + bass .37 = 90% in groove AND peak; mid .015, himid .005, air .007.
  Breaks are the only place mids rise (.055) and lowmids double (.135).
- Width: low .001 (mono), mid .16, high .25. Narrow record, not a stereo wash.
- Onsets: 20 per bar low, 19 mid, 16 high: every register runs 16ths, quietly.
- Swing .03: straight. Kick-bass KbbbKbbbKbbbKbbb (some tracks K..b).
- Something changes every ~8 bars (energy class flips in 4-8 bar runs).

## Sounds, as do-this in our knobs
1. Rolling bass is the song. `synth.synth preset: psy_rolling_bass, pattern_16: Kbbb, cutoff ~420,
   envmod 1.6, d .09 s 0, mono: true, width 0, duck .8, lfo1_rate 2bars lfo1_cutoff .35`.
   Hold the root 16-32 bars; move the filter, not the note.
2. Kick: `kit.drum kick_psy_prog tune 50 decay .26 click .3 sub .35 room 0`. Short; the bass owns the gaps.
3. One lead riff that mutates: `synth.synth squelch_acid_psy`, `morph: [squelch_acid_psy, bubbling_fm_texture, x]`
   swept 0->1 over the peak, `explore: {seed, amount .3}` with a new seed every 8 bars, 3/16 delay fb .45.
   Keep it at ~-14 dB under the bass (mids are 1.5% of power).
4. Twilight lives in the breaks: `synth.synth dark_pad space .85 reverb_size .9 reverb_wet .45 lfo1 8bars`,
   pull kick + sub out, let mids/lowmids rise 2-4x. Optional `voice.granular vox_cloud gain .3` far behind.
5. Hats: `kit.drum hat_psy_open_shuffle humanize_ms 2`, straight, gain ~.45. Top end is motion, not brightness.
6. Probability perc: `kit.drum perc_metal_psy variants 4, delay 3/16 fb .4 wet .3, pan_spread .6`,
   re-pick the variant every 8 bars; this is where the "randomisation as composition" lives.
7. Punctuation: `kit.drum fx_zap_psy` on the last beat of an 8-bar phrase, dotted-8th delay.
8. Transitions: `fx.sweep` over 16-32 bars into/out of breaks. No impacts, no drops-from-silence.

## Grooves
- Straight 16ths (swing 0-.05). The funk comes from the bass accent pattern + filter LFO, not shuffle.
- Bass on steps 2-4 of every beat, ducked hard by the kick; kick never doubles with a bass note.
- Each register has ~16-20 events per bar, each one small. Density, not volume.

## Arrangement
- Form ~ intro 32 / groove 64 / break 32 / build 16 / peak 64-80 / outro 18-32 bars (inferred from lengths).
- Change ONE element every 8 bars (a perc variant, an explore seed, a filter sweep stage);
  bigger change every 32. Nothing swaps at the section line alone.
- Break: kick+sub out or thinned, pad + reverb + granular up; build = sweep + bass returns filtered.
- Peak is NOT brighter than the groove (centroid 162 vs 171 Hz): it is the same groove with the riff
  morphed further and one more layer. Brightness peaks in the break (251 Hz).

## What we do that he never does
- swing .16 shuffle -> go straight (.03).
- 96-bar loops -> 200+ bar tracks, 64-bar grooves.
- busy loud mids/toplines -> mids ~1.5% of power, bass 90%.
- wide lows -> mono below 150 Hz.
- changes at section switches -> one mutation per 8 bars, timbre morph over 32.

Caveats: power-share bands (sub dominates by design of the metric); AAC 96k preview dulls >12 kHz, so air is a floor;
tempo from onset autocorrelation on excerpts (store tempo pages blocked), checked against a clean 4/4 kick grid.
