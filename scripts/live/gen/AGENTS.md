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
- Harmony per song (plan.js HARMONY_SONG, songHarmony, sectionChords): each track draws one progression family from its scale, axes.harmony and the style row HARMONY_FAMILY (pedal, vamp i-bVII, dorian i-IV, plagal i-iv, phrygian i-bII, step, mediant, cadence, lush 4-chord bed), one harmonic rhythm (2/4/8/16 bars), and one quality per chord (power, sus2, sus4, triad, 7, 9, add9, add11, quartal) weighted toward common tones with the previous chord. Families whose roots leave the scale or would put the bass under sub_floor (41 Hz) are dropped, so the sub stays 41-55 Hz. axes.harmony <= drone_h forces the pedal (the drone pole); >= lush_h forces the lush family and lush qualities (the bed pole). Sections: intro and outro hold home for a share of bars, lock slows the rhythm, break may borrow a chord sharing tones with i or shift the whole progression one scale step, peak ends on the last chord then home. Voicing moves each tone to the nearest octave of the previous chord within low..high. centres() returns the chord root per bar; section output carries chords [{bar, degree, quality, tones, change}], chordChanges and harmony {family, rhythm, prog, qualities, how}. The peak pad voices the chord tones on each change. Every number is a BASE.harmony.song row, guide-overridable via harmony.song and harmony.families weights.
- Pulse poles land exactly on 0 (free) and 1 (locked); the free end loosens humanize up to 3.4x, the locked end tightens to 0.25x.

## Drums
- Drum surface kits (scripts/lib/data/kits.yml) are picked per track from the material axis: bamboo, skin, analog, steel, glass. They scale existing Faust hit parameters only.

## Leads (lanmower 12-06, lead call-and-response walkthrough; MELODY.talk)
- In lock, groove and peak the hook and the answer lead trade in turns and never sound together; a lead alone speaks only the first part of each phrase (keep_low..keep_high by energy) and loses its solo bar.
- turn_bars stays 2: index.js cuts any hook bar with no lit neighbour, so one-bar turns erase the hook (measured 12-06: 6 of 61 sections lost it).
- Inside a turn a burst of burst_low..burst_high notes is followed by a rest of gap_high..gap_low steps, both by energy.
- The leads' delay time is the echo_steps value nearest echo_share of the median silent gap, and feedback is echo_floor^(delay/gap), so the echo fades as the other lead enters. Level is left to the role lines.
- Audit: studio/offline/leadtalk.mjs.
- Bass shadow (rhythm.js shadow, merkaba ref 12-06): in lock/groove/peak of the styles in RHYTHM.shadow.styles, soft hand-drum hits double a share of bass onsets and short rolls sit in out.bass.gaps. It runs last in section(), after the listen pass, the hand cap and the groove figure, because those passes strip or rewrite hand-drum hits; it only writes on hand lanes that are already sounding in the section, never on a kick step, and opens new bars only inside the hand cap's bar share (g.hand_cap.max, else shadow.bars_max), so congas stay sparse. Rolls land on the nearest 16ths: the kit grammar has no per-hit offset. shadow.kick is off: the kick click already sits on its line (click_max / click_set), so a sparse-bass lift would break the line.

## groove pass (rhythm.js `groove`, RHYTHM.groove)
Runs last in section(), after shadow/handFollow/answerGap, so later passes cannot erase it. Per section, seeded by song seed + cycle + bar0 + section name: picks up to `sync.max` syncopation devices (anticipate = 16th before the beat, displace = accent shifted, three = 3-against-4 accent cycle over 1-2 bars, push = open hat/ride pulled early or late) weighted by style row and section kind; lays ghost `o`/`g` tokens in the gaps one or two steps around accents, density = kinds[name] x style ghost x energy, hand drums capped at one ghost per bar; then scrubs every ghost on a kick step in every 16-step lane. Section swing is scaled by swing.kinds x style swing with jitter. The rack has no per-hit offset, so micro-timing rides the existing per-section swing. Audit: studio/offline/grooveaudit.mjs [sections] (GEN=path to test a copy).
The RHYTHM.groove row must stay in defaults.js: rhythm.js returns early without it, so a stale-copy save that drops the row silently turns the whole pass off (happened at seq 3633: kick-stacked ghosts came back, 2673 kick collisions per 300 sections). grooveaudit reports offKickGhostPerBar: count ghosts there, not ghostPerBar, since ghosts on kick steps are masked. Lock kind is 4 because lock lanes are sparse and ghost density saturates near accents (lock 1.6 -> 1.11, 2.8 -> 1.41, 4 -> 1.60, 6 -> 1.76 off-kick ghosts/bar over 300 sections); before the restore lock read 1.29/bar of which only 0.26 sat off the kick.

