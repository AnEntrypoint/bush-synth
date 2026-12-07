# bush synth

An endless generative set, playable in the browser: a Faust synth rack compiled to WebAssembly, a seeded section generator that writes drums, bass and parts, and a control surface to steer it.

Extracted from [bush-doof](https://github.com/AnEntrypoint/bush-doof) (the world). Only the music is here.

## Run it

    npm run serve          # static server on http://localhost:8080
    open http://localhost:8080/web/index.html#play

Press Play to start the set. Stop silences the rack; the set keeps its own time, like a radio, so Play resumes where the music is.

## The control surface (web/)

- transport: Play/Stop, current section, elapsed time, bpm, next section, energy
- scope and spectrum from the rack's output
- steer: mood, mood blend, arc stretch. Changes apply at the next section boundary, the set never restarts
- mixer: kit and bass levels with mute, every part with level, mute and solo
- live and rack panels: what the generator chose and the rack's own state
- header chip: the paired WebAssembly module, verified in the browser (sha256 and export count against dist/rack.json)

## The WebAssembly pair

- scripts/live/rack-next.program.js is the rack: one AudioWorklet program with the Faust WASM embedded as base64.
- `npm run wasm` extracts that module to dist/rack.wasm and writes dist/rack.json (size, sha256, validity, exports, imports). The page checks both files against each other on load.

## Layout

- web/ the control surface (index.html, app.js, style.css)
- scripts/live/engine.js the engine: clock, director, rack, mixer
- scripts/live/clock.js the section clock (guide steering to section timeline)
- scripts/live/director.js the director: plan to kit, bass and parts parameters for the rack
- scripts/live/gen/ the generator: guide, plan, rhythm, bass, melody, psy, arrange, palette, seed, defaults
- scripts/live/rack-next.program.js the rack; kit.program.js and preview.program.js are its sources
- scripts/lib/data/ guide.json (steering), kits.yml, snares.yml, live-band.yml and their .json builds
- studio/ the Faust sources (Python emitting Faust strings), the WASM compiler (wasm.py), mix bus, offline proof tools
- kaggle/ the DawDreamer kernel that runs the studio build on Kaggle
- tests/ the checks below


## Controls

- arrangement: the current section and the next eight, with their bars, energy and mood. Jump to any of them; skip to next section from the transport.
- step grids: under each drum track and each part, 16 toggles mute single steps. Playheads show where each track is in its bar. All on restores a track.
- transport: Play/Stop (space), elapsed time, bpm, the current and next section, energy
- master: volume, mute (m), record to a WebM take with download, peak and RMS meters
- steer the set: mood, mood blend, arc stretch, arc bars, and the kit, bass and parts levels in the generator. Changes apply at the next section boundary.
- bus and dub: every bus knob of the Faust bus (cm, cthr, dub hi and lo, lead dB and hi and lo), plus air, dub feedback and dub time
- drums: per track level, mute, solo, and a parameter list. Each parameter is a multiplier on that track's own values, so 1 is the set's value.
- bass and parts: level, mute, solo, and each numeric voice parameter as an absolute value
- presets: save the whole control state as JSON, load it back, or reset everything. Loading and resetting reload the page, and the playing set stops with it.

## Observe and manipulate

- observe: a live event log (section changes, jumps, control changes, guide edits, rack state, transport, errors), a full state snapshot refreshed each second, and downloads of both as JSON.
- guide: the live guide now as editable JSON. Apply writes it into the running guide; the change takes effect at the next section boundary.
- console: JavaScript with `bush` in scope. `bush.engine()`, `bush.snapshot()`, `bush.events(kind)`, `bush.mix`, `bush.guide`, `bush.jumpTo(sec)`, `bush.play()`, `bush.stop()`. Ctrl+Enter runs it.

## Checks

- `npm test` runs two checks. tests/director.test.mjs replays 841 ticks (7 minutes of set time) and compares the director's output hash by hash with the upstream bush-doof code it was ported from (fixture: tests/fixtures/director.golden.json). tests/render.test.mjs renders six seconds of the rack offline.
- `npm run test:browser` drives headless Chromium over DevTools: loads the page, verifies the WASM, plays, and checks audio reaches the analyser. Needs Chromium; set CHROMIUM and PAGE_URL if needed.

## Build steps

- `npm run data` regenerates the JSON builds of the YAML data (uses the yaml package).
- `npm run wasm` extracts and checks dist/rack.wasm.

## Rebuilding the WebAssembly

The Faust voices are built by studio/wasm.py with DawDreamer, which needs Python 3.13 and the dawdreamer package. kaggle/run.py runs that build on a Kaggle kernel (see AGENTS.md for the datasets it reads). The committed rack-next.program.js is the build output. studio/rack.py regenerates it and needs DawDreamer, so it runs on Kaggle with the same kernel.
