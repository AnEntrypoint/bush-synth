#!/usr/bin/env python3
import sys, os, json, copy, argparse, subprocess, math
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(HERE, 'inst'))
DATA = os.path.join(ROOT, 'scripts', 'lib', 'data')
INDEX = os.path.join(ROOT, 'scripts', 'live', 'gen', 'index.js')
OUT = os.environ.get('GEN_PROOF_OUT', '/workspace/scratch/proof')
CONF = json.load(open(os.path.join(HERE, 'gen_proof.json')))
CAL_MIX = {'kit': 0.42, 'bass': 0.85, 'parts': 3.5}
BANDS = ['band_20_60', 'band_60_130', 'band_130_400', 'band_400_2500', 'band_2500_8000', 'band_8000_20000']
NODE = """
const [index, guideText, from, count] = process.argv.slice(-4);
const m = await import(index);
const raw = JSON.parse(guideText);
const guide = m.resolve('now' in raw || 'toward' in raw ? raw : { now: raw }, {});
let bar0 = 0; const rows = [];
for (let idx = 0; idx < +from + +count; idx++) {
  const sec = m.plan(guide, idx, bar0);
  if (idx >= +from) { const { g, ...head } = sec; rows.push({ sec: head, g: { steps: g.steps, mix: g.mix, pocket_ms: g.pocket_ms, swing: g.swing }, out: m.section(sec) }); }
  bar0 += sec.bars;
}
process.stdout.write(JSON.stringify({ base: m.BASE, rows }));
"""

FEEL_GA = {'hat': 0.22, 'shaker': 0.28, 'rim': 0.3}   # scripts/live/gen/rhythm.js feel defaults
def sweep_at(entry, bar, sec_bars):
    a, z = entry[0], entry[1]; base = a + (z - a) * max(0.0, min(1.0, bar / max(1, sec_bars))); v = base
    for g in entry[2:]:
        if isinstance(g, dict) and g['at'] <= bar < g['at'] + g['bars']: v = base + (g['to'] - base) * ((bar - g['at']) / g['bars']) ** g.get('curve', 1)
    return v

def faust_bus(rendered, tracks, sr, render=None):
    """savi 11-27: score what the room plays: kit stems into the bus's kit-dry pair, every other stem into the melodic-dry
    pair, at their faders; sends left at zero (dry foreground only), through studio/inst/bus.py's Faust code in DawDreamer."""
    import dawdreamer as dd, numpy as np
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'inst')); import bus as BUS
    n = max(v.shape[1] for v in rendered.values()); ins = np.zeros((10, n), np.float32); kinds = {}
    for tr in tracks:
        st = rendered.get(tr['id'])
        if st is None: continue
        kit = 'kind' not in tr   # the kit's lanes carry no kind; bass, bed and every melodic part do
        kinds[tr['id']] = 'kit' if kit else 'mel'; o = 0 if kit else 6; g = float(tr.get('gain', 0.5))
        ins[o:o + 2, :st.shape[1]] += st * g
        if kit and render:   # rack-next: a ghost (o/g, under 0.6 velocity) breathes into the room by feel.ga; a throw (D/d) goes whole into the dub
            ga = FEEL_GA.get(tr['id'].split('_')[0], 0)
            for keep, pair, amt in (('og', 2, ga), ('Dd', 4, 1.0)):
                if not amt: continue
                cl = {k: [' '.join(c if c in keep else '.' for c in str(row).split()) for row in v] if isinstance(v, list) else v for k, v in (tr.get('clips') or {}).items()}
                if not any(any(c in keep for c in str(r).split()) for v in cl.values() if isinstance(v, list) for r in v): continue
                try: sub = render(dict(tr, clips=cl))
                except Exception: continue
                ins[pair:pair + 2, :sub.shape[1]] += sub * g * amt; kinds[tr['id']] += '+' + ('room' if pair == 2 else 'dub')
        if not kit:   # rack.py: each voice sends 0.35 x its reverb_wet into the one shared horizon (the bus's 5th pair)
            v = 0.35 * float((tr.get('params') or {}).get('reverb_wet') or 0)
            if v: ins[8:10, :st.shape[1]] += st * g * v
    if os.environ.get('PROOF_FAUSTBUS') == 'v': open('/tmp/fb_route.txt', 'w').write(repr([(t['id'], str(t.get('clips'))[:300], t.get('feel'), (t.get('params') or {}).get('feel')) for t in tracks if 'kind' not in t][:4]) + chr(10) + repr(kinds) + chr(10) + repr([(t['id'], sorted(t.keys()), {k: v for k, v in (t.get('params') or {}).items() if k in ('room', 'reverb_wet', 'verb', 'dub', 'delay_wet')}) for t in tracks]))
    eng = dd.RenderEngine(sr, 128); pb = eng.make_playback_processor('in', ins); fp = eng.make_faust_processor('bus'); fp.set_dsp_string(BUS.code())
    def bus(x):
        e = dd.RenderEngine(sr, 128); a = e.make_playback_processor('in', x); f = e.make_faust_processor('bus'); f.set_dsp_string(BUS.code())
        e.load_graph([(a, []), (f, ['in'])]); e.render(n / sr); return np.asarray(e.get_audio(), np.float32)
    full = bus(ins); stems = os.environ.get('PROOF_STEMS')
    if stems:
        os.makedirs(stems, exist_ok=True); front = ins.copy(); front[2:6] = 0; front[8:10] = 0
        np.savez_compressed(os.path.join(stems, 'stems.npz'), full=full, front=bus(front), **{'stem_' + t['id']: rendered[t['id']] * float(t.get('gain', 0.5)) for t in tracks if t['id'] in rendered})
        json.dump({'sr': sr, 'kinds': kinds, 'clips': {t['id']: t.get('clips') for t in tracks}}, open(os.path.join(stems, 'stems.json'), 'w'))
    return full

