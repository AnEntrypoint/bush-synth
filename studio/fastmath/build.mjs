// studio/fastmath/build.mjs: the rack's math in wasm. Faust's wasm calls sin/cos/tan/tanh/exp/log/log10/pow as JS imports
// (148 calls a sample on the rack); these are the same functions as a wasm module the rack links instead, so every call
// stays inside wasm. f64 Horner/range-reduction, rounded to f32 like the JS path; out-of-range inputs fall back to Math.
const enc = { u(n) { const o = []; do { let b = n & 127; n >>>= 7; if (n) b |= 128; o.push(b); } while (n); return o; },
  s(n) { n = BigInt(n); const o = []; for (;;) { let b = Number(n & 127n); n >>= 7n; if ((n === 0n && !(b & 64)) || (n === -1n && (b & 64))) { o.push(b); return o; } o.push(b | 128); } } };
const str = (s) => [...enc.u(s.length), ...Buffer.from(s)];
const vec = (a) => [...enc.u(a.length), ...a.flat()];
const sec = (id, b) => [id, ...enc.u(b.length), ...b];
const F64 = 0x7c, F32 = 0x7d;
const k = (v) => { const b = Buffer.alloc(8); b.writeDoubleLE(v); return [0x44, ...b]; };
const I64 = (v) => [0x42, ...enc.s(v)];
const g = (i) => [0x20, i], st = (i) => [0x21, i], te = (i) => [0x22, i];
const op = { add: 0xa0, sub: 0xa1, mul: 0xa2, div: 0xa3, abs: 0x99, neg: 0x9a, nearest: 0x9e, min: 0xa4, max: 0xa5, lt: 0x63, gt: 0x64, ge: 0x66, copysign: 0xa6 };
const IF = (t) => [0x04, t], ELSE = [0x05], END = [0x0b], RET = [0x0f], call = (i) => [0x10, i];
const horner = (x, cs) => { let o = k(cs[cs.length - 1]); for (let i = cs.length - 2; i >= 0; i--) o = [...o, ...g(x), op.mul, ...k(cs[i]), op.add]; return o; };
const fact = (n) => { let r = 1; for (let i = 2; i <= n; i++) r *= i; return r; };
const types = [[[F32], [F32]], [[F32, F32], [F32]], [[F64], [F64]], [[F64, F64], [F64]]].map(([p, r]) => [0x60, ...vec(p.map((x) => [x])), ...vec(r.map((x) => [x]))]);
const imports = [["pow", 3], ["sin", 2], ["cos", 2], ["log", 2], ["tan", 2]];
const IMP = Object.fromEntries(imports.map(([n], i) => [n, i]));
const funcs = []; const FN = {};
const def = (name, type, locs, body, exp) => { FN[name] = imports.length + funcs.length; funcs.push({ name, type, locs, body, exp }); };
const LN2HI = 6.93147180369123816490e-01, LN2LO = 1.90821492927058770002e-10;
// exp64(x): locals 0 x, 1 n, 2 f
def("exp64", 2, [[0x7c, 2]], [...g(0), ...k(-700), op.max, ...k(709), op.min, ...te(0), ...k(Math.LOG2E), op.mul, op.nearest, ...st(1),
  ...g(0), ...g(1), ...k(LN2HI), op.mul, op.sub, ...g(1), ...k(LN2LO), op.mul, op.sub, ...st(2),
  ...horner(2, Array.from({ length: 8 }, (_, i) => 1 / fact(i))),
  ...g(1), 0xb0, ...I64(1023), 0x7c, ...I64(52), 0x86, 0xbf, op.mul]);
// log64(x): locals 0 x, 1 bits(i64), 2 e, 3 m, 4 s, 5 z
const logc = Array.from({ length: 5 }, (_, i) => 2 / (2 * i + 1));
def("log64", 2, [[0x7e, 1], [0x7c, 4]], [...g(0), ...k(0), op.gt, ...g(0), ...k(1e300), op.lt, 0x71, 0x45, ...IF(0x40), ...g(0), ...call(IMP.log), ...RET, ...END,
  ...g(0), 0xbd, ...st(1),
  ...g(1), ...I64(52), 0x88, ...I64(0x7ff), 0x83, 0xb9, ...k(1023), op.sub, ...st(2),
  ...g(1), ...I64(0xfffffffffffffn), 0x83, ...I64(0x3ff0000000000000n), 0x84, 0xbf, ...st(3),
  ...g(3), ...k(Math.SQRT2), op.gt, ...IF(0x40), ...g(3), ...k(0.5), op.mul, ...st(3), ...g(2), ...k(1), op.add, ...st(2), ...END,
  ...g(3), ...k(1), op.sub, ...g(3), ...k(1), op.add, op.div, ...te(4), ...g(4), op.mul, ...st(5),
  ...g(2), ...k(LN2HI), op.mul, ...g(4), ...horner(5, logc), op.mul, ...g(2), ...k(LN2LO), op.mul, op.add, op.add]);
