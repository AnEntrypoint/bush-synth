import { loadSong, Engine, freshMix, BUS_KNOBS } from "../scripts/live/engine.js";

const jsonOut = (v) => JSON.stringify(v, (k, x) => (x instanceof Set ? [...x] : x === undefined ? "undefined" : x), 2);

const $ = (id) => document.getElementById(id);
const fmt = (s) => {
  const t = Math.max(0, Math.floor(s));
  return String(Math.floor(t / 60)).padStart(2, "0") + ":" + String(t % 60).padStart(2, "0");
};
const kb = (n) => (n / 1024).toFixed(0) + " KB";
const r2 = (x) => Math.round(x * 100) / 100;
const BUS_DEFAULT = { cm: 0.16, cthr: -30, dub_hi: 2900, dub_lo: 280, lead_db: -3, lead_hi: 4000, lead_lo: 800, warp: 0 };
const PART_SKIP = new Set(["id", "gain", "rest_s", "bpm", "swing", "origin", "pattern", "playing", "mods", "voice", "fallback"]);
const NON_TRACK = new Set(["fx"]);
const PRESET_KEY = "bush-synth-preset-pending";

const ui = { song: null, rack: null, engine: null, ctx: null, mix: freshMix(), drumRows: new Map(), partRows: new Map(), defaults: new Map(), grids: new Map(), arrangeKey: null };

function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "text") n.textContent = v;
    else if (k === "cls") n.className = v;
    else if (k.startsWith("on")) n[k] = v;
    else n.setAttribute(k, v);
  }
  n.append(...kids);
  return n;
}

function slider({ label, min, max, step = 0.01, value, onInput, onReset }) {
  const input = el("input", { type: "range", min, max, step, value, "aria-label": label });
  const out = el("output", { text: (+value).toFixed(2) });
  const set = (v) => { input.value = v; out.textContent = (+v).toFixed(2); };
  input.oninput = () => { out.textContent = (+input.value).toFixed(2); onInput(+input.value); };
  const row = el("label", { cls: "ctl" }, el("span", { text: label }), input, out);
  return { row, input, out, set };
}

function toggle(label, pressed, onClick) {
  const b = el("button", { cls: "toggle mute", "aria-pressed": String(!!pressed), text: label });
  b.onclick = () => {
    const on = b.getAttribute("aria-pressed") !== "true";
    b.setAttribute("aria-pressed", String(on));
    onClick(on);
  };
  return b;
}

function setupSteer(guide) {
  const now = (guide.now ??= {});
  now.mix ??= { kit: 1, bass: 1, parts: 1 };
  const box = $("steer-controls");
  const mood = el("select", { "aria-label": "mood" }, new Option("auto", "auto"), ...Object.keys(now.moods ?? {}).map((k) => new Option(k, k)));
  mood.value = now.mood && now.moods?.[now.mood] ? now.mood : "auto";
  mood.onchange = () => { if (mood.value === "auto") delete now.mood; else now.mood = mood.value; };
  box.append(el("label", { cls: "ctl" }, el("span", { text: "mood" }), mood, el("output", { text: "" })));
  const pair = Array.isArray(now.arc_bars) ? now.arc_bars : [216, 280];
  now.arc_bars = pair;
  const lo = el("input", { type: "number", min: 16, max: 512, step: 8, "aria-label": "arc bars low" });
  const hi = el("input", { type: "number", min: 16, max: 512, step: 8, "aria-label": "arc bars high" });
  lo.value = String(pair[0]);
  hi.value = String(pair[1]);
  lo.onchange = () => { now.arc_bars[0] = +lo.value; };
  hi.onchange = () => { now.arc_bars[1] = +hi.value; };
  box.append(el("label", { cls: "ctl" }, el("span", { text: "arc bars" }), el("div", { cls: "row" }, lo, hi), el("output", { text: "min / max" })));
  const specs = [
    ["mood blend", 0, 1, now.mood_blend ?? 0.5, (v) => (now.mood_blend = v)],
    ["arc stretch", 0, 1, now.arc_stretch ?? 0.35, (v) => (now.arc_stretch = v)],
    ["kit level", 0, 3, now.mix.kit ?? 1, (v) => (now.mix.kit = v)],
    ["bass level", 0, 3, now.mix.bass ?? 1, (v) => (now.mix.bass = v)],
    ["parts level", 0, 3, now.mix.parts ?? 1, (v) => (now.mix.parts = v)],
  ];
  for (const [label, min, max, value, apply] of specs) box.append(slider({ label, min, max, value, onInput: apply }).row);
}

