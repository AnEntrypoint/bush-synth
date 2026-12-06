# Bush Doof music generator: standing rules

Checked against scripts/live/gen/ on 2026-11-27 (world v2743). The code holds no comments; these are the reasons behind dials that must not drift.

## Arrangement
- The 4-to-5 element cap applies to the peak (the brief's climax) only, counted last, after the psy throw voice joins, with held notes counted. Lock and groove carry no element cap. (arrange.js cap.sections.peak, #83787)
- Zenonesque tracks keep a 32-bar dub breakdown (brief section 11, bars 113-144). Breaks carry no kick and no sub (mrmustard 12-06 "take the sub out of the break"): goa/nervasystem no longer keep the kick, the lite break bass plays an octave up (82-110 Hz) and the sub layer rests (gen-band SUB.rests_in). (plan.js arcOf; arrange.js dub)
- Snare backbone: lock, groove and peak bars are a plain hit on 2 and 4 (#92196); the backbone is kept, not redrawn as accent or phrase-end (#75672).
- Every ring cycle divides or doubles the 16-step bar; no 9/15/20-step lanes drifting over 4/4 (#76115).
- Hard-driving 16th hats stay rare: hat "wave" weight 0.5 (#76152).
- Intros and outros open and close each track its own way; an outro keeps its calmest allowed top instead of muting it, and half the outro holds.

## Bass
- Each track draws its main bass voice from a seeded deck of seven, so every seven tracks in a row use all seven.
- Plucked bass kinds sit out intro and outro, play about 30% of phrases, never two running, offbeats only (#89888, #94549).
- Mid-bass bodies are high-passed over the mono sub; mono below 115 Hz, sub anchored 40-55 Hz (#70527, #74792).

## Kick
- The kick reads the track's own weather and keeps its tune through an outro morph toward the next mood, so the click cannot jump (#85321).
- The click above 2.5 kHz comes from the pitch sweep's start; pitch_env is capped and the click knob sets the -8.8 dB line (#83494).
- Low-tuned heavy-knock kicks get their knock trimmed so knock does not read as click; crest stays 8-9 dB with no limiter (#74792).

## Mix
- Role lines against the kick: bass -2, hats -12, snare -10, percussion -16, lead -12, chords -16, effects -18 (#81013). Trims are set from raw solo stem RMS vs the kick, not loudness-normalised reads.
- Per-track trims in index.js are keyed by track number (cycle).
- Screech echo throws capped at 0.2 wet, 0.3 feedback (#90260).
- 130-400 Hz groove band sits on the artist line (grouch -9.6, dirty hippy -8.9) (#93980).

## Axes
- Harmony is pushed to its poles: at least one true drone and one full lush bed (#87630).
- Pulse poles land exactly on 0 (free) and 1 (locked); the free end loosens humanize up to 3.4x, the locked end tightens to 0.25x.

## Drums
- Drum surface kits (scripts/lib/data/kits.yml) are picked per track from the material axis: bamboo, skin, analog, steel, glass. They scale existing Faust hit parameters only.
