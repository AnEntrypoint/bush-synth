import re, json, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
kit = open(os.path.join(ROOT, 'scripts/live/kit.program.js')).read()
pre = open(os.path.join(ROOT, 'scripts/preview.program.js')).read()
kproc = kit[kit.index('const PROC = `') + len('const PROC = `'):kit.index('registerProcessor("${PROC_NAME}", Kit);')]
a = 'class Kit extends AudioWorkletProcessor {\n  constructor() { super(); '
assert a in kproc, 'kit worklet shape changed: update studio/rack.py'
kproc = kproc.replace(a, 'class Kit {\n  constructor(port) { this.port = port; ')
kproc = kproc.replace('\n    this.port.onmessage = (e) => this.msg(e.data); }', ' }')
kd = 'if (d.hits) for (const id in this.v) if (!(id in d.hits)) delete this.v[id];'
assert kd in kproc, 'kit drop line changed: update studio/rack.py'
kproc = kproc.replace(kd, '/* rack: track voices stay alive (no instance churn) */')
_a = kproc.index('    if (d.type === "synths") {'); _b = kproc.index('this.port.postMessage({ type: "ready", models: Object.keys(this.mods) });')
kproc = kproc[:_a] + '    if (d.type === "synths") {\n      this.port.postMessage({ type: "ready", models: [] });' + kproc[_b + len('this.port.postMessage({ type: "ready", models: Object.keys(this.mods) });'):]
_a = kproc.index('  async voice(id, m) {'); _b = kproc.index('  strike(V, h) {')
kproc = kproc[:_a] + '  async voice(id, m) { return this.host ? this.host.kitSub(id, m) : null; }   // a track is a part of the ONE instance\n' + kproc[_b:]
for _x, _y in (('if (!V.play) V.w.compute(0, count, V.ptrs, V.ptrs);\n', ''),
               ('const F = V.F, a = V.bufs, b = V.bufs + 128,', 'const F = V.F, a = V.oL + from, b = V.oR + from,'),
               ('const p = this.p; if (!p || !this.hitsT) return this.live;', 'const p = this.p; if (!p || !this.hitsT) { if (this.host) this.host.block(null, O, B); return this.live; }')):
    assert _x in kproc, 'kit shape changed: ' + _x[:40]; kproc = kproc.replace(_x, _y)
_a = kproc.index('    for (const id in this.v) {\n      const V = this.v[id]; if (!V) continue;')
_e = '      if (at < B) { this.gate(V, 0); this.run(V, O, at, B - at); }\n    }\n'; _b = kproc.index(_e, _a) + len(_e)
kproc = kproc[:_a] + '    if (this.host) this.host.block(this, O, B);   // the ONE instance computes every part; the Faust clock places every hit\n' + kproc[_b:]
for _x, _y in (('    const O = [L, R, outputs[1][0], outputs[1][1], outputs[2][0], outputs[2][1]];', '    const O = this.O ??= []; O[0] = L; O[1] = R; O[2] = outputs[1][0]; O[3] = outputs[1][1]; O[4] = outputs[2][0]; O[5] = outputs[2][1];'),
               ('    const due = [];   // [offset, id, token]', '    const due = this.due ??= []; due.length = 0;   // [offset, id, token]'),
               ('    for (const W of [p.A, p.B]) {', '    for (let wi = 0; wi < 2; wi++) { const W = wi ? p.B : p.A;')):
    assert _x in kproc, 'kit shape changed: ' + _x[:40]; kproc = kproc.replace(_x, _y)
for _x, _y in (('const bk = (h.__k ??= V.id + "|" + JSON.stringify(h.p)) + "|" + Math.round(vh * 6), hit',
                'const hpK = /kick/.test(V.m || h.m || "") ? 0 : +fx.hp || 0, bk = (h.__k ??= V.id + "|" + JSON.stringify(h.p)) + "|" + Math.round(vh * 6) + "|" + hpK + "|" + V.dr + "|" + (V.mtk || ""), hit'),
               ('const F = V.F, a = V.oL + from, b = V.oR + from, g = V.g, dr = V.dr, gd = 1 + dr * 6, tn = Math.tanh(gd);',
                'const F = V.F, a = V.oL + from, b = V.oR + from, g = V.g * (V.rd ?? 1), U = V.ui;\n    if (U && U.xdr != null && V.kk !== V.strikes) { V.kk = V.strikes; F[U.xdr >> 2] = V.dr || 0; F[U.xvk >> 2] = V.vk ?? (V.ghost ? 0.35 : 1); F[U.xhp >> 2] = V.hpF || 0; if (U.xmf != null) { const M = V.mt || {}; F[U.xmf >> 2] = M.f || 1000; F[U.xmq >> 2] = M.q || 2; F[U.xmg >> 2] = (M.g || 0) * (V.ghost ? 0.5 : 1); F[U.xar >> 2] = M.air || 0; F[U.xaf >> 2] = (M.af || 4000) * (V.ghost ? 0.7 : 1); } }   // the Faust chain\'s knobs, once per hit'),
               ('      if (dr > 0.001) { l = Math.tanh(gd * l) / tn; r = Math.tanh(gd * r) / tn; }\n', ''),
               ('      if (k < 1) { V.lpz[0] += (l - V.lpz[0]) * k; V.lpz[1] += (r - V.lpz[1]) * k; l = V.lpz[0]; r = V.lpz[1]; }\n', ''),
               ('    const k = V.vk ?? (V.ghost ? 0.35 : 1);  // the velocity\'s one-pole lowpass: softer hits darker\n', '')):
    assert _x in kproc, 'kit shape changed (faust chain): ' + _x[:50]; kproc = kproc.replace(_x, _y)
_a = kproc.index('      if (V.hpF > 0) { const c = V.hb, z = V.hz;'); _b = kproc.index('      l *= g * (V.gl ?? 1);', _a)
kproc = kproc[:_a] + kproc[_b:]
for _x, _y in (('const hv = fx.hv ? Math.min(1.12, Math.max(0.75, 1 + (Math.random() * 2 - 1) * fx.hv * 1.7)) : 1;', 'const hv = 1;'),
               ('const pan = kick ? 0 : Math.max(-1, Math.min(1, (fx.p || 0) + (Math.random() * 2 - 1) * (fx.pan || 0)));', 'const pan = 0;'),
               ('V.gl = Math.cos((pan + 1) * Math.PI / 4); V.gr = Math.sin((pan + 1) * Math.PI / 4);', 'V.gl = 1; V.gr = 1;')):
    assert _x in kproc, 'kit shape (dice): ' + _x[:40]; kproc = kproc.replace(_x, _y, 1)
_x = '      if (V.room) { O[2][from + i] += l * V.room; O[3][from + i] += r * V.room; }'; assert _x in kproc, 'kit shape (room)'
kproc = kproc.replace(_x, '      if (V.oRL != null) { O[2][from + i] += F[V.oRL + from + i] * g; O[3][from + i] += F[V.oRR + from + i] * g; } else if (V.room) { O[2][from + i] += l * V.room; O[3][from + i] += r * V.room; }', 1)
_a = kproc.index('  strike(V, h) {'); _b = kproc.index('{', _a) + 1
kproc = kproc[:_b] + ' V.strikes = (V.strikes || 0) + 1; { const mf = this.hitsT && this.hitsT[V.id] && this.hitsT[V.id].fx; V.mt = mf && mf.mat; V.mtk = V.mt ? JSON.stringify(V.mt) : ""; }' + kproc[_b:]
_a = kproc.index('// the bed: wind in the trees'); _b = kproc.index('class Kit {', _a); kproc = kproc[:_a] + kproc[_b:]
_a = kproc.index('    if (+p.bed > 0) {'); _b = kproc.index('\n', _a) + 1; kproc = kproc[:_a] + kproc[_b:]
KCHAIN = '''kdr = nentry("xdr", 0, 0, 1, 0.001); kvk = nentry("xvk", 1, 0.01, 1, 0.001); khp = nentry("xhp", 0, 0, 4000, 1);
kth(y) = z * (27 + z * z) / (27 + 9 * z * z) with { z = max(-3, min(3, y)); };   // rational tanh: no exp per sample
kdrv(x) = select2(kdr > 0.001, x, kth((1 + kdr * 6) * x) / ma.tanh(1 + kdr * 6));
klp = *(kvk) : + ~ *(1 - kvk);
khpf(x) = select2(khp > 0, x, fi.highpass(2, max(khp, 10), x));
kmf = nentry("xmf", 1000, 40, 12000, 0.01); kmq = nentry("xmq", 2, 0.5, 60, 0.01); kmg = nentry("xmg", 0, 0, 2, 0.001);
kar = nentry("xar", 0, 0, 1, 0.001); kaf = nentry("xaf", 4000, 200, 12000, 0.01);
kbody(x) = x + kmg * (x : fi.resonbp(kmf, kmq, 1));
kair(x) = x + kar * 2.5 * (no.noise * (abs(x) : an.amp_follower_ar(0.03, 0.09)) : fi.bandpass(1, kaf * 0.6, min(ma.SR * 0.45, kaf * 1.6)));
kchain = par(c, 2, kdrv : kbody : kair : klp : khpf);'''
gen = kit[kit.index('const SYNTHS = '):kit.index('const PROC_NAME = ')].rstrip() + '\n'
vproc = pre[pre.index('const PROC = `') + len('const PROC = `'):pre.index('registerProcessor("${PROC_NAME}", Voice);')]
vproc = vproc.replace('class Voice extends AudioWorkletProcessor {\n  constructor() {\n    super(); ', 'class Voice {\n  constructor(port) {\n    this.port = port; this.gain = 1; ')
vproc = vproc.replace('    this.port.onmessage = (e) => this.msg(e.data);\n', '')
vproc = vproc.replace('const mod = await WebAssembly.compile(d.bytes);', 'const mod = d.module || await WebAssembly.compile(d.bytes);')
vproc = re.sub(r'L0\[i\] = l; R0\[i\] = r;', 'l *= this.gain; r *= this.gain; L0[i] += l; R0[i] += r;', vproc)
assert 'class Voice {' in vproc and 'L0[i] += l' in vproc, 'voice worklet shape changed: update studio/rack.py'
V = json.loads(re.search(r'const VOICES = (\{.*?\});\n', pre, re.S).group(1))
songs = ['song12', 'song13']
voices = {k: v for k, v in V.items() if any(k.endswith('_' + s) for s in songs)}

import sys as _sys, hashlib as _hl
_sys.path.insert(0, os.path.join(ROOT, 'studio', 'inst')); _sys.path.insert(0, os.path.join(ROOT, 'studio'))
import kit as _kit, wasm as _W
import dawdreamer as _dd
_band = json.loads(open(os.path.join(ROOT, 'scripts/lib/data/live-band.yml')).read())
subs = []
for s_ in songs:
    for tid, h in (_band.get(s_, {}).get('hits') or {}).items():
        ms = sorted({t.get('m') for tk, ts in h.items() if tk != 'fx' for t in (ts if isinstance(ts, list) else [ts]) if isinstance(t, dict)})
        for m in ms:
            key = f'k:{tid}:{m}'
            if m in _kit.DD_SYNTH and key not in [x[0] for x in subs]: subs.append([key, 'kit', m, _kit.DD_SYNTH[m], 0, 0, []])
import synth as _S
_MODDST = {'cutoff': 2, 'reso': 3, 'vowel': 5, 'osc1_index': 8}
def _modwrap(code, curved, init=None, nomod=False):
    import uni_next as _un
    i = code.index('process('); j = code.index(')', i); args = [a.strip() for a in code[i + 8:j].split(',')]
    code = code[:i] + 'vproc(' + code[i + 8:]
    _ks = [a[2:] for a in args if a.startswith('c_')]
    code += ''.join(f'\nc_{k} = hslider("c_{k}", {float((init or {}).get(k, 0.0))!r}, -1000000.0, 1000000.0, 0.000001) : si.smooth(ba.tau2pole(128.0/ma.SR));' for k in _ks) + '\n'
    _notes = [a for a in args if not a.startswith('c_')]
    sl = ', '.join(f'hslider("mod{n}_shape", 0, 0, 5, 1), hslider("mod{n}_rate", 0.25, 0, 64, 0.001), hslider("mod{n}_depth", 0, -20000, 20000, 0.001), hslider("mod{n}_dst", 0, 0, 30, 1)' for n in range(1, 5))
    lim = {'cutoff': (25, 18000), 'reso': (0, 0.97), 'vowel': (0, 4), 'osc1_index': (0, 12)}
    def arg(a):
        k = a[2:] if a.startswith('c_') else None
        if k == 'cutoff': return f'max(25.0, min(18000.0, {a}*pow(2.0, max(-4.0, min(4.0, 2.5*MT(2)/max(25.0, {a}))))))'
        if k == 'osc1_index' and 'c_cutoff' in args: return f'max(0.0, min(12.0, {a}*(1.0 + max(-0.9, min(3.0, 2.0*MT(2)/max(25.0, c_cutoff)))) + MT(8)))'
        if k in _MODDST: lo, hi = lim[k]; return f'max({lo}, min({hi}, {a} + MT({_MODDST[k]})))'
        return a
    if nomod:
        return code.replace('MT(', 'MT0(') + f'''
process({', '.join(_notes)}) = vproc({', '.join(arg(a).replace('MT(', 'MT0(') for a in args)});
MT0(t) = 0.0;
'''
    return code + _un.MODBANK + f'''
mbk = mb_bank({sl});
mo1 = mbk : _, !, !, !; mo2 = mbk : !, _, !, !; mo3 = mbk : !, !, _, !; mo4 = mbk : !, !, !, _;
MT(t) = mo1*(int(hslider("mod1_dst", 0, 0, 30, 1)) == t) + mo2*(int(hslider("mod2_dst", 0, 0, 30, 1)) == t) + mo3*(int(hslider("mod3_dst", 0, 0, 30, 1)) == t) + mo4*(int(hslider("mod4_dst", 0, 0, 30, 1)) == t);
process({', '.join(_notes)}) = vproc({', '.join(arg(a) for a in args)}) : (\\(l, r).(l*lv*(1 - max(0.0, pn)), r*lv*(1 + min(0.0, pn)))) with {{ lv = max(0.0, 1.0 + MT(6)); pn = max(-1.0, min(1.0, MT(7))); }};
'''
NOMOD = {'sub_song13', 'bass_song13', 'midbass_song13', 'sweep_song13', 'bass_song12'}
for name in voices:
    _pv = dict(_W.VOICES[name]['params']); _m, _, _, _ = _S.build(dict(_pv), {}, 0); _wet = float(_m.get('reverb_wet') or 0)
    for _k in ('room', 'reverb'): _pv.pop(_k, None)
    _W.VOICES[name] = dict(_W.VOICES[name], params=dict(_pv, reverb_wet=0.0)); voices[name]['verb'] = round(0.35 * _wet, 4)
    mm, K, curved, code = _W.voice_code(name)
    assert curved == voices[name]['curved'] and K == voices[name]['lanes'] and not voices[name].get('zones'), 'voice layout drifted: ' + name
    curved = sorted(set(curved) | {'reso'} | ({'osc1_index'} if str(mm.get('osc1')) == 'fm' and float(mm.get('osc1_index') or 0) > 0 else set()) | ({'vowel'} if float(mm.get('formant') or 0) > 0 else set()))
    code = _modwrap(_S.faust_code(mm, set(curved), K, 128, 1), curved, {k: float(mm[k]) for k in curved}, name in NOMOD)
    voices[name]['curved'] = curved; voices[name]['init'] = dict(voices[name].get('init') or {}, **{k: float(mm[k]) for k in curved if k not in (voices[name].get('init') or {})})
    subs.append(['v:' + name, 'voice', name, code, 2 * K, K, curved])
