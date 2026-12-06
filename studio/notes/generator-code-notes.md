# generator code notes

moved out of the code 2026-11-27 so the join payload carries less. each heading is the file the notes sat in, in order.

## scripts/live/gen/arrange.js

- spectrum-matrix brief 11-27: the arranger's last pass over a built section. configuration in DEFAULTS, g.arrange sits over it.
- answer: the lead's 8-bar form; each bar copies the block bar its letter first stood on (A bar 1, B bar 2, C bar 4, D bar 8)
- dub: the dub breakdown; kick fully out, bass kept, the rim alone on beat 3 (step 8)
- harm: the bass line's two high-passed layers (bass.js harmonics), call on bars 1-2, answer on bars 3-4, opposite pans; they take the midbass voices
- cap: never more than `max` distinct sounding voices in a bar; the newest to enter leaves first, keep never leaves

## scripts/live/gen/bass.js

- RIFFS (mrmustard 11-27 "basses, bass selection, bass layering, bass arrangement is still very naive"): a track draws one riff type by riff_weights and keeps it;
- "free" is the older placement engine. steps are 16ths after the kick on 0 4 8 12; acc = accented steps; hold = steps a note rings; var = semitone moves
- the 2-bar variation draws for one pickup note; turn = the phrase-end figure in semitones over the last steps. my picks, from the briefs' rolling K-b-B-b,
- gallop, 3-3-2, dub and funk figures.
- mrmustard 11-27 "hard driving 16ths makes up less than 5% of this genre, that's a full-on psy trait": a style that names the rolling riff keeps it only at
- rolling_odds; otherwise it plays rolling_alt. my picks.
- savi 11-26 (mrmustard: ghost bass you feel more than hear): more ghosts; the rack plays a "?" note at gain 0.2 for a third of a step
- LAYERS (spectrum-matrix brief 11-27): each style plays its own low end; the row's patch sits over the palette's, its riff over the riff draw.
- grunt: the midbass talks on bars 3-4 of each phrase (melody.js midbass by_style); drop: a sub-drop impact from_hz to to_hz into a downbeat, every `every` bars at `odds`
- HARM (creator 11-27: basses translate on small speakers): the sub stays a clean low sine/tri; two high-passed layers (150 Hz-1.5 kHz) carry the riff's pitch,
- one calls on bars 1-2 of each 4-bar phrase, the other answers on bars 3-4, panned opposite. arrange.js builds them from the bass line through harmonics().
- mrmustard 11-27 "artificial bass guitar and guitar funk, spread really thin, is a big part of this genre": a slap synth bass guitar an octave up and a
- muted guitar scratch two octaves up, both high-passed hard, short and wide, so they read as funk on phones without touching the sub. my picks.
- ANCHOR: one root; a harmonic move (semitones over the root in `moves`) only in the last window_steps of every phrase_bars-th bar (4/8/16-bar phrase ends)
- the tonal centre of each bar (index.js centres(): diatonic degree index, 0 = home); colours and fills stay diatonic to it

## scripts/live/gen/index.js

