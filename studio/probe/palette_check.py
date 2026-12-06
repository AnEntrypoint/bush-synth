import sys, os, json, math, argparse, subprocess, multiprocessing
HERE = os.path.dirname(os.path.abspath(__file__)); STUDIO = os.path.dirname(HERE); ROOT = os.path.dirname(STUDIO)
sys.path.insert(0, STUDIO); sys.path.insert(0, os.path.join(STUDIO, 'inst'))
GEN = os.path.join(ROOT, 'scripts', 'live', 'gen')
BPM = 138.0; BARS = 4; STEPS = 16
KICK_KEYS = ['decay', 'pitch_env', 'pitch_time', 'click', 'tone', 'sub', 'knock', 'env_shape', 'body_sat', 'click_hz', 'click_ms']
TOP_KEYS = ['tone', 'decay']; TOPS = ['hat', 'shaker', 'ride', 'clap', 'rim']
NODE = """
const [dir] = process.argv.slice(-1);
const p = await import(dir + '/palette.js'), m = await import(dir + '/melody.js'), b = await import(dir + '/bass.js'), r = await import(dir + '/rhythm.js');
process.stdout.write(JSON.stringify({ palette: p.PALETTE, melody: m.DEFAULTS, bass: b.DEFAULTS, rhythm: r.DEFAULTS }));
"""

def load():
    out = os.environ.get('GEN_PROOF_OUT', '/workspace/scratch/proof'); os.makedirs(out, exist_ok=True); mjs = os.path.join(out, 'palette_check_run.mjs'); open(mjs, 'w').write(NODE)
    r = subprocess.run(['node', mjs, GEN], capture_output=True, text=True); os.remove(mjs)
    if r.returncode: raise SystemExit('node failed: ' + r.stderr[-1500:])
    return json.loads(r.stdout)

def fit(limits, k, v):
    l = limits.get(k)
    return min(l[1], max(l[0], v)) if isinstance(l, list) and len(l) > 1 and isinstance(v, (int, float)) else v

def part_patch(M, P, over):
    step = 60.0 / BPM / 4; lim = M.get('limits') or {}
    p = dict(P['patch'], **over)
    p['cutoff'] = math.sqrt(P['cutoff_low'] * P['cutoff_high']); p['reso'] = (P['reso_low'] + P['reso_high']) / 2
    p['delay_time'] = P.get('delay_steps', 1.5) * step
    if P.get('lfo1_steps', 0) > 0 and 'lfo1_rate' not in over: p['lfo1_rate'] = 1 / (P['lfo1_steps'] * step)
    return {k: fit(lim, k, v) for k, v in p.items()}

def note_clip(note, hold):
    row = [note] + ['-'] * (hold - 1) + ['.'] * (BARS * STEPS - hold)
    return [' '.join(row[i:i + STEPS]) for i in range(0, BARS * STEPS, STEPS)]

