import os, sys, json, hashlib, importlib.util, io, contextlib
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
out = sys.argv[1]; mode = sys.argv[2]; slots = sys.argv[3].split(',') if len(sys.argv) > 3 else ['uni1_c']
os.makedirs(os.path.join(out, 'src'), exist_ok=True)
os.environ['RACK_SLOT_CACHE'] = os.path.join(out, 'slots.json'); os.environ.setdefault('RACK_NEXT_CACHE', os.path.join(out, 'main.json'))
os.environ['RACK_NEXT_OUT'] = os.path.join(out, 'rack.mjs')
sys.path.insert(0, os.path.join(ROOT, 'studio', 'inst')); sys.path.insert(0, os.path.join(ROOT, 'studio'))
LEAN = {}
for n in slots:
    if mode == 'lean':
        sp = importlib.util.spec_from_file_location('lean_' + n, os.path.join(ROOT, 'studio', 'lean', n + '.py')); m = importlib.util.module_from_spec(sp); sp.loader.exec_module(m); LEAN[n] = m.lean
    else:
        LEAN[n] = lambda s: s + '\n'
rp = os.path.join(ROOT, 'studio', 'rack.py'); code = open(rp).read()
a = "_bk = (_K, ('mb' if _n.startswith('uni2') else _n) if _n in _FIX else '')"
b = "_bk = (_K, ('mb' if _n.startswith('uni2') else _n) if (_n in _FIX or _n in _LEAN) else '')"
assert code.count(a) == 1; code = code.replace(a, b)
a2 = "            _sh = _hl.sha1(_ssrc.encode()).hexdigest()[:12]\n"
assert code.count(a2) == 1
code = code.replace(a2, "            if _n in _LEAN: _ssrc = _LEAN[_n](_ssrc)\n" + a2 + "            _SRCS[_sh] = (_n, _ssrc)\n")
g = {'__file__': rp, '__name__': 'rackdump', '_LEAN': LEAN, '_SRCS': {}}
with contextlib.redirect_stdout(io.StringIO()) as so: exec(compile(code, rp, 'exec'), g)
fl = os.environ.get('RACK_FLAGS') or '-ftz 2 -mcd 16 -es 1'
idx = {'flags': fl, 'kit': g['_c']['src'], 'mods': {g['_c']['src']: 'kit'}, 'slots': {}}
open(os.path.join(out, 'src', g['_c']['src'] + '.dsp'), 'w').write(g['_src'])
for h, (n, s) in g['_SRCS'].items(): open(os.path.join(out, 'src', h + '.dsp'), 'w').write(s); idx['mods'][h] = n
for n, e in g['RACKWASM']['slots'].items(): idx['slots'][n] = e['wasm']
bs = g['_bsrc']; bh = 'bus' + hashlib.sha1((bs + (os.environ.get('RACK_FLAGS') or '')).encode()).hexdigest()[:10]
open(os.path.join(out, 'src', bh + '.dsp'), 'w').write(bs); idx['mods'][bh] = 'bus'
json.dump(idx, open(os.path.join(out, 'src', 'index.json'), 'w'), indent=1)
print(json.dumps(idx['slots'])); print([l for l in so.getvalue().splitlines() if 'slot faust' in l or 'rack-next' in l])
