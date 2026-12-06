#!/usr/bin/env python3
"""studio/audition.py: hear a spread of one synth sound, pick a number, paste its params into song.yml.
  python3 studio/audition.py --preset acid303 --explore 8            # #0 the preset, #1..8 seeded variations
  python3 studio/audition.py --preset reese --macro tone              # the knob at 0, .25, .5, .75, 1
  python3 studio/audition.py --preset deep_pad --morph deep_pad,glass_pad   # 0 .. 1, then a live melt
  options: --notes '<16-token bar>' (song.yml note grammar) --bpm 132 --bars 2 --amount 0.6 --seed 1 --out file --no-upload
Each variation plays --bars bars, then a short gap. Prints a numbered table: the YAML `params:` line for each."""
import argparse, os, subprocess, sys, re, json, wave
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from inst import synth as S

NOTE = {'c': 0, 'd': 2, 'e': 4, 'f': 5, 'g': 7, 'a': 9, 'b': 11}
def midi(t):
    m = re.fullmatch(r'([a-g])(#|b)?(-?\d)', t.lower())
    if not m: raise ValueError(f'bad note {t!r}')
    return 12 * (int(m.group(3)) + 1) + NOTE[m.group(1)] + (1 if m.group(2) == '#' else -1 if m.group(2) == 'b' else 0)

def events(bar, bars, bpm, sr):
    toks = bar.split(); step = sr * 60.0 / bpm * 4 / len(toks); evs = []; last = []
    for b in range(bars):
        for k, tok in enumerate(toks):
            t = (b * len(toks) + k) * step
            if tok == '.': last = []; continue
            if tok == '-':
                for e in last: e['dur'] += step
                continue
            soft = tok.endswith('?'); tok = tok.rstrip('?'); acc = tok.endswith('!'); sl = '~' in tok; body = tok.strip('!~').replace('~', '')
            last = [dict(t=t, note=midi(x), vel=1.0 if acc else 0.75, dur=step, accent=acc, slide=sl, bar=b, step=k) for x in body.split('+')]
            evs += last
    for e in evs: e['t'] = int(round(e['t'])); e['dur'] = int(round(e['dur']))
    return evs

