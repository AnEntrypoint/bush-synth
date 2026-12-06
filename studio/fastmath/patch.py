"""studio/fastmath/patch.py: link studio/fastmath into an already-built rack program without rebuilding its Faust
(the same text edits rack.py now makes on a build).  python3 studio/fastmath/patch.py scripts/live/rack-next.program.js"""
import sys, json, os, re
HERE = os.path.dirname(os.path.abspath(__file__))
FM = json.load(open(os.path.join(HERE, 'fastmath.json')))
RP = open(os.path.join(HERE, '..', 'rack.py')).read()
def block(start, end):
    i = RP.index(start); j = RP.index(end, i); return RP[i:j]
for path in sys.argv[1:]:
    s = open(path).read()
    if 'fmProbe' in s: print(path, 'already linked'); continue
    old_env = '''function rackEnv(mod) {
  const env = {};
  for (const im of WebAssembly.Module.imports(mod)) if (im.kind === "function") {
    const f = im.name.replace(/^_/, "").replace(/f$/, "");
    env[im.name] = Math[f] ||'''
    assert old_env in s, path
    new_env = block('const FASTMATH_B64 = ', 'class Host {')
    new_env = new_env[:new_env.index('function rackEnv(mod) {')] + '''function rackEnv(mod) {
  const env = {}, FM = fastMath();
  for (const im of WebAssembly.Module.imports(mod)) if (im.kind === "function") {
    const f = im.name.replace(/^_/, "").replace(/f$/, "");
    env[im.name] = (typeof FM[im.name] === "function" && FM[im.name]) || Math[f] ||'''
    s = s.replace(old_env, new_env, 1)
    a = '      if (d.type === "module") { try { this.port.postMessage({ type: "module", ...this.host.init(d) });'
    assert a in s, path
    s = s.replace(a, '      if (d.type === "module") { if (d.fm !== undefined) globalThis.__coralFMWant = !!d.fm; try { this.port.postMessage({ type: "module", fm: !!globalThis.__coralFMWant, ...this.host.init(d) });', 1)
    for x in ('node.port.postMessage({ type: "module", module, layout', 'node.port.postMessage({ type: "module", bytes: b64(RACK.wasm), layout'):
        assert s.count(x) == 1, (path, x); s = s.replace(x, x.replace('type: "module", ', 'type: "module", fm: fmProbe().on, '))
    probe = block('const FMPROBE = {', 'function fmProbe() {') + block('function fmProbe() {', '  return (globalThis.__coralFMProbe = r);\n}\n') + '  return (globalThis.__coralFMProbe = r);\n}\n'
    k = s.index('export function setup(')
    s = s[:k] + probe + s[k:]
    r = 'readout: () => ({ sr: ctx.sampleRate, state: st.state,'
    assert s.count(r) == 1, path
    s = s.replace(r, 'readout: () => ({ sr: ctx.sampleRate, fm: globalThis.__coralFMProbe, state: st.state,')
    s = s.replace('@@FASTMATH@@', FM['fastmath']).replace('@@FMPROBE@@', FM['probe'])
    open(path, 'w').write(s); print(path, 'linked')
