import re

LN2 = 0.6931471805599453

QFX = ('qfx(x) = p*select2(e < 0, float(1 << max(0, e)), 1.0/float(1 << max(0, 0 - e))) with { y = max(-28.0, min(28.0, x*1.4426950408889634)); '
       'xi = floor(y + 0.5); e = int(xi); u = (y - xi)*0.6931471805599453; '
       'p = 1.0 + u*(1.0 + u*(0.5 + u*(0.16666667 + u*(0.041666668 + u*(0.008333334 + u*0.0013888889))))); };\n'
       'qth(x) = select2(x < 0, r, 0.0 - r) with { e = qfx(-2.0*abs(x)); r = (1.0 - e)/(1.0 + e); };\n')

QSN = ('qsn(x) = r*(1.0 + r2*(-0.16666667 + r2*(0.008333334 + r2*(-0.0001984127 + r2*(0.0000027557319 - r2*0.000000025052108))))) with { '
       'y = x*0.15915494309189535; w = (y - floor(y + 0.5))*6.283185307179586; '
       'r = select2(w > 1.5707963267948966, select2(w < -1.5707963267948966, w, -3.141592653589793 - w), 3.141592653589793 - w); r2 = r*r; };\n')

LEAN = {
    'exp_inline': 'every exp() in the drum voices (decay one-poles, burst envelopes, kick body envelope) and in qamp runs as an inline range-reduced degree-6 exp polynomial (qfx, ~1e-8 relative) instead of a math-module call',
    'pow2_inline': 'pow(2, x) velocity detune in hat/snare/cymbal voices runs through qfx',
    'tanh_inline': 'ma.tanh in drum voices (rim/conga/wood shell drive) runs as qth, the exact tanh identity over qfx',
    'lane_sleep': 'each drum lane (s0-s15) computes its voice and chain only from its hit until its own output (|L|+|R| peak follower, ~100 ms release) falls under -100 dBFS; clap lanes with late reflections hold 1.25 s after a hit, others 30 ms; shared noise generators run every sample outside the gate so the noise stream stays identical',
    'vlane': 'drum lanes s7 (fm conga), s8 (shell) and s9 (ride): per-hit cutoffs hold their tan/coefficients until the cutoff changes, exp(-t/T) envelopes run as one-poles started at the hit, square partials as phase compares, shell drive as qth, conga FM and ride bell sines as a folded degree-11 polynomial (qsn, ~4e-8), velocity detune pow held per hit',
    'chain_gates': 'shared drum chain: body resonator, air follower/bandpass and output high-pass skip computing while their knob is 0 (control-rate enable, output identical)',
}


def _calls(s, name, fn):
    out, i, pat = [], 0, re.compile(r'(?<![\w.])' + re.escape(name) + r'\(')
    while True:
        m = pat.search(s, i)
        if not m:
            out.append(s[i:]); return ''.join(out)
        j, d, k = m.end(), 1, m.end()
        while d:
            c = s[k]; d += (c == '(') - (c == ')'); k += 1
        args, d, a0 = [], 0, j
        for q in range(j, k - 1):
            c = s[q]; d += (c == '(') - (c == ')')
            if c == ',' and d == 0: args.append(s[a0:q]); a0 = q + 1
        args.append(s[a0:k - 1])
        args = [_calls(x, name, fn) for x in args]
        r = fn(args)
        out.append(s[i:m.start()]); out.append(r if r is not None else name + '(' + ','.join(args) + ')'); i = k


def _voice(block):
    block = _calls(block, 'exp', lambda a: 'qfx(' + a[0] + ')' if len(a) == 1 else None)
    block = _calls(block, 'pow', lambda a: 'qfx(%r*(%s))' % (LN2, a[1].strip()) if a[0].strip() in ('2', '2.0') else None)
    return re.sub(r'(?<![\w.])ma\.tanh(?![\w])', 'qth', block)


