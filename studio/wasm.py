"""THE BROWSER VOICE: compiles studio/inst/synth.py's real Faust voice (the same faust_code() render.py runs)
to WebAssembly and embeds it in scripts/preview.program.js, where an AudioWorklet plays it in the page.

  python3 studio/wasm.py                         # compile the VOICES list below, write them into preview.program.js
  python3 studio/wasm.py --verify acid303        # + render 2 bars both ways (DawDreamer vs the wasm in node) and compare
  python3 studio/wasm.py --verify acid303 --mp3  # + an mp3 of the wasm render to listen to

The wasm's process() inputs are exactly synth.py's: per lane (freq Hz, gate) where gate = vel (+2 on an accent),
then one audio-rate input per curved param (sorted). The page drives them sample-accurately from a note list.
"""
import sys, os, re, json, base64, argparse, subprocess
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, 'inst')); sys.path.insert(0, HERE)
import numpy as np
import synth as S
import dawdreamer as dd

ROOT = os.path.dirname(HERE)
PROGRAM = os.path.join(ROOT, 'scripts', 'preview.program.js')
# name -> (song.yml-style params, curved params the page can sweep live). Poly voices get `lanes` note lanes.
VOICES = {
    'acid303':          dict(params={'preset': 'acid303'}, curved=['cutoff', 'reso']),
    'squelch_acid_psy': dict(params={'preset': 'squelch_acid_psy'}, curved=['cutoff', 'reso']),
    'dark_pad':         dict(params={'preset': 'dark_pad'}, curved=['cutoff'], lanes=4),
    'psy_lead_gliss':   dict(params={'preset': 'psy_lead_gliss'}, curved=['cutoff', 'reso']),   # nervasystem laser lead, live
    'arp_pluck':        dict(params={'preset': 'arp_pluck'}, curved=['cutoff']),                 # rolling arp, live
    'psy_rolling_bass': dict(params={'preset': 'psy_rolling_bass'}, curved=['cutoff']),          # every song's bass, live (scripts/live/band.js)
}

# lanmower 11-24 "no bass audible yet just clicks": the page used to play the bare psy_rolling_bass preset (FM sine, 110 Hz lp,
# no sustain) for every song, so only its FM tick reached the ears. Each song's bass now compiles from that song's OWN patch.
# 11-26 the static songs are gone: the rack's melodic voice bank (bass_song12, acid_song13 ...: names the generator's
# scripts/live/gen/* plays) lives in studio/voices.json, each { params, curved, lanes }. A new voice is a row there, then rack.py.
VOICES.update(json.load(open(os.path.join(ROOT, 'studio', 'voices.json'))))

def voice_code(name, bpm=128, seed=1):
    v = VOICES[name]
    m, _, _, _ = S.build(dict(v['params']), {}, 0)
    mono = bool(m['mono']) or float(m['glide']) > 0
    K = 1 if mono else int(v.get('lanes', min(4, int(m['voices']))))
    curved = sorted(v.get('curved', []))
    return m, K, curved, S.faust_code(m, set(curved), K, bpm, seed)

def _leb(n):
    o = bytearray()
    while True:
        b = n & 127; n >>= 7
        if n: o.append(b | 128)
        else: o.append(b); return bytes(o)
def _rd(u, i):
    n = s = 0
    while True:
        c = u[i]; i += 1; n |= (c & 127) << s; s += 7
        if not c & 128: return n, i
