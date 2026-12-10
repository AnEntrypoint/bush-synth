import os, sys, json, runpy, hashlib
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
out = sys.argv[1] if len(sys.argv) > 1 else '/tmp/ddw/src'; os.makedirs(out, exist_ok=True)
os.environ['RACK_NEXT_OUT'] = os.path.join(out, '_rack.js')
sys.path.insert(0, os.path.join(ROOT, 'studio', 'inst')); sys.path.insert(0, os.path.join(ROOT, 'studio'))
import io, contextlib
with contextlib.redirect_stdout(io.StringIO()): g = runpy.run_path(os.path.join(ROOT, 'studio', 'rack.py'), run_name='rackdump')
fl = os.environ.get('RACK_FLAGS') or '-ftz 2 -mcd 16 -es 1'
idx = {'flags': fl, 'kit': g['_c']['src'], 'mods': {}}
open(os.path.join(out, g['_c']['src'] + '.dsp'), 'w').write(g['_src']); idx['mods'][g['_c']['src']] = 'kit'
seq, uni, FIX = g['_seq'], g['_uni'], {'uni1_a': g['_uni'].BASS_FIXED, 'uni1_b': g['_uni'].ACID_FIXED, 'uni2_a': g['_uni'].MIDBASS_FIXED, 'uni2_b': g['_uni'].MIDBASS_FIXED}
for n, K in g['_slots'] or []:
    s = 'import("stdfaust.lib");\n' + seq.CLOCK + '\n' + seq.mel_code(K) + '\ns0 = environment {\n' + uni.faust_code_ctl(K, 0, FIX.get(n, ())) + '\n};\nprocess = hgroup("s0", ' + ('(_, _)' if K == 1 else '(_, (_' + ''.join(', _' for _ in range(2 * K - 2)) + ' :> _))') + f' : qmel{K} : s0.process);\n'
    h = hashlib.sha1(s.encode()).hexdigest()[:12]; open(os.path.join(out, h + '.dsp'), 'w').write(s); idx['mods'][h] = n
bs = g['_bsrc']; bh = 'bus' + hashlib.sha1((bs + (os.environ.get('RACK_FLAGS') or '')).encode()).hexdigest()[:10]
open(os.path.join(out, bh + '.dsp'), 'w').write(bs); idx['mods'][bh] = 'bus'
json.dump(idx, open(os.path.join(out, 'index.json'), 'w'), indent=1); print(json.dumps(idx))
