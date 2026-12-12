import os, sys, json, runpy, hashlib, shutil, importlib, io, contextlib
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
sys.path.insert(0, os.path.join(ROOT, 'studio', 'inst')); sys.path.insert(0, os.path.join(ROOT, 'studio')); sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
slot = sys.argv[1]; src0 = sys.argv[2]; out = sys.argv[3]
L = importlib.import_module(slot)
import uni_next as U
FIX = {'uni1_a': 'BASS_FIXED', 'uni1_b': 'ACID_FIXED', 'uni2_a': 'MIDBASS_FIXED', 'uni2_b': 'MIDBASS_FIXED'}
target = getattr(U, FIX[slot])
_orig = U.faust_code_ctl
def ctl(K, tier=0, fixed=()):
    s = _orig(K, tier, fixed)
    return L.lean(s) if fixed is target and not os.environ.get('LEAN_OFF') else s
U.faust_code_ctl = ctl
os.makedirs(out, exist_ok=True)
cache = os.path.join(out, 'slots.json')
if not os.path.exists(cache): shutil.copy(os.path.join(ROOT, 'studio', '.rackwasm-next-slots.json'), cache)
os.environ['RACK_SLOT_CACHE'] = cache; os.environ['RACK_NEXT_OUT'] = os.path.join(out, 'rack.js')
buf = io.StringIO()
with contextlib.redirect_stdout(buf): g = runpy.run_path(os.path.join(ROOT, 'studio', 'rack.py'), run_name='rackdump')
print('\n'.join(l for l in buf.getvalue().splitlines() if 'slot faust' in l))
idx = json.load(open(os.path.join(src0, 'index.json'))); key = [h for h, n in idx['mods'].items() if n == slot][0]
d = os.path.join(out, 'src'); os.makedirs(d, exist_ok=True)
for f in os.listdir(src0):
    if f.endswith('.dsp') or f == 'index.json': shutil.copy(os.path.join(src0, f), d)
s = open(os.path.join(src0, key + '.dsp')).read(); open(os.path.join(d, key + '.dsp'), 'w').write(s if os.environ.get('LEAN_OFF') else L.lean(s))
print(json.dumps({'slot': slot, 'key': key, 'rack': os.environ['RACK_NEXT_OUT'], 'newSlotHash': g['RACKWASM']['slots'][slot]['wasm']}))