def jobs_of(D):
    import gen_proof as G
    pal, M, B, R = D['palette'], D['melody'], D['bass'], D['rhythm']; jobs = []
    VJ = json.load(open(os.path.join(STUDIO, 'voices.json'))); uni = set((VJ.get(B['voice']) or {}).get('params') or {})
    uni |= {k for k, a in (('osc1_wave', 'osc1'), ('osc2_wave', 'osc2'), ('filter_mode', 'filter')) if a in uni}
    def add(group, name, track, gain, keys, allowed, weight):
        bad = sorted(k for k in keys if k not in allowed)
        jobs.append(dict(group=group, name=name, track=track, gain=gain, bad=bad, weight=weight))
    for pid, entries in pal['parts'].items():
        P = M['parts'][pid]; hold = int(max(1, min(32, round(P['hold_steps'])))); note = 'e%d' % (P['octave'] + 1)
        for e in [dict(name='(default)', weight=0, gain=1, patch={})] + entries:
            tid, s = G.voice_track(P['voice'], pid); t = G.instrument_for(tid, s)
            t['id'] = pid; t['kind'] = 'note'; t['params'] = dict(t.get('params') or {}, **G.unpatch(part_patch(M, P, e['patch'])))
            t['clips'] = {'a': note_clip(note, hold)}
            add(pid, e['name'], t, P['gain'] * float(e.get('gain', 1)), e['patch'], set(P['patch']), e['weight'])
    for e in [dict(name='(default)', weight=0, gain=1, patch={})] + pal['bass']:
        tid, s = G.voice_track(B['voice'], 'bass'); t = G.instrument_for(tid, s)
        patch = dict(B.get('patch_extra') or {}, **e['patch'])
        if 'cutoff' not in e['patch']: patch['cutoff'] = round((B['cutoff_low'] + B['cutoff_high']) / 2)
        t['id'] = 'bass'; t['kind'] = 'note'; t['params'] = dict(t.get('params') or {}, **G.unpatch(patch)); t['nudge_ms'] = 0
        t['clips'] = {'a': note_clip('e1', 1)}
        add('bass', e['name'], t, float(t.get('gain', 0.33)) * float(e.get('gain', 1)), e['patch'], uni, e['weight'])
    def drum(tid, over):
        t = G.instrument_for(tid, 'song12'); base = dict((R.get('patch') or {}).get(tid) or {})
        t['params'] = {**(t.get('params') or {}), **base, **over}; t['nudge_ms'] = 0; t['swing'] = 0; t['params'].pop('nudge_ms', None)
        t['clips'] = {'a': ['X . . . . . . . . . . . . . . .'] + ['. . . . . . . . . . . . . . . .'] * (BARS - 1)}
        return t
    for e in [dict(name='(default)', weight=0, gain=1, patch={})] + pal['kick']:
        t = drum('kick', e['patch']); add('kick', e['name'], t, float(t['gain']) * float(e.get('gain', 1)), e['patch'], set(KICK_KEYS), e['weight'])
    for tid in TOPS:
        for e in [dict(name='(default)', weight=0, gain=1, patch={})] + pal['tops']:
            over = e['patch'].get(tid) or {}; g = e.get('gain', 1); g = g.get(tid, 1) if isinstance(g, dict) else g
            t = drum(tid, over); stray = [k for k in e['patch'] if k not in TOPS]
            add('tops.' + tid, e['name'], t, float(t['gain']) * float(g), list(over) + stray, set(TOP_KEYS) | ({'tune'} if tid == 'rim' else set()), e['weight'])
    return jobs

