import glob, os, shutil, subprocess, sys, time, hashlib
whl = glob.glob('/kaggle/input/**/*.whl', recursive=True)[0]
subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', '--force-reinstall', '--no-deps', whl], check=True)
import dawdreamer as dd
import numpy as np
print('python', sys.version.split()[0], 'dawdreamer', dd.__file__, flush=True)
src = glob.glob('/kaggle/input/**/studio', recursive=True)[0]
root = os.path.dirname(src)
dst = '/kaggle/working/bush-synth'
shutil.rmtree(dst, ignore_errors=True)
shutil.copytree(root, dst, ignore=shutil.ignore_patterns('__pycache__'))
os.chdir(dst)
engine = dd.RenderEngine(48000, 512)
synth = engine.make_faust_processor('tone')
synth.set_dsp_string('import("stdfaust.lib"); process = os.osc(440) * 0.3 <: _, _;')
engine.load_graph([(synth, [])])
engine.render(1.0)
audio = engine.get_audio()
print('smoke render', audio.shape, 'peak', float(np.abs(audio).max()), flush=True)
t0 = time.time()
r = subprocess.run([sys.executable, 'studio/wasm.py'], capture_output=True, text=True)
print('wasm.py exit', r.returncode, 'seconds', round(time.time() - t0, 1), flush=True)
print(r.stdout[-4000:], flush=True)
print(r.stderr[-4000:], flush=True)
out = '/kaggle/working/out'
os.makedirs(out, exist_ok=True)
for f in ['scripts/preview.program.js', 'studio/voices.json']:
    if os.path.exists(f):
        shutil.copy(f, out)
        print(f, hashlib.sha256(open(f, 'rb').read()).hexdigest(), flush=True)
