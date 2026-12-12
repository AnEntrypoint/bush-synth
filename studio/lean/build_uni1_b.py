import os, sys, runpy, importlib
HERE = os.path.dirname(os.path.abspath(__file__)); STUDIO = os.path.dirname(HERE); ROOT = os.path.dirname(STUDIO)
sys.path[:0] = [os.path.join(STUDIO, 'inst'), STUDIO, HERE]
import uni_next
lean = importlib.import_module('uni1_b').lean
_orig = uni_next.faust_code_ctl
def _ctl(K, tier=0, fixed=()):
    s = _orig(K, tier, fixed)
    return lean(s) if fixed is uni_next.ACID_FIXED else s
uni_next.faust_code_ctl = _ctl
assert os.environ.get('RACK_NEXT_OUT') and os.environ.get('RACK_SLOT_CACHE'), 'set RACK_NEXT_OUT and RACK_SLOT_CACHE to scratch paths'
runpy.run_path(os.path.join(STUDIO, 'rack.py'), run_name='__main__')