function setupMaster() {
  const m = ui.mix.master;
  const box = $("master-controls");
  box.append(slider({ label: "volume", min: 0, max: 1.5, value: m.gain, onInput: (v) => { m.gain = v; ui.engine?.refresh(); } }).row);
  const mute = toggle("mute", m.mute, (on) => { m.mute = on; ui.engine?.refresh(); });
  box.append(el("div", { cls: "row" }, mute));
  ui.masterMute = mute;
}

function setupBus() {
  const box = $("bus-controls");
  const mix = ui.mix;
  const knobs = Object.keys(BUS_KNOBS);
  for (const k of knobs) {
    const spec = BUS_KNOBS[k];
    const s = slider({
      label: spec.label, min: spec.min, max: spec.max, step: (spec.max - spec.min) / 400, value: BUS_DEFAULT[k],
      onInput: (v) => { mix.bus[k] = v; ui.engine?.refresh(); },
    });
    ui.defaults.set("bus:" + k, s);
    box.append(s.row);
  }
  const air = slider({ label: "air", min: -1, max: 1, value: 0, onInput: (v) => { mix.air = v; ui.engine?.refresh(); } });
  const fb = slider({ label: "dub feedback", min: 0, max: 0.95, value: 0.45, onInput: (v) => { mix.dub.fb = v; ui.engine?.refresh(); } });
  const dt = slider({ label: "dub time", min: 0.5, max: 6, value: 3, onInput: (v) => { mix.dub.time = v; ui.engine?.refresh(); } });
  ui.busAir = air; ui.busFb = fb; ui.busDt = dt;
  box.append(air.row, fb.row, dt.row);
  $("bus-reset").onclick = () => {
    mix.bus = {};
    mix.air = null;
    mix.dub = {};
    for (const k of knobs) ui.defaults.get("bus:" + k).set(BUS_DEFAULT[k]);
    air.set(0);
    fb.set(0.45);
    dt.set(3);
    ui.engine?.refresh();
  };
}

function ensureTrack(id) {
  if (ui.drumRows.has(id)) return;
  const d = (ui.mix.drums[id] ??= { gain: 1, mute: false });
  const keys = (ui.mix.drumKeys[id] ??= {});
  const sample = ui.engine?.director.params.kit?.hits?.[id] ?? {};
  const first = Object.values(sample).flat().find((e) => e && e.p)?.p ?? {};
  const gainS = slider({ label: "level", min: 0, max: 2, value: d.gain, onInput: (v) => { d.gain = v; ui.engine?.refresh(); } });
  const muteB = toggle("mute", d.mute, (on) => { d.mute = on; ui.engine?.refresh(); });
  const soloB = toggle("solo", ui.mix.drumSolo.has(id), (on) => {
    on ? ui.mix.drumSolo.add(id) : ui.mix.drumSolo.delete(id);
    ui.engine?.refresh();
  });
  const details = el("div", { cls: "keys" });
  details.append(stepGrid("stepMask", id, ui.mix.stepMask[id]));
  for (const k of Object.keys(first)) {
    if (typeof first[k] !== "number") continue;
    const s = slider({ label: k, min: 0, max: 3, value: keys[k] ?? 1, onInput: (v) => { keys[k] = v; ui.engine?.refresh(); } });
    details.append(s.row);
  }
  const head = el("summary", {},
    el("span", { text: id }), gainS.row.cloneNode(false), el("span", {}), muteB, soloB);
  head.replaceChildren(el("span", { text: id }), gainS.input, muteB, soloB, el("span", { cls: "muted small", text: "params" }));
  const row = el("details", { cls: "track" }, head, details);
  ui.drumRows.set(id, { row, gainS });
  $("drums").append(row);
}