def generate(guide, start, count, index=None):
    os.makedirs(OUT, exist_ok=True); mjs = os.path.join(OUT, 'gen_proof_run.mjs'); open(mjs, 'w').write(NODE)
    r = subprocess.run(['node', mjs, index or INDEX, json.dumps(guide), str(start), str(count)], capture_output=True, text=True)
    os.remove(mjs)
    if r.returncode: raise SystemExit('node failed: ' + r.stderr[-2000:])
    return json.loads(r.stdout)

_SONGS = None
def song_file(name):
    global _SONGS
    if _SONGS is None: _SONGS = json.load(open(os.path.join(HERE, 'instruments.json')))
    return _SONGS.get(str(name))

def instrument_for(track_id, song, fallback='song12'):
    for s in (song, fallback):
        tracks = song_file(s) if s else None
        if tracks and track_id in tracks:
            t = copy.deepcopy(tracks[track_id])
            for k in ('clips', 'sweeps', 'mute', 'solo'): t.pop(k, None)
            return t
    return None

def voice_track(voice, default_id):
    v = str(voice or '')
    if '_song' in v:
        tid, s = v.rsplit('_song', 1)
        return tid, 'song' + s
    return default_id, 'song12'

def unpatch(patch):
    import uni_next as U
    out = {}
    def name(table, v): return table[int(round(v))] if isinstance(v, (int, float)) and 0 <= int(round(v)) < len(table) else v
    for k, v in (patch or {}).items():
        if k in ('osc1_wave', 'osc2_wave'): out[k[:4]] = name(U.WAVES, v)
        elif k == 'filter_mode': out['filter'] = name(U.FILTERS, v)
        elif k == 'sub_wave': out[k] = 'sine' if not v else 'square'
        elif k in ('lfo1_shape', 'lfo2_shape'): out[k] = name(U.LFOS, v)
        elif k == 'delay_pp': out['delay_pingpong'] = bool(v)
        elif k in ('uni1', 'level'): continue
        elif k.endswith('_src') or k.endswith('_via'): out[k] = name(getattr(U, 'MOD_SOURCES', []), v)
        elif k.endswith('_dst'): out[k] = name(getattr(U, 'MOD_TARGETS', []), v)
        else: out[k] = v
    return out

