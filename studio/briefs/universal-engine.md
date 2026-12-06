# Universal groove, space and narrative engine (mrmustard 11-26, brief for the Faust stack)
No genre templates. Every style is a point on seven axes; settings live in scripts/lib/data/guide.json moods.
- pulse gravity: free/floating ↔ broken/syncopated ↔ locked 4/4
- low-end marriage: sub-melodic ↔ conversational pocket ↔ rolling hypnosis (K-b1-b2-b3)
- surface materiality: forest/skin/wood ↔ classic analog ↔ cyber/metallic
- harmonic stance: single-note drone ↔ modal tension ↔ extended chords
- restraint/density: ascetic ↔ conversational ↔ hypnotic wall (swamp/goa: max 4 active voices)
- spatial weather: bone-dry ↔ contrast diorama ↔ submerged dub
- seed + mutate: deterministic seed, drift 0-100%
## Timing (§3)
- kick/sub locked; backbeat (snare/rim/clap) drags 0..+30 ms; tops -8 ms (urgent) to +5 ms (laid back), velocity waves not flat
- sub-groove friction layer at about -16 dB: ghost e/a subdivisions plus gated air/foley
- per-voice loop lengths 3-32 steps, euclid, polymeter
## Conversation (§4)
- attention arbiter: a speaking lead makes mid voices yield, they answer in the gap
- phrase memory A B A C, varied on bar 4/8/16
- articulations: pluck, blues scoop, portamento, octave pop, filter accent, muted ghost
## Sound (§5)
- kick contour morph (knock/wood/sub/tight) + split bass: mono fundamental <115 Hz, separate upper character
- percussion = click 0-6 ms + resonant body 6-45 ms + air 45-130 ms; material morph wood/bamboo/skin/shaker/808-909/metal
- soft hits get darker, softer attack, lower pitch tension, shorter decay
- chord/drone bed with drift; phrase-boundary resampler (stutter, reverse, grain)
## Space (§6)
- zone 1 dry centre (kick, sub, rim), zone 2 short room (shaker, conga, bass harmonics), zone 3 dark horizon (tape/spring/reverb, returns 280 Hz-4.2 kHz)
- throw-and-catch: sends dry for bars, catch one hit, ride feedback, cut on the downbeat
- ducking: sub under kick, low-mid pads under drum bodies, chords -3 dB at 1-5 kHz when a lead speaks; no pumping sidechain
## Dramaturgy and guardrails (§7)
- chapters: invocation, low-end lock, polymetric expansion, beatless dub break, climax by intricacy not loudness, DJ-friendly deconstruction
- transitions: 1-2 beat kick vacuums, polyrhythm high-pass thinning, sub fifth drops, dub-echo hang time; no snare rolls
- guardrails: kick tail clears before bass onset, sub 40-55 Hz; tails tighten 0-30% as density rises; a dub throw holds back new foreground; keep 8-9 dB crest factor
## Built so far
- 11-26 timing per role (rhythm.js feel), felt bass ghosts at gain 0.2, 64-bar filter opening, one part per job (hook, answer, motion, space, low)