def default_notes(name):
    n = name or ''
    if any(w in n for w in ('808',)): return 'f1 - - - - - . . . . f1 - ab1~ - . .'
    if any(w in n for w in ('rolling',)): return '. f2 f2 f2 . f2 f2 f2 . f2 f2 f2 . f2 f2 f2'
    if any(w in n for w in ('bass', '303', 'acid', 'reese', 'wobble', 'squelch')): return 'f2 . f2! f3~ . f2 ab2 . f2 f2! . c3~ f2 . eb3 f2'
    if any(w in n for w in ('pad', 'drone', 'strings', 'choir', 'wash', 'riser', 'organ', 'brass')): return 'f3+ab3+c4+eb4 - - - - - - - - - - - - - - -'
    if any(w in n for w in ('lead', 'gliss', 'talkbox', 'singing', 'hoover')): return 'c4 - - eb4~ - - f4 - g4~ - - - ab4~ - g4 -'
    if any(w in n for w in ('stab', 'chord', 'keys', 'rhodes')): return '. . f3+ab3+c4 . . . f3+ab3+eb4 . . f3+ab3+c4 . . . . db3+f3+ab3 .'
    return 'f4 c4 ab4 c4 f4 c5 ab4 eb4 f4 c4 ab4 c4 g4 c5 ab4 eb4'

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--preset', default=''); ap.add_argument('--morph'); ap.add_argument('--explore', type=int, default=0)
    ap.add_argument('--macro'); ap.add_argument('--notes'); ap.add_argument('--bpm', type=float, default=132)
    ap.add_argument('--bars', type=int, default=2); ap.add_argument('--amount', type=float, default=0.6)
    ap.add_argument('--seed', type=int, default=1); ap.add_argument('--set', default='{}', help='extra params as JSON')
    ap.add_argument('--out'); ap.add_argument('--no-upload', action='store_true')
    a = ap.parse_args(); sr = 44100
    base = dict(json.loads(a.set)); name = a.preset
    if a.morph:
        A, B = a.morph.split(','); name = A
        vs = [dict(base, morph=[A, B, t]) for t in (0, 0.25, 0.5, 0.75, 1.0)]
        vs.append(dict(base, morph=[A, B, 0.0], _sweep=True))
    else:
        if not name: sys.exit('--preset or --morph')
        base['preset'] = name
        vs = [dict(base)]
        if a.macro:
            for mac in a.macro.split(','):
                vs += [dict(base, **{mac: v}) for v in (0.0, 0.25, 0.75, 1.0)]
        for i in range(a.explore): vs.append(dict(base, explore=dict(seed=a.seed + i, amount=a.amount)))
    evs = events(a.notes or default_notes(name), a.bars, a.bpm, sr)
    seg = int(round(a.bars * 4 * 60 / a.bpm * sr)); tail = int(0.9 * sr); gap = int(0.35 * sr)
    out = []; rows = []
    for i, v in enumerate(vs):
        sweep = v.pop('_sweep', False)
        if sweep:   # the melt: twice as long, amount 0 -> 1
            e2 = events(a.notes or default_notes(name), a.bars * 2, a.bpm, sr); n = 2 * seg + tail
            p = dict(v, sr=sr, bpm=a.bpm, bar=seg / a.bars, step=seg / a.bars / 16, seed=a.seed,
                     curves={'morph': np.linspace(0.001, 1, n, dtype=np.float32)})
            au = S.synth(e2, n, p); v = dict(v); v['morph'] = v['morph'][:2] + ['sweep 0->1 (song.yml sweeps: {section: {morph: [0, 1]}})']
        else:
            n = seg + tail
            au = S.synth(evs, n, dict(v, sr=sr, bpm=a.bpm, bar=seg / a.bars, step=seg / a.bars / 16, seed=a.seed))
        fade = np.ones(au.shape[1], np.float32); fade[-int(0.25 * sr):] = np.linspace(1, 0, int(0.25 * sr)) ** 2
        out += [au * fade, np.zeros((2, gap), np.float32)]
        m, ex = S.resolve({k: x for k, x in v.items() if not (k == 'morph' and isinstance(x[2], str))} if sweep else v)
        ref = S._preset(v.get('preset') or (v.get('morph') or [''])[0])
        diff = {k: (round(m[k], 4) if isinstance(m[k], float) else m[k]) for k in sorted(m)
                if k in ref and m[k] != ref[k] and not (isinstance(m[k], float) and isinstance(ref[k], (int, float)) and abs(m[k] - ref[k]) < 1e-4)}
        rows.append((i, v, diff, float(np.abs(au).max()), float(np.sqrt(np.mean(au ** 2)))))
    mix = np.concatenate(out, 1); mix = np.clip(mix, -1, 1)
    path = a.out or f'/tmp/audition-{(a.morph or name).replace(",", "-to-")}{"-" + a.macro if a.macro else ""}{"-x" + str(a.explore) if a.explore else ""}.wav'
    w = wave.open(path, 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(sr)
    w.writeframes((mix.T * 32767).astype('<i2').tobytes()); w.close()
    t = 0.0
    for i, v, diff, pk, rms in rows:
        dur = (2 * seg if 'sweep' in str(v.get('morph', '')) else seg) / sr + 0.9
        compact = {k: x for k, x in v.items()}
        print(f'#{i:<2} @{t:5.1f}s  params: {json.dumps(compact)}')
        if diff: print(f'      = preset + {json.dumps(diff)}')
        t += dur + gap / sr
    if not a.no_upload:
        mp3 = path[:-4] + '.mp3'
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', path, '-b:a', '160k', mp3], check=True)
        r = subprocess.run(['spawn', 'upload', mp3], capture_output=True, text=True)
        url = re.search(r'/cdn/\S+\.mp3', r.stdout)
        print('preview:', url.group(0) if url else r.stdout.strip()[:300])
    else: print('wav:', path)

if __name__ == '__main__': main()