def chunk(pattern, steps, start, bars):
    toks = str(pattern or '').split(); rows = [' '.join(toks[i:i + steps]) for i in range(0, len(toks), steps)]
    rows = [r for r in rows if len(r.split()) == steps]
    return [rows[(start + i) % len(rows)] for i in range(bars)] if rows else []

def sounding(rows): return any(tok not in ('.', '-') for r in rows for tok in r.split())

def window_of(sec, seconds, where):
    total = int(sec['bars']); want = max(1, int(seconds * sec['bpm'] / 240.0)); want = max(4, want // 4 * 4) if total >= 4 else total
    bars = min(total, want); spare = total - bars
    start = 0 if where == 'start' else spare if where == 'end' else (spare // 2) // 4 * 4
    return start, bars

def to_score(row, base, seconds=45.0, where='middle'):
    sec, g, out = row['sec'], row['g'], row['out']
    steps = int(g['steps']); start, bars = window_of(sec, seconds, where); name = sec['name']; missing = []
    mix, mix0 = g['mix'], CAL_MIX
    tracks = []
    for tid, rows in (out.get('tracks') or {}).items():
        rows = [rows] if isinstance(rows, str) else list(rows or [])
        if not rows: continue
        cut = [rows[(start + i) % len(rows)] for i in range(bars)]
        if not sounding(cut): continue
        t = instrument_for(tid, out.get('song'))
        if t is None: missing.append(tid); continue
        if isinstance((out.get('patch') or {}).get(tid), dict): t['params'] = dict(t.get('params') or {}, **out['patch'][tid])
        t['gain'] = float(t.get('gain', 0.5)) * mix['kit'] / mix0['kit'] * float((out.get('trim') or {}).get(tid, 1)); t['clips'] = {name: cut}
        tracks.append(t)
    b = out.get('bass')
    if b and b.get('pattern'):
        cut = chunk(b['pattern'], steps, start, bars); tid, s = voice_track(b.get('voice'), 'bass')
        t = instrument_for(tid, s)
        if t is None: missing.append('bass')
        elif sounding(cut):
            t['id'] = 'bass'; t['kind'] = 'note'; t['params'] = dict(t.get('params') or {}, **unpatch(b.get('patch')))
            t['gain'] = float(b.get('gain', t.get('gain', 0.33))) * mix['bass'] / mix0['bass'] * float((out.get('trim') or {}).get('bass', 1))
            t['nudge_ms'] = b['nu'] if isinstance(b.get('nu'), (int, float)) else g['pocket_ms']
            t['clips'] = {name: cut}; tracks.append(t)
    for p in out.get('parts') or []:
        if not p or not p.get('pattern'): continue
        cut = chunk(p['pattern'], steps, start, bars); tid, s = voice_track(p.get('voice'), p.get('id'))
        t = instrument_for(tid, s) or instrument_for(p.get('id'), s)
        if t is None: missing.append(str(p.get('id'))); continue
        if not sounding(cut): continue
        t['id'] = str(p.get('id')); t['kind'] = 'note'; t['params'] = dict(t.get('params') or {}, **unpatch(p.get('patch')))
        t['gain'] = float(p.get('gain', t.get('gain', 0.3))) * mix['parts'] / mix0['parts'] * float((out.get('trim') or {}).get(str(p.get('id')), 1))
        a0, a1 = start / max(1, sec['bars']), (start + bars) / max(1, sec['bars'])
        sw = {k: [sweep_at(v, start + i / 16, sec['bars']) for i in range(int(bars * 16) + 1)] if any(isinstance(g, dict) for g in v[2:]) else [sweep_at(v, start, sec['bars']), sweep_at(v, start + bars, sec['bars'])] for k, v in (p.get('sweeps') or {}).items()}
        if sw: t['sweeps'] = {name: sw}
        t['clips'] = {name: cut}; tracks.append(t)
    ids = [t['id'] for t in tracks]
    for i, t in enumerate(tracks):
        if ids.index(t['id']) != i: t['id'] = f"{t['id']}_{i}"
    song = dict(title=f"gen {sec['idx']} {name}", bpm=float(sec['bpm']), swing=float(out.get('swing', g['swing']) or 0), sections=[dict(name=name, bars=bars, energy=float(sec['energy']))], tracks=tracks)
    if out.get('dub') is not None: song['dub'] = {name: out['dub']}
    if out.get('bed') is not None: song['bed'] = {name: out['bed']}
    return song, dict(start=start, bars=bars, missing=missing)

def onsets_per_bar(mono, sr, bars):
    import numpy as np
    from scipy import signal
    f, t, Z = signal.stft(mono, sr, nperseg=1024, noverlap=768); mag = np.log1p(40 * np.abs(Z))
    flux = np.maximum(0, np.diff(mag, axis=1)).sum(0)
    if not flux.size or flux.max() <= 0: return 0.0
    hop = 256 / sr; med = signal.medfilt(flux, 2 * int(0.1 / hop) + 1)
    pk, _ = signal.find_peaks(flux, height=med + 0.08 * flux.max(), distance=max(1, int(0.045 / hop)))
    return round(len(pk) / max(1, bars), 1)

def db(v): return 20 * math.log10(max(float(v), 1e-9))

def render_one(job):
    import numpy as np
    from scipy.io import wavfile
    import render as RD, refmeasure
    song = RD.resolve_song(job['song']); sections = song['sections']; SR = RD.SR
    if os.environ.get('GEN_PROOF_DRIVE'): song['master'] = dict(song.get('master') or {}, drive_db=float(os.environ['GEN_PROOF_DRIVE']))
    bar_len = SR * 60.0 / song['bpm'] * 4; total = int(round(sum(s['bars'] for s in sections) * bar_len)); n = total + RD.TAIL
    tracks = song['tracks']; res = dict(tracks=len(tracks), bars=sections[0]['bars'])
    if os.environ.get('GEN_PROOF_SOLO'): tracks = song['tracks'] = [t for t in tracks if t['id'] in os.environ['GEN_PROOF_SOLO'].split(',')]
    if not tracks: return dict(res, silent=True)
    kick = next((t for t in tracks if t['id'] == 'kick'), None)
    kick_evs = RD.events_for(kick, sections, song['bpm'], song.get('swing', 0)) if kick else []
    rendered, raw, failed = {}, np.zeros((2, total), np.float32), []
    for tr in tracks:
        try: st, _ = RD.render_track(tr, sections, song, n, total, kick_evs)
        except Exception as e: failed.append(f"{tr['id']}: {str(e)[:80]}"); continue
        rendered[tr['id']] = st; raw += st * float(tr.get('gain', 0.5))
    tracks = [t for t in tracks if t['id'] in rendered]
    if os.environ.get('GEN_PROOF_STEMS'):   # each voice's RMS at its fader, in dB against the kick's
        lv = {t['id']: db(np.sqrt(((rendered[t['id']] * float(t.get('gain', 0.5))) ** 2).mean()) + 1e-12) for t in tracks}
        k = lv.get('kick'); res['stems'] = {i: round(v - k, 1) if k is not None else round(v, 1) for i, v in sorted(lv.items(), key=lambda x: -x[1])}
    if failed: res['failed'] = failed
    if not rendered or float(np.abs(raw).max()) < 1e-7: return dict(res, silent=True)
    res['raw_peak_db'] = round(db(np.abs(raw).max()), 1); res['raw_rms_db'] = round(db(np.sqrt((raw ** 2).mean())), 1)
    if job.get('raw_npy'): np.save(job['raw_npy'], raw)
    if job.get('raw_only'):
        x = raw
    else:
        if os.environ.get('PROOF_FAUSTBUS'): x = faust_bus(rendered, tracks, SR, lambda t: RD.render_track(t, sections, song, n, total, kick_evs)[0])   # the room's own bus (studio/inst/bus.py), no numpy master
        else:
            x = RD.mixbus.process(rendered, tracks, song, SR) if RD.mixbus else np.tanh(raw * 0.9)
            if RD.mixbus and RD.tone_on(song, sections): x = RD.tone_mix(rendered, tracks, song, sections)
    x = np.asarray(x, np.float32)[:, :total]
    if job.get('raw_npy') and not job.get('raw_only'): np.save(job['raw_npy'], x)
    wavfile.write(job['wav'], SR, x.T)
    sr, W, sc = refmeasure.load(job['wav']); y = np.asarray(W, np.float32) / sc
    row = refmeasure.analyse(y, sr); row.pop('hat_phase_hist', None); row.pop('bass_32nd_profile', None)
    res['row'] = {k: (None if v is None or (isinstance(v, float) and math.isnan(v)) else float(v)) for k, v in row.items()}
    # the full-mix kick read picks up the off-beat bass under 150 Hz: kick features come from the kick's own stem, tempo from the mix's onset autocorrelation
    if 'kick' not in rendered:   # no kick in this window: a kick read here would measure the bass
        for k in ('kick_f0', 'kick_knock_hz', 'kick_tail_ms_-20dB', 'kick_click_db'): res['row'].pop(k, None)
    if 'kick' in rendered and not os.environ.get('GEN_PROOF_SOLO'):
        ks = np.asarray(rendered['kick'], np.float32)[:, :total].T; kr = refmeasure.analyse(ks / (np.abs(ks).max() + 1e-9), SR)
        for k in ('kick_f0', 'kick_knock_hz', 'kick_tail_ms_-20dB', 'kick_click_db'):
            if kr.get(k) is not None and not (isinstance(kr[k], float) and math.isnan(kr[k])): res['row'][k] = float(kr[k])
    res['row']['bpm'] = (kick_bpm(np.asarray(rendered['kick'], np.float32)[:, :total].mean(0), SR) if 'kick' in rendered else None) or tempo_acf(y.mean(1), sr) or res['row'].get('bpm')
    res['peak_db'] = round(db(np.abs(y).max()), 1)
    res['lufs'] = round(RD.mixbus.loudness(x, SR), 1) if RD.mixbus else res['row']['rms_db']
    res['onsets_per_bar'] = onsets_per_bar(y.mean(1), sr, sections[0]['bars'])
    if not job.get('keep'): os.remove(job['wav'])
    return res

def kick_bpm(k, sr):
    import numpy as np
    from scipy import signal
    e = signal.sosfiltfilt(signal.butter(2, 30, 'low', fs=sr, output='sos'), np.abs(k))
    pk, _ = signal.find_peaks(e, height=e.max() * 0.3, distance=int(sr * 0.15))
    if len(pk) < 6: return None
    b = 60 / np.median(np.diff(pk) / sr)
    while b < 95: b *= 2   # halftime kick: the beat is twice its spacing
    return round(float(b), 1)

def tempo_acf(m, sr):
    import numpy as np
    hop = 256; n = len(m) // hop
    if n < 64: return None
    fr = np.abs(m[:n * hop]).reshape(n, hop).max(1); fl = np.maximum(np.diff(np.log(fr + 1e-6)), 0); fl -= fl.mean()
    ac = np.correlate(fl, fl, 'full')[len(fl) - 1:]; fps = sr / hop
    lags = np.arange(len(ac)); bpm = 60 * fps / np.maximum(lags, 1); ok = (bpm >= 70) & (bpm <= 190)
    if not ok.any(): return None
    L = int(lags[ok][np.argmax(ac[ok])])
    h = L // 2   # octave check: a half-tempo peak whose half-lag still correlates strongly is the real beat
    if h > 0 and 60 * fps / h <= 190 and ac[h - 1:h + 2].max() > 0.5 * ac[L]: L = h + int(np.argmax(ac[h - 1:h + 2])) - 1
    return round(float(60 * fps / L), 1)

def run_job(label, song, raw_npy=None, raw_only=False, keep=False):
    os.makedirs(OUT, exist_ok=True)
    safe = ''.join(c if c.isalnum() or c in '-_' else '_' for c in label)
    jf = os.path.join(OUT, safe + '.job.json'); rf = os.path.join(OUT, safe + '.res.json')
    json.dump(dict(song=song, wav=os.path.join(OUT, safe + '.wav'), raw_npy=raw_npy, raw_only=raw_only, keep=keep, res=rf), open(jf, 'w'))
    r = subprocess.run([sys.executable, os.path.abspath(__file__), '--one', jf], capture_output=True, text=True)
    try:
        if r.returncode or not os.path.exists(rf): return dict(error=(r.stderr or r.stdout)[-600:])
        return json.load(open(rf))
    finally:
        for f in (jf, rf):
            if os.path.exists(f): os.remove(f)

SPANS = os.environ.get('GEN_PROOF_SPANS', 'measured')

def spans_for(artist):
    import refmeasure, yaml
    if SPANS != 'sections': return refmeasure.spans(artist)
    d = yaml.safe_load(open(os.path.join(HERE, 'refs', 'sections.yml')))['spans']
    rows = d.get(artist) if artist else yaml.safe_load(open(os.path.join(HERE, 'refs', 'sections.yml'))).get('all')
    return {k: [v['lo'], v['hi']] for k, v in (rows or {}).items() if isinstance(v, dict) and v.get('lo') is not None}

def verdict_of(res, artist):
    import refmeasure
    v = refmeasure.verdict(res['row'], spans_for(artist)); miss = {k: s for k, s in v.items() if s != 'in'}
    return v, miss

def line(label, sec, info, res, artist, full=False):
    head = f"{label:22s} {sec['name']:7s} e{sec['energy']:.2f} {sec['bpm']:5.1f}bpm bars {info['start']}+{info['bars']}"
    if info['missing']: head += f" no-instrument:{','.join(info['missing'])}"
    if res.get('error'): return head + ' RENDER FAILED ' + res['error'].strip().splitlines()[-1]
    if res.get('silent'): return head + f" SILENT ({res['tracks']} tracks sounding)"
    row = res['row']; v, miss = verdict_of(res, artist)
    s = head + f" trk {res['tracks']:2d} | peak {res['peak_db']:6.1f} dBFS raw {res['raw_peak_db']:6.1f} rms {res['raw_rms_db']:6.1f} | {res['lufs']:6.1f} LUFS | bands " + ' '.join(f"{row[b]:5.1f}" for b in BANDS)
    s += f" | onsets/bar {res['onsets_per_bar']:5.1f} | vs {artist or 'all'}: {len(v) - len(miss)}/{len(v)} in"
    if miss: s += ' | out: ' + ', '.join(f"{k} {round(row[k], 1)} ({m})" for k, m in miss.items())
    if res.get('failed'): s += ' | track errors: ' + '; '.join(res['failed'])
    if full: s += '\n' + '\n'.join(f"    {k:24s} {str(round(row[k], 1) if row.get(k) is not None else None):>8s}  span {str(refmeasure_span(artist).get(k)):18s} {v.get(k, 'n/a')}" for k in refmeasure_span(artist))
    if res.get('stems'): s += '\n    stems vs kick dB: ' + ' '.join(f'{k} {v}' for k, v in res['stems'].items())
    return s

def refmeasure_span(artist): return spans_for(artist)

def get_path(tree, path):
    for k in path.split('.'): tree = tree[int(k)] if isinstance(tree, list) else tree[k]
    return tree

def set_path(tree, path, value):
    keys = path.split('.'); node = tree
    for k in keys[:-1]: node = node.setdefault(k, {})
    node[keys[-1]] = value
    return tree

def deep(a, b):
    if not isinstance(a, dict) or not isinstance(b, dict): return copy.deepcopy(a if b is None else b)
    o = copy.deepcopy(a)
    for k, v in b.items(): o[k] = deep(a.get(k), v)
    return o

def extremes(path, value):
    span = CONF['sweep_spans'].get(path)
    if span: return span
    if isinstance(value, bool): return [False, True]
    if isinstance(value, (int, float)):
        if 0 <= value <= 1: return [0, 1]
        if value > 1: return [max(1, round(value / 3)) if float(value).is_integer() else value / 3, value * 3]
        return [value * 3, -value * 3]
    return None

def sweep_targets(specs, base):
    out = []
    for spec in specs:
        path, _, rng = spec.partition('=')
        if rng:
            lo, hi = rng.split('::'); out.append((path, json.loads(lo), json.loads(hi))); continue
        try: value = get_path(base, path)
        except (KeyError, IndexError, ValueError): print(f"{path:34s} NOT A SETTING in BASE"); continue
        if isinstance(value, dict):
            for k, v in value.items():
                e = extremes(f"{path}.{k}", v)
                if e: out.append((f"{path}.{k}", e[0], e[1]))
            continue
        e = extremes(path, value)
        if e: out.append((path, e[0], e[1]))
        else: print(f"{path:34s} needs explicit extremes: {path}=<json>::<json>")
    return out

def now_of(guide): return guide['now'] if isinstance(guide, dict) and ('now' in guide or 'toward' in guide) else guide

def with_now(guide, over):
    if isinstance(guide, dict) and ('now' in guide or 'toward' in guide): return dict(guide, now=deep(guide.get('now') or {}, over))
    return deep(guide or {}, over)

def raw_render(label, guide, idx, a, bus=False, where=None):
    gen = generate(guide, idx, 1, a.gen); row = gen['rows'][0]
    song, info = to_score(row, gen['base'], a.seconds, where or a.window)
    npy = os.path.join(OUT, label + '.npy')
    res = run_job(label, song, raw_npy=npy, raw_only=not bus)
    return row, res, npy

def take_pair(path, lo, hi, guide, a, bus, where):
    import numpy as np
    takes = []
    for tag, val in (('lo', lo), ('hi', hi)):
        row, res, npy = raw_render(f"sweep_{tag}", with_now(guide, set_path({}, path, val)), a.start, a, bus, where)
        x = np.load(npy) if os.path.exists(npy) else None
        if os.path.exists(npy): os.remove(npy)
        takes.append((res, x))
    return takes

def residual_of(xa, xb):
    import numpy as np
    if xa is None or xb is None or xa.shape != xb.shape: return 0.0
    ref = max(float(np.sqrt((xa ** 2).mean())), float(np.sqrt((xb ** 2).mean())), 1e-9)
    return db(float(np.sqrt(((xb - xa) ** 2).mean())) / ref)

def do_sweep(a, guide):
    import numpy as np
    base = generate(guide, a.start, 1, a.gen)['base']; base = deep(base, now_of(guide) or {})
    targets = sweep_targets(a.sweep or [k for k in base if k != 'arc'], base)
    floor = CONF['residual_floor_db']; moved, still = [], []
    print(f"sweep on section {a.start}, {a.seconds:.0f} s window, dry sum first, then through the mix bus at the section's start and end when the dry middle does not move; residual = level of (hi - lo) against the louder take, floor {floor} dB")
    for path, lo, hi in targets:
        via = 'dry sum, ' + a.window
        takes = take_pair(path, lo, hi, guide, a, False, None)
        for where in ('start', 'end'):
            (ra, xa), (rb, xb) = takes
            if ra.get('error') or rb.get('error') or (xa is None) != (xb is None) or (xa is not None and residual_of(xa, xb) > floor): break
            via = 'mix bus, ' + where; takes = take_pair(path, lo, hi, guide, a, True, where)
        (ra, xa), (rb, xb) = takes
        if ra.get('error') or rb.get('error'): print(f"{path:34s} RENDER FAILED {(ra.get('error') or rb.get('error')).strip().splitlines()[-1]}"); still.append(path); continue
        if xa is None and xb is None: print(f"{path:34s} {json.dumps(lo)} .. {json.dumps(hi)}: both silent  NOT MOVED"); still.append(path); continue
        if xa is None or xb is None:
            print(f"{path:34s} {json.dumps(lo)} .. {json.dumps(hi)}: one side silent, other peak {(ra if xb is None else rb)['raw_peak_db']} dBFS  MOVES"); moved.append(path); continue
        resid = residual_of(xa, xb)
        level = rb['row']['rms_db'] - ra['row']['rms_db']; bands = {b: rb['row'][b] - ra['row'][b] for b in BANDS}; top = max(bands, key=lambda k: abs(bands[k]))
        ons = rb['onsets_per_bar'] - ra['onsets_per_bar']; ok = resid > floor
        print(f"{path:34s} {json.dumps(lo)} .. {json.dumps(hi)}: residual {resid:6.1f} dB | level {level:+5.1f} dB | {top} {bands[top]:+5.1f} dB | onsets/bar {ons:+5.1f} | {via} | {'MOVES' if ok else 'NOT MOVED'}")
        (moved if ok else still).append(path)
    print(f"moved {len(moved)}/{len(moved) + len(still)}: {', '.join(moved)}")
    if still: print(f"not moved: {', '.join(still)}")

def corner_guide(name, spec):
    import yaml
    now = copy.deepcopy(spec.get('now') or {}); src = 'gen_proof.json'
    for ext in ('.yml', '.json'):
        p = os.path.join(DATA, 'guides', str(spec.get('guide_file')) + ext)
        if spec.get('guide_file') and os.path.exists(p):
            d = yaml.safe_load(open(p)) or {}; now = deep(now, d.get('now', d) if isinstance(d, dict) else {}); src = os.path.relpath(p, ROOT); break
    return now, src

def do_corners(a):
    rows = []
    for name, spec in CONF['corners'].items():
        if a.only and name not in a.only: continue
        now, src = corner_guide(name, spec); artist = spec.get('artist')
        print(f"== {name} (overrides from {src}, measured against {artist or 'all artists'}) {json.dumps(now)[:300]}")
        for idx in a.corner_sections:
            gen = generate(now, idx, 1, a.gen); row = gen['rows'][0]
            song, info = to_score(row, gen['base'], a.seconds, a.window)
            res = run_job(f"{name}_{idx}", song, keep=a.keep)
            print(line(f"{name}#{idx}", row['sec'], info, res, artist, full=not (res.get('error') or res.get('silent'))), flush=True)
            rows.append(dict(corner=name, artist=artist, guide=src, idx=idx, sec=row['sec'], info=info, res=res))
    if a.json: json.dump(rows, open(a.json, 'w'), indent=1)

def stubs(index):
    d = os.path.dirname(index or INDEX); out = []
    for f in ('rhythm.js', 'bass.js', 'melody.js'):
        p = os.path.join(d, f)
        if not os.path.exists(p) or os.path.getsize(p) < 400: out.append(f)
    return out

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--guide', default=open(os.path.join(HERE, '..', 'scripts', 'lib', 'data', 'guide.json')).read()); ap.add_argument('--sections', type=int, default=6); ap.add_argument('--from', dest='start', type=int, default=0)
    ap.add_argument('--seconds', type=float, default=45.0); ap.add_argument('--window', choices=['start', 'middle', 'end'], default='middle')
    ap.add_argument('--artist'); ap.add_argument('--gen'); ap.add_argument('--keep', action='store_true'); ap.add_argument('--full', action='store_true')
    ap.add_argument('--sweep', nargs='*'); ap.add_argument('--corners', action='store_true'); ap.add_argument('--corner-sections', type=int, nargs='*', default=[2, 4])
    ap.add_argument('--only', nargs='*'); ap.add_argument('--json')
    ap.add_argument('--score', action='store_true'); ap.add_argument('--one')
    a = ap.parse_args()
    if a.one:
        job = json.load(open(a.one)); json.dump(render_one(job), open(job['res'], 'w')); return
    guide = json.loads(a.guide); os.makedirs(OUT, exist_ok=True)
    st = stubs(a.gen)
    print(f"generator {a.gen or INDEX}" + (f" | STILL STUBS: {', '.join(st)}" if st else ' | rhythm, bass, melody all hold real content'))
    if a.sweep is not None: return do_sweep(a, guide)
    if a.corners: return do_corners(a)
    gen = generate(guide, a.start, a.sections, a.gen)
    for row in gen['rows']:
        song, info = to_score(row, gen['base'], a.seconds, a.window)
        if a.score: print(json.dumps(song)[:4000]); continue
        res = run_job(f"sec{row['sec']['idx']}", song, keep=a.keep)
        print(line(f"#{row['sec']['idx']}", row['sec'], info, res, a.artist, a.full), flush=True)

if __name__ == '__main__': main()