def cap_memory(b, spare=16, need=None):
    """A page runs many voices at once: each declares max = what it starts with + spare pages (1 MB), not faust's 64 MB, so none fails to start."""
    u = bytes(b); i = 8; out = bytearray(u[:8])
    while i < len(u):
        sid = u[i]; n, j = _rd(u, i + 1); body = u[j:j + n]
        if sid == 5:
            cnt, k = _rd(body, 0); mn, _ = _rd(body, k + 1)
            if need: mn = min(mn, max(2, -(-(int(need) + 262144) // 65536)))
            nb = _leb(cnt) + bytes([1]) + _leb(mn) + _leb(mn + spare); out += bytes([5]) + _leb(len(nb)) + nb
        else: out += u[i:j + n]
        i = j + n
    return bytes(out)

def to_wasm(code):
    with dd.faust.FaustContext():
        box = dd.faust.box.boxFromDSP(code)
        wasm = dd.faust.box.boxToSource(box, 'wasm', 'synth', ['-ftz', '2', '-mcd', '16'])   # -mcd 16: fastest of -mcd 0/16, -dlt 64, -fm in node (savi 11-24)
    if not isinstance(wasm, (bytes, bytearray)) or wasm[:4] != b'\0asm': raise RuntimeError('faust: no wasm module')
    i = wasm.find(b'{"name"')   # the JSON the module carries at memory offset 0
    meta = json.JSONDecoder().raw_decode(wasm[i:].decode('utf-8', 'replace'))[0] if i >= 0 else None
    return cap_memory(wasm), meta

def test_events(bpm, sr):
    """2 bars of a rolling psy-acid line in F: 16ths, accents and slides."""
    line = 'f1 f1 f2! f1 . f1 c2~ f1 f1 . ab1 f1 f2! . f1 eb2~ f1 f1 f2! f1 . f1 c2~ f1 gb1 . ab1 f1 c2! . f2 eb2~'.split()
    step = int(sr * 60 / bpm / 4); evs = []
    for i, tok in enumerate(line):
        if tok == '.': continue
        soft = tok.endswith('?'); tok = tok.rstrip('?'); acc, sl = tok.endswith('!'), tok.endswith('~'); nm = tok.rstrip('!~')
        note = 12 * (int(nm[-1]) + 1) + {'c': 0, 'db': 1, 'd': 2, 'eb': 3, 'e': 4, 'f': 5, 'gb': 6, 'g': 7, 'ab': 8, 'a': 9, 'bb': 10, 'b': 11}[nm[:-1]]
        evs.append(dict(t=i * step, dur=int(step * 0.6), note=note, vel=0.8, accent=acc, slide=sl))
    return evs, step, line

def verify(name, mp3=False):
    bpm, sr = 128, 48000
    m, K, curved, code = voice_code(name, bpm)
    wasm, meta = to_wasm(code)
    evs, step, line = test_events(bpm, sr); n = step * 32
    lanes = S._lanes_mono(evs, n, m, sr, step) if K == 1 else S._lanes_poly(evs, n, m, sr)[:K]
    while len(lanes) < K: lanes.append((np.full(n, 220.0, np.float32), np.zeros(n, np.float32)))
    ins = np.empty((2 * K + len(curved), n), np.float32)
    for k, (fq, g) in enumerate(lanes): ins[2 * k] = fq; ins[2 * k + 1] = g
    for j, c in enumerate(curved): ins[2 * K + j] = float(m[c])
    ref = S._run(code, ins, n, sr)
    d = '/tmp/wasm'; os.makedirs(d, exist_ok=True)
    open(f'{d}/{name}.wasm', 'wb').write(wasm); ins.tofile(f'{d}/{name}.in.f32')
    harness = os.path.join(d, 'run.mjs'); open(harness, 'w').write(NODE_HARNESS)
    r = subprocess.run(['node', harness, f'{d}/{name}.wasm', f'{d}/{name}.in.f32', str(ins.shape[0]), str(n), str(sr), f'{d}/{name}.out.f32'],
                       capture_output=True, text=True, timeout=120)
    if r.returncode: raise RuntimeError('node: ' + r.stderr[-800:])
    out = np.fromfile(f'{d}/{name}.out.f32', np.float32).reshape(n, 2).T
    a, b = ref.ravel().astype(np.float64), out.ravel().astype(np.float64)
    corr = float(np.corrcoef(a, b)[0, 1]) if a.std() > 0 and b.std() > 0 else 0.0
    res = dict(voice=name, lanes=K, inputs=int(ins.shape[0]), faust_chars=len(code), wasm_bytes=len(wasm), dsp_mem=meta and meta.get('size'),
               ref_rms=round(float(np.sqrt((a ** 2).mean())), 5), wasm_rms=round(float(np.sqrt((b ** 2).mean())), 5),
               ref_peak=round(float(np.abs(a).max()), 4), wasm_peak=round(float(np.abs(b).max()), 4),
               max_diff=round(float(np.abs(a - b).max()), 5), corr=round(corr, 5), node=r.stdout.strip())
    if mp3:
        pk = max(1e-9, float(np.abs(out).max())); pcm = (out.T / pk * 0.5 * 32767).astype('<i2')
        p = subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 's16le', '-ar', str(sr), '-ac', '2', '-i', '-', f'{d}/{name}-wasm.mp3'], input=pcm.tobytes())
        res['mp3'] = f'{d}/{name}-wasm.mp3'
    return res

NODE_HARNESS = r'''
import fs from 'fs';
const [wasmPath, inPath, nin, n, sr, outPath] = process.argv.slice(2);
const N = +n, NI = +nin, SR = +sr, B = 128;
const mod = await WebAssembly.compile(fs.readFileSync(wasmPath));
const env = { memoryBase: 0, tableBase: 0 };
for (const im of WebAssembly.Module.imports(mod)) if (im.kind === 'function') {
  const f = im.name.replace(/^_/, '').replace(/f$/, '');
  env[im.name] = Math[f] ?? ({ fmod: (a, b) => a % b, remainder: (a, b) => a - Math.round(a / b) * b, rint: Math.round, isnan: isNaN, isinf: x => !isFinite(x) })[f] ?? (() => { throw new Error('import ' + im.name); });
}
const { exports: w } = await WebAssembly.instantiate(mod, { env });
const mem = w.memory; let str = ''; const u8 = new Uint8Array(mem.buffer);
for (let i = 0; u8[i]; i++) str += String.fromCharCode(u8[i]);
const json = JSON.parse(str), size = +json.size;
const need = size + 8 * (NI + 2) + 4 * B * (NI + 2) + 65536;
if (need > mem.buffer.byteLength) mem.grow(Math.ceil((need - mem.buffer.byteLength) / 65536));
const ptrs = size, bufs = (size + 8 * (NI + 2) + 15) & ~15;
const H32 = new Int32Array(mem.buffer);
for (let c = 0; c < NI + 2; c++) H32[(ptrs >> 2) + c] = bufs + c * B * 4;
w.init(0, SR);
const ins = new Float32Array(fs.readFileSync(inPath).buffer.slice(0)), out = new Float32Array(N * 2);
const F = new Float32Array(mem.buffer); const t0 = performance.now();
for (let s = 0; s < N; s += B) {
  const k = Math.min(B, N - s);
  for (let c = 0; c < NI; c++) F.set(ins.subarray(c * N + s, c * N + s + k), (bufs >> 2) + c * B);
  w.compute(0, k, ptrs, ptrs + 4 * NI);
  for (let i = 0; i < k; i++) { out[2 * (s + i)] = F[(bufs >> 2) + NI * B + i]; out[2 * (s + i) + 1] = F[(bufs >> 2) + (NI + 1) * B + i]; }
}
const ms = performance.now() - t0;
fs.writeFileSync(outPath, Buffer.from(out.buffer));
console.log(`node wasm: ${json.inputs} in ${json.outputs} out, ${(N / SR).toFixed(2)} s audio in ${ms.toFixed(0)} ms (${(ms / (N / SR * 10)).toFixed(1)}% of one core)`);
'''

def emit():
    """Writes every VOICES entry (wasm base64 + its lane/input layout) into preview.program.js between the markers."""
    rows = {}
    for name in VOICES:
        m, K, curved, code = voice_code(name)
        wasm, meta = to_wasm(code)
        rows[name] = dict(lanes=K, curved=curved, init={c: float(m[c]) for c in curved}, mono=K == 1,
                          size=meta['size'] if meta else None, wasm=base64.b64encode(wasm).decode())
        print(f'{name}: {K} lanes, curved {curved}, {len(wasm)} B wasm, dsp mem {rows[name]["size"]} B')
    src = open(PROGRAM).read()
    block = '// <voices: generated by studio/wasm.py, do not hand-edit>\nconst VOICES = ' + json.dumps(rows) + ';\n// </voices>'
    src = re.sub(r'// <voices:.*?// </voices>', lambda _: block, src, flags=re.S)
    open(PROGRAM, 'w').write(src)

if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('--verify'); ap.add_argument('--mp3', action='store_true'); ap.add_argument('--no-emit', action='store_true')
    a = ap.parse_args()
    if a.verify:
        for v in a.verify.split(','): print(json.dumps(verify(v, a.mp3)))
    if not a.no_emit and os.path.exists(PROGRAM): emit()

def zones(meta):
    """knob name -> its memory index for setParamValue, from the module's ui JSON"""
    o = {}
    def walk(n):
        for x in n:
            if 'items' in x: walk(x['items'])
            elif 'index' in x: o[x['label']] = x['index']
    walk((meta or {}).get('ui') or []); return o