function ensurePart(p) {
  if (ui.partRows.has(p.id)) return;
  const m = ui.mix;
  const row = el("details", { cls: "track" });
  const level = slider({ label: "level", min: 0, max: 2, value: m.parts[p.id] ?? 1, onInput: (v) => { m.parts[p.id] = v; ui.engine?.refresh(); } });
  const muteB = toggle("mute", !!m.muteParts[p.id], (on) => { m.muteParts[p.id] = on; ui.engine?.refresh(); });
  const soloB = toggle("solo", m.solo.has(p.id), (on) => {
    on ? m.solo.add(p.id) : m.solo.delete(p.id);
    ui.engine?.refresh();
  });
  const keys = (m.partKeys[p.id] ??= {});
  const details = el("div", { cls: "keys" });
  details.append(stepGrid("partMask", p.id, m.partMask[p.id]));
  for (const k of Object.keys(p)) {
    if (PART_SKIP.has(k) || typeof p[k] !== "number") continue;
    const start = p[k];
    const lo = start < 0 ? 2 * start : 0;
    const hi = start > 0 ? 2 * start : Math.max(1, start);
    const s = slider({ label: k, min: r2(lo), max: r2(hi), step: Math.max((hi - lo) / 400, 0.0001), value: keys[k] ?? start,
      onInput: (v) => { keys[k] = v; ui.engine?.refresh(); } });
    details.append(s.row);
  }
  row.append(
    el("summary", {}, el("span", { text: p.id }), level.input, muteB, soloB, el("span", { cls: "muted small", text: "params" })),
    details,
  );
  ui.partRows.set(p.id, row);
  $("parts").append(row);
}

function syncFromEngine() {
  const p = ui.engine?.director.params;
  if (!p) return;
  if (p.kit?.hits) for (const id of Object.keys(p.kit.hits)) ensureTrack(id);
  if (p.parts?.length) {
    if ($("parts").querySelector("p")) $("parts").replaceChildren();
    for (const q of p.parts) ensurePart(q);
  }
  if (p.bass && !$("bass").childElementCount) {
    const b = ui.mix;
    $("bass").append(slider({ label: "bass level", min: 0, max: 2, value: b.bass, onInput: (v) => { b.bass = v; ui.engine?.refresh(); } }).row,
      toggle("mute bass", b.mute.bass, (on) => { b.mute.bass = on; ui.engine?.refresh(); }),
      slider({ label: "kit level", min: 0, max: 2, value: b.kit, onInput: (v) => { b.kit = v; ui.engine?.refresh(); } }).row,
      toggle("mute kit", b.mute.kit, (on) => { b.mute.kit = on; ui.engine?.refresh(); }));
  }
}


function stepGrid(kind, id, mask) {
  const wrap = el("div", { cls: "steps" });
  const buttons = [];
  for (let i = 0; i < 16; i++) {
    const on = mask?.[i] !== false;
    const b = el("button", { cls: "step", "aria-pressed": String(on), "aria-label": id + " step " + (i + 1), text: String(i + 1) });
    b.onclick = () => {
      const m = (ui.mix[kind] ??= {});
      const arr = (m[id] ??= Array(16).fill(true));
      arr[i] = !(arr[i] !== false);
      b.setAttribute("aria-pressed", String(arr[i]));
      ui.engine?.refresh();
    };
    buttons.push(b);
    wrap.append(b);
  }
  const all = el("button", { cls: "toggle", text: "all on" });
  all.onclick = () => {
    delete ui.mix[kind][id];
    buttons.forEach((b) => b.setAttribute("aria-pressed", "true"));
    ui.engine?.refresh();
  };
  ui.grids.set(kind + ":" + id, buttons);
  return el("div", {}, wrap, el("div", { cls: "row" }, all));
}

function updatePlayheads(st) {
  for (const [key, buttons] of ui.grids) {
    const [kind, id] = [key.slice(0, key.indexOf(":")), key.slice(key.indexOf(":") + 1)];
    let origin = null, bpm = null;
    if (kind === "stepMask") {
      origin = st.origin;
      bpm = st.cur?.bpm;
    } else {
      const p = ui.engine?.director.params.parts?.find((q) => q.id === id);
      origin = p?.origin;
      bpm = p?.bpm;
    }
    const step = origin != null && bpm ? Math.floor((st.clock * 1000 - origin) / (60000 / bpm / 4)) : -1;
    const at = ((step % 16) + 16) % 16;
    buttons.forEach((b, i) => b.classList.toggle("playhead", step >= 0 && i === at));
  }
}

