#!/usr/bin/env python3
import sys, os, json, copy, time, shutil, hashlib, itertools, argparse
from concurrent.futures import ProcessPoolExecutor
HERE = os.path.dirname(os.path.abspath(__file__)); STUDIO = os.path.dirname(HERE); ROOT = os.path.dirname(STUDIO)
CACHE = '/tmp/audio_variety'
os.environ['PROOF_FAUSTBUS'] = '1'; os.environ['GEN_PROOF_OUT'] = CACHE
sys.path.insert(0, STUDIO)
import numpy as np
from scipy import signal
import gen_proof as GP, refmeasure, refsections

MOODS = ('grouch', 'dirty-hippy')
KINDS = {2: 'groove', 4: 'peak'}
CYCLES = range(8)
SECTIONS_PER_TRACK = 6
SECONDS = 30.0
SILENT_RMS_DB = -60.0
MEASURED = [k for k in refsections.KEYS] + ['crest_db']
MEASURED = list(dict.fromkeys(MEASURED))
ONSET_BANDS = (('onsets_per_bar_lt200', 0, 200), ('onsets_per_bar_200_2k', 200, 2000), ('onsets_per_bar_gt2k', 2000, 16000))
MEL_BANDS = 24; MEL_LO = 30.0; MEL_HI = 16000.0
FRAME_S = 1024 / 48000.0
MIN_N = 3
OUT_JSON = os.path.join(HERE, 'audio_variety.json')

def mel(f): return 2595.0 * np.log10(1.0 + f / 700.0)
def unmel(m): return 700.0 * (10.0 ** (m / 2595.0) - 1.0)

def mel_bank(freqs):
    edges = unmel(np.linspace(mel(MEL_LO), mel(MEL_HI), MEL_BANDS + 2)); bank = np.zeros((MEL_BANDS, len(freqs)))
    for i in range(MEL_BANDS):
        a, b, c = edges[i], edges[i + 1], edges[i + 2]
        bank[i] = np.clip(np.minimum((freqs - a) / (b - a), (c - freqs) / (c - b)), 0, None)
    return bank

def heard(mono, sr, bpm):
    mono = np.asarray(mono, np.float64); mono = mono / (np.sqrt((mono ** 2).mean()) + 1e-12)
    n = int(round(FRAME_S * sr)); n += n % 2; hop = n // 4
    f, t, Z = signal.stft(mono, sr, nperseg=n, noverlap=n - hop); A = np.abs(Z); keep = f <= MEL_HI
    mag = np.log1p(40 * A[keep]); fk = f[keep]; rise = np.maximum(0, np.diff(mag, axis=1))
    bars = len(mono) / sr * bpm / 240.0; hop_s = hop / sr; out = {}
    for name, lo, hi in ONSET_BANDS:
        flux = rise[(fk >= lo) & (fk < hi)].sum(0)
        if not flux.size or flux.max() <= 0: out[name] = 0.0; continue
        med = signal.medfilt(flux, 2 * int(0.1 / hop_s) + 1)
        pk, _ = signal.find_peaks(flux, height=med + 0.08 * flux.max(), distance=max(1, int(0.045 / hop_s)))
        out[name] = len(pk) / max(bars, 1e-9)
    out['spectral_flux_mean'] = float(rise.mean())
    power = (A ** 2).mean(1); bands = mel_bank(f) @ power; db = 10 * np.log10(bands / (bands.sum() + 1e-20) + 1e-12)
    for i, v in enumerate(db): out[f'mel_{i:02d}_db'] = float(v)
    return out

def mel_shape(feat):
    v = np.array([feat[f'mel_{i:02d}_db'] for i in range(MEL_BANDS)]); return v - v.mean()

def cosine_distance(a, b): return 1.0 - float(a @ b / (np.linalg.norm(a) * np.linalg.norm(b) + 1e-12))

def mean_pairwise(shapes):
    d = [cosine_distance(a, b) for a, b in itertools.combinations(shapes, 2)]
    return float(np.mean(d)) if d else None