import uni_next as _uni
_slots = []
_only = [x for x in os.environ.get('RACK_NEXT_SLOTS', 'uni1_a,uni1_b,uni1_c,uni1_d,uni1_e,uni2_a,uni2_b').split(',') if x]
for _n, _K in [x for x in [('uni1_a', 1), ('uni1_b', 1), ('uni1_c', 1), ('uni1_d', 1), ('uni1_e', 1), ('uni2_a', 1), ('uni2_b', 1)] if x[0] in _only]:
    _slots.append((_n, _K))
    voices[_n] = dict(lanes=_K, curved=[], zones=list(_uni.NAMES), init={k: float(x) for k, x in _uni.KNOBS.items()}, mono=_K == 1, size=0)
import seq as _seq
for x in subs:
    if x[1] == 'kit': x[4] = 2
_KV = KCHAIN + '\nklpv(v) = *(kvk * qdark(v)) : + ~ *(1 - kvk * qdark(v));\nkchainv(v) = par(c, 2, kdrv : kbody : kair : klpv(v) : khpf);\n'
_KV += 'qz = float(qcnt % 2) * 1e-30;   // keeps the one clock counting when every drum sleeps\n'
_KV += '\nqpan(pn) = *(cos((pn + 1) * ma.PI / 4)), *(sin((pn + 1) * ma.PI / 4));   // savi 11-27: each hit pan, rolled in the lane, constant power\nqrs(v) = select2((v < 0.6) & (qga > 0), qroom, max(qroom, qga)) with { qroom = nentry("q_room", 0, 0, 1, 0.0001); qga = nentry("q_ga", 0, 0, 1, 0.0001); };   // savi 11-27: the drum own room send: a ghost (soft hit) breathes in by q_ga, full hits by q_room\nqsend(v) = _, _ <: _, _, *(qrs(v)), *(qrs(v));\nqf(QV, g, v, age, pn) = QV(g, v) : kchainv(v) : par(c, 2, *(qamp(v, age))) : qpan(pn) : qsend(v);\nqfm(QV, g, v, age, pn) = QV(g, v) : (_, !) : kdrv : kbody : kair : klpv(v) : khpf : *(qamp(v, age)) <: qpan(pn) : qsend(v);   // savi 12-06: a drum whose synth ends <: _,_ is mono, so its chain runs once\n'
import re as _re0
_re_mono = _re0.compile(r'process\s*=[^;]*<:\s*_\s*,\s*_\s*;')
_Ks = sorted({x[5] for x in subs if x[1] == 'voice'} | {1, 2})
_src = ('import("stdfaust.lib");\n' + _seq.lane_code() + '\n' + '\n'.join(_seq.mel_code(k) for k in _Ks) + '\n' + _KV
        + '\n'.join(f's{i} = environment {{\n' + (_seq.wrap(x[3]) if x[1] == 'kit' else x[3]) + '\n};' for i, x in enumerate(subs))
        + '\nprocess = ' + ', '.join(f'hgroup("s{i}", (' + (f'qlane : (!, _, _, _, _) : ' + ('qfm' if _re_mono.search(x[3]) else 'qf') + f'(s{i}.qv) : ' if x[1] == 'kit' else (('(_, _, ' if x[5] == 1 else '(_, (_' + ''.join(', _' for _ in range(2 * x[5] - 2)) + ' :> _), ') + ''.join('_, ' for _ in range(x[4] - 2 * x[5])) + f') : (qmel{x[5]}, ' + ''.join('_, ' for _ in range(x[4] - 2 * x[5])) + f') : s{i}.process : ').replace(', )', ')')) + ('par(c, 4, enable(_, nentry("on", 1, 0, 1, 1))))' if x[1] == 'kit' else 'par(c, 2, enable(_, nentry("on", 1, 0, 1, 1))))') + (' : (+(qz), _, _, _)' if x[1] == 'kit' else '') + ')' for i, x in enumerate(subs)) + ';\n')
_h = _hl.sha1((_src + (os.environ.get('RACK_FLAGS') or '')).encode()).hexdigest()[:12]
_cache = os.environ.get('RACK_NEXT_CACHE') or os.path.join(ROOT, 'studio', '.rackwasm-next.json')
try: _c = json.load(open(_cache))
except Exception: _c = {}
if _c.get('src') != _h:
    with _dd.faust.FaustContext():
        _box = _dd.faust.box.boxFromDSP(_src)
        _w = _dd.faust.box.boxToSource(_box, 'wasm', 'synth', (os.environ.get('RACK_FLAGS') or '-ftz 2 -mcd 16 -es 1').split())
    _i = _w.find(b'{"name"'); _meta = json.JSONDecoder().raw_decode(_w[_i:].decode('latin1'))[0]
    _c = dict(src=_h, wasm=__import__('base64').b64encode(_W.cap_memory(bytes(_w), need=int(_meta['size']))).decode(), meta=dict(size=int(_meta['size']), inputs=int(_meta['inputs']), outputs=int(_meta['outputs']), ui=_meta.get('ui')))
    json.dump(_c, open(_cache, 'w'))
_meta = _c['meta']
_ui = {}
def _walk(x):
    if isinstance(x, dict):
        if 'address' in x and 'index' in x:
            seg = [g for g in x['address'].split('/') if re.fullmatch(r's\d+', g)]
            if seg: _ui.setdefault(int(seg[0][1:]), {})[x['address'].split('/')[-1]] = int(x['index'])
        for v in x.values(): _walk(v)
    elif isinstance(x, list):
        for v in x: _walk(v)
_walk(_meta['ui'])
layout = dict(size=_meta['size'], inputs=_meta['inputs'], outputs=_meta['outputs'], subs={})
in0 = 0; o0 = 0
for i, x in enumerate(subs):
    _no = 4 if x[1] == 'kit' else 2
    layout['subs'][x[0]] = dict(kind=x[1], model=x[2], in0=in0, nin=x[4], out0=o0, nout=_no, lanes=x[5], ui=_ui.get(i, {}))
    in0 += x[4]; o0 += _no
