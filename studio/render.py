#!/usr/bin/env python3
"""studio/render.py: THE SONG -> STEMS.
Reads scripts/lib/data/song.yml, plays each track's clips through its instrument
(studio/inst/<module>.py INSTRUMENTS[<name>]: DawDreamer/Faust inside), bakes sidechain, pan and a
seamless loop tail, encodes each stem to ogg, uploads it and writes scripts/lib/data/stems.yml,
which the scene's deck (places/main/sim.js) plays in sync.

  python3 studio/render.py                       # whole song: changed stems only, upload, write stems.yml
  python3 studio/render.py --force               # every stem again
  python3 studio/render.py --solo acid,kick --from peak --bars 8 --mix /tmp/a.wav --no-upload [--listen]
     --listen uploads the preview mix as mp3 and prints its /cdn/ url (spawn read_url <url> to hear it)

INSTRUMENT CONTRACT: fn(events, n, p) -> np.ndarray float32 (2, n) or (n,)
  events: [{t: sample int, note: midi int|None, vel: 0..1, dur: samples int, accent: bool, slide: bool, bar, step}]
  n: samples to fill (song + 4 s tail; the tail wraps onto the start so the loop is seamless)
  p: the track's params, plus sr, bpm, bar (samples per bar), step (samples per 16th), seed,
     curves: {param: np.float32 array of n} for every swept param (read it when present, else the constant)
  Peak around -6 dBFS (0.5). Track gain, pan and sidechain are applied by this file, not by you.
"""
import sys, os, re, json, time, hashlib, argparse, importlib, subprocess
import numpy as np, yaml
from scipy.io import wavfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "studio"))
DATA = os.path.join(ROOT, "scripts/lib/data")
SONG = os.path.join(DATA, "song.yml")      # --song song2 -> song2.yml / stems2.yml
STEMS = os.path.join(DATA, "stems.yml")
OUT = "/tmp/studio-out"
SR = 44100
TAIL = int(4.0 * SR)
# optional layers, picked up the moment their modules exist (each its own file):
#   studio/theory.py  resolve_song(song) -> song with every note clip spelled in the token grammar
#   studio/mixbus.py  process(stems {id: (2,n) array}, tracks, song, sr) -> mastered (2,n) mix
try:
    from theory import resolve_song
except ImportError:
    resolve_song = lambda s: s
try:
    import mixbus
except ImportError:
    mixbus = None
PC = {'c': 0, 'd': 2, 'e': 4, 'f': 5, 'g': 7, 'a': 9, 'b': 11}

def midi(tok):
    m = re.fullmatch(r'([a-g])([#b]?)(-?\d)', tok)
    if not m: raise ValueError(f"bad note {tok!r}")
    l, acc, o = m.groups()
    return 12 * (int(o) + 1) + PC[l] + (1 if acc == '#' else -1 if acc == 'b' else 0)

def clip_bars(clip, nbars):
    once = isinstance(clip, dict)
    bars = clip['once'] if once else ([clip] if isinstance(clip, str) else list(clip))
    return [(bars[i] if i < len(bars) else None) if once else bars[i % len(bars)] for i in range(nbars)]

def events_for(track, sections, bpm, swing):
    bar_len = SR * 60.0 / bpm * 4
    kind = track.get('kind', 'drum'); sw = track.get('swing', swing) or 0
    evs, last, bar0 = [], None, 0
    for sec in sections:
        clip = (track.get('clips') or {}).get(sec['name'])
        if clip is None:
            last = None
        else:
            for i, bar in enumerate(clip_bars(clip, sec['bars'])):
                if bar is None: last = None; continue
                toks = bar.split(); step = bar_len / len(toks)
                for k, tok in enumerate(toks):
                    t = (bar0 + i) * bar_len + k * step + (sw * step * 0.5 if k % 2 else 0)
                    if tok == '.': last = None; continue
                    if tok == '-':
                        for e in (last or []): e['dur'] += step
                        continue
                    if kind == 'drum':
                        vel = {'X': 1.0, 'x': 0.8, 'o': 0.45, 'g': 0.25, 'D': 1.0, 'd': 0.8}.get(tok)   # g ghost, D/d dub throw: the live kit's grammar
                        if vel is None: raise ValueError(f"{track['id']}: bad drum token {tok!r}")
                        last = [dict(t=t, note=track.get('params', {}).get('note'), vel=vel, dur=step, accent=tok == 'X', slide=False, bar=bar0 + i, step=k, throw=tok in 'Dd')]
                    else:
                        soft = tok.endswith('?'); tok = tok.rstrip('?'); acc = tok.endswith('!'); sl = tok.endswith('~'); body = tok.rstrip('!~')
                        last = [dict(t=t, note=midi(n), vel=1.0 if acc else 0.75, dur=step, accent=acc, slide=sl, bar=bar0 + i, step=k) for n in body.split('+')]
                    evs += last
        bar0 += sec['bars']
    nu = _nudge(track) if track.get('id') == 'bass' else 0.0   # the bass's fixed push off the grid, as band.js shifts its live origin
    for e in evs: e['t'] = max(0, int(round(e['t'] + nu * SR / 1000.0))); e['dur'] = int(round(e['dur']))
    return evs