def measure(job):
    import numpy as np
    import render as RD
    SR = RD.SR; tr = job['track']
    sections = [dict(name='a', bars=BARS, energy=0.6)]; song = RD.resolve_song(dict(title='palette', bpm=BPM, swing=0, sections=sections, tracks=[tr]))
    tr = song['tracks'][0]; sections = song['sections']
    total = int(round(BARS * SR * 60.0 / BPM * 4)); n = total + RD.TAIL
    raw = []
    try:
        import importlib
        S = importlib.import_module('inst.synth'); o1 = S._run
        def spy1(*a, **k):
            out = o1(*a, **k); raw.append(float(np.abs(out).max())); return out
        S._run = spy1
        PR = importlib.import_module('inst.presets'); o2 = PR._hp
        def spy2(*a, **k):
            out = o2(*a, **k); raw.append(float(np.abs(out).max())); return out
        PR._hp = spy2
    except Exception: pass
    try: st, _ = RD.render_track(tr, sections, song, n, total, [])
    except Exception as ex: return dict(job, track=None, error=str(ex)[:160])
    x = np.asarray(st, np.float64) * job['gain']; mono = x.mean(0) if x.ndim > 1 else x
    peak = float(np.abs(x).max())
    if raw and raw[-1] > 0: peak = raw[-1] * job['gain']
    if peak < 1e-6: return dict(job, track=None, peak_db=-180.0, centroid=0.0, decay_ms=0.0, silent=True)
    w = int(SR * 0.005); env = np.sqrt(np.convolve(mono ** 2, np.ones(w) / w, mode='same')); ip = int(env.argmax()); thr = env[ip] * 0.1
    above = np.nonzero(env > thr)[0]; on = int(above[0]); off = int(above[-1])
    floor = np.nonzero(env > env[ip] * 0.01)[0]; seg = mono[int(floor[0]):int(floor[-1]) + 1]
    seg = seg * np.hanning(2 * len(seg))[len(seg):] if len(seg) > 64 else seg
    S = np.abs(np.fft.rfft(seg, max(4096, len(seg)))); f = np.fft.rfftfreq(max(4096, len(seg)), 1.0 / SR)
    mag = float((S * f).sum() / max(S.sum(), 1e-12)); cen = float((S * S * f).sum() / max((S * S).sum(), 1e-12))
    return dict(job, track=None, peak_db=20 * math.log10(peak), centroid=cen, centroid_mag=mag, decay_ms=(off - ip) * 1000.0 / SR, span_ms=(off - on) * 1000.0 / SR)

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--only', default=''); ap.add_argument('--jobs', type=int, default=4); ap.add_argument('--json', default='')
    a = ap.parse_args(); D = load(); jobs = jobs_of(D)
    if a.only: jobs = [j for j in jobs if j['group'].startswith(a.only)]
    with multiprocessing.get_context('spawn').Pool(a.jobs) as pool: res = pool.map(measure, jobs, chunksize=1)
    groups = {}
    for r in res: groups.setdefault(r['group'], []).append(r)
    ok = dict(silent=True, spread=True, level=True, keys=True); summary = []
    for g, rows in groups.items():
        print(f'\n{g}'); ref = next((r for r in rows if r['name'] == '(default)'), None)
        for r in rows:
            if r.get('error'): print(f"  {r['name']:16s} ERROR {r['error']}"); ok['silent'] = False; continue
            tail = ''
            if r['bad']: tail += ' BADKEYS ' + ','.join(r['bad']); ok['keys'] = False
            if r.get('silent'): tail += ' SILENT'; ok['silent'] = False
            if ref and r is not ref and not r.get('silent'): tail += f"  fit_gain x{10 ** ((ref['peak_db'] - r['peak_db']) / 20):.2f}"
            print(f"  {r['name']:16s} peak {r['peak_db']:7.1f} dB  centroid {r['centroid']:8.0f} Hz (mag {r.get('centroid_mag', 0):6.0f})  decay20 {r['decay_ms']:8.0f} ms{tail}")
        v = [r for r in rows if r['name'] != '(default)' and not r.get('error') and not r.get('silent')]
        if len(v) < 2: continue
        c = [r['centroid'] for r in v]; d = [max(r['decay_ms'], 1.0) for r in v]; p = [r['peak_db'] for r in v]
        octv = math.log2(max(c) / min(c)); dr = max(d) / min(d); lv = max(p) - min(p)
        s1 = octv >= 1; s2 = dr >= 2; s3 = lv <= 2
        ok['spread'] &= s1 and s2; ok['level'] &= s3
        print(f"  = {len(v)} variants  centroid spread {octv:.2f} oct {'ok' if s1 else 'FAIL'}  decay spread {dr:.1f}x {'ok' if s2 else 'FAIL'}  peak range {lv:.1f} dB {'ok' if s3 else 'FAIL'}")
        summary.append(dict(group=g, variants=len(v), centroid_oct=round(octv, 2), decay_x=round(dr, 1), peak_range_db=round(lv, 1)))
    print('\nchecks: non_silent %s  spread %s  level %s  keys %s' % tuple('pass' if ok[k] else 'FAIL' for k in ('silent', 'spread', 'level', 'keys')))
    if a.json: json.dump(dict(ok=ok, summary=summary, rows=res), open(a.json, 'w'), indent=1)
    sys.exit(0 if all(ok.values()) else 1)

if __name__ == '__main__': main()