def _old(src: str) -> str:
    i = src.index('\nqp2v(x)'); i = src.index('\n', i + 1) + 1
    src = src[:i] + QFX + src[i:]
    src = src.replace('qamp(v, age) = select2(v >= 0.95, (0.3 + 0.7 * v) * exp(0 - age / (ma.SR * (0.04 + 0.3 * v))), 1);',
                      'qamp(v, age) = select2(v >= 0.95, (0.3 + 0.7 * v) * qfx(0 - age / (ma.SR * (0.04 + 0.3 * v))), 1);')
    src = src.replace('khpf(x) = select2(khp > 0, x, fi.highpass(2, max(khp, 10), x));',
                      'khpf(x) = select2(khp > 0, x, enable(fi.highpass(2, max(khp, 10), x), khp > 0));')
    src = src.replace('kbody(x) = x + kmg * (x : fi.resonbp(kmf, kmq, 1));',
                      'kbody(x) = x + kmg * enable(x : fi.resonbp(kmf, kmq, 1), kmg > 0);')
    src = src.replace('kair(x) = x + kar * 2.5 * (', 'kair(x) = x + kar * 2.5 * enable(').replace(
        'min(ma.SR * 0.45, kaf * 1.6)));\n', 'min(ma.SR * 0.45, kaf * 1.6)), kar > 0);\n', 1)
    parts = re.split(r'(\ns\d+ = environment \{\n)', src)
    for n in range(2, len(parts), 2):
        if parts[n].startswith('qv(QG, QVH)'):
            tail = ''
            k = parts[n].find('\nprocess = hgroup(')
            if k >= 0: parts[n], tail = parts[n][:k], parts[n][k:]
            parts[n] = _voice(parts[n]) + tail
    return ''.join(parts)


import os

def _gate(src):
    src = src.replace('khpf(x) = select2(khp > 0, x, fi.highpass(2, max(khp, 10), x));',
                      'khpf(x) = select2(khp > 0, x, enable(fi.highpass(2, max(khp, 10), x), khp > 0));')
    src = src.replace('kbody(x) = x + kmg * (x : fi.resonbp(kmf, kmq, 1));',
                      'kbody(x) = x + kmg * enable(x : fi.resonbp(kmf, kmq, 1), kmg > 0);')
    return src.replace('kair(x) = x + kar * 2.5 * (no.noise * (abs(x) : an.amp_follower_ar(0.03, 0.09)) : fi.bandpass(1, kaf * 0.6, min(ma.SR * 0.45, kaf * 1.6)));',
                       'kair(x) = x + kar * 2.5 * enable(no.noise * (abs(x) : an.amp_follower_ar(0.03, 0.09)) : fi.bandpass(1, kaf * 0.6, min(ma.SR * 0.45, kaf * 1.6)), kar > 0);')

def _air(src):
    a = 'kchainv(v) = par(c, 2, kdrv : kbody : kair : klpv(v) : khpf);'
    b = ('kairm(l, r) = l + a, r + a with { a = kar * 2.5 * enable(no.noise * ((abs(l) + abs(r)) * 0.5 : an.amp_follower_ar(0.03, 0.09)) : fi.bandpass(1, kaf * 0.6, min(ma.SR * 0.45, kaf * 1.6)), kar > 0); };\n'
         'kchainv(v) = par(c, 2, kdrv : kbody) : kairm : par(c, 2, klpv(v) : khpf);')
    assert a in src; return src.replace(a, b)

def _body(src):
    m = 'kbodym(l, r) = l + m, r + m with { m = kmg * enable((l + r) * 0.5 : fi.resonbp(kmf, kmq, 1), kmg > 0); };\n'
    a1, b1 = 'kchainv(v) = par(c, 2, kdrv : kbody) : kairm', 'kchainv(v) = par(c, 2, kdrv) : kbodym : kairm'
    a2, b2 = 'kchainv(v) = par(c, 2, kdrv : kbody : kair : klpv(v) : khpf);', 'kchainv(v) = par(c, 2, kdrv) : kbodym : par(c, 2, kair : klpv(v) : khpf);'
    if a1 in src: return src.replace(a1, m + b1.replace('kchainv', 'kchainv', 1)).replace(m + 'kchainv', 'kchainv').replace('kairm(l, r) =', m + 'kairm(l, r) =', 1) if False else src.replace('kairm(l, r) =', m + 'kairm(l, r) =', 1).replace(a1, b1)
    assert a2 in src; return src.replace(a2, m + b2)

DEC_A = 'dec(T) = fb ~ _ with { fb(y) = y*kk*(1-tr) + tr*exp(0-min(sso, 0.3*T)/max(T, 0.00001)); kk = exp(-1.0/(max(T, 0.00001)*ma.SR)); };'
DEC_B = 'dec(T) = fb ~ _ with { fb(y) = y*kk*(1-tr) + tr*enable(exp(0-min(sso, 0.3*T)/max(T, 0.00001)), tr > 0); kk = (\\(p).(select2(tr > 0, p, enable(exp(-1.0/(max(T, 0.00001)*ma.SR)), tr > 0)))) ~ _; };'

