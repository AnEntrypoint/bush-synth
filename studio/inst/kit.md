# kit.drum: one synthesised drum machine (no samples)
`inst: kit.drum` · `params: { preset: kick_909, decay: 0.5, room: 0.2 }`: preset first, explicit keys override, `model` swaps synthesis.
Pattern tokens: `X` accent (louder, brighter, decay×accent_decay) · `x` hit · `o` ghost (vel .45: ~-12 dB and darker).
Swept params (`sweeps:`) are read per hit for hit keys and per sample for the space (lpf hpf bitcrush room room_size delay_fb delay_wet drive).

## Models
kick snare clap rim tom hat cymbal ride crash cowbell shaker conga bongo clave woodblock zap/laser fm_perc rumble noise_burst glitch

## Params (range · default)
| hit | | space / feel | |
|---|---|---|---|
| tune Hz (or per model) · kick 50, snare 185, hat 205… | | lpf 20–20000 · 20000 | |
| decay s 0.02–3 · per model | | hpf 20–2000 · 20 | |
| tone 0–1 · .5 (brightness / HP / noise colour) | | bitcrush 0–1 · 0 | |
| drive 0–1 · 0 | | room 0–1 wet · 0 · room_size 0–1 · .4 · room_tone 0–1 · .5 | |
| click 0–1 · .5 (kick transient) | | delay '1/16' '1/8' '1/8d' '1/4' '1/4t'… · off; delay_fb 0–.9 · .4; delay_wet 0–1 · 0 (or `delay: {time, fb, wet}`) | |
| pitch_env ratio 1–8 · 1 · pitch_time s .005–.1 · .03 | | vel_curve .5–3 · 1.4 (gain = vel^curve) | |
| sub 0–1 · 0 (kick tail) | | accent 0–1 · .3 extra level · accent_decay .5–8 · 1.15 | |
| snappy 0–1 · .6 · body2 ratio 1.2–2.5 · 1.62 (snare) | | humanize_ms 0–10 · 0 · humanize_vel 0–.2 · 0 (seeded) | |
| bursts 1–8 · 4 · spread_ms 3–30 · 10 (clap) | | pan_spread 0–1 · 0 | |
| bell 0–1 · .3 · noise 0–1 · .3 (metals) | | choke bool · false (next hit cuts the ring) | |
| ratio .5–4 · 1.41 · index 0–10 · 3 (fm_perc) | | pitch_by_note bool · false (event note retunes) | |
| sweep 1–40 · 1 (zap span; glitch pitch step) · stutter 2–12 · 6 · stutter_ms 10–60 · 28 | | variants 1–8 · 4 (round-robin, seeded) | |

Open/closed hat on one track: `{ preset: hat_909_closed, accent_decay: 6, choke: true }` → `x` closed, `X` open.

## Presets
- kick_909: punchy clicky 909 · techno, house · kick_808_long: boomy sub 808 · trap, hip-hop, bass music
- kick_techno_deep: dark driven thump · dark/progressive techno · kick_industrial: distorted crushed slam · industrial, hard techno, EBM
- kick_house_punch: short tight punch · house, disco, garage · kick_lofi_soft: muffled crushed thud · lo-fi, boom-bap
- snare_909: bright snappy · techno, house, breaks · snare_808: tonal soft · electro, hip-hop, synthwave
- snare_lofi: dusty crushed in a small room · lo-fi, boom-bap · snare_trap_crisp: high tight crack · trap, drill
- clap_909: classic 4-burst · house, techno · clap_big_room: wide clap in a big hall · big room, trance, EDM
- hat_909_closed: tight metallic tick · everything 4/4 · hat_909_open: open sizzle, choked · house offbeats
- hat_808: softer purer tick · electro, hip-hop · hat_trap_roll: bright short, steep velocity, spread · trap rolls
- ride_jazz: long washy bell ride, humanised · jazz, nu-jazz, lo-fi · ride_techno: tight bright ride + 1/8d echo · techno
- crash: long noisy crash with air · transitions, rock, EDM · cowbell_808: two-square 540/800 · electro, funk, trap
- rim_808: hard rimshot click · electro, minimal, dancehall · tom_808: tuned boom, follows notes · 808 fills, melodic toms
- conga_hi / conga_lo: modal hand drums, humanised · afro house, latin, disco · bongo: high slap · latin, tribal house
- shaker: humanised 3-grain noise · house, pop, afro · clave / woodblock: wooden clicks · latin, minimal
- perc_metal: FM metal hit + 1/8d echo · industrial, dark techno · rumble_techno: kick-driven dark reverb rumble (whole stem through the room, driven, 180 Hz lpf) · hard/dark techno
- zap: fast laser sweep · electro, dub, sci-fi · noise_burst: band noise hit · fx, risers, industrial · glitch: crushed stutter · idm, glitch hop