def render(job):
    from scipy.io import wavfile
    key = hashlib.sha1(json.dumps(job['song'], sort_keys=True).encode()).hexdigest()[:16]
    wav = os.path.join(CACHE, job['label'] + '.wav'); side = os.path.join(CACHE, f"{job['label']}.{key}.json")
    if os.path.exists(wav) and os.path.exists(side): res = json.load(open(side))
    else:
        res = GP.run_job(job['label'], job['song'], keep=True)
        if not res.get('error'): json.dump(res, open(side, 'w'))
    out = {k: job[k] for k in ('label', 'mood', 'cycle', 'kind', 'idx', 'name', 'bpm', 'start', 'bars')}
    out['tracks'] = res.get('tracks'); out['error'] = res.get('error'); row = res.get('row')
    if not row or not os.path.exists(wav): return dict(out, silent=True, features={})
    sr, x = wavfile.read(wav); x = np.asarray(x, np.float32)
    feat = {k: row.get(k) for k in MEASURED}; feat.update(heard(x.mean(1), sr, job['bpm']))
    out['rms_db'] = row.get('rms_db'); out['peak_db'] = res.get('peak_db'); out['lufs'] = res.get('lufs')
    out['silent'] = bool(res.get('silent')) or row.get('rms_db') is None or row['rms_db'] < SILENT_RMS_DB
    return dict(out, features=feat)

def reference(job):
    feat = {k: job['row'].get(k) for k in MEASURED}; fn = os.path.join(refsections.REFS, job['file'])
    if os.path.exists(fn):
        sr, W, sc = refmeasure.load(fn); mid = job['start_s'] + job['length_s'] / 2.0; half = min(job['length_s'], SECONDS) / 2.0
        x = np.asarray(W[int((mid - half) * sr):int((mid + half) * sr)], np.float32) / sc
        if len(x) > sr * 4: feat.update(heard(x.mean(1) if x.ndim > 1 else x, sr, job['bpm']))
    return dict(artist=job['artist'], kind=job['kind'], at=job['at'], bpm=job['bpm'], features=feat)

def reference_jobs():
    import yaml
    tracks = yaml.safe_load(open(os.path.join(STUDIO, 'refs', 'sections.yml')))['tracks']; jobs = []
    for tname, t in tracks.items():
        for piece in t.get('pieces') or []:
            for i, s in enumerate(piece.get('sections') or []):
                if s.get('kind') not in KINDS.values() or t.get('artist') not in MOODS: continue
                bpm = s['bpm'] if s.get('bpm_reliable') and s.get('bpm') else piece.get('tempo_bpm') or s.get('kick_spacing_bpm')
                jobs.append(dict(artist=t['artist'], kind=s['kind'], at=f"{tname}/{piece['piece']}/{i + 1}-{s['kind']}", file=t['file'], start_s=s['start_s'], length_s=s['length_s'], bpm=float(bpm), row=s))
    return jobs

def our_jobs(guide):
    jobs = []
    for mood in MOODS:
        pinned = copy.deepcopy(guide); pinned.setdefault('now', {})['mood'] = mood
        gen = GP.generate(pinned, 0, max(CYCLES) * SECTIONS_PER_TRACK + max(KINDS) + 1)
        for cycle in CYCLES:
            for k, kind in KINDS.items():
                row = gen['rows'][cycle * SECTIONS_PER_TRACK + k]; song, info = GP.to_score(row, gen['base'], SECONDS, 'middle')
                jobs.append(dict(label=f"{mood}_c{cycle}_{kind}", mood=mood, cycle=cycle, kind=kind, idx=row['sec']['idx'], name=row['sec']['name'], bpm=float(row['sec']['bpm']), start=info['start'], bars=info['bars'], song=song))
    return jobs

def spread(values):
    v = [float(x) for x in values if x is not None and not (isinstance(x, float) and np.isnan(x))]
    if len(v) < MIN_N: return None
    return dict(n=len(v), std=float(np.std(v, ddof=1)), lo=float(min(v)), hi=float(max(v)), mean=float(np.mean(v)))

def compare(ours, theirs):
    names = list(dict.fromkeys(k for r in ours + theirs for k in r['features'])); rows = []
    for name in names:
        a = spread([r['features'].get(name) for r in ours]); b = spread([r['features'].get(name) for r in theirs])
        ratio = a['std'] / b['std'] if a and b and b['std'] > 0 else None
        span = (a['hi'] - a['lo']) / (b['hi'] - b['lo']) if a and b and b['hi'] > b['lo'] else None
        rows.append(dict(feature=name, ours=a, artist=b, ratio=ratio, span_ratio=span))
    mo = [mel_shape(r['features']) for r in ours if 'mel_00_db' in r['features']]; ma = [mel_shape(r['features']) for r in theirs if 'mel_00_db' in r['features']]
    da, db = mean_pairwise(mo), mean_pairwise(ma)
    cos = dict(feature='mel_shape_mean_pairwise_cosine', ours=da, artist=db, ours_n=len(mo), artist_n=len(ma), ratio=da / db if da is not None and db else None)
    return rows, cos

