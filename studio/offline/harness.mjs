// offline: the real rack.program.js setup() + its worklet, on a virtual clock, fake WebAudio graph
Object.defineProperty(globalThis, "navigator", { value: { hardwareConcurrency: +(process.env.CORES || 8) }, configurable: true });
const SR = 48000, B = 128;
const realImm = setImmediate;
let vnow = 0; const timers = []; let tid = 1;
globalThis.setTimeout = (f, ms = 0) => { const id = tid++; timers.push({ id, at: vnow + ms, f }); return id; };
globalThis.setInterval = (f, ms) => { const id = tid++; timers.push({ id, at: vnow + ms, f, every: ms }); return id; };
globalThis.clearTimeout = globalThis.clearInterval = (id) => { const i = timers.findIndex((t) => t.id === id); if (i >= 0) timers.splice(i, 1); };
const DATE0 = 1764060000000; Date.now = () => DATE0 + vnow;
globalThis.sampleRate = SR; globalThis.currentTime = 0;
const blobs = new Map(); URL.createObjectURL = (b) => { const u = "blob:" + blobs.size; blobs.set(u, b); return u; };
let pendingPort = null; const procs = {};
globalThis.AudioWorkletProcessor = class { constructor() { this.port = pendingPort; } };
globalThis.registerProcessor = (n, C) => { procs[n] = C; };
const queue = [];
function mkPorts() { const a = { onmessage: null }, b = { onmessage: null };
  a.postMessage = (m) => queue.push(() => b.onmessage && b.onmessage({ data: m }));
  b.postMessage = (m) => queue.push(() => a.onmessage && a.onmessage({ data: m })); return [a, b]; }
const logs = [];
console.warn = (...a) => logs.push([(vnow / 1000).toFixed(2), a.join(" ")]);
class Param { constructor(v) { this.value = v; } setTargetAtTime(v) { this.value = v; } }
class N { constructor() { this.gain = new Param(1); this.delayTime = new Param(0); this.frequency = new Param(0); this.threshold = new Param(0); this.knee = new Param(0); this.ratio = new Param(0); this.attack = new Param(0); this.release = new Param(0); this.outs = []; }
  connect(d, o) { this.outs.push([d, o]); return d; } disconnect() { this.outs = []; this.dead = true; } }
const racks = []; let cur = null;
const nodes = [];
const mkCtx = (cur) => ({ sampleRate: SR, state: "running", get currentTime() { return globalThis.currentTime; },
  createGain() { const g = new N(); cur.gains.push(g); return g; }, createAnalyser() { const a = new N(); a.getFloatTimeDomainData = (buf) => { const r = a.rack; buf.fill(0); if (r) for (let i = 0; i < buf.length; i++) buf[i] = r.lastOut[i % r.lastOut.length]; }; a.rack = cur; return a; },
  createConvolver: () => new N(), createBiquadFilter: () => new N(), createDelay: () => new N(), createDynamicsCompressor: () => new N(), createWaveShaper: () => new N(),
  createBuffer: (c, n) => ({ getChannelData: () => new Float32Array(n) }),
  audioWorklet: { addModule: async (u) => { const src = await blobs.get(u).text(); new Function(src)(); } }, resume: async () => {}, __coralRacks: SHARED.racks, __coralLive: SHARED.live, rk: cur });
const SHARED = { racks: {}, live: new Set() };
globalThis.AudioWorkletNode = class extends N { constructor(c, name, opts) { super(); const [mp, pp] = mkPorts(); pendingPort = pp; this.port = mp; this.proc = new procs[name](); this.rack = c.rk; this.rack.node = this; nodes.push(this); } };
const M = await import(process.env.RACKFILE ? process.env.RACKFILE : "../../scripts/live/rack-next.program.js");
const roomNow = () => ROOM0 + vnow;
let ROOM0 = 0;
export function startRack(params, label) {
  cur = { gains: [], label, lastOut: new Float32Array(B), node: null };
  const ctx = mkCtx(cur); const api = M.setup({ ctx, out: new N(), roomNow, params, paused: false });
  cur.api = api; racks.push(cur); const r = cur; cur = null; return r;
}
export const flush = async () => { for (let k = 0; k < 4; k++) { while (queue.length) queue.shift()(); await new Promise((r) => realImm(r)); } };
export function setRoom0(v) { ROOM0 = v; }
export async function run(seconds, onSecond) {
  const blocks = Math.round(seconds * SR / B); const meter = [];
  let acc = 0, n = 0;
  for (let b = 0; b < blocks; b++) {
    vnow += B / SR * 1000; globalThis.currentTime += B / SR;
    timers.sort((a, c) => a.at - c.at);
    while (timers.length && timers[0].at <= vnow) { const t = timers.shift(); if (t.every) timers.push({ ...t, at: t.at + t.every }); try { t.f(); } catch (e) { logs.push([(vnow/1000).toFixed(2), "timer err " + e.message]); } }
    if (b % 8 === 0) await flush(); else while (queue.length) queue.shift()();
    let mix = 0;
    for (const r of racks) { const nd = r.node; if (!nd || nd.dead || !nd.proc) continue;
      const outs = Array.from({ length: 5 }, () => [new Float32Array(B), new Float32Array(B)]);
      let alive; try { alive = nd.proc.process([], outs, {}); } catch (e) { logs.push([(vnow/1000).toFixed(2), r.label + " process threw " + e.message]); nd.dead = true; continue; }
      const fade = r.gains[0].gain.value, kg = r.gains[1]?.gain.value ?? 1;
      for (let i = 0; i < B; i++) { const s = ((outs[0][0][i] + outs[1][0][i] + outs[2][0][i]) * kg + outs[3][0][i] + outs[4][0][i]) * fade; r.lastOut[i] = s; (r.lastRoom ??= new Float32Array(B))[i] = outs[1][0][i]; (r.lastDry ??= new Float32Array(B))[i] = outs[0][0][i]; (r.lastOutR ??= new Float32Array(B))[i] = ((outs[0][1][i] + outs[1][1][i] + outs[2][1][i]) * kg + outs[3][1][i] + outs[4][1][i]) * fade; acc += s * s; }
      n += B; }
    if ((b + 1) % Math.round(SR / B) === 0) { const db = 10 * Math.log10(acc / Math.max(1, n) + 1e-20); meter.push(Math.round(db)); acc = 0; n = 0; onSecond && onSecond(vnow / 1000); }
  }
  return meter;
}
export { logs, racks, vnow };
export const now = () => vnow;
