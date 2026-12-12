import os, sys, io, json, contextlib, importlib.util
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
out = sys.argv[1]; os.makedirs(out, exist_ok=True)
spec = importlib.util.spec_from_file_location('leankit', os.path.join(ROOT, 'studio', 'lean', 'kit.py')); L = importlib.util.module_from_spec(spec); spec.loader.exec_module(L)
os.environ.setdefault('RACK_NEXT_CACHE', os.path.join(out, 'main.json')); os.environ.setdefault('RACK_SLOT_CACHE', os.path.join(out, 'slots.json'))
os.environ['RACK_NEXT_OUT'] = os.path.join(out, 'rack.mjs')
sys.path.insert(0, os.path.join(ROOT, 'studio', 'inst')); sys.path.insert(0, os.path.join(ROOT, 'studio'))
p = os.path.join(ROOT, 'studio', 'rack.py'); s = open(p).read()
k = s.index('_h = _hl.sha1((_src'); s = s[:k] + ('_src = __lean(_src)\n' if os.environ.get('NOLEAN') != '1' else '') + s[k:]
g = {'__name__': 'leanbuild', '__file__': p, '__lean': L.lean}
with contextlib.redirect_stdout(io.StringIO()): exec(compile(s, p, 'exec'), g)
open(os.path.join(out, 'kit.dsp'), 'w').write(g['_src'])
print(json.dumps({'kit': g['_c']['src'], 'size': g['_meta']['size'], 'inputs': g['_meta']['inputs'], 'outputs': g['_meta']['outputs']}))