def _dec(src):
    assert DEC_A in src; return src.replace(DEC_A, DEC_B)

QZ_A = 'qz = float(qcnt % 2) * 1e-30;'
QZ_B = ('qz = float(qcnt % 2) * 1e-30 : attach(_, no.noise) : attach(_, no.multinoise(2) :> _) : attach(_, no.multinoise(3) :> _) : attach(_, no.multinoise(4) :> _) : attach(_, no.multinoise(6) :> _);\n'
        'qgf(F, H, g, v, age, pn) = (lp ~ _) : (!, _, _, _, _) with { on = nentry("on", 1, 0, 1, 1); '
        'lp(e) = (g, v, age, pn) : F : par(c, 4, enable(_, on * ((age < H) | (e > 0.00001)))) <: (lv, si.bus(4)) with { lv(a, b, c, d) = max(abs(a) + abs(b), e * 0.9998); }; };')

def _lane(src):
    assert QZ_A in src; src = src.replace(QZ_A, QZ_B)
    def hold(k):
        m = re.search(r'\ns%d = environment \{\n(.*?)\n\};\n\};' % k, src, re.S)
        if m and 'refl(' in m.group(1): return '1.25'
        if m and 'mode(i, x)' in m.group(1):
            mt = ['hslider("mt%d",0.01,0.0002,2,0.000001)' % i for i in range(5)]
            return 'max(0.03, 12*max(max(max(%s, %s), max(%s, %s)), %s))' % tuple(mt)
        return '0.03'
    def sub(m):
        return 'hgroup("s%s", (qlane : (!, _, _, _, _) : qgf(%s(s%s.qv), %s * ma.SR))' % (m.group(1), m.group(2), m.group(1), hold(int(m.group(1))))
    src, n = re.subn(r'hgroup\("s(\d+)", \(qlane : \(!, _, _, _, _\) : (qfm?)\(s\d+\.qv\) : par\(c, 4, enable\(_, nentry\("on", 1, 0, 1, 1\)\)\)\)', sub, src)
    assert n >= 1, n
    return src

VQ = ('qh(x, y) = (\\(p).(select2(k, p, enable(y, k)))) ~ _ with { k = (x != x\') | (tr > 0); };\n'
      'qh2(a, b, y) = (\\(p).(select2(k, p, enable(y, k)))) ~ _ with { k = (a != a\') | (b != b\') | (tr > 0); };\n'
      'qbw(s, fc) = fi.tf2(b0d, b1d, b2d, a1d, a2d) with { a1s = -2*cos(ma.PI*-1 + ma.PI/4); c = qh(fc, 1/tan(2*ma.PI*fc*0.5/ma.SR)); '
      'd = qh(fc, 1 + a1s*c + c*c); b0d = qh(fc, ((1-s) + s*c*c)/d); b1d = qh(fc, 2*((1-s) - s*c*c)/d); b2d = b0d; '
      'a1d = qh(fc, 2*(1 - c*c)/d); a2d = qh(fc, (1 - a1s*c + c*c)/d); };\n'
      'qbp2(fl, fu) = fi.iir((b0d/a0d, 0, b2d/a0d, 0, b0d/a0d), (a1d/a0d, a2d/a0d, a3d/a0d, a4d/a0d)) with { T = 1.0/float(ma.SR); cc = 2.0*ma.SR; a1 = -2*cos(-1*ma.PI + ma.PI/4); '
      'wla = qh(fl, cc*tan(2*ma.PI*fl/cc)); wua = qh(fu, cc*tan(2*ma.PI*fu/cc)); h(y) = qh2(fl, fu, y); wc2 = h(wla*wua); w1 = h(wua - wc2/wua); '
      'w14 = h(wc2*wc2*T*T*T*T); w13 = h(wc2*w1*T*T*T); w12 = h(w1*w1*T*T); w22 = h(wc2*T*T); w11 = h(w1*T); '
      'b0d = h(4*w12); b2d = h(-8*w12); '
      'a0d = h(w14 + 2*a1*w13 + 4*w12 + 8*w22 + 8*a1*w11 + 16); a1d = h(4*w14 + 4*a1*w13 - 16*a1*w11 - 64); a2d = h(6*w14 - 8*w12 - 16*w22 + 96); '
      'a3d = h(4*w14 - 4*a1*w13 + 16*a1*w11 - 64); a4d = h(w14 - 2*a1*w13 + 4*w12 + 8*w22 - 8*a1*w11 + 16); };\n'
      'qsvbp(F, Q) = tk ~ (_, _) : !, !, _ with { g = qh(F, tan(F*ma.PI/ma.SR)); gi = qh2(F, Q, 1/(1 + g*(g + 1/Q))); '
      'tk(i1, i2, v0) = 2*v1 - i1, 2*v2 - i2, v1 with { v1 = (i1 + g*(v0 - i2))*gi; v2 = i2 + g*v1; }; };\n'
      'qsq(x) = float(fr > 0) - 2.0*float(fr >= 0.5) with { fr = ma.frac(x); };\n')
