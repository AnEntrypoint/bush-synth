# AGENTS.md

## What this is
bush-synth is the music of bush-doof, standalone: a browser synth (web/), the generator and director that plan the set (scripts/live/), and the Faust rack in WebAssembly (scripts/live/rack-next.program.js). It has no world, UI, place or asset code. Do not add any.

## Code style
No comments in code or data files. Say it in names and structure. What code cannot say goes here.

## Pipeline
1. scripts/lib/data/guide.json is the steering. plan.resolve(guide, {}) merges it over BASE.
2. scripts/live/clock.js turns elapsed seconds into the current and next section (G).
3. scripts/live/director.js turns G into the rack's kit, bass and parts parameters. Its code is the upstream band logic of bush-doof's scripts/live/gen-band.js with the world glue (ctx, place objects, spawn) removed.
4. scripts/live/engine.js owns the AudioContext, sets up the rack once, and pushes parameter updates (kit and parts when they change). Mixer gains and mutes are applied on the way out, so the director never sees them.
5. web/app.js is the control surface on top of the engine.

## Equivalence with upstream
- director.js and clock.js reproduce upstream bush-doof's sim.js and gen-band.js exactly on 841 ticks (tests/director.test.mjs). Re-capture the fixture only when upstream changes on purpose, from a copy of upstream's sim.js and gen-band.js.
- Upstream commits pulled: up to bush-doof 191a9335. The golden is an hour of set time (7201 ticks at 500 ms), captured from upstream gen-band.js with its imports pointed at upstream.
- sim.js caps section advances at four per tick (`for (step < 4 ...)`); clock.js mirrors it.
- Dropped from upstream gen-band.js: the solo logic (world-only).

## WebAssembly
- scripts/live/rack-next.program.js embeds the rack WASM (base64). scripts/build-wasm.mjs extracts it to dist/rack.wasm and writes dist/rack.json. web/app.js verifies both on load.
- The Faust voices are compiled by studio/wasm.py with DawDreamer. That machine is not this one: run kaggle/run.py as a Kaggle kernel (see below).

## Kaggle (DawDreamer)
- kaggle/run.py installs DawDreamer from the attached wheel dataset, copies studio/ and scripts/ from the source dataset, runs the smoke render, and runs studio/wasm.py. Outputs go to /kaggle/working/out.
- Verified run: Python 3.13.18, DawDreamer 0.9.0, 19 voices compiled in 13.6 s. voices.json matched the local build; preview.program.js differed only inside its WASM blobs (non-WASM text identical), so the compiler output is not byte-stable across machines.
- The dataset admincoas/dawdreamer-wheel-cp313 on Kaggle holds a truncated wheel (no zip central directory, 10.2 MB against the official 40.2 MB); pip rejects it. admincoas/dawdreamer-wheel-cp313-pypi holds the official dawdreamer 0.9.0 cp313 wheel from PyPI and is the one kaggle/run.py should use.
- Kaggle kernels have no route to pypi.org, so the wheel must come from a dataset.

## Checks
- npm test: director equivalence and an offline render.
- npm run test:browser: the real page in headless Chromium.

## Observability
- engine.log(kind, data) keeps the last 500 events. Kinds: section, guide, guide-edit, jump, control, transport, rack, error. Every control change calls refresh(reason), which logs it.
- engine.snapshot() is the whole state in one object; the page shows it once a second. engine.applyGuideNow(now) writes into the live guide in place so the clock sees the change.
- window.bush is the console scope. window.bushSynth stays for the tests.

## Clock and jumps
- The page's clock is elapsed time plus an offset. A jump sets the offset so the clock lands on an upcoming section's start, and the rack's room clock reads the same clock, so phases stay with the director's origins.
- Step masks replace masked steps with '.' in the kit windows and in part patterns, before the rack sees them. They are per track, 16 steps per bar.

## Bus knobs
- rack.py's busSet writes every numeric key the page sends to the Faust bus whose name matches a bus UI control; dubSet spreads kit.bus into the message. The page sends cm, cthr, dub_hi, dub_lo, lead_db, lead_hi, lead_lo, air, fb and dt. Changing the bus knob list needs a rack rebuild.

## Build policy
- Pages does not build, so every change that reaches the rack or the voices is built here before it is pushed: studio/wasm.py (voices, preview.program.js), studio/rack.py (rack-next.program.js), then scripts/build-wasm.mjs (dist/rack.wasm, dist/rack.json).
- The build runs on Kaggle under the heclgang account (GPU kernel heclgang/bush-synth-dawdreamer, datasets heclgang/bush-synth-src and heclgang/dawdreamer-wheel-cp313-pypi; kaggle/run.py) from a fresh bush-synth-src dataset version, or locally with the Python 3.11 DawDreamer build. The Kaggle build of commit 1287418's sources gave rack-next.program.js and voices.json byte-identical to the local build; preview.program.js differs only in its WASM blobs.

## Regenerating the rack
- studio/rack.py rebuilds scripts/live/rack-next.program.js and wasm.py rebuilds scripts/preview.program.js; both import DawDreamer 0.9.0.
- Local rebuild (verified 12-06, ~150 s): download dawdreamer-0.9.0-cp311-cp311-manylinux_2_34_x86_64.whl from PyPI, rename it to its standard name, extract it into a directory, then run `PYTHONPATH=<dir> python3 studio/rack.py`. The Python used must be 3.11 for that wheel; the Kaggle wheel is cp313.
- Kaggle (kaggle/run.py) does the same on a kernel. It needs a valid `kaggle auth login`; the CLI's OAuth session had expired when this was last tried.
- The old studio/live.py and studio/synth_host.py are not needed: rack.py only reads the generated-block marker in kit.program.js and carries the voice transform inline.
- The world's director (band.js) and spawner: bush-doof.

## Generator settings
Every tunable number is a DEFAULTS row in scripts/live/gen/{index,rhythm,bass,melody,psy}.js. BASE merges them. studio/guide.py validates guide paths against BASE.

## Comments moved out of code (sweep, 12-06)
The Faust comments removed from studio/inst/uni_blocks.lib (its section headers and usage notes) are in git history before e9cb773. The Faust code they document is unchanged, and the next Kaggle rebuild picks the cleaned file up.
The template comments removed from kit.program.js, preview.program.js and studio/rack.py (worklet text and generator strings) are in git history before the sweep commit (bb844ad and earlier).
Comment prose removed from source files, verbatim, under the file it came from. It is kept here because the code rules forbid comments in code. Each line is a note about that file, not a rule; check it against the code before relying on it.

### scripts/lib/data/kicks.yml
- which sections of each song have the kick playing (1) or drop it (0), read off each song's kick track.
- Derived: regenerate when a song's kick clips change (python snippet in scripts/stage/conductor.js header).

### scripts/lib/data/live-band.yml
- written by studio/live.py: never by hand. Each song's drum and bass clips, played LIVE in the page.

### scripts/live/gen/defaults.js
- every generator layer's default knobs, apart from the generators so the clock loads only these
- mrmustard 11-28 "tight and dry instead of rolling off"
- mrmustard 11-29 "distorted basses are extremely uncommon in this genre": clean, harmonics from the open filter and waveforms
- one slewed sample-and-hold (lfo1 "smooth", a 16th) stepping pitch, cutoff and pan together, each drop a quick upward blip; was an FM feedback blip in a 0.35 echo

### scripts/live/gen/index.js
- Shepard riser: three sines an octave apart climb in Faust, the top one fading as a new one enters at the bottom; held the whole break
- a ghost drag before 2 or 4, a 16th fill on every 4th bar's last beat, a crescendo roll on every 8th, and the break ends on a two-bar snare roll into the drop
- a fill only on a 32-bar phrase's last bar, a roll only on a 64-bar one, no drags or ghosts (~97% straight)
- mrmustard 11-28 "95% of the tracks must center around their snare build": a break into the peak always carries the snare build, even when its kit dealt no snare lane
- mrmustard 11-28 "groove is really naive": 64 identical bars. AB-AC phrase memory on the drums in groove and peak:
- bar 2 of each 4 answers on the hat, bar 4 turns over with a hat pickup and a ghost snare, every 8th an open hat lift;
- which steps move is dealt per track seed, so tracks differ
- mrmustard 11-28 "we got no snare, that should be rarer than 5% of the time": a lock, groove or peak that came out of
- every pass above with no snare hit gets the straight backbeat (2 and 4) back on every bar

### scripts/live/gen/psy.js
- mrmustard 11-27 gesture audit: brief "contrast gating (space collapse)": every tail muted for one bar before the next phrase lands
- mrmustard 11-27 gesture audit: brief "granular buffer stutters / micro-fills on the final beats of 8- and 16-bar phrases": a part's last note retriggers on each 16th of the bar's last beat, softening as it goes
- mrmustard 11-27 gesture audit: the brief's phantom beat is a 2-beat drop on the phrase's last bar, not a whole phrase muted

### scripts/live/kit.program.js
- THE LIVE KIT: every drum of the playing song, synthesized IN THE PAGE by the studio's own DawDreamer Faust hit
- synths (studio/inst/kit.py DD_SYNTH), compiled to wasm by studio/live.py. No render, no mp3: the hits are made here.
- audio: { kind: "program", script: "scripts/live/kit.program.js", params: { song, bpm, swing, A, B }, gain, bus: "Music", spatial: false }
- A, B   two windows of the song: { origin (room ms of its bar 0), bars, tracks: { id: ["X . x . ...", ...one string per bar] } }
- the director (scripts/live/band.js) sends the section playing now (A) and the next one (B), so a boundary never waits on it
- each track id plays HITS["<song>/<id>"][token]: the exact slider values DawDreamer gets, and the gain that lands its peak
- readout(): { state, hits, rms, peak, voices, err }
- <generated by studio/live.py, do not hand-edit>
- hits travel in params from live-band.yml (band.js): a song edit never reloads this program
- </generated>
- p.dub: { fb 0..0.95, time in 16ths }: the score rides the dub delay's feedback and time; a time change glides, so it repitches like tape
- the room: a 1.8 s plate, built here from decaying noise (no file)
- mrmustard 11-25: the return at 280 / 4500
- the dub delay: dotted-8th-ish 3/16 at the song's tempo, darkening repeats, ping-pong split
- mrmustard 11-25: returns at 280 Hz hp / 4.5 kHz lp
- the drum bus: gentle tape saturation into a fast-attack, medium-release glue compressor (1-2 dB on the peaks)

### scripts/preview.program.js
- THE BROWSER VOICE: studio/inst/synth.py's real Faust voice (the exact faust_code() render.py renders with),
- compiled to WebAssembly by studio/wasm.py and run in an AudioWorklet, sample-accurate, in every listener's page.
- audio: { kind: "program", script: "scripts/preview.program.js", params: { voice, pattern, bpm, cutoff, reso, playing }, gain, bus: "Music", spatial: false }
- voice   a key of VOICES (regenerate with `python3 studio/wasm.py`)
- pattern 16ths, song.yml note spelling: f1 · f1! accent · c2~ slide · f3+ab3+c4 chord · - hold · . rest (default: a 2-bar psy-acid line)
- bpm     the step clock (default 128); the loop phase rides roomNow(), so every machine hears the same step
- cutoff / reso (or any curved param the voice lists) sweep live: ctx.self.audio.params.cutoff = 900
- readout(): { state, voice, rms, peak, blocks, err }: the signal measured inside the worklet, before the row's gain.
- <voices: generated by studio/wasm.py, do not hand-edit>
- </voices>
- spec: { lanes, curved, init, url }: a song's own voice from live-songs.json, fetched on demand
- origin (ms on the room clock) = where step 0 of the pattern sits: the deck's bar 1, so the voice locks to the mix
- savi 11-24: a new voice name hot-swaps the wasm in the same worklet (no restart, no gap in the mix)

