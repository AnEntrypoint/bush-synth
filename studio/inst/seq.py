"""studio/inst/seq.py: THE FAUST SEQUENCER (mrmustard 11-26 "all the music code, including the driving of notes and beats,
must sit in faust so there's no sync loss"). One integer sample clock inside the rack's ONE Faust program decides every hit.
JS only hands it the score: a step table per lane, written through the lane's two score inputs (index, value), never the timing.
  clock (every lane reads the same, studio/rack.py writes them into each kit part):
    q_ah/q_al  window A's bar-0 sample on the instance's own counter (hi*65536+lo: exact in float32, hi signed)
    q_aL its 16th in samples (an int), q_ak its table bank (0 or 1024), q_an its steps; q_b* the same for window B.
    The clock moves to B on the exact sample B begins.
  lane: q_nu (samples, + = late), q_sw (samples the odd 16ths wait)
  table: 2049 cells, two banks of 1024 (64 bars) and a dummy; cell 0 = rest, 0..1 velocity, +2 = dub throw
  out: trig (1 on the hit's first sample), gate (held 64 samples), vel (the hit's velocity, held), age (samples since the hit)"""
CLOCK = '''qcnt = (+(1) ~ _) - 1;
qorg(h, l) = int(h) * 65536 + int(l);
qA = qorg(nentry("q_ah", 0, -32768, 32767, 1), nentry("q_al", 0, 0, 65535, 1));
qB = qorg(nentry("q_bh", 0, -32768, 32767, 1), nentry("q_bl", 0, 0, 65535, 1));
qAL = max(1, int(nentry("q_aL", 5625, 1, 200000, 1))); qBL = max(1, int(nentry("q_bL", 5625, 1, 200000, 1)));
qAk = int(nentry("q_ak", 0, 0, 1024, 1024)); qBk = int(nentry("q_bk", 1024, 0, 1024, 1024));
qAn = max(1, int(nentry("q_an", 1024, 1, 1024, 1))); qBn = max(1, int(nentry("q_bn", 1024, 1, 1024, 1)));
qinB = (qB > qA) & (qcnt >= qB);'''
LANE = '''qlane(wi, wv) = trig, gate, vel, age, pan with {
  nu = int(nentry("q_nu", 0, -4000, 4000, 1)); sw = int(nentry("q_sw", 0, 0, 20000, 1));
  org = select2(qinB, qA, qB); L = select2(qinB, qAL, qBL); bank = select2(qinB, qAk, qBk); n = select2(qinB, qAn, qBn);
  p = qcnt - org - nu;
  k = select2(p >= 0, -1 - int((-1 - p) / L), int(p / L));
  ph = p - k * L;
  // savi 11-27 (mrmustard "no hit is worked out in JS"): every hit's dice are rolled here, a hash of the step and the lane's seed,
  // so every page hears the same take. q_hv: velocity wander, q_p/q_pw: where the lane sits and how far each hit strays,
  // q_hm: late humanize (samples, x0..2.5 per hit, the old JS triangle roll)
  seed = int(nentry("q_seed", 0, 0, 100000, 1)); hvA = nentry("q_hv", 0, 0, 0.3, 0.0001);
  pc = nentry("q_p", 0, -1, 1, 0.0001); pw = nentry("q_pw", 0, 0, 1, 0.0001); hmS = nentry("q_hm", 0, 0, 2000, 1);
  kk = max(0, k) % 65536;
  dice(a) = float((kk * a + seed * 977 + a * 31) % 10007) / 10007;
  jit = int(min(L - 1 - (k % 2) * sw, hmS * max(0, min(2.5, (dice(7919) + dice(104729) - 1) * 1.2))));
  due = (p >= 0) & (ph == (k % 2) * sw + jit);
  widx = select2(wi < 0, int(min(2047, wi)), 2048);
  cell = rwtable(2049, 0.0, widx, wv, int(max(0, min(2047, bank + (max(0, k) % n)))));
  // stage 1 of the score in Faust (mrmustard 11-26): the lane's Euclid ring is worked out here from six dials per window
  // (hits, loop, turn, keep share x1000, velocity, head velocity), not written as steps. Cell 0 lets the ring play,
  // -1 (a rested bar, a fill's cut) holds it, a written hit plays as written. Dials, not tables: near free per sample.
  rk0 = select2(qinB, nentry("q_ra0", 0, 0, 4000, 1), nentry("q_rb0", 0, 0, 4000, 1));
  rk1 = select2(qinB, nentry("q_ra1", 0, 0, 4000, 1), nentry("q_rb1", 0, 0, 4000, 1));
  rk2 = select2(qinB, nentry("q_ra2", 0, 0, 4000, 1), nentry("q_rb2", 0, 0, 4000, 1));
  rk3 = select2(qinB, nentry("q_ra3", 0, 0, 4000, 1), nentry("q_rb3", 0, 0, 4000, 1));
  rk4 = select2(qinB, nentry("q_ra4", 0, 0, 4000, 1), nentry("q_rb4", 0, 0, 4000, 1));
  rk5 = select2(qinB, nentry("q_ra5", 0, 0, 4000, 1), nentry("q_rb5", 0, 0, 4000, 1));
  ek = int(rk0); en = max(1, int(rk1)); er = int(rk2);
  pos = (max(0, k) + er) % en;
  keep = ((pos * 40503 + er * 9973 + en * 613 + int(max(0, k) / en) * 7) % 1000) < rk3;
  rv = ((ek > 0) & (((pos * ek) % en) < ek) & keep) * select2(pos == 0, rk4, rk5) / 1000;
  v = select2(cell > 0, select2(cell < 0, rv, 0), cell) * due;
  trig = v > 0;
  held(t, x) = select2(t, _, x) ~ _;
  age = (+(1) : *(1 - trig)) ~ _;
  gate = age < 64;
  v0 = select2(v >= 2, v, v - 2);
  hv = select2(hvA > 0, 1, min(1.12, max(0.75, 1 + (dice(48271) * 2 - 1) * hvA * 1.7)));
  vdA = nentry("q_vd", 0, 0, 0.3, 0.0001);
  vd = 1 - vdA * (0.1 + 0.9 * dice(7349)) * (1 - 0.6 * (dice(2551) < 0.35));
  vel = held(trig, min(1, max(0.15, v0 * hv * vd)) * (v0 > 0));
  pan = held(trig, max(-1, min(1, pc + (dice(69621) * 2 - 1) * pw)));
};'''
# what a hit's velocity does in Faust (brief §5, 4D velocity coupling): a soft hit is quieter, darker and shorter; an accent plays as made
VEL = '''qamp(v, age) = select2(v >= 0.95, (0.3 + 0.7 * v) * exp(0 - age / (ma.SR * (0.04 + 0.3 * v))), 1);
qdark(v) = select2(v >= 0.95, 0.12 + 0.88 * pow(max(v, 0.001), 1.4), 1);'''
import re as _re
_acc = lambda e: f'select2(QVH >= 0.999, {e}, 1)'
_DK = _acc('0.35 + 0.65 * pow(QVH, 1.2)'); _BT = _acc('pow(2, 1.2 * (QVH - 1))'); _CK = _acc('pow(QVH, 1.5)')
VOICING = {**{k: _DK for k in ('d', 'tail', 'md', 'ct', 'kt', 'slt')},
           **{k: _BT for k in ('hp', 'fc', 'lo', 'hi', 'hp2', 'chi', 'kf', 'sll', 'slh', 'pl', 'ph', 'nhi', 'lp')},
           'pe': _acc('0.55 + 0.45 * QVH'), 'cms': _acc('0.6 + 0.4 * QVH'), 'bnd': _acc('0.6 + 0.4 * QVH'), 'tone': _acc('0.55 + 0.45 * QVH'),
           **{k: _CK for k in ('click', 'cg', 'kg', 's', 'ping')}, 'ix': _acc('0.6 + 0.4 * QVH')}
