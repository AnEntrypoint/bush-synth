import { createClock } from "./clock.js";
import { Director } from "./director.js";
import * as gen from "./gen/index.js";
import * as psy from "./gen/psy.js";
import * as plan from "./gen/plan.js";

const DATA = "scripts/lib/data/";
export const STEPS = 16;

export const BUS_KNOBS = {
  cm: { min: 0, max: 1, label: "cm" },
  cthr: { min: -60, max: 0, label: "cthr (dB)" },
  dub_hi: { min: 800, max: 12000, label: "dub hi (Hz)" },
  dub_lo: { min: 40, max: 2000, label: "dub lo (Hz)" },
  lead_db: { min: -24, max: 0, label: "lead (dB)" },
  lead_hi: { min: 1000, max: 12000, label: "lead hi (Hz)" },
  lead_lo: { min: 200, max: 4000, label: "lead lo (Hz)" },
  warp: { min: 0, max: 1, label: "warp (delay bend)" },
};

export async function loadSong(base = "") {
  const get = (name) => fetch(base + name).then((r) => {
    if (!r.ok) throw new Error(name + " " + r.status);
    return r.json();
  });
  const [guide, kits, snares, bands] = await Promise.all([
    get(DATA + "guide.json"), get(DATA + "kits.json"), get(DATA + "snares.json"), get(DATA + "live-band.json"),
  ]);
  return { guide, kits, snares, bands };
}

export const freshMix = () => ({
  master: { gain: 1, mute: false },
  kit: 1,
  bass: 1,
  mute: { kit: false, bass: false },
  parts: {},
  muteParts: {},
  solo: new Set(),
  drums: {},
  drumSolo: new Set(),
  drumKeys: {},
  partKeys: {},
  bus: {},
  dub: {},
  air: null,
  stepMask: {},
  partMask: {},
});

const round = (x) => Math.round(x * 1e4) / 1e4;
const round2 = (x) => Math.round(x * 100) / 100;
const sig = (p) => JSON.stringify([p.bass, p.parts]);

const scaleP = (p, keys) => {
  const o = { ...p };
  for (const k in keys) if (typeof o[k] === "number") o[k] = o[k] * keys[k];
  return o;
};

const maskBars = (bars, mask) => {
  if (!Array.isArray(bars) || !Array.isArray(mask) || mask.every((on) => on !== false)) return bars;
  return bars.map((bar) => {
    if (typeof bar !== "string") return bar;
    return bar.split(/\s+/).map((t, i) => (mask[i % STEPS] === false ? "." : t)).join(" ");
  });
};

export const maskPattern = (pattern, mask) => {
  if (typeof pattern !== "string" || !Array.isArray(mask) || mask.every((on) => on !== false)) return pattern;
  return pattern.split(/\s+/).map((t, i) => (mask[i % STEPS] === false ? "." : t)).join(" ");
};

const mapTrack = (track, factor, keys) => {
  const out = {};
  for (const tok in track) {
    const v = track[tok];
    if (tok === "fx" || !Array.isArray(v)) {
      out[tok] = v;
      continue;
    }
    out[tok] = v.map((e) => {
      if (!e || typeof e !== "object") return e;
      const o = { ...e };
      if (typeof e.g === "number") o.g = round(e.g * factor);
      if (e.p) o.p = scaleP(e.p, keys);
      return o;
    });
  }
  return out;
};

export class Engine {
  constructor({ ctx, rack, song, mix = freshMix() }) {
    this.ctx = ctx;
    this.rack = rack;
    this.guide = song.guide;
    this.clock = createClock({ plan: plan.plan, resolve: plan.resolve });
    this.director = new Director({
      bands: song.bands,
      gen: { plan: gen.plan, section: gen.section, sweepAt: psy.sweepAt },
      kits: song.kits,
      snares: song.snares,
    });
    this.t0 = ctx.currentTime;
    this.offset = 0;
    this.playing = false;
    this.api = null;
    this.kitVersion = 0;
    this.lastKit = null;
    this.sent = null;
    this.sentPlaying = null;
    this.G = null;
    this.live = null;
    this.mix = mix;
    this.upcomingCache = { key: null, list: [] };
    this.master = ctx.createGain();
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.volume = ctx.createGain();
    this.master.connect(this.analyser);
    this.analyser.connect(this.volume);
    this.volume.connect(ctx.destination);
    this.recDest = ctx.createMediaStreamDestination();
    this.volume.connect(this.recDest);
    this.recorder = null;
    this.timer = null;
    this.applyVolume();
  }

  get elapsed() {
    return this.ctx.currentTime - this.t0;
  }

  get clockNow() {
    return this.elapsed + this.offset;
  }

  applyVolume() {
    const m = this.mix.master;
    this.volume.gain.value = m.mute ? 0 : m.gain;
  }

  start() {
    this.playing = true;
    this.ctx.resume?.();
    this.timer ??= setInterval(() => this.tick(), 100);
    this.tick();
  }

  stop() {
    this.playing = false;
    this.tick();
  }

  refresh() {
    this.sent = null;
    this.applyVolume();
  }

  jumpTo(startSec) {
    this.offset = startSec - this.elapsed;
    this.refresh();
    this.tick();
  }