// trig core: locals 0 x, 1 kq, 2 r, 3 z, 4 S, 5 C, 6 q(i64)
const P1 = 1.57079632673412561417e+00, P2 = 6.07710050650619224932e-11, P3 = 2.02226624879595063154e-21;
const Sc = Array.from({ length: 5 }, (_, i) => (i % 2 ? -1 : 1) / fact(2 * i + 1)), Cc = Array.from({ length: 6 }, (_, i) => (i % 2 ? -1 : 1) / fact(2 * i));
const red = (fb) => [...g(0), op.abs, ...k(1e5), op.lt, 0x45, ...IF(0x40), ...g(0), ...fb, ...RET, ...END,
  ...g(0), ...k(2 / Math.PI), op.mul, op.nearest, ...st(1),
  ...g(0), ...g(1), ...k(P1), op.mul, op.sub, ...g(1), ...k(P2), op.mul, op.sub, ...g(1), ...k(P3), op.mul, op.sub, ...te(2), ...g(2), op.mul, ...st(3),
  ...g(2), ...horner(3, Sc), op.mul, ...st(4), ...horner(3, Cc), ...st(5), ...g(1), 0xb0, ...I64(3), 0x83, ...st(6)];
const quad = (a, b, c, d) => [...g(6), ...I64(0), 0x51, ...IF(F64), ...a, ...ELSE, ...g(6), ...I64(1), 0x51, ...IF(F64), ...b, ...ELSE, ...g(6), ...I64(2), 0x51, ...IF(F64), ...c, ...ELSE, ...d, ...END, ...END, ...END];
const L = [[0x7c, 5], [0x7e, 1]];
const S = g(4), C = g(5), nS = [...g(4), op.neg], nC = [...g(5), op.neg];
def("sin64", 2, L, [...red(call(IMP.sin)), ...quad(S, C, nS, nC)]);
def("cos64", 2, L, [...red(call(IMP.cos)), ...quad(C, nS, nC, S)]);
def("tan64", 2, L, [...red(call(IMP.tan)), ...quad([...S, ...C, op.div], [...nC, ...S, op.div], [...S, ...C, op.div], [...nC, ...S, op.div])]);
// tanh64: locals 0 x, 1 a, 2 e
def("tanh64", 2, [[0x7c, 2]], [...g(0), op.abs, ...te(1), ...k(1e-8), op.lt, ...IF(0x40), ...g(0), ...RET, ...END,
  ...g(1), ...k(20), op.gt, ...IF(0x40), ...k(1), ...g(0), op.copysign, ...RET, ...END,
  ...g(1), ...k(2), op.mul, ...call(FN.exp64), ...te(2), ...k(1), op.sub, ...g(2), ...k(1), op.add, op.div, ...g(0), op.copysign]);
const w1 = (name, f) => def("_" + name + "f", 0, [], [...g(0), 0xbb, ...f, 0xb6], true);
w1("sin", call(FN.sin64)); w1("cos", call(FN.cos64)); w1("tan", call(FN.tan64)); w1("tanh", call(FN.tanh64));
w1("exp", call(FN.exp64)); w1("log", call(FN.log64)); w1("log10", [...call(FN.log64), ...k(Math.LOG10E), op.mul]);
// powf(a, b): a > 0 finite -> exp(b*log a); else Math.pow
const F32K = (v) => [0x43, ...Buffer.from(new Float32Array([v]).buffer)];
def("_powf", 1, [], [...g(0), ...F32K(0), 0x5e, ...g(0), ...F32K(1e30), 0x5d, 0x71,
  ...IF(F64), ...g(1), 0xbb, ...g(0), 0xbb, ...call(FN.log64), op.mul, ...call(FN.exp64), ...ELSE, ...g(0), 0xbb, ...g(1), 0xbb, ...call(IMP.pow), ...END, 0xb6], true);
