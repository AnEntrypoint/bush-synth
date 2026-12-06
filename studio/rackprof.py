"""studio/rackprof.py: mrmustard 11-25 "optimize every aspect of our engine in dawdreamer". Times every part of the
standard rack (each kit drum and melodic voice exactly as rack.py combines them) in DawDreamer: wall time per second of
audio = its share of one core. Melodic voices get a 16th-note gate on every lane; curved inputs sit at 0.5.
  python3 studio/rackprof.py [--secs 8] [--only name]"""
import sys, os, time, json, re, argparse
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'studio', 'inst')); sys.path.insert(0, os.path.join(ROOT, 'studio'))
import numpy as np, dawdreamer as dd, kit as K, wasm as W
SR, BLOCK = 48000, 128
def cost(code, secs):
    eng = dd.RenderEngine(SR, BLOCK); fp = eng.make_faust_processor('v'); fp.set_dsp_string(code)
    if not fp.compile(): raise RuntimeError('compile failed')
    eng.load_graph([(fp, [])]); eng.render(0.5)
    t = time.perf_counter(); eng.render(secs); dt = time.perf_counter() - t
    a = eng.get_audio(); return dt / secs * 100, float(20 * np.log10(np.abs(a).max() + 1e-9))
def wrapv(code, k, curved, bpm=132):
    step = 60.0 / bpm / 4
    ins = ', '.join(f'(110.0*{1+i*0.5}), (os.lf_pulsetrain({1/step:.4f}, 0.5)*0.8)' for i in range(k)) + ''.join(', 0.5' for _ in curved)
    return 'import("stdfaust.lib");\nV = environment {\n' + code + '\n};\nprocess = V.process(' + ins + ');\n'
if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('--secs', type=float, default=8); ap.add_argument('--only'); a = ap.parse_args()
    pre = open(os.path.join(ROOT, 'scripts/preview.program.js')).read()
    V = json.loads(re.search(r'const VOICES = (\{.*?\});\n', pre, re.S).group(1))
    band = json.loads(open(os.path.join(ROOT, 'scripts/lib/data/live-band.yml')).read().split('\n', 1)[1])
    rows = []
    for name in [k for k in V if k.endswith('_song12')]:
        if a.only and a.only not in name: continue
        mm, k, curved, code = W.voice_code(name)
        try: c, pk = cost(wrapv(code, k, curved), a.secs)
        except Exception as e: print('  ', name, 'FAILED', e); continue
        rows.append((c, name)); print(f'  voice {name:22s} lanes={k}  {c:6.2f}%  peak {pk:6.1f} dB', flush=True)
    ms = sorted({t.get('m') for tid, h in (band.get('song12', {}).get('hits') or {}).items() for tk, ts in h.items() if tk != 'fx' for t in (ts if isinstance(ts, list) else [ts]) if isinstance(t, dict)} - {None})
    for m in ms:
        if m not in K.DD_SYNTH or (a.only and a.only not in m): continue
        try: c, pk = cost('import("stdfaust.lib");\nV = environment {\n' + K.DD_SYNTH[m] + '\n};\nprocess = V.process;\n', a.secs)
        except Exception as e: print('  ', m, 'FAILED', e); continue
        rows.append((c, 'kit:' + m)); print(f'  kit   {m:22s}          {c:6.2f}%', flush=True)
    print('TOTAL %.2f%% of one core (all parts on at once)' % sum(r[0] for r in rows))
    for c, n in sorted(rows, reverse=True)[:6]: print('  heavy', n, '%.2f%%' % c)
