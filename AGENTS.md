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
- Upstream commits pulled: up to bush-doof 55c5828.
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

## Not in this tree
- studio/live.py and studio/synth_host.py: studio/rack.py needs them to regenerate rack-next.program.js.
- The world's director (band.js) and spawner: bush-doof.

## Generator settings
Every tunable number is a DEFAULTS row in scripts/live/gen/{index,rhythm,bass,melody,psy}.js. BASE merges them. studio/guide.py validates guide paths against BASE.
