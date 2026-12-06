import { createClock } from "./clock.js";
import { Director } from "./director.js";
import * as gen from "./gen/index.js";
import * as psy from "./gen/psy.js";
import * as plan from "./gen/plan.js";

const DATA = "scripts/lib/data/";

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

export const freshMix = () => ({ kit: 1, bass: 1, parts: {}, mute: { kit: false, bass: false, parts: {} }, solo: new Set() });

const sig = (p) => JSON.stringify([p.bass, p.parts]);
const round = (x) => Math.round(x * 1e4) / 1e4;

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
    this.playing = false;
    this.api = null;
    this.kitVersion = 0;
    this.lastKit = null;
    this.sent = null;
    this.sentPlaying = null;
    this.G = null;
    this.mix = mix;
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    this.master = ctx.createGain();
    this.master.connect(this.analyser);
    this.analyser.connect(ctx.destination);
    this.timer = null;
  }

  get elapsed() {
    return this.ctx.currentTime - this.t0;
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
  }

  partOn(id) {
    const { solo, mute } = this.mix;
    return solo.size ? solo.has(id) : !mute.parts[id];
  }

  mixed(p) {
    const m = this.mix;
    const kit = p.kit ? { ...p.kit, gain: round((p.kit.gain ?? 1) * m.kit * (m.mute.kit ? 0 : 1)) } : p.kit;
    const bass = p.bass ? { ...p.bass, gain: round((p.bass.gain ?? 0) * m.bass * (m.mute.bass ? 0 : 1)) } : p.bass;
    const parts = (p.parts ?? []).map((q) => ({
      ...q,
      gain: round((q.gain ?? 0) * (m.parts[q.id] ?? 1) * (this.partOn(q.id) ? 1 : 0)),
    }));
    return { kit, bass, parts };
  }

  tick() {
    const el = this.elapsed;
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
        ctx: this.ctx, out: this.master, roomNow: () => this.elapsed * 1000,
        params: this.mixed(p), paused: !this.playing,
      });
      this.sent = this.kitVersion + sig(p);
      this.sentPlaying = this.playing;
      return;
    }
    const key = this.kitVersion + sig(p);
    if (key !== this.sent || this.playing !== this.sentPlaying) {
      this.api.update(this.mixed(p), !this.playing);
      this.sent = key;
      this.sentPlaying = this.playing;
    }
  }

  status() {
    const G = this.G;
    return {
      playing: this.playing,
      elapsed: this.elapsed,
      cur: G?.cur ?? null,
      next: G?.next ?? null,
      mood: G?.cur?.mood ?? null,
      live: this.live ?? null,
      rack: this.api ? this.api.readout() : null,
    };
  }

  dispose() {
    clearInterval(this.timer);
    this.api?.dispose();
    this.api = null;
  }
}