def tidy(x):
    if isinstance(x, dict): return {k: tidy(v) for k, v in x.items()}
    if isinstance(x, (list, tuple)): return [tidy(v) for v in x]
    if isinstance(x, (float, np.floating)): return None if np.isnan(x) else round(float(x), 4)
    if isinstance(x, np.integer): return int(x)
    return x

def show(v, digits=2): return 'n/a' if v is None else f"{v:.{digits}f}"

def span_text(s): return 'n/a'.ljust(34) if not s else f"std {s['std']:8.2f} [{s['lo']:9.2f} .. {s['hi']:9.2f}] n{s['n']:<2d}"

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--keep-cache', action='store_true'); ap.add_argument('--workers', type=int, default=os.cpu_count() or 1); ap.add_argument('--top', type=int, default=10)
    a = ap.parse_args(); t0 = time.time(); os.makedirs(CACHE, exist_ok=True)
    guide = json.load(open(os.path.join(ROOT, 'scripts', 'lib', 'data', 'guide.json')))
    jobs = our_jobs(guide); refjobs = reference_jobs()
    with ProcessPoolExecutor(a.workers) as pool:
        renders = list(pool.map(render, jobs)); refs = list(pool.map(reference, refjobs, chunksize=4))
    silent = [r['label'] for r in renders if r['silent']]; groups = []; ranking = []
    for mood in MOODS:
        for kind in KINDS.values():
            ours = [r for r in renders if r['mood'] == mood and r['kind'] == kind and not r['silent']]
            theirs = [r for r in refs if r['artist'] == mood and r['kind'] == kind]
            rows, cos = compare(ours, theirs)
            groups.append(dict(mood=mood, section=kind, ours_n=len(ours), artist_n=len(theirs), features=rows, mel_cosine=cos))
            for r in rows + [cos]:
                if r['ratio'] is not None: ranking.append(dict(mood=mood, section=kind, feature=r['feature'], ratio=r['ratio'], ours=r['ours'], artist=r['artist']))
    ranking.sort(key=lambda r: (r['ratio'], r['mood'], r['section'], r['feature']))
    for g in groups:
        print(f"== {g['mood']} {g['section']}: ours {g['ours_n']} tracks, artist {g['artist_n']} reference sections")
        print(f"   {'feature':32s} {'ours spans':38s} {'the artist spans':38s} ratio(std)")
        for r in sorted(g['features'], key=lambda r: (r['ratio'] is None, r['ratio'] or 0)):
            print(f"   {r['feature']:32s} {span_text(r['ours']):38s} {span_text(r['artist']):38s} {show(r['ratio'])}")
        c = g['mel_cosine']; print(f"   {c['feature']:32s} {show(c['ours'], 4):38s} {show(c['artist'], 4):38s} {show(c['ratio'])}")
    print(f"== narrowest against the artist, worst first (ratio = our std across {len(CYCLES)} tracks / the artist's std across reference sections of that kind)")
    for i, r in enumerate(ranking[:a.top]):
        o, t = r['ours'], r['artist']
        ot = f"{o:.4f}" if not isinstance(o, dict) else f"std {o['std']:.2f} [{o['lo']:.2f}..{o['hi']:.2f}]"; tt = f"{t:.4f}" if not isinstance(t, dict) else f"std {t['std']:.2f} [{t['lo']:.2f}..{t['hi']:.2f}] n{t['n']}"
        print(f"{i + 1:3d}. {r['mood']:12s} {r['section']:7s} {r['feature']:32s} ours {ot:34s} artist {tt:38s} ratio {r['ratio']:.3f}")
    json.dump(tidy(dict(seconds=SECONDS, moods=list(MOODS), sections=list(KINDS.values()), cycles=list(CYCLES), renders=renders, references=len(refs), references_with_audio=sum('mel_00_db' in r['features'] for r in refs), groups=groups, ranking=ranking)), open(OUT_JSON, 'w'), indent=1, sort_keys=True)
    if not a.keep_cache: shutil.rmtree(CACHE, ignore_errors=True)
    print(f"renders {len(renders)}, silent {len(silent)} {silent if silent else ''}, references {len(refs)}, wall {time.time() - t0:.0f} s, wrote {os.path.relpath(OUT_JSON, ROOT)}")

if __name__ == '__main__': main()