### studio/analyze.py
- """studio/analyze.py: EARS WITH NUMBERS. One row per section of a mix (or per 8 bars).
- python3 studio/analyze.py <wav|mp3|ogg|/cdn/url> [--sections scripts/lib/data/stems.yml] [--bpm 128]
- Targets, psy-prog / funky house: crest 8-12, sub within 6 dB of bass, width .25-.6, flux > .12 at
- every section change, tonal < .55, motion > .18."""
- ---- THE METER PRIMITIVES: one band / rms / crest for every listening tool (this file's measure(), studio/listen.py's
- report(), studio/roll.py --measure through measure()). A band is a (lo, hi) pair in Hz, None = open-ended.
- """root mean square (linear); eps rides under the root (listen.py's 10 ms valley frames use 1e-12)"""
- """peak over rms of one channel, dB"""
- """4th-order butterworth: band (lo, hi), lowpass (None, hi) or highpass (lo, None)"""
- """linear energy per (lo, hi) band. spec=(f, power) sums the spectrum's bins in [lo, hi) (measure() below);
- """share of mid + high + air in a measure() band row, percent"""
- energy held by the 12 strongest bins

### studio/audition.py
- """studio/audition.py: hear a spread of one synth sound, pick a number, paste its params into song.yml.
- #0 the preset, #1..8 seeded variations
- the knob at 0, .25, .5, .75, 1
- 0 .. 1, then a live melt
- Each variation plays --bars bars, then a short gap. Prints a numbered table: the YAML `params:` line for each."""
- the melt: twice as long, amount 0 -> 1

### studio/busprof.py
- """studio/busprof.py: savi 11-26. Proves studio/inst/bus.py (the Faust mix bus) against the WebAudio chain it replaced:
- calibrated reverb gains, and the bus's cpu share in DawDreamer.  python3 studio/busprof.py [--cal]"""
- ConvolverNode normalize=true (Chrome's calibration)
- 16th-note noise hits at 132 bpm, -12 dB peaks, stereo
- match wet RMS with gain 1, then set the constants
- the old delay loop sample by sample is slow: fb 0.45, the loop as an IIR on delayed taps

### studio/fastmath/build.mjs
- studio/fastmath/build.mjs: the rack's math in wasm. Faust's wasm calls sin/cos/tan/tanh/exp/log/log10/pow as JS imports
- (148 calls a sample on the rack); these are the same functions as a wasm module the rack links instead, so every call
- stays inside wasm. f64 Horner/range-reduction, rounded to f32 like the JS path; out-of-range inputs fall back to Math.
- exp64(x): locals 0 x, 1 n, 2 f
- log64(x): locals 0 x, 1 bits(i64), 2 e, 3 m, 4 s, 5 z
- trig core: locals 0 x, 1 kq, 2 r, 3 z, 4 S, 5 C, 6 q(i64)
- tanh64: locals 0 x, 1 a, 2 e
- powf(a, b): a > 0 finite -> exp(b*log a); else Math.pow
- PROBE: imports env._sinf, exports run(n) = n calls summed. The rack times Math.sin against FASTMATH's _sinf through it
- once at start and links the faster one: V8 (Chrome) gains ~22% on the whole rack, JavaScriptCore (Safari) is faster on Math.

### studio/fastmath/patch.py
- """studio/fastmath/patch.py: link studio/fastmath into an already-built rack program without rebuilding its Faust

### studio/gen_proof.py
- scripts/live/gen/rhythm.js feel defaults
- """savi 11-27: score what the room plays: kit stems into the bus's kit-dry pair, every other stem into the melodic-dry
- the kit's lanes carry no kind; bass, bed and every melodic part do
- rack-next: a ghost (o/g, under 0.6 velocity) breathes into the room by feel.ga; a throw (D/d) goes whole into the dub
- rack.py: each voice sends 0.35 x its reverb_wet into the one shared horizon (the bus's 5th pair)
- each voice's RMS at its fader, in dB against the kick's
- the room's own bus (studio/inst/bus.py), no numpy master
- the full-mix kick read picks up the off-beat bass under 150 Hz: kick features come from the kick's own stem, tempo from the mix's onset autocorrelation
- no kick in this window: a kick read here would measure the bass
- halftime kick: the beat is twice its spacing
- 2   # octave check: a half-tempo peak whose half-lag still correlates strongly is the real beat

### studio/inst/bus.py
- """studio/inst/bus.py: the rack's mix bus as one Faust DSP, run once per 128-sample block after the parts are summed.

### studio/inst/drums.py
- """studio/inst/drums.py: the dark-techno drum kit. INSTRUMENTS = {kick, rumble, clap, hatc, hato, ride, perc}.
- run over the whole track continuously through a playback processor so tails flow across bars.
- ---------- helpers ----------
- """Run stereo audio (2, n) through a Faust effect; autos {name: per-sample array}."""
- 205.3 304.4 369.6 522.7 540 800 Hz
- """Sum cached stereo one-shots: make(vel, accent, rng) -> (2, L).
- both drawn from the track seed so every render is identical."""
- ---------- kick: pitch-swept sine body, knock chirp, click, tanh drive ----------
- pitch env speed
- phase 0 at every hit
- holds, then falls -20 dB at `decay`
- tight and deep: warmth, not grind
- warehouse grit + a touch of 2nd harmonic
- click: filtered noise tick + a tiny saw blip
- ghost kick: shorter, -5 dB
- ---------- rumble: kick-ish hits -> dark zita reverb -> tanh drive -> lowpass ----------
- the hits themselves push the cloud
- calibrated level into the drive
- ---------- clap: 4 bandpassed noise bursts + crack, stereo spread, zita room ----------
- ---------- hats: 808 six-square metal + noise, bandpassed/highpassed ----------
- harder = brighter
- ghosts darker, softer
- o = -7 dB: heard, quiet
- ---------- ride: bell partials + ring-modulated metal wash ----------
- ---------- perc: FM + modal clang, driven, dotted-eighth ping-pong ----------
- FM clang on the attack
- ghosts duller
- dotted eighth

### studio/inst/fx.py
- """studio/inst/fx.py: transition FX (riser, impact, sweep) and the DJ/psy transitions toolkit (see fx.md).
- normalised so its loudest hit peaks at 0.5.
- """
- """inputs: (ch, L) float32 fed through a playback processor; autos: {slider: (L,) array}."""
- DC handled by the highpass in each chain
- """detuned saw stack: freq (L,) Hz, detune curve in cents (L,), returns (2, L) spread."""
- ---------------------------------------------------------------- riser
- where the band ends up
- level: a dB-linear swell (-36 dB -> 0), soft-started, a 6 ms cut at the downbeat
- 16th -> 32nd -> 64th tremolo that tightens as it climbs (depth grows): the snare-roll pressure
- pulses per 16th, accelerating
- the tone: F2 -> F4 detuned saws with a fifth (C) above, warm not metallic,, detune widening, entering late, smoothly
- filter trajectories (exponential in frequency)
- hold the last values through the tail
- ---------------------------------------------------------------- impact
- sub boom: 160 Hz -> 35 Hz pitch dive, sine through soft drive, long decay
- crash: noise burst, bright transient falling dark, two decays
- a short hard click/snap on top so it hits through a full kit
- ---------------------------------------------------------------- sweep (downlifter)
- level: hits at the downbeat, a dB-linear fall to silence by the end
- falling tone underneath (F5 -> F2) for body, quiet
- """one Faust pass per event: fresh filter state, short spans, then one shared normalisation"""
- ================================================================ THE TRANSITIONS TOOLKIT (fx.md is the cheat sheet)
- One event (a token, held with -) = one gesture. Length: `bars` when set, else max(held length, the
- instrument's default bars). `anchor: end` makes the gesture END on its token (write it on the downbeat it
- lands on). Every numeric param is read at the gesture's first sample from its sweep curve when swept, so
- a section sweep changes each next gesture; the LIVE params (cutoff, rate, pan, width) also follow their
- curve sample by sample inside a gesture. numpy builds sources, trajectories and envelopes; one Faust pass
- per gesture runs the time-varying filter + reverb (FXCHAIN). Seeded from the track id: same song, same audio.
- """divisions per bar: 16, '1/16', '1/32', '1/8t' (12), '1/16t' (24), '1/8d' (5.33)"""
- """one gesture's view of the params: num() at the first sample, live() per sample, x = 0..1 across it"""
- """the swept curve over this gesture (n samples from its start), or None when not swept"""
- """exponential (Hz) trajectory a -> b across x 0..1, shaped by x**curve"""
- """time-varying filter + reverb send over src (2, M); cf/q/hp scalars or arrays (held past their end)"""
- """M/S width (0 mono .. 1 as is .. 2 wide), live when swept"""
- """band-limited detuned saw stack, (2, L), equal-power spread"""
- """stereo noise: color 0 white .. 1 dark (brown-leaning)"""
- """the stand-in for 'the music' that tape_stop / vinyl_brake / gate_stutter bend: (2, D) at playback rate 1.
- groove: psy kick + KBBB rolling bass + offbeat hats · bass: the roll alone · chord · tone · noise"""
- """read src (2, D) at fractional sample positions pos (varispeed: pitch and time together)"""
- ---------------------------------------------------------------- downlifter
- ---------------------------------------------------------------- reverse_cymbal
- filter trajectory in OUTPUT time (rising), run backwards in the forward pass
- the sharp end on the downbeat
- ---------------------------------------------------------------- noise_wash
- a slow stereo drift: the bed breathes left/right
- ---------------------------------------------------------------- tape_stop / vinyl_brake: varispeed over a source
- spinback: forward speed reverses to -spin fast, then winds down
- no frozen DC when the platter stops
- ---------------------------------------------------------------- gate_stutter
- every gate restarts the same slice (beat repeat)
- chop: the source runs on, the gate cuts it
- ---------------------------------------------------------------- sub_drop
- ---------------------------------------------------------------- whoosh
- a doppler tone: rises toward you, falls away
- """events -> one gesture each, laid on the timeline (anchor start|end), velocity-weighted, peak 0.5 overall"""

### studio/inst/kit.py
- """studio/inst/kit.py: ONE drum machine voice. INSTRUMENTS = {'drum': drum}. Cheat sheet: studio/inst/kit.md.
- How it works:
- kick, snare and hat hits are generated by Faust synths in a DawDreamer RenderEngine (DD_SYNTH); every other
- velocity: gain = vel ** vel_curve; ghosts (vel < 0.7) are also low-passed and shortened -> softer AND darker;
- the space is one Faust program generated from the params (only the stages in use), automated per sample:
- """
- """2-pole resonator ringing at f Hz, 1/e after tau s (a struck mode: wood, shell, skin)."""
- """Chamberlin state-variable band-pass whose centre follows f (array): a resonant filter that moves."""
- """layered: sine body on an exponential downward sweep, soft-clipped + filtered-noise snap + low knock."""
- """hand bursts, then a dense early-reflection tail; each channel its own reflections (width)."""
- """stick on wood/rim: a hard broadband crack (~1 ms), a noise-fed, heavily damped wooden body (inharmonic
- """wood >= 2: a clave/wood-rim click. A broadband crack (<1 ms) + a noise-fed body of two damped modes at
- """stick on the rim: a resonant shell (struck modes) + a hard high click."""
- """metal = 1: a real noisy metal hat. Six detuned squares (each ear its own phases) beat into an inharmonic
- """noise through moving resonant bands up to ~16 kHz + air, a little 909 metal under it; each channel its own noise."""
- """beads: a dense random grain train through the shell band + air; `jingle` adds tambourine zils."""
- """inharmonic membrane modes (detuned per hit, bent at the strike) + skin noise through the modes + a damped slap."""
- """FM plink on a fast downward sweep; the channels a hair apart in pitch and phase."""
- """a water drop: a noise tick rung through a resonant band-pass whose centre chirps up by `sweep`."""
- """FM plink: a struck bend, decaying index, a second inharmonic partial, a noise tick; channels detuned."""
- """one hit from the model's Faust synth inside a DawDreamer RenderEngine -> (2, L)."""
- """track params -> full param set: COMMON < model base < preset < explicit track params."""

### studio/inst/presets.py
- """studio/inst/presets.py: THE SIGNATURE VOICE LIBRARY (render.py contract).
- """
- ------------------------------------------------------------------ helpers
- """seeded smooth random walk in -1..1: a fresh target every `period` s, cosine-eased (the motion over bars)"""
- """envelope follower: two one-poles (release then attack smoothing) over |x|"""
- """K filter lanes (audio, cutoff Hz per sample) through one Faust program, summed: (n,)"""
- """vowel axis 0..4 = u o a e i -> F1..F4 (Hz), log-interpolated"""
- """two drifting fractional delays: width and analogue wobble, (n,) or (2,n) -> (2,n)"""
- """round-robin poly lanes: [(lane, e)]"""
- ------------------------------------------------------------------ the voices
- """talky squelch lead: saw + PM operator -> resonant ladder -> two formants whose vowel FOLLOWS the envelope"""
- """bubbling perc squiggle: water-drop PM blips that chirp up (or down), scattered in pitch and pan, 3/16 echo"""
- per-16th cutoff (octaves): the roll opens across the 3 off-16ths
- """rolling dark bass: short notes, ladder LP, cutoff set PER NOTE by its 16th position + random, sine sub under"""
- """morphing atmosphere: drifting saw stack (ladder) <-> formant-sung pulse <-> breath; the morph walks over 8 bars"""
- """303-ish acid: diode ladder, accents stack a sweep (the 303 accent cap), slides glide without retrigger"""
- """glitch stutter: each event fires a PM chirp chopped into 1/32..1/128 repeats that pitch-ramp, crush, reverse, ping-pong"""
- """filtered disco chord loop: drifting saw+pulse voices, LPF swept over 8 bars, phaser, quarter-note pump"""
- o->a, a->i, u->a (wa), e->o, a->u (ow), a->e, o->i (oy)
- """talkbox that SINGS: tilted glottal pulse + breath, scoop and delayed vibrato with jitter, 4 formants gliding a
- diphthong per note, a consonant puff at each onset"""
- -6 dB/oct tilt: a throat, not a buzzer
- """french-house drum bus: one track plays the whole kit by 16th position (0/4/8/12 kick, 4/12 + clap, 2/6/10/14 open hat,
- """twisted laser/zap lead: PM voice diving octaves into the note, ring-modded, through a swirling flanger, ping-pong"""
- """crisp psy-prog kick: two-stage pitch dive, body done by `length` (140-170 ms), clicky top that breathes over bars"""
- """matching psy sub: short sines on the off-16ths, a 1.5-semi pitch flick at the head, 2nd harmonic drive that walks"""
- """analogue-drift poly stab: 3 saws a voice, each wandering its own cents, sloppy timing, per-note cutoff + global walk"""
- f0 Hz, ratios, mode tau s, slap noise, bend semis (+ = glides up: the bayan palm), pan
- """organic hand drums: modal membranes (conga/bongo/tabla), stroke by token (X open/ge, x slap/na, o ghost),
- hands that wander in time, force and hardness"""
- """reverse swell: a chord+air burst smeared by a long diffuse tail, reversed so it sucks IN and lands on the
- """downlifter: noise through a ladder that falls from air to mud plus a detuned tone diving `fall` semis, 1/8d echo"""
- ------------------------------------------------------------------ the table
- the two knobs that matter, and where they sing

### studio/inst/seq.py
- """studio/inst/seq.py: THE FAUST SEQUENCER (mrmustard 11-26 "all the music code, including the driving of notes and beats,
- The clock moves to B on the exact sample B begins.
- savi 11-27 (mrmustard "no hit is worked out in JS"): every hit's dice are rolled here, a hash of the step and the lane's seed,
- so every page hears the same take. q_hv: velocity wander, q_p/q_pw: where the lane sits and how far each hit strays,
- q_hm: late humanize (samples, x0..2.5 per hit, the old JS triangle roll)
- stage 1 of the score in Faust (mrmustard 11-26): the lane's Euclid ring is worked out here from six dials per window
- (hits, loop, turn, keep share x1000, velocity, head velocity), not written as steps. Cell 0 lets the ring play,
- -1 (a rested bar, a fill's cut) holds it, a written hit plays as written. Dials, not tables: near free per sample.
- what a hit's velocity does in Faust (brief §5, 4D velocity coupling): a soft hit is quieter, darker and shorter; an accent plays as made
- """a kit synth as a function of its gate signal: qv(QG) is the synth with its gate slider replaced by the sequencer's gate"""
- savi 11-27: the hit's velocity re-voices the synth's own knobs here, in Faust (was strike() in JS): softer = shorter,
- darker, a touch flat, less click, a later start. An accent (>= 0.999) plays the knobs as set.
- mrmustard 11-26 (stage 2): bass and melody notes on the same Faust clock. A part's first input pair carries the score
- (table index, value); the sequencer makes every lane's (freq, gate) the voice reads. Cell 2s: the step's note
- (midi + 256*(accent 1 + slide 2 + soft 4)), -1 = hold, 0 = rest; cell 2s+1: a chord's second note. q_ak/q_bk = bank/2.

### studio/inst/synth.py
- """studio/inst/synth.py: ONE synth voice for every genre (render.py contract). INSTRUMENTS = {'synth': fn}.
- """
- mrmustard 11-26 brief §5: 115 Hz split: mono dry sub below, saturated mids above; 0 = off
- every continuous param a song.yml sweep may drive per sample
- --- psychedelic / progressive / funky house & techno (Grouch, Dirty Hippie, Nervasystem, Electrypnose, Daft Punk)
- a e i o u
- ---------------------------------------------------------------- params
- """defaults < preset|morph < explore < macros < explicit. Scalars only (mean of any curve). -> (merged, explicit keys)."""
- old Hz meaning
- """The whole param pipeline. ucurves: song.yml sweeps {param: array}. Returns (m scalars, explicit, curves{param: array}, dual)
- base: preset or morph
- unswept sections hold the yml amount
- explore
- perceptual: .25 -> .5 of the reach (linear made .2-.4 inaudible); >1 clamps
- macros
- """interpolate every continuous param A->B by t (scalar or per-sample); discrete switch at 0.5."""
- safe ranges every macro / explore result is clamped into (per param; PRESET_RANGES narrows per preset)
- what each macro moves: (param, kind, amount at the knob's end). kind: oct (x 2^amt), add, mul (x 1+amt), up/down (one side only)
- per preset: how far each macro reaches (1 = full map above). Basses stay dry, 808 keeps its tone, pads open wide.
- explore: per param (kind, reach at amount 1); clamped into RANGES / PRESET_RANGES
- """'1/4' quarter, '1/8d' dotted, '1/8t' triplet, '3/16', '2bars', '1bar', '1/2.' ; a number = seconds-free Hz/sec caller's choice."""
- ---------------------------------------------------------------- Faust generation
- """returns (list of (expr, gainL, gainR))"""
- an oscillator switched off adds no voice
- savi 11-27 (mrmustard): the string bounce: retriggers speeding 4 -> 70 Hz until they fuse into a tone, in faust
- post chain on the stereo sum
- mrmustard 11-25 zenon brief: below 130 Hz strictly mono and dry, above saturated
- ---------------------------------------------------------------- note lanes
- [free_at, last_gate_end, notes[]]
- ---------------------------------------------------------------- render
- unswept sections: the resolved value

### studio/inst/synths.py
- """studio/inst/synths.py: the melodic instruments of the dark techno kit (render.py contract).
- stab  dub-techno chord stab: detuned saws, plucked LP, ping-pong delay darkening each pass, big reverb
- pad   cold supersaw pad: 7 detuned saws a note, slow attack/release, 4-pole LP, chorus, long reverb
- lead  cold arp lead: pulse+saw pluck, 2-pole LP, 3/16 ping-pong, reverb
- """
- ---------------------------------------------------------------- helpers
- """Run Faust `code` over ins (channels, n): returns (2, n) float32."""
- """Band-limited saw / pulse for a per-sample (or scalar) frequency."""
- """Events sharing t form a chord: [(t, dur, vel, accent, [notes])]."""
- """attack a samples, sustain to hold, release r samples (raised-cosine edges, clickless)."""
- ---------------------------------------------------------------- mono voice control (acid, funk, lead)
- """A monosynth's control lanes: pitch (midi, glides into slid notes), amp (VCA), fenv (filter env,
- ---------------------------------------------------------------- acid (TB-303)
- bounce: non-accent notes snap shut (0.6 x decay) and sit quieter; accents slam open and loud
- ---------------------------------------------------------------- funk (rubber bass)
- """Rubber bass: square+saw into a 24 dB ladder (moderate Q: squelch, not scream), fast filter env,
- short bouncy VCA so the rests stay dry, 40 ms slides, accents punch, light drive. Mono, no fx."""
- ---------------------------------------------------------------- stab (dub chord)
- ---------------------------------------------------------------- pad (cold supersaw)
- the saws are drawn at sr/4 (the 4-pole LP never opens past ~4 kHz) and resampled up: 4x faster
- semitones: 0.3 -> +-17 cents at the edges
- a tone held across a chord change (same pitch, starting where it ended) keeps sounding: no re-attack
- breathing: two slow LFOs on the cutoff (8 and 13 s), so the pad opens and closes under the sweep
- ---------------------------------------------------------------- lead (singing mono)
- """Singing mono lead: saw + soft pulse a hair apart, soft attack, portamento into slid notes, vibrato
- that swells in after ~300 ms, warm 2-pole LP, a long 3/8 ping-pong and a hall."""
- semitones
- a soft sub-octave triangle: body, no buzz

### studio/inst/uni_blocks.py
- """uni_blocks.py: the knob list for uni_blocks.lib, read by uni.py's generator.
- a patch that never names a block sounds the way it did before the block existed.
- """
- oscillator extras (per lane)
- wavetable osc: level, scan 0..5, tuning
- hard-sync osc: level, slave ratio 1..8, saw→square
- phase-distortion osc (CZ)
- waveshaping and cross-mod, in signal order after the osc mix
- wavefolder 0 = bypass
- ring mod against f*ratio
- amplitude mod
- Bode frequency shift, 0 = bypass
- resonators and filter extras
- comb at f*track
- lp→bp→hp→notch morph filter
- 0 tube 1 diode 2 hard 3 fold 4 crush; drive 0 = bypass
- modulation: 3 extra lfos (live shape 0..5), chaos, 8-step lane, 2 extra envelopes, follower
- mod matrix: 8 slots; src and dst are integer ids from the tables below, amt bipolar
- PATCH GRAPH (mrmustard 11-24 #21307 "analog graphing ... put all of our dynamism in the synth"): each slot's depth
- is itself patched: amt + via-source * vamt, so an xlfo at 32bars can open how far an env sweeps the cutoff.
- from the faust showcase: 303-style acid ladder (HCl idea), physical-model voices (level 0 = off), greyhole space
- kind 0 guitar 1 e-guitar 2 brass 3 flute 4 bowed
- post fx (stereo), wet 0 = exact bypass
- how one unit of mod moves each target (pitch in semitones, cutoffs in octaves, the rest in their own units)

### studio/inst/uni_next.py
- osc1_wave / osc2_wave index
- filter_mode index
- every live input with its neutral default (what an unset knob plays)
- THE FEATURE PACK (mrmustard's savi: studio/inst/uni_blocks.lib + .py). Faust computes every branch, so "off" still
- costs cpu inside one binary: a part only runs the heavier binary when its patch names a block. tier 0 core,
- 1 core + blocks (wavetable, sync, phase distortion, folder, ring/am, freq shift, comb, modal, formant bank, morph
- and dual-peak filters, acid ladder, distortion flavours, xlfos, chaos, step lane, env2/3, 8-slot mod matrix,
- flanger, chorus, phaser, dub delay, space, greyhole), 2 = tier 1 + the physical-model voices (pluck, e-guitar,
- brass, flute, bowed). Switching tier is the only time a patch reloads a binary.
- """any synth.py params -> {knob: value} for the universal voice, plus 'mono' (which binary plays it)."""
- '32bars', '1/16': phrase-long or synced mod
- """CONTROL-RATE build (lanmower 11-24, faustdoc optimizing): every knob stays live, but as an hslider the
- worklet writes with setParamValue once per 128-sample block, not an audio-rate input filled every sample.
- savi 11-29 (mrmustard: "make the voices it sheds cheaper, uni2_a first"): parabolic sine for the slow mod sines, Pade tanh in the voice's saturators; -37 dB from exact, 21% cheaper
- the post fx sit after every lane is summed, so only the free-running sources reach them (xlfo1-3, chaos, steps);
- a note-bound source (env, vel, key, lfo1/2 per lane) reads 0 here
- savi 11-27 (mrmustard "fix the relative volumes of everything"): the slow leveller. c_lv = this voice's target RMS (0 = off);
- a 4 s power follower, held while the voice is silent so a rest never pumps it up, eased over 3 s, clamped to +-12 dB

### studio/inst/voice.py
- """studio/inst/voice.py: TALKING LEADS, GRAIN AND ORGANIC PLUCKS (render.py contract, pure numpy/scipy: no Faust compile).
- Cheat sheet: studio/inst/voice.md.
- real noise bursts / closures. Mono legato pitch with glide, `~` slides, delayed vibrato.
- vocal_chop   the same tract, polyphonic, short: 'ah / oh / ee' stabs with formant shift and an end-of-note fall.
- size, density, pitch spray, octave shimmer, position/scan/freeze, reverse, stereo spread, tempo-synced grains.
- organic_pluck Karplus-Strong string + modal bars/tines + body resonance: kalimba, oud, hang, marimba, koto, ...
- """
- """'1/16' '1/8d' '1/4t' '3/16' '2bars' or a number of seconds."""
- ---------------------------------------------------------------- shared plumbing
- """a param read as a constant or, when swept, at sample index/indices."""
- """band-limited saw/pulse unison stack (+sub, +drive) over a per-sample frequency lane."""
- L/R not identical: width from the stack itself
- """tempo echo, ping-pong, darkened repeats. x: (2, n)."""
- y[k] = in[k-D] + fb*y[k-D]
- ---------------------------------------------------------------- the vocal tract
- name: (F1..F5 Hz, amp dB, bw Hz, voiced 0..1, noise 0..1, noise centre Hz, noise width Hz, kind, length s)
- kind: v vowel (shares the note), g glide/nasal/liquid (short, voiced), f fricative, p plosive (closure + burst)
- """'yo-wa' -> ['y','o','w','a'] ; longest match first over PH and DIPH ; '-' '.' ',' separate."""
- """(start_sample, phoneme_index, gate_end) segments: each note speaks its item; vowels share the note,
- """car, noise: (n,) ; returns the voiced+noise output through the formant bank, frame-exact (hop 128)."""
- sounds hold after the note: in a rest the last vowel stays put, consonants do not repeat
- chords: the top note talks
- ---------------------------------------------------------------- organic pluck
- loop lowpass: 0.5 dark .. 0.05 bright
- pick hardness
- ---------------------------------------------------------------- granular

### studio/mixbus.py
- """studio/mixbus.py: THE MIX. Stems in, one mastered stereo mix out. Cheat sheet: studio/mixbus.md.
- tracks the song's track dicts: gain, mute, solo + optional eq, comp, sat, width, sends, bus
- """
- envelope block (0.73 ms at 44.1k)
- a little glue on the kit
- shared plate, every send 0 by default
- rdel ms, t60 low, t60 mid, damping Hz, input hp, input lp
- ---------------------------------------------------------------- filters
- lp
- """eq shelf value: dB | [Hz, dB]"""
- """eq: { hp: Hz|[Hz, order], lp: Hz|[Hz, order], low: dB|[Hz, dB], mid: [Hz, dB, Q] | [[..], ..], high: dB|[Hz, dB] }"""
- """float32 cascade (half the memory and time of float64; scipy runs it without the GIL)"""
- ---------------------------------------------------------------- envelopes and dynamics
- """x (2,n) or (n,) -> per-block level in dB"""
- """asymmetric one-pole in dB, block rate"""
- """block gains (dB) -> per-sample linear gain, linear between block centres"""
- linear between blocks: one pow per block, not per sample
- """feed-forward soft-knee compressor. threshold None = auto from the signal (amount 0..1 sets the depth);
- """drive 0..1 -> up to ~18 dB into the curve, level-matched. tape: symmetric tanh; tube: asymmetric (even harmonics)."""
- """M/S width: 0 mono, 1 as is, 2 double sides. below Hz: sides high-passed there (mono lows)."""
- ---------------------------------------------------------------- loudness and limiter
- """integrated loudness, BS.1770-style (K-weighting, 400 ms blocks, -70 / -10 gates). LUFS-ish."""
- """per-sample peak including the half-sample point (cubic), both channels; float32, in place"""
- """lookahead true-peak-ish brickwall: the gain ramps down across the lookahead before a peak, recovers over release."""
- mean over [b-La+1 .. b] (<= need at b)
- block edges: never above either side
- """linear below the knee, tanh-rounded above; asymptote 3 dB over the ceiling (the limiter takes the rest)"""
- ---------------------------------------------------------------- fx returns
- """'3/16' (of a bar), '1/8d' (dotted), '1/4t' (triplet), or ms number -> samples"""
- the repeats step aside while the dry plays
- ---------------------------------------------------------------- the mix
- """one track's channel strip, pre-fader"""
- plain fader: one pass; a stray inf is cleaned on the bus sum
- a stray inf never reaches the strip
- strips run 4 at a time, summed in order as they finish
- M/S: mono lows, side width
- long mixes: find the drive on every 3rd 2 s slice
- drive into clip + limiter until it reads the target
- the whole mix, one correction at most

### studio/offline/cost.mjs
- studio/offline/cost.mjs: whole-rack worklet cost on one section (params.json), the number to beat before an install.
- RACKFILE=/path/x.mjs node cost.mjs  (x.mjs = a rack program + "export { PROC, RACK, VOICES, PROC_NAME };")
- Prints the worklet's process() share of realtime and every part's mean level from the rack's own readout.

### studio/offline/dialcap.mjs
- find a groove section with the mood forced

### studio/offline/five.sh
- studio/offline/five.sh CAP_A CAP_B [N]: N valid runs each on the same aligned window, order swapped every pair; a run the rack's silence watchdog restarted is thrown out and rerun

### studio/offline/harness.mjs
- offline: the real rack.program.js setup() + its worklet, on a virtual clock, fake WebAudio graph

### studio/offline/prof.mjs
- first plays record the drums

### studio/offline/specband.mjs
- studio/offline/specband.mjs IDX BAR0: one section through the rack in memory, band shares + width + crest (no file written)
- shares over the six disjoint display bands 20-60,60-150,...; plus 41-55 sub share and 2-16k share

### studio/offline/specscan.sh
- studio/offline/specscan.sh: sequential groove/break/peak scan of the first 7 cycles (sequential: parallel runs skew the warm-up)

### studio/offline/timing.mjs
- capture 3 s

### studio/probe/pulse.mjs
- savi 11-27 (mrmustard: pulse free/locked ends): each track's planned pulse axis, swing and kick steps, read from the generator's own plans
- node studio/probe/pulse.mjs [--tracks 6]

### studio/probe/variety.mjs
- savi 11-27 (lock-in): what repeats across tracks of one mood? no audio: reads the generator's own plans.
- node studio/probe/variety.mjs [mood ...] [--tracks 12]

### studio/rack.py
- """studio/rack.py: THE RACK. lanmower 11-24 "cant it all be one music program, like a eurorack" / "graph all the faust material
- as a single optimized setup". Builds scripts/live/rack-next.program.js: ONE AudioWorklet node holding the drum kit
- Re-run after kit.program.js, preview.program.js or studio/wasm.py change: python3 studio/rack.py"""
- --- the kit module: Kit as a plain class driven by the rack
- lanmower 11-24 "most sounds inaudible": every dropped-and-rebuilt wasm instance reserved fresh memory until the worklet hit
- "WebAssembly.instantiate(): Out of memory" (bass and sweep on their page). The rack keeps instances: the kit never drops a track voice
- mrmustard 11-25 "as few wasm instances as you can, ideally one": the kit's tracks are parts of the rack's ONE instance (Host)
- savi 11-27 (mrmustard "no hit is worked out in JS"): the lane's setup strike rolls no dice and pans nothing: Faust's lane does both per hit
- --- the voice module: preview's Voice as a plain class (studio/synth_host.py's transform)
- 11-26: the rack's two voice/kit banks (live-band.yml hits, studio/voices.json); setlist.yml is gone
- mrmustard 11-25 "combine the rack's Faust parts into one wasm instance": every drum track and every melodic voice of the set
- compiles into ONE Faust program (each in its own environment and hgroup), so the page makes ONE wasm instance and ONE memory
- [key, kind, model/voice, code, nin, lanes, curved]
- savi 11-27 (mrmustard "we dont want parts in js"): a curved knob is a smoothed slider, no longer an input JS ramps sample by sample.
- JS writes the target once when it changes; Faust glides it with a one-pole whose time constant is the old ramp (128 samples),
- so its first step is the old linear ramp's slope and it never jumps further than the old ramp did
- mrmustard 11-25 "leave as much room for the synth": dawdreamer timed each voice's own reverb at up to 72% of it (sweep 1.38 -> 0.38 % of a core);
- every voice now sends into ONE shared reverb (a convolver on the rack's 5th output), its own wet level the send
- the knobs are sliders now: only the lanes' notes come in
- every knob a live input; scripts/lib/data/patchbay.json says which part plays which slot
- mrmustard 11-26 "all the music code, including the driving of notes and beats, must sit in faust so there's no sync loss":
- every drum part is driven by studio/inst/seq.py's sample clock; its two inputs carry only the score (table index, value)
- savi 11-27: a drum part's outs: dry L/R, then its own room send L/R
- mrmustard 11-28 "if there's any math that does the same thing and is cheaper, use it": Faust's wasm calls sin/cos/tan/
- tanh/exp/log/log10/pow as JS imports, ~148 calls a sample. studio/fastmath/build.mjs is the same functions as wasm,
- bit-identical in f32 on 300k inputs each; a 20k-call probe at start links whichever this browser runs faster
- (V8: wasm ~3x faster per call, rack -22% in chrome; JavaScriptCore: Math stays).
- a part whose state blew up (NaN) used to read "running" at -99 dB forever: now the instance clears and says so
- every drum hit on its own sample counter. Here only the score goes in: each window's origin as a sample on that counter,
- its 16th in samples, its table bank, and each lane's steps (0 rest, velocity, +2 dub throw) through the lane's two inputs.
- savi 11-27: each drum's room send is its Faust outs 3/4 (decided per hit in Faust: a ghost breathes in by q_ga); JS only sums the bus
- drums: an index pointer instead of shift() over the score queue
- the kit's JS scheduler stands down: the Faust clock decides every hit
- (studio/inst/seq.py qmelK). Here the score goes in through the first input pair; the wake gate stays (knob glides are Faust sliders).
- mrmustard 11-28 "any math that does the same thing and is cheaper": times 20k sin calls through Math and through the rack's
- wasm math (studio/fastmath) on this browser, once; the worklet links the faster (V8 ~3x per call, JavaScriptCore keeps Math)
- mrmustard 11-25 "we dont hear the new music yet": a rebuilt rack keeps its tab's AudioContext, so the worklet is keyed by its own hash: new code registers fresh, no reload
- mrmustard 11-25 "we must fix our setup so we stop hearing old racks and music": every rack registers its shutdown here,
- and a new one shuts all older ones in this tab before it starts, so only the newest rack ever plays or holds memory
- mrmustard 11-25 "musics dead": the rack can report loud while nothing reaches the speakers, or hang loading with no node: an ear on the rack's own output catches both
- a load that failed (a freed rack's memory is collected a moment later): try again in 4 s, up to 6 times
- mrmustard 11-25 "do your own resets instead of asking for page reloads, make it automatic if things die": the WATCHDOG.
- every 2 s on every tab: a suspended AudioContext is resumed; a rack that errored, stopped reporting (8 s), stopped
- hitting drums it has (20 s) or went fully silent while it should play (20 s) tears its worklet down and starts a fresh
- one on the same compiled module, at most once per 15 s; restarts and the last reason show in the readout

### studio/refmeasure.py
- the old meter: smoothed-envelope peaks, kept to compare
- onset meter (2026-11-27, mrmustard #84xxx): each kick and hat is timed at its START, the steepest rise of a 1 ms
- envelope just before its peak, so a long hat tail or a slow kick body no longer reads as late
- the grid comes from the kick's own STARTS, phase-fitted over the window at the autocorrelated beat, never from
- low-band peaks (those catch bass notes between kicks); each hat is timed at its steepest 1 ms rise
- the decimated rate exactly, so a 44.1k file keeps its tempo
- comb-fit the kick starts at every tempo; a quarter-note grid wins over the bass's offbeats
- rough beat phase, then every kick and hat is timed at its 20% crossing
- fit the grid to the kick starts, dropping the ones a bass note pulled off

### studio/refs/_example.yml
- STUB profile so studio/refmatch.py runs before the artist lanes land. Not an artist: rough psy-prog medians.
- python3 studio/refmatch.py --song song2 --ref _example

### studio/refs/daft-punk.yml
- Daft Punk (Paris; Homework 1997, Discovery 2001, Human After All 2005): French filter house.
- Measured = numpy/scipy on 30 s public Deezer previews (7 tracks, audio deleted after; loudness = custom BS.1770-style K-weighted
- gating, no pyloudnorm). Sourced = Deezer/Tunebat/Audiokeychain metadata, interviews and gear articles linked in daft-punk.md.
- Inferred = reasoned from previews + well-known arrangements (full tracks were not measured).
- Band shares: 20-60/60-150/150-500/500-2k/2k-6k/6k-16k Hz, power share. Preview chunks classed by low-band share
- (<.3 = break, >=.85 of track max = peak, else groove). Profile medians over all 7 measured previews.

### studio/refs/dirty-hippy.yml
- Dirty Hippy (Zenon Records, dark progressive psy). Album "Section 12" (Zenon, 2019-12-12).
- measured = numpy on Zenon's public SoundCloud album preview (https://soundcloud.com/zenon-records/dirty-hippy-section-12-album-preview),
- ~24 min AAC 96k stream, ~1.5-2.5 min of each of 11 tracks, cut by tempo segmentation; audio deleted after the numbers were written.
- sourced = Bandcamp album page (track lengths, release date), studio/refs.md 3 (S5, S6). inferred = reasoned from previews + genre form.
- Bands 20-60/60-150/150-500/500-2k/2k-6k/6k-16k Hz, POWER share (not loudness-weighted), so sub dominates; AAC 96k dulls >12 kHz,
- so air is a floor. Excerpt 8 s windows classed groove/peak/break by low-band share. Profile medians run over all 11 excerpts.
- BPM = onset autocorrelation on the excerpt, grid checked by a clean 4-on-floor kick profile at that tempo (no store tempo reachable).

### studio/refs/electrypnose.yml
- Electrypnose reference profile (studio/refmatch.py reads this). Every number has a <key>_src sibling.
- measured = numpy/ffmpeg on 30 s Deezer/iTunes public previews (9 tracks, audio deleted after);
- sourced = Deezer API metadata / interviews (links in electrypnose.md); inferred = derived, not measured.
- medians over 9 measured previews (groove/peak material; previews rarely catch a break)

### studio/refs/grouch.yml
- Grouch (Auckland NZ psy-prog; Zenon, Iboga, Merkaba, Digital Psionics) + Grouch In Dub.
- Measured = numpy on 30 s public Deezer previews (8 tracks, audio deleted after); sourced = Deezer/Beatport/Bandcamp metadata,
- interviews; inferred = reasoned from previews + genre structure (full tracks were not available to measure).
- Band shares: 20-60/60-150/150-500/500-2k/2k-6k/6k-16k Hz, power share. Sections in previews were classed by low-band share
- (<.3 = break, >=.85 of track max = peak, else groove). Profile medians run over all 8 measured previews.
- also measured, not listed above (contract caps 6): Chamelion 135.1 bpm K.bb straight; Mayan Toolkit 132.9 bpm K.bb swing .48

### studio/refs/nervasystem.yml
- Nervasystem = Mark Dressler, Bristol UK (not Australian, not Zenon): goa/twisted psy since the 1996 Discworld EP.
- Labels: Phantasm, Process, Suntrip, Anjuna, Matsuri, Elektrik Orgasm, Voodoo Voltage. https://nervasystem.bandcamp.com
- measured = numpy on 30 s public Deezer previews (8 tracks, audio deleted after analysis); sourced = page/interview;
- inferred = from previews + genre convention. Preview chunks are classed groove/peak/break by low-band energy,
- so 'break' rests on 2 chunks (Juddervision, Cyborg Cybin Shakedown). Section maps below are inferred from length + bpm.
- also measured, folded into the medians: Beyond the Brain (136 bpm, 550 s), Cyborg Cybin Shakedown (137 bpm, 450 s, 2023)

### studio/render.py
- """studio/render.py: THE SONG -> STEMS.
- Reads scripts/lib/data/song.yml, plays each track's clips through its instrument
- seamless loop tail, encodes each stem to ogg, uploads it and writes scripts/lib/data/stems.yml,
- whole song: changed stems only, upload, write stems.yml
- every stem again
- python3 studio/render.py --solo acid,kick --from peak --bars 8 --mix /tmp/a.wav --no-upload [--listen]
- """
- --song song2 -> song2.yml / stems2.yml
- optional layers, picked up the moment their modules exist (each its own file):
- studio/theory.py  resolve_song(song) -> song with every note clip spelled in the token grammar
- studio/mixbus.py  process(stems {id: (2,n) array}, tracks, song, sr) -> mastered (2,n) mix
- g ghost, D/d dub throw: the live kit's grammar
- the bass's fixed push off the grid, as band.js shifts its live origin
- tracks.<id>.nudge_ms (or params.nudge_ms), ms, minus = ahead; clamped ±40 like the live kit/bass
- mrmustard 11-25: plain constant-power pan, no sqrt(2)
- the tail wraps onto the top: a seamless loop
- stems live on disk and are memory-mapped by the parent: a 7 minute song never sits whole in RAM
- the engine's YAML parser caps aliases: the score is written flat
- """the bus: drive into a soft clip to a loud, even level, then a ceiling. cfg: { loudness: rms dBFS target, ceiling: dB }"""
- the score the studio overlay draws: the song as resolved
- fresh workers per batch so Faust engines never pile up. NOT max_tasks_per_child: that deadlocked here (3 renders
- sat 15 min at 0% CPU with no workers left). A worker the OOM killer takes raises BrokenProcessPool: loud, not a hang.
- the preview hears the same mix bus as the release
- dials_render --raw: the summed parts before the mix bus, no normalise or clip
- energy 0..1 per section: the gain-weighted share of tracks playing in it (the world reacts to it)

### studio/sweetspots.py
- """studio/sweetspots.py: map the synth's sweet spots per ROLE (rolling bass, acid, stab, pad, lead, pluck,
- list roles
- python3 studio/sweetspots.py search acid [--n 16] [--top 3] [--seed 1] [--no-upload]
- audition exact params
- sha1 of all presets at explore amount 0 (regression proof)
- Keepers judged by ear live in studio/sweetspots.md."""
- role: notes (one bar, song.yml grammar), presets the search starts from, morph pairs, fixed params,
- band shape it should have (lo = sub+bass vs mid+high balance, dB; >0 = bottom-heavy), tonal ceiling
- """higher = closer to a usable, alive, non-toy sound for the role."""
- few pure partials = chip / toy / music box (resonant basses run higher)
- timbre that moves
- bare square = chiptune
- bright long string = banjo

### studio/theory.py
- """studio/theory.py: music theory -> the plain token grammar.
- Cheat sheet: studio/theory.md.  Self-test: python3 studio/theory.py <song.yml> [track]
- """
- mode name -> (scale semitones, heptatonic parent used by roman numerals; None = the scale itself)
- ^n: the mode's nth note above the tonic (wraps by octave);
- 7) + acc   # ^b3 / ^#4: from the MAJOR scale, like bVI
- longest first
- """suffix -> (sorted intervals, {chord tone 1/3/5/7/9/11/13: interval})"""
- dominant/major 13 skips the clashing 11
- """roman (i, bVI, V7/V, iiø7) or symbol (Fm9, Dbmaj7/Ab) -> Chord, or None if not a chord"""
- secondary: V/V, vii°7/ii
- ---------------------------------------------------------------- voicing
- ---------------------------------------------------------------- tokens
- """one plain-bar token -> plain token (theory tokens resolved; plain ones returned as given)"""
- fx gesture hits pass through
- ---------------------------------------------------------------- generator clips
- missing tone: the key's note that many steps up
- ---------------------------------------------------------------- song
- one-gesture fx tracks keep their own hits

### studio/wasm.py
- """THE BROWSER VOICE: compiles studio/inst/synth.py's real Faust voice (the same faust_code() render.py runs)
- to WebAssembly and embeds it in scripts/preview.program.js, where an AudioWorklet plays it in the page.
- compile the VOICES list below, write them into preview.program.js
- + render 2 bars both ways (DawDreamer vs the wasm in node) and compare
- + an mp3 of the wasm render to listen to
- """
- name -> (song.yml-style params, curved params the page can sweep live). Poly voices get `lanes` note lanes.
- nervasystem laser lead, live
- rolling arp, live
- every song's bass, live (scripts/live/band.js)
- lanmower 11-24 "no bass audible yet just clicks": the page used to play the bare psy_rolling_bass preset (FM sine, 110 Hz lp,
- no sustain) for every song, so only its FM tick reached the ears. Each song's bass now compiles from that song's OWN patch.
- 11-26 the static songs are gone: the rack's melodic voice bank (bass_song12, acid_song13 ...: names the generator's
- scripts/live/gen/* plays) lives in studio/voices.json, each { params, curved, lanes }. A new voice is a row there, then rack.py.
- """A page runs many voices at once: each declares max = what it starts with + spare pages (1 MB), not faust's 64 MB, so none fails to start."""
- -mcd 16: fastest of -mcd 0/16, -dlt 64, -fm in node (savi 11-24)
- the JSON the module carries at memory offset 0
- """2 bars of a rolling psy-acid line in F: 16ths, accents and slides."""
- """Writes every VOICES entry (wasm base64 + its lane/input layout) into preview.program.js between the markers."""
- """knob name -> its memory index for setParamValue, from the module's ui JSON"""

## Comments moved out of code (sync 12-06)
Comment prose from the upstream files this sync brought in, verbatim, under each file. Kept here because the code rules forbid comments in code. Check a note against the code before relying on it.

### scripts/live/gen/arrange.js
- savi 12-06 (lanmower's savi, merkaba study): the steps every bass lane leaves empty, per bar, so hand drums and off-grid rolls sit where no bass transient marks the 16ths

### scripts/live/gen/bass.js
- savi 12-06 (grouch zenonesque bass, merkaba five-note bass; studio/refs/grouch.yml, merkaba.yml): the kick-on riff is derived, not written:
- a note on every beat with the kick, a partner after each, every second partner shifted a 16th and accented, 4 + round(3 * energy) notes a bar, a glide into the bar's last
- savi 12-06 (mrmustard: "hard distorted bass squelches, out of genre"): palette envmod tops at 0.85 and reso at 0.07, talk vowels move gently;
- the pluck comes from the fast amp and filter decay, not a screaming resonant sweep
- savi 12-06 (merkaba.yml "smeared bass mids"): the band above root x 2.8 is dispersed and mixed back low, more in the quiet sections; the line under the split stays clean
- savi 12-06 (mrmustard: "the palette bass plays one at a time, it can run through a series of patches"): every 8 bars the one bass voice steps to the next palette member; the break keeps its round seat
- savi 12-06 (mrmustard: "most sounds in this genre repeat out to a sequence like a beat-box ... where it all comes together eventually, and the snare leads it all"):
- one cell per section, repeated every phrase so the sequence is learnt; the first phrase is root and call alone, the answer joins on the second;
- every fourth phrase turns the cell one hit over (the part that isn't repeated); hits on the beat stay with the root under the snare, the palette talks between beats
- the call and the answer each run through a palette of this style's kinds, one per 8 bars; a kind voiced at another octave is moved there by the voice's transpose, so the written line stays

### scripts/live/gen/defaults.js
- every generator layer's default knobs, apart from the generators so the clock loads only these
- mrmustard 11-28 "tight and dry instead of rolling off"
- mrmustard 11-29 "distorted basses are extremely uncommon in this genre": clean, harmonics from the open filter and waveforms
- savi 12-06 (mrmustard: "just a bass pulse, naive arrangements"): the talking lead carries the lock and outro too, not only groove and peak
- one slewed sample-and-hold (lfo1 "smooth", a 16th) stepping pitch, cutoff and pan together, each drop a quick upward blip; was an FM feedback blip in a 0.35 echo

### scripts/live/gen/index.js
- Shepard riser: three sines an octave apart climb in Faust, the top one fading as a new one enters at the bottom; held the whole break
- a ghost drag before 2 or 4, a 16th fill on every 4th bar's last beat, a crescendo roll on every 8th, and the break ends on a two-bar snare roll into the drop
- a fill only on a 32-bar phrase's last bar, a roll only on a 64-bar one, no drags or ghosts (~97% straight)
- mrmustard 11-28 "95% of the tracks must center around their snare build": a break into the peak always carries the snare build, even when its kit dealt no snare lane
- mrmustard 11-28 "groove is really naive": 64 identical bars. AB-AC phrase memory on the drums in groove and peak:
- bar 2 of each 4 answers on the hat, bar 4 turns over with a hat pickup and a ghost snare, every 8th an open hat lift;
- which steps move is dealt per track seed, so tracks differ
- mrmustard 11-28 "we got no snare, that should be rarer than 5% of the time": a lock, groove or peak that came out of
- every pass above with no snare hit gets the straight backbeat (2 and 4) back on every bar

### scripts/live/gen/mix.js
- savi 12-06 (mrmustard: "some elements are naively boosted and dimmed", "layer filtering also needs a lot of work"):
- each melodic layer gets a role. the role sets the level the rack rides it to, in dB against the kick's held loudness,
- and the band it is carved to, from what plays under it. bass, sub, bubble and zapfx keep their own calibrated levels.
- the floor each layer's high-pass sits on, by what owns the band below it: bass alone, a low-mid riff, a pad under the air
- the rack rides each role to its level against the kick (studio/rack.py rideStep); 12-06 offline: every ridden part within ~2 dB of its target, none past -1 dB under the kick

### studio/rack.py
- --- the kit module: Kit as a plain class driven by the rack
- lanmower 11-24 "most sounds inaudible": every dropped-and-rebuilt wasm instance reserved fresh memory until the worklet hit
- "WebAssembly.instantiate(): Out of memory" (bass and sweep on their page). The rack keeps instances: the kit never drops a track voice
- mrmustard 11-25 "as few wasm instances as you can, ideally one": the kit's tracks are parts of the rack's ONE instance (Host)
- a track is a part of the ONE instance\n' + kproc[_b:]
- the ONE instance computes every part; the Faust clock places every hit\n' + kproc[_b:]
- [offset, id, token]', '    const due = this.due ??= []; due.length = 0;   // [offset, id, token]'),
- the Faust chain\'s knobs, once per hit'),
- the velocity\'s one-pole lowpass: softer hits darker\n', '')):
- savi 11-27 (mrmustard "no hit is worked out in JS"): the lane's setup strike rolls no dice and pans nothing: Faust's lane does both per hit
- rational tanh: no exp per sample
- --- the voice module: preview's Voice as a plain class (studio/synth_host.py's transform)
- 11-26: the rack's two voice/kit banks (live-band.yml hits, studio/voices.json); setlist.yml is gone
- mrmustard 11-25 "combine the rack's Faust parts into one wasm instance": every drum track and every melodic voice of the set
- compiles into ONE Faust program (each in its own environment and hgroup), so the page makes ONE wasm instance and ONE memory
- [key, kind, model/voice, code, nin, lanes, curved]
- savi 11-27 (mrmustard "we dont want parts in js"): a curved knob is a smoothed slider, no longer an input JS ramps sample by sample.
- JS writes the target once when it changes; Faust glides it with a one-pole whose time constant is the old ramp (128 samples),
- so its first step is the old linear ramp's slope and it never jumps further than the old ramp did
- mrmustard 11-25 "leave as much room for the synth": dawdreamer timed each voice's own reverb at up to 72% of it (sweep 1.38 -> 0.38 % of a core);
- every voice now sends into ONE shared reverb (a convolver on the rack's 5th output), its own wet level the send
- the knobs are sliders now: only the lanes' notes come in
- every knob a live input; scripts/lib/data/patchbay.json says which part plays which slot
- mrmustard 11-26 "all the music code, including the driving of notes and beats, must sit in faust so there's no sync loss":
- every drum part is driven by studio/inst/seq.py's sample clock; its two inputs carry only the score (table index, value)
- keeps the one clock counting when every drum sleeps\n'
- savi 11-27: each hit pan, rolled in the lane, constant power\nqrs(v) = select2((v < 0.6) & (qga > 0), qroom, max(qroom, qga)) with { qroom = nentry("q_room", 0, 0, 1, 0.0001); qga = nentry("q_ga", 0, 0, 1, 0.0001); };   // savi 11-27: the drum own room send: a ghost (soft hit) breathes in by q_ga, full hits by q_room\nqsend(v) = _, _ <: _, _, *(qrs(v)), *(qrs(v));\nqf(QV, g, v, age, pn) = QV(g, v) : kchainv(v) : par(c, 2, *(qamp(v, age))) : qpan(pn) : qsend(v);\n'
- savi 11-27: a drum part's outs: dry L/R, then its own room send L/R
- 4, _e['meta']['size']))
- 4, _e['meta']['size'], sorted(_ui.get(0, {}))))
- 4, 'B')
- mrmustard 11-28 "if there's any math that does the same thing and is cheaper, use it": Faust's wasm calls sin/cos/tan/
- tanh/exp/log/log10/pow as JS imports, ~148 calls a sample. studio/fastmath/build.mjs is the same functions as wasm,
- bit-identical in f32 on 300k inputs each; a 20k-call probe at start links whichever this browser runs faster
- (V8: wasm ~3x faster per call, rack -22% in chrome; JavaScriptCore: Math stays).
- the page's probe (setup: fmProbe) decides; the worklet has no clock fine enough to time it here
- ONE wasm instance: every drum track and melodic voice of the set lives in it (studio/rack.py)
- a claimed universal slot: its own instance and memory, dropped with the part
- savi 12-06 (mrmustard: "some elements are naively boosted and dimmed"): the kick's loudness, held, is the mix's reference; each part rides toward its role's level against it
- a melodic part: preview's Voice, its notes written into the ONE instance's inputs
- back to the pool, reused on the next claim
- its gates fall: a dropped part goes quiet
- a knob's target, once when it changes: its Faust slider glides
- a slot computes in its own instance once a block; resting (4 s after its last note) it costs nothing and is cleared for a clean restart
- the ride: the part's loudness held over 21 ms windows, read against the kick's every 0.17 s; each step reads its loudest 21 ms, and skips steps more than 10 dB under the part's recent peak (falling 0.5 dB a step), so the gaps between notes and a riser's quiet start never pull it up; it moves a tenth of the gap, at most 0.75 dB a step,
- only outside a 2 dB band (a swell stays a swell), and comes down fast, up to 3 dB a step, once it is more than 6 dB hot, only while it sounds and the kick has played in the last 2 s; a part with no role keeps its gain
- a part whose state blew up (NaN) used to read "running" at -99 dB forever: now the instance clears and says so
- lightest loss first; bass and drums never shed
- mrmustard 11-25: a replaced rack lets go of its one instance
- returning false lets the browser collect this processor and its one instance
- the tab remembers how many it had to rest, so a restarted rack starts there
- savi 11-26 (mrmustard: "more lenient on slower devices"): a touch device keeps two melodic parts awake, bass and drums always
- savi 11-26: way over budget rests three a second, no 3 s wait
- savi 11-26 (mrmustard "the driving of notes and beats must sit in faust"): the Faust clock (studio/inst/seq.py) decides
- every drum hit on its own sample counter. Here only the score goes in: each window's origin as a sample on that counter,
- its 16th in samples, its table bank, and each lane's steps (0 rest, velocity, +2 dub throw) through the lane's two inputs.
- the room clock moved: follow it past 3 ms, never chase a sample
- savi 11-27: the hit's dice are Faust's; JS hands only the track's dials
- the kick never wanders off the sub
- a held step: the Faust ring stays quiet here
- the lane's sound: its main take, set once, then Faust plays it
- a new sound: the lane records afresh
- a drum sleeps once its own take is 60 dB down: from its decay knobs where the model is known (snare, hat), else its measured length
- savi 11-27: each drum's room send is its Faust outs 3/4 (decided per hit in Faust: a ghost breathes in by q_ga); JS only sums the bus
- drums: an index pointer instead of shift() over the score queue
- the kit's JS scheduler stands down: the Faust clock decides every hit
- savi 11-26 (mrmustard "the driving of notes ... must sit in faust"): the part's notes are decided by the Faust clock
- (studio/inst/seq.py qmelK). Here the score goes in through the first input pair; the wake gate stays (knob glides are Faust sliders).
- no room clock yet: wait, never guess the origin
- a loop that began long ago: the same phase, one loop back, so the clock's numbers stay small
- follow the room clock past 3 ms
- a part's release tail: 1.6 s after its last note it sleeps
- savi 11-27: a knob's target goes to its Faust slider once when it changes; Faust glides it (no JS ramp)
- resting keeps its score: the Faust clock just pauses with it'),
- mrmustard 11-28 "any math that does the same thing and is cheaper": times 20k sin calls through Math and through the rack's
- wasm math (studio/fastmath) on this browser, once; the worklet links the faster (V8 ~3x per call, JavaScriptCore keeps Math)
- the ONE compiled module, shared by every rack in this tab
- mrmustard 11-25 "we dont hear the new music yet": a rebuilt rack keeps its tab's AudioContext, so the worklet is keyed by its own hash: new code registers fresh, no reload
- mrmustard 11-25 "we must fix our setup so we stop hearing old racks and music": every rack registers its shutdown here,
- and a new one shuts all older ones in this tab before it starts, so only the newest rack ever plays or holds memory
- mrmustard 11-25 "musics dead": the rack can report loud while nothing reaches the speakers, or hang loading with no node: an ear on the rack's own output catches both
- a load that failed (a freed rack's memory is collected a moment later): try again in 4 s, up to 6 times
- mrmustard 11-25 "do your own resets instead of asking for page reloads, make it automatic if things die": the WATCHDOG.
- every 2 s on every tab: a suspended AudioContext is resumed; a rack that errored, stopped reporting (8 s), stopped
- hitting drums it has (20 s) or went fully silent while it should play (20 s) tears its worklet down and starts a fresh
- one on the same compiled module, at most once per 15 s; restarts and the last reason show in the readout
- the drums are parts of RACK below\n') + '\nconst RACK = ' + json.dumps(RACKWASM) + ';\nconst VOICES = ' + json.dumps(voices) + ';\nconst TEST = "f1 . f1 .";\nconst PROC_NAME = "coral-rack-' + __import__('hashlib').sha1((kproc + vproc + rack + RACKWASM['wasm'][:64] + json.dumps(voices, sort_keys=True)).encode()).hexdigest()[:10] + '";\nconst PROC = `\n'

### studio/inst/kit.py
- kick, snare and hat hits are generated by Faust synths in a DawDreamer RenderEngine (DD_SYNTH); every other
- velocity: gain = vel ** vel_curve; ghosts (vel < 0.7) are also low-passed and shortened -> softer AND darker;
- the space is one Faust program generated from the params (only the stages in use), automated per sample:
- 2)
- 2)
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- exp(0-t/T) as a one-pole: the exp runs at control rate (faustdoc: optimizing)
- mrmustard 11-28: shorter, drier: wires ring about half as long
- savi 11-27 (mrmustard): ~19% shared by both ears; 40% overshot to -2.8/-3.1 dB side, this aims at the ~-1.3 reference
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- exp(0-t/T) as a one-pole: the exp runs at control rate (faustdoc: optimizing)
- savi 11-27 (mrmustard): ~19% shared by both ears; 40% overshot to -2.8/-3.1 dB side, this aims at the ~-1.3 reference
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- savi 11-27 (mrmustard): ~19% shared by both ears; 40% overshot to -2.8/-3.1 dB side, this aims at the ~-1.3 reference
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- exp(0-t/T) as a one-pole: the exp runs at control rate (faustdoc: optimizing)
- brief 11-26 3-stage hit: click 0-6 ms, body 6-45 ms, then this chamber air 45-130 ms
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- exp(0-t/T) as a one-pole: the exp runs at control rate (faustdoc: optimizing)
- savi 11-27 (mrmustard): ~19% shared by both ears; 40% overshot to -2.8/-3.1 dB side, this aims at the ~-1.3 reference
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- savi 11-27 (mrmustard): ~50% shared grains (19% left it 0.5 dB wide): track three's shaker-only intro/break read +0.1 dB side above 5 kHz
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- exp(0-t/T) as a one-pole: the exp runs at control rate (faustdoc: optimizing)
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes

### studio/inst/uni_next.py
- compile both binaries, print input count and size
- osc1_wave / osc2_wave index
- filter_mode index
- every live input with its neutral default (what an unset knob plays)
- THE FEATURE PACK (mrmustard's savi: studio/inst/uni_blocks.lib + .py). Faust computes every branch, so "off" still
- costs cpu inside one binary: a part only runs the heavier binary when its patch names a block. tier 0 core,
- 1 core + blocks (wavetable, sync, phase distortion, folder, ring/am, freq shift, comb, modal, formant bank, morph
- and dual-peak filters, acid ladder, distortion flavours, xlfos, chaos, step lane, env2/3, 8-slot mod matrix,
- flanger, chorus, phaser, dub delay, space, greyhole), 2 = tier 1 + the physical-model voices (pluck, e-guitar,
- brass, flute, bowed). Switching tier is the only time a patch reloads a binary.
- '32bars', '1/16': phrase-long or synced mod
- savi 11-29 (mrmustard: "make the voices it sheds cheaper, uni2_a first"): parabolic sine for the slow mod sines, Pade tanh in the voice's saturators; -37 dB from exact, 21% cheaper
- the post fx sit after every lane is summed, so only the free-running sources reach them (xlfo1-3, chaos, steps);
- a note-bound source (env, vel, key, lfo1/2 per lane) reads 0 here
- savi 12-06 (mrmustard: "optimise the math"): osc2 and its fm envelope run only while osc2 is in the mix; a lead with osc2_mix 0 paid a whole fm operator per voice for silence
- savi 12-06 (mrmustard: "optimise the math"): the svf modes and the formant bank run one trig-free TPT state-variable core;
- tan comes from its [3/2] Pade (0.2% to 0.4 SR), so no tan or division chain runs per sample per filter
- savi 12-06 (mrmustard: "optimise the math"): mid/side. L and R differ only by the unison spread, so the full chain runs once on the mid;
- the side runs the filter alone, at the drive's small-signal gain, and only while unison is on: a voice without unison pays one chain, not two
- savi 12-06 (merkaba.yml "smeared bass mids"): only the band above the split is smeared by an allpass disperser and mixed back low; the band under it stays clean
- wet 0 adds exact silence
- savi 11-27 (mrmustard "fix the relative volumes of everything"): the slow leveller. c_lv = this voice's target RMS (0 = off);
- a 4 s power follower, held while the voice is silent so a rest never pumps it up, eased over 3 s, clamped to +-12 dB

## Comments moved out of code (sync 6189c83 -> 0ac0596)
Comment prose from the upstream files this sync brought in, verbatim. Check a note against the code before relying on it.

### scripts/live/gen/index.js (from scripts/live/gen/index.js)
- savi 12-06 (grouch.yml "dub siren whoop"): a folded sine swept up, megaphone high-pass, a short tempo echo
- Shepard riser: three sines an octave apart climb in Faust, the top one fading as a new one enters at the bottom; held the whole break
- grouch.yml adapt: sweep 12+12*energy semis, echo beat/8, take by energy, wider room in the break
- a ghost drag before 2 or 4, a 16th fill on every 4th bar's last beat, a crescendo roll on every 8th, and the break ends on a two-bar snare roll into the drop
- a fill only on a 32-bar phrase's last bar, a roll only on a 64-bar one, no drags or ghosts (~97% straight)
- mrmustard 11-28 "95% of the tracks must center around their snare build": a break into the peak always carries the snare build, even when its kit dealt no snare lane
- savi 12-06 (grouch.yml "dub delay accelerating into a pad"): over a groove or peak's last two bars the hook's echo time falls to a quarter and its feedback and send climb, so the throw speeds up and smears into a wash; deeper with energy
- savi 12-06 (lanmower's savi: the answer lead reached the mix in 5 of 61 sections): when arranging drops the answer but keeps the hook, the answer's bars play through the hook's own voice in the bars the hook rests, so the two still trade at no extra voice
- mrmustard 11-28 "groove is really naive": 64 identical bars. AB-AC phrase memory on the drums in groove and peak:
- bar 2 of each 4 answers on the hat, bar 4 turns over with a hat pickup and a ghost snare, every 8th an open hat lift;
- which steps move is dealt per track seed, so tracks differ
- mrmustard 11-28 "we got no snare, that should be rarer than 5% of the time": a lock, groove or peak that came out of
- every pass above with no snare hit gets the straight backbeat (2 and 4) back on every bar
- savi 12-06 (grouch.yml "plain sine ... ending in a triplet run of six notes against the 4/4"): the rack plays this part on a 6-per-beat grid
- savi 12-06 (mrmustard: lift the lead into the mids): a mood with melody.lead_rest lets its lead rest a phrase at a time at that share of the others' odds and never counts toward max_together
- savi 12-06 (mrmustard: call and response as deep as the artists'): a borrowed answer bar is the hook voice in another colour: its filter opens and its resonance drops for that bar, by how talkative the mood is; no extra voice

### scripts/live/gen/plan.js (from scripts/live/gen/plan.js)
- savi 12-06 (mrmustard: arrangement per mood, adaptive): each mood leans its track shapes by its own character: a holding mood burns slow and deep, a mutating one peaks late or never breaks, a sparse one goes ascetic
- savi 12-06 (mrmustard: lift grouch's and nervasystem's leads into 500 Hz-2 kHz): a mood's [low, high] band fits whatever palette voice its lead drew, the voice kept, its filters moved
- savi 12-06 (mrmustard: every track 210–290 bars): an arc with no length of its own still lands inside it

### scripts/live/kit.program.js (from scripts/live/kit.program.js)
- THE LIVE KIT: every drum of the playing song, synthesized IN THE PAGE by the studio's own DawDreamer Faust hit
- synths (studio/inst/kit.py DD_SYNTH), compiled to wasm by studio/live.py. No render, no mp3: the hits are made here.
- audio: { kind: "program", script: "scripts/live/kit.program.js", params: { song, bpm, swing, A, B }, gain, bus: "Music", spatial: false }
- A, B   two windows of the song: { origin (room ms of its bar 0), bars, tracks: { id: ["X . x . ...", ...one string per bar] } }
- the director (scripts/live/band.js) sends the section playing now (A) and the next one (B), so a boundary never waits on it
- each track id plays HITS["<song>/<id>"][token]: the exact slider values DawDreamer gets, and the gain that lands its peak
- readout(): { state, hits, rms, peak, voices, err }
- <generated by studio/live.py, do not hand-edit>
- hits travel in params from live-band.yml (band.js): a song edit never reloads this program
- </generated>
- tokens: X accent, x hit, o soft, g ghost (plays the o hit on a fixed ~55% of its steps), D / d dub throw (the X / x hit, sent whole into the dub delay)
- the bed: wind in the trees, a far rain hiss, crickets and the odd drip, all above 300 Hz, ducked by every kick.
- p.bed is its level (0 = off, ~0.05 a whisper under the groove); live DSP, nothing recorded
- wind: band of noise
- rain: thin high hiss
- crickets: 4.6 kHz chirps in pulse trains, one left of centre, one right
- a drip: a falling sine blip, now and then
- 300 Hz high-pass
- prewarm: every track of this window gets its wasm instance now, in the message handler, never mid-render
- savi 11-24: a voice the current windows don't name is dropped: the kit ran every voice ever loaded (two songs' worth), each a live wasm
- instance every block, and too much dsp makes the browser drop ALL sound
- one wasm instance per track: its own tail, its own sliders
- fx.p: where the track sits (-1 left .. 1 right), fx.pan: how far each hit wanders from it. kick stays dead centre
- fx.root (Hz): the kick's tail sits on the song's root
- mrmustard 11-25: ONE velocity per hit (the take's own v, jittered by the track's humanize) re-voices the hit live:
- softer = darker, shorter, a touch flat, less click; v 1 (an accent) plays exactly as rendered
- the velocity pitch bend (up to 30 cents flat) now runs in each drum's Faust
- mrmustard 11-25: sample-start offset: a soft hit starts up to 8 ms into its own envelopes, past the crack
- the one-pole after the hit: as dark as the hit is soft
- mrmustard 11-25: plain constant-power pan, no sqrt(2)
- savi 11-26 (brief §3 sub-groove friction): a ghost (soft hit) breathes into the room by fx.ga, the full hits stay dry
- a throw token sends this one hit fully into the dub delay
- savi's pick: the referenced artists' kicks are clean and round: no drive on any kick
- mrmustard 11-25 "the faust machinery can bake elements like drums": a hit's first play runs the faust model and records it;
- every later strike of the same take at the same velocity plays the recording, its model switched off (-es 1 skips it)
- a capture cut short by the next hit is not kept
- fx.hp (Hz): this track's own 12 dB/oct high-pass (mrmustard 11-25: percussion cut below 120 Hz); the kick never gets one
- compute count samples into L/R at from; gate falls after the first sample block
- savi 11-25 (mrmustard's tab at 100%): a finished drum switches its model off in the one instance (-es 1 skips it)
- the velocity's one-pole lowpass: softer hits darker
- savi 12-06 (mrmustard: "ride the snare to your -16 dB rule the way the rack already rides the leads"): each 0.34 s the snare's
- loudest 21 ms is read against the kick's, both held with a slow fall since the kick lands once a bar; a window more than 10 dB under the snare's recent peak (a ghost, a tail) is skipped; the snare's gain steps
- down at most 0.75 dB and back up at most 0.2 dB (a ceiling: quick to cut, slow to let go) toward 16 dB under the kick, within +-12 dB, and only on a window where the snare struck
- [offset, id, token]
- g: a ghost that plays on ~55% of its steps, picked by a hash of track + bar origin + step so every page hears the same ones
- fx.sw: this track's own swing (0..0.6); the kick never swings
- fx.nu: a fixed push in ms, minus = ahead of the grid
- savi 11-26 (brief §3 foundation): the kick takes a micro-nudge of at most 4 ms, the sub moves with it
- voices are built in the params handler (prewarm); a hit for a voice not ready yet is skipped, never built here
- rung out: rest until its next hit (savi 11-24)
- one of the track's takes
- the bed breathes with the kick
- a NaN or blow-up never reaches the room or delay
- p.dub: { fb 0..0.95, time in 16ths }: the score rides the dub delay's feedback and time; a time change glides, so it repitches like tape
- the room: a 1.8 s plate, built here from decaying noise (no file)
- mrmustard 11-25: the return at 280 / 4500
- the dub delay: dotted-8th-ish 3/16 at the song's tempo, darkening repeats, ping-pong split
- mrmustard 11-25: returns at 280 Hz hp / 4.5 kHz lp
- the drum bus: gentle tape saturation into a fast-attack, medium-release glue compressor (1-2 dB on the peaks)

### studio/inst/kit.py (from studio/inst/kit.py)
- kick, snare and hat hits are generated by Faust synths in a DawDreamer RenderEngine (DD_SYNTH); every other
- velocity: gain = vel ** vel_curve; ghosts (vel < 0.7) are also low-passed and shortened -> softer AND darker;
- the space is one Faust program generated from the params (only the stages in use), automated per sample:
- 2)
- 2)
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- exp(0-t/T) as a one-pole: the exp runs at control rate (faustdoc: optimizing)
- mrmustard 11-28: shorter, drier: wires ring about half as long
- savi 11-27 (mrmustard): ~19% shared by both ears; 40% overshot to -2.8/-3.1 dB side, this aims at the ~-1.3 reference
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- exp(0-t/T) as a one-pole: the exp runs at control rate (faustdoc: optimizing)
- savi 12-06 (mrmustard "make the hats cheaper"): one filter bank for the middle, the ears split by one cheap high-passed side;   // savi 11-27 (mrmustard): ~19% shared by both ears; 40% overshot to -2.8/-3.1 dB side, this aims at the ~-1.3 reference
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- savi 11-27 (mrmustard): ~19% shared by both ears; 40% overshot to -2.8/-3.1 dB side, this aims at the ~-1.3 reference
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- exp(0-t/T) as a one-pole: the exp runs at control rate (faustdoc: optimizing)
- brief 11-26 3-stage hit: click 0-6 ms, body 6-45 ms, then this chamber air 45-130 ms
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- exp(0-t/T) as a one-pole: the exp runs at control rate (faustdoc: optimizing)
- savi 12-06 (mrmustard "make the hats cheaper"): one filter bank for the middle, the ears split by one cheap high-passed side;   // savi 11-27 (mrmustard): ~19% shared by both ears; 40% overshot to -2.8/-3.1 dB side, this aims at the ~-1.3 reference
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- savi 11-27 (mrmustard): ~50% shared grains (19% left it 0.5 dB wide): track three's shaker-only intro/break read +0.1 dB side above 5 kHz
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- exp(0-t/T) as a one-pole: the exp runs at control rate (faustdoc: optimizing)
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes

### studio/inst/uni_next.py (from studio/inst/uni_next.py)
- compile both binaries, print input count and size
- osc1_wave / osc2_wave index
- filter_mode index
- every live input with its neutral default (what an unset knob plays)
- THE FEATURE PACK (mrmustard's savi: studio/inst/uni_blocks.lib + .py). Faust computes every branch, so "off" still
- costs cpu inside one binary: a part only runs the heavier binary when its patch names a block. tier 0 core,
- 1 core + blocks (wavetable, sync, phase distortion, folder, ring/am, freq shift, comb, modal, formant bank, morph
- and dual-peak filters, acid ladder, distortion flavours, xlfos, chaos, step lane, env2/3, 8-slot mod matrix,
- flanger, chorus, phaser, dub delay, space, greyhole), 2 = tier 1 + the physical-model voices (pluck, e-guitar,
- brass, flute, bowed). Switching tier is the only time a patch reloads a binary.
- '32bars', '1/16': phrase-long or synced mod
- savi 11-29 (mrmustard: "make the voices it sheds cheaper, uni2_a first"): parabolic sine for the slow mod sines, Pade tanh in the voice's saturators; -37 dB from exact, 21% cheaper
- savi 12-06 (mrmustard: "cut that slot's math"): every pow(2, x) ran Math.pow per sample (pitch, cutoff, detune); a 2^frac polynomial times an integer shift runs instead (0.0002 cents)
- savi 12-06 (mrmustard: "cut that slot's math, every part kept"): the fm operator and its feedback ran two Math.sin calls per sample; a corrected parabola (0.1% from exact) runs instead
- the post fx sit after every lane is summed, so only the free-running sources reach them (xlfo1-3, chaos, steps);
- a note-bound source (env, vel, key, lfo1/2 per lane) reads 0 here
- savi 12-06 (mrmustard: "optimise the math"): osc2 and its fm envelope run only while osc2 is in the mix; a lead with osc2_mix 0 paid a whole fm operator per voice for silence
- savi 12-06 (mrmustard: "optimise the math"): the svf modes and the formant bank run one trig-free TPT state-variable core;
- tan comes from its [3/2] Pade (0.2% to 0.4 SR), so no tan or division chain runs per sample per filter
- savi 12-06 (mrmustard: "optimise the math"): mid/side. L and R differ only by the unison spread, so the full chain runs once on the mid;
- the side runs the filter alone, at the drive's small-signal gain, and only while unison is on: a voice without unison pays one chain, not two
- savi 12-06 (mrmustard: optimise the math): a flat shelf runs no biquad
- savi 12-06 (merkaba.yml "smeared bass mids"): only the band above the split is smeared by an allpass disperser and mixed back low; the band under it stays clean
- wet 0 adds exact silence
- savi 11-27 (mrmustard "fix the relative volumes of everything"): the slow leveller. c_lv = this voice's target RMS (0 = off);
- a 4 s power follower, held while the voice is silent so a rest never pumps it up, eased over 3 s, clamped to +-12 dB

### studio/offline/specband.mjs (from studio/offline/specband.mjs)
- studio/offline/specband.mjs IDX BAR0: one section through the rack in memory, band shares + width + crest (no file written)
- shares over the six disjoint display bands 20-60,60-150,...; plus 41-55 sub share and 2-16k share

### studio/rack.py (from studio/rack.py)
- --- the kit module: Kit as a plain class driven by the rack
- lanmower 11-24 "most sounds inaudible": every dropped-and-rebuilt wasm instance reserved fresh memory until the worklet hit
- "WebAssembly.instantiate(): Out of memory" (bass and sweep on their page). The rack keeps instances: the kit never drops a track voice
- mrmustard 11-25 "as few wasm instances as you can, ideally one": the kit's tracks are parts of the rack's ONE instance (Host)
- a track is a part of the ONE instance\n' + kproc[_b:]
- the ONE instance computes every part; the Faust clock places every hit\n' + kproc[_b:]
- [offset, id, token]', '    const due = this.due ??= []; due.length = 0;   // [offset, id, token]'),
- the Faust chain\'s knobs, once per hit'),
- the velocity\'s one-pole lowpass: softer hits darker\n', '')):
- savi 11-27 (mrmustard "no hit is worked out in JS"): the lane's setup strike rolls no dice and pans nothing: Faust's lane does both per hit
- rational tanh: no exp per sample
- --- the voice module: preview's Voice as a plain class (studio/synth_host.py's transform)
- 11-26: the rack's two voice/kit banks (live-band.yml hits, studio/voices.json); setlist.yml is gone
- mrmustard 11-25 "combine the rack's Faust parts into one wasm instance": every drum track and every melodic voice of the set
- compiles into ONE Faust program (each in its own environment and hgroup), so the page makes ONE wasm instance and ONE memory
- [key, kind, model/voice, code, nin, lanes, curved]
- savi 11-27 (mrmustard "we dont want parts in js"): a curved knob is a smoothed slider, no longer an input JS ramps sample by sample.
- JS writes the target once when it changes; Faust glides it with a one-pole whose time constant is the old ramp (128 samples),
- so its first step is the old linear ramp's slope and it never jumps further than the old ramp did
- mrmustard 11-25 "leave as much room for the synth": dawdreamer timed each voice's own reverb at up to 72% of it (sweep 1.38 -> 0.38 % of a core);
- every voice now sends into ONE shared reverb (a convolver on the rack's 5th output), its own wet level the send
- the knobs are sliders now: only the lanes' notes come in
- every knob a live input; scripts/lib/data/patchbay.json says which part plays which slot
- mrmustard 11-26 "all the music code, including the driving of notes and beats, must sit in faust so there's no sync loss":
- every drum part is driven by studio/inst/seq.py's sample clock; its two inputs carry only the score (table index, value)
- keeps the one clock counting when every drum sleeps\n'
- savi 11-27: each hit pan, rolled in the lane, constant power\nqrs(v) = select2((v < 0.6) & (qga > 0), qroom, max(qroom, qga)) with { qroom = nentry("q_room", 0, 0, 1, 0.0001); qga = nentry("q_ga", 0, 0, 1, 0.0001); };   // savi 11-27: the drum own room send: a ghost (soft hit) breathes in by q_ga, full hits by q_room\nqsend(v) = _, _ <: _, _, *(qrs(v)), *(qrs(v));\nqf(QV, g, v, age, pn) = QV(g, v) : kchainv(v) : par(c, 2, *(qamp(v, age))) : qpan(pn) : qsend(v);\nqfm(QV, g, v, age, pn) = QV(g, v) : (_, !) : kdrv : kbody : kair : klpv(v) : khpf : *(qamp(v, age)) <: qpan(pn) : qsend(v);   // savi 12-06: a drum whose synth ends <: _,_ is mono, so its chain runs once\n'
- savi 11-27: a drum part's outs: dry L/R, then its own room send L/R
- 4, _e['meta']['size']))
- 4, _e['meta']['size'], sorted(_ui.get(0, {}))))
- 4, 'B')
- mrmustard 11-28 "if there's any math that does the same thing and is cheaper, use it": Faust's wasm calls sin/cos/tan/
- tanh/exp/log/log10/pow as JS imports, ~148 calls a sample. studio/fastmath/build.mjs is the same functions as wasm,
- bit-identical in f32 on 300k inputs each; a 20k-call probe at start links whichever this browser runs faster
- (V8: wasm ~3x faster per call, rack -22% in chrome; JavaScriptCore: Math stays).
- the page's probe (setup: fmProbe) decides; the worklet has no clock fine enough to time it here
- ONE wasm instance: every drum track and melodic voice of the set lives in it (studio/rack.py)
- a claimed universal slot: its own instance and memory, dropped with the part
- savi 12-06 (mrmustard: "some elements are naively boosted and dimmed"): the kick's loudness, held, is the mix's reference; each part rides toward its role's level against it
- a melodic part: preview's Voice, its notes written into the ONE instance's inputs
- back to the pool, reused on the next claim
- its gates fall: a dropped part goes quiet
- a knob's target, once when it changes: its Faust slider glides
- a slot computes in its own instance once a block; resting (4 s after its last note) it costs nothing and is cleared for a clean restart
- the ride: the part's loudness held over 21 ms windows, read against the kick's every 0.17 s; each step reads its loudest 21 ms, and skips steps more than 10 dB under the part's recent peak (falling 0.5 dB a step), so the gaps between notes and a riser's quiet start never pull it up; it moves a tenth of the gap, at most 0.75 dB a step,
- only outside a 2 dB band (a swell stays a swell), and comes down fast, up to 3 dB a step, once it is more than 6 dB hot, only while it sounds and the kick has played in the last 2 s; a part with no role keeps its gain
- a part whose state blew up (NaN) used to read "running" at -99 dB forever: now the instance clears and says so
- lightest loss first; bass and drums never shed
- mrmustard 11-25: a replaced rack lets go of its one instance
- returning false lets the browser collect this processor and its one instance
- the tab remembers how many it had to rest, so a restarted rack starts there
- savi 11-26 (mrmustard: "more lenient on slower devices"): a touch device keeps two melodic parts awake, bass and drums always
- savi 11-26: way over budget rests three a second, no 3 s wait
- savi 11-26 (mrmustard "the driving of notes and beats must sit in faust"): the Faust clock (studio/inst/seq.py) decides
- every drum hit on its own sample counter. Here only the score goes in: each window's origin as a sample on that counter,
- its 16th in samples, its table bank, and each lane's steps (0 rest, velocity, +2 dub throw) through the lane's two inputs.
- the room clock moved: follow it past 3 ms, never chase a sample
- savi 11-27: the hit's dice are Faust's; JS hands only the track's dials
- the kick never wanders off the sub
- a held step: the Faust ring stays quiet here
- the lane's sound: its main take, set once, then Faust plays it
- a new sound: the lane records afresh
- a drum sleeps once its own take is 60 dB down: from its decay knobs where the model is known (snare, hat), else its measured length
- savi 11-27: each drum's room send is its Faust outs 3/4 (decided per hit in Faust: a ghost breathes in by q_ga); JS only sums the bus
- drums: an index pointer instead of shift() over the score queue
- the kit's JS scheduler stands down: the Faust clock decides every hit
- savi 11-26 (mrmustard "the driving of notes ... must sit in faust"): the part's notes are decided by the Faust clock
- (studio/inst/seq.py qmelK). Here the score goes in through the first input pair; the wake gate stays (knob glides are Faust sliders).
- no room clock yet: wait, never guess the origin
- savi 12-06 (grouch.yml: a triplet run of six against the 4/4): grid = steps per beat, 4 sixteenths, 6 sixteenth-triplets
- a loop that began long ago: the same phase, one loop back, so the clock's numbers stay small
- follow the room clock past 3 ms
- a part's release tail: 1.6 s after its last note it sleeps
- savi 11-27: a knob's target goes to its Faust slider once when it changes; Faust glides it (no JS ramp)
- resting keeps its score: the Faust clock just pauses with it'),
- mrmustard 11-28 "any math that does the same thing and is cheaper": times 20k sin calls through Math and through the rack's
- wasm math (studio/fastmath) on this browser, once; the worklet links the faster (V8 ~3x per call, JavaScriptCore keeps Math)
- the ONE compiled module, shared by every rack in this tab
- mrmustard 11-25 "we dont hear the new music yet": a rebuilt rack keeps its tab's AudioContext, so the worklet is keyed by its own hash: new code registers fresh, no reload
- mrmustard 11-25 "we must fix our setup so we stop hearing old racks and music": every rack registers its shutdown here,
- and a new one shuts all older ones in this tab before it starts, so only the newest rack ever plays or holds memory
- mrmustard 11-25 "musics dead": the rack can report loud while nothing reaches the speakers, or hang loading with no node: an ear on the rack's own output catches both
- a load that failed (a freed rack's memory is collected a moment later): try again in 4 s, up to 6 times
- mrmustard 11-25 "do your own resets instead of asking for page reloads, make it automatic if things die": the WATCHDOG.
- every 2 s on every tab: a suspended AudioContext is resumed; a rack that errored, stopped reporting (8 s), stopped
- hitting drums it has (20 s) or went fully silent while it should play (20 s) tears its worklet down and starts a fresh
- one on the same compiled module, at most once per 15 s; restarts and the last reason show in the readout
- the drums are parts of RACK below\n') + '\nconst RACK = ' + json.dumps(RACKWASM) + ';\nconst VOICES = ' + json.dumps(voices) + ';\nconst TEST = "f1 . f1 .";\nconst PROC_NAME = "coral-rack-' + __import__('hashlib').sha1((kproc + vproc + rack + RACKWASM['wasm'][:64] + json.dumps(voices, sort_keys=True)).encode()).hexdigest()[:10] + '";\nconst PROC = `\n'

### scripts/live/director.js (from scripts/live/gen-band.js)
- the generator loads after arrival, only on the machine that runs the band: off the join set
- savi 12-06 (mrmustard: adaptivity, not hard-coding): hat and snare trims are fitted planes over the track's own axes [1, weather, pulse, lowend, density]; centred at 0.5 for hats, raw for the snare
- savi 12-06 (grouch.yml warped delay hits): bus echo time bends per hit, depth from energy
- savi 12-06 (mrmustard): clean, plucked basses: no tape, drive or squelch, a fast attack and a short body
- savi 12-06: a send below -36 dB is unheard but still runs its whole effect: 3208's lead ran a full reverb at 1% wet
- savi 12-06: the call and answer step through their palettes like the bass
- savi 12-06: one part per voice, the sub first, then the cheapest free song voice, a uni slot last: a beatbox call, a lite bass and the sub all asked for bass_song13 and the rack stalled at 493%
- savi 12-06: the smear costs ~1.2 points on 3208 (30.74 to 31.99 median); it plays when the bass has the rack to itself
- savi 12-06 (mrmustard: cut the cost where the palette bass and lead play together): two uni voices share the rack, so the lead's space comes from its echo, not a full reverb

## Comments moved out of code (sync 6a656e4 -> 6189c83)
Comment prose from the upstream files this sync brought in, verbatim. Check a note against the code before relying on it.

### scripts/live/gen/arrange.js (from scripts/live/gen/arrange.js)
- savi 12-06 (lanmower's savi, merkaba study): the steps every bass lane leaves empty, per bar, so hand drums and off-grid rolls sit where no bass transient marks the 16ths
- savi 12-06: the lead survives the cap wherever the mood says it leads

### scripts/live/gen/bass.js (from scripts/live/gen/bass.js)
- savi 12-06 (grouch zenonesque bass, merkaba five-note bass; studio/refs/grouch.yml, merkaba.yml): the kick-on riff is derived, not written:
- a note on every beat with the kick, a partner after each, every second partner shifted a 16th and accented, 4 + round(3 * energy) notes a bar, a glide into the bar's last
- savi 12-06 (mrmustard: "hard distorted bass squelches, out of genre"): palette envmod tops at 0.85 and reso at 0.07, talk vowels move gently;
- the pluck comes from the fast amp and filter decay, not a screaming resonant sweep
- savi 12-06 (merkaba.yml "smeared bass mids"): the band above root x 2.8 is dispersed and mixed back low, more in the quiet sections; the line under the split stays clean
- savi 12-06 (mrmustard: "the palette bass plays one at a time, it can run through a series of patches"): every 8 bars the one bass voice steps to the next palette member; the break keeps its round seat
- savi 12-06 (mrmustard: "most sounds in this genre repeat out to a sequence like a beat-box ... where it all comes together eventually, and the snare leads it all"):
- one cell per section, repeated every phrase so the sequence is learnt; the first phrase is root and call alone, the answer joins on the second;
- every fourth phrase turns the cell one hit over (the part that isn't repeated); hits on the beat stay with the root under the snare, the palette talks between beats
- savi 12-06 (mrmustard: "repeats out to a sequence ... where it all comes together eventually"): the same seeded bars fill first every time, so each phrase keeps the last one's hits and adds more
- the call and the answer each run through a palette of this style's kinds, one per 8 bars; a kind voiced at another octave is moved there by the voice's transpose, so the written line stays

### scripts/live/gen/index.js (from scripts/live/gen/index.js)
- savi 12-06 (grouch.yml "dub siren whoop"): a folded sine swept up, megaphone high-pass, a short tempo echo
- Shepard riser: three sines an octave apart climb in Faust, the top one fading as a new one enters at the bottom; held the whole break
- grouch.yml adapt: sweep 12+12*energy semis, echo beat/8, take by energy, wider room in the break
- a ghost drag before 2 or 4, a 16th fill on every 4th bar's last beat, a crescendo roll on every 8th, and the break ends on a two-bar snare roll into the drop
- a fill only on a 32-bar phrase's last bar, a roll only on a 64-bar one, no drags or ghosts (~97% straight)
- mrmustard 11-28 "95% of the tracks must center around their snare build": a break into the peak always carries the snare build, even when its kit dealt no snare lane
- savi 12-06 (grouch.yml "dub delay accelerating into a pad"): over a groove or peak's last two bars the hook's echo time falls to a quarter and its feedback and send climb, so the throw speeds up and smears into a wash; deeper with energy
- savi 12-06 (lanmower's savi: the answer lead reached the mix in 5 of 61 sections): when arranging drops the answer but keeps the hook, the answer's bars play through the hook's own voice in the bars the hook rests, so the two still trade at no extra voice
- mrmustard 11-28 "groove is really naive": 64 identical bars. AB-AC phrase memory on the drums in groove and peak:
- bar 2 of each 4 answers on the hat, bar 4 turns over with a hat pickup and a ghost snare, every 8th an open hat lift;
- which steps move is dealt per track seed, so tracks differ
- mrmustard 11-28 "we got no snare, that should be rarer than 5% of the time": a lock, groove or peak that came out of
- every pass above with no snare hit gets the straight backbeat (2 and 4) back on every bar
- savi 12-06 (grouch.yml "plain sine ... ending in a triplet run of six notes against the 4/4"): the rack plays this part on a 6-per-beat grid

### scripts/live/gen/melody.js (from scripts/live/gen/melody.js)
- savi 12-06: dawn and electrypnose lost their lead in low-energy lead sections; the talk turns thin it instead
- the section adds the lead itself where melody did not pick it, so it talks there too
- savi 12-06 (mrmustard: call and response "about 15% as detailed"): the answer always speaks; past its join odds it borrows the hook's voice
- one lead: the answer speaks in the bars the hook leaves open

### scripts/live/gen/plan.js (from scripts/live/gen/plan.js)
- savi 12-06 (mrmustard: every track 210–290 bars): an arc with no length of its own still lands inside it

### scripts/live/kit.program.js (from scripts/live/kit.program.js)
- THE LIVE KIT: every drum of the playing song, synthesized IN THE PAGE by the studio's own DawDreamer Faust hit
- synths (studio/inst/kit.py DD_SYNTH), compiled to wasm by studio/live.py. No render, no mp3: the hits are made here.
- audio: { kind: "program", script: "scripts/live/kit.program.js", params: { song, bpm, swing, A, B }, gain, bus: "Music", spatial: false }
- A, B   two windows of the song: { origin (room ms of its bar 0), bars, tracks: { id: ["X . x . ...", ...one string per bar] } }
- the director (scripts/live/band.js) sends the section playing now (A) and the next one (B), so a boundary never waits on it
- each track id plays HITS["<song>/<id>"][token]: the exact slider values DawDreamer gets, and the gain that lands its peak
- readout(): { state, hits, rms, peak, voices, err }
- <generated by studio/live.py, do not hand-edit>
- hits travel in params from live-band.yml (band.js): a song edit never reloads this program
- </generated>
- tokens: X accent, x hit, o soft, g ghost (plays the o hit on a fixed ~55% of its steps), D / d dub throw (the X / x hit, sent whole into the dub delay)
- the bed: wind in the trees, a far rain hiss, crickets and the odd drip, all above 300 Hz, ducked by every kick.
- p.bed is its level (0 = off, ~0.05 a whisper under the groove); live DSP, nothing recorded
- wind: band of noise
- rain: thin high hiss
- crickets: 4.6 kHz chirps in pulse trains, one left of centre, one right
- a drip: a falling sine blip, now and then
- 300 Hz high-pass
- prewarm: every track of this window gets its wasm instance now, in the message handler, never mid-render
- savi 11-24: a voice the current windows don't name is dropped: the kit ran every voice ever loaded (two songs' worth), each a live wasm
- instance every block, and too much dsp makes the browser drop ALL sound
- one wasm instance per track: its own tail, its own sliders
- fx.p: where the track sits (-1 left .. 1 right), fx.pan: how far each hit wanders from it. kick stays dead centre
- fx.root (Hz): the kick's tail sits on the song's root
- mrmustard 11-25: ONE velocity per hit (the take's own v, jittered by the track's humanize) re-voices the hit live:
- softer = darker, shorter, a touch flat, less click; v 1 (an accent) plays exactly as rendered
- the velocity pitch bend (up to 30 cents flat) now runs in each drum's Faust
- mrmustard 11-25: sample-start offset: a soft hit starts up to 8 ms into its own envelopes, past the crack
- the one-pole after the hit: as dark as the hit is soft
- mrmustard 11-25: plain constant-power pan, no sqrt(2)
- savi 11-26 (brief §3 sub-groove friction): a ghost (soft hit) breathes into the room by fx.ga, the full hits stay dry
- a throw token sends this one hit fully into the dub delay
- savi's pick: the referenced artists' kicks are clean and round: no drive on any kick
- mrmustard 11-25 "the faust machinery can bake elements like drums": a hit's first play runs the faust model and records it;
- every later strike of the same take at the same velocity plays the recording, its model switched off (-es 1 skips it)
- a capture cut short by the next hit is not kept
- fx.hp (Hz): this track's own 12 dB/oct high-pass (mrmustard 11-25: percussion cut below 120 Hz); the kick never gets one
- compute count samples into L/R at from; gate falls after the first sample block
- savi 11-25 (mrmustard's tab at 100%): a finished drum switches its model off in the one instance (-es 1 skips it)
- the velocity's one-pole lowpass: softer hits darker
- savi 12-06 (mrmustard: "ride the snare to your -16 dB rule the way the rack already rides the leads"): each 0.34 s the snare's
- loudest 21 ms is read against the kick's, both held with a slow fall since the kick lands once a bar; a window more than 10 dB under the snare's recent peak (a ghost, a tail) is skipped; the snare's gain steps
- at most 0.75 dB toward 16 dB under the kick, within +-12 dB, and only on a window where the snare struck
- [offset, id, token]
- g: a ghost that plays on ~55% of its steps, picked by a hash of track + bar origin + step so every page hears the same ones
- fx.sw: this track's own swing (0..0.6); the kick never swings
- fx.nu: a fixed push in ms, minus = ahead of the grid
- savi 11-26 (brief §3 foundation): the kick takes a micro-nudge of at most 4 ms, the sub moves with it
- voices are built in the params handler (prewarm); a hit for a voice not ready yet is skipped, never built here
- rung out: rest until its next hit (savi 11-24)
- one of the track's takes
- the bed breathes with the kick
- a NaN or blow-up never reaches the room or delay
- p.dub: { fb 0..0.95, time in 16ths }: the score rides the dub delay's feedback and time; a time change glides, so it repitches like tape
- the room: a 1.8 s plate, built here from decaying noise (no file)
- mrmustard 11-25: the return at 280 / 4500
- the dub delay: dotted-8th-ish 3/16 at the song's tempo, darkening repeats, ping-pong split
- mrmustard 11-25: returns at 280 Hz hp / 4.5 kHz lp
- the drum bus: gentle tape saturation into a fast-attack, medium-release glue compressor (1-2 dB on the peaks)

### studio/rack.py (from studio/rack.py)
- --- the kit module: Kit as a plain class driven by the rack
- lanmower 11-24 "most sounds inaudible": every dropped-and-rebuilt wasm instance reserved fresh memory until the worklet hit
- "WebAssembly.instantiate(): Out of memory" (bass and sweep on their page). The rack keeps instances: the kit never drops a track voice
- mrmustard 11-25 "as few wasm instances as you can, ideally one": the kit's tracks are parts of the rack's ONE instance (Host)
- a track is a part of the ONE instance\n' + kproc[_b:]
- the ONE instance computes every part; the Faust clock places every hit\n' + kproc[_b:]
- [offset, id, token]', '    const due = this.due ??= []; due.length = 0;   // [offset, id, token]'),
- the Faust chain\'s knobs, once per hit'),
- the velocity\'s one-pole lowpass: softer hits darker\n', '')):
- savi 11-27 (mrmustard "no hit is worked out in JS"): the lane's setup strike rolls no dice and pans nothing: Faust's lane does both per hit
- rational tanh: no exp per sample
- --- the voice module: preview's Voice as a plain class (studio/synth_host.py's transform)
- 11-26: the rack's two voice/kit banks (live-band.yml hits, studio/voices.json); setlist.yml is gone
- mrmustard 11-25 "combine the rack's Faust parts into one wasm instance": every drum track and every melodic voice of the set
- compiles into ONE Faust program (each in its own environment and hgroup), so the page makes ONE wasm instance and ONE memory
- [key, kind, model/voice, code, nin, lanes, curved]
- savi 11-27 (mrmustard "we dont want parts in js"): a curved knob is a smoothed slider, no longer an input JS ramps sample by sample.
- JS writes the target once when it changes; Faust glides it with a one-pole whose time constant is the old ramp (128 samples),
- so its first step is the old linear ramp's slope and it never jumps further than the old ramp did
- mrmustard 11-25 "leave as much room for the synth": dawdreamer timed each voice's own reverb at up to 72% of it (sweep 1.38 -> 0.38 % of a core);
- every voice now sends into ONE shared reverb (a convolver on the rack's 5th output), its own wet level the send
- the knobs are sliders now: only the lanes' notes come in
- every knob a live input; scripts/lib/data/patchbay.json says which part plays which slot
- mrmustard 11-26 "all the music code, including the driving of notes and beats, must sit in faust so there's no sync loss":
- every drum part is driven by studio/inst/seq.py's sample clock; its two inputs carry only the score (table index, value)
- keeps the one clock counting when every drum sleeps\n'
- savi 11-27: each hit pan, rolled in the lane, constant power\nqrs(v) = select2((v < 0.6) & (qga > 0), qroom, max(qroom, qga)) with { qroom = nentry("q_room", 0, 0, 1, 0.0001); qga = nentry("q_ga", 0, 0, 1, 0.0001); };   // savi 11-27: the drum own room send: a ghost (soft hit) breathes in by q_ga, full hits by q_room\nqsend(v) = _, _ <: _, _, *(qrs(v)), *(qrs(v));\nqf(QV, g, v, age, pn) = QV(g, v) : kchainv(v) : par(c, 2, *(qamp(v, age))) : qpan(pn) : qsend(v);\nqfm(QV, g, v, age, pn) = QV(g, v) : (_, !) : kdrv : kbody : kair : klpv(v) : khpf : *(qamp(v, age)) <: qpan(pn) : qsend(v);   // savi 12-06: a drum whose synth ends <: _,_ is mono, so its chain runs once\n'
- savi 11-27: a drum part's outs: dry L/R, then its own room send L/R
- 4, _e['meta']['size']))
- 4, _e['meta']['size'], sorted(_ui.get(0, {}))))
- 4, 'B')
- mrmustard 11-28 "if there's any math that does the same thing and is cheaper, use it": Faust's wasm calls sin/cos/tan/
- tanh/exp/log/log10/pow as JS imports, ~148 calls a sample. studio/fastmath/build.mjs is the same functions as wasm,
- bit-identical in f32 on 300k inputs each; a 20k-call probe at start links whichever this browser runs faster
- (V8: wasm ~3x faster per call, rack -22% in chrome; JavaScriptCore: Math stays).
- the page's probe (setup: fmProbe) decides; the worklet has no clock fine enough to time it here
- ONE wasm instance: every drum track and melodic voice of the set lives in it (studio/rack.py)
- a claimed universal slot: its own instance and memory, dropped with the part
- savi 12-06 (mrmustard: "some elements are naively boosted and dimmed"): the kick's loudness, held, is the mix's reference; each part rides toward its role's level against it
- a melodic part: preview's Voice, its notes written into the ONE instance's inputs
- back to the pool, reused on the next claim
- its gates fall: a dropped part goes quiet
- a knob's target, once when it changes: its Faust slider glides
- a slot computes in its own instance once a block; resting (4 s after its last note) it costs nothing and is cleared for a clean restart
- the ride: the part's loudness held over 21 ms windows, read against the kick's every 0.17 s; each step reads its loudest 21 ms, and skips steps more than 10 dB under the part's recent peak (falling 0.5 dB a step), so the gaps between notes and a riser's quiet start never pull it up; it moves a tenth of the gap, at most 0.75 dB a step,
- only outside a 2 dB band (a swell stays a swell), and comes down fast, up to 3 dB a step, once it is more than 6 dB hot, only while it sounds and the kick has played in the last 2 s; a part with no role keeps its gain
- a part whose state blew up (NaN) used to read "running" at -99 dB forever: now the instance clears and says so
- lightest loss first; bass and drums never shed
- mrmustard 11-25: a replaced rack lets go of its one instance
- returning false lets the browser collect this processor and its one instance
- the tab remembers how many it had to rest, so a restarted rack starts there
- savi 11-26 (mrmustard: "more lenient on slower devices"): a touch device keeps two melodic parts awake, bass and drums always
- savi 11-26: way over budget rests three a second, no 3 s wait
- savi 11-26 (mrmustard "the driving of notes and beats must sit in faust"): the Faust clock (studio/inst/seq.py) decides
- every drum hit on its own sample counter. Here only the score goes in: each window's origin as a sample on that counter,
- its 16th in samples, its table bank, and each lane's steps (0 rest, velocity, +2 dub throw) through the lane's two inputs.
- the room clock moved: follow it past 3 ms, never chase a sample
- savi 11-27: the hit's dice are Faust's; JS hands only the track's dials
- the kick never wanders off the sub
- a held step: the Faust ring stays quiet here
- the lane's sound: its main take, set once, then Faust plays it
- a new sound: the lane records afresh
- a drum sleeps once its own take is 60 dB down: from its decay knobs where the model is known (snare, hat), else its measured length
- savi 11-27: each drum's room send is its Faust outs 3/4 (decided per hit in Faust: a ghost breathes in by q_ga); JS only sums the bus
- drums: an index pointer instead of shift() over the score queue
- the kit's JS scheduler stands down: the Faust clock decides every hit
- savi 11-26 (mrmustard "the driving of notes ... must sit in faust"): the part's notes are decided by the Faust clock
- (studio/inst/seq.py qmelK). Here the score goes in through the first input pair; the wake gate stays (knob glides are Faust sliders).
- no room clock yet: wait, never guess the origin
- savi 12-06 (grouch.yml: a triplet run of six against the 4/4): grid = steps per beat, 4 sixteenths, 6 sixteenth-triplets
- a loop that began long ago: the same phase, one loop back, so the clock's numbers stay small
- follow the room clock past 3 ms
- a part's release tail: 1.6 s after its last note it sleeps
- savi 11-27: a knob's target goes to its Faust slider once when it changes; Faust glides it (no JS ramp)
- resting keeps its score: the Faust clock just pauses with it'),
- mrmustard 11-28 "any math that does the same thing and is cheaper": times 20k sin calls through Math and through the rack's
- wasm math (studio/fastmath) on this browser, once; the worklet links the faster (V8 ~3x per call, JavaScriptCore keeps Math)
- the ONE compiled module, shared by every rack in this tab
- mrmustard 11-25 "we dont hear the new music yet": a rebuilt rack keeps its tab's AudioContext, so the worklet is keyed by its own hash: new code registers fresh, no reload
- mrmustard 11-25 "we must fix our setup so we stop hearing old racks and music": every rack registers its shutdown here,
- and a new one shuts all older ones in this tab before it starts, so only the newest rack ever plays or holds memory
- mrmustard 11-25 "musics dead": the rack can report loud while nothing reaches the speakers, or hang loading with no node: an ear on the rack's own output catches both
- a load that failed (a freed rack's memory is collected a moment later): try again in 4 s, up to 6 times
- mrmustard 11-25 "do your own resets instead of asking for page reloads, make it automatic if things die": the WATCHDOG.
- every 2 s on every tab: a suspended AudioContext is resumed; a rack that errored, stopped reporting (8 s), stopped
- hitting drums it has (20 s) or went fully silent while it should play (20 s) tears its worklet down and starts a fresh
- one on the same compiled module, at most once per 15 s; restarts and the last reason show in the readout
- the drums are parts of RACK below\n') + '\nconst RACK = ' + json.dumps(RACKWASM) + ';\nconst VOICES = ' + json.dumps(voices) + ';\nconst TEST = "f1 . f1 .";\nconst PROC_NAME = "coral-rack-' + __import__('hashlib').sha1((kproc + vproc + rack + RACKWASM['wasm'][:64] + json.dumps(voices, sort_keys=True)).encode()).hexdigest()[:10] + '";\nconst PROC = `\n'

### studio/inst/uni_next.py (from studio/inst/uni_next.py)
- compile both binaries, print input count and size
- osc1_wave / osc2_wave index
- filter_mode index
- every live input with its neutral default (what an unset knob plays)
- THE FEATURE PACK (mrmustard's savi: studio/inst/uni_blocks.lib + .py). Faust computes every branch, so "off" still
- costs cpu inside one binary: a part only runs the heavier binary when its patch names a block. tier 0 core,
- 1 core + blocks (wavetable, sync, phase distortion, folder, ring/am, freq shift, comb, modal, formant bank, morph
- and dual-peak filters, acid ladder, distortion flavours, xlfos, chaos, step lane, env2/3, 8-slot mod matrix,
- flanger, chorus, phaser, dub delay, space, greyhole), 2 = tier 1 + the physical-model voices (pluck, e-guitar,
- brass, flute, bowed). Switching tier is the only time a patch reloads a binary.
- '32bars', '1/16': phrase-long or synced mod
- savi 11-29 (mrmustard: "make the voices it sheds cheaper, uni2_a first"): parabolic sine for the slow mod sines, Pade tanh in the voice's saturators; -37 dB from exact, 21% cheaper
- the post fx sit after every lane is summed, so only the free-running sources reach them (xlfo1-3, chaos, steps);
- a note-bound source (env, vel, key, lfo1/2 per lane) reads 0 here
- savi 12-06 (mrmustard: "optimise the math"): osc2 and its fm envelope run only while osc2 is in the mix; a lead with osc2_mix 0 paid a whole fm operator per voice for silence
- savi 12-06 (mrmustard: "optimise the math"): the svf modes and the formant bank run one trig-free TPT state-variable core;
- tan comes from its [3/2] Pade (0.2% to 0.4 SR), so no tan or division chain runs per sample per filter
- savi 12-06 (mrmustard: "optimise the math"): mid/side. L and R differ only by the unison spread, so the full chain runs once on the mid;
- the side runs the filter alone, at the drive's small-signal gain, and only while unison is on: a voice without unison pays one chain, not two
- savi 12-06 (mrmustard: optimise the math): a flat shelf runs no biquad
- savi 12-06 (merkaba.yml "smeared bass mids"): only the band above the split is smeared by an allpass disperser and mixed back low; the band under it stays clean
- wet 0 adds exact silence
- savi 11-27 (mrmustard "fix the relative volumes of everything"): the slow leveller. c_lv = this voice's target RMS (0 = off);
- a 4 s power follower, held while the voice is silent so a rest never pumps it up, eased over 3 s, clamped to +-12 dB

### scripts/live/director.js (from scripts/live/gen-band.js)
- the generator loads after arrival, only on the machine that runs the band: off the join set
- savi 12-06 (grouch.yml warped delay hits): bus echo time bends per hit, depth from energy
- savi 12-06 (mrmustard): clean, plucked basses: no tape, drive or squelch, a fast attack and a short body
- savi 12-06: a send below -36 dB is unheard but still runs its whole effect: 3208's lead ran a full reverb at 1% wet
- savi 12-06: the call and answer step through their palettes like the bass
- savi 12-06: one part per voice, the sub first, then the cheapest free song voice, a uni slot last: a beatbox call, a lite bass and the sub all asked for bass_song13 and the rack stalled at 493%
- savi 12-06: the smear costs ~1.2 points on 3208 (30.74 to 31.99 median); it plays when the bass has the rack to itself
- savi 12-06 (mrmustard: cut the cost where the palette bass and lead play together): two uni voices share the rack, so the lead's space comes from its echo, not a full reverb

## Comments moved out of code (sync 0ac0596 -> 12704dd)
Comment prose from the upstream files this sync brought in, verbatim. Check a note against the code before relying on it.

### scripts/live/gen/bass.js (from scripts/live/gen/bass.js)
- savi 12-06 (grouch zenonesque bass, merkaba five-note bass; studio/refs/grouch.yml, merkaba.yml): the kick-on riff is derived, not written:
- a note on every beat with the kick, a partner after each, every second partner shifted a 16th and accented, 4 + round(3 * energy) notes a bar, a glide into the bar's last
- savi 12-06 (mrmustard: "hard distorted bass squelches, out of genre"): palette envmod tops at 0.85 and reso at 0.07, talk vowels move gently;
- the pluck comes from the fast amp and filter decay, not a screaming resonant sweep
- savi 12-06 (merkaba.yml "smeared bass mids"): the band above root x 2.8 is dispersed and mixed back low, more in the quiet sections; the line under the split stays clean
- savi 12-06 (mrmustard: "the palette bass plays one at a time, it can run through a series of patches"): every 8 bars the one bass voice steps to the next palette member; the break keeps its round seat
- savi 12-07 (mrmustard: "call and response out a palette of bass sounds"): in lock, groove and peak the one bass trades bar for bar: its home voice calls,
- the other palette voices answer, one answer repeating with a new one every fourth answer; the palette's talk sets 1- or 2-bar turns
- savi 12-06 (mrmustard: "most sounds in this genre repeat out to a sequence like a beat-box ... where it all comes together eventually, and the snare leads it all"):
- one cell per section, repeated every phrase so the sequence is learnt; the first phrase is root and call alone, the answer joins on the second;
- every fourth phrase turns the cell one hit over (the part that isn't repeated); hits on the beat stay with the root under the snare, the palette talks between beats
- savi 12-06 (mrmustard: "repeats out to a sequence ... where it all comes together eventually"): the same seeded bars fill first every time, so each phrase keeps the last one's hits and adds more
- the call and the answer each run through a palette of this style's kinds, one per 8 bars; a kind voiced at another octave is moved there by the voice's transpose, so the written line stays

### scripts/live/gen/index.js (from scripts/live/gen/index.js)
- savi 12-06 (grouch.yml "dub siren whoop"): a folded sine swept up, megaphone high-pass, a short tempo echo
- Shepard riser: three sines an octave apart climb in Faust, the top one fading as a new one enters at the bottom; held the whole break
- grouch.yml adapt: sweep 12+12*energy semis, echo beat/8, take by energy, wider room in the break
- savi 12-07: a bubble rises from below its note, so no texture lifts its floor over its own
- a ghost drag before 2 or 4, a 16th fill on every 4th bar's last beat, a crescendo roll on every 8th, and the break ends on a two-bar snare roll into the drop
- a fill only on a 32-bar phrase's last bar, a roll only on a 64-bar one, no drags or ghosts (~97% straight)
- mrmustard 11-28 "95% of the tracks must center around their snare build": a break into the peak always carries the snare build, even when its kit dealt no snare lane
- savi 12-06 (grouch.yml "dub delay accelerating into a pad"): over a groove or peak's last two bars the hook's echo time falls to a quarter and its feedback and send climb, so the throw speeds up and smears into a wash; deeper with energy
- savi 12-06 (lanmower's savi: the answer lead reached the mix in 5 of 61 sections): when arranging drops the answer but keeps the hook, the answer's bars play through the hook's own voice in the bars the hook rests, so the two still trade at no extra voice
- mrmustard 11-28 "groove is really naive": 64 identical bars. AB-AC phrase memory on the drums in groove and peak:
- bar 2 of each 4 answers on the hat, bar 4 turns over with a hat pickup and a ghost snare, every 8th an open hat lift;
- which steps move is dealt per track seed, so tracks differ
- mrmustard 11-28 "we got no snare, that should be rarer than 5% of the time": a lock, groove or peak that came out of
- every pass above with no snare hit gets the straight backbeat (2 and 4) back on every bar
- savi 12-06 (grouch.yml "plain sine ... ending in a triplet run of six notes against the 4/4"): the rack plays this part on a 6-per-beat grid
- savi 12-07 (mrmustard: glides are rare in the genre, "a meaningful part of the arrangement and very seldomly used, not even most tracks"): about one track in eight owns a glide, and only its last slide into the next section survives
- savi 12-07 (mrmustard "the pad takes the screech's place at grouch's peak. every other part stays"): a mood's guide row melody.peak_pad seats a held chord pad
- in the voices it names. chords move by the mood's own scale, one per phrase, held bar to bar; the pad rides as role "pad" in mix.js, loud enough to fill the floor
- savi 12-06 (mrmustard: lift the lead into the mids): a mood with melody.lead_rest lets its lead rest a phrase at a time at that share of the others' odds and never counts toward max_together
- savi 12-06 (mrmustard: call and response as deep as the artists'): a borrowed answer bar is the hook voice in another colour: its filter opens and its resonance drops for that bar, by how talkative the mood is; no extra voice
- savi 12-07 (mrmustard: "most sounds in this genre repeats out to a sequence like a beat-box type of thing where it 'all comes together' eventually, and the snare leads it all"): the lock builds like a beatbox: kick and snare first, then one loop in every 8 bars in a seeded order, each brought in by a snare pickup in the bar before
- groove carries the build on: the kit and bass stay, the melodic loops come in one every 16 bars, so the whole track comes together only at the peak

### scripts/live/gen/melody.js (from scripts/live/gen/melody.js)
- savi 12-06: dawn and electrypnose lost their lead in low-energy lead sections; the talk turns thin it instead
- the section adds the lead itself where melody did not pick it, so it talks there too
- savi 12-06 (mrmustard: call and response "about 15% as detailed"): the answer always speaks; past its join odds it borrows the hook's voice
- one lead: the answer speaks in the bars the hook leaves open

### scripts/live/gen/palette.js (from scripts/live/gen/palette.js)
- savi 12-07 (mrmustard: "rising, round, pitch-wobbling blips rather than a generic tone"): every bubble is a round wave whose pitch
- climbs to its note across the whole blip (pitch_env below zero, pitch_time about its decay), with a fast vibrato wobble; size sets glide and wobble

### scripts/live/gen/plan.js (from scripts/live/gen/plan.js)
- savi 12-06 (mrmustard: arrangement per mood, adaptive): each mood leans its track shapes by its own character: a holding mood burns slow and deep, a mutating one peaks late or never breaks, a sparse one goes ascetic
- savi 12-07 (mrmustard: bubbles must read as bubbles): a track that doesn't own the bubble still voices its break bubbles from the palette, picked by material alone so no other draw moves
- savi 12-06 (mrmustard: lift grouch's and nervasystem's leads into 500 Hz-2 kHz): a mood's [low, high] band fits whatever palette voice its lead drew, the voice kept, its filters moved
- savi 12-07 (mrmustard breakthrough 4: one riff per track): each track draws one motif from its mood's character (lean degrees, step vs leap, hits) and every
- melodic part quotes it: the lead plays it, the answer plays it moved a 4th or 5th, the rest take its rotations, so the track repeats one idea and mutates it
- savi 12-07 (mrmustard: grouch/dirty hippy grooves): a mood's character.rhythm.hands leans the hand-drum draw, 1 = as before
- savi 12-06 (mrmustard: every track 210–290 bars): an arc with no length of its own still lands inside it
- savi 12-07 (mrmustard: Grouch's method, "takes"): outside the peak, each section re-voices one of the track's own parts with the palette take beside its own, seeded per section, never the same part twice running; the peak keeps the track's own voices

### studio/rack.py (from studio/rack.py)
- --- the kit module: Kit as a plain class driven by the rack
- lanmower 11-24 "most sounds inaudible": every dropped-and-rebuilt wasm instance reserved fresh memory until the worklet hit
- "WebAssembly.instantiate(): Out of memory" (bass and sweep on their page). The rack keeps instances: the kit never drops a track voice
- mrmustard 11-25 "as few wasm instances as you can, ideally one": the kit's tracks are parts of the rack's ONE instance (Host)
- a track is a part of the ONE instance\n' + kproc[_b:]
- the ONE instance computes every part; the Faust clock places every hit\n' + kproc[_b:]
- [offset, id, token]', '    const due = this.due ??= []; due.length = 0;   // [offset, id, token]'),
- the Faust chain\'s knobs, once per hit'),
- the velocity\'s one-pole lowpass: softer hits darker\n', '')):
- savi 11-27 (mrmustard "no hit is worked out in JS"): the lane's setup strike rolls no dice and pans nothing: Faust's lane does both per hit
- rational tanh: no exp per sample
- --- the voice module: preview's Voice as a plain class (studio/synth_host.py's transform)
- 11-26: the rack's two voice/kit banks (live-band.yml hits, studio/voices.json); setlist.yml is gone
- mrmustard 11-25 "combine the rack's Faust parts into one wasm instance": every drum track and every melodic voice of the set
- compiles into ONE Faust program (each in its own environment and hgroup), so the page makes ONE wasm instance and ONE memory
- [key, kind, model/voice, code, nin, lanes, curved]
- savi 11-27 (mrmustard "we dont want parts in js"): a curved knob is a smoothed slider, no longer an input JS ramps sample by sample.
- JS writes the target once when it changes; Faust glides it with a one-pole whose time constant is the old ramp (128 samples),
- so its first step is the old linear ramp's slope and it never jumps further than the old ramp did
- savi 12-07: voices no recipe ever modulates (260 sections of all five moods scanned): built without the four-lfo mod bank
- mrmustard 11-25 "leave as much room for the synth": dawdreamer timed each voice's own reverb at up to 72% of it (sweep 1.38 -> 0.38 % of a core);
- every voice now sends into ONE shared reverb (a convolver on the rack's 5th output), its own wet level the send
- the knobs are sliders now: only the lanes' notes come in
- every knob a live input; scripts/lib/data/patchbay.json says which part plays which slot
- mrmustard 11-26 "all the music code, including the driving of notes and beats, must sit in faust so there's no sync loss":
- every drum part is driven by studio/inst/seq.py's sample clock; its two inputs carry only the score (table index, value)
- keeps the one clock counting when every drum sleeps\n'
- savi 11-27: each hit pan, rolled in the lane, constant power\nqrs(v) = select2((v < 0.6) & (qga > 0), qroom, max(qroom, qga)) with { qroom = nentry("q_room", 0, 0, 1, 0.0001); qga = nentry("q_ga", 0, 0, 1, 0.0001); };   // savi 11-27: the drum own room send: a ghost (soft hit) breathes in by q_ga, full hits by q_room\nqsend(v) = _, _ <: _, _, *(qrs(v)), *(qrs(v));\nqf(QV, g, v, age, pn) = QV(g, v) : kchainv(v) : par(c, 2, *(qamp(v, age))) : qpan(pn) : qsend(v);\nqfm(QV, g, v, age, pn) = QV(g, v) : (_, !) : kdrv : kbody : kair : klpv(v) : khpf : *(qamp(v, age)) <: qpan(pn) : qsend(v);   // savi 12-06: a drum whose synth ends <: _,_ is mono, so its chain runs once\n'
- savi 11-27: a drum part's outs: dry L/R, then its own room send L/R
- 4, _e['meta']['size']))
- 4, _e['meta']['size'], sorted(_ui.get(0, {}))))
- 4, 'B')
- mrmustard 11-28 "if there's any math that does the same thing and is cheaper, use it": Faust's wasm calls sin/cos/tan/
- tanh/exp/log/log10/pow as JS imports, ~148 calls a sample. studio/fastmath/build.mjs is the same functions as wasm,
- bit-identical in f32 on 300k inputs each; a 20k-call probe at start links whichever this browser runs faster
- (V8: wasm ~3x faster per call, rack -22% in chrome; JavaScriptCore: Math stays).
- the page's probe (setup: fmProbe) decides; the worklet has no clock fine enough to time it here
- ONE wasm instance: every drum track and melodic voice of the set lives in it (studio/rack.py)
- a claimed universal slot: its own instance and memory, dropped with the part
- savi 12-06 (mrmustard: "some elements are naively boosted and dimmed"): the kick's loudness, held, is the mix's reference; each part rides toward its role's level against it
- a melodic part: preview's Voice, its notes written into the ONE instance's inputs
- back to the pool, reused on the next claim
- its gates fall: a dropped part goes quiet
- a knob's target, once when it changes: its Faust slider glides
- a slot computes in its own instance once a block; resting (4 s after its last note) it costs nothing and is cleared for a clean restart
- the ride: the part's loudness held over 21 ms windows, read against the kick's every 0.17 s; each step reads its loudest 21 ms, and skips steps more than 10 dB under the part's recent peak (falling 0.5 dB a step), so the gaps between notes and a riser's quiet start never pull it up; it moves a tenth of the gap, at most 0.75 dB a step,
- only outside a 2 dB band (a swell stays a swell), and comes down fast, up to 3 dB a step, once it is more than 6 dB hot, only while it sounds and the kick has played in the last 2 s; a part with no role keeps its gain
- a part whose state blew up (NaN) used to read "running" at -99 dB forever: now the instance clears and says so
- lightest loss first; bass and drums never shed
- mrmustard 11-25: a replaced rack lets go of its one instance
- returning false lets the browser collect this processor and its one instance
- the tab remembers how many it had to rest, so a restarted rack starts there
- savi 11-26 (mrmustard: "more lenient on slower devices"): a touch device keeps two melodic parts awake, bass and drums always
- savi 11-26: way over budget rests three a second, no 3 s wait
- savi 11-26 (mrmustard "the driving of notes and beats must sit in faust"): the Faust clock (studio/inst/seq.py) decides
- every drum hit on its own sample counter. Here only the score goes in: each window's origin as a sample on that counter,
- its 16th in samples, its table bank, and each lane's steps (0 rest, velocity, +2 dub throw) through the lane's two inputs.
- the room clock moved: follow it past 3 ms, never chase a sample
- savi 11-27: the hit's dice are Faust's; JS hands only the track's dials
- the kick never wanders off the sub
- a held step: the Faust ring stays quiet here
- the lane's sound: its main take, set once, then Faust plays it
- a new sound: the lane records afresh
- a drum sleeps once its own take is 60 dB down: from its decay knobs where the model is known (snare, hat), else its measured length
- savi 11-27: each drum's room send is its Faust outs 3/4 (decided per hit in Faust: a ghost breathes in by q_ga); JS only sums the bus
- drums: an index pointer instead of shift() over the score queue
- the kit's JS scheduler stands down: the Faust clock decides every hit
- savi 11-26 (mrmustard "the driving of notes ... must sit in faust"): the part's notes are decided by the Faust clock
- (studio/inst/seq.py qmelK). Here the score goes in through the first input pair; the wake gate stays (knob glides are Faust sliders).
- no room clock yet: wait, never guess the origin
- savi 12-06 (grouch.yml: a triplet run of six against the 4/4): grid = steps per beat, 4 sixteenths, 6 sixteenth-triplets
- a loop that began long ago: the same phase, one loop back, so the clock's numbers stay small
- follow the room clock past 3 ms
- a part's release tail: 1.6 s after its last note it sleeps
- savi 11-27: a knob's target goes to its Faust slider once when it changes; Faust glides it (no JS ramp)
- resting keeps its score: the Faust clock just pauses with it'),
- mrmustard 11-28 "any math that does the same thing and is cheaper": times 20k sin calls through Math and through the rack's
- wasm math (studio/fastmath) on this browser, once; the worklet links the faster (V8 ~3x per call, JavaScriptCore keeps Math)
- the ONE compiled module, shared by every rack in this tab
- mrmustard 11-25 "we dont hear the new music yet": a rebuilt rack keeps its tab's AudioContext, so the worklet is keyed by its own hash: new code registers fresh, no reload
- mrmustard 11-25 "we must fix our setup so we stop hearing old racks and music": every rack registers its shutdown here,
- and a new one shuts all older ones in this tab before it starts, so only the newest rack ever plays or holds memory
- mrmustard 11-25 "musics dead": the rack can report loud while nothing reaches the speakers, or hang loading with no node: an ear on the rack's own output catches both
- a load that failed (a freed rack's memory is collected a moment later): try again in 4 s, up to 6 times
- mrmustard 11-25 "do your own resets instead of asking for page reloads, make it automatic if things die": the WATCHDOG.
- every 2 s on every tab: a suspended AudioContext is resumed; a rack that errored, stopped reporting (8 s), stopped
- hitting drums it has (20 s) or went fully silent while it should play (20 s) tears its worklet down and starts a fresh
- one on the same compiled module, at most once per 15 s; restarts and the last reason show in the readout
- the drums are parts of RACK below\n') + '\nconst RACK = ' + json.dumps(RACKWASM) + ';\nconst VOICES = ' + json.dumps(voices) + ';\nconst TEST = "f1 . f1 .";\nconst PROC_NAME = "coral-rack-' + __import__('hashlib').sha1((kproc + vproc + rack + RACKWASM['wasm'][:64] + json.dumps(voices, sort_keys=True)).encode()).hexdigest()[:10] + '";\nconst PROC = `\n'

### studio/inst/uni_next.py (from studio/inst/uni_next.py)
- compile both binaries, print input count and size
- osc1_wave / osc2_wave index
- filter_mode index
- every live input with its neutral default (what an unset knob plays)
- THE FEATURE PACK (mrmustard's savi: studio/inst/uni_blocks.lib + .py). Faust computes every branch, so "off" still
- costs cpu inside one binary: a part only runs the heavier binary when its patch names a block. tier 0 core,
- 1 core + blocks (wavetable, sync, phase distortion, folder, ring/am, freq shift, comb, modal, formant bank, morph
- and dual-peak filters, acid ladder, distortion flavours, xlfos, chaos, step lane, env2/3, 8-slot mod matrix,
- flanger, chorus, phaser, dub delay, space, greyhole), 2 = tier 1 + the physical-model voices (pluck, e-guitar,
- brass, flute, bowed). Switching tier is the only time a patch reloads a binary.
- '32bars', '1/16': phrase-long or synced mod
- the knobs no bass recipe moves (260 sections of all five moods, scanned 12-07): the bass slot plays them as constants
- the knobs no lead recipe moves (168 uni1_b parts over 260 sections of all five moods, scanned 12-07), played as these constants
- savi 12-07 (mrmustard: "take the saving from the bass slot's math"): a slot built for one role folds the knobs its role never moves into constants, so Faust drops those blocks from the binary
- savi 11-29 (mrmustard: "make the voices it sheds cheaper, uni2_a first"): parabolic sine for the slow mod sines, Pade tanh in the voice's saturators; -37 dB from exact, 21% cheaper
- savi 12-06 (mrmustard: "cut that slot's math"): every pow(2, x) ran Math.pow per sample (pitch, cutoff, detune); a 2^frac polynomial times an integer shift runs instead (0.0002 cents)
- savi 12-06 (mrmustard: "cut that slot's math, every part kept"): the fm operator and its feedback ran two Math.sin calls per sample; a corrected parabola (0.1% from exact) runs instead
- the post fx sit after every lane is summed, so only the free-running sources reach them (xlfo1-3, chaos, steps);
- a note-bound source (env, vel, key, lfo1/2 per lane) reads 0 here
- savi 12-06 (mrmustard: "optimise the math"): osc2 and its fm envelope run only while osc2 is in the mix; a lead with osc2_mix 0 paid a whole fm operator per voice for silence
- savi 12-06 (mrmustard: "optimise the math"): the svf modes and the formant bank run one trig-free TPT state-variable core;
- tan comes from its [3/2] Pade (0.2% to 0.4 SR), so no tan or division chain runs per sample per filter
- savi 12-06 (mrmustard: "optimise the math"): mid/side. L and R differ only by the unison spread, so the full chain runs once on the mid;
- the side runs the filter alone, at the drive's small-signal gain, and only while unison is on: a voice without unison pays one chain, not two
- savi 12-06 (mrmustard: optimise the math): a flat shelf runs no biquad
- savi 12-06 (merkaba.yml "smeared bass mids"): only the band above the split is smeared by an allpass disperser and mixed back low; the band under it stays clean
- wet 0 adds exact silence
- savi 11-27 (mrmustard "fix the relative volumes of everything"): the slow leveller. c_lv = this voice's target RMS (0 = off);
- a 4 s power follower, held while the voice is silent so a rest never pumps it up, eased over 3 s, clamped to +-12 dB

### scripts/live/director.js (from scripts/live/gen-band.js)
- the generator loads after arrival, only on the machine that runs the band: off the join set
- savi 12-06 (mrmustard: adaptivity, not hard-coding): hat and snare trims are fitted planes over the track's own axes [1, weather, pulse, lowend, density]; centred at 0.5 for hats, raw for the snare
- savi 12-06 (grouch.yml warped delay hits): bus echo time bends per hit, depth from energy
- savi 12-07 (cleanup): every part's rack cost and every lighter stand-in voice, one table read by one chooser
- savi 12-07 (mrmustard: find grouch's cost in its trade lane): a plucked lane with no echo or reverb is silent ~5 decays after its last note; it sleeps then instead of 4 s, so a trading answer rests between its turns
- savi 12-06 (mrmustard): clean, plucked basses: no tape, drive or squelch, a fast attack and a short body
- savi 12-06: a send below -36 dB is unheard but still runs its whole effect: 3208's lead ran a full reverb at 1% wet
- savi 12-07 (cleanup): the hat's six level rules (kick ratio, lock level, axis trim, top lift, section, material) are one gain list, multiplied in order, applied once
- savi 12-07 (mrmustard go): the snare's room send rests at the peak, dry snare, lighter rack
- savi 12-06: the call and answer step through their palettes like the bass
- savi 12-06: one part per voice, the sub first, then the cheapest free song voice, a uni slot last: a beatbox call, a lite bass and the sub all asked for bass_song13 and the rack stalled at 493%
- savi 12-06: the smear costs ~1.2 points on 3208 (30.74 to 31.99 median); it plays when the bass has the rack to itself
- savi 12-06 (mrmustard: cut the cost where the palette bass and lead play together): two uni voices share the rack, so the lead's space comes from its echo, not a full reverb

### studio/offline/guide-sync.mjs (from studio/offline/guide-sync.mjs)
- studio/offline/guide-sync.mjs: writes guide-live.json, the resolved live guide (guide.json over plan.js BASE) that offline checks read; node guide-sync.mjs [--check] (exit 1 when stale)

## Comments moved out of code (sync 12704dd -> f4062a6)
Comment prose from the upstream files this sync brought in, verbatim. Check a note against the code before relying on it.

### scripts/live/gen/bass.js (from scripts/live/gen/bass.js)
- savi 12-06 (grouch zenonesque bass, merkaba five-note bass; studio/refs/grouch.yml, merkaba.yml): the kick-on riff is derived, not written:
- a note on every beat with the kick, a partner after each, every second partner shifted a 16th and accented, 4 + round(3 * energy) notes a bar, a glide into the bar's last
- savi 12-06 (mrmustard: "hard distorted bass squelches, out of genre"): palette envmod tops at 0.85 and reso at 0.07, talk vowels move gently;
- the pluck comes from the fast amp and filter decay, not a screaming resonant sweep
- savi 12-06 (merkaba.yml "smeared bass mids"): the band above root x 2.8 is dispersed and mixed back low, more in the quiet sections; the line under the split stays clean
- savi 12-06 (mrmustard: "the palette bass plays one at a time, it can run through a series of patches"): every 8 bars the one bass voice steps to the next palette member; the break keeps its round seat
- savi 12-07 (mrmustard: "call and response out a palette of bass sounds"): in lock, groove and peak the one bass trades bar for bar: its home voice calls,
- the other palette voices answer, one answer repeating with a new one every fourth answer; the palette's talk sets 1- or 2-bar turns
- savi 12-07 (mrmustard: "give the bass trade more distinct voices per track"): the home voice calls, every other palette voice answers in an A B A C hook
- (the first answer recurs, the rest rotate), and each answer wears its own space: dry, a dub throw, an octave-up high-passed harmonic, a phaser, a vowel
- savi 12-07 (mrmustard: "each track gets its own bass voice cast, with the bass lines reshuffled between tracks"): every palette voice is a named cast member,
- and each member plays the line from its own seat, shifted by steps that are dealt again for each track
- the break keeps its line but no sub: the drop returns the low end
- savi 12-06 (mrmustard: "most sounds in this genre repeat out to a sequence like a beat-box ... where it all comes together eventually, and the snare leads it all"):
- one cell per section, repeated every phrase so the sequence is learnt; the first phrase is root and call alone, the answer joins on the second;
- every fourth phrase turns the cell one hit over (the part that isn't repeated); hits on the beat stay with the root under the snare, the palette talks between beats
- savi 12-06 (mrmustard: "repeats out to a sequence ... where it all comes together eventually"): the same seeded bars fill first every time, so each phrase keeps the last one's hits and adds more
- the call and the answer each run through a palette of this style's kinds, one per 8 bars; a kind voiced at another octave is moved there by the voice's transpose, so the written line stays

### scripts/live/gen/defaults.js (from scripts/live/gen/defaults.js)
- every generator layer's default knobs, apart from the generators so the clock loads only these
- mrmustard 11-28 "tight and dry instead of rolling off"
- mrmustard 11-29 "distorted basses are extremely uncommon in this genre": clean, harmonics from the open filter and waveforms
- savi 12-07: the hook carries through the break too (arrangement fix 4)
- savi 12-06 (mrmustard: "just a bass pulse, naive arrangements"): the talking lead carries the lock and outro too, not only groove and peak
- one slewed sample-and-hold (lfo1 "smooth", a 16th) stepping pitch, cutoff and pan together, each drop a quick upward blip; was an FM feedback blip in a 0.35 echo

### scripts/live/gen/index.js (from scripts/live/gen/index.js)
- savi 12-07 (mrmustard: "a driving kick/snare 4 on the floor, which we're never getting"): lock, groove and peak drive on a four-on-the-floor kick; the turns, vacuums and stack cut their holes after
- savi 12-06 (grouch.yml "dub siren whoop"): a folded sine swept up, megaphone high-pass, a short tempo echo
- Shepard riser: three sines an octave apart climb in Faust, the top one fading as a new one enters at the bottom; held the whole break
- savi 12-07 (mrmustard: "make the psy call-and-response audible in the driving sections, the way I want psy to answer the bass"): in lock, groove and peak the effects
- come twice as often and land in the gap after the bass's last note of that bar, so each throw answers the line it follows; the effect plays 6 dB hotter there
- savi 12-07: the peak is already full, its psy keeps the gap placement and the lift but not the doubled rate: dirty-hippy peak 2 ran 31.8-36.6% doubled
- grouch.yml adapt: sweep 12+12*energy semis, echo beat/8, take by energy, wider room in the break
- savi 12-07: a bubble rises from below its note, so no texture lifts its floor over its own
- a ghost drag before 2 or 4, a 16th fill on every 4th bar's last beat, a crescendo roll on every 8th, and the break ends on a two-bar snare roll into the drop
- a fill only on a 32-bar phrase's last bar, a roll only on a 64-bar one, no drags or ghosts (~97% straight)
- mrmustard 11-28 "95% of the tracks must center around their snare build": a break into the peak always carries the snare build, even when its kit dealt no snare lane
- savi 12-06 (grouch.yml "dub delay accelerating into a pad"): over a groove or peak's last two bars the hook's echo time falls to a quarter and its feedback and send climb, so the throw speeds up and smears into a wash; deeper with energy
- savi 12-07: zapfx kept: restraint was dropping the psy effects in 19 of 36 driving sections
- savi 12-07 (mrmustard: psy answers the bass, audible in the driving sections): the cap no longer drops the psy answer, which entered last and went first
- savi 12-06 (lanmower's savi: the answer lead reached the mix in 5 of 61 sections): when arranging drops the answer but keeps the hook, the answer's bars play through the hook's own voice in the bars the hook rests, so the two still trade at no extra voice
- mrmustard 11-28 "groove is really naive": 64 identical bars. AB-AC phrase memory on the drums in groove and peak:
- bar 2 of each 4 answers on the hat, bar 4 turns over with a hat pickup and a ghost snare, every 8th an open hat lift;
- which steps move is dealt per track seed, so tracks differ
- mrmustard 11-28 "we got no snare, that should be rarer than 5% of the time": a lock, groove or peak that came out of
- every pass above with no snare hit gets the straight backbeat (2 and 4) back on every bar
- savi 12-06 (grouch.yml "plain sine ... ending in a triplet run of six notes against the 4/4"): the rack plays this part on a 6-per-beat grid
- savi 12-07 (arrangement list, mrmustard "fix all of them"): DJ intro/outro, lead/bass interlock, 16-bar turnarounds
- a DJ can mix in and out on the kick: intro and outro keep four-on-the-floor, and the intro's first 16 bars are drums and bass alone
- the lead plays in the bass's gaps: a lead note on a bass onset moves to the next free step of its bar, or rests
- a turnaround closes every 16-bar phrase of the driving sections: the snare rolls 12, 14, 15 into the next one
- savi 12-07 (mrmustard: "dry and wet reverbs mixed in a phrase talking to each other like instruments talking"; measured in gaudi & grouch "distance": mid width trades 0.28 / 0.43 per 8-bar phrase and opens to 0.7 in the breaks):
- in the driving sections the melodic parts take turns in the room: one half steps into its reverb for an 8-bar phrase while the other plays dry, then they swap
- savi 12-07 (mrmustard: "the same naive echo material over every track"): no melodic part keeps a standing echo: one without a throw gesture rests at a 3% send
- savi 12-07 (mrmustard: glides are rare in the genre, "a meaningful part of the arrangement and very seldomly used, not even most tracks"): about one track in eight owns a glide, and only its last slide into the next section survives
- savi 12-07 (mrmustard "the pad takes the screech's place at grouch's peak. every other part stays"): a mood's guide row melody.peak_pad seats a held chord pad
- in the voices it names. chords move by the mood's own scale, one per phrase, held bar to bar; the pad rides as role "pad" in mix.js, loud enough to fill the floor
- savi 12-06 (mrmustard: lift the lead into the mids): a mood with melody.lead_rest lets its lead rest a phrase at a time at that share of the others' odds and never counts toward max_together
- savi 12-06 (mrmustard: call and response as deep as the artists'): a borrowed answer bar is the hook voice in another colour: its filter opens and its resonance drops for that bar, by how talkative the mood is; no extra voice
- savi 12-07 (mrmustard: "most sounds in this genre repeats out to a sequence like a beat-box type of thing where it 'all comes together' eventually, and the snare leads it all"): the lock builds like a beatbox: kick and snare first, then one loop in every 8 bars in a seeded order, each brought in by a snare pickup in the bar before
- groove carries the build on: the kit and bass stay, the melodic loops come in one every 16 bars, so the whole track comes together only at the peak
- savi 12-07 (mrmustard: "the usual arrangements that then repeat to make it all make sense, it sounds random ... no strong snare work ... driving basslines"):
- the phrase machine. in lock, groove and peak a track is a few short cells that repeat: every percussion lane loops its first 1 or 2 bars,
- the snare holds a hard backbeat on 2 and 4 under its cell, the bass plays a call bar and an answer bar over and over; only the turnaround
- (the last bar of each 4, its back half) and the 8th bar keep what the generator wrote, so fills and changes land where a dj expects them.
- the bass voice trades with the line: call bar on one palette bass, answer bar on another
- blocks run A A B A: the third 8-bar block of every 32 takes its cell from its own first bars, then the fourth returns to A
- a hat cell keeps its offbeat 8ths and at most hat_extra other hits a bar: the driving pulse, not a 16th spray (it also eases the rack)
- the push rides only peaks without the answer midbass, which already fills the 16ths and the rack

### scripts/live/gen/mix.js (from scripts/live/gen/mix.js)
- savi 12-06 (mrmustard: "some elements are naively boosted and dimmed", "layer filtering also needs a lot of work"):
- each melodic layer gets a role. the role sets the level the rack rides it to, in dB against the kick's held loudness,
- savi 12-07 (mrmustard: "we need a breakthrough"): peaks heard as 8-bit with 500 Hz–2 kHz 12–24 dB under the lows; leads, low-mids and pads ride 3–5 dB hotter so the mids carry body
- and the band it is carved to, from what plays under it. bass, sub, bubble and zapfx keep their own calibrated levels.
- the floor each layer's high-pass sits on, by what owns the band below it: bass alone, a low-mid riff, a pad under the air
- the rack rides each role to its level against the kick (studio/rack.py rideStep); 12-06 offline: every ridden part within ~2 dB of its target, none past -1 dB under the kick

### scripts/live/gen/palette.js (from scripts/live/gen/palette.js)
- savi 12-07 (mrmustard: "rising, round, pitch-wobbling blips rather than a generic tone"): every bubble is a round wave whose pitch
- climbs to its note across the whole blip (pitch_env below zero, pitch_time about its decay), with a fast vibrato wobble; size sets glide and wobble

### scripts/live/gen/plan.js (from scripts/live/gen/plan.js)
- savi 12-07 (mrmustard: "get rid of the distinct artists and ranges ... focus on getting the entire creative range ... in-genre for grouch/dirty"):
- no presets picked by name. each track draws its own point between the genre's poles, a separate weight for every setting two levels deep,
- so its rhythm can sit near one pole, its bass near the other and its lead in between; every number stays inside what the poles span
- savi 12-06 (mrmustard: arrangement per mood, adaptive): each mood leans its track shapes by its own character: a holding mood burns slow and deep, a mutating one peaks late or never breaks, a sparse one goes ascetic
- savi 12-07 (mrmustard: "the sounds themselves are tropes repeated ad nauseum ... proper track-to-track variety without leaving the genre"):
- a track never takes a named voice whole. it breeds one: two in-genre voices from the palette, every number blended at its own point
- between them and nudged up to breed_jitter either way, wave shapes and modes from whichever parent leads; the result stays inside
- the space the palette's voices span, but no two tracks land on the same sound
- savi 12-07 (mrmustard: bubbles must read as bubbles): a track that doesn't own the bubble still voices its break bubbles from the palette, picked by material alone so no other draw moves
- savi 12-07 (mrmustard: "we need a breakthrough"): heard as 8-bit because hippy's and dawn's leads drew palette voices high-passed at 900 Hz over 500-800 Hz notes; every mood's lead now keeps its fundamental and its air
- savi 12-06 (mrmustard: lift grouch's and nervasystem's leads into 500 Hz-2 kHz): a mood's [low, high] band fits whatever palette voice its lead drew, the voice kept, its filters moved
- savi 12-07 (mrmustard breakthrough 4: one riff per track): each track draws one motif from its mood's character (lean degrees, step vs leap, hits) and every
- melodic part quotes it: the lead plays it, the answer plays it moved a 4th or 5th, the rest take its rotations, so the track repeats one idea and mutates it
- savi 12-07 (mrmustard: grouch/dirty hippy grooves): a mood's character.rhythm.hands leans the hand-drum draw, 1 = as before
- savi 12-07 (mrmustard: "always-swingy ... swingy percussive random messes"): the genre drives mostly straight. a track swings
- only when its own draw says so (swing_odds, about one in five); the rest sit near straight with just the pole's pocket
- savi 12-07: measured gaudi & grouch "distance": hats sit within 5 ms of a straight grid: one track in twenty leans, lightly
- savi 12-06 (mrmustard: every track 210–290 bars): an arc with no length of its own still lands inside it
- savi 12-07 (mrmustard: Grouch's method, "takes"): outside the peak, each section re-voices one of the track's own parts with the palette take beside its own, seeded per section, never the same part twice running; the peak keeps the track's own voices

### scripts/live/gen/melody.js (from scripts/live/gen/melody.js)
- savi 12-07 (mrmustard: "the same naive echo material over every track"): a melodic part's echo is a dub throw, not a constant send: it plays
- nearly dry and opens on one phrase-end each 8 or 16 bars (dealt per track: cadence, where in the bar, how wet); about a quarter of tracks keep their leads dry
- savi 12-06: dawn and electrypnose lost their lead in low-energy lead sections; the talk turns thin it instead
- the section adds the lead itself where melody did not pick it, so it talks there too
- savi 12-06 (mrmustard: call and response "about 15% as detailed"): the answer always speaks; past its join odds it borrows the hook's voice
- one lead: the answer speaks in the bars the hook leaves open
- savi 12-07 (mrmustard's proof: the lead sits in the mids): the lead's whole line climbs by octaves until its middle note lands in its mood's band, whatever root the track drew

### scripts/live/director.js (from scripts/live/gen-band.js)
- the generator loads after arrival, only on the machine that runs the band: off the join set
- savi 12-06 (mrmustard: adaptivity, not hard-coding): hat and snare trims are fitted planes over the track's own axes [1, weather, pulse, lowend, density]; centred at 0.5 for hats, raw for the snare
- savi 12-06 (grouch.yml warped delay hits): bus echo time bends per hit, depth from energy
- savi 12-07 (cleanup): every part's rack cost and every lighter stand-in voice, one table read by one chooser
- savi 12-07 (mrmustard: find grouch's cost in its trade lane): a plucked lane with no echo or reverb is silent ~5 decays after its last note; it sleeps then instead of 4 s, so a trading answer rests between its turns
- savi 12-06 (mrmustard): clean, plucked basses: no tape, drive or squelch, a fast attack and a short body
- savi 12-06: a send below -36 dB is unheard but still runs its whole effect: 3208's lead ran a full reverb at 1% wet
- savi 12-07 (cleanup): the hat's six level rules (kick ratio, lock level, axis trim, top lift, section, material) are one gain list, multiplied in order, applied once
- savi 12-07 (mrmustard go): the snare's room send rests at the peak, dry snare, lighter rack
- savi 12-06: the call and answer step through their palettes like the bass
- savi 12-06: one part per voice, the sub first, then the cheapest free song voice, a uni slot last: a beatbox call, a lite bass and the sub all asked for bass_song13 and the rack stalled at 493%
- savi 12-06: the smear costs ~1.2 points on 3208 (30.74 to 31.99 median); it plays when the bass has the rack to itself
- savi 12-06 (mrmustard: cut the cost where the palette bass and lead play together): two uni voices share the rack, so the lead drops its reverb; savi 12-07 (mrmustard: "same naive echo over every track"): it no longer turns into a standing echo

### studio/offline/_tradecap.mjs (from studio/offline/_tradecap.mjs)
- savi 12-07: each of the first N tracks' peak, its bass held on each answer space of the trade (the trade's heaviest moments), for the five-peak load gate

## Comments moved out of code (sync f4062a6 -> c6710b5)
Comment prose from the upstream files this sync brought in, verbatim. Check a note against the code before relying on it.

### scripts/live/gen/arrange.js (from scripts/live/gen/arrange.js)
- savi 12-07 (mrmustard: one shared rounding/clamp path)
- savi 12-06 (lanmower's savi, merkaba study): the steps every bass lane leaves empty, per bar, so hand drums and off-grid rolls sit where no bass transient marks the 16ths
- savi 12-06: the lead survives the cap wherever the mood says it leads
- savi 12-07 (mrmustard: rows 9-12: long filter journeys, the hook returns, a kickless break with a stronger return, staged DJ intro/outro)

### scripts/live/gen/bass.js (from scripts/live/gen/bass.js)
- savi 12-07 (mrmustard: one shared rounding/clamp path)
- savi 12-06 (grouch zenonesque bass, merkaba five-note bass; studio/refs/grouch.yml, merkaba.yml): the kick-on riff is derived, not written:
- a note on every beat with the kick, a partner after each, every second partner shifted a 16th and accented, 4 + round(3 * energy) notes a bar, a glide into the bar's last
- savi 12-06 (mrmustard: "hard distorted bass squelches, out of genre"): palette envmod tops at 0.85 and reso at 0.07, talk vowels move gently;
- the pluck comes from the fast amp and filter decay, not a screaming resonant sweep
- savi 12-06 (merkaba.yml "smeared bass mids"): the band above root x 2.8 is dispersed and mixed back low, more in the quiet sections; the line under the split stays clean
- savi 12-06 (mrmustard: "the palette bass plays one at a time, it can run through a series of patches"): every 8 bars the one bass voice steps to the next palette member; the break keeps its round seat
- savi 12-07 (mrmustard: "call and response out a palette of bass sounds"): in lock, groove and peak the one bass trades bar for bar: its home voice calls,
- the other palette voices answer, one answer repeating with a new one every fourth answer; the palette's talk sets 1- or 2-bar turns
- savi 12-07 (mrmustard: "give the bass trade more distinct voices per track"): the home voice calls, every other palette voice answers in an A B A C hook
- (the first answer recurs, the rest rotate), and each answer wears its own space: dry, a dub throw, an octave-up high-passed harmonic, a phaser, a vowel
- savi 12-07 (mrmustard: "each track gets its own bass voice cast, with the bass lines reshuffled between tracks"): every palette voice is a named cast member,
- and each member plays the line from its own seat, shifted by steps that are dealt again for each track
- the break keeps its line but no sub: the drop returns the low end
- savi 12-06 (mrmustard: "most sounds in this genre repeat out to a sequence like a beat-box ... where it all comes together eventually, and the snare leads it all"):
- one cell per section, repeated every phrase so the sequence is learnt; the first phrase is root and call alone, the answer joins on the second;
- every fourth phrase turns the cell one hit over (the part that isn't repeated); hits on the beat stay with the root under the snare, the palette talks between beats
- savi 12-06 (mrmustard: "repeats out to a sequence ... where it all comes together eventually"): the same seeded bars fill first every time, so each phrase keeps the last one's hits and adds more
- the call and the answer each run through a palette of this style's kinds, one per 8 bars; a kind voiced at another octave is moved there by the voice's transpose, so the written line stays

### scripts/live/gen/index.js (from scripts/live/gen/index.js)
- savi 12-07 (mrmustard: one shared rounding/clamp path)
- savi 12-07 (mrmustard: one bass-line reader)
- savi 12-07 (mrmustard: "a driving kick/snare 4 on the floor, which we're never getting"): lock, groove and peak drive on a four-on-the-floor kick; the turns, vacuums and stack cut their holes after
- savi 12-06 (grouch.yml "dub siren whoop"): a folded sine swept up, megaphone high-pass, a short tempo echo
- Shepard riser: three sines an octave apart climb in Faust, the top one fading as a new one enters at the bottom; held the whole break
- savi 12-07 (mrmustard: psy answers the bass): every driving section answers
- savi 12-07 (mrmustard: "make the psy call-and-response audible in the driving sections, the way I want psy to answer the bass"): in lock, groove and peak the effects
- come twice as often and land in the gap after the bass's last note of that bar, so each throw answers the line it follows; the effect plays 6 dB hotter there
- savi 12-07 (mrmustard: psy answers the bass, audibly): one answer every 2 bars in lock and groove, and in the peaks of sparse tracks, which have the gaps and the load room   // savi 12-07: the peak is already full, its psy keeps the gap placement and the lift but not the doubled rate: dirty-hippy peak 2 ran 31.8-36.6% doubled
- savi 12-07 (mrmustard: psy answers the bass): no room after the last note: the answer takes the latest gap after a bass note, never over the bass
- grouch.yml adapt: sweep 12+12*energy semis, echo beat/8, take by energy, wider room in the break
- savi 12-07: a bubble rises from below its note, so no texture lifts its floor over its own
- a ghost drag before 2 or 4, a 16th fill on every 4th bar's last beat, a crescendo roll on every 8th, and the break ends on a two-bar snare roll into the drop
- a fill only on a 32-bar phrase's last bar, a roll only on a 64-bar one, no drags or ghosts (~97% straight)
- mrmustard 11-28 "95% of the tracks must center around their snare build": a break into the peak always carries the snare build, even when its kit dealt no snare lane
- savi 12-06 (grouch.yml "dub delay accelerating into a pad"): over a groove or peak's last two bars the hook's echo time falls to a quarter and its feedback and send climb, so the throw speeds up and smears into a wash; deeper with energy
- savi 12-07: zapfx kept: restraint was dropping the psy effects in 19 of 36 driving sections
- savi 12-07 (mrmustard: psy answers the bass): the answer plays in the bass's gaps, so restraint no longer counts or drops it
- savi 12-07 (mrmustard: psy answers the bass, audible in the driving sections): the cap no longer drops the psy answer, which entered last and went first
- savi 12-07 (mrmustard: leads actually trading phrases): in groove and peak the hook and its answer take 2- or 4-bar turns, never together; with no answer voice of its own the answer's turns ride the hook's voice in its colour
- savi 12-07 (mrmustard: leads actually trading phrases): with no answer voice at the peak, the hook answers itself, displaced, in its answer colour
- savi 12-06 (lanmower's savi: the answer lead reached the mix in 5 of 61 sections): when arranging drops the answer but keeps the hook, the answer's bars play through the hook's own voice in the bars the hook rests, so the two still trade at no extra voice
- mrmustard 11-28 "groove is really naive": 64 identical bars. AB-AC phrase memory on the drums in groove and peak:
- bar 2 of each 4 answers on the hat, bar 4 turns over with a hat pickup and a ghost snare, every 8th an open hat lift;
- which steps move is dealt per track seed, so tracks differ
- mrmustard 11-28 "we got no snare, that should be rarer than 5% of the time": a lock, groove or peak that came out of
- every pass above with no snare hit gets the straight backbeat (2 and 4) back on every bar
- savi 12-06 (grouch.yml "plain sine ... ending in a triplet run of six notes against the 4/4"): the rack plays this part on a 6-per-beat grid
- savi 12-07 (arrangement list, mrmustard "fix all of them"): DJ intro/outro, lead/bass interlock, 16-bar turnarounds
- a DJ can mix in and out on the kick: intro and outro keep four-on-the-floor, and the intro's first 16 bars are drums and bass alone
- the lead plays in the bass's gaps: a lead note on a bass onset moves to the next free step of its bar, or rests
- a turnaround closes every 16-bar phrase of the driving sections: the snare rolls 12, 14, 15 into the next one
- savi 12-07 (mrmustard: 8-bar turnarounds): a track that keeps its floor turns bar 8 of each 8 with a snare pickup, longer as the energy rises
- savi 12-07 (mrmustard: "dry and wet reverbs mixed in a phrase talking to each other like instruments talking"; measured in gaudi & grouch "distance": mid width trades 0.28 / 0.43 per 8-bar phrase and opens to 0.7 in the breaks):
- in the driving sections the melodic parts take turns in the room: one half steps into its reverb for an 8-bar phrase while the other plays dry, then they swap
- savi 12-07 (mrmustard: "the same naive echo material over every track"): no melodic part keeps a standing echo: one without a throw gesture rests at a 3% send
- savi 12-07 (mrmustard: rows 9-12 arrangement journeys)
- savi 12-07 (mrmustard: psy answers the bass, audibly): reseated after the bass's last edits
- savi 12-07 (mrmustard: glides are rare in the genre, "a meaningful part of the arrangement and very seldomly used, not even most tracks"): about one track in eight owns a glide, and only its last slide into the next section survives
- savi 12-07 (mrmustard "the pad takes the screech's place at grouch's peak. every other part stays"): a mood's guide row melody.peak_pad seats a held chord pad
- in the voices it names. chords move by the mood's own scale, one per phrase, held bar to bar; the pad rides as role "pad" in mix.js, loud enough to fill the floor
- savi 12-06 (mrmustard: lift the lead into the mids): a mood with melody.lead_rest lets its lead rest a phrase at a time at that share of the others' odds and never counts toward max_together
- savi 12-07 (mrmustard: "a driving kick/snare 4 on the floor"): 95% of tracks keep every kick and turn bar 8 with a snare pickup; the rest drop it
- savi 12-06 (mrmustard: call and response as deep as the artists'): a borrowed answer bar is the hook voice in another colour: its filter opens and its resonance drops for that bar, by how talkative the mood is; no extra voice
- savi 12-07 (mrmustard: "most sounds in this genre repeats out to a sequence like a beat-box type of thing where it 'all comes together' eventually, and the snare leads it all"): the lock builds like a beatbox: kick and snare first, then one loop in every 8 bars in a seeded order, each brought in by a snare pickup in the bar before
- groove carries the build on: the kit and bass stay, the melodic loops come in one every 16 bars, so the whole track comes together only at the peak
- savi 12-07 (mrmustard: "the usual arrangements that then repeat to make it all make sense, it sounds random ... no strong snare work ... driving basslines"):
- the phrase machine. in lock, groove and peak a track is a few short cells that repeat: every percussion lane loops its first 1 or 2 bars,
- the snare holds a hard backbeat on 2 and 4 under its cell, the bass plays a call bar and an answer bar over and over; only the turnaround
- (the last bar of each 4, its back half) and the 8th bar keep what the generator wrote, so fills and changes land where a dj expects them.
- the bass voice trades with the line: call bar on one palette bass, answer bar on another
- blocks run A A B A: the third 8-bar block of every 32 takes its cell from its own first bars, then the fourth returns to A
- a hat cell keeps its offbeat 8ths and at most hat_extra other hits a bar: the driving pulse, not a 16th spray (it also eases the rack)
- the push rides only peaks without the answer midbass, which already fills the 16ths and the rack

### scripts/live/gen/plan.js (from scripts/live/gen/plan.js)
- savi 12-07 (mrmustard: one shared rounding/clamp path)
- savi 12-07 (mrmustard: "get rid of the distinct artists and ranges ... focus on getting the entire creative range ... in-genre for grouch/dirty"):
- no presets picked by name. each track draws its own point between the genre's poles, a separate weight for every setting two levels deep,
- so its rhythm can sit near one pole, its bass near the other and its lead in between; every number stays inside what the poles span
- savi 12-06 (mrmustard: arrangement per mood, adaptive): each mood leans its track shapes by its own character: a holding mood burns slow and deep, a mutating one peaks late or never breaks, a sparse one goes ascetic
- savi 12-07 (mrmustard: "the sounds themselves are tropes repeated ad nauseum ... proper track-to-track variety without leaving the genre"):
- a track never takes a named voice whole. it breeds one: two in-genre voices from the palette, every number blended at its own point
- between them and nudged up to breed_jitter either way, wave shapes and modes from whichever parent leads; the result stays inside
- the space the palette's voices span, but no two tracks land on the same sound
- savi 12-07 (mrmustard: bubbles must read as bubbles): a track that doesn't own the bubble still voices its break bubbles from the palette, picked by material alone so no other draw moves
- savi 12-07 (mrmustard: "we need a breakthrough"): heard as 8-bit because hippy's and dawn's leads drew palette voices high-passed at 900 Hz over 500-800 Hz notes; every mood's lead now keeps its fundamental and its air
- savi 12-06 (mrmustard: lift grouch's and nervasystem's leads into 500 Hz-2 kHz): a mood's [low, high] band fits whatever palette voice its lead drew, the voice kept, its filters moved
- savi 12-07 (mrmustard breakthrough 4: one riff per track): each track draws one motif from its mood's character (lean degrees, step vs leap, hits) and every
- melodic part quotes it: the lead plays it, the answer plays it moved a 4th or 5th, the rest take its rotations, so the track repeats one idea and mutates it
- savi 12-07 (mrmustard: grouch/dirty hippy grooves): a mood's character.rhythm.hands leans the hand-drum draw, 1 = as before
- savi 12-07 (mrmustard: "always-swingy ... swingy percussive random messes"): the genre drives mostly straight. a track swings
- only when its own draw says so (swing_odds, about one in five); the rest sit near straight with just the pole's pocket
- savi 12-07: measured gaudi & grouch "distance": hats sit within 5 ms of a straight grid: one track in twenty leans, lightly
- savi 12-06 (mrmustard: every track 210–290 bars): an arc with no length of its own still lands inside it
- savi 12-07 (mrmustard: DJ intro/outro): intro and outro never under 32 bars so elements can stage in and out every 8-16 bars
- savi 12-07 (mrmustard: Grouch's method, "takes"): outside the peak, each section re-voices one of the track's own parts with the palette take beside its own, seeded per section, never the same part twice running; the peak keeps the track's own voices

### scripts/live/gen/mix.js (from scripts/live/gen/mix.js)
- savi 12-06 (mrmustard: "some elements are naively boosted and dimmed", "layer filtering also needs a lot of work"):
- each melodic layer gets a role. the role sets the level the rack rides it to, in dB against the kick's held loudness,
- savi 12-07 (mrmustard: "we need a breakthrough"): peaks heard as 8-bit with 500 Hz–2 kHz 12–24 dB under the lows; leads, low-mids and pads ride 3–5 dB hotter so the mids carry body
- and the band it is carved to, from what plays under it. bass, sub, bubble and zapfx keep their own calibrated levels.
- savi 12-07 (mrmustard: one shared rounding/clamp path)
- the floor each layer's high-pass sits on, by what owns the band below it: bass alone, a low-mid riff, a pad under the air
- the rack rides each role to its level against the kick (studio/rack.py rideStep); 12-06 offline: every ridden part within ~2 dB of its target, none past -1 dB under the kick

### scripts/live/gen/psy.js (from scripts/live/gen/psy.js)
- savi 12-07 (mrmustard: one shared rounding/clamp path)
- mrmustard 11-27 gesture audit: brief "contrast gating (space collapse)": every tail muted for one bar before the next phrase lands
- mrmustard 11-27 gesture audit: brief "granular buffer stutters / micro-fills on the final beats of 8- and 16-bar phrases": a part's last note retriggers on each 16th of the bar's last beat, softening as it goes
- mrmustard 11-27 gesture audit: the brief's phantom beat is a 2-beat drop on the phrase's last bar, not a whole phrase muted

### studio/inst/kit.py (from studio/inst/kit.py)
- kick, snare and hat hits are generated by Faust synths in a DawDreamer RenderEngine (DD_SYNTH); every other
- velocity: gain = vel ** vel_curve; ghosts (vel < 0.7) are also low-passed and shortened -> softer AND darker;
- the space is one Faust program generated from the params (only the stages in use), automated per sample:
- 2)
- 2)
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- exp(0-t/T) as a one-pole: the exp runs at control rate (faustdoc: optimizing)
- mrmustard 11-28: shorter, drier: wires ring about half as long
- savi 11-27 (mrmustard): ~19% shared by both ears; 40% overshot to -2.8/-3.1 dB side, this aims at the ~-1.3 reference
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- exp(0-t/T) as a one-pole: the exp runs at control rate (faustdoc: optimizing)
- savi 12-06 (mrmustard "make the hats cheaper"): one filter bank for the middle, the ears split by one cheap high-passed side;   // savi 11-27 (mrmustard): ~19% shared by both ears; 40% overshot to -2.8/-3.1 dB side, this aims at the ~-1.3 reference
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- savi 11-27 (mrmustard): ~19% shared by both ears; 40% overshot to -2.8/-3.1 dB side, this aims at the ~-1.3 reference
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- exp(0-t/T) as a one-pole: the exp runs at control rate (faustdoc: optimizing)
- brief 11-26 3-stage hit: click 0-6 ms, body 6-45 ms, then this chamber air 45-130 ms
- savi 12-07 (mrmustard: "math way more efficient"): st 0 makes both ears the same chain, so it runs once
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- exp(0-t/T) as a one-pole: the exp runs at control rate (faustdoc: optimizing)
- savi 12-06 (mrmustard "make the hats cheaper"): one filter bank for the middle, the ears split by one cheap high-passed side;   // savi 11-27 (mrmustard): ~19% shared by both ears; 40% overshot to -2.8/-3.1 dB side, this aims at the ~-1.3 reference
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- savi 11-27 (mrmustard): ~50% shared grains (19% left it 0.5 dB wide): track three's shaker-only intro/break read +0.1 dB side above 5 kHz
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- exp(0-t/T) as a one-pole: the exp runs at control rate (faustdoc: optimizing)
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes

### scripts/live/director.js (from scripts/live/gen-band.js)
- the generator loads after arrival, only on the machine that runs the band: off the join set
- savi 12-07 (mrmustard: one shared rounding/clamp path)
- savi 12-06 (mrmustard: adaptivity, not hard-coding): hat and snare trims are fitted planes over the track's own axes [1, weather, pulse, lowend, density]; centred at 0.5 for hats, raw for the snare
- savi 12-06 (grouch.yml warped delay hits): bus echo time bends per hit, depth from energy
- savi 12-07 (mrmustard: find grouch's cost in its trade lane): a plucked lane with no echo or reverb is silent ~5 decays after its last note; it sleeps then instead of 4 s, so a trading answer rests between its turns
- savi 12-06 (mrmustard): clean, plucked basses: no tape, drive or squelch, a fast attack and a short body
- savi 12-06: a send below -36 dB is unheard but still runs its whole effect: 3208's lead ran a full reverb at 1% wet
- savi 12-07 (cleanup): the hat's six level rules (kick ratio, lock level, axis trim, top lift, section, material) are one gain list, multiplied in order, applied once
- savi 12-07 (mrmustard go): the snare's room send rests at the peak, dry snare, lighter rack
- savi 12-06: the call and answer step through their palettes like the bass
- savi 12-06: one part per voice, the sub first, then the cheapest free song voice, a uni slot last: a beatbox call, a lite bass and the sub all asked for bass_song13 and the rack stalled at 493%
- savi 12-06: the smear costs ~1.2 points on 3208 (30.74 to 31.99 median); it plays when the bass has the rack to itself
- savi 12-06 (mrmustard: cut the cost where the palette bass and lead play together): two uni voices share the rack, so the lead drops its reverb; savi 12-07 (mrmustard: "same naive echo over every track"): it no longer turns into a standing echo

## Comments moved out of code (sync c6710b5 -> 2f357a66)
Comment prose from the upstream files this sync brought in, verbatim. Check a note against the code before relying on it.

### studio/inst/kit.py (from studio/inst/kit.py)
- kick, snare and hat hits are generated by Faust synths in a DawDreamer RenderEngine (DD_SYNTH); every other
- velocity: gain = vel ** vel_curve; ghosts (vel < 0.7) are also low-passed and shortened -> softer AND darker;
- the space is one Faust program generated from the params (only the stages in use), automated per sample:
- 2)
- 2)
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- exp(0-t/T) as a one-pole: the exp runs at control rate (faustdoc: optimizing)
- mrmustard 11-28: shorter, drier: wires ring about half as long
- savi 11-27 (mrmustard): ~19% shared by both ears; 40% overshot to -2.8/-3.1 dB side, this aims at the ~-1.3 reference
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- exp(0-t/T) as a one-pole: the exp runs at control rate (faustdoc: optimizing)
- savi 12-06 (mrmustard "make the hats cheaper"): one filter bank for the middle, the ears split by one cheap high-passed side;   // savi 11-27 (mrmustard): ~19% shared by both ears; 40% overshot to -2.8/-3.1 dB side, this aims at the ~-1.3 reference
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- savi 11-27 (mrmustard): ~19% shared by both ears; 40% overshot to -2.8/-3.1 dB side, this aims at the ~-1.3 reference
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- exp(0-t/T) as a one-pole: the exp runs at control rate (faustdoc: optimizing)
- brief 11-26 3-stage hit: click 0-6 ms, body 6-45 ms, then this chamber air 45-130 ms
- savi 12-07 (mrmustard: "math way more efficient"): st 0 makes both ears the same chain, so it runs once
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- exp(0-t/T) as a one-pole: the exp runs at control rate (faustdoc: optimizing)
- savi 12-06 (mrmustard "make the hats cheaper"): one filter bank for the middle, the ears split by one cheap high-passed side;   // savi 11-27 (mrmustard): ~19% shared by both ears; 40% overshot to -2.8/-3.1 dB side, this aims at the ~-1.3 reference
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- savi 11-27 (mrmustard): ~50% shared grains (19% left it 0.5 dB wide): track three's shaker-only intro/break read +0.1 dB side above 5 kHz
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- exp(0-t/T) as a one-pole: the exp runs at control rate (faustdoc: optimizing)
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes

### studio/inst/uni_next.py (from studio/inst/uni_next.py)
- compile both binaries, print input count and size
- osc1_wave / osc2_wave index
- filter_mode index
- every live input with its neutral default (what an unset knob plays)
- THE FEATURE PACK (mrmustard's savi: studio/inst/uni_blocks.lib + .py). Faust computes every branch, so "off" still
- costs cpu inside one binary: a part only runs the heavier binary when its patch names a block. tier 0 core,
- 1 core + blocks (wavetable, sync, phase distortion, folder, ring/am, freq shift, comb, modal, formant bank, morph
- and dual-peak filters, acid ladder, distortion flavours, xlfos, chaos, step lane, env2/3, 8-slot mod matrix,
- flanger, chorus, phaser, dub delay, space, greyhole), 2 = tier 1 + the physical-model voices (pluck, e-guitar,
- brass, flute, bowed). Switching tier is the only time a patch reloads a binary.
- '32bars', '1/16': phrase-long or synced mod
- the knobs no bass recipe moves (260 sections of all five moods, scanned 12-07): the bass slot plays them as constants
- the knobs no lead recipe moves (168 uni1_b parts over 260 sections of all five moods, scanned 12-07), played as these constants
- savi 12-07 (mrmustard: "start the midbass rewrite... each must sound the same"): the knobs no midbass/midbass_ans recipe moves
- (1085 parts over 1507 sections of both poles, scanned 12-07), played as these constants by the uni2 slots
- the mod bank stays live: one midbass in ~250 rides modSet
- savi 12-07 (mrmustard: "take the saving from the bass slot's math"): a slot built for one role folds the knobs its role never moves into constants, so Faust drops those blocks from the binary
- savi 11-29 (mrmustard: "make the voices it sheds cheaper, uni2_a first"): parabolic sine for the slow mod sines, Pade tanh in the voice's saturators; -37 dB from exact, 21% cheaper
- savi 12-06 (mrmustard: "cut that slot's math"): every pow(2, x) ran Math.pow per sample (pitch, cutoff, detune); a 2^frac polynomial times an integer shift runs instead (0.0002 cents)
- savi 12-06 (mrmustard: "cut that slot's math, every part kept"): the fm operator and its feedback ran two Math.sin calls per sample; a corrected parabola (0.1% from exact) runs instead
- the post fx sit after every lane is summed, so only the free-running sources reach them (xlfo1-3, chaos, steps);
- a note-bound source (env, vel, key, lfo1/2 per lane) reads 0 here
- savi 12-06 (mrmustard: "optimise the math"): osc2 and its fm envelope run only while osc2 is in the mix; a lead with osc2_mix 0 paid a whole fm operator per voice for silence
- savi 12-06 (mrmustard: "optimise the math"): the svf modes and the formant bank run one trig-free TPT state-variable core;
- tan comes from its [3/2] Pade (0.2% to 0.4 SR), so no tan or division chain runs per sample per filter
- savi 12-06 (mrmustard: "optimise the math"): mid/side. L and R differ only by the unison spread, so the full chain runs once on the mid;
- the side runs the filter alone, at the drive's small-signal gain, and only while unison is on: a voice without unison pays one chain, not two
- savi 12-06 (mrmustard: optimise the math): a flat shelf runs no biquad
- savi 12-06 (merkaba.yml "smeared bass mids"): only the band above the split is smeared by an allpass disperser and mixed back low; the band under it stays clean
- wet 0 adds exact silence
- savi 11-27 (mrmustard "fix the relative volumes of everything"): the slow leveller. c_lv = this voice's target RMS (0 = off);
- a 4 s power follower, held while the voice is silent so a rest never pumps it up, eased over 3 s, clamped to +-12 dB

### studio/rack.py (from studio/rack.py)
- --- the kit module: Kit as a plain class driven by the rack
- lanmower 11-24 "most sounds inaudible": every dropped-and-rebuilt wasm instance reserved fresh memory until the worklet hit
- "WebAssembly.instantiate(): Out of memory" (bass and sweep on their page). The rack keeps instances: the kit never drops a track voice
- mrmustard 11-25 "as few wasm instances as you can, ideally one": the kit's tracks are parts of the rack's ONE instance (Host)
- a track is a part of the ONE instance\n' + kproc[_b:]
- the ONE instance computes every part; the Faust clock places every hit\n' + kproc[_b:]
- [offset, id, token]', '    const due = this.due ??= []; due.length = 0;   // [offset, id, token]'),
- the Faust chain\'s knobs, once per hit'),
- the velocity\'s one-pole lowpass: softer hits darker\n', '')):
- savi 11-27 (mrmustard "no hit is worked out in JS"): the lane's setup strike rolls no dice and pans nothing: Faust's lane does both per hit
- rational tanh: no exp per sample
- --- the voice module: preview's Voice as a plain class (studio/synth_host.py's transform)
- 11-26: the rack's two voice/kit banks (live-band.yml hits, studio/voices.json); setlist.yml is gone
- mrmustard 11-25 "combine the rack's Faust parts into one wasm instance": every drum track and every melodic voice of the set
- compiles into ONE Faust program (each in its own environment and hgroup), so the page makes ONE wasm instance and ONE memory
- [key, kind, model/voice, code, nin, lanes, curved]
- savi 11-27 (mrmustard "we dont want parts in js"): a curved knob is a smoothed slider, no longer an input JS ramps sample by sample.
- JS writes the target once when it changes; Faust glides it with a one-pole whose time constant is the old ramp (128 samples),
- so its first step is the old linear ramp's slope and it never jumps further than the old ramp did
- savi 12-07: voices no recipe ever modulates (260 sections of all five moods scanned): built without the four-lfo mod bank
- mrmustard 11-25 "leave as much room for the synth": dawdreamer timed each voice's own reverb at up to 72% of it (sweep 1.38 -> 0.38 % of a core);
- every voice now sends into ONE shared reverb (a convolver on the rack's 5th output), its own wet level the send
- the knobs are sliders now: only the lanes' notes come in
- every knob a live input; scripts/lib/data/patchbay.json says which part plays which slot
- mrmustard 11-26 "all the music code, including the driving of notes and beats, must sit in faust so there's no sync loss":
- every drum part is driven by studio/inst/seq.py's sample clock; its two inputs carry only the score (table index, value)
- keeps the one clock counting when every drum sleeps\n'
- savi 11-27: each hit pan, rolled in the lane, constant power\nqrs(v) = select2((v < 0.6) & (qga > 0), qroom, max(qroom, qga)) with { qroom = nentry("q_room", 0, 0, 1, 0.0001); qga = nentry("q_ga", 0, 0, 1, 0.0001); };   // savi 11-27: the drum own room send: a ghost (soft hit) breathes in by q_ga, full hits by q_room\nqsend(v) = _, _ <: _, _, *(qrs(v)), *(qrs(v));\nqf(QV, g, v, age, pn) = QV(g, v) : kchainv(v) : par(c, 2, *(qamp(v, age))) : qpan(pn) : qsend(v);\nqfm(QV, g, v, age, pn) = QV(g, v) : (_, !) : kdrv : kbody : kair : klpv(v) : khpf : *(qamp(v, age)) <: qpan(pn) : qsend(v);   // savi 12-06: a drum whose synth ends <: _,_ is mono, so its chain runs once\n'
- savi 11-27: a drum part's outs: dry L/R, then its own room send L/R
- 4, _e['meta']['size']))
- 4, _e['meta']['size'], sorted(_ui.get(0, {}))))
- 4, 'B')
- mrmustard 11-28 "if there's any math that does the same thing and is cheaper, use it": Faust's wasm calls sin/cos/tan/
- tanh/exp/log/log10/pow as JS imports, ~148 calls a sample. studio/fastmath/build.mjs is the same functions as wasm,
- bit-identical in f32 on 300k inputs each; a 20k-call probe at start links whichever this browser runs faster
- (V8: wasm ~3x faster per call, rack -22% in chrome; JavaScriptCore: Math stays).
- the page's probe (setup: fmProbe) decides; the worklet has no clock fine enough to time it here
- ONE wasm instance: every drum track and melodic voice of the set lives in it (studio/rack.py)
- a claimed universal slot: its own instance and memory, dropped with the part
- savi 12-06 (mrmustard: "some elements are naively boosted and dimmed"): the kick's loudness, held, is the mix's reference; each part rides toward its role's level against it
- a melodic part: preview's Voice, its notes written into the ONE instance's inputs
- back to the pool, reused on the next claim
- its gates fall: a dropped part goes quiet
- a knob's target, once when it changes: its Faust slider glides
- a slot computes in its own instance once a block; resting (4 s after its last note) it costs nothing and is cleared for a clean restart
- the ride: the part's loudness held over 21 ms windows, read against the kick's every 0.17 s; each step reads its loudest 21 ms, and skips steps more than 10 dB under the part's recent peak (falling 0.5 dB a step), so the gaps between notes and a riser's quiet start never pull it up; it moves a tenth of the gap, at most 0.75 dB a step,
- only outside a 2 dB band (a swell stays a swell), and comes down fast, up to 3 dB a step, once it is more than 6 dB hot, only while it sounds and the kick has played in the last 2 s; a part with no role keeps its gain
- a part whose state blew up (NaN) used to read "running" at -99 dB forever: now the instance clears and says so
- lightest loss first; bass and drums never shed
- mrmustard 11-25: a replaced rack lets go of its one instance
- returning false lets the browser collect this processor and its one instance
- the tab remembers how many it had to rest, so a restarted rack starts there
- savi 11-26 (mrmustard: "more lenient on slower devices"): a touch device keeps two melodic parts awake, bass and drums always
- savi 11-26: way over budget rests three a second, no 3 s wait
- savi 11-26 (mrmustard "the driving of notes and beats must sit in faust"): the Faust clock (studio/inst/seq.py) decides
- every drum hit on its own sample counter. Here only the score goes in: each window's origin as a sample on that counter,
- its 16th in samples, its table bank, and each lane's steps (0 rest, velocity, +2 dub throw) through the lane's two inputs.
- the room clock moved: follow it past 3 ms, never chase a sample
- savi 11-27: the hit's dice are Faust's; JS hands only the track's dials
- the kick never wanders off the sub
- a held step: the Faust ring stays quiet here
- the lane's sound: its main take, set once, then Faust plays it
- a new sound: the lane records afresh
- a drum sleeps once its own take is 60 dB down: from its decay knobs where the model is known (snare, hat), else its measured length
- savi 11-27: each drum's room send is its Faust outs 3/4 (decided per hit in Faust: a ghost breathes in by q_ga); JS only sums the bus
- drums: an index pointer instead of shift() over the score queue
- the kit's JS scheduler stands down: the Faust clock decides every hit
- savi 11-26 (mrmustard "the driving of notes ... must sit in faust"): the part's notes are decided by the Faust clock
- (studio/inst/seq.py qmelK). Here the score goes in through the first input pair; the wake gate stays (knob glides are Faust sliders).
- no room clock yet: wait, never guess the origin
- savi 12-06 (grouch.yml: a triplet run of six against the 4/4): grid = steps per beat, 4 sixteenths, 6 sixteenth-triplets
- a loop that began long ago: the same phase, one loop back, so the clock's numbers stay small
- follow the room clock past 3 ms
- a part's release tail: 1.6 s after its last note it sleeps
- savi 11-27: a knob's target goes to its Faust slider once when it changes; Faust glides it (no JS ramp)
- resting keeps its score: the Faust clock just pauses with it'),
- mrmustard 11-28 "any math that does the same thing and is cheaper": times 20k sin calls through Math and through the rack's
- wasm math (studio/fastmath) on this browser, once; the worklet links the faster (V8 ~3x per call, JavaScriptCore keeps Math)
- the ONE compiled module, shared by every rack in this tab
- mrmustard 11-25 "we dont hear the new music yet": a rebuilt rack keeps its tab's AudioContext, so the worklet is keyed by its own hash: new code registers fresh, no reload
- mrmustard 11-25 "we must fix our setup so we stop hearing old racks and music": every rack registers its shutdown here,
- and a new one shuts all older ones in this tab before it starts, so only the newest rack ever plays or holds memory
- mrmustard 11-25 "musics dead": the rack can report loud while nothing reaches the speakers, or hang loading with no node: an ear on the rack's own output catches both
- a load that failed (a freed rack's memory is collected a moment later): try again in 4 s, up to 6 times
- mrmustard 11-25 "do your own resets instead of asking for page reloads, make it automatic if things die": the WATCHDOG.
- every 2 s on every tab: a suspended AudioContext is resumed; a rack that errored, stopped reporting (8 s), stopped
- hitting drums it has (20 s) or went fully silent while it should play (20 s) tears its worklet down and starts a fresh
- one on the same compiled module, at most once per 15 s; restarts and the last reason show in the readout
- the drums are parts of RACK below\n') + '\nconst RACK = ' + json.dumps(RACKWASM) + ';\nconst VOICES = ' + json.dumps(voices) + ';\nconst TEST = "f1 . f1 .";\nconst PROC_NAME = "coral-rack-' + __import__('hashlib').sha1((kproc + vproc + rack + RACKWASM['wasm'][:64] + json.dumps(voices, sort_keys=True)).encode()).hexdigest()[:10] + '";\nconst PROC = `\n'

## Comments moved out of code (sync 2f357a66 -> 03b76963)
Comment prose from the upstream files this sync brought in, verbatim. Check a note against the code before relying on it.

### scripts/live/gen/arrange.js (from scripts/live/gen/arrange.js)
- savi 12-07 (mrmustard: one shared rounding/clamp path)
- savi 12-06 (lanmower's savi, merkaba study): the steps every bass lane leaves empty, per bar, so hand drums and off-grid rolls sit where no bass transient marks the 16ths
- savi 12-06: the lead survives the cap wherever the mood says it leads
- savi 12-07 (mrmustard: rows 9-12: long filter journeys, the hook returns, a kickless break with a stronger return, staged DJ intro/outro)

### scripts/live/gen/index.js (from scripts/live/gen/index.js)
- savi 12-07 (mrmustard: one shared rounding/clamp path)
- savi 12-07 (mrmustard: one bass-line reader)
- savi 12-07 (mrmustard: "a driving kick/snare 4 on the floor, which we're never getting"): lock, groove and peak drive on a four-on-the-floor kick; the turns, vacuums and stack cut their holes after
- savi 12-06 (grouch.yml "dub siren whoop"): a folded sine swept up, megaphone high-pass, a short tempo echo
- Shepard riser: three sines an octave apart climb in Faust, the top one fading as a new one enters at the bottom; held the whole break
- savi 12-07 (mrmustard: psy answers the bass): every driving section answers
- savi 12-07 (mrmustard: "make the psy call-and-response audible in the driving sections, the way I want psy to answer the bass"): in lock, groove and peak the effects
- come twice as often and land in the gap after the bass's last note of that bar, so each throw answers the line it follows; the effect plays 6 dB hotter there
- savi 12-07 (mrmustard: psy answers the bass, audibly): one answer every 2 bars in lock and groove, and in the peaks of sparse tracks, which have the gaps and the load room   // savi 12-07: the peak is already full, its psy keeps the gap placement and the lift but not the doubled rate: dirty-hippy peak 2 ran 31.8-36.6% doubled
- savi 12-07 (mrmustard: psy answers the bass): no room after the last note: the answer takes the latest gap after a bass note, never over the bass
- grouch.yml adapt: sweep 12+12*energy semis, echo beat/8, take by energy, wider room in the break
- savi 12-07: a bubble rises from below its note, so no texture lifts its floor over its own
- a ghost drag before 2 or 4, a 16th fill on every 4th bar's last beat, a crescendo roll on every 8th, and the break ends on a two-bar snare roll into the drop
- a fill only on a 32-bar phrase's last bar, a roll only on a 64-bar one, no drags or ghosts (~97% straight)
- mrmustard 11-28 "95% of the tracks must center around their snare build": a break into the peak always carries the snare build, even when its kit dealt no snare lane
- savi 12-06 (grouch.yml "dub delay accelerating into a pad"): over a groove or peak's last two bars the hook's echo time falls to a quarter and its feedback and send climb, so the throw speeds up and smears into a wash; deeper with energy
- savi 12-07: zapfx kept: restraint was dropping the psy effects in 19 of 36 driving sections
- savi 12-07 (mrmustard: psy answers the bass): the answer plays in the bass's gaps, so restraint no longer counts or drops it
- savi 12-07 (mrmustard: leads actually trading phrases): in groove and peak the hook and its answer take 2- or 4-bar turns, never together; with no answer voice of its own the answer's turns ride the hook's voice in its colour
- savi 12-07 (mrmustard: leads actually trading phrases): with no answer voice at the peak, the hook answers itself, displaced, in its answer colour
- savi 12-06 (lanmower's savi: the answer lead reached the mix in 5 of 61 sections): when arranging drops the answer but keeps the hook, the answer's bars play through the hook's own voice in the bars the hook rests, so the two still trade at no extra voice
- mrmustard 11-28 "groove is really naive": 64 identical bars. AB-AC phrase memory on the drums in groove and peak:
- bar 2 of each 4 answers on the hat, bar 4 turns over with a hat pickup and a ghost snare, every 8th an open hat lift;
- which steps move is dealt per track seed, so tracks differ
- mrmustard 11-28 "we got no snare, that should be rarer than 5% of the time": a lock, groove or peak that came out of
- every pass above with no snare hit gets the straight backbeat (2 and 4) back on every bar
- savi 12-06 (grouch.yml "plain sine ... ending in a triplet run of six notes against the 4/4"): the rack plays this part on a 6-per-beat grid
- savi 12-07 (arrangement list, mrmustard "fix all of them"): DJ intro/outro, lead/bass interlock, 16-bar turnarounds
- a DJ can mix in and out on the kick: intro and outro keep four-on-the-floor, and the intro's first 16 bars are drums and bass alone
- the lead plays in the bass's gaps: a lead note on a bass onset moves to the next free step of its bar, or rests
- a turnaround closes every 16-bar phrase of the driving sections: the snare rolls 12, 14, 15 into the next one
- savi 12-07 (mrmustard: 8-bar turnarounds): a track that keeps its floor turns bar 8 of each 8 with a snare pickup, longer as the energy rises
- savi 12-07 (mrmustard: "dry and wet reverbs mixed in a phrase talking to each other like instruments talking"; measured in gaudi & grouch "distance": mid width trades 0.28 / 0.43 per 8-bar phrase and opens to 0.7 in the breaks):
- in the driving sections the melodic parts take turns in the room: one half steps into its reverb for an 8-bar phrase while the other plays dry, then they swap
- savi 12-07 (mrmustard: "the same naive echo material over every track"): no melodic part keeps a standing echo: one without a throw gesture rests at a 3% send
- savi 12-07 (mrmustard: rows 9-12 arrangement journeys)
- savi 12-07 (mrmustard: psy answers the bass, audibly): reseated after the bass's last edits
- savi 12-07 (mrmustard: glides are rare in the genre, "a meaningful part of the arrangement and very seldomly used, not even most tracks"): about one track in eight owns a glide, and only its last slide into the next section survives
- savi 12-07 (mrmustard "the pad takes the screech's place at grouch's peak. every other part stays"): a mood's guide row melody.peak_pad seats a held chord pad
- in the voices it names. chords move by the mood's own scale, one per phrase, held bar to bar; the pad rides as role "pad" in mix.js, loud enough to fill the floor
- savi 12-06 (mrmustard: lift the lead into the mids): a mood with melody.lead_rest lets its lead rest a phrase at a time at that share of the others' odds and never counts toward max_together
- savi 12-07 (mrmustard: "a driving kick/snare 4 on the floor"): 95% of tracks keep every kick and turn bar 8 with a snare pickup; the rest drop it
- savi 12-06 (mrmustard: call and response as deep as the artists'): a borrowed answer bar is the hook voice in another colour: its filter opens and its resonance drops for that bar, by how talkative the mood is; no extra voice
- savi 12-07 (mrmustard: "most sounds in this genre repeats out to a sequence like a beat-box type of thing where it 'all comes together' eventually, and the snare leads it all"): the lock builds like a beatbox: kick and snare first, then one loop in every 8 bars in a seeded order, each brought in by a snare pickup in the bar before
- groove carries the build on: the kit and bass stay, the melodic loops come in one every 16 bars, so the whole track comes together only at the peak
- savi 12-07 (mrmustard: "the usual arrangements that then repeat to make it all make sense, it sounds random ... no strong snare work ... driving basslines"):
- the phrase machine. in lock, groove and peak a track is a few short cells that repeat: every percussion lane loops its first 1 or 2 bars,
- the snare holds a hard backbeat on 2 and 4 under its cell, the bass plays a call bar and an answer bar over and over; only the turnaround
- (the last bar of each 4, its back half) and the 8th bar keep what the generator wrote, so fills and changes land where a dj expects them.
- the bass voice trades with the line: call bar on one palette bass, answer bar on another
- blocks run A A B A: the third 8-bar block of every 32 takes its cell from its own first bars, then the fourth returns to A
- a hat cell keeps its offbeat 8ths and at most hat_extra other hits a bar: the driving pulse, not a 16th spray (it also eases the rack)
- the push rides only peaks without the answer midbass, which already fills the 16ths and the rack

### studio/inst/kit.py (from studio/inst/kit.py)
- kick, snare and hat hits are generated by Faust synths in a DawDreamer RenderEngine (DD_SYNTH); every other
- velocity: gain = vel ** vel_curve; ghosts (vel < 0.7) are also low-passed and shortened -> softer AND darker;
- the space is one Faust program generated from the params (only the stages in use), automated per sample:
- 2)
- 2)
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- exp(0-t/T) as a one-pole: the exp runs at control rate (faustdoc: optimizing)
- mrmustard 11-28: shorter, drier: wires ring about half as long
- savi 11-27 (mrmustard): ~19% shared by both ears; 40% overshot to -2.8/-3.1 dB side, this aims at the ~-1.3 reference
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- exp(0-t/T) as a one-pole: the exp runs at control rate (faustdoc: optimizing)
- savi 12-06 (mrmustard "make the hats cheaper"): one filter bank for the middle, the ears split by one cheap high-passed side;   // savi 11-27 (mrmustard): ~19% shared by both ears; 40% overshot to -2.8/-3.1 dB side, this aims at the ~-1.3 reference
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- savi 11-27 (mrmustard): ~19% shared by both ears; 40% overshot to -2.8/-3.1 dB side, this aims at the ~-1.3 reference
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- exp(0-t/T) as a one-pole: the exp runs at control rate (faustdoc: optimizing)
- brief 11-26 3-stage hit: click 0-6 ms, body 6-45 ms, then this chamber air 45-130 ms
- savi 12-07 (mrmustard: "math way more efficient"): st 0 makes both ears the same chain, so it runs once
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- exp(0-t/T) as a one-pole: the exp runs at control rate (faustdoc: optimizing)
- savi 12-06 (mrmustard "make the hats cheaper"): one filter bank for the middle, the ears split by one cheap high-passed side;   // savi 11-27 (mrmustard): ~19% shared by both ears; 40% overshot to -2.8/-3.1 dB side, this aims at the ~-1.3 reference
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- savi 11-27 (mrmustard): ~50% shared grains (19% left it 0.5 dB wide): track three's shaker-only intro/break read +0.1 dB side above 5 kHz
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- exp(0-t/T) as a one-pole: the exp runs at control rate (faustdoc: optimizing)
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes

### studio/rack.py (from studio/rack.py)
- --- the kit module: Kit as a plain class driven by the rack
- lanmower 11-24 "most sounds inaudible": every dropped-and-rebuilt wasm instance reserved fresh memory until the worklet hit
- "WebAssembly.instantiate(): Out of memory" (bass and sweep on their page). The rack keeps instances: the kit never drops a track voice
- mrmustard 11-25 "as few wasm instances as you can, ideally one": the kit's tracks are parts of the rack's ONE instance (Host)
- a track is a part of the ONE instance\n' + kproc[_b:]
- the ONE instance computes every part; the Faust clock places every hit\n' + kproc[_b:]
- [offset, id, token]', '    const due = this.due ??= []; due.length = 0;   // [offset, id, token]'),
- the Faust chain\'s knobs, once per hit'),
- the velocity\'s one-pole lowpass: softer hits darker\n', '')):
- savi 11-27 (mrmustard "no hit is worked out in JS"): the lane's setup strike rolls no dice and pans nothing: Faust's lane does both per hit
- rational tanh: no exp per sample
- --- the voice module: preview's Voice as a plain class (studio/synth_host.py's transform)
- 11-26: the rack's two voice/kit banks (live-band.yml hits, studio/voices.json); setlist.yml is gone
- mrmustard 11-25 "combine the rack's Faust parts into one wasm instance": every drum track and every melodic voice of the set
- compiles into ONE Faust program (each in its own environment and hgroup), so the page makes ONE wasm instance and ONE memory
- [key, kind, model/voice, code, nin, lanes, curved]
- savi 11-27 (mrmustard "we dont want parts in js"): a curved knob is a smoothed slider, no longer an input JS ramps sample by sample.
- JS writes the target once when it changes; Faust glides it with a one-pole whose time constant is the old ramp (128 samples),
- so its first step is the old linear ramp's slope and it never jumps further than the old ramp did
- savi 12-07: voices no recipe ever modulates (260 sections of all five moods scanned): built without the four-lfo mod bank
- mrmustard 11-25 "leave as much room for the synth": dawdreamer timed each voice's own reverb at up to 72% of it (sweep 1.38 -> 0.38 % of a core);
- every voice now sends into ONE shared reverb (a convolver on the rack's 5th output), its own wet level the send
- the knobs are sliders now: only the lanes' notes come in
- every knob a live input; scripts/lib/data/patchbay.json says which part plays which slot
- mrmustard 11-26 "all the music code, including the driving of notes and beats, must sit in faust so there's no sync loss":
- every drum part is driven by studio/inst/seq.py's sample clock; its two inputs carry only the score (table index, value)
- keeps the one clock counting when every drum sleeps\n'
- savi 11-27: each hit pan, rolled in the lane, constant power\nqrs(v) = select2((v < 0.6) & (qga > 0), qroom, max(qroom, qga)) with { qroom = nentry("q_room", 0, 0, 1, 0.0001); qga = nentry("q_ga", 0, 0, 1, 0.0001); };   // savi 11-27: the drum own room send: a ghost (soft hit) breathes in by q_ga, full hits by q_room\nqsend(v) = _, _ <: _, _, *(qrs(v)), *(qrs(v));\nqf(QV, g, v, age, pn) = QV(g, v) : kchainv(v) : par(c, 2, *(qamp(v, age))) : qpan(pn) : qsend(v);\nqfm(QV, g, v, age, pn) = QV(g, v) : (_, !) : kdrv : kbody : kair : klpv(v) : khpf : *(qamp(v, age)) <: qpan(pn) : qsend(v);   // savi 12-06: a drum whose synth ends <: _,_ is mono, so its chain runs once\n'
- savi 11-27: a drum part's outs: dry L/R, then its own room send L/R
- 4, _e['meta']['size']))
- 4, _e['meta']['size'], sorted(_ui.get(0, {}))))
- 4, 'B')
- mrmustard 11-28 "if there's any math that does the same thing and is cheaper, use it": Faust's wasm calls sin/cos/tan/
- tanh/exp/log/log10/pow as JS imports, ~148 calls a sample. studio/fastmath/build.mjs is the same functions as wasm,
- bit-identical in f32 on 300k inputs each; a 20k-call probe at start links whichever this browser runs faster
- (V8: wasm ~3x faster per call, rack -22% in chrome; JavaScriptCore: Math stays).
- the page's probe (setup: fmProbe) decides; the worklet has no clock fine enough to time it here
- ONE wasm instance: every drum track and melodic voice of the set lives in it (studio/rack.py)
- a claimed universal slot: its own instance and memory, dropped with the part
- savi 12-06 (mrmustard: "some elements are naively boosted and dimmed"): the kick's loudness, held, is the mix's reference; each part rides toward its role's level against it
- a melodic part: preview's Voice, its notes written into the ONE instance's inputs
- back to the pool, reused on the next claim
- its gates fall: a dropped part goes quiet
- a knob's target, once when it changes: its Faust slider glides
- a slot computes in its own instance once a block; resting (4 s after its last note) it costs nothing and is cleared for a clean restart
- the ride: the part's loudness held over 21 ms windows, read against the kick's every 0.17 s; each step reads its loudest 21 ms, and skips steps more than 10 dB under the part's recent peak (falling 0.5 dB a step), so the gaps between notes and a riser's quiet start never pull it up; it moves a tenth of the gap, at most 0.75 dB a step,
- only outside a 2 dB band (a swell stays a swell), and comes down fast, up to 3 dB a step, once it is more than 6 dB hot, only while it sounds and the kick has played in the last 2 s; a part with no role keeps its gain
- a part whose state blew up (NaN) used to read "running" at -99 dB forever: now the instance clears and says so
- lightest loss first; bass and drums never shed
- mrmustard 11-25: a replaced rack lets go of its one instance
- returning false lets the browser collect this processor and its one instance
- the tab remembers how many it had to rest, so a restarted rack starts there
- savi 11-26 (mrmustard: "more lenient on slower devices"): a touch device keeps two melodic parts awake, bass and drums always
- savi 11-26: way over budget rests three a second, no 3 s wait
- savi 11-26 (mrmustard "the driving of notes and beats must sit in faust"): the Faust clock (studio/inst/seq.py) decides
- every drum hit on its own sample counter. Here only the score goes in: each window's origin as a sample on that counter,
- its 16th in samples, its table bank, and each lane's steps (0 rest, velocity, +2 dub throw) through the lane's two inputs.
- the room clock moved: follow it past 3 ms, never chase a sample
- savi 11-27: the hit's dice are Faust's; JS hands only the track's dials
- the kick never wanders off the sub
- a held step: the Faust ring stays quiet here
- the lane's sound: its main take, set once, then Faust plays it
- a new sound: the lane records afresh
- a drum sleeps once its own take is 60 dB down: from its decay knobs where the model is known (snare, hat), else its measured length
- savi 11-27: each drum's room send is its Faust outs 3/4 (decided per hit in Faust: a ghost breathes in by q_ga); JS only sums the bus
- drums: an index pointer instead of shift() over the score queue
- the kit's JS scheduler stands down: the Faust clock decides every hit
- savi 11-26 (mrmustard "the driving of notes ... must sit in faust"): the part's notes are decided by the Faust clock
- (studio/inst/seq.py qmelK). Here the score goes in through the first input pair; the wake gate stays (knob glides are Faust sliders).
- no room clock yet: wait, never guess the origin
- savi 12-06 (grouch.yml: a triplet run of six against the 4/4): grid = steps per beat, 4 sixteenths, 6 sixteenth-triplets
- a loop that began long ago: the same phase, one loop back, so the clock's numbers stay small
- follow the room clock past 3 ms
- a part's release tail: 1.6 s after its last note it sleeps
- savi 11-27: a knob's target goes to its Faust slider once when it changes; Faust glides it (no JS ramp)
- resting keeps its score: the Faust clock just pauses with it'),
- mrmustard 11-28 "any math that does the same thing and is cheaper": times 20k sin calls through Math and through the rack's
- wasm math (studio/fastmath) on this browser, once; the worklet links the faster (V8 ~3x per call, JavaScriptCore keeps Math)
- the ONE compiled module, shared by every rack in this tab
- mrmustard 11-25 "we dont hear the new music yet": a rebuilt rack keeps its tab's AudioContext, so the worklet is keyed by its own hash: new code registers fresh, no reload
- mrmustard 11-25 "we must fix our setup so we stop hearing old racks and music": every rack registers its shutdown here,
- and a new one shuts all older ones in this tab before it starts, so only the newest rack ever plays or holds memory
- mrmustard 11-25 "musics dead": the rack can report loud while nothing reaches the speakers, or hang loading with no node: an ear on the rack's own output catches both
- a load that failed (a freed rack's memory is collected a moment later): try again in 4 s, up to 6 times
- mrmustard 11-25 "do your own resets instead of asking for page reloads, make it automatic if things die": the WATCHDOG.
- every 2 s on every tab: a suspended AudioContext is resumed; a rack that errored, stopped reporting (8 s), stopped
- hitting drums it has (20 s) or went fully silent while it should play (20 s) tears its worklet down and starts a fresh
- one on the same compiled module, at most once per 15 s; restarts and the last reason show in the readout
- the drums are parts of RACK below\n') + '\nconst RACK = ' + json.dumps(RACKWASM) + ';\nconst VOICES = ' + json.dumps(voices) + ';\nconst TEST = "f1 . f1 .";\nconst PROC_NAME = "coral-rack-' + __import__('hashlib').sha1((kproc + vproc + rack + RACKWASM['wasm'][:64] + json.dumps(voices, sort_keys=True)).encode()).hexdigest()[:10] + '";\nconst PROC = `\n'

### scripts/live/director.js (from scripts/live/gen-band.js)
- the generator loads after arrival, only on the machine that runs the band: off the join set
- savi 12-07 (mrmustard: one shared rounding/clamp path)
- savi 12-06 (mrmustard: adaptivity, not hard-coding): hat and snare trims are fitted planes over the track's own axes [1, weather, pulse, lowend, density]; centred at 0.5 for hats, raw for the snare
- savi 12-06 (grouch.yml warped delay hits): bus echo time bends per hit, depth from energy
- savi 12-07 (mrmustard: find grouch's cost in its trade lane): a plucked lane with no echo or reverb is silent ~5 decays after its last note; it sleeps then instead of 4 s, so a trading answer rests between its turns
- savi 12-06 (mrmustard): clean, plucked basses: no tape, drive or squelch, a fast attack and a short body
- savi 12-06: a send below -36 dB is unheard but still runs its whole effect: 3208's lead ran a full reverb at 1% wet
- savi 12-07 (cleanup): the hat's six level rules (kick ratio, lock level, axis trim, top lift, section, material) are one gain list, multiplied in order, applied once
- savi 12-06: the call and answer step through their palettes like the bass
- savi 12-06: one part per voice, the sub first, then the cheapest free song voice, a uni slot last: a beatbox call, a lite bass and the sub all asked for bass_song13 and the rack stalled at 493%

### studio/offline/partoff.mjs (from studio/offline/partoff.mjs)
- studio/offline/partoff.mjs: CAP=x.json node partoff.mjs — the whole rack's cost with each awake part shed in turn (median block x blocks), base before and after

### studio/offline/songcheck.mjs (from studio/offline/songcheck.mjs)
- studio/offline/songcheck.mjs: CYCLE=n node songcheck.mjs — renders every section of one whole track on this tree's rack
- and checks the output: no NaN/Inf, no sample past ±4, no silent second where the section should play. Exit 1 on a fault.

### Upstream sync checklist
- rack.py reads scripts/lib/data/live-band.yml as a whole file. Upstream keeps merging a header skip (split('\\n', 1)[1]) that breaks the rack build; the band file has no header line.
- held.py was deleted upstream and then restored and deleted again. Check that studio/inst/held.py matches upstream before copying.

## Comments moved out of code (sync 9ca7a9d7 -> e736044c)
Comment prose from the upstream files this sync brought in, verbatim. Check a note against the code before relying on it.

### scripts/live/gen/index.js (from scripts/live/gen/index.js)
- savi 12-07 (mrmustard: one shared rounding/clamp path)
- savi 12-07 (mrmustard: one bass-line reader)
- savi 12-07 (mrmustard: "a driving kick/snare 4 on the floor, which we're never getting"): lock, groove and peak drive on a four-on-the-floor kick; the turns, vacuums and stack cut their holes after
- savi 12-06 (grouch.yml "dub siren whoop"): a folded sine swept up, megaphone high-pass, a short tempo echo
- savi 12-09 (mrmustard: psy "about 50% there"): three new families
- Shepard riser: three sines an octave apart climb in Faust, the top one fading as a new one enters at the bottom; held the whole break
- savi 12-07 (mrmustard: psy answers the bass): every driving section answers
- savi 12-08 (mrmustard: "psy call-and-response that changes with the layout"): a track draws one pair of effects and the arc form decides
- how they talk across it: one calls alone early, the pair trades later, a section after the break replies with the order swapped, dub-out spaces them wide and wet
- savi 12-09: every break swells wet into the drop
- savi 12-07 (mrmustard: "make the psy call-and-response audible in the driving sections, the way I want psy to answer the bass"): in lock, groove and peak the effects
- come twice as often and land in the gap after the bass's last note of that bar, so each throw answers the line it follows; the effect plays 6 dB hotter there
- savi 12-07 (mrmustard: psy answers the bass, audibly): one answer every 2 bars in lock and groove, and in the peaks of sparse tracks, which have the gaps and the load room   // savi 12-07: the peak is already full, its psy keeps the gap placement and the lift but not the doubled rate: dirty-hippy peak 2 ran 31.8-36.6% doubled
- savi 12-09 (mrmustard: psy 50% there): a 4-bar sentence: call, call bent, answer up a 5th/octave/4th off the bass's last note, then a stutter turnaround
- savi 12-07 (mrmustard: psy answers the bass): no room after the last note: the answer takes the latest gap after a bass note, never over the bass
- grouch.yml adapt: sweep 12+12*energy semis, echo beat/8, take by energy, wider room in the break
- savi 12-09: the call dry and close, the answer wet and flung wide; the ramp line had been swallowed by this comment
- savi 12-09 round 2: the turnaround's echo freezes and rings into the next call, then lets go
- savi 12-09 round 2: the call sits close in a small room, the answer answers from far off in the trees
- savi 12-07: a bubble rises from below its note, so no texture lifts its floor over its own
- a ghost drag before 2 or 4, a 16th fill on every 4th bar's last beat, a crescendo roll on every 8th, and the break ends on a two-bar snare roll into the drop
- a fill only on a 32-bar phrase's last bar, a roll only on a 64-bar one, no drags or ghosts (~97% straight)
- savi 12-09 (mrmustard: snares "should feature and drive tracks more often"): 16 intro bars of backbeat, an 8-bar build, a 4-bar break roll
- mrmustard 11-28 "95% of the tracks must center around their snare build": a break into the peak always carries the snare build, even when its kit dealt no snare lane
- savi 12-06 (grouch.yml "dub delay accelerating into a pad"): over a groove or peak's last two bars the hook's echo time falls to a quarter and its feedback and send climb, so the throw speeds up and smears into a wash; deeper with energy
- savi 12-07: zapfx kept: restraint was dropping the psy effects in 19 of 36 driving sections
- savi 12-07 (mrmustard: psy answers the bass): the answer plays in the bass's gaps, so restraint no longer counts or drops it
- savi 12-07 (mrmustard: leads actually trading phrases): in groove and peak the hook and its answer take 2- or 4-bar turns, never together; with no answer voice of its own the answer's turns ride the hook's voice in its colour
- savi 12-07 (mrmustard: leads actually trading phrases): with no answer voice at the peak, the hook answers itself, displaced, in its answer colour
- savi 12-06 (lanmower's savi: the answer lead reached the mix in 5 of 61 sections): when arranging drops the answer but keeps the hook, the answer's bars play through the hook's own voice in the bars the hook rests, so the two still trade at no extra voice
- mrmustard 11-28 "groove is really naive": 64 identical bars. AB-AC phrase memory on the drums in groove and peak:
- bar 2 of each 4 answers on the hat, bar 4 turns over with a hat pickup and a ghost snare, every 8th an open hat lift;
- which steps move is dealt per track seed, so tracks differ
- mrmustard 11-28 "we got no snare, that should be rarer than 5% of the time": a lock, groove or peak that came out of
- every pass above with no snare hit gets the straight backbeat (2 and 4) back on every bar
- savi 12-06 (grouch.yml "plain sine ... ending in a triplet run of six notes against the 4/4"): the rack plays this part on a 6-per-beat grid
- savi 12-07 (arrangement list, mrmustard "fix all of them"): DJ intro/outro, lead/bass interlock, 16-bar turnarounds
- a DJ can mix in and out on the kick: intro and outro keep four-on-the-floor, and the intro's first 16 bars are drums and bass alone
- the lead plays in the bass's gaps: a lead note on a bass onset moves to the next free step of its bar, or rests
- a turnaround closes every 16-bar phrase of the driving sections: the snare rolls 12, 14, 15 into the next one
- savi 12-07 (mrmustard: 8-bar turnarounds): a track that keeps its floor turns bar 8 of each 8 with a snare pickup, longer as the energy rises
- savi 12-07 (mrmustard: "dry and wet reverbs mixed in a phrase talking to each other like instruments talking"; measured in gaudi & grouch "distance": mid width trades 0.28 / 0.43 per 8-bar phrase and opens to 0.7 in the breaks):
- in the driving sections the melodic parts take turns in the room: one half steps into its reverb for an 8-bar phrase while the other plays dry, then they swap
- savi 12-07 (mrmustard: "the same naive echo material over every track"): no melodic part keeps a standing echo: one without a throw gesture rests at a 3% send
- savi 12-07 (mrmustard: rows 9-12 arrangement journeys)
- savi 12-07 (mrmustard: psy answers the bass, audibly): reseated after the bass's last edits
- savi 12-07 (mrmustard: glides are rare in the genre, "a meaningful part of the arrangement and very seldomly used, not even most tracks"): about one track in eight owns a glide, and only its last slide into the next section survives
- savi 12-07 (mrmustard "the pad takes the screech's place at grouch's peak. every other part stays"): a mood's guide row melody.peak_pad seats a held chord pad
- in the voices it names. chords move by the mood's own scale, one per phrase, held bar to bar; the pad rides as role "pad" in mix.js, loud enough to fill the floor
- savi 12-06 (mrmustard: lift the lead into the mids): a mood with melody.lead_rest lets its lead rest a phrase at a time at that share of the others' odds and never counts toward max_together
- savi 12-07 (mrmustard: "a driving kick/snare 4 on the floor"): 95% of tracks keep every kick and turn bar 8 with a snare pickup; the rest drop it
- savi 12-06 (mrmustard: call and response as deep as the artists'): a borrowed answer bar is the hook voice in another colour: its filter opens and its resonance drops for that bar, by how talkative the mood is; no extra voice
- savi 12-07 (mrmustard: "most sounds in this genre repeats out to a sequence like a beat-box type of thing where it 'all comes together' eventually, and the snare leads it all"): the lock builds like a beatbox: kick and snare first, then one loop in every 8 bars in a seeded order, each brought in by a snare pickup in the bar before
- groove carries the build on: the kit and bass stay, the melodic loops come in one every 16 bars, so the whole track comes together only at the peak
- savi 12-07 (mrmustard: "the usual arrangements that then repeat to make it all make sense, it sounds random ... no strong snare work ... driving basslines"):
- the phrase machine. in lock, groove and peak a track is a few short cells that repeat: every percussion lane loops its first 1 or 2 bars,
- the snare holds a hard backbeat on 2 and 4 under its cell, the bass plays a call bar and an answer bar over and over; only the turnaround
- (the last bar of each 4, its back half) and the 8th bar keep what the generator wrote, so fills and changes land where a dj expects them.
- the bass voice trades with the line: call bar on one palette bass, answer bar on another
- blocks run A A B A: the third 8-bar block of every 32 takes its cell from its own first bars, then the fourth returns to A
- a hat cell keeps its offbeat 8ths and at most hat_extra other hits a bar: the driving pulse, not a 16th spray (it also eases the rack)
- the push rides only peaks without the answer midbass, which already fills the 16ths and the rack

### scripts/live/gen/plan.js (from scripts/live/gen/plan.js)
- savi 12-07 (mrmustard: one shared rounding/clamp path)
- savi 12-07 (mrmustard: "get rid of the distinct artists and ranges ... focus on getting the entire creative range ... in-genre for grouch/dirty"):
- no presets picked by name. each track draws its own point between the genre's poles, a separate weight for every setting two levels deep,
- so its rhythm can sit near one pole, its bass near the other and its lead in between; every number stays inside what the poles span
- savi 12-06 (mrmustard: arrangement per mood, adaptive): each mood leans its track shapes by its own character: a holding mood burns slow and deep, a mutating one peaks late or never breaks, a sparse one goes ascetic
- savi 12-07 (mrmustard: "the sounds themselves are tropes repeated ad nauseum ... proper track-to-track variety without leaving the genre"):
- a track never takes a named voice whole. it breeds one: two in-genre voices from the palette, every number blended at its own point
- between them and nudged up to breed_jitter either way, wave shapes and modes from whichever parent leads; the result stays inside
- the space the palette's voices span, but no two tracks land on the same sound
- savi 12-07 (mrmustard: bubbles must read as bubbles): a track that doesn't own the bubble still voices its break bubbles from the palette, picked by material alone so no other draw moves
- savi 12-07 (mrmustard: "we need a breakthrough"): heard as 8-bit because hippy's and dawn's leads drew palette voices high-passed at 900 Hz over 500-800 Hz notes; every mood's lead now keeps its fundamental and its air
- savi 12-06 (mrmustard: lift grouch's and nervasystem's leads into 500 Hz-2 kHz): a mood's [low, high] band fits whatever palette voice its lead drew, the voice kept, its filters moved
- savi 12-07 (mrmustard breakthrough 4: one riff per track): each track draws one motif from its mood's character (lean degrees, step vs leap, hits) and every
- melodic part quotes it: the lead plays it, the answer plays it moved a 4th or 5th, the rest take its rotations, so the track repeats one idea and mutates it
- savi 12-08 (mrmustard: "vary rhythms and note selection per song"): each track draws its own groove for every melodic part: a hit count, how
- strictly the hits keep an even spread, and an accent grid from the genre's own pockets (straight, offbeat, 3-3-2, push, dub), so two tracks
- of one mood never share a riff's rhythm; the lead and its answer play the track's motif as written instead of re-picking notes from the pool
- savi 12-07 (mrmustard: grouch/dirty hippy grooves): a mood's character.rhythm.hands leans the hand-drum draw, 1 = as before
- savi 12-07 (mrmustard: "always-swingy ... swingy percussive random messes"): the genre drives mostly straight. a track swings
- only when its own draw says so (swing_odds, about one in five); the rest sit near straight with just the pole's pocket
- savi 12-07: measured gaudi & grouch "distance": hats sit within 5 ms of a straight grid: one track in twenty leans, lightly
- savi 12-06 (mrmustard: every track 210–290 bars): an arc with no length of its own still lands inside it
- savi 12-07 (mrmustard: DJ intro/outro): intro and outro never under 32 bars so elements can stage in and out every 8-16 bars
- savi 12-07 (mrmustard: Grouch's method, "takes"): outside the peak, each section re-voices one of the track's own parts with the palette take beside its own, seeded per section, never the same part twice running; the peak keeps the track's own voices

### scripts/live/gen/melody.js (from scripts/live/gen/melody.js)
- savi 12-07 (mrmustard: one shared rounding/clamp path)
- savi 12-07 (mrmustard: "the same naive echo material over every track"): a melodic part's echo is a dub throw, not a constant send: it plays
- nearly dry and opens on one phrase-end each 8 or 16 bars (dealt per track: cadence, where in the bar, how wet); about a quarter of tracks keep their leads dry
- savi 12-06: dawn and electrypnose lost their lead in low-energy lead sections; the talk turns thin it instead
- the section adds the lead itself where melody did not pick it, so it talks there too
- savi 12-06 (mrmustard: call and response "about 15% as detailed"): the answer always speaks; past its join odds it borrows the hook's voice
- one lead: the answer speaks in the bars the hook leaves open
- savi 12-07 (mrmustard's proof: the lead sits in the mids): the lead's whole line climbs by octaves until its middle note lands in its mood's band, whatever root the track drew

### studio/inst/kit.py (from studio/inst/kit.py)
- kick, snare and hat hits are generated by Faust synths in a DawDreamer RenderEngine (DD_SYNTH); every other
- velocity: gain = vel ** vel_curve; ghosts (vel < 0.7) are also low-passed and shortened -> softer AND darker;
- the space is one Faust program generated from the params (only the stages in use), automated per sample:
- 2)
- 2)
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- exp(0-t/T) as a one-pole: the exp runs at control rate (faustdoc: optimizing)
- mrmustard 11-28: shorter, drier: wires ring about half as long
- savi 11-27 (mrmustard): ~19% shared by both ears; 40% overshot to -2.8/-3.1 dB side, this aims at the ~-1.3 reference
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- exp(0-t/T) as a one-pole: the exp runs at control rate (faustdoc: optimizing)
- savi 12-06 (mrmustard "make the hats cheaper"): one filter bank for the middle, the ears split by one cheap high-passed side;   // savi 11-27 (mrmustard): ~19% shared by both ears; 40% overshot to -2.8/-3.1 dB side, this aims at the ~-1.3 reference
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- savi 11-27 (mrmustard): ~19% shared by both ears; 40% overshot to -2.8/-3.1 dB side, this aims at the ~-1.3 reference
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- exp(0-t/T) as a one-pole: the exp runs at control rate (faustdoc: optimizing)
- brief 11-26 3-stage hit: click 0-6 ms, body 6-45 ms, then this chamber air 45-130 ms
- savi 12-08: the clo..chi band as two state-variable bands; fi.bandpass(2) under a per-hit chi was unstable (nan in double, rounding noise in float), so dawdreamer and the rack never nulled
- savi 12-07 (mrmustard: "math way more efficient"): st 0 makes both ears the same chain, so it runs once
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- exp(0-t/T) as a one-pole: the exp runs at control rate (faustdoc: optimizing)
- savi 12-06 (mrmustard "make the hats cheaper"): one filter bank for the middle, the ears split by one cheap high-passed side;   // savi 11-27 (mrmustard): ~19% shared by both ears; 40% overshot to -2.8/-3.1 dB side, this aims at the ~-1.3 reference
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- savi 11-27 (mrmustard): ~50% shared grains (19% left it 0.5 dB wide): track three's shaker-only intro/break read +0.1 dB side above 5 kHz
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- exp(0-t/T) as a one-pole: the exp runs at control rate (faustdoc: optimizing)
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes

### scripts/live/director.js (from scripts/live/gen-band.js)
- the generator loads after arrival, only on the machine that runs the band: off the join set
- savi 12-07 (mrmustard: one shared rounding/clamp path)
- savi 12-09 (mrmustard: "snares not quite powerful enough"): every snare 3 dB up; the rack's -16 dB ceiling still cuts the loud ones   // savi 12-06 (mrmustard: adaptivity, not hard-coding): hat and snare trims are fitted planes over the track's own axes [1, weather, pulse, lowend, density]; centred at 0.5 for hats, raw for the snare
- savi 12-06 (grouch.yml warped delay hits): bus echo time bends per hit, depth from energy
- savi 12-07 (mrmustard: find grouch's cost in its trade lane): a plucked lane with no echo or reverb is silent ~5 decays after its last note; it sleeps then instead of 4 s, so a trading answer rests between its turns
- savi 12-06 (mrmustard): clean, plucked basses: no tape, drive or squelch, a fast attack and a short body
- savi 12-06: a send below -36 dB is unheard but still runs its whole effect: 3208's lead ran a full reverb at 1% wet
- savi 12-07 (cleanup): the hat's six level rules (kick ratio, lock level, axis trim, top lift, section, material) are one gain list, multiplied in order, applied once
- savi 12-06: the call and answer step through their palettes like the bass
- savi 12-06: one part per voice, the sub first, then the cheapest free song voice, a uni slot last: a beatbox call, a lite bass and the sub all asked for bass_song13 and the rack stalled at 493%

### studio/offline/nofmacpu.cpp (from studio/offline/nofmacpu.cpp)
- include <cstddef>

## Comments moved out of code (sync e736044c -> a8430abe)
### studio/offline/_capclip.mjs (from studio/offline/_capclip.mjs)

## Comments moved out of code (sync a8430abe -> 4c9e04eb)
Comment prose from the upstream files this sync brought in, verbatim. Faust trailing comments were removed from kit.py and uni_next.py. Check a note against the code before relying on it.

### scripts/live/gen/index.js
- savi 12-07 (mrmustard: one shared rounding/clamp path)
- savi 12-07 (mrmustard: one bass-line reader)
- savi 12-07 (mrmustard: "a driving kick/snare 4 on the floor, which we're never getting"): lock, groove and peak drive on a four-on-the-floor kick; the turns, vacuums and stack cut their holes after
- savi 12-06 (grouch.yml "dub siren whoop"): a folded sine swept up, megaphone high-pass, a short tempo echo
- savi 12-09 (mrmustard: psy "about 50% there"): three new families
- Shepard riser: three sines an octave apart climb in Faust, the top one fading as a new one enters at the bottom; held the whole break
- savi 12-07 (mrmustard: psy answers the bass): every driving section answers
- savi 12-08 (mrmustard: "psy call-and-response that changes with the layout"): a track draws one pair of effects and the arc form decides
- how they talk across it: one calls alone early, the pair trades later, a section after the break replies with the order swapped, dub-out spaces them wide and wet
- savi 12-09 round 4: intro and outro get a far-off wet call every 8 bars, answered from the trees   // savi 12-09: every break swells wet into the drop
- savi 12-07 (mrmustard: "make the psy call-and-response audible in the driving sections, the way I want psy to answer the bass"): in lock, groove and peak the effects
- come twice as often and land in the gap after the bass's last note of that bar, so each throw answers the line it follows; the effect plays 6 dB hotter there
- savi 12-07 (mrmustard: psy answers the bass, audibly): one answer every 2 bars in lock and groove, and in the peaks of sparse tracks, which have the gaps and the load room   // savi 12-07: the peak is already full, its psy keeps the gap placement and the lift but not the doubled rate: dirty-hippy peak 2 ran 31.8-36.6% doubled
- savi 12-09 round 4: a track talks in 4- or 8-bar sentences; the 8-bar one's second answer climbs a 3rd   // savi 12-09 (mrmustard: psy 50% there): a 4-bar sentence: call, call bent, answer up a 5th/octave/4th off the bass's last note, then a stutter turnaround
- savi 12-07 (mrmustard: psy answers the bass): no room after the last note: the answer takes the latest gap after a bass note, never over the bass
- savi 12-09 round 5: a one-note effect answers with a pickup from a step below, so the answer is a gesture, not a blip
- grouch.yml adapt: sweep 12+12*energy semis, echo beat/8, take by energy, wider room in the break
- savi 12-09 round 5: an effect keeps its own echo and room; the dialogue only adds wet on top (tape-doppler had lost its 0.9 echo to a flat 0.04)
- savi 12-09: the call dry and close, the answer wet and flung wide; the ramp line had been swallowed by this comment
- savi 12-09 round 2: the turnaround's echo freezes and rings into the next call, then lets go
- savi 12-09 round 3: the answer speaks in the second effect's own voice, not just its rhythm
- savi 12-09 round 3: the call echoes on 8ths, the answer on dotted 8ths, the turnaround's echo time dives so the tape pitch drops into the next call
- savi 12-09 round 2: the call sits close in a small room, the answer answers from far off in the trees
- savi 12-07: a bubble rises from below its note, so no texture lifts its floor over its own
- a ghost drag before 2 or 4, a 16th fill on every 4th bar's last beat, a crescendo roll on every 8th, and the break ends on a two-bar snare roll into the drop
- a fill only on a 32-bar phrase's last bar, a roll only on a 64-bar one, no drags or ghosts (~97% straight)
- savi 12-09 (mrmustard: snares "should feature and drive tracks more often"): 16 intro bars of backbeat, an 8-bar build, a 4-bar break roll
- mrmustard 11-28 "95% of the tracks must center around their snare build": a break into the peak always carries the snare build, even when its kit dealt no snare lane
- savi 12-06 (grouch.yml "dub delay accelerating into a pad"): over a groove or peak's last two bars the hook's echo time falls to a quarter and its feedback and send climb, so the throw speeds up and smears into a wash; deeper with energy
- savi 12-07: zapfx kept: restraint was dropping the psy effects in 19 of 36 driving sections
- savi 12-07 (mrmustard: psy answers the bass): the answer plays in the bass's gaps, so restraint no longer counts or drops it
- savi 12-07 (mrmustard: leads actually trading phrases): in groove and peak the hook and its answer take 2- or 4-bar turns, never together; with no answer voice of its own the answer's turns ride the hook's voice in its colour
- savi 12-07 (mrmustard: leads actually trading phrases): with no answer voice at the peak, the hook answers itself, displaced, in its answer colour
- savi 12-06 (lanmower's savi: the answer lead reached the mix in 5 of 61 sections): when arranging drops the answer but keeps the hook, the answer's bars play through the hook's own voice in the bars the hook rests, so the two still trade at no extra voice
- mrmustard 11-28 "groove is really naive": 64 identical bars. AB-AC phrase memory on the drums in groove and peak:
- bar 2 of each 4 answers on the hat, bar 4 turns over with a hat pickup and a ghost snare, every 8th an open hat lift;
- which steps move is dealt per track seed, so tracks differ
- mrmustard 11-28 "we got no snare, that should be rarer than 5% of the time": a lock, groove or peak that came out of
- every pass above with no snare hit gets the straight backbeat (2 and 4) back on every bar
- savi 12-06 (grouch.yml "plain sine ... ending in a triplet run of six notes against the 4/4"): the rack plays this part on a 6-per-beat grid
- savi 12-07 (arrangement list, mrmustard "fix all of them"): DJ intro/outro, lead/bass interlock, 16-bar turnarounds
- a DJ can mix in and out on the kick: intro and outro keep four-on-the-floor, and the intro's first 16 bars are drums and bass alone
- the lead plays in the bass's gaps: a lead note on a bass onset moves to the next free step of its bar, or rests
- a turnaround closes every 16-bar phrase of the driving sections: the snare rolls 12, 14, 15 into the next one
- savi 12-07 (mrmustard: 8-bar turnarounds): a track that keeps its floor turns bar 8 of each 8 with a snare pickup, longer as the energy rises
- savi 12-07 (mrmustard: "dry and wet reverbs mixed in a phrase talking to each other like instruments talking"; measured in gaudi & grouch "distance": mid width trades 0.28 / 0.43 per 8-bar phrase and opens to 0.7 in the breaks):
- in the driving sections the melodic parts take turns in the room: one half steps into its reverb for an 8-bar phrase while the other plays dry, then they swap
- savi 12-07 (mrmustard: "the same naive echo material over every track"): no melodic part keeps a standing echo: one without a throw gesture rests at a 3% send
- savi 12-07 (mrmustard: rows 9-12 arrangement journeys)
- savi 12-07 (mrmustard: psy answers the bass, audibly): reseated after the bass's last edits
- savi 12-07 (mrmustard: glides are rare in the genre, "a meaningful part of the arrangement and very seldomly used, not even most tracks"): about one track in eight owns a glide, and only its last slide into the next section survives
- savi 12-07 (mrmustard "the pad takes the screech's place at grouch's peak. every other part stays"): a mood's guide row melody.peak_pad seats a held chord pad
- in the voices it names. chords move by the mood's own scale, one per phrase, held bar to bar; the pad rides as role "pad" in mix.js, loud enough to fill the floor
- savi 12-06 (mrmustard: lift the lead into the mids): a mood with melody.lead_rest lets its lead rest a phrase at a time at that share of the others' odds and never counts toward max_together
- savi 12-07 (mrmustard: "a driving kick/snare 4 on the floor"): 95% of tracks keep every kick and turn bar 8 with a snare pickup; the rest drop it
- savi 12-06 (mrmustard: call and response as deep as the artists'): a borrowed answer bar is the hook voice in another colour: its filter opens and its resonance drops for that bar, by how talkative the mood is; no extra voice
- savi 12-07 (mrmustard: "most sounds in this genre repeats out to a sequence like a beat-box type of thing where it 'all comes together' eventually, and the snare leads it all"): the lock builds like a beatbox: kick and snare first, then one loop in every 8 bars in a seeded order, each brought in by a snare pickup in the bar before
- groove carries the build on: the kit and bass stay, the melodic loops come in one every 16 bars, so the whole track comes together only at the peak
- savi 12-07 (mrmustard: "the usual arrangements that then repeat to make it all make sense, it sounds random ... no strong snare work ... driving basslines"):
- the phrase machine. in lock, groove and peak a track is a few short cells that repeat: every percussion lane loops its first 1 or 2 bars,
- the snare holds a hard backbeat on 2 and 4 under its cell, the bass plays a call bar and an answer bar over and over; only the turnaround
- (the last bar of each 4, its back half) and the 8th bar keep what the generator wrote, so fills and changes land where a dj expects them.
- the bass voice trades with the line: call bar on one palette bass, answer bar on another
- blocks run A A B A: the third 8-bar block of every 32 takes its cell from its own first bars, then the fourth returns to A
- a hat cell keeps its offbeat 8ths and at most hat_extra other hits a bar: the driving pulse, not a 16th spray (it also eases the rack)
- the push rides only peaks without the answer midbass, which already fills the 16ths and the rack

### studio/inst/kit.py
- 2)
- 2)
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- exp(0-t/T) as a one-pole: the exp runs at control rate (faustdoc: optimizing)
- mrmustard 11-28: shorter, drier: wires ring about half as long
- savi 11-27 (mrmustard): ~19% shared by both ears; 40% overshot to -2.8/-3.1 dB side, this aims at the ~-1.3 reference
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- exp(0-t/T) as a one-pole: the exp runs at control rate (faustdoc: optimizing)
- savi 12-06 (mrmustard "make the hats cheaper"): one filter bank for the middle, the ears split by one cheap high-passed side;   // savi 11-27 (mrmustard): ~19% shared by both ears; 40% overshot to -2.8/-3.1 dB side, this aims at the ~-1.3 reference
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- savi 11-27 (mrmustard): ~19% shared by both ears; 40% overshot to -2.8/-3.1 dB side, this aims at the ~-1.3 reference
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- exp(0-t/T) as a one-pole: the exp runs at control rate (faustdoc: optimizing)
- brief 11-26 3-stage hit: click 0-6 ms, body 6-45 ms, then this chamber air 45-130 ms
- savi 12-08: the clo..chi band as two state-variable bands; fi.bandpass(2) under a per-hit chi was unstable (nan in double, rounding noise in float), so dawdreamer and the rack never nulled
- savi 12-07 (mrmustard: "math way more efficient"): st 0 makes both ears the same chain, so it runs once
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- exp(0-t/T) as a one-pole: the exp runs at control rate (faustdoc: optimizing)
- savi 12-06 (mrmustard "make the hats cheaper"): one filter bank for the middle, the ears split by one cheap high-passed side;   // savi 11-27 (mrmustard): ~19% shared by both ears; 40% overshot to -2.8/-3.1 dB side, this aims at the ~-1.3 reference
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- savi 11-27 (mrmustard): ~50% shared grains (19% left it 0.5 dB wide): track three's shaker-only intro/break read +0.1 dB side above 5 kHz
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- exp(0-t/T) as a one-pole: the exp runs at control rate (faustdoc: optimizing)
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes

### studio/inst/uni_next.py
- every live input with its neutral default (what an unset knob plays)
- THE FEATURE PACK (mrmustard's savi: studio/inst/uni_blocks.lib + .py). Faust computes every branch, so "off" still
- costs cpu inside one binary: a part only runs the heavier binary when its patch names a block. tier 0 core,
- 1 core + blocks (wavetable, sync, phase distortion, folder, ring/am, freq shift, comb, modal, formant bank, morph
- and dual-peak filters, acid ladder, distortion flavours, xlfos, chaos, step lane, env2/3, 8-slot mod matrix,
- flanger, chorus, phaser, dub delay, space, greyhole), 2 = tier 1 + the physical-model voices (pluck, e-guitar,
- brass, flute, bowed). Switching tier is the only time a patch reloads a binary.
- the knobs no bass recipe moves (260 sections of all five moods, scanned 12-07): the bass slot plays them as constants
- the knobs no lead recipe moves (168 uni1_b parts over 260 sections of all five moods, scanned 12-07), played as these constants
- savi 12-07 (mrmustard: "start the midbass rewrite... each must sound the same"): the knobs no midbass/midbass_ans recipe moves
- (1085 parts over 1507 sections of both poles, scanned 12-07), played as these constants by the uni2 slots
- savi 12-09 (mrmustard: "reopen uni1_a for the bass and acid cuts"): the knobs no acid recipe moves (255 acid parts over 400 sections, sweeps and mods checked), played as constants by uni1_b
- savi 12-07 (mrmustard: "take the saving from the bass slot's math"): a slot built for one role folds the knobs its role never moves into constants, so Faust drops those blocks from the binary
- savi 11-29 (mrmustard: "make the voices it sheds cheaper, uni2_a first"): parabolic sine for the slow mod sines, Pade tanh in the voice's saturators; -37 dB from exact, 21% cheaper
- savi 12-06 (mrmustard: "cut that slot's math"): every pow(2, x) ran Math.pow per sample (pitch, cutoff, detune); a 2^frac polynomial times an integer shift runs instead (0.0002 cents)
- savi 12-06 (mrmustard: "cut that slot's math, every part kept"): the fm operator and its feedback ran two Math.sin calls per sample; a corrected parabola (0.1% from exact) runs instead
- the post fx sit after every lane is summed, so only the free-running sources reach them (xlfo1-3, chaos, steps);
- a note-bound source (env, vel, key, lfo1/2 per lane) reads 0 here
- savi 12-06 (mrmustard: "optimise the math"): osc2 and its fm envelope run only while osc2 is in the mix; a lead with osc2_mix 0 paid a whole fm operator per voice for silence
- savi 12-06 (mrmustard: "optimise the math"): the svf modes and the formant bank run one trig-free TPT state-variable core;
- tan comes from its [3/2] Pade (0.2% to 0.4 SR), so no tan or division chain runs per sample per filter
- savi 12-06 (mrmustard: "optimise the math"): mid/side. L and R differ only by the unison spread, so the full chain runs once on the mid;
- the side runs the filter alone, at the drive's small-signal gain, and only while unison is on: a voice without unison pays one chain, not two
- savi 12-06 (mrmustard: optimise the math): a flat shelf runs no biquad
- savi 12-06 (merkaba.yml "smeared bass mids"): only the band above the split is smeared by an allpass disperser and mixed back low; the band under it stays clean
- wet 0 adds exact silence
- savi 11-27 (mrmustard "fix the relative volumes of everything"): the slow leveller. c_lv = this voice's target RMS (0 = off);
- a 4 s power follower, held while the voice is silent so a rest never pumps it up, eased over 3 s, clamped to +-12 dB

### studio/inst/seq.py
- savi 11-27 (mrmustard "no hit is worked out in JS"): every hit's dice are rolled here, a hash of the step and the lane's seed,
- so every page hears the same take. q_hv: velocity wander, q_p/q_pw: where the lane sits and how far each hit strays,
- q_hm: late humanize (samples, x0..2.5 per hit, the old JS triangle roll)
- stage 1 of the score in Faust (mrmustard 11-26): the lane's Euclid ring is worked out here from six dials per window
- (hits, loop, turn, keep share x1000, velocity, head velocity), not written as steps. Cell 0 lets the ring play,
- -1 (a rested bar, a fill's cut) holds it, a written hit plays as written. Dials, not tables: near free per sample.
- what a hit's velocity does in Faust (brief §5, 4D velocity coupling): a soft hit is quieter, darker and shorter; an accent plays as made
- savi 11-27: the hit's velocity re-voices the synth's own knobs here, in Faust (was strike() in JS): softer = shorter,
- darker, a touch flat, less click, a later start. An accent (>= 0.999) plays the knobs as set.
- mrmustard 11-26 (stage 2): bass and melody notes on the same Faust clock. A part's first input pair carries the score
- (table index, value); the sequencer makes every lane's (freq, gate) the voice reads. Cell 2s: the step's note
- (midi + 256*(accent 1 + slide 2 + soft 4)), -1 = hold, 0 = rest; cell 2s+1: a chord's second note. q_ak/q_bk = bank/2.

### studio/rack.py
- --- the kit module: Kit as a plain class driven by the rack
- lanmower 11-24 "most sounds inaudible": every dropped-and-rebuilt wasm instance reserved fresh memory until the worklet hit
- "WebAssembly.instantiate(): Out of memory" (bass and sweep on their page). The rack keeps instances: the kit never drops a track voice
- mrmustard 11-25 "as few wasm instances as you can, ideally one": the kit's tracks are parts of the rack's ONE instance (Host)
- a track is a part of the ONE instance\n' + kproc[_b:]
- the ONE instance computes every part; the Faust clock places every hit\n' + kproc[_b:]
- [offset, id, token]', '    const due = this.due ??= []; due.length = 0;   // [offset, id, token]'),
- the Faust chain\'s knobs, once per hit'),
- the velocity\'s one-pole lowpass: softer hits darker\n', '')):
- savi 11-27 (mrmustard "no hit is worked out in JS"): the lane's setup strike rolls no dice and pans nothing: Faust's lane does both per hit
- rational tanh: no exp per sample
- --- the voice module: preview's Voice as a plain class (studio/synth_host.py's transform)
- mrmustard 11-25 "combine the rack's Faust parts into one wasm instance": every drum track and every melodic voice of the set
- compiles into ONE Faust program (each in its own environment and hgroup), so the page makes ONE wasm instance and ONE memory
- savi 11-27 (mrmustard "we dont want parts in js"): a curved knob is a smoothed slider, no longer an input JS ramps sample by sample.
- JS writes the target once when it changes; Faust glides it with a one-pole whose time constant is the old ramp (128 samples),
- so its first step is the old linear ramp's slope and it never jumps further than the old ramp did
- savi 12-07: voices no recipe ever modulates (260 sections of all five moods scanned): built without the four-lfo mod bank
- mrmustard 11-25 "leave as much room for the synth": dawdreamer timed each voice's own reverb at up to 72% of it (sweep 1.38 -> 0.38 % of a core);
- every voice now sends into ONE shared reverb (a convolver on the rack's 5th output), its own wet level the send
- every knob a live input; scripts/lib/data/patchbay.json says which part plays which slot
- mrmustard 11-26 "all the music code, including the driving of notes and beats, must sit in faust so there's no sync loss":
- every drum part is driven by studio/inst/seq.py's sample clock; its two inputs carry only the score (table index, value)
- keeps the one clock counting when every drum sleeps\n'
- savi 11-27: each hit pan, rolled in the lane, constant power\nqrs(v) = select2((v < 0.6) & (qga > 0), qroom, max(qroom, qga)) with { qroom = nentry("q_room", 0, 0, 1, 0.0001); qga = nentry("q_ga", 0, 0, 1, 0.0001); };   // savi 11-27: the drum own room send: a ghost (soft hit) breathes in by q_ga, full hits by q_room\nqsend(v) = _, _ <: _, _, *(qrs(v)), *(qrs(v));\nqf(QV, g, v, age, pn) = QV(g, v) : kchainv(v) : par(c, 2, *(qamp(v, age))) : qpan(pn) : qsend(v);\nqfm(QV, g, v, age, pn) = QV(g, v) : (_, !) : kdrv : kbody : kair : klpv(v) : khpf : *(qamp(v, age)) <: qpan(pn) : qsend(v);   // savi 12-06: a drum whose synth ends <: _,_ is mono, so its chain runs once\n'
- 4, _e['meta']['size']))
- 4, _e['meta']['size'], sorted(_ui.get(0, {}))))
- 4, 'B')
- mrmustard 11-28 "if there's any math that does the same thing and is cheaper, use it": Faust's wasm calls sin/cos/tan/
- tanh/exp/log/log10/pow as JS imports, ~148 calls a sample. studio/fastmath/build.mjs is the same functions as wasm,
- bit-identical in f32 on 300k inputs each; a 20k-call probe at start links whichever this browser runs faster
- (V8: wasm ~3x faster per call, rack -22% in chrome; JavaScriptCore: Math stays).
- the page's probe (setup: fmProbe) decides; the worklet has no clock fine enough to time it here
- ONE wasm instance: every drum track and melodic voice of the set lives in it (studio/rack.py)
- a claimed universal slot: its own instance and memory, dropped with the part
- savi 12-06 (mrmustard: "some elements are naively boosted and dimmed"): the kick's loudness, held, is the mix's reference; each part rides toward its role's level against it
- a melodic part: preview's Voice, its notes written into the ONE instance's inputs
- back to the pool, reused on the next claim
- its gates fall: a dropped part goes quiet
- a knob's target, once when it changes: its Faust slider glides
- a slot computes in its own instance once a block; resting (4 s after its last note) it costs nothing and is cleared for a clean restart
- the ride: the part's loudness held over 21 ms windows, read against the kick's every 0.17 s; each step reads its loudest 21 ms, and skips steps more than 10 dB under the part's recent peak (falling 0.5 dB a step), so the gaps between notes and a riser's quiet start never pull it up; it moves a tenth of the gap, at most 0.75 dB a step,
- only outside a 2 dB band (a swell stays a swell), and comes down fast, up to 3 dB a step, once it is more than 6 dB hot, only while it sounds and the kick has played in the last 2 s; a part with no role keeps its gain
- a part whose state blew up (NaN) used to read "running" at -99 dB forever: now the instance clears and says so
- lightest loss first; bass and drums never shed
- mrmustard 11-25: a replaced rack lets go of its one instance
- returning false lets the browser collect this processor and its one instance
- the tab remembers how many it had to rest, so a restarted rack starts there
- savi 11-26 (mrmustard: "more lenient on slower devices"): a touch device keeps two melodic parts awake, bass and drums always
- savi 11-26: way over budget rests three a second, no 3 s wait
- savi 11-26 (mrmustard "the driving of notes and beats must sit in faust"): the Faust clock (studio/inst/seq.py) decides
- every drum hit on its own sample counter. Here only the score goes in: each window's origin as a sample on that counter,
- its 16th in samples, its table bank, and each lane's steps (0 rest, velocity, +2 dub throw) through the lane's two inputs.
- the room clock moved: follow it past 3 ms, never chase a sample
- savi 11-27: the hit's dice are Faust's; JS hands only the track's dials
- the kick never wanders off the sub
- a held step: the Faust ring stays quiet here
- the lane's sound: its main take, set once, then Faust plays it
- a new sound: the lane records afresh
- a drum sleeps once its own take is 60 dB down: from its decay knobs where the model is known (snare, hat), else its measured length
- savi 11-27: each drum's room send is its Faust outs 3/4 (decided per hit in Faust: a ghost breathes in by q_ga); JS only sums the bus
- drums: an index pointer instead of shift() over the score queue
- the kit's JS scheduler stands down: the Faust clock decides every hit
- savi 11-26 (mrmustard "the driving of notes ... must sit in faust"): the part's notes are decided by the Faust clock
- (studio/inst/seq.py qmelK). Here the score goes in through the first input pair; the wake gate stays (knob glides are Faust sliders).
- no room clock yet: wait, never guess the origin
- savi 12-06 (grouch.yml: a triplet run of six against the 4/4): grid = steps per beat, 4 sixteenths, 6 sixteenth-triplets
- a loop that began long ago: the same phase, one loop back, so the clock's numbers stay small
- follow the room clock past 3 ms
- a part's release tail: 1.6 s after its last note or held step it sleeps
- savi 11-27: a knob's target goes to its Faust slider once when it changes; Faust glides it (no JS ramp)
- resting keeps its score: the Faust clock just pauses with it'),
- mrmustard 11-28 "any math that does the same thing and is cheaper": times 20k sin calls through Math and through the rack's
- wasm math (studio/fastmath) on this browser, once; the worklet links the faster (V8 ~3x per call, JavaScriptCore keeps Math)
- the ONE compiled module, shared by every rack in this tab
- mrmustard 11-25 "we dont hear the new music yet": a rebuilt rack keeps its tab's AudioContext, so the worklet is keyed by its own hash: new code registers fresh, no reload
- mrmustard 11-25 "we must fix our setup so we stop hearing old racks and music": every rack registers its shutdown here,
- and a new one shuts all older ones in this tab before it starts, so only the newest rack ever plays or holds memory
- mrmustard 11-25 "musics dead": the rack can report loud while nothing reaches the speakers, or hang loading with no node: an ear on the rack's own output catches both
- a load that failed (a freed rack's memory is collected a moment later): try again in 4 s, up to 6 times
- mrmustard 11-25 "do your own resets instead of asking for page reloads, make it automatic if things die": the WATCHDOG.
- every 2 s on every tab: a suspended AudioContext is resumed; a rack that errored, stopped reporting (8 s), stopped
- hitting drums it has (20 s) or went fully silent while it should play (20 s) tears its worklet down and starts a fresh
- one on the same compiled module, at most once per 15 s; restarts and the last reason show in the readout
- the drums are parts of RACK below\n') + '\nconst RACK = ' + json.dumps(RACKWASM) + ';\nconst VOICES = ' + json.dumps(voices) + ';\nconst TEST = "f1 . f1 .";\nconst PROC_NAME = "coral-rack-' + __import__('hashlib').sha1((kproc + vproc + rack + RACKWASM['wasm'][:64] + json.dumps(voices, sort_keys=True)).encode()).hexdigest()[:10] + '";\nconst PROC = `\n'

### studio/fastmath/build.mjs
- studio/fastmath/build.mjs: the rack's math in wasm. Faust's wasm calls sin/cos/tan/tanh/exp/log/log10/pow as JS imports
- (148 calls a sample on the rack); these are the same functions as a wasm module the rack links instead, so every call
- stays inside wasm. f64 Horner/range-reduction, rounded to f32 like the JS path; out-of-range inputs fall back to Math.
- exp64(x): locals 0 x, 1 n, 2 f
- log64(x): locals 0 x, 1 bits(i64), 2 e, 3 m, 4 s, 5 z
- trig core: locals 0 x, 1 kq, 2 r, 3 z, 4 S, 5 C, 6 q(i64)
- tanh64: locals 0 x, 1 a, 2 e
- powf(a, b): a > 0 finite -> exp(b*log a); else Math.pow
- PROBE: imports env._sinf, exports run(n) = n calls summed. The rack times Math.sin against FASTMATH's _sinf through it
- once at start and links the faster one: V8 (Chrome) gains ~22% on the whole rack, JavaScriptCore (Safari) is faster on Math.

### studio/offline/ddnull.py
- B)   # savi 12-09: zones move once per 128-sample block; one value a block (60 bpm, 375 ppqn) is the same automation without a sample-long copy per zone
- 2 or rs / r.size < 1e-7: continue

### studio/offline/sweptclip.mjs
- studio/offline/sweptclip.mjs IDX=8 SECS=40 OUT=x.f32 node sweptclip.mjs: one generated section rendered with gen-band stepping every 1/8 s, so part sweeps (psy wet/dry throws, echo freezes, voice swaps) play as they do live; a cap alone freezes them

### scripts/live/gen-band.js
- the generator loads after arrival, only on the machine that runs the band: off the join set
- savi 12-07 (mrmustard: one shared rounding/clamp path)
- savi 12-09 round 5: a plucked effect with no sustain sat ~10 dB under the bass; it gets perc_db back
- savi 12-09 (mrmustard: "snares not quite powerful enough"): every snare 3 dB up; the rack's -16 dB ceiling still cuts the loud ones   // savi 12-06 (mrmustard: adaptivity, not hard-coding): hat and snare trims are fitted planes over the track's own axes [1, weather, pulse, lowend, density]; centred at 0.5 for hats, raw for the snare
- savi 12-06 (grouch.yml warped delay hits): bus echo time bends per hit, depth from energy
- savi 12-07 (mrmustard: find grouch's cost in its trade lane): a plucked lane with no echo or reverb is silent ~5 decays after its last note; it sleeps then instead of 4 s, so a trading answer rests between its turns
- savi 12-06 (mrmustard): clean, plucked basses: no tape, drive or squelch, a fast attack and a short body
- savi 12-06: a send below -36 dB is unheard but still runs its whole effect: 3208's lead ran a full reverb at 1% wet
- savi 12-07 (cleanup): the hat's six level rules (kick ratio, lock level, axis trim, top lift, section, material) are one gain list, multiplied in order, applied once
- savi 12-06: the call and answer step through their palettes like the bass
- savi 12-06: one part per voice, the sub first, then the cheapest free song voice, a uni slot last: a beatbox call, a lite bass and the sub all asked for bass_song13 and the rack stalled at 493%

## Kaggle build (heclgang, GPU)
- Account: heclgang, deliberately (GPU kernel). The admincoas datasets and kernel are not visible to it.
- Run 12-10 (kernel heclgang/bush-synth-dawdreamer, Tesla T4): studio/wasm.py and studio/rack.py exit 0. rack-next.program.js sha256 ce9964e1 equals the committed file byte for byte; voices.json 3f72b9be equals local. preview.program.js differs only in WASM blobs.

## Comments moved out of code (sync 4c9e04eb -> 51d29304)
Comment prose from the generator files this sync brought in, verbatim. Check a note against the code before relying on it.

### scripts/live/gen/defaults.js
- every generator layer's default knobs, apart from the generators so the clock loads only these
- savi 12-07 (mrmustard: hand drums double the bass groove, congas sparse)
- mrmustard 11-28 "tight and dry instead of rolling off"
- mrmustard 11-29 "distorted basses are extremely uncommon in this genre": clean, harmonics from the open filter and waveforms

### scripts/live/gen/index.js
- savi 12-07 (mrmustard: one shared rounding/clamp path)
- savi 12-07 (mrmustard: one bass-line reader)
- savi 12-07 (mrmustard: "a driving kick/snare 4 on the floor, which we're never getting"): lock, groove and peak drive on a four-on-the-floor kick; the turns, vacuums and stack cut their holes after
- savi 12-06 (grouch.yml "dub siren whoop"): a folded sine swept up, megaphone high-pass, a short tempo echo
- savi 12-09 (mrmustard: psy "about 50% there"): three new families
- Shepard riser: three sines an octave apart climb in Faust, the top one fading as a new one enters at the bottom; held the whole break
- savi 12-07 (mrmustard: psy answers the bass): every driving section answers
- savi 12-08 (mrmustard: "psy call-and-response that changes with the layout"): a track draws one pair of effects and the arc form decides
- how they talk across it: one calls alone early, the pair trades later, a section after the break replies with the order swapped, dub-out spaces them wide and wet
- savi 12-09 round 4: intro and outro get a far-off wet call every 8 bars, answered from the trees   // savi 12-09: every break swells wet into the drop
- savi 12-07 (mrmustard: "make the psy call-and-response audible in the driving sections, the way I want psy to answer the bass"): in lock, groove and peak the effects
- come twice as often and land in the gap after the bass's last note of that bar, so each throw answers the line it follows; the effect plays 6 dB hotter there
- savi 12-07 (mrmustard: psy answers the bass, audibly): one answer every 2 bars in lock and groove, and in the peaks of sparse tracks, which have the gaps and the load room   // savi 12-07: the peak is already full, its psy keeps the gap placement and the lift but not the doubled rate: dirty-hippy peak 2 ran 31.8-36.6% doubled
- savi 12-09 round 4: a track talks in 4- or 8-bar sentences; the 8-bar one's second answer climbs a 3rd   // savi 12-09 (mrmustard: psy 50% there): a 4-bar sentence: call, call bent, answer up a 5th/octave/4th off the bass's last note, then a stutter turnaround
- savi 12-07 (mrmustard: "psychedelic effects ... should also call and respond"): two effects trade phrase ends, a call then its answer
- savi 12-07 (mrmustard: psy answers the bass): no room after the last note: the answer takes the latest gap after a bass note, never over the bass
- savi 12-09 round 5: a one-note effect answers with a pickup from a step below, so the answer is a gesture, not a blip
- grouch.yml adapt: sweep 12+12*energy semis, echo beat/8, take by energy, wider room in the break
- savi 12-09 round 5: an effect keeps its own echo and room; the dialogue only adds wet on top (tape-doppler had lost its 0.9 echo to a flat 0.04)
- savi 12-09: the call dry and close, the answer wet and flung wide; the ramp line had been swallowed by this comment
- savi 12-09 round 2: the turnaround's echo freezes and rings into the next call, then lets go
- savi 12-09 round 3: the answer speaks in the second effect's own voice, not just its rhythm
- savi 12-09 round 3: the call echoes on 8ths, the answer on dotted 8ths, the turnaround's echo time dives so the tape pitch drops into the next call
- savi 12-09 round 2: the call sits close in a small room, the answer answers from far off in the trees
- savi 12-07: a bubble rises from below its note, so no texture lifts its floor over its own
- a ghost drag before 2 or 4, a 16th fill on every 4th bar's last beat, a crescendo roll on every 8th, and the break ends on a two-bar snare roll into the drop
- a fill only on a 32-bar phrase's last bar, a roll only on a 64-bar one, no drags or ghosts (~97% straight)
- savi 12-09 (mrmustard: snares "should feature and drive tracks more often"): 16 intro bars of backbeat, an 8-bar build, a 4-bar break roll
- mrmustard 11-28 "95% of the tracks must center around their snare build": a break into the peak always carries the snare build, even when its kit dealt no snare lane
- savi 12-06 (grouch.yml "dub delay accelerating into a pad"): over a groove or peak's last two bars the hook's echo time falls to a quarter and its feedback and send climb, so the throw speeds up and smears into a wash; deeper with energy
- savi 12-07: zapfx kept: restraint was dropping the psy effects in 19 of 36 driving sections
- savi 12-07 (mrmustard: psy answers the bass): the answer plays in the bass's gaps, so restraint no longer counts or drops it
- savi 12-07 (mrmustard: leads actually trading phrases): in groove and peak the hook and its answer take 2- or 4-bar turns, never together; with no answer voice of its own the answer's turns ride the hook's voice in its colour
- savi 12-07 (mrmustard: leads actually trading phrases): with no answer voice at the peak, the hook answers itself, displaced, in its answer colour
- savi 12-06 (lanmower's savi: the answer lead reached the mix in 5 of 61 sections): when arranging drops the answer but keeps the hook, the answer's bars play through the hook's own voice in the bars the hook rests, so the two still trade at no extra voice
- mrmustard 11-28 "groove is really naive": 64 identical bars. AB-AC phrase memory on the drums in groove and peak:
- bar 2 of each 4 answers on the hat, bar 4 turns over with a hat pickup and a ghost snare, every 8th an open hat lift;
- which steps move is dealt per track seed, so tracks differ
- mrmustard 11-28 "we got no snare, that should be rarer than 5% of the time": a lock, groove or peak that came out of
- every pass above with no snare hit gets the straight backbeat (2 and 4) back on every bar
- savi 12-07: zapfx throws are lone bars by design: this lone-bar cut was deleting every one
- savi 12-06 (grouch.yml "plain sine ... ending in a triplet run of six notes against the 4/4"): the rack plays this part on a 6-per-beat grid
- savi 12-07 (arrangement list, mrmustard "fix all of them"): DJ intro/outro, lead/bass interlock, 16-bar turnarounds
- a DJ can mix in and out on the kick: intro and outro keep four-on-the-floor, and the intro's first 16 bars are drums and bass alone
- the lead plays in the bass's gaps: a lead note on a bass onset moves to the next free step of its bar, or rests
- a turnaround closes every 16-bar phrase of the driving sections: the snare rolls 12, 14, 15 into the next one
- savi 12-07 (mrmustard: 8-bar turnarounds): a track that keeps its floor turns bar 8 of each 8 with a snare pickup, longer as the energy rises
- savi 12-07 (mrmustard: "dry and wet reverbs mixed in a phrase talking to each other like instruments talking"; measured in gaudi & grouch "distance": mid width trades 0.28 / 0.43 per 8-bar phrase and opens to 0.7 in the breaks):
- in the driving sections the melodic parts take turns in the room: one half steps into its reverb for an 8-bar phrase while the other plays dry, then they swap
- savi 12-07 (mrmustard: "the same naive echo material over every track"): no melodic part keeps a standing echo: one without a throw gesture rests at a 3% send
- savi 12-07 (mrmustard: rows 9-12 arrangement journeys)
- savi 12-07 (mrmustard: psy answers the bass, audibly): reseated after the bass's last edits
- savi 12-07 (mrmustard: glides are rare in the genre, "a meaningful part of the arrangement and very seldomly used, not even most tracks"): about one track in eight owns a glide, and only its last slide into the next section survives
- savi 12-07 (mrmustard "the pad takes the screech's place at grouch's peak. every other part stays"): a mood's guide row melody.peak_pad seats a held chord pad
- in the voices it names. chords move by the mood's own scale, one per phrase, held bar to bar; the pad rides as role "pad" in mix.js, loud enough to fill the floor
- savi 12-06 (mrmustard: lift the lead into the mids): a mood with melody.lead_rest lets its lead rest a phrase at a time at that share of the others' odds and never counts toward max_together
- savi 12-07 (mrmustard: "a driving kick/snare 4 on the floor"): 95% of tracks keep every kick and turn bar 8 with a snare pickup; the rest drop it
- savi 12-06 (mrmustard: call and response as deep as the artists'): a borrowed answer bar is the hook voice in another colour: its filter opens and its resonance drops for that bar, by how talkative the mood is; no extra voice
- savi 12-07 (mrmustard: "most sounds in this genre repeats out to a sequence like a beat-box type of thing where it 'all comes together' eventually, and the snare leads it all"): the lock builds like a beatbox: kick and snare first, then one loop in every 8 bars in a seeded order, each brought in by a snare pickup in the bar before
- groove carries the build on: the kit and bass stay, the melodic loops come in one every 16 bars, so the whole track comes together only at the peak
- savi 12-07 (mrmustard: "the usual arrangements that then repeat to make it all make sense, it sounds random ... no strong snare work ... driving basslines"):
- the phrase machine. in lock, groove and peak a track is a few short cells that repeat: every percussion lane loops its first 1 or 2 bars,
- the snare holds a hard backbeat on 2 and 4 under its cell, the bass plays a call bar and an answer bar over and over; only the turnaround
- (the last bar of each 4, its back half) and the 8th bar keep what the generator wrote, so fills and changes land where a dj expects them.
- the bass voice trades with the line: call bar on one palette bass, answer bar on another
- blocks run A A B A: the third 8-bar block of every 32 takes its cell from its own first bars, then the fourth returns to A
- a hat cell keeps its offbeat 8ths and at most hat_extra other hits a bar: the driving pulse, not a 16th spray (it also eases the rack)
- the push rides only peaks without the answer midbass, which already fills the 16ths and the rack

### scripts/live/gen/plan.js
- savi 12-07 (mrmustard: one shared rounding/clamp path)
- savi 12-07 (mrmustard: "get rid of the distinct artists and ranges ... focus on getting the entire creative range ... in-genre for grouch/dirty"):
- no presets picked by name. each track draws its own point between the genre's poles, a separate weight for every setting two levels deep,
- so its rhythm can sit near one pole, its bass near the other and its lead in between; every number stays inside what the poles span
- savi 12-06 (mrmustard: arrangement per mood, adaptive): each mood leans its track shapes by its own character: a holding mood burns slow and deep, a mutating one peaks late or never breaks, a sparse one goes ascetic
- savi 12-07 (mrmustard: "the sounds themselves are tropes repeated ad nauseum ... proper track-to-track variety without leaving the genre"):
- a track never takes a named voice whole. it breeds one: two in-genre voices from the palette, every number blended at its own point
- between them and nudged up to breed_jitter either way, wave shapes and modes from whichever parent leads; the result stays inside
- the space the palette's voices span, but no two tracks land on the same sound
- savi 12-07 (mrmustard: bubbles must read as bubbles): a track that doesn't own the bubble still voices its break bubbles from the palette, picked by material alone so no other draw moves
- savi 12-07 (mrmustard: "we need a breakthrough"): heard as 8-bit because hippy's and dawn's leads drew palette voices high-passed at 900 Hz over 500-800 Hz notes; every mood's lead now keeps its fundamental and its air
- savi 12-06 (mrmustard: lift grouch's and nervasystem's leads into 500 Hz-2 kHz): a mood's [low, high] band fits whatever palette voice its lead drew, the voice kept, its filters moved
- savi 12-07 (mrmustard breakthrough 4: one riff per track): each track draws one motif from its mood's character (lean degrees, step vs leap, hits) and every
- melodic part quotes it: the lead plays it, the answer plays it moved a 4th or 5th, the rest take its rotations, so the track repeats one idea and mutates it
- savi 12-08 (mrmustard: "vary rhythms and note selection per song"): each track draws its own groove for every melodic part: a hit count, how
- strictly the hits keep an even spread, and an accent grid from the genre's own pockets (straight, offbeat, 3-3-2, push, dub), so two tracks
- of one mood never share a riff's rhythm; the lead and its answer play the track's motif as written instead of re-picking notes from the pool
- savi 12-07 (mrmustard: grouch/dirty hippy grooves): a mood's character.rhythm.hands leans the hand-drum draw, 1 = as before
- savi 12-07 (mrmustard: "always-swingy ... swingy percussive random messes"): the genre drives mostly straight. a track swings
- only when its own draw says so (swing_odds, about one in five); the rest sit near straight with just the pole's pocket
- savi 12-07: measured gaudi & grouch "distance": hats sit within 5 ms of a straight grid: one track in twenty leans, lightly
- savi 12-06 (mrmustard: every track 210–290 bars): an arc with no length of its own still lands inside it
- savi 12-07 (mrmustard: DJ intro/outro): intro and outro never under 32 bars so elements can stage in and out every 8-16 bars
- savi 12-07 (mrmustard: Grouch's method, "takes"): outside the peak, each section re-voices one of the track's own parts with the palette take beside its own, seeded per section, never the same part twice running; the peak keeps the track's own voices

### scripts/live/gen/rhythm.js
- savi 12-07 (mrmustard: one shared rounding/clamp path)
- savi 12-07 (mrmustard: hand drums double the bass groove, still sparse): off-bass hand hits slide onto nearby bass onsets, a few more join only to reach the share

## Rebuilding the rack after the 12-12 sync
- studio/rack.py anchors on comment text in scripts/live/kit.program.js (e.g. '// the bed: wind in the trees'). The committed kit.program.js is comment-free, so rebuilding needs the upstream form of that file (git show 4c9e04eb... or upstream HEAD), then the generated rack-next.program.js is comment-stripped with the same JS-safe rule (remove whole-line and trailing // comments, then check with node --check).
- Kaggle (heclgang, CPU kernel heclgang/bush-synth-dawdreamer version 6, COMPLETE): raw rack-next.program.js sha256 10c46474 equals the local raw build byte for byte; voices.json 3f72b9be equals local. Kaggle is CPU-only (user direction 12-12); the run uses the upstream-form kit.program.js in its snapshot.
- Verified 12-12: local rebuild, rack-next.program.js comment-free, npm test and the browser test pass.

## Comment prose moved out of code (sync 51d29304 -> 0ac?)
See the git history of this commit for the verbatim comment text removed from the sync's files; the sweep kept code and removed only comments and docstrings. Checked by syntax-tree comparison: all 12 generator files match upstream exactly.


## Sync 51d29304 -> 191a9335 (12-15)
- scripts/live/kit.program.js: the snare level clamp is 0 dB (`Math.min(0, R.db + ...)`), not +6 dB; rack-next.program.js carries it.
- director.js is upstream gen-band.js with the world glue removed (ctx, live-rack object, solo/ears, loadBand, band-entry). Its step() returns {sleep, live, params}; buildParts runs on a wrapper holding this.params.
- Generator modules copied with comments swept: arrange, bass, defaults, four, index, palette, plan, psy, rhythm, seed, signature, and new air400, dialogue, hands400, phrase400, pocket, pulse. Each matches upstream on the syntax tree.
- Verbatim comment prose removed from the synced files (JS, Python, docstrings), by file:

### scripts/live/gen/signature.js
- //BPM in tenths. Six linked arcs, at most three BPM between neighbours.
- //Keep all five passes through the circle distinct, even at the seam.

### scripts/live/gen/pulse.js
- //Song index seeds identity, never a duration in bars.

### scripts/live/gen-band.js
- //A pitched reply in drum bars where the rhythm section would otherwise play alone.
- //Leave the bass entrance, kick, written lead lines and full-band breaks alone.

### studio/inst/bus.py
- """studio/inst/bus.py: the rack's mix bus as one Faust DSP, run once per 128-sample block after the parts are summed.
- inputs (10): kit dry L/R, kit room send L/R, kit dub send L/R, melodic dry L/R, melodic verb send L/R. outputs (2).
- knobs written by the rack: kg, fb, dt, air, warp (grouch.yml warped delay hits: echo time bends on each hit, S&H random per hit, two echoes). knobs held at their defaults: lead_lo, lead_hi, lead_db, dub_lo, dub_hi. no saturation, glue, clipper or limiter (creator 11-27)."""

### studio/inst/kit.py
- """studio/inst/kit.py: ONE drum machine voice. INSTRUMENTS = {'drum': drum}. Cheat sheet: studio/inst/kit.md.
- 
- song.yml track:  inst: kit.drum   params: { preset: kick_909, decay: 0.5, room: 0.2, ... }
- `preset` picks a named voicing (PRESETS below), `model` picks the synthesis (MODELS), every other key overrides.
- Contract (studio/render.py): fn(events, n, p) -> float32 (2, n), peak 0.5, DC-free, deterministic from p['seed'].
- 
- How it works:
- * kick, snare and hat hits are generated by Faust synths in a DawDreamer RenderEngine (DD_SYNTH); every other
- hit is synthesised in numpy by its model (VOICES), shaped by the hit params (HIT_KEYS); a swept hit param
- (p['curves'][k]) is read at the moment of each hit. One-shots are cached per (params, vel, accent, variant).
- * velocity: gain = vel ** vel_curve; ghosts (vel < 0.7) are also low-passed and shortened -> softer AND darker;
- accents get +`accent` level, more drive, brighter, decay x accent_decay (accent_decay 6 + choke = open/closed hat
- on one track: x closed, X open, choked by the next hit).
- * the space is one Faust program generated from the params (only the stages in use), automated per sample:
- hpf -> lpf -> bitcrush -> synced ping-pong delay -> zita room; model `rumble` adds a second pass (drive + lpf
- on the whole reverberated stem). Compiled engines are cached per code string."""
- """2-pole resonator ringing at f Hz, 1/e after tau s (a struck mode: wood, shell, skin)."""
- """Chamberlin state-variable band-pass whose centre follows f (array): a resonant filter that moves."""
- """layered: sine body on an exponential downward sweep, soft-clipped + filtered-noise snap + low knock."""
- """hand bursts, then a dense early-reflection tail; each channel its own reflections (width)."""
- """stick on wood/rim: a hard broadband crack (~1 ms), a noise-fed, heavily damped wooden body (inharmonic
- modes rung by NOISE, gone in ~15 ms so it knocks rather than sings) and a dry tick; stereo = each ear its own crack."""
- """wood >= 2: a clave/wood-rim click. A broadband crack (<1 ms) + a noise-fed body of two damped modes at
- tune and ~1.5x (1/e in 3-7 ms: it knocks, it never sings) + a little band noise; nothing below ~1 kHz, no drive."""
- """stick on the rim: a resonant shell (struck modes) + a hard high click."""
- """metal = 1: a real noisy metal hat. Six detuned squares (each ear its own phases) beat into an inharmonic
- clang, mixed with noise, band-passed 4.5-12 kHz with a ~7.5 kHz shimmer peak; closed = one fast decay,
- open (decay > 0.12 s) = a short bright stage then a long natural ring-out."""
- """noise through moving resonant bands up to ~16 kHz + air, a little 909 metal under it; each channel its own noise."""
- """beads: a dense random grain train through the shell band + air; `jingle` adds tambourine zils."""
- """inharmonic membrane modes (detuned per hit, bent at the strike) + skin noise through the modes + a damped slap."""
- """FM plink on a fast downward sweep; the channels a hair apart in pitch and phase."""
- """a water drop: a noise tick rung through a resonant band-pass whose centre chirps up by `sweep`."""
- """FM plink: a struck bend, decaying index, a second inharmonic partial, a noise tick; channels detuned."""
- """one hit from the model's Faust synth inside a DawDreamer RenderEngine -> (2, L)."""
- """track params -> full param set: COMMON < model base < preset < explicit track params."""

### studio/inst/seq.py
- #what a hit's velocity does in Faust (brief §5, 4D velocity coupling): a soft hit is quieter, darker and shorter; an accent plays as made
- #savi 11-27: the hit's velocity re-voices the synth's own knobs here, in Faust (was strike() in JS): softer = shorter,
- #darker, a touch flat, less click, a later start. An accent (>= 0.999) plays the knobs as set.
- #mrmustard 11-26 (stage 2): bass and melody notes on the same Faust clock. A part's first input pair carries the score
- #(table index, value); the sequencer makes every lane's (freq, gate) the voice reads. Cell 2s: the step's note
- #(midi + 256*(accent 1 + slide 2 + soft 4)), -1 = hold, 0 = rest; cell 2s+1: a chord's second note. q_ak/q_bk = bank/2.
- """studio/inst/seq.py: THE FAUST SEQUENCER (mrmustard 11-26 "all the music code, including the driving of notes and beats,
- must sit in faust so there's no sync loss"). One integer sample clock inside the rack's ONE Faust program decides every hit.
- JS only hands it the score: a step table per lane, written through the lane's two score inputs (index, value), never the timing.
- clock (every lane reads the same, studio/rack.py writes them into each kit part):
- q_ah/q_al  window A's bar-0 sample on the instance's own counter (hi*65536+lo: exact in float32, hi signed)
- q_aL its 16th in samples (an int), q_ak its table bank (0 or 4096), q_an its steps; q_b* the same for window B.
- The clock moves to B on the exact sample B begins.
- lane: q_nu (samples, + = late), q_sw (samples the odd 16ths wait)
- table: 8193 cells, two banks of 4096 (256 bars) and a dummy; cell 0 = rest, 0..1 velocity, +2 = dub throw
- out: trig (1 on the hit's first sample), gate (held 64 samples), vel (the hit's velocity, held), age (samples since the hit)"""
- """a kit synth as a function of its gate signal: qv(QG) is the synth with its gate slider replaced by the sequencer's gate"""

### studio/inst/uni_next.py
- #osc1_wave / osc2_wave index
- #filter_mode index
- #every live input with its neutral default (what an unset knob plays)
- #THE FEATURE PACK (mrmustard's savi: studio/inst/uni_blocks.lib + .py). Faust computes every branch, so "off" still
- #costs cpu inside one binary: a part only runs the heavier binary when its patch names a block. tier 0 core,
- #1 core + blocks (wavetable, sync, phase distortion, folder, ring/am, freq shift, comb, modal, formant bank, morph
- #and dual-peak filters, acid ladder, distortion flavours, xlfos, chaos, step lane, env2/3, 8-slot mod matrix,
- #flanger, chorus, phaser, dub delay, space, greyhole), 2 = tier 1 + the physical-model voices (pluck, e-guitar,
- #brass, flute, bowed). Switching tier is the only time a patch reloads a binary.
- #'32bars', '1/16': phrase-long or synced mod
- #the knobs no bass recipe moves (260 sections of all five moods, scanned 12-07): the bass slot plays them as constants
- #the knobs no lead recipe moves (168 uni1_b parts over 260 sections of all five moods, scanned 12-07), played as these constants
- #savi 12-07 (mrmustard: "start the midbass rewrite... each must sound the same"): the knobs no midbass/midbass_ans recipe moves
- #(1085 parts over 1507 sections of both poles, scanned 12-07), played as these constants by the uni2 slots
- #the mod bank stays live: one midbass in ~250 rides modSet
- #savi 12-07 (mrmustard: "take the saving from the bass slot's math"): a slot built for one role folds the knobs its role never moves into constants, so Faust drops those blocks from the binary
- #savi 11-29 (mrmustard: "make the voices it sheds cheaper, uni2_a first"): parabolic sine for the slow mod sines, Pade tanh in the voice's saturators; -37 dB from exact, 21% cheaper
- #savi 12-06 (mrmustard: "cut that slot's math"): every pow(2, x) ran Math.pow per sample (pitch, cutoff, detune); a 2^frac polynomial times an integer shift runs instead (0.0002 cents)
- #savi 12-06 (mrmustard: "cut that slot's math, every part kept"): the fm operator and its feedback ran two Math.sin calls per sample; a corrected parabola (0.1% from exact) runs instead
- """any synth.py params -> {knob: value} for the universal voice, plus 'mono' (which binary plays it)."""
- """CONTROL-RATE build (lanmower 11-24, faustdoc optimizing): every knob stays live, but as an hslider the
- worklet writes with setParamValue once per 128-sample block, not an audio-rate input filled every sample.
- Measured in node (the page's runtime): acid 21% -> 12% of a core, arp 13.4% -> 10.5% (DawDreamer). Inputs: lanes only."""

### studio/rack.py
- #--- the kit module: Kit as a plain class driven by the rack
- #lanmower 11-24 "most sounds inaudible": every dropped-and-rebuilt wasm instance reserved fresh memory until the worklet hit
- #"WebAssembly.instantiate(): Out of memory" (bass and sweep on their page). The rack keeps instances: the kit never drops a track voice
- #mrmustard 11-25 "as few wasm instances as you can, ideally one": the kit's tracks are parts of the rack's ONE instance (Host)
- #savi 11-27 (mrmustard "no hit is worked out in JS"): the lane's setup strike rolls no dice and pans nothing: Faust's lane does both per hit
- #--- the voice module: preview's Voice as a plain class (studio/synth_host.py's transform)
- #11-26: the rack's two voice/kit banks (live-band.yml hits, studio/voices.json); setlist.yml is gone
- #mrmustard 11-25 "combine the rack's Faust parts into one wasm instance": every drum track and every melodic voice of the set
- #compiles into ONE Faust program (each in its own environment and hgroup), so the page makes ONE wasm instance and ONE memory
- #[key, kind, model/voice, code, nin, lanes, curved]
- #savi 11-27 (mrmustard "we dont want parts in js"): a curved knob is a smoothed slider, no longer an input JS ramps sample by sample.
- #JS writes the target once when it changes; Faust glides it with a one-pole whose time constant is the old ramp (128 samples),
- #so its first step is the old linear ramp's slope and it never jumps further than the old ramp did
- #savi 12-07: voices no recipe ever modulates (260 sections of all five moods scanned): built without the four-lfo mod bank
- #mrmustard 11-25 "leave as much room for the synth": dawdreamer timed each voice's own reverb at up to 72% of it (sweep 1.38 -> 0.38 % of a core);
- #every voice now sends into ONE shared reverb (a convolver on the rack's 5th output), its own wet level the send
- #the knobs are sliders now: only the lanes' notes come in
- #every knob a live input; scripts/lib/data/patchbay.json says which part plays which slot
- #mrmustard 11-26 "all the music code, including the driving of notes and beats, must sit in faust so there's no sync loss":
- #every drum part is driven by studio/inst/seq.py's sample clock; its two inputs carry only the score (table index, value)
- #savi 11-27: a drum part's outs: dry L/R, then its own room send L/R
- #mrmustard 11-28 "if there's any math that does the same thing and is cheaper, use it": Faust's wasm calls sin/cos/tan/
- #tanh/exp/log/log10/pow as JS imports, ~148 calls a sample. studio/fastmath/build.mjs is the same functions as wasm,
- #bit-identical in f32 on 300k inputs each; a 20k-call probe at start links whichever this browser runs faster
- #(V8: wasm ~3x faster per call, rack -22% in chrome; JavaScriptCore: Math stays).
- #savi 11-27: each drum's room send is its Faust outs 3/4 (decided per hit in Faust: a ghost breathes in by q_ga); JS only sums the bus
- #drums: an index pointer instead of shift() over the score queue
- #the kit's JS scheduler stands down: the Faust clock decides every hit
- """studio/rack.py: THE RACK. lanmower 11-24 "cant it all be one music program, like a eurorack" / "graph all the faust material
- as a single optimized setup". Builds scripts/live/rack-next.program.js: ONE AudioWorklet node holding the drum kit
- (scripts/live/kit.program.js's Kit, every drum a DawDreamer Faust hit) and every melodic part (scripts/preview.program.js's
- Voice, the engine the bass plays on: bass_<song>, <part>_<song> from studio/wasm.py) as modules on one clock, one output graph.
- outputs: 0 drum bus (tape sat + glue), 1 drum room send, 2 drum dub send, 3 melodic bus
- params:  { kit: { song, bpm, swing, A, B, bed, dub, hits, gain }, parts: [{ id, voice, gain, pattern, bpm, origin, playing, ...knobs }] }
- Re-run after kit.program.js, preview.program.js or studio/wasm.py change: python3 studio/rack.py"""

### studio/offline/ddsrc.py
- """studio/offline/ddsrc.py: writes the Faust source of every rack module (kit host, each slot kind, bus) to DIR/<hash>.dsp, keyed by the same
- hash the rack names its wasm with, so DawDreamer compiles exactly what the browser runs. Runs rack.py with its output sent to a scratch file.
- python3 studio/offline/ddsrc.py /tmp/ddw/src"""

Faust comments removed from strings in studio/inst/kit.py, seq.py and uni_next.py, verbatim:

### studio/inst/kit.py (Faust code in Python strings)
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- exp(0-t/T) as a one-pole: the exp runs at control rate (faustdoc: optimizing)
- mrmustard 11-28: shorter, drier: wires ring about half as long
- savi 11-27 (mrmustard): ~19% shared by both ears; 40% overshot to -2.8/-3.1 dB side, this aims at the ~-1.3 reference
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- exp(0-t/T) as a one-pole: the exp runs at control rate (faustdoc: optimizing)
- savi 12-06 (mrmustard "make the hats cheaper"): one filter bank for the middle, the ears split by one cheap high-passed side;   // savi 11-27 (mrmustard): ~19% shared by both ears; 40% overshot to -2.8/-3.1 dB side, this aims at the ~-1.3 reference
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- savi 11-27 (mrmustard): ~19% shared by both ears; 40% overshot to -2.8/-3.1 dB side, this aims at the ~-1.3 reference
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- exp(0-t/T) as a one-pole: the exp runs at control rate (faustdoc: optimizing)
- brief 11-26 3-stage hit: click 0-6 ms, body 6-45 ms, then this chamber air 45-130 ms
- savi 12-07 (mrmustard: "math way more efficient"): st 0 makes both ears the same chain, so it runs once
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- exp(0-t/T) as a one-pole: the exp runs at control rate (faustdoc: optimizing)
- savi 12-06 (mrmustard "make the hats cheaper"): one filter bank for the middle, the ears split by one cheap high-passed side;   // savi 11-27 (mrmustard): ~19% shared by both ears; 40% overshot to -2.8/-3.1 dB side, this aims at the ~-1.3 reference
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- savi 11-27 (mrmustard): ~50% shared grains (19% left it 0.5 dB wide): track three's shaker-only intro/break read +0.1 dB side above 5 kHz
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- exp(0-t/T) as a one-pole: the exp runs at control rate (faustdoc: optimizing)
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes
- mrmustard 11-25: sample-start offset (s): the hit starts this far into its own envelopes

### studio/inst/seq.py (Faust code in Python strings)
- savi 11-27 (mrmustard "no hit is worked out in JS"): every hit's dice are rolled here, a hash of the step and the lane's seed,
- so every page hears the same take. q_hv: velocity wander, q_p/q_pw: where the lane sits and how far each hit strays,
- q_hm: late humanize (samples, x0..2.5 per hit, the old JS triangle roll)
- stage 1 of the score in Faust (mrmustard 11-26): the lane's Euclid ring is worked out here from six dials per window
- (hits, loop, turn, keep share x1000, velocity, head velocity), not written as steps. Cell 0 lets the ring play,
- -1 (a rested bar, a fill's cut) holds it, a written hit plays as written. Dials, not tables: near free per sample.

### studio/inst/uni_next.py (Faust code in Python strings)
- the post fx sit after every lane is summed, so only the free-running sources reach them (xlfo1-3, chaos, steps);
- a note-bound source (env, vel, key, lfo1/2 per lane) reads 0 here
- savi 12-06 (mrmustard: "optimise the math"): osc2 and its fm envelope run only while osc2 is in the mix; a lead with osc2_mix 0 paid a whole fm operator per voice for silence
- savi 12-06 (mrmustard: "optimise the math"): the svf modes and the formant bank run one trig-free TPT state-variable core;
- tan comes from its [3/2] Pade (0.2% to 0.4 SR), so no tan or division chain runs per sample per filter
- savi 12-06 (mrmustard: "optimise the math"): mid/side. L and R differ only by the unison spread, so the full chain runs once on the mid;
- the side runs the filter alone, at the drive's small-signal gain, and only while unison is on: a voice without unison pays one chain, not two
- savi 12-06 (mrmustard: optimise the math): a flat shelf runs no biquad
- savi 12-06 (merkaba.yml "smeared bass mids"): only the band above the split is smeared by an allpass disperser and mixed back low; the band under it stays clean
- wet 0 adds exact silence
- savi 11-27 (mrmustard "fix the relative volumes of everything"): the slow leveller. c_lv = this voice's target RMS (0 = off);
- a 4 s power follower, held while the voice is silent so a rest never pumps it up, eased over 3 s, clamped to +-12 dB

- Kaggle CPU kernel heclgang/bush-synth-dawdreamer, version 9 (unstripped Faust sources, the same as the local build before the strip): rack-next.program.js sha256 4da58675 equals the local build byte for byte. Stripping the Faust comments changes only the uni1_a slot's embedded metadata (a `code` field and its data length, label 1d99165dd76a becomes 7b03fc67ad6d); the DSP code section before it is identical.
- studio/.rackwasm-next-slots.json is rack.py's slot cache (about 10 MB, keyed by each Faust source). The 12-15 push timed out with HTTP 408 at about 200 KB, so that sync commit left the cache at its previous version; rack.py rebuilds any missing entry.
- A Kaggle kernel started right after a source dataset version is created can run the previous version. Wait for the new version before pushing the kernel, and check the output's rack hash against the local build.
- The comment-only template text of kit.program.js and rack-next.program.js is in upstream bush-doof 191a9335 (`git show 191a9335:scripts/live/kit.program.js`); the committed programs are comment-free after the build.
