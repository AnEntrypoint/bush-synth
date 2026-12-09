import sys
import dawdreamer as dd
B = dd.faust.box
sys.setrecursionlimit(1000000)
def guarded(bx):
    G = B.boxFromDSP('process = \\(x).(select2(hslider("nofma_guard",0,0,1,1), x, 0.0));')
    memo = {}; stats = {'mul': 0}
    def w(b):
        k = id(b)
        h = memo.get(k)
        if h is not None: return h[1]
        r = b
        t = B.isBoxSeq(b)
        if t[0]: r = B.boxSeq(w(t[1]), w(t[2]))
        else:
            t = B.isBoxPar(b)
            if t[0]: r = B.boxPar(w(t[1]), w(t[2]))
            else:
                t = B.isBoxSplit(b)
                if t[0]: r = B.boxSplit(w(t[1]), w(t[2]))
                else:
                    t = B.isBoxMerge(b)
                    if t[0]: r = B.boxMerge(w(t[1]), w(t[2]))
                    else:
                        t = B.isBoxRec(b)
                        if t[0]: r = B.boxRec(w(t[1]), w(t[2]))
                        else:
                            t = B.isBoxPrim2(b)
                            if t[0] and t[1] == '*': r = B.boxSeq(b, G); stats['mul'] += 1
        memo[k] = (b, r); return r
    return w(bx), stats
if __name__ == '__main__':
    import numpy as np
    a = np.float32(1 + 2**-12); x = np.full((2, 128), a, np.float32); x[1] = -np.float32(1 + 2**-11)
    with dd.faust.FaustContext():
        bx = B.boxFromDSP('import("stdfaust.lib");\nprocess = _,_ : \\(a,c).(a*a + c) : +~*(0.5);')
        print('tuple seq', [type(v).__name__ for v in B.isBoxSeq(bx)])
        g, st = guarded(bx); print('guarded muls', st)
        e = dd.RenderEngine(48000, 128); pb = e.make_playback_processor('pb', x); fp = e.make_faust_processor('f')
        print('compile', fp.compile_box(g, ['-ftz', '2', '-es', '1']) if 'argv' in (fp.compile_box.__doc__ or '') else fp.compile_box(g))
        e.load_graph([(pb, []), (fp, ['pb'])]); e.render(128 / 48000); print('out', e.get_audio()[0][:3], 'expect 0, 0, 0 (fused would be 5.96e-8...)')