function arrangeRender(st) {
  if (!ui.engine) return;
  const key = ui.engine.G?.n + "|" + ui.engine.G?.cur?.idx;
  if (key === ui.arrangeKey) return;
  ui.arrangeKey = key;
  const list = ui.engine.upcoming(8);
  $("arrange").replaceChildren(...list.map((s, k) => {
    const row = el("div", { cls: "arr" + (k === 0 ? " now" : "") },
      el("span", { cls: "mono small", text: k === 0 ? "now" : "+" + k }),
      el("span", { text: s.name + " · " + s.idx }),
      el("span", { cls: "muted small", text: s.bars + " bars · " + (s.mood ?? "auto") }),
      el("span", { cls: "energy small" }, el("span", { cls: "energy-fill", style: "width:" + Math.round(s.energy * 100) + "%" })),
    );
    if (k > 0) {
      const jump = el("button", { cls: "toggle", text: "jump" });
      jump.onclick = () => ui.engine.jumpTo(s.start);
      row.append(jump);
    }
    return row;
  }));
}

async function verifyWasm() {
  const chip = $("wasm");
  try {
    const manifest = await fetch("../dist/rack.json").then((r) => r.json());
    const bytes = await fetch("../dist/" + manifest.file).then((r) => r.arrayBuffer());
    const digest = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map((x) => x.toString(16).padStart(2, "0")).join("");
    const exports = WebAssembly.Module.exports(await WebAssembly.compile(bytes)).length;
    const ok = digest === manifest.sha256 && exports === manifest.exports;
    chip.textContent = "wasm " + kb(bytes.byteLength) + " · " + digest.slice(0, 8) + " · " + exports + " exports";
    chip.classList.add(ok ? "on" : "bad");
  } catch (e) {
    chip.textContent = "wasm: " + e.message;
    chip.classList.add("bad");
  }
}

function play() {
  if (!ui.engine) {
    ui.ctx = new AudioContext();
    ui.engine = new Engine({ ctx: ui.ctx, rack: ui.rack, song: ui.song, mix: ui.mix });
    ui.engine.start();
  } else if (ui.engine.playing) {
    ui.engine.stop();
  } else {
    ui.engine.start();
  }
  const on = ui.engine.playing;
  $("play").textContent = on ? "Stop" : "Play";
  $("play").setAttribute("aria-pressed", String(on));
}

async function toggleRecord() {
  const btn = $("rec");
  if (!ui.engine) return;
  if (!ui.engine.recorder) {
    ui.engine.startRecording();
    btn.setAttribute("aria-pressed", "true");
    btn.textContent = "stop recording";
    return;
  }
  const blob = await ui.engine.stopRecording();
  btn.setAttribute("aria-pressed", "false");
  btn.textContent = "record";
  if (blob) {
    const link = $("rec-link");
    if (link.href.startsWith("blob:")) URL.revokeObjectURL(link.href);
    link.href = URL.createObjectURL(blob);
    link.download = "bush-synth-" + new Date().toISOString().replace(/[:.]/g, "-") + ".webm";
    link.textContent = "download take (" + kb(blob.size) + ")";
    link.hidden = false;
  }
}

function presetState() {
  const m = ui.mix;
  return {
    version: 1,
    master: m.master, kit: m.kit, bass: m.bass, mute: m.mute,
    parts: m.parts, muteParts: m.muteParts, solo: [...m.solo],
    drums: m.drums, drumSolo: [...m.drumSolo], drumKeys: m.drumKeys,
    partKeys: m.partKeys, bus: m.bus, dub: m.dub, air: m.air, stepMask: m.stepMask, partMask: m.partMask,
    steer: { mood: ui.song.guide.now.mood ?? null, mood_blend: ui.song.guide.now.mood_blend, arc_stretch: ui.song.guide.now.arc_stretch, arc_bars: ui.song.guide.now.arc_bars, mix: ui.song.guide.now.mix },
  };
}

function applyPreset(p, guide) {
  const m = ui.mix;
  Object.assign(m, { kit: p.kit ?? 1, bass: p.bass ?? 1, parts: p.parts ?? {}, muteParts: p.muteParts ?? {}, drums: p.drums ?? {}, drumKeys: p.drumKeys ?? {}, partKeys: p.partKeys ?? {}, bus: p.bus ?? {}, dub: p.dub ?? {}, air: p.air ?? null, stepMask: p.stepMask ?? {}, partMask: p.partMask ?? {} });
  Object.assign(m.master, p.master ?? {});
  m.mute = { kit: !!p.mute?.kit, bass: !!p.mute?.bass };
  m.solo = new Set(p.solo ?? []);
  m.drumSolo = new Set(p.drumSolo ?? []);
  const now = guide.now;
  if (p.steer) {
    if (p.steer.mood) now.mood = p.steer.mood; else delete now.mood;
    if (p.steer.mood_blend != null) now.mood_blend = p.steer.mood_blend;
    if (p.steer.arc_stretch != null) now.arc_stretch = p.steer.arc_stretch;
    if (p.steer.arc_bars != null) now.arc_bars = p.steer.arc_bars;
  }
}