- my pick 11-27: -1.9 dB from 3.5; gen_proof groove on guide.json 16→18 of 22 in, centroid and 2.5-8k back in span
- HARMONY: the tonal centre walks in spans (diatonic scale-degree indices into `scale`), shared by bass and every part so
- they move together; 0 = home. move = odds a span leaves home (scaled by variety); first/last span of a section stay home
- when home_first/home_last, so each section opens and cadences on its root. Per-section `move` scales the odds (0 = pedal).
- ARC LENGTH (mrmustard 11-27 brief "2 to 10 minute arcs"): each track draws its own length from arc_minutes, seeded per
- track, and every section scales with it in whole 8-bar phrases (8 bars at least). my pick: 4..10 min, so the long journeys stay.
- mrmustard 11-27: the brief's own 2 to 10
- SUBTRACTION (same brief "arcs with subtraction rules"): in these sections the layers leave one at a time, a phrase apart,
- in `order` (last voice first, then the top kit, then the hand drums, then the bass); the kick keeps its own outro exit and the bed stays to carry the
- mix into the next track. hold: the opening bars where nothing leaves yet.
- MOTION (mrmustard 11-27 "there's no meaningful psychedelic sounds yet"): the sound itself moves. each melodic voice a track owns draws one recipe; the recipe
- is CONFIG only, four LFO slots per voice that the Faust voice runs per sample (studio/inst/uni_next.py MODBANK; targets cutoff, level and each other's rate
- or depth). talk: drifting cutoff whose depth breathes; chatter: sample-and-hold cutoff on 16ths; breathe: bar-long level and filter swell; spiral: a cutoff
- saw whose speed is itself swept; still: none. depth `cut` is a share of the voice's own cutoff. my picks.
- WASHES (mrmustard 11-27 "the noise washes are naive and not nearly diverse and meaningful enough"): the sweep voice played one filtered-noise
- patch for whole sections by odds. now each intro, break and outro draws ONE transition and places it where the track turns: `end` builds over the
- last bars into the next section, `start` falls away out of the change. kinds follow the Nervasystem/spectrum briefs: band-passed noise riser,
- pitch-bent fm riser, ring-mod drone, reverse swell, tape fall, vowel breath; `none` leaves the turn bare. scale: multiplies the cutoff. my picks.
- PERCUSSION (mrmustard 11-27 "the congas change but still have the same dumb call and response echo arrangement ... it must be truly able to achieve
- the range of the entire genre"): the lanes a track owns are no longer the old ring patterns with their fixed echo-throw counts. each lane draws ONE approach
- for the whole track and plays only that: accent (one hit every 2 or 4 bars, always the same off-grid sixteenth), tick (a hit every 5, 7, 9, 11 or 13 steps,
- rolling over the bar and reset every 8 bars), phrase_end (silent but for a short figure in the last bar of 4 or 8), backbeat (beat 2 and 4, or 4 alone),
- offbeat (the off-eighths), wave (sixteenths in the sheet's medium-ghost-accent-ghost wave), pair (two hits a bar, answer on alternate bars), or sparse.
- weights per lane are guide controls; throws happen only as psy gestures (rhythm throw_every is zeroed for every lane).
- BALANCE (mrmustard 11-27 "we really need to work on the relative volumes in the mix"): studio/probe/balance.py on 11 grooves read each stem's level while it
- sounds against the kick: bass -8.5 dB, chord bed -13.5 (louder than the acid lead at -23.4), hats -27.4, claps -26. these trims (dB) pull each voice to a target:
- bass -5, lead -12, motion -14, percussion -15..-17, hats -17, shaker -19, bed -20. one table, a guide control (now.balance.trim_db); my targets.
- mrmustard 11-27 spectrum sheet, the anti-loop clock and Act II: "every 8 bars drop the kick on bar 8 beat 4 (or beats 3-4)" and
- "drop into 1-2 bars of stark, bone-dry minimalism (just kick, sub and a single weird foley click) before unleashing the full groove".
- BREATH (mrmustard 11-27 lock-in: "not just bang sounds out the whole time"): by phrase, each melodic voice and each hand drum
- is in or out. voices enter a phrase apart, at most max_together sound in one phrase, each rests `rest` of its phrases and
- never longer than max_rest phrases running; `silence` is the odds a phrase carries no melodic voice at all. my picks.
- MOODS (mrmustard 11-26 "do the drift between artist moods. Let each track be its own colour"): a track is one pass of the
- arc. guide `moods` = { name: overlay on the settings }; each cycle takes one (seeded, never the same twice running, or
- `mood` pins one), and the arc's last section (the outro) plays `mood_blend` of the way toward the next track's colour, so
- one track remixes into the next. scale and root stay the playing track's until the next intro, so no part lands off-key.
- TRACK CHARACTER (mrmustard 11-27 lock-in: "everything sounds formulaic ... all the music sounds the same"; the probe showed
- 12 tracks of one mood sharing tempo, key, scale, kit lanes, part set and a peak that is always the same wall). Each track
- (cycle) now draws its own, seeded: every range below is a guide control under now.track (or now.moods.<m>.track). my picks.
- STYLES (mrmustard 11-27 spectrum sheet, studio/briefs/spectrum-matrix-1127.md): the five worlds a track can live in. a track
- draws one (style_weights per mood in the guide), and the row sets its tempo range, modes, where each continuum sits, how late
- the snare leans (ms) and `set`, an overlay on the settings. every number is the sheet's where it gave one; the rest are my picks.
- NOTES (mrmustard 11-27 "the note selection doesn't quite make sense in the genre ... use your reference tracks"): studio/probe/notes_ref.py on the six
- reference wavs: the bass sits on its root 38-56% of the time, its top three pitches carry 70-88%, 52-64% of its moves are a step of two semitones or
- less and only 15-22% are octave or fifth leaps; the mids carry a root 27-32% with the 2nd, minor 3rd, 5th and flat 7th beside it. so every style keeps its
- voices to a few pitches round the root (degrees are steps of the track's scale: 1 = the 2nd or flat 2nd, 2 = the 3rd, 4 = the 5th, 6 = the 7th), my picks per style.
- the genre holds one root: the centre barely walks (the reference bass never leaves its root for long), goa and dub chords a little more
- style_spread: how far a continuum may still drift from its style's seat (of `axes` below)
- bpm offset from the mood's
- key moves, the sub stays in the brief's 40-55 Hz
- how far each continuum may sit from the mood's own value
- mrmustard 11-27 "the echoy squelches have not been replaced": bubble and zapfx are out until the psychedelic build replaces them      // the small palette: how many ROLES a track owns
- one voice per role; an answer only beside a hook
- a voice the track owns turns up; the ones it does not own never do
- mrmustard 11-27 "all the tracks have these constant percussion sounds, where in the genre it's used quite sparingly": measured, ours carried 21 percussion hits a bar
- beside kick and hat, in 100% of bars, 4.8 lanes a section; the references' highs fall quiet 20-48% of the time, ours 7-28%. a track now OWNS `perc` of these lanes, the rest sit out.
- savi pick: 0.72 over the creator's "at least 70%"
- mrmustard 11-27 "there are also constant congas" (probe: conga or bongo in 99% of bars, 12 of 12 tracks): a track owns at most ONE hand-drum family, often none
- mrmustard 11-27 "always the same formula with the tabla on it": most tracks carry no hand drum   // mrmustard 11-27 "the same dumb conga call and response trick on every track": never the pair again
- the lone hand drum plays its own figure: no bar-1-2 call, bar-3-4 answer
- SOUNDS (mrmustard 11-27 "the sound design is still super naive ... the sounds have to match"): scripts/live/gen/palette.js holds 5-6 patches per voice,
- ordered wood/skin -> analog -> metal. a track sits at one place on that line (its material continuum) and every voice, the bass, the kick and
- the tops take the patch nearest it, `palette_wander` steps either side, so one track's sounds belong together and the next track's differ.
- a track that drew a hand drum keeps it among its few
- mrmustard 11-27 "these tracks build up to a strong snare track at least 70% of the time, the snare's presence drives the groove": a track owns a backbone snare at
- backbone.odds, on 2 and 4 (beat 3 in halftime, which sets its own), entering as the energy builds; the rest keep it out
- the click is a noise burst in this kick: kept small
- mrmustard 11-27 "each section's hi hat, shaker patterns and effects should be balanced to accentuate what the track does, not naive treble layers over a different
- bottom": the tops are written against the style's low end. a rolling bass fills the 16ths, so the hat keeps the offbeat alone and the shaker thins; an offbeat
- bass owns the &, so the hat ticks the e and a between it; a dub bass leaves space, so the shaker carries the motion. my picks.
- AXES (mrmustard 11-26 brief: "build the control surface as live controls"): one 0..1 knob per behaviour, 0.5 = as authored.
- density: restraint (0, one voice, no ghosts, wide space) to hypnotic wall (1, five voices, full ghosts, dry and close).
- weather: bone-dry (0, throws off, short tails) to submerged dub (1, more throws, longer feedback, reverb in).
- mutate: 0 locks the loop (no variety, mutation every 256 bars), 1 changes every 4 bars at full variety. seed picks the world.
- pulse: floating (0, swung, kick on 1 and the "and" of 3, broken) to locked (1, straight four, no swing).
- lowend: sub-melodic (0, sparse held dub notes) to rolling hypnosis (1, rolling notes, more ghosts).
- material: wood and skin (0, dark soft tops) to metal (1, bright hard tops and brighter synths).
- harmony: drone (0, the centre never moves, no colour notes) to lush (1, the centre walks twice as often, colour notes doubled).
- at: this section's first bar inside its track
- mrmustard 11-27 "same echoy percussions again": percussion is dry unless the style asks for dub (g.perc_echo): no D throws, no ghost room sends
- mrmustard 11-27 "kicks are boomy they should be tighter": every kick, whatever contour, palette or style made it, ends tight: body capped, no sub tail, a fast drop
- brief 11-26 guardrail (zero-overlap sub hygiene): a bass onset never lands on a kick hit; the note rests and the kick hits alone
- mrmustard 11-27 "playing 16th stabs of bass by itself is something that never happens for long": in a run of kickless bars the bass rolls only in the last
- bass.alone_bars of the run; before that each bar holds its first note as a swell
- mrmustard 11-27 "make it sit in the groove": a part marked kick_clear leaves every kick step to the kick
- mrmustard 11-27 "dropping echoy squelchy sounds on top of the music randomly doesn't make it psychedelic": a motion voice (bubble, zap) sounds only
- inside the bar window a psy bubble gesture opened for it; with no gesture it stays silent. g.motion_free = 1 brings the old free behaviour back.
- mrmustard 11-27: the psychedelic layer as sparse gestures (scripts/live/gen/psy.js)
- mrmustard 11-27 psychedelic briefs ("replace all our psychedelic layers with nuanced informed builds", "max 2 active illusions", "throw-and-catch"): the zap voice
- plays ONE figure per section from these kinds, each a sound the Faust voice already makes (formant bank, FM with non-integer ratios, Karplus pluck, all-pass
- phaser, tape): it speaks only at phrase ends (beat 4 of every phrase_bars-th bar), its delay send spikes on that bar and falls back (the throw), and a section
- in psy.handoff odds hands off to a second kind on 16-bar ends. silent in intro/outro and wherever the track already carries five voices. my picks.
- mrmustard 11-27 "the squelches, hi hats and polyrhythmic percussion don't match the music at all": the tops now listen to the bass. a lane in listen.gap
- drops any hit that lands on a bass onset (it answers in the gaps); a lane in listen.accent is accented where the bass rests and softened where it speaks. my picks.
- savi 11-27 fresh-ears (renders: the break 7 dB under the groove with its top two bands gone, the intro's air 35-44 dB down): a break or intro whose tops
- carry under air.min hits a bar gets a quiet offbeat pulse on its first open top lane, ghosts between, so the air never drops out. my picks.
- mrmustard 11-27 "changing the filter levels of the different elements is usually part of the whole psychedelic arrangement and the production of builds":
- each part's cutoff rides a section arc (start, end multipliers), scaled per part by a seeded depth; a counter part moves the other way. my picks.
- the subtraction rule: from bar `from` on, a layer is gone for the rest of the section; layers leave one phrase apart
- savi 11-27: a short track's 8-bar outro peels too, a layer a bar
- savi 11-26, Grouch/Dirty Hippy brief §8 (micro-edits): the "vacuum drop", every channel muted for one 1/8 note right before
- a downbeat, so the next kick lands like a door slamming. Seeded per phrase end, only where a groove stands to be cut.
- g.vacuum overrides: every (bars), steps (silent steps at the bar's end), odds, min_energy, sections.

## scripts/live/gen/melody.js

- spectrum-matrix brief 11-27: a style named here lets the midbass into its sections; its row sits over this part (bush-prog: the talking grunt on bars 3-4 of each 4-bar phrase)
- spectrum-matrix brief 11-27: a style named here lets the midbass into its sections; its row sits over this part (bush-prog: the talking grunt on bars 3-4 of each 4-bar phrase)
- savi 11-27: a mutation never takes the cell's first note, the root the phrase hangs on
- my picks: a dusty low chord, not a lead
- savi 11-26 (mrmustard: open the filter across 64 bars, not 8): a long opening starts at the track's top and again at each peak, and runs open_bars through the sections after
- a positive section sweep is the long opening's job now: past it the filter holds open
- the bar's tonal centre (index.js centres()): every part moves with the bass, diatonic to the scale, by the nearest way
- savi 11-26 (mrmustard: cut parts so each one has a job): one part per job; an answer only over a hook; a job plays only in its sections
- savi 11-26 brief §4 (mutual listening): each bar's span a lead sounds in; the mid parts after it hush inside that span and answer in the gap around it
- savi 11-26 brief §4 (per-note articulation): odds a note becomes a pluck (one step, no accent), a pitch scoop (a soft grace note a semitone under, sliding in) or a muted ghost (one soft step); my picks
- savi 11-26 brief §4 (mrmustard: "as nuanced and musical and mature as we can"): AB-AC phrase memory: bar 1 states A, bar 2 answers (B), bar 3 repeats A, the phrase's last bar varies it (C)
- A, its answer B, A again, and the twist C on the 4th, 8th or 16th bar: each part picks its own C bar per section (my pick, seeded)
- A repeats in the same phase it was first said in
- brief 11-26 attention arbiter + chord bed: a held dyad (root and the scale's fifth, a seventh on even phrases) fills only the bars no lead speaks in
- savi 11-27 (mrmustard: lush chords under the lead without crowding it): the rack plays two notes a step, and the bass owns the root,
- so the bed voices the chord's colour: drone = root+fifth, modal = fifth+ninth, lush = third+seventh (ninth+third on odd phrases).
- it plays soft through the lead's bars too, an octave and more under the lead, its own hpf keeping it out of the bass
- savi 11-27: the lead's floor is an octave over the bed: a ninth that would reach it turns the chord over beneath it (3rd under 9th, rootless)
- savi 11-27 (mrmustard: "do the chords sit under the lead": measured, the bed wore the bright sweep patch and stood 16.8 dB OVER the acid in 600-3500 Hz): the bed has its own patch, dark and soft, and its filter sits at `bright` of the sweep's

## scripts/live/gen/rhythm.js

- brief 11-26 throw-and-catch: a throw is the whole hit sent into the dub (D), the rest stay dry
- brief 11-26 (universal engine §3): ms off the grid per role, calm sections lean to the far end. foundation: the kick (and the sub with it, gen-band) micro-nudged -3..2 ms; backbeat: snare and rim drag late up to 30; tops: hats push early, shakers pull late. ga: how much a ghost (soft hit) breathes into the room, full hits stay dry
- savi 11-26 brief §5 (mrmustard: "give the kick a morphing contour"): four kick shapes; each cycle picks two and slides between them by the section's energy, then sits kick_contour_mix of the way from the mood's own kick toward it (my picks)
- savi 11-26 brief §5 (mrmustard: "each hit three stages: click, resonant body, air"; "materials morph across wood, bamboo, skin, brushed shaker, 808/909, scrap metal"): f/q/g ring the body, air/af breathe the 45-130 ms tail; each role picks two of its pool per cycle and slides between them by energy (my picks)
- savi 11-27 (mrmustard: "the kicks ... have a weird noise wash on them"): the kick takes no ringing body and no air tail
- mrmustard 11-27 "a polyrhythmic tang over a lot of tracks that never matches the track": the rim ran a 5-step cycle across the bar in a metal tone; it is now
- bar-locked (3 in 16) and wooden
- brief 11-26 (universal engine §3, polymetric rings): [shortest, longest loop in steps (3..32), fewest, most hits as a share of it]; each section cycle picks its own length and Euclid-spaces the hits, rolling across bars against the 16-step grid
- savi 11-26: the kick's ring is 4 Euclid hits in 16, the anchor every other ring rolls against; the backbone voices layer their own rings over their fixed pattern
- savi 11-27: measured, the alt/drop/fill rules left the kick short of a beat in 22% of bars; the kick is solid now, its one breath is index.js turn.kick_drop on bar 8
- intro attack: the meter's >2.5 kHz is the body's pitch-swept harmonics, so tone (lowpass 3k+12k*tone) moves it, click doesn't
- savi 11-26: a ring with a share of hits replaces the fixed euclid: its own loop length, seeded per section cycle, always rolling across the bar line
- stage 1 of the score in Faust (mrmustard 11-26 "the driving of notes and beats must sit in faust"): with ring_faust on, the ring's
- hits are not written here; the lane hands Faust six knobs (studio/inst/seq.py) and marks the steps the ring must keep quiet "_"
- savi 11-27: a solid lane (the kick) is never thinned by density, level or the easing-in
- the section row's own patch (intro/outro tone) lands after the contour, so it still wins

## scripts/live/gen/seed.js

- one seeded hash and rng for the generator files (was copied into bass, melody and rhythm)

## places/main/sim.js

- THE DECK: only the music clock, and the set is endless (mrmustard 11-26 "replace our static music with continual
- generation that can be guided"; lanmower 11-26 "get rid of all the old stuff"): it walks generated sections with no end,
- planned by scripts/live/gen/index.js from scripts/lib/data/guide.json (or world.state.guide), and publishes
- place.state.music + place.state.gen; scripts/live/gen-band.js plays them live on the rack. One clock, place.state.deckAt,
- started once: the music never stops. It keeps the section playing and the one after it; a changed guide re-plans the next.
- the guide's `on` is no longer a switch: the generator always plays