## Psy / progressive / funky house (added for the psy-house set)
- kick_psy_prog: ~170 ms layered kick (fast 6x downward sweep, noise snap, soft-clip), leaves room for an offbeat rolling bass · psy prog, grouch
- kick_house_round: warm round house kick, ~300 ms, short sub tail · deep / prog house
- kick_daft_compressed: saturated, pumping filter-house kick · french house
- clap_house_layered: 6-burst layered clap with short room, round-robin · house
- snare_rim_ghost: humanised rim for ghost notes · funky house, psy funk
- hat_psy_open_shuffle / hat_house_open: open offbeat hats, choked · psy / house offbeats
- shaker_live / tamb_16th: humanised 16ths with wide spread · organic grooves
- conga_house_hi / conga_house_lo / bongo_house: played hand drums, panned · tribal / afro house
- perc_tribal_tom: tuned tom, follows notes · tribal fills
- perc_bubble: resonant-filter water drop (model drop: noise through a rising swept resonance) with 3/16 echo, follows notes · grouch-style bubbles
- perc_metal_psy: bright FM metal tick with 3/16 echo · nervasystem-style percussion
- perc_woodblock_psy: echoing woodblock · playful psy funk
- fx_zap_psy: FM plink-zap (inharmonic ratio 2.13) with echo · psy fx

## Matured synthesis (2026-11-24)
Every voice is real-world-ish synthesis, no square clusters: kicks = sine body on an exponential down-sweep + band-noise snap + low knock, soft-clipped; hats/shakers/tamb = per-hit noise bands up to 16 kHz, L and R drawn independently (decorrelated, LR corr ~0.2), round-robin variants; `jingle` 0–1 adds tambourine zils to the shaker model; claps = bursts + a dense early-reflection tail; rim = struck shell modes (short) + band crack + air click; congas/bongos = inharmonic membrane modes (1, 1.59, 2.14, 2.30…) + damped slap; model `drop` = water drop.
- kick_psy_tight: ~140 ms, hard click, very fast sweep · psy prog under a busy rolling bass
- hat_closed_soft: soft dark closed tick, gentle velocity · funky house 16ths
- perc_rimclick_dry: tiny dry rimclick · minimal, psy funk ghost notes
- snare_house_tight: short snappy house snare, small room · funky house, nu-disco
- clap_snap_dry: 3-burst dry finger-snap clap · deep house, french house
- perc_shaker_egg: soft egg shaker 16ths, humanised · deep / afro house

## lift (style key, night garden pass 3)
`lift` = dB a voice's output sits above the shared PEAK (0.5) after normalising; 0 = as always. Bright, low-crest
voices (noise hats, shakers) peak like a kick but carry far less energy, so without it they vanish in the mix.
Night garden: hat_909_closed +7, hat_house_open +5, shaker_live +6. Metal hat fizz (8.5-11.5 kHz) raised 0.55 -> 0.9 x air.
Measured drums-only (opening/drop, 8 bars): highs vs sub +10 dB over the old kit, air vs sub +7.5 dB, width 0.26/0.29 -> 0.58.
