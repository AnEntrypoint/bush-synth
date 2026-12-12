import sys, os, json, time, re, argparse
import numpy as np, dawdreamer as dd
SR, B = 48000, 128
ap = argparse.ArgumentParser(); ap.add_argument('src'); ap.add_argument('caps', nargs='+'); ap.add_argument('--runs', type=int, default=5); ap.add_argument('--only'); ap.add_argument('--skip'); a = ap.parse_args()
IDX = json.load(open(os.path.join(a.src, 'index.json'))); FLAGS = IDX['flags'].split()
NOWRAP = os.environ.get('NOWRAP') == '1'
def wrapped(key, NI):
    s = open(os.path.join(a.src, key + '.dsp')).read()
    if NOWRAP: return s
    i = s.rindex('\nprocess = ')
    return s[:i] + '\n__p = ' + s[i + len('\nprocess = '):] + f'\nprocess = si.bus({NI}) <: (si.bus({NI}), __p);\n'
ENG = {}
def proc(key, NI):
    if key in ENG: return ENG[key]
    e = dd.RenderEngine(SR, B); e.set_bpm(60.0); pb = e.make_playback_processor('pb', np.zeros((NI, B), np.float32)); fp = e.make_faust_processor('fp')
    try: fp.compile_flags = FLAGS
    except Exception as ex: print('flags not set', ex)
    if os.environ.get('OPT') is not None: fp.opt_level = int(os.environ['OPT'])
    t = time.time(); fp.set_dsp_string(wrapped(key, NI))
    if not fp.compile(): raise RuntimeError('compile failed ' + key)
    names = {p['name']: p for p in fp.get_parameters_description()}
    print(f'  compiled {IDX["mods"].get(key, key)} ({key}) in {time.time() - t:.0f}s, {len(names)} params', flush=True)
    e.load_graph([(pb, []), (fp, ['pb'])]); ENG[key] = (e, pb, fp, names); return ENG[key]
def load(cap, r):
    Z, NI, NO = len(r['zones']), r['NI'], r['NO']; row = Z + (NI + NO) * B
    m = np.memmap(os.path.join(cap, f'i{r["id"]}.f32'), np.float32, 'r').reshape(-1, row)
    z = np.array(m[:, :Z]); x = m[:, Z:Z + NI * B].reshape(-1, NI, B).transpose(1, 0, 2).reshape(NI, -1)
    y = lambda: m[:, Z + NI * B:].reshape(-1, NO, B).transpose(1, 0, 2).reshape(NO, -1)
    return z, x, y
def render(r, z, x):
    e, pb, fp, names = proc(r['key'], r['NI']); NI, NO = r['NI'], r['NO']
    bounds = sorted(set([0] + [c for c in r['clears'] if 0 < c < len(z)] + [len(z)])); out = []; wall = 0.0
    pmap = {}
    for zi, addr in enumerate(r['zones']):
        tail = addr.strip('/').split('/')[1:]; hit = [n for n in names if n.strip('/').split('/')[-len(tail):] == tail] if tail else []
        if addr in names: pmap[zi] = addr
        elif len(hit) == 1: pmap[zi] = hit[0]
    for s0, s1 in zip(bounds[:-1], bounds[1:]):
        n = (s1 - s0) * B; pb.set_data(np.ascontiguousarray(x[:, s0 * B:s1 * B]))
        for zi, nm in pmap.items():
            col = z[s0:s1, zi]
            if hasattr(fp, 'set_parameter'): fp.set_parameter(nm, float(col[0]))
            if np.all(col == col[0]): fp.set_automation(nm, np.full(1, col[0], np.float32))
            else:
                k = np.arange(2 * len(col)); fp.set_automation(nm, np.ascontiguousarray(col[np.minimum((k + 1) // 2, len(col) - 1)], np.float32), ppqn=2 * SR // B)
        fp.reset() if hasattr(fp, 'reset') else None
        t = time.perf_counter(); e.render(n / SR); wall += time.perf_counter() - t
        o = e.get_audio(); o = np.array(o[:NO, :n] if NOWRAP else o[NI:NI + NO, :n])
        if o.shape[1] < n: o = np.pad(o, ((0, 0), (0, n - o.shape[1])))
        out.append(o)
    return np.concatenate(out, 1), wall, len(pmap), len(r['zones'])
def db(p, q): return 10 * np.log10(p / q) if q > 0 and p > 0 else (-300.0 if q > 0 else None)
def nulls(y, ref):
    W = 2 * SR; rows = []; D = R = Y = 0.0
    for w0 in range(0, ref.shape[1], W):
        r = ref[:, w0:w0 + W].astype(np.float64); v = y[:, w0:w0 + W].astype(np.float64); d = v - r
        rs = (r ** 2).sum(); ds = (d ** 2).sum(); D += ds; R += rs; Y += (v ** 2).sum()
        if w0 >= ref.shape[1] - W // 2 or rs / r.size < 1e-7: continue
        rows.append(db(ds, rs))
    return rows, db(D, R), db(Y, R)
res = {}; timing = {c: [] for c in a.caps}
for run in range(a.runs):
    order = a.caps if run % 2 == 0 else a.caps[::-1]
    for cap in order:
        ix = json.load(open(os.path.join(cap, 'index.json'))); tot = 0.0; clip = ix['blocks'] * B / SR; n_of = {}
        for r in ix['insts']:
            if a.only and a.only not in r['key']: continue
            if a.skip and a.skip in r['key']: continue
            if r['start'] is None: continue
            z, x, y = load(cap, r); out, wall, pm, nz = render(r, z, x)
            tot += wall * (len(z) - r['start']) / len(z)
            name = IDX['mods'].get(r['key'], r['key']); n_of[name] = n_of.get(name, 0) + 1; tag = f'{name} #{n_of[name]}' if name.startswith('uni') else name
            if run == 0:
                s = r['start'] * B; yy = y(); win, whole, lvl = nulls(out[:, s:], yy[:, s:]); del yy
                res[(os.path.basename(cap), tag)] = dict(windows=len(win), worst=max(win) if win else None, median=float(np.median(win)) if win else None, whole=whole, level=lvl, zones=f'{pm}/{nz}')
                if os.environ.get('DUMP'): np.save(f"/workspace/ddcap/dump_{os.path.basename(cap)}_{tag.replace(' ','').replace('#','_')}.npy", np.stack([out[:, s:], y()[:, s:]])); print('  win', [round(float(v), 1) for v in win], flush=True)
                print(json.dumps({'cap': os.path.basename(cap), 'inst': tag, **{k: (round(v, 1) if isinstance(v, float) else v) for k, v in res[(os.path.basename(cap), tag)].items()}}), flush=True)
            del z, x, y, out
        timing[cap].append(100 * tot / clip); print(f'TIME run {run + 1} {os.path.basename(cap)} {100 * tot / clip:.2f}% of realtime', flush=True)
for c, t in timing.items(): print(f'TIMING {os.path.basename(c)} runs {" ".join(f"{v:.2f}" for v in t)} median {np.median(t):.2f} worst {max(t):.2f}')