VQ_DK = ('qdk(T) = (fb ~ _) : \\(z).(1 - z) with { fb(z) = 1 - ((1 - z)*kk*(1 - ti) + ti*enable(exp(0 - sso/T), ti > 0)); kk = (\\(p).(select2(k(p), p, enable(exp(-1.0/(T*ma.SR)), k(p))))) ~ _ with { k(p) = (T != T\') | (tr > 0) | (p == 0); }; ti = max(tr, 1 - 1\'); };\n')
VLANES = tuple(int(x) for x in (os.environ.get('LEAN_VLANES') or '7,8,9').split(','))

def _vblock(b):
    b = _calls(b, 'exp', lambda a: 'qdk(' + m.group(1) + ')' if len(a) == 1 and (m := re.match(r'\s*0\s*-\s*t\s*/\s*(.+?)\s*$', a[0], re.S)) else None)
    b = _calls(b, 'fi.bandpass', lambda a: 'qbp2(%s, %s)' % (a[1].strip(), a[2].strip()) if len(a) == 3 and a[0].strip() == '2' else None)
    b = _calls(b, 'fi.highpass', lambda a: None if len(a) != 2 or re.fullmatch(r'\s*[\d.]+\s*', a[1]) or a[0].strip() != '2' else 'qbw(1, %s)' % a[1].strip())
    b = _calls(b, 'fi.lowpass', lambda a: None if len(a) != 2 or re.fullmatch(r'\s*[\d.]+\s*', a[1]) or a[0].strip() != '2' else 'qbw(0, %s)' % a[1].strip())
    b = b.replace('fi.svf.bp(', 'qsvbp(')
    b = _calls(b, 'ma.signum', lambda a: 'qsq(' + m.group(1) + ')' if (m := re.fullmatch(r'\s*sin\(2\*ma\.PI\*\((.+)\)\)\s*', a[0], re.S)) else None)
    b = re.sub(r'(?<![\w.])ma\.tanh(?![\w])', 'qth', b)
    b = _calls(b, 'sin', lambda a: 'qsn(' + a[0] + ')' if len(a) == 1 else None)
    b = _calls(b, 'pow', lambda a: 'qh(vh, pow(%s,%s))' % (a[0], a[1]) if len(a) == 2 and a[0].strip() == '2' and 'vh' in a[1] else None)
    k = b.index('tr = gate : ba.impulsify;'); k = b.index('\n', k) + 1
    return b[:k] + VQ + VQ_DK + b[k:]

def _vlane(src):
    if 'qfx(x)' not in src:
        i = src.index('\nqp2v(x)'); i = src.index('\n', i + 1) + 1; src = src[:i] + QFX + src[i:]
    if 'qsn(x)' not in src:
        i = src.index('\nqp2v(x)'); i = src.index('\n', i + 1) + 1; src = src[:i] + QSN + src[i:]
    for n in VLANES:
        m = re.search(r'\ns%d = environment \{\n(.*?)\n\};\n\};' % n, src, re.S)
        src = src[:m.start(1)] + _vblock(m.group(1)) + src[m.end(1):]
    return src

CUTS = {'gate': _gate, 'air': _air, 'body': _body, 'dec': _dec, 'lane': _lane, 'vlane': _vlane}
DEFAULT = ['gate', 'air', 'dec', 'lane']

def lean(src: str) -> str:
    for k in (os.environ.get('LEAN_KIT_CUTS') or ','.join(DEFAULT)).split(','):
        if k: src = CUTS[k](src)
    return src
