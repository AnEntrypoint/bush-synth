ROOM_G = 0.7129
VERB_G = 2.1954
def code(room_g=None, verb_g=None):
    ts = float(__import__('os').environ.get('BUS_TS', '0.8'))
    _E = __import__('os').environ; gthr = float(_E.get('G_THR', '-14')); gratio = float(_E.get('G_RATIO', '20')); gatt = float(_E.get('G_ATT', '0.0001')); grel = float(_E.get('G_REL', '0.05')); gmk = float(_E.get('G_MK', '5'))
    rg = ROOM_G if room_g is None else room_g; vg = VERB_G if verb_g is None else verb_g
    return f'''import("stdfaust.lib");
kg = nentry("kg", 1, 0, 4, 0.001) : si.smooth(ba.tau2pole(0.1));
fb = nentry("fb", 0.45, 0, 0.95, 0.001) : si.smooth(ba.tau2pole(0.4));
settle(seconds, x) = x - ((x - x') : (+ ~ *(ba.tau2pole(seconds))) : *(ba.tau2pole(seconds)));
dt = nentry("dt", 0.35, 0.01, 1.9, 0.0001) : settle(0.6);
air = nentry("air", 0, -1, 1, 0.001) : si.smooth(ba.tau2pole(2.5));
lead_lo = nentry("lead_lo", 800, 200, 4000, 1);
lead_hi = nentry("lead_hi", 4000, 1000, 12000, 1);
lead_db = nentry("lead_db", -3, -24, 0, 0.1);
dub_lo = nentry("dub_lo", 280, 40, 2000, 1);
dub_hi = nentry("dub_hi", 2900, 800, 12000, 1);
sc(n) = int(n * ma.SR / 48000);
tail = nentry("tail",0,-0.13,0.06,0.0001) : si.smooth(ba.tau2pole(0.08));
cmb(n, g) = (+ : de.delay(8192, sc(n))) ~ (fi.lowpass(1, 2400) : *(g+tail));
ap(n) = fi.allpass_comb(2048, sc(n), 0.6);
mix(a, b, c, d) = ((a + b - c - d) * 0.5 : ap(225) : ap(556)), ((a - b + c - d) * 0.5 : ap(341) : ap(441));
tank(x) = x <: cmb(1557, 0.86), cmb(1617, 0.855), cmb(1491, 0.865), cmb(1422, 0.87) : mix;
tap(n, g) = de.delay(4096, sc(n)) : *(g);
roomL = _ <: tap(336, 0.62), tap(528, 0.5), tap(816, 0.4), tap(1104, 0.31), tap(1392, 0.24) :> ap(173);
roomR = _ <: tap(432, 0.6), tap(624, 0.48), tap(912, 0.38), tap(1248, 0.3), tap(1488, 0.23) :> ap(199);
room(rl, rr) = (rl + rr) * 0.5 * kg * {rg} : fi.highpass(1, 300) : fi.lowpass(1, 6000) <: roomL, roomR;
far = fi.highpass(1, 280) : fi.lowpass(1, 2600) : de.delay(4096, sc(1200));
horizon(vl, vr) = ({vg} * (vl + vr)) * 0.5 : far : tank;
lead(ml, mr) = (ml + mr) * 0.5 : fi.highpass(1, lead_lo) : fi.lowpass(1, lead_hi) : abs : an.amp_follower_ar(0.005, 0.25);
yield(ml, mr) = 1 - (1 - ba.db2linear(lead_db)) * min(1, 4 * lead(ml, mr));
warp = nentry("warp", 0, 0, 1, 0.001) : si.smooth(ba.tau2pole(0.2));
hitenv(x) = abs(x) : an.amp_follower_ar(0.001, 0.08);
hit(x) = (e > 0.02) & (e' <= 0.02) with {{ e = hitenv(x); }};
wt(x, k) = dt * (1 + warp * (0.45 * ba.sAndH(hit(x), no.noises(2, k)) - 0.55 * min(1, 4 * hitenv(x)))) : settle(0.03);
dubw(k, x) = (fi.highpass(1, dub_lo, x) + _ : de.fdelay(131072, min(131000, max(64, wt(x, k) * ma.SR))) : fi.lowpass(1, dub_hi)) ~ *(fb) : *(1.65 * kg);
dub(x) = a, select2(warp > 0.0005, a, dubw(1, x) : enable(_, warp > 0.0005)) with {{ a = dubw(0, x); }};
cm = nentry("cm", 0.16, 0, 1, 0.001);
cthr = nentry("cthr", -30, -60, 0, 0.1);
crushpar(l, r) = l + cm * l * gr, r + cm * r * gr with {{ q = (abs(l) + abs(r)) * 0.5; e = q : (max ~ *(exp(-1 / (0.06 * ma.SR)))); gr = ba.db2linear(min(0, (cthr - ba.linear2db(e + 0.000001)) * 0.9) + 18); }};
lows(l, r) = (l + r) * 0.5 : fi.lowpass(2, 115);
duck(kl, kr) = 1 - 0.75 * min(1, 2.5 * ((abs(kl) + abs(kr)) * 0.5 : an.amp_follower_ar(0.001, 0.09)));
mel(kl, kr, ml, mr) = ml - s * (1 - g), mr - s * (1 - g) with {{ s = lows(ml, mr); g = duck(kl, kr); }};
back(vl, vr, dl, dr, ml, mr) = (horizon(vl, vr), ((dl + dr) * 0.5 : dub) :> _, _) : par(c, 2, *(y)) with {{ y = yield(ml, mr); }};
proc(kl, kr, rl, rr, dl, dr, ml, mr, vl, vr) = (kl, kr : crushpar : par(c, 2, *(kg))), room(rl, rr), back(vl, vr, dl, dr, ml, mr), mel(kl, kr, ml, mr) :> _, _;
band(lo, x) = x : fi.highpass(1, lo) : abs : an.amp_follower_ar(0.01, 0.6);
body(x) = x : abs : an.amp_follower_ar(0.01, 0.6);
share(h, b) = r / (r + 0.15) with {{ r = h / (b + 0.0001); }};
lift(kl, kr, ml, mr) = max(-0.45, min(0.45, 0.3 * air - 0.2 + 0.3 * share(band(6000, k), body(k)) + 0.35 * share(band(4000, m), body(m)))) : si.smooth(ba.tau2pole(0.25)) with {{ k = (kl + kr) * 0.5; m = (ml + mr) * 0.5; }};
top(t, l, r) = l + t * fi.highpass(1, 5500, l), r + t * fi.highpass(1, 5500, r);
monolow(l, r) = l - s, r + s with {{ s = (l - r) * 0.5 : fi.lowpass(4, 115); }};
lift10(kl, kr, rl, rr, dl, dr, ml, mr, vl, vr) = lift(kl, kr, ml, mr);
top3(l, r, t) = top(t, l, r);
ts = nentry("ts", {ts}, 0, 1.5, 0.001);
blunt(l, r) = l * g, r * g with {{ m = max(abs(l), abs(r)); f = m : an.amp_follower_ar(0.0004, 0.03); w = m : an.amp_follower_ar(0.02, 0.03); g = min(1.0, exp(ts * log((w + 0.00001) / (f + 0.00001)))); }};
gthr = nentry("gthr", {gthr}, -60, 0, 0.1);
gratio = nentry("gratio", {gratio}, 1, 20, 0.01);
glue(l, r) = l * g * mk, r * g * mk with {{ e = max(abs(l), abs(r)) : an.amp_follower_ar({gatt}, {grel}); over = max(0, ba.linear2db(e + 0.000001) - gthr); g = ba.db2linear(0 - over * (1 - 1 / gratio)); mk = ba.db2linear({gmk}); }};
process = hgroup("s0", _, _, _, _, _, _, _, _, _, _ <: (proc : monolow), lift10 : top3 : blunt : glue : par(c, 2, fi.highpass(2, 28)));
'''