const mod = [0, 0x61, 0x73, 0x6d, 1, 0, 0, 0,
  ...sec(1, vec(types)),
  ...sec(2, vec(imports.map(([n, t]) => [...str("env"), ...str(n), 0, ...enc.u(t)]))),
  ...sec(3, vec(funcs.map((f) => enc.u(f.type)))),
  ...sec(7, vec(funcs.filter((f) => f.exp).map((f) => [...str(f.name), 0, ...enc.u(FN[f.name])]))),
  ...sec(10, vec(funcs.map((f) => { const b = [...vec(f.locs.map(([t, n]) => [...enc.u(n), t])), ...f.body, 0x0b]; return [...enc.u(b.length), ...b]; })))];
export const FASTMATH = Uint8Array.from(mod);
if (import.meta.url === "file://" + process.argv[1]) {
  const m = new WebAssembly.Module(FASTMATH); const E = new WebAssembly.Instance(m, { env: { pow: Math.pow, sin: Math.sin, cos: Math.cos, log: Math.log, tan: Math.tan } }).exports;
  console.log("exports", Object.keys(E).join(" "), "bytes", FASTMATH.length, "b64", Buffer.from(FASTMATH).toString("base64").length);
  const f32 = Math.fround, ulp = (v) => { const a = new Float32Array([v]), b = new Uint32Array(a.buffer); b[0]++; return Math.abs(a[0] - v) || 1e-45; };
  const test = (n, fj, gen, ar = 1) => { let worst = 0, bad = 0; for (let i = 0; i < 300000; i++) { const a = f32(gen()), b = f32(gen()); const r1 = f32(fj(a, b)), r2 = ar === 1 ? E[n](a) : E[n](a, b);
    if (Object.is(r1, r2) || (isNaN(r1) && isNaN(r2))) continue; const u = Math.abs(r1 - r2) / ulp(r1); if (u > worst) worst = u; if (u > 1) bad++; } console.log(n, "worst f32 ulps", worst.toFixed(2), "cases >1ulp", bad); };
  const R = (lo, hi) => () => lo + Math.random() * (hi - lo);
  test("_sinf", Math.sin, R(-200, 200)); test("_cosf", Math.cos, R(-200, 200)); test("_tanf", Math.tan, R(-1.5, 1.5));
  test("_tanhf", Math.tanh, R(-12, 12)); test("_expf", Math.exp, R(-80, 80)); test("_logf", Math.log, () => Math.exp(R(-60, 60)()));
  test("_log10f", Math.log10, () => Math.exp(R(-30, 30)())); test("_powf", Math.pow, () => Math.exp(R(-5, 5)()), 2);
  test("_tanhf", Math.tanh, R(-0.01, 0.01)); test("_powf", Math.pow, R(-3, 3), 2);
  console.log("edge", E._expf(1000), E._expf(-1000), E._logf(0), E._logf(-1), E._powf(0, 2), E._powf(-2, 3), E._tanhf(50), E._sinf(1e7), E._tanf(Math.PI / 2));
}
// PROBE: imports env._sinf, exports run(n) = n calls summed. The rack times Math.sin against FASTMATH's _sinf through it
// once at start and links the faster one: V8 (Chrome) gains ~22% on the whole rack, JavaScriptCore (Safari) is faster on Math.
const pb = [0, 0x61, 0x73, 0x6d, 1, 0, 0, 0,
  ...sec(1, vec([[0x60, 1, F32, 1, F32], [0x60, 1, 0x7f, 1, F32]])),
  ...sec(2, vec([[...str("env"), ...str("_sinf"), 0, 0]])),
  ...sec(3, vec([[1]])),
  ...sec(7, vec([[...str("run"), 0, 1]])),
  ...sec(10, vec([(() => { const b = [1, 1, F32, 0x02, 0x40, 0x03, 0x40, 0x20, 0, 0x45, 0x0d, 1, 0x20, 1, 0x20, 0, 0xb2, 0x10, 0, 0x92, 0x21, 1, 0x20, 0, 0x41, 1, 0x6b, 0x21, 0, 0x0c, 0, 0x0b, 0x0b, 0x20, 1, 0x0b]; return [...enc.u(b.length), ...b]; })()]))];
export const PROBE = Uint8Array.from(pb);
if (process.argv.includes("--write")) (await import("fs")).writeFileSync(new URL("./fastmath.json", import.meta.url), JSON.stringify({ fastmath: Buffer.from(FASTMATH).toString("base64"), probe: Buffer.from(PROBE).toString("base64") }) + "\n");