def _nudge(track):   # tracks.<id>.nudge_ms (or params.nudge_ms), ms, minus = ahead; clamped ±40 like the live kit/bass
    v = track.get('nudge_ms', (track.get('params') or {}).get('nudge_ms'))
    return max(-40.0, min(40.0, float(v))) if isinstance(v, (int, float)) and not isinstance(v, bool) else 0.0

def _num(v, bpm):
    if isinstance(v, (int, float)): return float(v)
    v = str(v).strip(); beat = 60.0 / bpm
    try:
        if v.endswith('bars'): return 1.0 / (float(v[:-4]) * 4 * beat)
        dot = 1.5 if v.endswith('d') else 1.0; a, b = v.rstrip('d').split('/')
        return 1.0 / (4 * float(a) / float(b) * dot * beat)
    except Exception: return 0.0

def curves_for(track, sections, bpm, n, total):
    sweeps = track.get('sweeps') or {}; params = track.get('params') or {}
    bar_len = SR * 60.0 / bpm * 4; cur = {}
    for nm in {p for s in sweeps.values() for p in s}:
        arr = np.full(n, _num(params.get(nm, 0), bpm), np.float32); bar0 = 0
        for sec in sections:
            a = int(round(bar0 * bar_len)); b = min(int(round((bar0 + sec['bars']) * bar_len)), n)
            s = sweeps.get(sec['name'], {}).get(nm)
            if s and b > a: arr[a:b] = np.linspace(s[0], s[1], b - a, dtype=np.float32) if len(s) <= 2 else np.interp(np.linspace(0, len(s) - 1, b - a), np.arange(len(s)), np.asarray(s, np.float32)).astype(np.float32)
            bar0 += sec['bars']
        arr[total:] = arr[total - 1]; cur[nm] = arr
    return cur

def duck_env(kick_evs, n, amount, release=0.2):
    env = np.ones(n, np.float32); att = int(0.003 * SR); rel = int(release * SR)
    shape = np.concatenate([np.linspace(1, 1 - amount, att), 1 - amount * (1 - np.linspace(0, 1, rel)) ** 2]).astype(np.float32)
    for e in kick_evs:
        a = e['t']; b = min(n, a + len(shape))
        if a < n: env[a:b] = np.minimum(env[a:b], shape[:b - a])
    return env

def instrument(path):
    mod, name = path.split('.')
    m = importlib.import_module('inst.' + mod)
    return m.INSTRUMENTS[name], os.path.join(ROOT, 'studio', 'inst', mod + '.py')

def window(sections, start, bars):
    if not start and not bars: return sections
    i = next((k for k, s in enumerate(sections) if s['name'] == start), 0) if start else 0
    out, left = [], bars or 10 ** 9
    for s in sections[i:]:
        if left <= 0: break
        out.append(dict(s, bars=min(s['bars'], left))); left -= s['bars']
    return out

DUB_RETURN, DUB_BAND, DUB_FLOOR = 0.8, (300.0, 3500.0), 1e-3