def wrap(code):
    """a kit synth as a function of its gate signal: qv(QG) is the synth with its gate slider replaced by the sequencer's gate"""
    body = code.replace('import("stdfaust.lib");', '')
    assert 'gate = hslider("gate",0,0,1,1)' in body, 'kit synth has no gate slider'
    body = body.replace('gate = hslider("gate",0,0,1,1)', 'gate = QG')
    # savi 11-27: the hit's velocity re-voices the synth's own knobs here, in Faust (was strike() in JS): softer = shorter,
    # darker, a touch flat, less click, a later start. An accent (>= 0.999) plays the knobs as set.
    body = body.replace('vh = hslider("vh",1,0,1,0.0001)', 'vh = QVH')
    body = body.replace('hslider("so",0,0,0.02,0.00001)', 'select2(QVH >= 0.9, min(0.008, (0.9 - QVH) / 0.9 * 0.008), 0)')
    for k, f in VOICING.items():
        body = _re.sub(r'(?<![\w"])hslider\("' + k + r'",', '(' + f + ') * hslider("' + k + '",', body)
    return 'qv(QG, QVH) = process with {\n' + body + '\n};'
def lane_code():
    return CLOCK + '\n' + LANE + '\n' + VEL

# mrmustard 11-26 (stage 2): bass and melody notes on the same Faust clock. A part's first input pair carries the score
# (table index, value); the sequencer makes every lane's (freq, gate) the voice reads. Cell 2s: the step's note
# (midi + 256*(accent 1 + slide 2 + soft 4)), -1 = hold, 0 = rest; cell 2s+1: a chord's second note. q_ak/q_bk = bank/2.
def mel_code(K):
    on = 'on' if K == 1 else 'on & (chord | (cnt % 2 == j))'
    return f'''qmel{K}(wi, wv) = par(j, {K}, (fq(j), gt(j))) with {{
  org = select2(qinB, qA, qB); L = select2(qinB, qAL, qBL); bank = 2 * select2(qinB, qAk, qBk); n = select2(qinB, qAn, qBn);
  sw = int(nentry("q_sw", 0, 0, 20000, 1));
  p = qcnt - org;
  k = select2(p >= 0, -1 - int((-1 - p) / L), int(p / L));
  due = (p >= 0) & (p - k * L == (k % 2) * sw);
  widx = select2(wi < 0, int(min(4095, wi)), 4096);
  rd(c) = int(max(0, min(4095, bank + 2 * (max(0, k) % n) + c)));
  c0 = rwtable(4097, 0.0, widx, wv, rd(0)) * due; c1 = rwtable(4097, 0.0, widx, wv, rd(1)) * due;
  on = c0 > 0.5; hold = c0 < -0.5; chord = c1 > 0.5;
  fl = int(max(0, c0) / 256); m0 = max(0, c0) - fl * 256;
  acc = fl % 2; sl = int(fl / 2) % 2; sft = int(fl / 4) % 2;
  dur = L * select2(sft, 0.6, 0.32);
  g = select2(sft, 0.8 + 2 * acc, nentry("q_gg", 0.2, 0, 4, 0.001));
  cnt = (+(on)) ~ _;
  held(t, x) = select2(t, _, x) ~ _;
  onj(j) = {on};
  nj(j) = select2((j == 1) & chord, m0, c1);
  rem(j) = (\\(r).(select2(onj(j), select2(hold & (r > 0), max(r - 1, 0), r + L), dur))) ~ _;
  fq(j) = 440 * pow(2, (held(onj(j), nj(j)) - 69) / 12) * select2(held(onj(j), sl), 1, -1);
  gt(j) = (rem(j) > 0) * held(onj(j), g);
}};'''

