#!/usr/bin/env python3
"""studio/sweetspots.py: map the synth's sweet spots per ROLE (rolling bass, acid, stab, pad, lead, pluck,
talkbox, arp, riser, bell). A seeded search over presets x explore x macros x morphs, 2-bar candidates,
scored with analyze.measure against the role's target; the best few go into one audition mp3 to judge by ear.
  python3 studio/sweetspots.py roles                      # list roles
  python3 studio/sweetspots.py search acid [--n 16] [--top 3] [--seed 1] [--no-upload]
  python3 studio/sweetspots.py play acid '<params json>' ['<params json>' ...]   # audition exact params
  python3 studio/sweetspots.py hashes /tmp/before.json   # sha1 of all presets at explore amount 0 (regression proof)
Always run under: STUDIO_WORKERS=1 flock /tmp/studio-render.lock python3 studio/sweetspots.py ...
Keepers judged by ear live in studio/sweetspots.md."""
import sys, os, json, hashlib, re, subprocess, wave, argparse
import numpy as np
from scipy import signal
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from inst import synth as S
import audition as A
import analyze as Z

SR, BPM = 44100, 132
TALK = dict(osc1='saw', unison=2, formant=1.0, vowel=1.5, vowel_env=-2.5, lfo2_vowel=1.5, lfo2_rate='1bar',
            chorus=0.35, tape=0.3, post_lpf=4800)
# role: notes (one bar, song.yml grammar), presets the search starts from, morph pairs, fixed params,
#       band shape it should have (lo = sub+bass vs mid+high balance, dB; >0 = bottom-heavy), tonal ceiling
ROLES = {
    'rolling_bass': dict(notes='. f1 f1 f1 . f1 f1 f1 . f1 f1 f1 . f1 ab1 f1', presets=['psy_rolling_bass', 'reese', 'fm_bass'],
                         morphs=[('psy_rolling_bass', 'fm_bass'), ('psy_rolling_bass', 'reese')], lo=(6, 30), tc=0.75),
    'acid':         dict(notes='f2 . f2! f3~ . f2 ab2 . f2 f2! . c3~ f2 . eb3 f2', presets=['acid303', 'squelch_acid_psy'],
                         morphs=[('acid303', 'squelch_acid_psy'), ('squelch_acid_psy', 'fm_bass')], lo=(-4, 22), tc=0.8),
    'chord_stab':   dict(notes='. . f3+ab3+c4 . . . f3+ab3+eb4 . . f3+ab3+c4 . . . . db3+f3+ab3 .', presets=['dub_stab', 'chord_stab_house', 'daft_filter_chords'],
                         morphs=[('dub_stab', 'dub_chord_wash'), ('chord_stab_house', 'dub_stab')], lo=(-12, 12)),
    'pad':          dict(notes='f3+ab3+c4+eb4 - - - - - - - - - - - - - - -', presets=['dark_pad', 'deep_pad', 'vocal_formant_pad'],
                         morphs=[('dark_pad', 'vocal_formant_pad'), ('deep_pad', 'choir_ah')], lo=(-12, 14)),
    'lead':         dict(notes='c4 - - eb4~ - - f4 - g4~ - - - ab4~ - g4 -', presets=['psy_lead_gliss', 'warm_lead', 'singing_lead', 'hoover'],
                         morphs=[('psy_lead_gliss', 'hoover'), ('warm_lead', 'talkbox_lead')], lo=(-20, 6)),
    'pluck':        dict(notes='f3 . ab3 . c4 f3 . eb4 . c4 . ab3 f3 . g3 .', presets=['trance_pluck', 'organic_pluck', 'dub_stab'],
                         morphs=[('trance_pluck', 'dub_stab'), ('organic_pluck', 'fm_bell')], lo=(-20, 8)),
    'talkbox':      dict(notes='c4 - - eb4~ - - f4 - g4~ - - - ab4~ - g4 -', presets=['talkbox_lead'], fixed=TALK,
                         morphs=[('talkbox_lead', 'vocal_formant_pad')], lo=(-20, 6)),
    'arp':          dict(notes='f4 c4 ab4 c4 f4 c5 ab4 eb4 f4 c4 ab4 c4 g4 c5 ab4 eb4', presets=['arp_pluck', 'bubbling_fm_texture'],
                         morphs=[('bubbling_fm_texture', 'arp_pluck'), ('arp_pluck', 'dub_stab')], lo=(-24, 6)),
    'riser':        dict(notes='f3+c4 - - - - - - - - - - - - - - -', presets=['riser_tone', 'drone'],
                         morphs=[('riser_tone', 'vocal_formant_pad'), ('drone', 'riser_tone')], lo=(-20, 10)),
    'bell':         dict(notes='f4 . . c5 . . ab4 . . . eb5 . . c5 . .', presets=['fm_bell', 'rhodes_ish'],
                         morphs=[('fm_bell', 'glass_pad'), ('fm_bell', 'dub_stab')], lo=(-24, 6), tc=0.6),
}