def dub_throws(fn, evs, p, sections, song, n, bar_len):
    throws = [e for e in evs if e.get('throw')]
    dub = song.get('dub') if isinstance(song.get('dub'), dict) else {}
    if not throws or not dub: return 0.0
    from scipy.signal import butter, sosfilt
    dry = np.asarray(fn(throws, n, p), dtype=np.float32)
    if dry.ndim == 1: dry = np.stack([dry, dry])
    dry = np.pad(dry, ((0, 0), (0, max(0, n - dry.shape[1]))))[:, :n]
    band = butter(2, DUB_BAND, btype='band', fs=SR, output='sos')
    out, bar0 = np.zeros((2, n), np.float32), 0
    for sec in sections:
        a, b = int(round(bar0 * bar_len)), min(n, int(round((bar0 + sec['bars']) * bar_len)))
        bar0 += sec['bars']; d = dub.get(sec['name']) or {}
        fb, gap = float(d.get('fb', 0.45)), int(round(float(d.get('time', 3)) * bar_len / 16))
        if b <= a or gap <= 0 or fb <= 0: continue
        x = np.zeros((2, n), np.float32); x[:, a:b] = dry[:, a:b]; x = sosfilt(band, x, axis=1).astype(np.float32)
        g, k = fb, 1
        while g > DUB_FLOOR and k * gap < n:
            out[:, k * gap:] += g * x[:, :n - k * gap]; x = sosfilt(band, x, axis=1).astype(np.float32) if k % 3 == 0 else x
            g *= fb; k += 1
    return DUB_RETURN * out

def render_track(tr, sections, song, n, total, kick_evs):
    fn, src = instrument(tr['inst'])
    evs = events_for(tr, sections, song['bpm'], song.get('swing', 0))
    bar_len = SR * 60.0 / song['bpm'] * 4
    p = dict(tr.get('params') or {}, sr=SR, bpm=song['bpm'], bar=bar_len, step=bar_len / 16,
             seed=int(hashlib.md5(tr['id'].encode()).hexdigest()[:6], 16),
             curves=curves_for(tr, sections, song['bpm'], n, total))
    a = np.asarray(fn(evs, n, p), dtype=np.float32)
    if a.ndim == 1: a = np.stack([a, a])
    if a.shape[1] < n: a = np.pad(a, ((0, 0), (0, n - a.shape[1])))
    a = np.nan_to_num(a[:, :n])
    a = a + dub_throws(fn, evs, p, sections, song, n, bar_len)
    if tr.get('duck'): a *= duck_env(kick_evs, n, float(tr['duck']))
    pan = float(tr.get('pan', 0)); th = (pan + 1) * np.pi / 4
    a[0] *= np.cos(th); a[1] *= np.sin(th)   # mrmustard 11-25: plain constant-power pan, no sqrt(2)
    a[:, :n - total] += a[:, total:]          # the tail wraps onto the top: a seamless loop
    return a[:, :total], src

def run(cmd): return subprocess.run(cmd, capture_output=True, text=True)

def upload(path, name):
    r = run(['spawn', 'upload', path, '--name', name])
    m = re.search(r'(/cdn/\S+?\.(?:ogg|mp3|wav))', r.stdout + r.stderr)
    if not m: raise RuntimeError('upload failed: ' + (r.stdout + r.stderr)[-400:])
    return m.group(1)

def stem_job(tr, h, sections, song, n, total, kick_evs, ship):
    t0 = time.time()
    st, _ = render_track(tr, sections, song, n, total, kick_evs)
    peak = float(np.abs(st).max()); rms = float(np.sqrt((st ** 2).mean()))
    msg = f"{tr['id']:8s} peak {20*np.log10(peak+1e-9):6.1f} dB  rms {20*np.log10(rms+1e-9):6.1f} dB  {time.time()-t0:.1f}s"
    path = f"{OUT}/cache/{tr['id']}-{h}.npy" if ship else f"{OUT}/tmp/{os.getpid()}-{tr['id']}.npy"
    np.save(path, st)     # stems live on disk and are memory-mapped by the parent: a 7 minute song never sits whole in RAM
    return path, (dict(hash=h, peak=round(peak, 3)) if ship else None), msg

class NoAlias(yaml.SafeDumper):
    def ignore_aliases(self, data): return True   # the engine's YAML parser caps aliases: the score is written flat

def master(mix, cfg):
    """the bus: drive into a soft clip to a loud, even level, then a ceiling. cfg: { loudness: rms dBFS target, ceiling: dB }"""
    target = float(cfg.get('loudness', -12)); ceil = 10 ** (float(cfg.get('ceiling', -1)) / 20)
    rms = float(np.sqrt((mix ** 2).mean())) + 1e-9
    x = mix * (10 ** (target / 20) / rms)
    x = np.tanh(x / ceil) * ceil
    rms2 = float(np.sqrt((x ** 2).mean())) + 1e-9
    x *= min(1.0, 10 ** (target / 20) / rms2 * 1.0)
    return np.clip(x, -ceil, ceil).astype(np.float32)

