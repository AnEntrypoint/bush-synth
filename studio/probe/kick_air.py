import sys, os, numpy as np, dawdreamer as dd
from scipy import signal
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'inst')); import kit as KIT
SR = 48000
def db(x): return 20 * np.log10(max(float(np.sqrt(np.mean(np.square(x)))), 1e-9))
def render(air, af, click, cms=1.5):
    src = KIT.KICK_WIDE_DSP.replace('process = ', 'kar = hslider("xar",0,0,1,0.001); kaf = hslider("xaf",4000,200,12000,0.01);\nkair(x) = x + kar*2.5*(no.noise*(abs(x) : an.amp_follower_ar(0.03, 0.09)) : fi.bandpass(1, kaf*0.6, min(ma.SR*0.45, kaf*1.6)));\nprocess = ').replace(' <: _,_;', ' : kair <: _,_;')
    e = dd.RenderEngine(SR, 128); f = e.make_faust_processor('k'); f.set_dsp_string(src); assert f.compile(); e.load_graph([(f, [])])
    n = int(SR * 0.45); g = np.zeros(n, np.float32); g[:64] = 1; f.set_automation('/dawdreamer/gate', g)
    for k, v in dict(tune=47, pe=5.2, pt=0.017, d=0.196, click=click, tone=0.39, shape=2.24, knock=1.04, sat=1.48, chz=2440, cms=cms, xar=air, xaf=af).items(): f.set_automation('/dawdreamer/' + k, np.full(n, v, np.float32))
    e.render(0.45); x = np.asarray(e.get_audio())[0]; hi = signal.sosfilt(signal.butter(4, 1500, 'high', fs=SR, output='sos'), x)
    return db(hi[int(.02 * SR):int(.15 * SR)]) - db(x[:int(.15 * SR)]), db(hi[:int(.008 * SR)]) - db(x[:int(.05 * SR)])
for name, air, af, click, cms in (('before: analog material, click 0.26', 0.15, 5000, 0.26, 2.4), ('before: skin material', 0.35, 1800, 0.26, 2.4), ('before: wood material, click 0.55 6 ms', 0.25, 2500, 0.55, 6), ('now: clean, click 0.2', 0.0, 5000, 0.2, 2.4)):
    a, c = render(air, af, click, cms); print(f"{name:40s} noise above 1.5 kHz, 20-150 ms after the hit: {a:6.1f} dB against the kick | first 8 ms: {c:6.1f} dB")
