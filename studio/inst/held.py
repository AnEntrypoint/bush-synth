HELD = r'''
hchg(f) = f != (f : mem);
hd(t, x) = (\(y).(select2(t, y, enable(x, t)))) ~ _;
htf2s(b2,b1,b0,a1,a0,w1,t) = fi.tf2(hd(t,b0d),hd(t,b1d),hd(t,b2d),hd(t,a1d),hd(t,a2d)) with {
  c = 1/tan(w1*0.5/ma.SR); csq = c*c; d = a0 + a1 * c + csq;
  b0d = (b0 + b1 * c + b2 * csq)/d; b1d = 2 * (b0 - b2 * csq)/d; b2d = (b0 - b1 * c + b2 * csq)/d;
  a1d = 2 * (a0 - csq)/d; a2d = (a0 - a1*c + csq)/d; };
htf1s(b1,b0,a0,w1,t) = fi.tf1(hd(t,b0d),hd(t,b1d),hd(t,a1d)) with {
  c = 1/tan(w1*0.5/ma.SR); d = a0 + c; b1d = (b0 - b1*c) / d; b0d = (b0 + b1*c) / d; a1d = (a0 - c) / d; };
hlh(s,N,fc) = r(s,N,N,fc) with {
  t = hchg(fc);
  r(s,0,N,fc) = _;
  r(s,1,N,fc) = htf1s(s,1-s,1,2*ma.PI*fc,t);
  r(s,O,N,fc) = r(s,(O-2),N,fc) : htf2s(s,0,1-s,a1s,1,2*ma.PI*fc,t) with {
    parity = N % 2; S = (O-parity)/2;
    a1s = -2*cos((ma.PI)*-1 + (1-parity)*ma.PI/(2*N) + (S-1+parity)*ma.PI/N); };
};
hlp(N,fc) = hlh(0,N,fc); hhp(N,fc) = hlh(1,N,fc);
htf2sb(b2,b1,b0,a1,a0,w1,wc,t) = fi.iir((hd(t,b0d/a0d),hd(t,b1d/a0d),hd(t,b2d/a0d),hd(t,b3d/a0d),hd(t,b4d/a0d)),(hd(t,a1d/a0d),hd(t,a2d/a0d),hd(t,a3d/a0d),hd(t,a4d/a0d))) with {
  T = 1.0/float(ma.SR);
  b0d = (4*b0*w1^2+8*b2*wc^2)*T^2+8*b1*w1*T+16*b2;
  b1d = 4*b2*wc^4*T^4+4*b1*wc^2*w1*T^3-16*b1*w1*T-64*b2;
  b2d = 6*b2*wc^4*T^4+(-8*b0*w1^2-16*b2*wc^2)*T^2+96*b2;
  b3d = 4*b2*wc^4*T^4-4*b1*wc^2*w1*T^3+16*b1*w1*T-64*b2;
  b4d = (b2*wc^4*T^4-2*b1*wc^2*w1*T^3+(4*b0*w1^2+8*b2*wc^2)*T^2-8*b1*w1*T+16*b2) + b2*wc^4*T^4+2*b1*wc^2*w1*T^3;
  a0d = wc^4*T^4+2*a1*wc^2*w1*T^3+(4*a0*w1^2+8*wc^2)*T^2+8*a1*w1*T+16;
  a1d = 4*wc^4*T^4+4*a1*wc^2*w1*T^3-16*a1*w1*T-64;
  a2d = 6*wc^4*T^4+(-8*a0*w1^2-16*wc^2)*T^2+96;
  a3d = 4*wc^4*T^4-4*a1*wc^2*w1*T^3+16*a1*w1*T-64;
  a4d = wc^4*T^4-2*a1*wc^2*w1*T^3+(4*a0*w1^2+8*wc^2)*T^2-8*a1*w1*T+16; };
htf1sb(b1,b0,a0,w1,wc,t) = fi.tf2(hd(t,b0d/a0d),hd(t,b1d/a0d),hd(t,b2d/a0d),hd(t,a1d/a0d),hd(t,a2d/a0d)) with {
  T = 1.0/float(ma.SR);
  a0d = wc^2*T^2+2*a0*w1*T+4; b0d = b1*wc^2*T^2 +2*b0*w1*T+4*b1; b1d = 2*b1*wc^2*T^2-8*b1;
  b2d = b1*wc^2*T^2-2*b0*w1*T+4*b1; a1d = 2*wc^2*T^2-8; a2d = wc^2*T^2-2*a0*w1*T+4; };
hbp(Nh,fl,fu) = r(0,Nh,Nh,fl,fu) with {
  t = hchg(fl) | hchg(fu);
  wl = 2*ma.PI*fl; wu = 2*ma.PI*fu; c = 2.0*ma.SR;
  wla = c*tan(wl/c); wua = c*tan(wu/c); wc = sqrt(wla*wua); w1 = wua - wc^2/wua;
  r(s,0,Nh,fl,fu) = _;
  r(s,1,Nh,fl,fu) = htf1sb(s,1-s,1,w1,wc,t);
  r(s,O,Nh,fl,fu) = r(s,O-2,Nh,fl,fu) : htf2sb(s,0,(1-s),a1s,1,w1,wc,t) with {
    parity = Nh % 2; S = (O-parity)/2;
    a1s = -2*cos(-1*ma.PI + (1-parity)*ma.PI/(2*Nh) + (S-1+parity)*ma.PI/Nh); };
};
'''
import re
MODELS = ('hat', 'snare', 'kick')
def held(code):
    def sub(c, name, to):
        out, i = '', 0
        while True:
            j = c.find('fi.' + name + '(', i)
            if j < 0: return out + c[i:]
            k, d = j + len(name) + 4, 1
            while d: d += {'(': 1, ')': -1}.get(c[k], 0); k += 1
            args = c[j + len(name) + 4:k - 1]
            out += c[i:j] + (c[j:k] if re.fullmatch(r'[\d\s,.]+', args) else to + '(' + args + ')'); i = k
    c = sub(sub(sub(code, 'bandpass', 'hbp'), 'highpass', 'hhp'), 'lowpass', 'hlp')
    return c.replace('import("stdfaust.lib");', 'import("stdfaust.lib");\n' + HELD, 1)