assert in0 == _meta['inputs'] and o0 == _meta['outputs'], f'combined layout mismatch: {in0}/{_meta["inputs"]} in, {o0}/{_meta["outputs"]} out'
RACKWASM = dict(wasm=_c['wasm'], layout=layout)
RACKWASM['slots'] = {}; RACKWASM['slotWasm'] = {}
if _slots:
    _scache = os.environ.get('RACK_SLOT_CACHE') or os.path.join(ROOT, 'studio', '.rackwasm-next-slots.json')
    try: _sc = json.load(open(_scache))
    except Exception: _sc = {}
    _byK = {}
    _FIX = {'uni1_a': _uni.BASS_FIXED, 'uni2_a': _uni.MIDBASS_FIXED, 'uni2_b': _uni.MIDBASS_FIXED}
    for _n, _K in _slots:
        _bk = (_K, ('mb' if _n.startswith('uni2') else _n) if _n in _FIX else '')
        if _bk not in _byK:
            _ssrc = 'import("stdfaust.lib");\n' + _seq.CLOCK + '\n' + _seq.mel_code(_K) + '\ns0 = environment {\n' + _uni.faust_code_ctl(_K, 0, _FIX.get(_n, ())) + '\n};\nprocess = hgroup("s0", ' + ('(_, _)' if _K == 1 else '(_, (_' + ''.join(', _' for _ in range(2 * _K - 2)) + ' :> _))') + f' : qmel{_K} : s0.process);\n'
            if _n == 'uni1_b':
                _ssrc = _ssrc.replace('dur = L * select2(sft, 0.6, 0.32);', 'dur = L * (int(fl / 8) + select2(sft, 0.6, 0.32));')
            _sh = _hl.sha1(_ssrc.encode()).hexdigest()[:12]
            if _sh not in _sc:
                with _dd.faust.FaustContext():
                    _sw = _dd.faust.box.boxToSource(_dd.faust.box.boxFromDSP(_ssrc), 'wasm', 'synth', (os.environ.get('RACK_FLAGS') or '-ftz 2 -mcd 16 -es 1').split())
                _si = _sw.find(b'{"name"'); _sm = json.JSONDecoder().raw_decode(_sw[_si:].decode('latin1'))[0]
                _sc[_sh] = dict(wasm=__import__('base64').b64encode(_W.cap_memory(bytes(_sw), need=int(_sm['size']))).decode(), meta=dict(size=int(_sm['size']), inputs=int(_sm['inputs']), outputs=int(_sm['outputs']), ui=_sm.get('ui')))
                json.dump(_sc, open(_scache, 'w'))
            _e = _sc[_sh]; _ui = {}; _walk(_e['meta']['ui'])
            assert _e['meta']['inputs'] == 2 * _K and _e['meta']['outputs'] == 2, f'slot layout mismatch K={_K}: {_e["meta"]["inputs"]} in {_e["meta"]["outputs"]} out'
            RACKWASM['slotWasm'][_sh] = _e['wasm']
            _byK[_bk] = dict(wasm=_sh, size=_e['meta']['size'], inputs=_e['meta']['inputs'], outputs=_e['meta']['outputs'], lanes=_K, ui=_ui.get(0, {}))
            print('slot faust K=%d: wasm %d B, dsp mem %d B' % (_K, len(_e['wasm']) * 3 // 4, _e['meta']['size']))
        RACKWASM['slots'][_n] = _byK[_bk]
import bus as _bus
_scache = os.environ.get('RACK_SLOT_CACHE') or os.path.join(ROOT, 'studio', '.rackwasm-next-slots.json')
try: _sc = json.load(open(_scache))
except Exception: _sc = {}
_bsrc = _bus.code(); _bh = 'bus' + _hl.sha1((_bsrc + (os.environ.get('RACK_FLAGS') or '')).encode()).hexdigest()[:10]
if _bh not in _sc:
    with _dd.faust.FaustContext():
        _bw = _dd.faust.box.boxToSource(_dd.faust.box.boxFromDSP(_bsrc), 'wasm', 'synth', (os.environ.get('RACK_FLAGS') or '-ftz 2 -mcd 16 -es 1').split())
    _bi = _bw.find(b'{"name"'); _bm = json.JSONDecoder().raw_decode(_bw[_bi:].decode('latin1'))[0]
    _sc[_bh] = dict(wasm=__import__('base64').b64encode(_W.cap_memory(bytes(_bw), need=int(_bm['size']))).decode(), meta=dict(size=int(_bm['size']), inputs=int(_bm['inputs']), outputs=int(_bm['outputs']), ui=_bm.get('ui')))
    json.dump(_sc, open(_scache, 'w'))
_e = _sc[_bh]; _ui = {}; _walk(_e['meta']['ui'])
assert _e['meta']['inputs'] == 10 and _e['meta']['outputs'] == 2, 'bus layout mismatch'
RACKWASM['slotWasm'][_bh] = _e['wasm']
RACKWASM['slots']['bus'] = dict(wasm=_bh, size=_e['meta']['size'], inputs=10, outputs=2, lanes=0, ui=_ui.get(0, {}))
print('bus faust: wasm %d B, dsp mem %d B, knobs %s' % (len(_e['wasm']) * 3 // 4, _e['meta']['size'], sorted(_ui.get(0, {}))))
RACKWASM['hash'] = _hl.sha1(_c['wasm'].encode() if isinstance(_c['wasm'], str) else _c['wasm']).hexdigest()[:12]
for v in voices.values(): v.pop('wasm', None)
print('combined faust:', len(subs), 'parts in ONE module,', _meta['inputs'], 'in', _meta['outputs'], 'out, dsp mem', _meta['size'], 'B, wasm', len(_c['wasm']) * 3 // 4, 'B')

_FM = json.load(open(os.path.join(ROOT, 'studio', 'fastmath', 'fastmath.json')))
rack = r'''const FASTMATH_B64 = "@@FASTMATH@@";
function fastMath() {   // the page's probe (setup: fmProbe) decides; the worklet has no clock fine enough to time it here
  if (globalThis.__coralFastMath) return globalThis.__coralFastMath;
  let fm = {};
  if (globalThis.__coralFMWant) try {
    const b = atob(FASTMATH_B64), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
    fm = new WebAssembly.Instance(new WebAssembly.Module(u), { env: { pow: Math.pow, sin: Math.sin, cos: Math.cos, log: Math.log, tan: Math.tan } }).exports;
  } catch (e) { fm = {}; }
  return (globalThis.__coralFastMath = fm);
}
function rackEnv(mod, audioRate = true) {
  const env = {}, FM = fastMath();
  for (const im of WebAssembly.Module.imports(mod)) if (im.kind === "function") {
    const f = im.name.replace(/^_/, "").replace(/f$/, "");
    env[im.name] = (typeof FM[im.name] === "function" && FM[im.name]) || Math[f] || ({ fmod: (a, b) => a % b, remainder: (a, b) => a - Math.round(a / b) * b, rint: Math.round })[f] || (() => 0);
  }
  if (!audioRate && env._tanf) {
    const warp=env._tanf, high=Math.PI*.44;
    env._tanf=x=>warp(x>high?high:x);
  }
  return { env: { memoryBase: 0, tableBase: 0, ...env } };
}
class Host {   // ONE wasm instance: every drum track and melodic voice of the set lives in it (studio/rack.py)
  init(d) {
    const mod = d.module || new WebAssembly.Module(d.bytes);
    const G = (globalThis.__coralInst ??= {}), key = d.key || "?";
    const free = (c) => !c.busy || currentTime - (c.seen ?? -1e9) > 3;
    for (const k in G) if (k !== key && free(G[k])) delete G[k];
    let c = G[key] && free(G[key]) ? G[key] : null;
    if (!c) { let inst; try { inst = new WebAssembly.Instance(mod, rackEnv(mod)); } catch (e) {
      if (!/memory/i.test(String(e && e.message || e))) throw e; for (const k in G) if (free(G[k])) delete G[k]; const SA = globalThis.__coralSlotAll || {}; for (const w in SA) SA[w] = SA[w].filter((x) => x.owner && x.owner.w && currentTime - (x.owner.cache?.seen ?? -1e9) <= 3);
      inst = new WebAssembly.Instance(mod, rackEnv(mod)); }
      c = { w: inst.exports, busy: false }; if (!G[key]) G[key] = c; }
    c.busy = true; c.seen = currentTime; this.cache = c; if (c.w.instanceClear) c.w.instanceClear(0);
    const L = d.layout, w = c.w, mem = w.memory, NI = L.inputs, NO = L.outputs, B = 128;
    const need = L.size + 8 * (NI + NO) + 4 * B * (NI + NO) + 65536;
    if (need > mem.buffer.byteLength) mem.grow(Math.ceil((need - mem.buffer.byteLength) / 65536));
    this.ptrs = L.size; this.bufs = (L.size + 8 * (NI + NO) + 15) & ~15;
    Object.assign(this, { w, mem, NI, NO, L, F: new Float32Array(mem.buffer), H: new Int32Array(mem.buffer), claimed: {}, voices: new Set(), lastClear: 0 });
    w.init(0, sampleRate);
    this.slotL = d.slotLayout || {}; this.slotMods = { ...(d.slots || {}) }; this.slotBytes = d.slotBytes || null;
    for (const k in L.subs) { const o = L.subs[k].ui.on; if (o != null) this.F[o >> 2] = 0; }
    return { instances: Object.keys(G).length, mem: mem.buffer.byteLength, parts: Object.keys(L.subs).length };
  }
  free() { if (this.cache) { this.cache.busy = false; this.cache = null; } this.w = null; this.F = null; this.H = null; this.mem = null; this.voices = new Set(); }
  chan(c) { return (this.bufs >> 2) + c * 128; }
  slotNew(name) {   // a claimed universal slot: its own instance and memory, dropped with the part
    const L = this.slotL[name]; if (!L) return null;
    let mod = this.slotMods[L.wasm]; if (!mod && this.slotBytes && this.slotBytes[L.wasm]) mod = this.slotMods[L.wasm] = new WebAssembly.Module(this.slotBytes[L.wasm]);
    if (!mod) return null;
    const P = ((globalThis.__coralSlotAll ??= {})[L.wasm] ??= []), sig = L.inputs + ":" + L.outputs + ":" + L.size;
    const old = P.find((x) => x.L === sig && (!x.owner || !x.owner.w || currentTime - (x.owner.cache?.seen ?? -1e9) > 3));
    if (old) { old.owner = this; old.w.instanceClear && old.w.instanceClear(0); old.idle = true; old.rest = false; return old; }
    const w = new WebAssembly.Instance(mod, rackEnv(mod, name==="bus")).exports, mem = w.memory, NI = L.inputs, NO = L.outputs, ptrs = L.size, bufs = (L.size + 8 * (NI + NO) + 15) & ~15;
    const need = bufs + 4 * 128 * (NI + NO) + 1024; if (need > mem.buffer.byteLength) mem.grow(Math.ceil((need - mem.buffer.byteLength) / 65536));
    w.init(0, sampleRate);
    const HI = new Int32Array(mem.buffer); for (let c = 0; c < NI + NO; c++) HI[(ptrs >> 2) + c] = bufs + c * 128 * 4;
    const b = bufs >> 2; const S = { w, F: new Float32Array(mem.buffer), NI, ptrs, ib: b, oL: b + NI * 128, oR: b + (NI + 1) * 128, idle: true, rest: false, lastClear: 0, L: sig, owner: this }; P.push(S); return S;
  }
  kitSub(id, m) {
    if (!this.w) return null;
    let key = "k:" + id + ":" + m, s = this.L.subs[key];
    if (!s || this.claimed[key]) { key = Object.keys(this.L.subs).find((k) => this.L.subs[k].kind === "kit" && this.L.subs[k].model === m && !this.claimed[k]); s = key && this.L.subs[key]; }
    if (!s) return null;
    this.claimed[key] = id; if (s.ui.on != null) this.F[s.ui.on >> 2] = 1;
    return { id, m, ui: s.ui, F: this.F, oL: this.chan(this.NI + s.out0), oR: this.chan(this.NI + s.out0 + 1), g: 0, dr: 0, lp: 0, lpz: [0, 0], live: 0 };
  }
  seg(from, count) {
    const H = this.H, base = this.ptrs >> 2, n = this.NI + this.NO;
    for (let c = 0; c < n; c++) H[base + c] = this.bufs + (c * 128 + from) * 4;
    const t = Date.now(); this.w.compute(0, count, this.ptrs, this.ptrs + 4 * this.NI); const elapsed = Date.now()-t; this.tw=(this.tw||0)+elapsed; this.kitMs=(this.kitMs||0)+elapsed;
  }
  clear() { if (this.w && this.w.instanceClear && currentTime - this.lastClear > 2) { this.lastClear = currentTime; this.w.instanceClear(0); return true; } return false; }
  block(kit, O, B) {
    this.done = true;
    if (!this.w) return;
    if (kit) this.fseq(kit);
    // savi 12-06 (mrmustard: "some elements are naively boosted and dimmed"): the kick's loudness, held, is the mix's reference; each part rides toward its role's level against it
    if (kit) { const kh = kit.la && kit.la.kick ? kit.la.kick.hold : 0; this.kref = Math.max(kh, (this.kref || 0) * 0.9995); if (kh > 0.25 * this.kref && kh > 1e-7) this.kAt = currentTime; }
    this.seg(0, B); if (kit) for (const id in kit.v) { const V = kit.v[id]; if (V) kit.run(V, O, 0, B); }
    for (const v of this.voices) { try { if (v.mg) v.modStep(); v.post(this.mo); } catch (e) { v.port.postMessage({ type: "error", err: String(e && e.message || e) }); this.voices.delete(v); } }
  }
}
class MVoice extends Voice {   // a melodic part: preview's Voice, its notes written into the ONE instance's inputs
  constructor(port, host) { super(port); this.host = host; }
  set(p) { super.set(p); this.mixDb = p.mix_db != null && isFinite(+p.mix_db) ? +p.mix_db : null; this.sw = Math.min(0.6, Math.max(0, +p.swing || 0)); this.restS = p.rest_s != null && isFinite(+p.rest_s) ? Math.max(0.5, Math.min(4, +p.rest_s)) : 4; if (this.zones && p.reverb_wet != null && isFinite(+p.reverb_wet)) this.verb = 0.35 * +p.reverb_wet; this.base ??= {}; if (this.zones && this.sub && this.F) for (const k of this.zones) { const o = this.sub.ui[k]; if (o != null && p[k] != null && isFinite(+p[k])) { this.F[o >> 2] = this.base[k] = k === "reverb_wet" ? 0 : +p[k]; } } if (p.mods !== undefined) this.modSet(p.mods); }
  modSet(list) { const U = this.sub && this.sub.ui, F = this.F, ok = !!(U && F && U.mod1_dst != null); let L = null;
    if (ok) { const SH = { sine: 0, tri: 1, saw: 2, square: 3, sh: 4, drift: 5 }, DST = { cutoff: 2, reso: 3, vowel: 5, formant: 5, level: 6, pan: 7, osc1_index: 8, index: 8 }; L = (Array.isArray(list) ? list : []).filter((m) => m && m.id && m.to);
      const D = L.map((m) => { const to = String(m.to), i = to.indexOf("."); if (i < 0) return DST[to] || -1; const t = L.findIndex((x) => String(x.id) === to.slice(0, i)); return t < 0 ? 0 : to.endsWith(".rate") ? 11 + t : to.endsWith(".depth") ? 21 + t : 0; });
      if (L.length > 4 || D.some((d) => d < 0)) L = null;
      for (let j = 0; j < 4; j++) { const m = L && L[j], n = "mod" + (j + 1) + "_"; F[U[n + "shape"] >> 2] = m ? SH[m.src] || 0 : 0; F[U[n + "rate"] >> 2] = m ? +m.rate || 0.25 : 0.25; F[U[n + "depth"] >> 2] = m && D[j] ? +m.depth || 0 : 0; F[U[n + "dst"] >> 2] = m ? D[j] : 0; }
      if (L) { this.mg = null; return; } }
    this.modSetJs(list); }
  modSetJs(list) { if (!Array.isArray(list) || !list.length) { this.mg = null; return; } const old = this.mg ? Object.fromEntries(this.mg.map((m) => [m.id, m])) : {};
    this.mg = list.filter((m) => m && m.id && m.to).map((m) => ({ id: String(m.id), src: m.src || "sine", rate: +m.rate || 0.25, depth: +m.depth || 0, to: String(m.to), ph: old[m.id]?.ph ?? Math.random(), v: old[m.id]?.v ?? 0, h: old[m.id]?.h ?? 0, mr: 0, md: 0 })); }
  modStep() { const G = this.mg; if (!G || !this.F || !this.sub) return; const dt = 128 / sampleRate, add = {};
    for (const m of G) { const r = Math.max(0, m.rate * (1 + m.mr)), d = m.depth * (1 + m.md); const p0 = m.ph; m.ph = (m.ph + r * dt) % 1; const w = m.ph < p0;
      let v; switch (m.src) { case "tri": v = 1 - 4 * Math.abs(m.ph - 0.5); break; case "saw": v = 2 * m.ph - 1; break; case "square": v = m.ph < 0.5 ? 1 : -1; break;
        case "sh": if (w || m.h === 0) m.h = Math.random() * 2 - 1 || 1e-6; v = m.h; break; case "drift": if (w) m.h = Math.random() * 2 - 1; m.v += (m.h - m.v) * Math.min(1, r * dt * 4); v = m.v; break; default: v = Math.sin(m.ph * 6.283185); }
      m.out = v * d; }
    for (const m of G) { m.mr = 0; m.md = 0; } for (const m of G) { const i = m.to.indexOf("."); if (i > 0) { const t = G.find((x) => x.id === m.to.slice(0, i)); if (t) { if (m.to.endsWith(".rate")) t.mr += m.out; else if (m.to.endsWith(".depth")) t.md += m.out; } } else add[m.to] = (add[m.to] || 0) + m.out; }
    for (const k in add) { const o = this.sub.ui[k]; if (o != null && this.base && this.base[k] != null) this.F[o >> 2] = this.base[k] + add[k]; } }
  load(d) {
    this.zones = d.zones || null;
    const H = this.host, key = "v:" + d.voice, sl = H.w && H.slotL && H.slotL[d.voice], s = H.w && (sl ? { kind: "voice", ui: sl.ui, nin: sl.inputs } : H.L.subs[key]);
    if (!s || s.kind !== "voice") { this.port.postMessage({ type: "error", err: H.w ? "no part " + d.voice + " in the rack module" : "rack module not loaded" }); return; }
    if (H.claimed[key]) { this.port.postMessage({ type: "error", err: d.voice + " already playing" }); return; }
    if (sl) {
      let S = null, why = null; try { S = H.slotNew(d.voice); } catch (e) { why = String(e && e.message || e); }
      if (!S) { why ??= "module not loaded"; if (d.fallback && d.fallback !== d.voice && H.L.subs["v:" + d.fallback]) { console.warn("[rack] slot " + d.voice + " failed (" + why + "), playing " + d.fallback); return this.load({ ...d, voice: d.fallback, fallback: null }); } this.port.postMessage({ type: "error", err: "slot " + d.voice + ": " + why }); return; }
      this.slot = S; this.F = S.F; this.ib = S.ib; this.oL = S.oL; this.oR = S.oR;
    } else { this.slot = null; this.F = H.F; this.ib = H.chan(s.in0); this.oL = H.chan(H.NI + s.out0); this.oR = H.chan(H.NI + s.out0 + 1); if (s.ui.on != null) H.F[s.ui.on >> 2] = 1; }
    H.claimed[key] = this; this.key = key; this.sub = s;
    this.K = d.lanes; this.curved = d.curved; this.NI = s.nin;
    this.lane = Array.from({ length: d.lanes }, () => ({ semi: 33, target: 33, g: 0, until: 0 })); this.cvw = [];
    this.cv = d.curved.map((k) => +(d.params[k] ?? d.init[k] ?? 0));
    this.set(d.params); this.t = Math.round((d.phase || 0) * sampleRate);
    this.ready = true; H.voices.add(this); this.bad = 0;
    this.port.postMessage({ type: "ready", inputs: s.nin, outputs: 2, shared: 1 });
  }
  detach() {
    const H = this.host; if (!this.ready) return; this.ready = false; H.voices.delete(this);
    if (this.slot) { this.slot.owner = null; this.slot = null; this.F = null; }   // back to the pool, reused on the next claim
    else {
    if (H.F) for (let c = 0; c < this.NI; c++) H.F.fill(0, this.ib + c * 128, this.ib + c * 128 + 128);   // its gates fall: a dropped part goes quiet
    if (H.F && this.sub && this.sub.ui.on != null) H.F[this.sub.ui.on >> 2] = 0;
    }
    delete H.claimed[this.key];
  }
  fill() {
    if (!this.ready || !this.host.w) return;
    const { F, K } = this, b = this.ib, B = 128, sr = sampleRate;
    const stepLen = Math.round(sr * 60 / this.bpm / 4), N = this.steps.length || 1;
    let i = 0;
    while (i < B) {
      const so = Math.round((this.sw || 0) * stepLen * 0.5), sq = Math.floor(this.t / stepLen), ph = this.t % stepLen;
      if (this.playing && ph === (sq & 1 ? so : 0)) this.trigger(this.steps[sq % N], stepLen);
      let e = B - i; if (this.playing) { const at = sq & 1 ? so : 0, s = ph < at ? at - ph : stepLen - ph + (sq & 1 ? 0 : so); if (s < e) e = s; }
      for (let k = 0; k < K; k++) { const u = this.lane[k].until - this.t; if (u > 0 && u < e) e = u; }
      for (let k = 0; k < K; k++) {
        const l = this.lane[k], o = b + 2 * k * B + i, f = hz(l.target);
        F.fill(l.slide ? -f : f, o, o + e); F.fill(this.t < l.until ? l.g : 0, o + B, o + B + e);
      }
      this.t += e; i += e;
      for (let k = 0; k < K; k++) { const l = this.lane[k]; if (this.t >= l.until) l.g = 0; }
    }
    if (this.lane.some((l) => l.g > 0 || this.t < l.until)) this.lastAct = this.t;
    if (this.slot) this.slot.idle = this.shed || this.t - (this.lastAct ?? -1e12) >= (this.restS || 4) * sr;
    const ui = this.sub && this.sub.ui.on; if (ui != null) F[ui >> 2] = !this.shed && this.t - (this.lastAct ?? -1e12) < (this.restS || 4) * sr ? 1 : 0;
    const W = this.cvw ??= [], CU = this.sub.ui;   // a knob's target, once when it changes: its Faust slider glides
    for (let j = 0; j < this.cv.length; j++) { const z = this.cvTarget[j]; if (W[j] !== z) { const o = CU["c_" + this.curved[j]]; if (o != null && isFinite(z)) F[o >> 2] = z; W[j] = z; this.cv[j] = z; } }
  }
  runSlot() {   // a slot computes in its own instance once a block; resting (4 s after its last note) it costs nothing and is cleared for a clean restart
    const S = this.slot;
    if (S.idle) { if (!S.rest) { S.rest = true; S.F.fill(0, S.oL, S.oL + 128); S.F.fill(0, S.oR, S.oR + 128); if (S.w.instanceClear) S.w.instanceClear(0); } return; }
    S.rest = false; const t = Date.now(); S.w.compute(0, 128, S.ptrs, S.ptrs + 4 * S.NI); const elapsed = Date.now()-t; this.host.tw=(this.host.tw||0)+elapsed; this.host.voiceMs=(this.host.voiceMs||0)+elapsed;
  }
  slotClear() { const S = this.slot; if (S && S.w.instanceClear && currentTime - S.lastClear > 2) { S.lastClear = currentTime; S.w.instanceClear(0); return true; } return false; }
  // the ride: the part's loudness held over 21 ms windows, read against the kick's every 0.17 s; each step reads its loudest 21 ms, and skips steps more than 10 dB under the part's recent peak (falling 0.5 dB a step), so the gaps between notes and a riser's quiet start never pull it up; it moves a tenth of the gap, at most 0.75 dB a step,
  // only outside a 2 dB band (a swell stays a swell), and comes down fast, up to 3 dB a step, once it is more than 6 dB hot, only while it sounds and the kick has played in the last 2 s; a part with no role keeps its gain
  rideStep(e) { const H = this.host; this.w8 = (this.w8 || 0) + e; if (++this.n8 < 8) return; const ms = this.w8 / (8 * 256); this.w8 = 0; this.n8 = 0; if (ms > (this.hold || 0)) this.hold = ms;
    if (++this.n64 < 8) return; this.n64 = 0; const h = this.hold || 0; this.hold = 0; this.pk2 = Math.max(h, (this.pk2 || 0) * 0.891); if (this.mixDb == null) { this.ride = 1; this.rideDb = null; return; }
    const k = H.kref || 0; if (k < 1e-7 || h < k * 1e-6 || h < this.pk2 * 0.1 || currentTime - (H.kAt ?? -9) > 2) return;
    const m = 10 * Math.log10(h / k); this.heldDb = Math.round(m * 10) / 10; const err = this.mixDb - m; if (err < -6) { this.rideDb = Math.max(-30, (this.rideDb || 0) + Math.max(-3, err + 6)); this.ride = Math.pow(10, this.rideDb / 20); return; } if (Math.abs(err) < 2) return;
    this.rideDb = Math.max(-30, Math.min(12, (this.rideDb || 0) + Math.max(-0.75, Math.min(0.75, err * 0.1)))); this.ride = Math.pow(10, this.rideDb / 20); }
  post(vo) {
    if (!this.ready || this.shed) return;
    if (this.slot) this.runSlot();
    const out = vo[0], L0 = out[0], R0 = out[1] || out[0], F = this.F, oL = this.oL, oR = this.oR, sv = this.verb || 0, so = sv && vo[1], SL = so && so[0], SR = so && (so[1] || so[0]);
    let bad = 0, e8 = 0; const g1 = this.gain * (this.ride || 1), g0 = this.gl ?? g1, gd = (g1 - g0) / 128; this.gl = g1;
    for (let i = 0; i < 128; i++) { let l = F[oL + i], r = F[oR + i]; if (!(l < 4 && l > -4)) { l = 0; bad++; } if (!(r < 4 && r > -4)) { r = 0; bad++; } const g = g0 + gd * (i + 1); l *= g; r *= g; e8 += l * l + r * r; L0[i] += l; R0[i] += r; if (SL) { SL[i] += l * sv; SR[i] += r * sv; } this.acc += l * l + r * r; const a = Math.abs(l); if (a > this.pk) this.pk = a; }
    // a part whose state blew up (NaN) used to read "running" at -99 dB forever: now the instance clears and says so
    this.bad = bad ? this.bad + 1 : 0;
    if (this.bad >= 16 && (this.slot ? this.slotClear() : this.host.clear())) { this.bad = 0; this.port.postMessage({ type: "error", err: "blew up, cleared", soft: 1 }); }
    this.n += 256; this.blocks++; this.rideStep(e8);
    if (this.blocks % 64 === 0) { this.port.postMessage({ type: "level", rms: Math.sqrt(this.acc / this.n), peak: this.pk, blocks: this.blocks, ride: this.rideDb == null ? undefined : Math.round(this.rideDb * 10) / 10, held: this.heldDb }); this.acc = 0; this.n = 0; this.pk = 0; }
  }
}
const SHED_ORDER = ["zapfx", "bubble", "screech", "acid", "uni2_", "midbass", "uni1_", "bed", "sweep"];   // lightest loss first; bass and drums never shed
class Rack extends AudioWorkletProcessor {
  constructor() { super(); this.host = new Host(); this.kit = new Kit({ postMessage: (m) => this.port.postMessage({ ...m, unit: "kit" }) }); this.kit.host = this.host; this.v = {}; this.q = [];
    this.port.onmessage = ({ data: d }) => {
      if (d.type === "dispose") { this.dead = true; this.v = {}; this.kit = null; this.host.free(); return; }   // mrmustard 11-25: a replaced rack lets go of its one instance
      if (d.type === "module") { if (d.fm !== undefined) globalThis.__coralFMWant = !!d.fm; try { this.port.postMessage({ type: "module", fm: !!globalThis.__coralFMWant, ...this.host.init(d) }); } catch (e) { this.port.postMessage({ type: "module", err: String(e && e.message || e) }); } return; }
      if (d.unit === "kit") return this.kit.msg(d);
      if (d.type === "lean") { this.lean = !!d.on; return; }
      if (d.type === "bus") { this.busP = { ...this.busP, ...d }; this.busSet(); return; }
      if (d.type === "load" || this.q.length) { this.q.push(d); return; }
      this.vmsg(d);
    };
  }
  vmsg(d) {
    if (d.type === "load") {
      if (this.v[d.id]) this.v[d.id].detach();
      const port = { postMessage: (m) => this.port.postMessage({ ...m, id: d.id }) }, v = new MVoice(port, this.host);
      v.gain = d.gain ?? 1; v.verb = d.verb ?? 0; this.v[d.id] = v; v.load(d); return;
    }
    const v = this.v[d.id]; if (!v) return;
    if (d.type === "gain") v.gain = d.gain;
    else if (d.type === "drop") { v.detach(); delete this.v[d.id]; }
    else v.msg(d);
  }
  busSet() { const B = this.bus, P = this.busP; if (!B || !P || !B.ui) return; for (const k of ["kg", "fb", "dt", "air", "warp", "tail"]) if (P[k] != null && B.ui[k] != null) B.F[B.ui[k] >> 2] = +P[k]; }
  process(i, out) {
    if (this.dead) return false;   // returning false lets the browser collect this processor and its one instance
    const t0 = Date.now();
    if (this.q.length) { let n = 0; while (this.q.length && !(this.q[0].type === "load" && n++)) this.vmsg(this.q.shift()); }
    const h = this.host; if (h.cache) h.cache.seen = currentTime;
    h.tide=0;
    const k=this.kit.p, slot=k?.tide;
    if(slot!=null){
      const step=Math.round(sampleRate*15/k.bpm), n=Math.floor((currentTime+(this.kit.skew||0)-k.A.origin/1000)*sampleRate/step+.39);
      const count=k.A.bars*16, span=32+16*(Math.floor(slot/2)%3);
      if(n>0&&n<count-4){
        const phase=Math.PI*n/span, gain=(slot%2?1:-1)*(.085+.008*Math.floor(slot/6));
        h.tide=Math.round(step*gain*Math.sin(phase)**2*Math.cos(phase+Math.floor(slot/6)*.17)*Math.min(1,(count-4-n)/16));
      }
    }
    let B = this.bus; if (B === undefined && h.w) { try { B = this.bus = h.slotNew("bus"); } catch (e) { B = this.bus = null; } if (B) { const v = (c) => B.F.subarray(B.ib + c * 128, B.ib + c * 128 + 128); B.io = [0, 1, 2, 3, 4].map((k) => [v(2 * k), v(2 * k + 1)]); B.ui = h.slotL.bus && h.slotL.bus.ui; this.busSet(); } }
    const o = B ? B.io : (this.io ??= [0, 1, 2, 3, 4].map(() => [new Float32Array(128), new Float32Array(128)]));
    for (const p of o) { p[0].fill(0); p[1].fill(0); }
    (h.mo ??= [null, null])[0] = o[3]; h.mo[1] = o[4]; h.done = false;
    for (const k in this.v) { try { this.v[k].fill(); } catch (e) { this.port.postMessage({ type: "error", id: k, err: String(e && e.message || e) }); this.v[k].detach(); delete this.v[k]; } }
    try { this.kit.process(i, o); } catch (e) { if (!this.kerr) { this.kerr = 1; this.port.postMessage({ type: "error", unit: "kit", err: String(e && e.message || e) }); } }
    if (!h.done) try { h.block(null, null, 128); } catch (e) {}
    const fx=k?.mirror, sr=sampleRate, clock=currentTime+(this.kit.skew||0);
    if(fx && k.B.origin/1000-clock<5*60/k.bpm && clock<k.B.origin/1000 && this.mirror?.at!==k.B.origin){
      const beat=sr*60/k.bpm, n=Math.round(3*beat), tone=(fx.pc*7+fx.slot)%12;
      this.mirror={at:k.B.origin,rev:fx.rev,n,buf:new Float32Array(n),pos:0,lo:0,hi:0,
        span:Math.round(beat*(fx.rev?1+tone/8:.5+tone/32)),gap:Math.round(beat*[.5,.75,1,.625][tone%4]),
        pole:1-Math.exp(-6.283*(1700+fx.pc*210+fx.slot*17)/sr),level:.13+.0009*fx.slot,pan:fx.slot%2?.34:.66};
    }
    const m=this.mirror;
    if(m){
      const t=Math.round((clock-m.at/1000)*sr), start=m.rev?-m.span-320:-Math.round(.65*m.gap);
      if(t>start+m.span+(m.rev?0:2*m.gap))this.mirror=null;
      else {
        const lead=this.v.acid, reply=this.v.pivot||this.v.zapfx, bass=this.v.bass;
        const read=(v,j)=>v?.ready&&!v.shed&&!v.slot?.idle?((v.F[v.oL+j]+v.F[v.oR+j])*.5*v.gain||0):0;
        for(let j=0;j<128;j++){
          const u=t+j-start;
          if(u<0){
            const x=read(lead,j)+.55*read(reply,j)+.14*read(bass,j);
            m.lo+=.034*(x-m.lo);m.hi+=m.pole*(x-m.lo-m.hi);
            m.buf[m.pos]=m.hi;m.pos=(m.pos+1)%m.n;
            continue;
          }
          if(!m.ready){
            let top=0, at=0;
            for(let z=0;z<m.n;z+=8){const a=Math.abs(m.buf[(m.pos+z)%m.n])*(.4+.6*z/m.n);if(a>top){top=a;at=z;}}
            m.base=m.pos+Math.max(0,Math.min(m.n-m.span,at-Math.round(.14*m.span)));
            m.amp=Math.min(2,.31/(top+.001))*m.level;m.ready=true;
          }
          for(let tap=0;tap<(m.rev?1:3);tap++){
            const d=u-tap*m.gap;if(d<0||d>=m.span)continue;
            const env=Math.min(1,d/(m.rev?m.span*.8:240),(m.span-d)/320);
            const wet=m.buf[(m.base+(m.rev?m.span-1-d:d))%m.n]*env*m.amp*(tap===0?1:tap===1?.57:.31);
            const pan=tap===1?1-m.pan:m.pan;
            o[3][0][j]+=wet*pan*2;o[3][1][j]+=wet*(1-pan)*2;
          }
        }
      }
    }
    if(k?.ring&&clock>=k.ring.at/1000)this.ring??={...k.ring,t:0,b:new Float32Array(16384)};
    if(this.ring){
      const a=this.ring, d=a.d,b=a.b;
      for(let j=0;j<128;j++){
        const t=a.t++,i=t&16383;
        let x=0;
        if(t<sr*2)for(const v of [this.v.glass,this.v.hush])if(v?.ready&&!v.slot?.idle)x+=((v.F[v.oL+j]+v.F[v.oR+j])*v.gain*.5||0);
        const l=b[(i-d)&16383],r=b[(i-d-371)&16383];
        b[i]=Math.tanh(x*2+(l*.72+r*.28)*a.g);
        o[3][0][j]+=l*.17;o[3][1][j]+=r*.17;
      }
      if(a.t>sr*5)this.ring=null;
    }
    if(k?.vo){
      const beat=60/k.bpm;
      for(let j=0;j<128;j++){
        const t=(clock+j/sr-k.A.origin/1000)%(beat*8)-beat*.5;
        if(t>=0&&t<1.5){const e=Math.exp(-t*5/k.vg);for(const f of k.vo){
          const x=.038*Math.sin(6.283185*t*f)*Math.min(1,t*110)*e;
          o[3][0][j]+=x;o[3][1][j]+=x;}
        }
      }
    }
    if(k?.brush!=null){
      const step=15/k.bpm,pos=(clock-k.A.origin/1000)/step,n=Math.floor(pos),s=k.brush;
      if(n>=0&&k.holes[n%k.holes.length]==='.'){
        const beat=Math.floor(n/8),pick=(Math.floor(s/Math.pow(5,beat%3))+beat*7+Math.floor(beat/3)*s+Math.round(k.bpm)+Math.round(k.swing*100))%5;
        if(n%8===[2,3,5,6,7][pick])for(let j=0;j<128;j++){
          const t=(pos-n)*step+j/sr;
          const x=.023*(Math.sin(1230*t)+Math.sin(8500*Math.sin(17213*t)))*Math.exp(-t*62);
          o[1][0][j]+=x;o[1][1][j]+=x;
        }
      }
    }
    if(k?.tap!=null){
      const step=15/k.bpm, pos=(clock-k.A.origin/1000)/step;
      const n=Math.floor(pos),s=k.tap;
      if(n>=0&&k.gaps[n%k.gaps.length]==="."&&n%4&&(s*37+n*13+Math.floor(n/4)*s+Math.floor(s/19)*n*n+Math.round(k.swing*100)+k.bpm)%19<5){
        for(let j=0;j<128;j++){
          const t=(pos-n)*step+j/sr;
          const x=.038*Math.sin(6.283*t*(104+58*Math.exp(-t*90)))*Math.exp(-t*82);
          o[3][0][j]+=x;o[3][1][j]+=x;
        }
      }
    }
    if(k?.arc!=null){
      const bar=(clock-k.A.origin/1000)*k.bpm/240;
      if(bar>=0){
        const n=Math.floor(bar),u=bar-n, span=k.bpm>131?.34:.51;
        const t=Math.min(1,Math.max(0,(u-1+span)/span));
        const db=k.arc*(n%4===3?1.45:n%2?1:.72)*Math.sin(Math.PI*t)**2;
        const g=10**(db/20);
        for(const lane of [o[3],o[4]])for(const side of lane)for(let j=0;j<128;j++)side[j]*=g;
      }
    }
    if(k?.grit>0)for(let i=1;i<5;i++)for(const c of o[i])for(let j=0;j<128;j++)if(c[j]!==0)c[j]=.69*c[j]+.31*Math.tanh(k.grit*c[j])/k.grit;
    { const L = out[0][0], R = out[0][1] || out[0][0];
      if (B) { const t = Date.now(); B.w.compute(0, 128, B.ptrs, B.ptrs + 4 * B.NI); const elapsed = Date.now()-t; h.tw=(h.tw||0)+elapsed; h.busMs=(h.busMs||0)+elapsed; L.set(B.F.subarray(B.oL, B.oL + 128)); if (R !== L) R.set(B.F.subarray(B.oR, B.oR + 128)); }
      else { const kg = +(this.busP?.kg ?? 1); for (let n = 0; n < 128; n++) { L[n] = o[0][0][n] * kg + o[3][0][n]; R[n] = o[0][1][n] * kg + o[3][1][n]; } } }
    const kf = this.kit.p;
    if (kf?.riseSlot != null) this.returning = null;
    else if (kf?.fadeSlot != null && currentTime + (this.kit.skew || 0) >= kf.B.origin / 1000) this.returning = null;
    else if (kf?.fadeSlot != null || this.returning != null) {
      const s = kf?.fadeSlot, clock = currentTime + (this.kit.skew || 0);
      const bar = s == null ? 1 : 240 / kf.bpm;
      const left = s == null ? -1 : kf.B.origin / 1000 - clock;
      if (left < bar - 0.003 || this.returning != null) {
        const L = out[0][0], R = out[0][1];
        const curve = t => {
          if (t >= bar) return 1;
          if (t <= 0) return 0;
          const x = 1 - t / bar, a = 0.62 + (s % 10) * 0.135, b = 1.05 + Math.floor(s / 10) * 0.26;
          return (1 - x ** b) ** a;
        };
        const end = s == null ? Math.min(1, (this.returning ?? 0) + 6400 / sampleRate) : curve(left - 128 / sampleRate);
        const start = this.returning ?? 1, step = (end - start) / 128;
        for (let i = 0; i < 128; i++) { const g = start + i * step; L[i] *= g; if (R && L !== R) R[i] *= g; }
        this.returning = end === 1 ? null : end;
      }
    }
    if (kf?.riseSlot != null || kf?.fadeSlot != null) {
      const intro = kf.riseSlot != null, slot = intro ? kf.riseSlot : (kf.fadeSlot + 37) % 60;
      const elapsed = currentTime + (this.kit.skew || 0) - (intro ? kf.A : kf.B).origin / 1000;
      const span = (2 + slot % 6) * 60 / (intro ? kf.bpm : (kf.riseBpm ?? kf.bpm));
      if (elapsed < span && (intro || elapsed + 128 / sampleRate >= 0)) {
        const tint = Math.floor(slot / 6), knee = .32 + .024 * tint;
        const rise = t => {
          if (t <= 0) return 0;
          if (t >= span) return 1;
          const x = (t / span) ** (.55 + .15 * ((tint * 7) % 10));
          return knee * (1 - Math.max(0, 1 - t / .048) ** 3) + (1 - knee) * x * (2 - x);
        };
        const L = out[0][0], R = out[0][1], a = rise(elapsed), d = (rise(elapsed + 128 / sampleRate) - a) / 128;
        for (let i = 0; i < 128; i++) {
          const g = a + i * d;
          L[i] *= g;
          if (R && L !== R) R[i] *= g;
        }
      }
    }
    const t1 = Date.now(); this.busy = (this.busy || 0) + (t1 - t0); this.nb = (this.nb || 0) + 1; this.w0 ??= t1; this.a0 ??= currentTime;
    if (t1 - this.w0 >= 1000) {
      const bud = this.nb * 128 / sampleRate * 1000, pct = 100 * this.busy / Math.max(1, bud), au = (currentTime - (this.ac0 ?? currentTime)) * 1000, slip = (t1 - this.w0) - au;
      this.ac0 = currentTime; const sh = (this.shedL ??= []);
      const awake = Object.values(this.v).filter((v) => v.ready && !v.shed && v.lastAct != null && v.t - v.lastAct < 4 * sampleRate).length;
      const pick = () => null;
      const G = (globalThis.__coralShed ??= { n: 0 });   // the tab remembers how many it had to rest, so a restarted rack starts there
      if (this.boot === undefined) this.boot = G.n || 0;
      while (this.boot > 0) { const v = pick(); if (!v) break; v.shed = true; sh.push(v); this.boot--; }
      if (this.lean && awake > 2) { const v = pick(); if (v) { v.shed = true; sh.push(v); } }   // savi 11-26 (mrmustard: "more lenient on slower devices"): a touch device keeps two melodic parts awake, bass and drums always
      this.secs = (this.secs || 0) + 1; if (pct > (this.lean ? 75 : 92) || (slip > 150 && this.secs > 4)) { this.calm = 0; if (pct > 150 || (slip > 400 && this.secs > 4) || ++this.hot >= 2) { this.hot = 0; for (let k = pct > 150 ? 3 : 1; k > 0; k--) { const v = pick(); if (!v) break; v.shed = true; sh.push(v); } } }   // savi 11-26: way over budget rests three a second, no 3 s wait
      else { this.hot = 0; if (pct < (this.lean ? 50 : 72) && !(this.lean && awake >= 2) && sh.length && ++this.calm >= 3) { this.calm = 0; const v = sh.pop(); v.shed = false; } }
      G.n = sh.length; G.hot = pct > 90;
      for (let k = sh.length - 1; k >= 0; k--) if (!sh[k].ready) sh.splice(k, 1);
      this.port.postMessage({ type: "load", kitMs:h.kitMs,voiceMs:h.voiceMs,busMs:h.busMs,dsp: h.tw || 0, busy: this.busy, budget: bud, wall: t1 - this.w0, audio: (currentTime - this.a0) * 1000, shed: sh.map((v) => v.key.slice(2)) }); this.busy = 0; this.nb = 0; h.tw = 0; h.kitMs=h.voiceMs=h.busMs=0; this.w0 = t1; this.a0 = currentTime; }
    return true;
  }
}
registerProcessor("${PROC_NAME}", Rack);
'''
for _x, _y in (('    for (const v of this.voices) { try { if (v.mg) v.modStep();',
                '    this.qc = (this.qc || 0) + B;\n    for (const v of this.voices) { try { if (v.mg) v.modStep();'),
               ('this.lastClear = currentTime; this.w.instanceClear(0); return true; }',
                'this.lastClear = currentTime; this.w.instanceClear(0); this.qc = 0; this.qwin = {}; this.qlane = {}; return true; }'),
               ("return { id, m, ui: s.ui, F: this.F, oL:", "return { id, m, ui: s.ui, F: this.F, ib: this.chan(s.in0), oL:")):
    assert _x in rack, 'host shape changed (faust seq): ' + _x[:50]; rack = rack.replace(_x, _y, 1)
_FSEQ = r"""  // savi 11-26 (mrmustard "the driving of notes and beats must sit in faust"): the Faust clock (studio/inst/seq.py) decides
  // every drum hit on its own sample counter. Here only the score goes in: each window's origin as a sample on that counter,
  // its 16th in samples, its table bank, and each lane's steps (0 rest, velocity, +2 dub throw) through the lane's two inputs.
  fseq(kit) {
    const p = kit.p; if (!p || !kit.hitsT) return;
    let built = 0;
    const sr = sampleRate, qc = this.qc || 0, T0 = currentTime + (kit.skew || 0), F = this.F, W2 = [p.A, p.B];
    const qw = this.qwin ??= {}, ql = this.qlane ??= {};
    const L = Math.max(1, Math.round(sr * 15 / (+p.bpm || 128))), banks = {};
    const wk = (W) => W ? W.origin + "|" + W.bars : null, kA = wk(p.A), kB = wk(p.B);
    for (const k in qw) if (k !== kA && k !== kB) delete qw[k];
    for (const W of W2) { const k = wk(W); if (!k) continue; const o = Math.round(qc + (W.origin / 1000 - T0) * sr);
      if (!qw[k]) { const used = Object.values(qw).map((x) => x.bank); qw[k] = { bank: used.includes(0) ? 4096 : 0, org: o, n: Math.min(4096, Math.max(16, (W.bars || 32) * 16)), dirty: true }; }
      else if (Math.abs(qw[k].org - o) > sr * 0.003) qw[k].org = o; }   // the room clock moved: follow it past 3 ms, never chase a sample
    const put = (V, id) => { const U = V.ui, set = (n, v) => { if (U[n] != null) F[U[n] >> 2] = v; };
      const wA = qw[kA], wB = kB && qw[kB] ? qw[kB] : wA;
      for (const [x, w] of [["a", wA], ["b", wB]]) { if (!w) continue; { const r = ql[id]?.ring?.[w.bank], stamp=w.org+(this.tide||this.host?.tide||0), memo=(V.bankMemo??={})[x]??=( {} ); if(memo.window===w && memo.r===r && memo.org===stamp && memo.L===L)continue; memo.window=w; memo.r=r; memo.org=stamp; memo.L=L; for (let c = 0; c < 6; c++) set("q_r" + x + c, r ? r[c] : 0); } /* the Euclid ring dials: Faust works out its hits */ const org=w.org+(this.tide||this.host?.tide||0), h = Math.floor(org / 65536); set("q_" + x + "h", h); set("q_" + x + "l", org - h * 65536); set("q_" + x + "L", L); set("q_" + x + "k", w.bank); set("q_" + x + "n", w.n); } };
    for (const id in kit.v) { const V = kit.v[id]; if (!V || V.ib == null) continue;
      put(V, id);
      const fx = (kit.hitsT[id] && kit.hitsT[id].fx) || {}, kick = /kick/.test(id), stepS = L / sr;
      const nu = Math.max(-0.04, Math.min(0.04, (fx.nu || 0) / 1000)), nuK = kick ? Math.max(-0.004, Math.min(0.004, nu)) : nu;
      const sw = kick ? 0 : (p.push ?? fx.sw ?? (+p.swing || 0));
      if (V.ui.q_nu != null) F[V.ui.q_nu >> 2] = Math.round((nuK+(kick?0:(p.push||0)*.022))*sr);
      if (V.ui.q_sw != null) F[V.ui.q_sw >> 2] = Math.round(sw * L * 0.5);
      { const U = V.ui, setq = (n, x) => { if (U[n] != null) F[U[n] >> 2] = x; };   // savi 11-27: the hit's dice are Faust's; JS hands only the track's dials
        setq("q_seed", V.qseed ??= (hash(id, 0, 0) * 99991) | 0); setq("q_hv", +fx.hv || 0); setq("q_vd", kick ? (fx.vd ?? 0.22) : +fx.vd || 0); setq("q_p", kick ? 0 : +fx.p || 0); setq("q_pw", kick ? 0 : +fx.pan || 0);
        setq("q_hm", kick ? 0 : Math.round(Math.max(0, +fx.hm || 0) / 1000 * sr));  setq("q_room", +fx.room || 0); setq("q_ga", +fx.ga || 0); }   // the kick never wanders off the sub
      const Q = ql[id] ??= { q: [], seen: {} };
      if (Q.active !== kA && Q.seen[kA] === qw[kA]?.bank) { const t=kit.hitsT[id], x=t?.X||t?.x,h=Array.isArray(x)?x[0]:x; if(h) kit.strike(V,{...h,v:1}); Q.active=kA; }
      for (const W of W2) { const k = wk(W); if (!k || !qw[k] || Q.seen[k] === qw[k].bank || built++) continue; Q.seen[k] = qw[k].bank;
        const bars = (W.tracks && W.tracks[id]) || [], bank = qw[k].bank, T = kit.hitsT[id] || {};
        const hm = (Q.hm ??= {})[bank] = new Uint8Array(qw[k].n), rg = W.rings && W.rings[id], tb = bars.map((x) => x ? x.split(" ") : null);
        for (let s = 0; s < hm.length; s++) { let v = 0; const toks = tb[Math.floor(s / 16)];
          if (toks) { const n = toks.length, j = s % 16, st = Math.floor(j * n / 16);
            if (toks[st] === "_") v = -1;   // a held step: the Faust ring stays quiet here
            else if (j === Math.round(st * 16 / n)) { const tok = toks[st], tk = TOK[tok];
              if (tk && !(tok === "g" && hash(id, W.origin, s) >= (fx.gp ?? 0.55))) { const hs = T[tk] || T.x || T.X, h = Array.isArray(hs) ? hs[0] : hs;
                if (h) { v = Math.min(1, Math.max(0.05, h.v ?? (h.ghost ? 0.45 : 0.85))); if(id==="snare"&&tok==="o"){
                  if(toks[st+1]==="o"&&toks[st+2]==="X")v*=.81;
                  else if(toks[st-1]==="o"&&toks[st+1]==="X")v*=.93;
                }
                if(tok==="x"&&toks[st-2]==="X"&&toks[st-1]==="."){
                  if(id==="wood")v*=.84;
                  if(id==="bongo")v*=.89;
                  if(id==="congahi")v*=.94;
                }
                if (tok === "D" || tok === "d") v += 2; } } } }
          Q.q.push(bank + s, v); if (v > 0 || (v === 0 && rg && rg.ek > 0)) hm[s] = 1; }
        (Q.ring ??= {})[bank] = rg && rg.ek > 0 ? [rg.ek, rg.en, rg.er, Math.round(rg.keep * 1000), Math.round(rg.v * 1000), Math.round(rg.vh * 1000)] : null;
        if (W === p.A || !V.qset) { Q.active=kA; const hs = T.X || T.x, h = Array.isArray(hs) ? hs[0] : hs;   // the lane's sound: its main take, set once, then Faust plays it
          if (h) { kit.strike(V, { ...h, v: 1 }); V.qset = true; if (V.ui.q_gen != null) F[V.ui.q_gen >> 2] = V.qg2 = (V.qg2 || 0) + 1; } }   // a new sound: the lane records afresh
        V.play = null; V.cap = null; V.live = 1e15; V.vk = 1; }
      { let near = Q.q.length > 0; const tk = [].concat((kit.hitsT[id] || {}).X || (kit.hitsT[id] || {}).x || [])[0], tp = (tk && tk.p) || {}, T60 = 6.9, dry = (tk && tk.m) === "snare" ? Math.min(T60 * 0.55 * (+tp.d || 0.15), +tp.gt > 0 ? +tp.gt + T60 * (+tp.gr || 0.014) : 9) : (tk && tk.m) === "hat" ? T60 * (+tp.d || 0.05) * (+tp.air > 0 ? 2.5 : 1) : 9, ring = Math.min(0.9, Math.max(0.1, Math.min(1.25 * (+(tk && tk.len) || 0.72), dry) + 0.05)), back = Math.ceil(ring * sr / L) + 1;   // a drum sleeps once its own take is 60 dB down: from its decay knobs where the model is known (snare, hat), else its measured length
        for (const W of W2) { const k = wk(W), w = k && qw[k], hm = w && Q.hm && Q.hm[w.bank]; if (!hm || near) continue;
          const k0 = Math.floor((qc - w.org) / L); for (let j = k0 - back; j <= k0 + 2 && !near; j++) if (j >= 0 && hm[j % w.n]) near = true; }
        if (V.ui.on != null && near !== V.on) { F[V.ui.on >> 2] = near ? 1 : 0; V.on = near; } }
      const a = V.ib, b = V.ib + 128; let i = 0;
      for (; i < 128 && Q.q.length; i++) { F[a + i] = Q.q.shift(); F[b + i] = Q.q.shift(); }
      for (; i < 128; i++) { F[a + i] = -1; F[b + i] = 0; }
    }
  }
"""
_x = '  seg(from, count) {\n'; assert _x in rack; rack = rack.replace(_x, _FSEQ + _x, 1)
_x = 'oR: this.chan(this.NI + s.out0 + 1), g: 0'; assert _x in rack
rack = rack.replace(_x, 'oR: this.chan(this.NI + s.out0 + 1), oRL: s.nout === 4 ? this.chan(this.NI + s.out0 + 2) : null, oRR: s.nout === 4 ? this.chan(this.NI + s.out0 + 3) : null, g: 0', 1)
for _x, _y in (('const Q = ql[id] ??= { q: [], seen: {} };', 'const Q = ql[id] ??= { q: [], qi: 0, seen: {} };'),
               ('for (; i < 128 && Q.q.length; i++) { F[a + i] = Q.q.shift(); F[b + i] = Q.q.shift(); }',
                'for (; i < 128 && Q.qi < Q.q.length; i++) { F[a + i] = Q.q[Q.qi++]; F[b + i] = Q.q[Q.qi++]; } if (Q.qi >= Q.q.length) { Q.q.length = 0; Q.qi = 0; }'),
               ('let near = Q.q.length > 0;', 'let near = Q.qi < Q.q.length;'),
               ('    const qw = this.qwin ??= {}, ql = this.qlane ??= {};', '    const qw = this.qwin ??= {}, ql = this.qlane ??= {}; this.kitRef = kit;'),
               ('this.w.instanceClear(0); this.qc = 0; this.qwin = {}; this.qlane = {}; return true; }', 'this.w.instanceClear(0); this.qc = 0; this.qwin = {}; this.qlane = {}; this.qgen = (this.qgen || 0) + 1; return true; }'),
               ('    if (old) { old.owner = this; old.w.instanceClear && old.w.instanceClear(0);', '    if (old) { old.owner = this; old.w.instanceClear && old.w.instanceClear(0); old.qc = 0; old.qgen = (old.qgen || 0) + 1;')):
    assert _x in rack, 'host shape (notes): ' + _x[:50]; rack = rack.replace(_x, _y, 1)

_a = kproc.index('    const T0 = currentTime + this.skew, dt = B / sampleRate'); _b = kproc.index('    if (this.host) this.host.block(this, O, B);', _a)
kproc = kproc[:_a] + kproc[_b:]
_QF = r"""  // savi 11-26 (mrmustard "the driving of notes ... must sit in faust"): the part's notes are decided by the Faust clock
  // (studio/inst/seq.py qmelK). Here the score goes in through the first input pair; the wake gate stays (knob glides are Faust sliders).
  qfill() {
    const H = this.host, F = this.F, b = this.ib, B = 128, sr = sampleRate, S = this.slot, kit = H.kitRef, U = this.sub.ui;
    const qc = S ? (S.qc || 0) : (H.qc || 0), gen = S ? (S.qgen || 0) : (H.qgen || 0);
    if (!kit || !kit.p) { F.fill(-1, b, b + B); F.fill(0, b + B, b + 2 * B); if (U.on != null) F[U.on >> 2] = 0; return; }   // no room clock yet: wait, never guess the origin
    if (this.qg !== gen) { this.qg = gen; this.qw = {}; this.qq = []; this.qi = 0; }
    const T0 = currentTime + ((kit && kit.skew) || 0), L = Math.max(1, Math.round(sr * 60 / ((this.bpm || 128) * (+(this.p || {}).grid || 4))));   // savi 12-06 (grouch.yml: a triplet run of six against the 4/4): grid = steps per beat, 4 sixteenths, 6 sixteenth-triplets
    const qw = this.qw ??= {}, Q = this.qq ??= []; this.qi ??= 0;
    const p = this.p || {}; if(this.lastPattern!==p.pattern || this.lastOrigin!==p.origin || this.lastTempo!==this.bpm || this.lastPlaying!==this.playing || !this.scoreKey){ this.lastPattern=p.pattern; this.lastOrigin=p.origin; this.lastTempo=this.bpm; this.lastPlaying=this.playing; this.scoreKey = (+p.origin || 0) + "|" + p.pattern + "|" + this.bpm + "|" + (this.playing ? 1 : 0); } const key=this.scoreKey;
    const orgOf = (n) => { let o = Math.round(qc + ((+p.origin || 0) / 1000 - T0) * sr); const lp = n * L; if (o < qc - lp) o += Math.floor((qc - o) / lp) * lp - lp; return o; };   // a loop that began long ago: the same phase, one loop back, so the clock's numbers stay small
    if (!qw[key]) { const ws = Object.values(qw).sort((x, y) => x.at - y.at), last = ws[ws.length - 1], bank = last && last.bank === 0 ? 8192 : 0;
      for (const k in qw) if (qw[k].bank === bank) delete qw[k];
      const st = this.steps || [], n = Math.max(1, Math.min(4096, st.length)), hm = new Uint8Array(n);
      for (let s = 0; s < n; s++) { let v0 = 0, v1 = 0; const x = this.playing ? st[s] : null;
        if (x) { if (x.hold) v0 = -1; else if (!x.rest && x.notes && x.notes.length) { v0 = x.notes[0] + 256 * ((x.accent ? 1 : 0) + (x.slide ? 2 : 0) + (x.soft ? 4 : 0)); v1 = x.notes[1] || 0; hm[s] = 1; } }
        if (p.id === "bloom" && S && v0 > 0) {
          for (let j=s+1; j<n && st[j]?.hold; j++) { v0+=2048; hm[j]=1; }
        }
        if (p.id === "bloom" && S && v0 === -1) v0=0;
        if (p.id === "acid" && S && v0 > 0) {
          for (let j = s + 1; j < n && j <= s + 5 && st[j]?.hold; j++) v0 += 2048;
        }
        if (p.id === "acid" && S && v0 === -1) v0 = 0;
        Q.push(bank + 2 * s, v0, bank + 2 * s + 1, v1); }
      qw[key] = { bank, org: orgOf(n), n, hm, at: this.qn = (this.qn || 0) + 1 }; }
    else { const o = orgOf(qw[key].n); if (Math.abs(o - qw[key].org) > sr * 0.003) qw[key].org = o; }   // follow the room clock past 3 ms
    const ws = this.sortedVoice===qw[key] ? this.sortedBanks : (this.sortedBanks=Object.values(qw).sort((x,y)=>x.at-y.at)), wA = ws[0], wB = ws[1] || ws[0]; this.sortedVoice=qw[key];
    const set = (nm, v) => { if (U[nm] != null) F[U[nm] >> 2] = v; };
    for (const [x, w] of [["a", wA], ["b", wB]]) { if (!w) continue; const org=w.org+(this.tide||this.host?.tide||0), h = Math.floor(org / 65536); set("q_" + x + "h", h); set("q_" + x + "l", org - h * 65536); set("q_" + x + "L", L); set("q_" + x + "k", w.bank / 2); set("q_" + x + "n", w.n); }
    set("q_gg", +p.ghost_gain || 0.2);
    set("q_sw", Math.round((this.sw || 0) * L * 0.5));
    let i = 0; for (; i < B && this.qi < Q.length; i++) { F[b + i] = Q[this.qi++]; F[b + B + i] = Q[this.qi++]; }
    if (this.qi >= Q.length) { Q.length = 0; this.qi = 0; } const wrote = i > 0;
    for (; i < B; i++) { F[b + i] = -1; F[b + B + i] = 0; }
    for (let c = 2; c < 2 * this.K; c++) F.fill(0, b + c * B, b + c * B + B);
    let near = Q.length > 0 || wrote; const back = Math.ceil(1.6 * sr / L), ahead = Math.ceil(0.4 * sr / L) + 1;   // a part's release tail: 1.6 s after its last note it sleeps
    for (const w of [wA, wB]) { if (!w || near || (w===wA && wA!==wB && qc>wB.org+back*L)) continue; const k0 = Math.floor((qc - w.org) / L); for (let j = k0 - back; j <= k0 + ahead && !near; j++) if (j >= 0 && w.hm[j % w.n]) near = true; }
    if (S) S.idle = this.shed || !near;
    if (U.on != null) F[U.on >> 2] = !this.shed && near ? 1 : 0;
    this.lastAct = near ? this.t : this.lastAct;
    const W = this.cvw ??= [];   // savi 11-27: a knob's target goes to its Faust slider once when it changes; Faust glides it (no JS ramp)
    for (let j = 0; j < this.cv.length; j++) { const z = this.cvTarget[j]; if (W[j] !== z) { const o = U["c_" + this.curved[j]]; if (o != null && isFinite(z)) F[o >> 2] = z; W[j] = z; this.cv[j] = z; } }
  }
"""
for _x, _y in (('  fill() {\n    if (!this.ready || !this.host.w) return;\n', _QF + '  fill() {\n    if (!this.ready || !this.host.w) return;\n    if (this.sub) return this.qfill();\n'),
               ('    if (S.idle) { if (!S.rest) { S.rest = true; S.F.fill(0, S.oL, S.oL + 128); S.F.fill(0, S.oR, S.oR + 128); if (S.w.instanceClear) S.w.instanceClear(0); } return; }',
                '    if (S.idle) { if (!S.rest) { S.rest = true; S.F.fill(0, S.oL, S.oL + 128); S.F.fill(0, S.oR, S.oR + 128); } return; }   // resting keeps its score: the Faust clock just pauses with it'),
               ('S.rest = false; const t = Date.now(); S.w.compute(0, 128, S.ptrs, S.ptrs + 4 * S.NI);', 'S.rest = false; const t = Date.now(); S.w.compute(0, 128, S.ptrs, S.ptrs + 4 * S.NI); S.qc = (S.qc || 0) + 128;'),
               ('S.lastClear = currentTime; S.w.instanceClear(0); return true; }', 'S.lastClear = currentTime; S.w.instanceClear(0); S.qc = 0; S.qgen = (S.qgen || 0) + 1; return true; }')):
    assert _x in vproc + rack, 'voice shape (notes): ' + _x[:50]
    if _x in vproc: vproc = vproc.replace(_x, _y, 1)
    else: rack = rack.replace(_x, _y, 1)

phase = re.search(r'  const phaseOf = .*\n', pre).group(0)
setup = r'''
const FMPROBE = { fm: "@@FASTMATH@@", pb: "@@FMPROBE@@" };
// mrmustard 11-28 "any math that does the same thing and is cheaper": times 20k sin calls through Math and through the rack's
// wasm math (studio/fastmath) on this browser, once; the worklet links the faster (V8 ~3x per call, JavaScriptCore keeps Math)
function fmProbe() {
  if (globalThis.__coralFMProbe) return globalThis.__coralFMProbe;
  let r = { on: false };
  try {
    const u8 = (s) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
    const E = new WebAssembly.Instance(new WebAssembly.Module(u8(FMPROBE.fm)), { env: { pow: Math.pow, sin: Math.sin, cos: Math.cos, log: Math.log, tan: Math.tan } }).exports;
    const pm = new WebAssembly.Module(u8(FMPROBE.pb)), a = new WebAssembly.Instance(pm, { env: { _sinf: Math.sin } }).exports, b = new WebAssembly.Instance(pm, { env: { _sinf: E._sinf } }).exports;
    const tm = (x) => { const t = performance.now(); x.run(20000); return performance.now() - t; };
    tm(a); tm(b); tm(a); tm(b); const ja = tm(a) + tm(a), wb = tm(b) + tm(b);
    r = { on: wb < ja * 0.9, js: +ja.toFixed(3), wasm: +wb.toFixed(3) };
  } catch (e) { r = { on: false, err: String(e) }; }
  return (globalThis.__coralFMProbe = r);
}
const b64 = (s) => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; };
const RMOD = {};   // the ONE compiled module, shared by every rack in this tab
export function setup({ ctx, out, roomNow, params, paused }) {
  console.warn("[rack] build " + PROC_NAME);
  const st = { state: "loading", kit: { state: "loading", rms: 0, hits: 0 }, parts: {}, err: null }, holds = {};
  // mrmustard 11-25 "we dont hear the new music yet": a rebuilt rack keeps its tab's AudioContext, so the worklet is keyed by its own hash: new code registers fresh, no reload
  const mods = (ctx.__coralRacks ??= {}); mods[PROC_NAME] ??= ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([PROC], { type: "application/javascript" })));
  // mrmustard 11-25 "we must fix our setup so we stop hearing old racks and music": every rack registers its shutdown here,
  // and a new one shuts all older ones in this tab before it starts, so only the newest rack ever plays or holds memory
  const live = (ctx.__coralLive ??= new Set());
  let olds = [...live]; const handOver = () => { if (!olds) return; for (const kill of olds) { try { kill(); } catch (e) {} live.delete(kill); } olds = null; };
  const retire = setInterval(() => { if (!olds) return clearInterval(retire); if (node && st.state === "running") { clearInterval(retire); handOver(); } }, 12000);
  const fade = ctx.createGain(); fade.gain.value = 0; fade.connect(out);
''' + phase + r'''  let node = null, gone = false, have = {}, last = null, retries = {}, retryAt = null;
  const skew = () => roomNow() / 1000 - ctx.currentTime;
  const dubSet = (p) => { const d = p?.dub || {}; node?.port.postMessage({ type: "bus", tail: p?.tail ?? 0, air: Math.max(-1, Math.min(1, +(p?.air ?? 0))), fb: Math.min(0.95, d.fb ?? 0.45), warp: Math.max(0, Math.min(1, +(d.warp ?? 0))), dt: Math.min(1.9, (d.time ?? 3) * 15 / (+p?.bpm || 128)) }); };
  const sendKit = (k, pz) => { if (!node || !k) return; node.port.postMessage({ unit: "kit", type: "params", skew: skew(), params: pz ? null : k, hits: k.hits || {} }); dubSet(k); node.port.postMessage({ type: "bus", kg: +(k.gain ?? 1) }); };
  const voiceParams = (p, pz) => { const q = { ...p, playing: p.playing !== false && !pz }; if (p.id !== "acid" && p.id !== "bloom") delete q.id; delete q.gain; return q; };
  const sync = (parts, pz) => {
    last = [parts, pz];
    if (!node) return;
    const seen = new Set(), want = new Map((parts ?? []).filter((p) => VOICES[p.voice]).map((p) => [p.id, p.voice]));
    for (const id of Object.keys(have)) if (want.get(id) !== have[id].voice) { node.port.postMessage({ type: "drop", id }); delete have[id]; if (!want.has(id)) delete st.parts[id]; }
    for (const p of parts ?? []) {
      const spec = VOICES[p.voice]; if (!spec) { st.parts[p.id] = { state: "unknown voice " + p.voice }; continue; }
      seen.add(p.id); const h = have[p.id];
      if (!h || h.voice !== p.voice) {
        have[p.id] = { voice: p.voice, origin: p.origin, bpm: p.bpm, pattern: p.pattern, gain: p.gain };
        node.port.postMessage({ type: "load", id: p.id, voice: p.voice, fallback: p.fallback, gain: p.gain ?? 1, verb: spec.verb ?? 0, lanes: spec.lanes, curved: spec.curved, zones: spec.zones, init: spec.init, params: voiceParams(p, pz), phase: phaseOf(p) });
        continue;
      }
      const re = p.origin !== h.origin || p.bpm !== h.bpm || p.pattern !== h.pattern;
      Object.assign(h, { origin: p.origin, bpm: p.bpm, pattern: p.pattern });
      node.port.postMessage({ type: "params", id: p.id, params: voiceParams(p, pz), phase: re ? phaseOf(p) : null });
      if (p.gain !== h.gain) { h.gain = p.gain; node.port.postMessage({ type: "gain", id: p.id, gain: p.gain ?? 1 }); }
    }
    for (const id of Object.keys(have)) if (!seen.has(id)) { node.port.postMessage({ type: "drop", id }); delete have[id]; delete st.parts[id]; }
  };
  let memRetry = null;
  let heard = Date.now(), hitsAt = Date.now(), lastHits = -1, loudAt = Date.now(), restarts = 0, restartAt = 0, loadAt = Date.now(), outAt = Date.now(), pend = false;
  // mrmustard 11-25 "musics dead": the rack can report loud while nothing reaches the speakers, or hang loading with no node: an ear on the rack's own output catches both
  const ear = ctx.createAnalyser(); ear.fftSize = 2048; fade.connect(ear); const earBuf = new Float32Array(2048);
  const start = () => { pend = true; return start0().finally(() => { pend = false; }); };
  const start0 = () => Promise.all([mods[PROC_NAME], RMOD.m ??= WebAssembly.compile(b64(RACK.wasm)).catch(() => null),
    RMOD.s ??= Promise.all(Object.entries(RACK.slotWasm || {}).map(([h, b]) => WebAssembly.compile(b64(b)).then((m) => [h, m]))).then((a) => Object.fromEntries(a)).catch(() => null)]).then(([, module, smods]) => {
    if (gone || node) return;
    heard = hitsAt = loudAt = outAt = Date.now(); lastHits = -1;
    node = new AudioWorkletNode(ctx, PROC_NAME, { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2] });
    node.port.postMessage({ type: "lean", on: !!(globalThis.matchMedia?.("(pointer: coarse)").matches || (globalThis.navigator?.hardwareConcurrency ?? 8) <= 4) });
    node.onprocessorerror = () => { st.state = "error"; st.err = "processorerror"; };
    node.connect(fade);
    node.port.postMessage({ type: "bus", kg: +(params.kit?.gain ?? 1) }); dubSet(params.kit);
    node.port.onmessage = ({ data: d }) => {
      if (d.unit === "kit") {
        if (d.type === "ready") { st.kit.state = "running"; sendKit(params.kit, paused); }
        else if (d.type === "level") { if (d.rms > 1e-4) { handOver(); loudAt = Date.now(); } Object.assign(st.kit, { rms: Math.round(d.rms * 1e4) / 1e4, hits: d.hits, on: d.on, snare: d.snare, lanes: d.lanes ? Object.fromEntries(Object.entries(d.lanes).map(([k, v]) => [k, Math.round(v * 1e5) / 1e5])) : undefined }); heard = Date.now(); if (d.hits !== lastHits) { lastHits = d.hits; hitsAt = heard; } if (d.rms > 1e-4) loudAt = heard; }
        else if (d.type === "error") { st.kit.err = d.err; console.warn("[rack] kit:", d.err); }
        return;
      }
      if (d.type === "load") { const pct = Math.round(100 * d.busy / Math.max(1, d.budget)), lag = Math.round(d.wall - d.audio); st.load = { pct, lag, dsp: Math.round(100 * (d.dsp || 0) / Math.max(1, d.budget)), shed: d.shed || [] }; if ((d.shed || []).join() !== (st.shedWas || "")) { st.shedWas = (d.shed || []).join(); console.warn("[rack] resting to keep up:", st.shedWas || "none"); } if (lag > 40 || pct > 80) console.warn("[rack] audio behind:", lag, "ms late, load", pct + "%", "kit/voices/bus/other %", [d.kitMs,d.voiceMs,d.busMs,d.busy-d.dsp].map(x=>Math.round(100*(x||0)/d.budget)).join("/")); return; }
      if (d.type === "module") { st.wasm = d; if (d.err) { st.state = "error"; st.err = "module: " + d.err; console.warn("[rack] module:", d.err); if (/memory/i.test(d.err)) { if (!memRetry && memFails < 6) { memFails++; memRetry = setTimeout(() => { memRetry = null; restartAt = 0; restart("out of memory: the older rack keeps playing, retrying"); }, Math.min(120000, 3000 * 2 ** Math.min(6, memFails - 1))); } } } return; }
      if (d.type === "ready") { st.parts[d.id] = { ...(st.parts[d.id] || {}), state: "running" }; }
      else if (d.type === "level") { /* savi 11-25: the meter holds its loudest 170 ms window over 2 s, so a short-note part between hits no longer reads silent */ const hl = (holds[d.id] ??= []), nowT = Date.now(); hl.push([nowT, d.rms]); while (hl.length && nowT - hl[0][0] > 2000) hl.shift(); st.parts[d.id] = { ...(st.parts[d.id] || {}), rms: Math.round(Math.max(...hl.map((x) => x[1])) * 1e4) / 1e4 }; if (d.rms > 1e-4) loudAt = Date.now(); }
      else if (d.type === "error") {
        if (d.soft) { st.parts[d.id] = { ...(st.parts[d.id] || {}), cleared: (st.parts[d.id]?.cleared ?? 0) + 1 }; console.warn("[rack] part " + d.id + ":", d.err); return; }
        st.parts[d.id] = { state: "error", err: d.err }; console.warn("[rack] part " + d.id + ":", d.err);
        // a load that failed (a freed rack's memory is collected a moment later): try again in 4 s, up to 6 times
        if ((retries[d.id] = (retries[d.id] ?? 0) + 1) <= 6) { delete have[d.id]; if (!retryAt) retryAt = setTimeout(() => { retryAt = null; if (!gone && last) sync(...last); }, 4000); }
      }
    };
    st.state = "running"; fade.gain.setTargetAtTime(1, ctx.currentTime, 0.12);
    const sb = () => Object.fromEntries(Object.entries(RACK.slotWasm || {}).map(([h, b]) => [h, b64(b)])), sx = { slotLayout: RACK.slots || {} };
    let sent = false; if (module) try { node.port.postMessage({ type: "module", fm: fmProbe().on, module, layout: RACK.layout, key: RACK.hash, ...sx, ...(smods ? { slots: smods } : { slotBytes: sb() }) }); sent = true; } catch (e) {}
    if (!sent) node.port.postMessage({ type: "module", fm: fmProbe().on, bytes: b64(RACK.wasm), layout: RACK.layout, key: RACK.hash, ...sx, slotBytes: sb() });
    node.port.postMessage({ unit: "kit", type: "synths", synths: {}, skew: skew() });
    sync([params.bass, ...(params.parts ?? [])].filter(Boolean), paused);
  }).catch((e) => { st.state = "error"; st.err = String(e?.message ?? e); console.warn("[rack] load failed:", st.err); });
  // mrmustard 11-25 "do your own resets instead of asking for page reloads, make it automatic if things die": the WATCHDOG.
  // every 2 s on every tab: a suspended AudioContext is resumed; a rack that errored, stopped reporting (8 s), stopped
  // hitting drums it has (20 s) or went fully silent while it should play (20 s) tears its worklet down and starts a fresh
  // one on the same compiled module, at most once per 15 s; restarts and the last reason show in the readout
  const restart = (why) => {
    const now = Date.now(); if (gone || slept || now - restartAt < 8000) return; restartAt = now; restarts++; st.restarts = restarts; st.restartWhy = why;
    console.warn("[rack] watchdog restart:", why);
    clearTimeout(retryAt); retryAt = null; retries = {};
    if (node) { try { node.port.postMessage({ unit: "kit", type: "stop" }); node.port.postMessage({ type: "dispose" }); node.port.onmessage = null; node.disconnect(); } catch (e) {} }
    loadAt = now; if (/stuck/.test(why)) { RMOD.m = null; RMOD.s = null; }
    node = null; have = {}; st.parts = {}; st.state = "loading"; st.err = null; st.kit = { state: "loading", rms: 0, hits: 0 };
    start();
  };
  let slept = false, memFails = 0;
  const sleepers = (live.sleepers ??= new Set());
  const wake = (why) => { if (gone || !slept) return null; sleepers.delete(wake); slept = false; live.add(yieldRack); olds = null; restartAt = 0; restart(why); return () => !!node && st.state === "running" && Date.now() - loadAt > 300; };
  const yieldRack = () => { if (gone || slept) return; slept = true; sleepers.add(wake); live.delete(yieldRack); fade.gain.setTargetAtTime(0, ctx.currentTime, 0.009); setTimeout(() => { if (!slept || !node) return; try { node.port.postMessage({ unit: "kit", type: "stop" }); node.port.postMessage({ type: "dispose" }); node.port.onmessage = null; node.disconnect(); } catch (e) {} node = null; have = {}; st.parts = {}; st.state = "asleep"; }, 48); };
  const dog = setInterval(() => {
    if (gone) return;
    if (slept) { if (live.size === 0) wake("woke: no other rack playing"); return; }
    if (ctx.state === "suspended") { ctx.resume?.().catch(() => {}); return; }
    if (ctx.state !== "running" || paused) return;
    const now = Date.now(), drums = Object.values(params.kit?.A?.tracks ?? {}).some((v) => /[A-Za-z1-9]/.test(Array.isArray(v) ? v.join("") : String(v ?? ""))), any = drums || [params.bass, ...(params.parts ?? [])].some((p) => p && p.playing !== false);
    if (st.state === "error") { if (/memory/i.test(st.err || "")) return; return restart("error: " + st.err); }
    if (!node) { if (now - loadAt > (pend ? 120000 : 10000)) restart("stuck loading " + Math.round((now - loadAt) / 1000) + " s"); return; }
    ear.getFloatTimeDomainData(earBuf); let e2 = 0; for (let i = 0; i < earBuf.length; i += 4) e2 += earBuf[i] * earBuf[i]; st.out = Math.sqrt(e2 / 512); if (st.out > 1e-4) outAt = now;
    if (any && now - outAt > 6000 && now - loudAt > 6000 && (now - hitsAt < 4000 || now - outAt > 40000)) return restart("output silent " + Math.round((now - outAt) / 1000) + " s");
    if (now - heard > 8000) return restart("no reports for " + Math.round((now - heard) / 1000) + " s");
    if (drums && now - hitsAt > 40000 && now - outAt > 4000) return restart("drums stopped");
    if (any && now - loudAt > 8000 && now - outAt > 4000 && (now - hitsAt < 4000 || now - loudAt > 40000)) return restart("silent while playing");
  }, 2000);
  start();
  const tick = setInterval(() => node?.port.postMessage({ unit: "kit", type: "skew", skew: skew() }), 5000);
  const api = {
    update(p, pz) { params = p; paused = pz; sendKit(p.kit, pz); sync([p.bass, ...(p.parts ?? [])].filter(Boolean), pz); },
    dispose() { live.delete(yieldRack); live.delete(this.dispose); sleepers.delete(wake); if (gone) return; gone = true; clearInterval(retire); clearTimeout(retryAt); clearInterval(tick); clearInterval(dog);
      const sl = live.size === 0 ? [...sleepers].pop() : null, up = sl ? sl("woke: the rack that replaced it left") : null, t0 = Date.now();
      const leave = () => { fade.gain.setTargetAtTime(0, ctx.currentTime, 0.009); setTimeout(() => { node?.port.postMessage({ unit: "kit", type: "stop" }); node?.port.postMessage({ type: "dispose" }); if (node) node.port.onmessage = null; node?.disconnect(); fade.disconnect(); node = null; }, 48); };
      if (!up) return leave(); const w = setInterval(() => { if (up() || Date.now() - t0 > 10000) { clearInterval(w); leave(); } }, 50); },
    readout: () => ({ sr: ctx.sampleRate, fm: globalThis.__coralFMProbe, state: st.state, slept, out: Math.round((st.out ?? 0) * 1e4) / 1e4, kit: { ...st.kit }, parts: Object.fromEntries(Object.entries(st.parts).map(([k, v]) => [k, { ...v }])), err: st.err, audio: ctx.state, wasm: st.wasm ? { instances: st.wasm.instances, mem: st.wasm.mem, parts: st.wasm.parts } : null, restarts, restartWhy: st.restartWhy ?? null, load: st.load ? { ...st.load } : null }),
  };
  api.dispose = api.dispose.bind(api); live.add(yieldRack);
  return api;
}
'''
outjs = ('// THE RACK: one music program. GENERATED by studio/rack.py from scripts/live/kit.program.js + scripts/preview.program.js: do not hand-edit.\n'
         '// lanmower 11-24 "cant it all be one music program, like a eurorack": drums, bass and every synth part as modules in ONE AudioWorklet, one clock.\n'
         + gen.replace(re.search(r'const SYNTHS = .*?;\n', gen).group(0), 'const SYNTHS = {};   // the drums are parts of RACK below\n') + '\nconst RACK = ' + json.dumps(RACKWASM) + ';\nconst VOICES = ' + json.dumps(voices) + ';\nconst TEST = "f1 . f1 .";\nconst PROC_NAME = "coral-rack-c2de7e84ec-wide-mirror-tenths";\nconst PROC = `\n'
         + kproc + vproc + rack + '`;\n' + setup)
outjs = outjs.replace('@@FASTMATH@@', _FM['fastmath']).replace('@@FMPROBE@@', _FM['probe'])
def multirate(s):
    a=s.index('class Host');b=s.index('  slotNew(',a);c=s.index('  kitSub(',b);s=s[:a]+'const span=Math.min(128,Math.ceil(14250*128/sampleRate));\nfunction expand(F,b){for(let j=127;j>0;j--){let p=j*(span/128),i=p|0,x=F[b+i];F[b+j]=i===span-1?x:x+(F[b+i+1]-x)*(p-i);}}\n'+s[a:b].replace('w.init(0, sampleRate)','w.init(0, Math.round(sampleRate*span/128))')+s[b:c].replace('w.init(0, sampleRate)','w.init(0, name==="bus"?sampleRate:Math.round(sampleRate*span/128))')+s[c:]
    s=s.replace('sr = sampleRate, qc','sr = Math.round(sampleRate*span/128), qc').replace('sr = sampleRate, S','sr = Math.round(sampleRate*span/128), S').replace('(this.tide||this.host?.tide||0)','Math.round((this.tide||this.host?.tide||0)*span/128)').replace('i < 128 && Q.qi','i < span && Q.qi').replace('i < B && this.qi','i < span && this.qi').replace('this.qc || 0) + B','this.qc || 0) + span').replace('S.qc || 0) + 128','S.qc || 0) + span').replace('this.w.compute(0, count, this.ptrs, this.ptrs + 4 * this.NI);','this.w.compute(0, span, this.ptrs, this.ptrs + 4 * this.NI);for(let i=0;i<this.NO;i++)expand(this.F,this.chan(this.NI+i));').replace('S.w.compute(0, 128, S.ptrs, S.ptrs + 4 * S.NI);','S.w.compute(0, span, S.ptrs, S.ptrs + 4 * S.NI);expand(S.F,S.oL);expand(S.F,S.oR);')
    s=s.replace('for (; i < 128; i++) { F[a + i]', 'for (; i < span; i++) { F[a + i]').replace('for (; i < B; i++) { F[b + i]', 'for (; i < span; i++) { F[b + i]')
    s=s.replace('    V.vk = vh', "    const ny = sampleRate*span/128;\n    for(const k of ['arlo','arhi','kf','hp','hp2','lo','hi','chi','sll','slh','pl','ph','nhi','lp','chz','fc']){\n      const off=V.ui[k]; if(off==null)continue;\n      const limit=ny*(k==='arlo'?.33:k==='hp'||k==='lo'||k==='pl'||k==='sll'?.27:k==='fc'?.24:.42);\n      V.F[off>>2]=Math.min(limit,V.F[off>>2]);\n    }\n    if(h.m==='rim')for(let j=0;j<5;j++){\n      const off=V.ui['mf'+j]; if(off==null)continue;\n      const high=ny*.4, value=V.F[off>>2];\n      if(value>high)V.F[off>>2]=high+ny*.04*(1-Math.exp((high-value)/(ny*.12)));\n    }\n    V.vk = vh").replace('wide-mirror-tenths','wide-mirror-cane')
    return s
def render_layers(s):
    s=s.replace('const PROC_NAME = "coral-rack-c2de7e84ec-wide-mirror-cane";\n', 'const PROC_NAME = "coral-rack-c2de7e84ec-wide-mirror-reed";\n', 1)
    s=s.replace('    const P = V.play, C = V.play ? null : V.cap, p0 = V.pos || 0;\n', '    const P = V.play, C = V.play ? null : V.cap, p0 = V.pos || 0;\n    if(!P&&!C){\n      const gl=g*(V.gl??1),gr=g*(V.gr??1),room=V.room||0,dw=V.dw||0,rl=V.oRL,rr=V.oRR;\n      let ms=V.ms||0;\n      if(rl==null&&!room&&!dw){\n        for(let i=0;i<count;i++){\n          const l=F[a+i]*gl,r=F[b+i]*gr;ms=ms+l*l+r*r;\n          L[from+i]+=l;R[from+i]+=r;\n        }\n      }else{\n        const A=O[2],B=O[3],D=O[4],E=O[5];\n        for(let i=0;i<count;i++){\n          const j=from+i,l=F[a+i]*gl,r=F[b+i]*gr;ms=ms+l*l+r*r;\n          L[j]+=l;R[j]+=r;\n          if(rl!=null){A[j]+=F[rl+j]*g;B[j]+=F[rr+j]*g;}\n          else if(room){A[j]+=l*room;B[j]+=r*room;}\n          if(dw){D[j]+=l*dw;E[j]+=r*dw;}\n        }\n      }\n      V.ms=ms;\n    }else{\n', 1)
    s=s.replace('      if (V.dw) { O[4][from + i] += l * V.dw; O[5][from + i] += r * V.dw; }\n', '      if (V.dw) { O[4][from + i] += l * V.dw; O[5][from + i] += r * V.dw; }\n    }\n', 1)
    s=s.replace('    for (let i = 0; i < B; i++) { let l = F[oL + i], r = F[oR + i]; if (!(l < 4 && l > -4)) l = 0; if (!(r < 4 && r > -4)) r = 0; l *= this.gain; r *= this.gain; L0[i] += l; R0[i] += r; this.acc += l * l + r * r; const a = Math.abs(l); if (a > this.pk) this.pk = a; }\n', '    for (let i = 0; i < B; i++) { let l = F[oL + i], r = F[oR + i]; if (!(l < 4 && l > -4)) l = 0; if (!(r < 4 && r > -4)) r = 0; l *= this.gain; r *= this.gain; L0[i] += l; R0[i] += r; acc += l * l + r * r; const a = Math.abs(l); if (a > pk) pk = a; } this.acc=acc;this.pk=pk;\n', 1)
    s=s.replace('function expand(F,b){for(let j=127;j>0;j--){let p=j*(span/128),i=p|0,x=F[b+i];F[b+j]=i===span-1?x:x+(F[b+i+1]-x)*(p-i);}}\n', 'const vspan=Math.min(128,Math.ceil(12000*128/sampleRate));\nfunction vexpand(F,b){\n if(vspan===32){let y=F[b+31];for(let i=31;i>=0;i--){const x=F[b+i],d=y-x,k=b+4*i;F[k]=x;F[k+1]=x+d*.25;F[k+2]=x+d*.5;F[k+3]=x+d*.75;y=x;}return;}\n for(let j=127;j>0;j--){let p=j*(vspan/128),i=p|0,x=F[b+i];F[b+j]=i===vspan-1?x:x+(F[b+i+1]-x)*(p-i);}\n}\nfunction expand(F,b){\n  if(span===38){\n    let x,y;\n    x=F[b+37];\n    F[b+127]=x;\n    F[b+126]=x;\n    F[b+125]=x;\n    x=F[b+36];y=F[b+37]-x;\n    F[b+124]=x+y*0.8125;\n    F[b+123]=x+y*0.515625;\n    F[b+122]=x+y*0.21875;\n    x=F[b+35];y=F[b+36]-x;\n    F[b+121]=x+y*0.921875;\n    F[b+120]=x+y*0.625;\n    F[b+119]=x+y*0.328125;\n    F[b+118]=x+y*0.03125;\n    x=F[b+34];y=F[b+35]-x;\n    F[b+117]=x+y*0.734375;\n    F[b+116]=x+y*0.4375;\n    F[b+115]=x+y*0.140625;\n    x=F[b+33];y=F[b+34]-x;\n    F[b+114]=x+y*0.84375;\n    F[b+113]=x+y*0.546875;\n    F[b+112]=x+y*0.25;\n    x=F[b+32];y=F[b+33]-x;\n    F[b+111]=x+y*0.953125;\n    F[b+110]=x+y*0.65625;\n    F[b+109]=x+y*0.359375;\n    F[b+108]=x+y*0.0625;\n    x=F[b+31];y=F[b+32]-x;\n    F[b+107]=x+y*0.765625;\n    F[b+106]=x+y*0.46875;\n    F[b+105]=x+y*0.171875;\n    x=F[b+30];y=F[b+31]-x;\n    F[b+104]=x+y*0.875;\n    F[b+103]=x+y*0.578125;\n    F[b+102]=x+y*0.28125;\n    x=F[b+29];y=F[b+30]-x;\n    F[b+101]=x+y*0.984375;\n    F[b+100]=x+y*0.6875;\n    F[b+99]=x+y*0.390625;\n    F[b+98]=x+y*0.09375;\n    x=F[b+28];y=F[b+29]-x;\n    F[b+97]=x+y*0.796875;\n    F[b+96]=x+y*0.5;\n    F[b+95]=x+y*0.203125;\n    x=F[b+27];y=F[b+28]-x;\n    F[b+94]=x+y*0.90625;\n    F[b+93]=x+y*0.609375;\n    F[b+92]=x+y*0.3125;\n    F[b+91]=x+y*0.015625;\n    x=F[b+26];y=F[b+27]-x;\n    F[b+90]=x+y*0.71875;\n    F[b+89]=x+y*0.421875;\n    F[b+88]=x+y*0.125;\n    x=F[b+25];y=F[b+26]-x;\n    F[b+87]=x+y*0.828125;\n    F[b+86]=x+y*0.53125;\n    F[b+85]=x+y*0.234375;\n    x=F[b+24];y=F[b+25]-x;\n    F[b+84]=x+y*0.9375;\n    F[b+83]=x+y*0.640625;\n    F[b+82]=x+y*0.34375;\n    F[b+81]=x+y*0.046875;\n    x=F[b+23];y=F[b+24]-x;\n    F[b+80]=x+y*0.75;\n    F[b+79]=x+y*0.453125;\n    F[b+78]=x+y*0.15625;\n    x=F[b+22];y=F[b+23]-x;\n    F[b+77]=x+y*0.859375;\n    F[b+76]=x+y*0.5625;\n    F[b+75]=x+y*0.265625;\n    x=F[b+21];y=F[b+22]-x;\n    F[b+74]=x+y*0.96875;\n    F[b+73]=x+y*0.671875;\n    F[b+72]=x+y*0.375;\n    F[b+71]=x+y*0.078125;\n    x=F[b+20];y=F[b+21]-x;\n    F[b+70]=x+y*0.78125;\n    F[b+69]=x+y*0.484375;\n    F[b+68]=x+y*0.1875;\n    x=F[b+19];y=F[b+20]-x;\n    F[b+67]=x+y*0.890625;\n    F[b+66]=x+y*0.59375;\n    F[b+65]=x+y*0.296875;\n    F[b+64]=x+y*0.0;\n    x=F[b+18];y=F[b+19]-x;\n    F[b+63]=x+y*0.703125;\n    F[b+62]=x+y*0.40625;\n    F[b+61]=x+y*0.109375;\n    x=F[b+17];y=F[b+18]-x;\n    F[b+60]=x+y*0.8125;\n    F[b+59]=x+y*0.515625;\n    F[b+58]=x+y*0.21875;\n    x=F[b+16];y=F[b+17]-x;\n    F[b+57]=x+y*0.921875;\n    F[b+56]=x+y*0.625;\n    F[b+55]=x+y*0.328125;\n    F[b+54]=x+y*0.03125;\n    x=F[b+15];y=F[b+16]-x;\n    F[b+53]=x+y*0.734375;\n    F[b+52]=x+y*0.4375;\n    F[b+51]=x+y*0.140625;\n    x=F[b+14];y=F[b+15]-x;\n    F[b+50]=x+y*0.84375;\n    F[b+49]=x+y*0.546875;\n    F[b+48]=x+y*0.25;\n    x=F[b+13];y=F[b+14]-x;\n    F[b+47]=x+y*0.953125;\n    F[b+46]=x+y*0.65625;\n    F[b+45]=x+y*0.359375;\n    F[b+44]=x+y*0.0625;\n    x=F[b+12];y=F[b+13]-x;\n    F[b+43]=x+y*0.765625;\n    F[b+42]=x+y*0.46875;\n    F[b+41]=x+y*0.171875;\n    x=F[b+11];y=F[b+12]-x;\n    F[b+40]=x+y*0.875;\n    F[b+39]=x+y*0.578125;\n    F[b+38]=x+y*0.28125;\n    x=F[b+10];y=F[b+11]-x;\n    F[b+37]=x+y*0.984375;\n    F[b+36]=x+y*0.6875;\n    F[b+35]=x+y*0.390625;\n    F[b+34]=x+y*0.09375;\n    x=F[b+9];y=F[b+10]-x;\n    F[b+33]=x+y*0.796875;\n    F[b+32]=x+y*0.5;\n    F[b+31]=x+y*0.203125;\n    x=F[b+8];y=F[b+9]-x;\n    F[b+30]=x+y*0.90625;\n    F[b+29]=x+y*0.609375;\n    F[b+28]=x+y*0.3125;\n    F[b+27]=x+y*0.015625;\n    x=F[b+7];y=F[b+8]-x;\n    F[b+26]=x+y*0.71875;\n    F[b+25]=x+y*0.421875;\n    F[b+24]=x+y*0.125;\n    x=F[b+6];y=F[b+7]-x;\n    F[b+23]=x+y*0.828125;\n    F[b+22]=x+y*0.53125;\n    F[b+21]=x+y*0.234375;\n    x=F[b+5];y=F[b+6]-x;\n    F[b+20]=x+y*0.9375;\n    F[b+19]=x+y*0.640625;\n    F[b+18]=x+y*0.34375;\n    F[b+17]=x+y*0.046875;\n    x=F[b+4];y=F[b+5]-x;\n    F[b+16]=x+y*0.75;\n    F[b+15]=x+y*0.453125;\n    F[b+14]=x+y*0.15625;\n    x=F[b+3];y=F[b+4]-x;\n    F[b+13]=x+y*0.859375;\n    F[b+12]=x+y*0.5625;\n    F[b+11]=x+y*0.265625;\n    x=F[b+2];y=F[b+3]-x;\n    F[b+10]=x+y*0.96875;\n    F[b+9]=x+y*0.671875;\n    F[b+8]=x+y*0.375;\n    F[b+7]=x+y*0.078125;\n    x=F[b+1];y=F[b+2]-x;\n    F[b+6]=x+y*0.78125;\n    F[b+5]=x+y*0.484375;\n    F[b+4]=x+y*0.1875;\n    x=F[b+0];y=F[b+1]-x;\n    F[b+3]=x+y*0.890625;\n    F[b+2]=x+y*0.59375;\n    F[b+1]=x+y*0.296875;\n    return;\n  }\n  for(let j=127;j>0;j--){let p=j*(span/128),i=p|0,x=F[b+i];F[b+j]=i===span-1?x:x+(F[b+i+1]-x)*(p-i);}\n}\n', 1)
    s=s.replace('    w.init(0, name==="bus"?sampleRate:Math.round(sampleRate*span/128));\n', '    w.init(0, name==="bus"?sampleRate:Math.round(sampleRate*vspan/128));\n', 1)
    s=s.replace('    const wk = (W) => W ? W.origin + "|" + W.bars : null, kA = wk(p.A), kB = wk(p.B);\n', '    if(this.keyOriginA!==p.A.origin||this.keyBarsA!==p.A.bars||this.keyOriginB!==p.B?.origin||this.keyBarsB!==p.B?.bars||!this.keyA){\n      this.keyOriginA=p.A.origin;this.keyBarsA=p.A.bars;this.keyOriginB=p.B?.origin;this.keyBarsB=p.B?.bars;\n      this.keyA=p.A.origin+"|"+p.A.bars;this.keyB=p.B?p.B.origin+"|"+p.B.bars:null;\n    }\n    const kA=this.keyA,kB=this.keyB,wk=W=>W===p.A?kA:kB;\n', 1)
    s=s.replace('      for (; i < span; i++) { F[a + i] = -1; F[b + i] = 0; }\n', '      if(i||Q.blank!==F||Q.ib!==a){F.fill(-1,a+i,a+span);F.fill(0,b+i,b+span);Q.blank=i?null:F;Q.ib=a;}\n', 1)
    s=s.replace('    const H = this.host, F = this.F, b = this.ib, B = 128, sr = Math.round(sampleRate*span/128), S = this.slot, kit = H.kitRef, U = this.sub.ui;\n', '    const H = this.host, F = this.F, b = this.ib, B = 128, sr = Math.round(sampleRate*vspan/128), S = this.slot, kit = H.kitRef, U = this.sub.ui;\n', 1)
    s=s.replace('    if (!kit || !kit.p) { F.fill(-1, b, b + B); F.fill(0, b + B, b + 2 * B); if (U.on != null) F[U.on >> 2] = 0; return; }   // no room clock yet: wait, never guess the origin\n', '    if (!kit || !kit.p) { this.blank=null;F.fill(-1, b, b + B); F.fill(0, b + B, b + 2 * B); if (U.on != null) F[U.on >> 2] = 0; return; }   // no room clock yet: wait, never guess the origin\n', 1)
    s=s.replace('        if (x) { if (x.hold) v0 = -1; else if (!x.rest && x.notes && x.notes.length) { v0 = x.notes[0] + 256 * ((x.accent ? 1 : 0) + (x.slide ? 2 : 0) + (x.soft ? 4 : 0)); v1 = x.notes[1] || 0; hm[s] = 1; } }\n', '        if (x) { if (x.hold) { v0=-1; if(p.shortLayer)hm[s]=1; } else if (!x.rest && x.notes && x.notes.length) { v0 = x.notes[0] + 256 * ((x.accent ? 1 : 0) + (x.slide ? 2 : 0) + (x.soft ? 4 : 0)); v1 = x.notes[1] || 0; hm[s] = 1; } }\n', 1)
    s=s.replace('    for (const [x, w] of [["a", wA], ["b", wB]]) { if (!w) continue; const org=w.org+Math.round((this.tide||this.host?.tide||0)*span/128), h = Math.floor(org / 65536); set("q_" + x + "h", h); set("q_" + x + "l", org - h * 65536); set("q_" + x + "L", L); set("q_" + x + "k", w.bank / 2); set("q_" + x + "n", w.n); }\n', '    const shift=Math.round((this.tide||this.host?.tide||0)*vspan/128);\n    if(this.va!==wA||this.vb!==wB||this.vaOrg!==wA.org+shift||this.vbOrg!==wB.org+shift||this.vLen!==L||this.vMem!==F||this.vUI!==U){\n      this.va=wA;this.vb=wB;this.vaOrg=wA.org+shift;this.vbOrg=wB.org+shift;this.vLen=L;this.vMem=F;this.vUI=U;\n    for (const [x, w] of [["a", wA], ["b", wB]]) { if (!w) continue; const org=w.org+Math.round((this.tide||this.host?.tide||0)*vspan/128), h = Math.floor(org / 65536); set("q_" + x + "h", h); set("q_" + x + "l", org - h * 65536); set("q_" + x + "L", L); set("q_" + x + "k", w.bank / 2); set("q_" + x + "n", w.n); }\n    }\n', 1)
    s=s.replace('    let i = 0; for (; i < span && this.qi < Q.length; i++) { F[b + i] = Q[this.qi++]; F[b + B + i] = Q[this.qi++]; }\n', '    let i = 0; for (; i < vspan && this.qi < Q.length; i++) { F[b + i] = Q[this.qi++]; F[b + B + i] = Q[this.qi++]; }\n', 1)
    s=s.replace("    for (; i < span; i++) { F[b + i] = -1; F[b + B + i] = 0; }\n    for (let c = 2; c < 2 * this.K; c++) F.fill(0, b + c * B, b + c * B + B);\n    let near = Q.length > 0 || wrote; const back = Math.ceil(1.6 * sr / L), ahead = Math.ceil(0.4 * sr / L) + 1;   // a part's release tail: 1.6 s after its last note it sleeps\n", "    if(wrote||!this.blank||this.blank!==F||this.blankBase!==b){F.fill(-1,b+i,b+vspan);F.fill(0,b+B+i,b+B+vspan);this.blank=wrote?null:F;this.blankBase=b;}\n    for (let c = 2; c < 2 * this.K; c++) F.fill(0, b + c * B, b + c * B + vspan);\n    let near = Q.length > 0 || wrote; const thin=p.shortLayer===true,back=Math.ceil((thin?Math.min(.42,Math.max(.14,(p.r??.19)+.055)):1.6)*sr/L),ahead=thin?1:Math.ceil(.4*sr/L)+1;   // a part's release tail: 1.6 s after its last note it sleeps\n", 1)
    s=s.replace('    S.rest = false; const t = Date.now(); S.w.compute(0, span, S.ptrs, S.ptrs + 4 * S.NI);expand(S.F,S.oL);expand(S.F,S.oR); S.qc = (S.qc || 0) + span; const elapsed = Date.now()-t; this.host.tw=(this.host.tw||0)+elapsed; this.host.voiceMs=(this.host.voiceMs||0)+elapsed;\n', '    S.rest = false; const t = Date.now(); S.w.compute(0, vspan, S.ptrs, S.ptrs + 4 * S.NI);vexpand(S.F,S.oL);vexpand(S.F,S.oR); S.qc = (S.qc || 0) + vspan; const elapsed = Date.now()-t; this.host.tw=(this.host.tw||0)+elapsed; this.host.voiceMs=(this.host.voiceMs||0)+elapsed;\n', 1)
    s=s.replace('    let bad = 0, e8 = 0; const g1 = this.gain * (this.ride || 1), g0 = this.gl ?? g1, gd = (g1 - g0) / 128; this.gl = g1;\n    for (let i = 0; i < 128; i++) { let l = F[oL + i], r = F[oR + i]; if (!(l < 4 && l > -4)) { l = 0; bad++; } if (!(r < 4 && r > -4)) { r = 0; bad++; } const g = g0 + gd * (i + 1); l *= g; r *= g; e8 += l * l + r * r; L0[i] += l; R0[i] += r; if (SL) { SL[i] += l * sv; SR[i] += r * sv; } this.acc += l * l + r * r; const a = Math.abs(l); if (a > this.pk) this.pk = a; }\n', '    let bad = 0, e8 = 0, pk=this.pk, acc=this.acc; const g1 = this.gain * (this.ride || 1), g0 = this.gl ?? g1, gd = (g1 - g0) / 128; this.gl = g1;\n    if(!this.slot?.idle) for (let i = 0; i < 128; i++) { let l = F[oL + i], r = F[oR + i]; if (!(l < 4 && l > -4)) { l = 0; bad++; } if (!(r < 4 && r > -4)) { r = 0; bad++; } const g = g0 + gd * (i + 1); l *= g; r *= g; e8 += l * l + r * r; L0[i] += l; R0[i] += r; if (SL) { SL[i] += l * sv; SR[i] += r * sv; } const a = Math.abs(l); if (a > pk) pk = a; } this.acc=acc+e8;this.pk=pk;\n', 1)
    return s
outjs=render_layers(multirate(outjs))
open(os.environ.get('RACK_NEXT_OUT') or os.path.join(ROOT, 'scripts/live/rack-next.program.js'), 'w').write(outjs)
print('rack-next.program.js', len(outjs), 'B; voices', list(voices))