## Lead note range (melody.js widen, defaults MELODY.range, plan.js NOTES cells)
- Hook and answer lines pass through one adaptive range pass after generation (MELODY.range, jobs hook/answer). Per song a register span is dealt (span_low..span_high semitones, +peak_open in peaks, +energy_open by energy, capped span_max), anchored around the line's median so the lead band check still lands it in the mids.
- Phrase development: every state_every-th phrase keeps the cell; the others are transposed (scale steps from transpose), inverted, expanded or played retrograde, weighted by develop.
- Contour: each contour_bars window rises to a high point at contour_peak (reach in scale steps, wider with energy and in peaks) then settles.
- Strong steps (every strong_steps 16ths) snap to the nearest chord tone of the bar: section chords[].tones or chords[].degree when the harmony lane provides them, else chord_degrees above the bar's centre degree.
- Weak steps only: passing tones between 3-5 semitone moves, neighbour tones on repeats, rare chromatic approach (chroma, mostly from below) into a strong note, octave displacement (displace, thinner at low energy). Onsets, lengths and slides are untouched, so density, talk and the hook rhythm are unchanged.
- NOTES cell_degrees per style carry one to two more degrees than the old 2-3 note cells so the cell itself has room to develop.

## Chord-change throws (psy.js chordThrows/throwNotes/snapEnd, defaults PSY.chords)
- index.js passes out.chordChanges into psy(); psy.js phrase-end throws, filters and stutters snap to the change bar within reach_bars (odds snap), drum throws prefer the last drum_pickup steps before the change.
- zapfx throws: chordThrows() puts one throw on every `every`-th change (odds per section), pitched from the NEW chord's tones (chords[c].tones via chordSemis), played in the last `pickup` 16ths before the change (`steps` notes), optional landing note on the downbeat (`land`).
- Section kinds come from PSY.chords.sections rows: intro/outro sparse (every 2), lock short single pickups, groove short zap pairs, peak riser (4-step rising pickup resolving on the change), break dub (single throw held `hold` steps into the change).
- Off-change throws: in sections with changes, `off` odds per grid slot clear of a change by clear_bars, capped at off_ratio x on-change throws (min min_off); in sections without changes, `solo` keeps that share of the old grid. Never zero.
- Proof: studio/offline/throwaudit.mjs N (GEN=/tmp/gen for a copy): near-change share, throws per 8 bars per section kind, throw pitch in new chord.

## Audibility floors (2026-12-09, "EVERY PART AUDIBLE")
- mix.js roleMix: each ridden role has a floor against the kick (lead -11, low-mid -13, pad -17, air -21 dB) raised 1.5 dB per other playing part sharing its band (lead/pad mid, low-mid low, air top); the crowd cut can no longer ride a layer under it; ceiling -1 dB so nothing passes the kick. Quiet-by-design pads/air keep the lower floors.
- gen-band.js AUDIBLE: a kit part that shares a band with a reference never sits more than its floor under it by mean hit gain: shaker and ride at most 8 dB under the hat. Only lifts, never cuts.
- Snare level is held by the rack's snare rider, so hit-gain floors do not move it; a snare audibility fix belongs in the rider target (rack.py).
- Proof: offline harness solo/mute stems, 14 sections over 3 songs, /tmp-only tables in the 12-09 report; full-mix LUFS within 0.2 dB, kick crest unchanged.