def render(params, notes, bars=2, bpm=BPM, seed=1):
    evs = A.events(notes, bars, bpm, SR); seg = int(round(bars * 4 * 60 / bpm * SR))
    au = S.synth(evs, seg + int(0.6 * SR), dict(params, sr=SR, bpm=bpm, bar=seg / bars, step=seg / bars / 16, seed=seed))
    return au.astype(np.float32)

def measure(au):
    r = Z.measure(signal.resample_poly(au, 1, 2, axis=1).astype(np.float32), BPM)
    b = dict(zip(Z.NAMES, r['bands'])); r.pop('prof')
    r['lo'] = float(np.logaddexp(b['sub'] * .23, b['bass'] * .23) / .23 - np.logaddexp(b['mid'] * .23, b['high'] * .23) / .23)
    r['flags'] = Z.flags(r, None, False)
    return r

def score(r, role, m):
    """higher = closer to a usable, alive, non-toy sound for the role."""
    R = ROLES[role]; s = 0.0
    s -= 6 * max(0, r['tonal'] - R.get('tc', 0.45))  # few pure partials = chip / toy / music box (resonant basses run higher)
    s += 2 * min(r['motion'], 0.5)                  # timbre that moves
    s -= 0.25 * max(0, 6 - r['crest']) + 0.15 * max(0, r['crest'] - 16)
    lo0, lo1 = R['lo']; s -= 0.08 * max(0, lo0 - r['lo'], r['lo'] - lo1)
    s -= 1.0 * ('harsh / thin' in r['flags']) + 0.6 * ('mono' in r['flags'] and role not in ('rolling_bass', 'acid'))
    if m.get('osc1') in ('square', 'pulse') and float(m.get('character', .5)) < 0.35: s -= 1.5   # bare square = chiptune
    if m.get('osc1') == 'pluck' and float(m.get('pluck_damp', .5)) < 0.4: s -= 0.8              # bright long string = banjo
    if r['rms'] < -40: s -= 5
    return s

def candidates(role, n, seed):
    R = ROLES[role]; rng = np.random.default_rng(seed * 1009 + sum(map(ord, role))); fx = dict(R.get('fixed', {}))
    out = [dict(fx, preset=p) for p in R['presets']]
    for A_, B_ in R.get('morphs', []):
        out.append(dict(fx, morph=[A_, B_, round(float(rng.uniform(.3, .7)), 2)]))
    i = 0
    while len(out) < n:
        p = R['presets'][i % len(R['presets'])]; i += 1
        c = dict(fx, preset=p, explore=dict(seed=int(rng.integers(1, 999)), amount=round(float(rng.choice([.35, .6, .85])), 2)))
        for mac in ('tone', 'motion', 'grit', 'weight', 'space'):
            if rng.random() < .6: c[mac] = round(float(np.clip(.5 + rng.normal(0, .22), .1, .9)), 2)
        out.append(c)
    return out[:max(n, len(out))]