TONE_OFF = dict(tilt=0.0, tilt_hz=700.0, air=0.0, air_hz=8000.0, lp=0.0, mono_hz=None, mid_width=1.0, mid_spread=0.0, mid_band=(1000.0, 5000.0), bands=())
TONE_XFADE, TONE_ALLPASS, TONE_ALLPASS_G = 0.03, (139, 233, 347), 0.6

def _shelf(kind, f, gdb, q=0.707):
    A = 10 ** (gdb / 40.0); w = 2 * np.pi * f / SR; c, al = np.cos(w), np.sin(w) / (2 * q); r = 2 * np.sqrt(A) * al
    if kind == 'low':
        b = [A * ((A + 1) - (A - 1) * c + r), 2 * A * ((A - 1) - (A + 1) * c), A * ((A + 1) - (A - 1) * c - r)]
        a = [(A + 1) + (A - 1) * c + r, -2 * ((A - 1) + (A + 1) * c), (A + 1) + (A - 1) * c - r]
    else:
        b = [A * ((A + 1) + (A - 1) * c + r), -2 * A * ((A - 1) + (A + 1) * c), A * ((A + 1) + (A - 1) * c - r)]
        a = [(A + 1) - (A - 1) * c + r, 2 * ((A - 1) - (A + 1) * c), (A + 1) - (A - 1) * c - r]
    return np.array([[b[0] / a[0], b[1] / a[0], b[2] / a[0], 1.0, a[1] / a[0], a[2] / a[0]]])

def tone_cfg(song, sec):
    c = dict(TONE_OFF)
    for src in (song.get('tone'), sec.get('tone')):
        if isinstance(src, dict): c.update(src)
    bands = [dict(lo=float(b['lo']), hi=float(b['hi']), width=float(b.get('width', 1.0)), spread=float(b.get('spread', 0.0))) for b in (c['bands'] or ())]
    if float(c['mid_width']) != 1.0 or float(c['mid_spread']) != 0.0:
        bands.append(dict(lo=float(c['mid_band'][0]), hi=float(c['mid_band'][1]), width=float(c['mid_width']), spread=float(c['mid_spread'])))
    bands = [b for b in bands if b['width'] != 1.0 or b['spread'] != 0.0]
    return dict(tilt=float(c['tilt']), tilt_hz=float(c['tilt_hz']), air=float(c['air']), air_hz=float(c['air_hz']), lp=float(c['lp'] or 0.0),
                mono_hz=None if c['mono_hz'] is None else float(c['mono_hz']), bands=bands)

def tone_idle(c): return not (c['tilt'] or c['air'] or c['lp'] or c['mono_hz'] or c['bands'])

def _decorrelate(x):
    from scipy.signal import lfilter
    for d in TONE_ALLPASS:
        b = np.zeros(d + 1); a = np.zeros(d + 1); b[0], b[d], a[0], a[d] = -TONE_ALLPASS_G, 1.0, 1.0, -TONE_ALLPASS_G
        x = lfilter(b, a, x)
    return x

def tone_stage(x, c):
    from scipy.signal import butter, sosfilt, sosfiltfilt
    if tone_idle(c): return x
    m = (x[0].astype(np.float64) + x[1]) * 0.5; s = (x[0].astype(np.float64) - x[1]) * 0.5
    if c['bands']:
        s0, add = s, np.zeros_like(s)
        for b in c['bands']:
            sos = butter(2, (b['lo'], min(b['hi'], SR * 0.45)), btype='band', fs=SR, output='sos')
            if b['width'] != 1.0: add += (b['width'] - 1.0) * sosfiltfilt(sos, s0)
            if b['spread']: add += b['spread'] * _decorrelate(sosfiltfilt(sos, m))
        s = s0 + add
    if c['mono_hz']: s = sosfilt(butter(4, c['mono_hz'], btype='highpass', fs=SR, output='sos'), s)
    y = np.stack([m + s, m - s]); sos = []
    if c['tilt']: sos += [_shelf('low', c['tilt_hz'], -c['tilt'] / 2, 0.5), _shelf('high', c['tilt_hz'], c['tilt'] / 2, 0.5)]
    if c['air']: sos.append(_shelf('high', c['air_hz'], c['air']))
    if c['lp']: sos.append(butter(2, min(c['lp'], SR * 0.45), btype='lowpass', fs=SR, output='sos'))
    if sos: y = sosfilt(np.vstack(sos), y, axis=1)
    return y.astype(np.float32)