  upcoming(n = 8) {
    const G = this.G;
    if (!G) return [];
    const key = G.n + "|" + G.cur.idx;
    if (this.upcomingCache.key === key && this.upcomingCache.list.length >= n + 1) return this.upcomingCache.list.slice(0, n + 1);
    const list = [G.cur, G.next];
    let idx = G.next.idx + 1, bar0 = G.next.bar0 + G.next.bars, start = G.next.start + (G.next.bars * 240) / G.next.bpm;
    while (list.length < n + 1) {
      const p = plan.plan(G.guide, idx, bar0);
      list.push({ idx, name: p.name, bars: p.bars, bar0, energy: round2(p.energy), bpm: p.bpm, mood: p.mood ?? null, start: round(start) });
      start += (p.bars * 240) / p.bpm;
      bar0 += p.bars;
      idx += 1;
    }
    this.upcomingCache = { key, list };
    return list.slice(0, n + 1);
  }

  partOn(id) {
    const m = this.mix;
    return m.solo.size ? m.solo.has(id) : !m.muteParts[id];
  }

  mixKit(k) {
    const m = this.mix;
    const anySolo = m.drumSolo.size > 0;
    const hits = {};
    for (const id in k.hits ?? {}) {
      const d = m.drums[id] ?? {};
      const on = anySolo ? m.drumSolo.has(id) : !d.mute;
      hits[id] = mapTrack(k.hits[id], (d.gain ?? 1) * (on ? 1 : 0), m.drumKeys[id] ?? {});
    }
    const window = (w) => {
      if (!w?.tracks) return w;
      const tracks = {};
      for (const id in w.tracks) tracks[id] = maskBars(w.tracks[id], m.stepMask[id]);
      return { ...w, tracks };
    };
    const out = {
      ...k,
      hits,
      A: window(k.A),
      B: window(k.B),
      gain: round((k.gain ?? 1) * m.kit * (m.mute.kit ? 0 : 1)),
      bus: { ...(k.bus ?? {}), ...m.bus },
    };
    if (m.air != null) out.air = m.air;
    if (m.dub.fb != null || m.dub.time != null || m.bus.warp != null) {
      out.dub = { ...(k.dub ?? {}) };
      if (m.dub.fb != null) out.dub.fb = m.dub.fb;
      if (m.dub.time != null) out.dub.time = m.dub.time;
      if (m.bus.warp != null) out.dub.warp = m.bus.warp;
    }
    return out;
  }

  mixed(p) {
    const m = this.mix;
    const kit = p.kit ? this.mixKit(p.kit) : p.kit;
    const bass = p.bass ? { ...p.bass, gain: round((p.bass.gain ?? 0) * m.bass * (m.mute.bass ? 0 : 1)) } : p.bass;
    const parts = (p.parts ?? []).map((q) => {
      const o = { ...q, gain: round((q.gain ?? 0) * (m.parts[q.id] ?? 1) * (this.partOn(q.id) ? 1 : 0)) };
      if (m.partMask[q.id]) o.pattern = maskPattern(q.pattern, m.partMask[q.id]);
      for (const k in m.partKeys[q.id] ?? {}) o[k] = m.partKeys[q.id][k];
      return o;
    });
    return { kit, bass, parts };
  }

  tick() {
    const el = this.clockNow;
    const { G } = this.clock.tick(el, this.guide);
    this.G = G;
    const r = this.director.step({ G, m: { at: 0 }, now: el * 1000 });
    this.live = r.live ?? this.live;
    const p = this.director.params;
    if (!p.kit) return;
    if (p.kit !== this.lastKit) {
      this.lastKit = p.kit;
      this.kitVersion++;
    }
    if (!this.api) {
      this.api = this.rack.setup({
        ctx: this.ctx, out: this.master, roomNow: () => this.clockNow * 1000,
        params: this.mixed(p), paused: !this.playing,
      });
      this.sent = this.kitVersion + sig(p);
      this.sentPlaying = this.playing;
      return;
    }
    const key = this.kitVersion + sig(p) + JSON.stringify(this.mix.partMask) + JSON.stringify(this.mix.stepMask);
    if (key !== this.sent || this.playing !== this.sentPlaying) {
      this.api.update(this.mixed(p), !this.playing);
      this.sent = key;
      this.sentPlaying = this.playing;
    }
  }

  meter() {
    const td = new Float32Array(this.analyser.fftSize);
    this.analyser.getFloatTimeDomainData(td);
    let peak = 0, acc = 0;
    for (const x of td) {
      const a = Math.abs(x);
      if (a > peak) peak = a;
      acc += x * x;
    }
    const db = (v) => (v > 0 ? round(20 * Math.log10(v)) : -120);
    return { peakDb: db(peak), rmsDb: db(Math.sqrt(acc / td.length)) };
  }

  startRecording() {
    if (this.recorder) return false;
    const type = MediaRecorder.isTypeSupported("audio/webm;codecs=opus") ? "audio/webm;codecs=opus" : "audio/webm";
    const chunks = [];
    this.recorder = new MediaRecorder(this.recDest.stream, { mimeType: type });
    this.recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    this.recordedDone = new Promise((resolve) => {
      this.recorder.onstop = () => {
        resolve(new Blob(chunks, { type }));
        this.recorder = null;
      };
    });
    this.recorder.start(1000);
    return true;
  }

  async stopRecording() {
    if (!this.recorder) return null;
    const done = this.recordedDone;
    this.recorder.stop();
    return done;
  }

  status() {
    const G = this.G;
    return {
      playing: this.playing,
      elapsed: this.elapsed,
      clock: this.clockNow,
      offset: this.offset,
      cur: G?.cur ?? null,
      next: G?.next ?? null,
      live: this.live ?? null,
      rack: this.api ? this.api.readout() : null,
      meter: this.meter(),
      recording: !!this.recorder,
      origin: this.director.params.kit?.A?.origin ?? null,
    };
  }

  dispose() {
    clearInterval(this.timer);
    this.api?.dispose();
    this.api = null;
  }
}