function resetAll() {
  sessionStorage.setItem(PRESET_KEY, JSON.stringify({ version: 1 }));
  location.reload();
}

function render() {
  if (!ui.engine) return;
  const st = ui.engine.status();
  const cur = st.cur, next = st.next, live = st.live, rack = st.rack;
  $("section").textContent = cur ? cur.name + " · " + cur.idx : "—";
  $("meta").textContent = cur ? (cur.mood ?? "auto") + " · bar " + cur.bar0 + " · " + cur.bars + " bars" : "loading";
  $("elapsed").textContent = fmt(st.elapsed);
  $("bpm").textContent = cur ? cur.bpm : "—";
  $("next").textContent = next ? next.name + " · " + next.idx : "—";
  $("energy-bar").style.width = cur ? (cur.energy * 100).toFixed(0) + "%" : "0";
  $("peak").textContent = "peak " + st.meter.peakDb + " dB";
  $("rms").textContent = "rms " + st.meter.rmsDb + " dB";
  const chip = $("state");
  chip.textContent = !st.playing ? "stopped" : rack?.state ?? "loading";
  chip.className = "chip " + (st.playing && rack?.state === "running" ? "on" : st.playing ? "" : "idle");
  const rows = (node, pairs) => node.replaceChildren(...pairs.flatMap(([k, v]) => [el("dt", { text: k }), el("dd", { text: v ?? "—" })]));
  rows($("live"), [["surface", live?.kit], ["song", live?.song], ["section", live?.section], ["next", live?.next], ["drums", live?.drums], ["bass", live?.bass ? "playing" : "rest"], ["parts", live?.parts?.join(" ")]]);
  rows($("rack"), [["state", rack?.state], ["audio", rack?.audio], ["sample rate", rack?.sr], ["out level", rack?.out], ["kit", rack?.kit?.state], ["restarts", rack?.restarts], ["restart why", rack?.restartWhy], ["error", rack?.err]]);
  syncFromEngine();
  arrangeRender(st);
  updatePlayheads(st);
}

function drawScope() {
  requestAnimationFrame(drawScope);
  if (!ui.engine) return;
  const wave = $("wave"), spec = $("spectrum");
  const wx = wave.getContext("2d"), sx = spec.getContext("2d");
  const a = ui.engine.analyser;
  const td = new Float32Array(a.fftSize);
  a.getFloatTimeDomainData(td);
  wx.fillStyle = "#0a0c0f";
  wx.fillRect(0, 0, wave.width, wave.height);
  wx.strokeStyle = "#f2b441";
  wx.beginPath();
  for (let i = 0; i < td.length; i++) {
    const x = (i / td.length) * wave.width, y = wave.height / 2 - td[i] * wave.height * 0.45;
    i ? wx.lineTo(x, y) : wx.moveTo(x, y);
  }
  wx.stroke();
  const fd = new Uint8Array(a.frequencyBinCount);
  a.getByteFrequencyData(fd);
  sx.fillStyle = "#0a0c0f";
  sx.fillRect(0, 0, spec.width, spec.height);
  const bars = 96;
  for (let i = 0; i < bars; i++) {
    const k = Math.floor(Math.pow(i / bars, 2) * fd.length);
    const h = (fd[k] / 255) * spec.height;
    sx.fillStyle = "#7fd49a";
    sx.fillRect((i / bars) * spec.width, spec.height - h, spec.width / bars - 2, h);
  }
}

function renderObserve() {
  if (!ui.engine) return;
  const kind = $("ev-filter").value;
  const list = ui.engine.eventsOf(kind || null).slice(-80).reverse();
  $("events").textContent = list.map((e) => e.clock.toFixed(2).padStart(8) + "  #" + e.seq + "  " + e.kind.padEnd(10) + " " + JSON.stringify(e.data)).join("\n");
  $("state-json").textContent = jsonOut(ui.engine.snapshot());
}

function downloadText(name, text) {
  const a = el("a", { href: URL.createObjectURL(new Blob([text], { type: "application/json" })), download: name });
  a.click();
}