def tone_on(song, sections):
    return any(isinstance(d.get('tone'), dict) and d['tone'] for d in [song] + list(sections))

def tone_mix(rendered, tracks, song, sections):
    bar_len = SR * 60.0 / song['bpm'] * 4
    x = mixbus.process(rendered, tracks, song, SR, master=False); n = x.shape[1]
    cfgs = [tone_cfg(song, sec) for sec in sections]; keys = [json.dumps(c, sort_keys=True) for c in cfgs]
    out, fade, bar0 = np.zeros_like(x), int(TONE_XFADE * SR), 0
    spans = []
    for sec in sections:
        spans.append((int(round(bar0 * bar_len)), int(round((bar0 + sec['bars']) * bar_len)))); bar0 += sec['bars']
    for key in dict.fromkeys(keys):
        idx = [i for i, k in enumerate(keys) if k == key]; y = tone_stage(x, cfgs[idx[0]])
        if len(set(keys)) == 1: out = y; break
        w = np.zeros(n, np.float32)
        for i in idx:
            a, b = spans[i][0], n if i == len(spans) - 1 else min(n, spans[i][1])
            w[a:b] = 1.0
            if i > 0 and keys[i - 1] != key: w[a:min(n, a + fade)] = np.linspace(0, 1, fade, dtype=np.float32)[:max(0, min(n, a + fade) - a)]
            if i < len(spans) - 1 and keys[i + 1] != key and b + fade <= n: w[b:b + fade] = np.linspace(1, 0, fade, dtype=np.float32)
        out = out + y * w
    mcfg = dict(song.get('master') or {})
    if any(c['mono_hz'] is not None for c in cfgs): mcfg['mono'] = 0.0
    return mixbus.master_only(out, mcfg, SR)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--solo'); ap.add_argument('--from', dest='start'); ap.add_argument('--bars', type=int)
    ap.add_argument('--mix'); ap.add_argument('--no-upload', action='store_true'); ap.add_argument('--force', action='store_true')
    ap.add_argument('--listen', action='store_true'); ap.add_argument('--song')
    a = ap.parse_args()
    global SONG, STEMS
    if a.song and a.song != 'song':
        SONG = os.path.join(DATA, a.song + '.yml'); STEMS = os.path.join(DATA, 'stems' + a.song[4:] + '.yml')
    song = resolve_song(yaml.safe_load(open(SONG))); os.makedirs(OUT + '/cache', exist_ok=True); os.makedirs(OUT + '/tmp', exist_ok=True)
    if not (a.solo or a.start or a.bars):     # the score the studio overlay draws: the song as resolved
        sc = os.path.join(DATA, 'score' + os.path.basename(SONG)[4:])
        with open(sc, 'w') as f:
            f.write('# written by studio/render.py from the song file: never by hand.\n')
            yaml.dump({k: v for k, v in song.items() if not k.startswith('_')}, f, sort_keys=False, Dumper=NoAlias)
    preview = bool(a.solo or a.start or a.bars)
    sections = window(song['sections'], a.start, a.bars)
    bar_len = SR * 60.0 / song['bpm'] * 4
    total = int(round(sum(s['bars'] for s in sections) * bar_len)); n = total + TAIL
    tracks = song['tracks']
    if a.solo: tracks = [t for t in tracks if t['id'] in a.solo.split(',')]
    kick = next((t for t in song['tracks'] if t['id'] == 'kick'), None)
    kick_evs = events_for(kick, sections, song['bpm'], song.get('swing', 0)) if kick else []
    old = {}
    if os.path.exists(STEMS): old = (yaml.safe_load(open(STEMS)) or {}).get('stems') or {}
    stems, mix, rendered = {}, np.zeros((2, total), np.float32), {}
    todo = []
    for tr in tracks:
        _, src = instrument(tr['inst'])
        h = hashlib.sha1(json.dumps([{k: v for k, v in tr.items() if k not in ('gain', 'mute', 'solo', 'name', 'color')},
                                     sections, song['bpm'], song.get('swing', 0), open(src).read(),
                                     kick_evs if tr.get('duck') else 0], sort_keys=True, default=str).encode()).hexdigest()[:12]
        cache = f"{OUT}/cache/{tr['id']}-{h}.npy"
        if not preview and not a.force and os.path.exists(cache):
            st = np.load(cache, mmap_mode='r'); g = 0 if tr.get('mute') else float(tr.get('gain', 0.5))
            if any(x.get('solo') for x in tracks) and not tr.get('solo'): g = 0
            mix += st * g; rendered[tr['id']] = st; stems[tr['id']] = dict(hash=h, peak=round(float(np.abs(st).max()), 3)); print(f"{tr['id']:8s} cached"); continue
        todo.append((tr, h))
    ship = not (preview or a.no_upload)
    from concurrent.futures import ProcessPoolExecutor
    # fresh workers per batch so Faust engines never pile up. NOT max_tasks_per_child: that deadlocked here (3 renders
    # sat 15 min at 0% CPU with no workers left). A worker the OOM killer takes raises BrokenProcessPool: loud, not a hang.
    nw = max(1, min(len(todo), int(os.environ.get("STUDIO_WORKERS", 2)))); batch = nw * 3
    for i in range(0, len(todo), batch):
        chunk = todo[i:i + batch]
        with ProcessPoolExecutor(max_workers=min(nw, len(chunk))) as ex:
            futs = [ex.submit(stem_job, tr, h, sections, song, n, total, kick_evs, ship) for tr, h in chunk]
            for (tr, h), f in zip(chunk, futs):
                path, row, msg = f.result(timeout=900); print(msg, flush=True); st = np.load(path, mmap_mode='r')
                g = 0 if tr.get('mute') else float(tr.get('gain', 0.5))
                if any(x.get('solo') for x in tracks) and not tr.get('solo'): g = 0
                mix += st * g; rendered[tr['id']] = st
                if row: stems[tr['id']] = row
    mp = float(np.abs(mix).max()); print(f"mix peak {20*np.log10(mp+1e-9):.1f} dB")
    if a.mix or a.listen:
        path = a.mix or f"{OUT}/preview.wav"
        pm = mixbus.process(rendered, tracks, song, SR) if mixbus else np.tanh(mix * 0.9)   # the preview hears the same mix bus as the release
        if mixbus and tone_on(song, sections): pm = tone_mix(rendered, tracks, song, sections)
        if os.environ.get('STUDIO_RAWMIX'): pm = mix   # dials_render --raw: the summed parts before the mix bus, no normalise or clip
        wavfile.write(path, SR, pm.T.astype(np.float32)); print('mix ->', path, mixbus.LAST if mixbus else '')
        if a.listen:
            mp3 = path.rsplit('.', 1)[0] + '.mp3'
            run(['ffmpeg', '-y', '-loglevel', 'error', '-i', path, '-b:a', '192k', mp3])
            print('listen ->', upload(mp3, f"preview-{int(time.time())}.mp3"))
    if not preview and not a.no_upload:
        m = mixbus.process(rendered, tracks, song, SR) if mixbus else master(mix, song.get('master') or {})
        if mixbus and tone_on(song, sections): m = tone_mix(rendered, tracks, song, sections)
        wav = f"{OUT}/mix.wav"; ogg = f"{OUT}/mix-{int(time.time())}.ogg"
        wavfile.write(wav, SR, m.T.astype(np.float32))
        r = run(['ffmpeg', '-y', '-loglevel', 'error', '-i', wav, '-c:a', 'libvorbis', '-q:a', '6', ogg])
        if r.returncode: raise RuntimeError(r.stderr)
        mix_url = upload(ogg, os.path.basename(ogg))
        print(f"master peak {20*np.log10(np.abs(m).max()+1e-9):.1f} dB rms {20*np.log10(np.sqrt((m**2).mean())+1e-9):.1f} dB -> {mix_url}")
        for s in sections:   # energy 0..1 per section: the gain-weighted share of tracks playing in it (the world reacts to it)
            w = [float(x.get('gain', 0.5)) for x in tracks if not x.get('mute')]
            on = [float(x.get('gain', 0.5)) for x in tracks if not x.get('mute') and (x.get('clips') or {}).get(s['name']) is not None]
            s['energy'] = round(sum(on) / (sum(w) or 1), 3)
        out = dict(version=int(time.time()), title=song.get('title'), bpm=song['bpm'], bars=sum(s['bars'] for s in sections),
                   length=round(total / SR, 6), mix=mix_url, sections=sections, stems=stems)
        with open(STEMS, 'w') as f:
            f.write('# written by studio/render.py: never by hand. The scene deck plays these in sync.\n')
            yaml.safe_dump(out, f, sort_keys=False)
        print('stems.yml written, version', out['version'])

if __name__ == '__main__':
    main()