def write_mp3(clips, path, upload=True):
    gap = np.zeros((2, int(.4 * SR)), np.float32); parts = []
    for au in clips:
        f = np.ones(au.shape[1], np.float32); f[-int(.3 * SR):] = np.linspace(1, 0, int(.3 * SR)) ** 2
        parts += [au / (np.abs(au).max() + 1e-9) * .7 * f, gap]
    mix = np.clip(np.concatenate(parts, 1), -1, 1); wav = path + '.wav'
    w = wave.open(wav, 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    w.writeframes((mix.T * 32767).astype('<i2').tobytes()); w.close()
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', wav, '-b:a', '160k', path + '.mp3'], check=True)
    if not upload: return path + '.mp3'
    r = subprocess.run(['spawn', 'upload', path + '.mp3'], capture_output=True, text=True)
    u = re.search(r'/cdn/\S+\.mp3', r.stdout); return u.group(0) if u else r.stdout.strip()[:200]

def main():
    ap = argparse.ArgumentParser(); ap.add_argument('cmd'); ap.add_argument('args', nargs='*')
    ap.add_argument('--n', type=int, default=16); ap.add_argument('--top', type=int, default=3)
    ap.add_argument('--seed', type=int, default=1); ap.add_argument('--no-upload', action='store_true')
    ap.add_argument('--notes', default=None, help='override the role\'s one-bar pattern')
    a = ap.parse_args()
    if a.cmd == 'roles': print('\n'.join(f'{k}: {v["presets"]}' for k, v in ROLES.items())); return
    if a.cmd == 'hashes':
        notes = 'f2 . f2! f3~ . f2+c3 ab2 . f2 f2! . c3~ f2 . eb3 f2'; out = {}
        for p in S.PRESETS:
            for tag, prm in (('plain', dict(preset=p)), ('amt0', dict(preset=p, explore=dict(seed=5, amount=0)))):
                out[f'{p}/{tag}'] = hashlib.sha1(render(prm, notes, bars=1).tobytes()).hexdigest()
        json.dump(out, open(a.args[0], 'w'), indent=1); print(len(out), 'hashes ->', a.args[0]); return
    role = a.args[0]; R = dict(ROLES[role])
    if a.notes: R['notes'] = a.notes; ROLES[role] = R
    if a.cmd == 'play':
        clips = [render(json.loads(j), R['notes']) for j in a.args[1:]]
        for j, au in zip(a.args[1:], clips):
            r = measure(au); print(f"{score(r, role, S.resolve(json.loads(j))[0]):+.2f} tonal {r['tonal']:.2f} motion {r['motion']:.2f} crest {r['crest']:.1f} lo {r['lo']:+.1f} {r['flags']}  {j}")
        print('preview:', write_mp3(clips, f'/tmp/sweet/{role}-play', not a.no_upload)); return
    rows = []
    for c in candidates(role, a.n, a.seed):
        au = render(c, R['notes']); r = measure(au); sc = score(r, role, S.resolve(c)[0])
        rows.append((sc, c, r, au))
    rows.sort(key=lambda x: -x[0])
    for i, (sc, c, r, _) in enumerate(rows):
        print(f"{'*' if i < a.top else ' '}{sc:+.2f} tonal {r['tonal']:.2f} motion {r['motion']:.2f} crest {r['crest']:.1f} lo {r['lo']:+.1f} w {r['width']:.2f} {','.join(r['flags'])}  {json.dumps(c)}")
    json.dump([dict(score=s, params=c, m={k: v for k, v in r.items()}) for s, c, r, _ in rows], open(f'/tmp/sweet/{role}.json', 'w'), indent=1, default=float)
    print('preview:', write_mp3([x[3] for x in rows[:a.top]], f'/tmp/sweet/{role}', not a.no_upload))

if __name__ == '__main__': main()