function setupObserve() {
  $("ev-download").onclick = () => downloadText("bush-synth-events.json", jsonOut(ui.engine?.events ?? []));
  $("snap-download").onclick = () => downloadText("bush-synth-snapshot.json", jsonOut(ui.engine?.snapshot() ?? {}));
  $("guide-apply").onclick = () => {
    try {
      const now = JSON.parse($("guide-json").value);
      if (ui.engine) ui.engine.applyGuideNow(now);
      else {
        for (const k of Object.keys(ui.song.guide.now)) delete ui.song.guide.now[k];
        Object.assign(ui.song.guide.now, now);
      }
      $("guide-status").textContent = "applied at the next section boundary";
    } catch (err) {
      $("guide-status").textContent = "not applied: " + err.message;
    }
  };
  $("guide-reload").onclick = () => {
    $("guide-json").value = jsonOut(ui.song.guide.now);
    $("guide-status").textContent = "shows the live guide now";
  };
  $("console-run").onclick = runConsole;
  $("console-in").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) runConsole();
  });
}

async function runConsole() {
  const code = $("console-in").value.trim();
  const out = $("console-out");
  if (!code) return;
  try {
    let value;
    try {
      value = new Function("bush", "return (" + code + ");")(window.bush);
    } catch {
      value = new Function("bush", code)(window.bush);
    }
    value = await value;
    out.textContent = "> " + code + "\n" + (value === undefined ? "undefined" : typeof value === "string" ? value : jsonOut(value));
  } catch (err) {
    out.textContent = "> " + code + "\nerror: " + (err?.message ?? err);
  }
}

function serialize() {
  return JSON.stringify(presetState(), null, 2);
}

function setupPresets() {
  $("preset-save").onclick = () => {
    const blob = new Blob([serialize()], { type: "application/json" });
    const a = el("a", { href: URL.createObjectURL(blob), download: "bush-synth-preset.json" });
    a.click();
    $("preset-status").textContent = "saved bush-synth-preset.json";
  };
  $("preset-load").onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      JSON.parse(text);
      sessionStorage.setItem(PRESET_KEY, text);
      location.reload();
    } catch (err) {
      $("preset-status").textContent = "could not load: " + err.message;
    }
  };
  $("reset-all").onclick = resetAll;
}

function setupKeys() {
  addEventListener("keydown", (e) => {
    if (e.target.matches("input, select, textarea")) return;
    if (e.code === "Space") {
      e.preventDefault();
      if (!$("play").disabled) play();
    } else if (e.key === "m" || e.key === "M") {
      ui.mix.master.mute = !ui.mix.master.mute;
      ui.masterMute.setAttribute("aria-pressed", String(ui.mix.master.mute));
      ui.engine?.refresh();
    }
  });
}

async function boot() {
  const [song, rack] = await Promise.all([loadSong("../"), import("../scripts/live/rack-next.program.js")]);
  ui.song = song;
  ui.rack = rack;
  const pending = sessionStorage.getItem(PRESET_KEY);
  if (pending) {
    sessionStorage.removeItem(PRESET_KEY);
    applyPreset(JSON.parse(pending), song.guide);
  }
  setupSteer(song.guide);
  setupMaster();
  setupBus();
  setupPresets();
  setupKeys();
  $("play").onclick = play;
  $("skip").onclick = () => ui.engine?.jumpTo(ui.engine.G.next.start);
  $("play").disabled = false;
  $("skip").disabled = false;
  $("rec").onclick = toggleRecord;
  await verifyWasm();
  setInterval(render, 250);
  requestAnimationFrame(drawScope);
  window.bushSynth = { engine: () => ui.engine, mix: ui.mix };
  window.bush = {
    engine: () => ui.engine,
    mix: ui.mix,
    guide: song.guide,
    snapshot: () => ui.engine?.snapshot() ?? null,
    events: (kind) => ui.engine?.eventsOf(kind || null) ?? [],
    jumpTo: (sec) => ui.engine?.jumpTo(sec),
    play: () => { if (!ui.engine || !ui.engine.playing) play(); },
    stop: () => { if (ui.engine?.playing) play(); },
  };
  $("guide-json").value = jsonOut(song.guide.now);
  setupObserve();
  setInterval(renderObserve, 1000);
  if (location.hash === "#play") play();
}

boot().catch((e) => {
  $("state").textContent = "error: " + e.message;
  $("state").classList.add("bad");
});
