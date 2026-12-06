import { loadSong, Engine, freshMix } from "../scripts/live/engine.js";

const $ = (id) => document.getElementById(id);
const fmt = (s) => {
  const t = Math.max(0, Math.floor(s));
  return String(Math.floor(t / 60)).padStart(2, "0") + ":" + String(t % 60).padStart(2, "0");
};
const rows = (el, pairs) => el.replaceChildren(...pairs.flatMap(([k, v]) => {
  const dt = document.createElement("dt");
  dt.textContent = k;
  const dd = document.createElement("dd");
  dd.textContent = v ?? "—";
  return [dt, dd];
}));
const kb = (n) => (n / 1024).toFixed(0) + " KB";

const ui = { song: null, rack: null, engine: null, ctx: null, mix: freshMix(), partRows: new Map() };
const playBtn = $("play");

function setupSteering(guide) {
  const now = (guide.now ??= {});
  const mood = $("mood");
  mood.append(new Option("auto", "auto"), ...Object.keys(now.moods ?? {}).map((k) => new Option(k, k)));
  mood.value = now.mood && now.moods?.[now.mood] ? now.mood : "auto";
  mood.onchange = () => {
    if (mood.value === "auto") delete now.mood;
    else now.mood = mood.value;
  };
  for (const [key, fallback] of [["mood_blend", 0.5], ["arc_stretch", 0.35]]) {
    const input = $(key), out = $(key + "_v");
    input.value = now[key] ?? fallback;
    out.textContent = (+input.value).toFixed(2);
    input.oninput = () => {
      now[key] = +input.value;
      out.textContent = (+input.value).toFixed(2);
    };
  }
}

function setupStrip(name) {
  const strip = document.querySelector(`[data-strip="${name}"]`);
  const slider = strip.querySelector("input"), out = strip.querySelector("output"), mute = strip.querySelector(".mute");
  slider.oninput = () => {
    ui.mix[name] = +slider.value;
    out.textContent = (+slider.value).toFixed(2);
    ui.engine?.refresh();
  };
  mute.onclick = () => {
    ui.mix.mute[name] = !ui.mix.mute[name];
    mute.setAttribute("aria-pressed", String(ui.mix.mute[name]));
    ui.engine?.refresh();
  };
}

function partRow(id) {
  const row = document.createElement("div");
  row.className = "strip";
  const name = document.createElement("span");
  name.className = "name";
  name.textContent = id;
  const slider = document.createElement("input");
  slider.type = "range";
  slider.min = "0";
  slider.max = "2";
  slider.step = "0.01";
  slider.value = String(ui.mix.parts[id] ?? 1);
  slider.setAttribute("aria-label", id + " level");
  const out = document.createElement("output");
  out.textContent = (+slider.value).toFixed(2);
  const btns = document.createElement("span");
  btns.className = "btns";
  const mute = document.createElement("button");
  mute.className = "mute";
  mute.textContent = "mute";
  mute.setAttribute("aria-pressed", String(!!ui.mix.mute.parts[id]));
  const solo = document.createElement("button");
  solo.className = "mute";
  solo.textContent = "solo";
  solo.setAttribute("aria-pressed", String(ui.mix.solo.has(id)));
  slider.oninput = () => {
    ui.mix.parts[id] = +slider.value;
    out.textContent = (+slider.value).toFixed(2);
    ui.engine?.refresh();
  };
  mute.onclick = () => {
    ui.mix.mute.parts[id] = !ui.mix.mute.parts[id];
    mute.setAttribute("aria-pressed", String(ui.mix.mute.parts[id]));
    ui.engine?.refresh();
  };
  solo.onclick = () => {
    ui.mix.solo.has(id) ? ui.mix.solo.delete(id) : ui.mix.solo.add(id);
    solo.setAttribute("aria-pressed", String(ui.mix.solo.has(id)));
    ui.engine?.refresh();
  };
  btns.append(mute, solo);
  row.append(name, slider, out, btns);
  return row;
}

function syncParts(ids) {
  for (const id of ids) {
    if (ui.partRows.has(id)) continue;
    const row = partRow(id);
    ui.partRows.set(id, row);
    $("parts").append(row);
  }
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

function togglePlay() {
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
  playBtn.textContent = on ? "Stop" : "Play";
  playBtn.setAttribute("aria-pressed", String(on));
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
  const chip = $("state");
  const label = !st.playing ? "stopped" : rack?.state ?? "loading";
  chip.textContent = label;
  chip.className = "chip " + (st.playing && rack?.state === "running" ? "on" : st.playing ? "" : "idle");
  rows($("live"), [
    ["surface", live?.kit], ["song", live?.song], ["section", live?.section], ["next", live?.next],
    ["drums", live?.drums], ["bass", live?.bass ? "playing" : "rest"],
    ["parts", live?.parts?.join(" ")],
  ]);
  rows($("rack"), [
    ["state", rack?.state], ["audio", rack?.audio], ["sample rate", rack?.sr],
    ["out level", rack?.out], ["kit", rack?.kit?.state], ["restarts", rack?.restarts],
    ["restart why", rack?.restartWhy], ["error", rack?.err],
    ["wasm", rack?.wasm ? rack.wasm.instances + " instances · " + kb(rack.wasm.mem ?? 0) : null],
  ]);
  syncParts((ui.engine.director.params.parts ?? []).map((p) => p.id));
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

async function boot() {
  const [song, rack] = await Promise.all([loadSong("../"), import("../scripts/live/rack-next.program.js")]);
  ui.song = song;
  ui.rack = rack;
  setupSteering(song.guide);
  setupStrip("kit");
  setupStrip("bass");
  playBtn.onclick = togglePlay;
  playBtn.disabled = false;
  await verifyWasm();
  setInterval(render, 250);
  requestAnimationFrame(drawScope);
  window.bushSynth = { engine: () => ui.engine, mix: ui.mix };
  if (location.hash === "#play") togglePlay();
}

boot().catch((e) => {
  $("state").textContent = "error: " + e.message;
  $("state").classList.add("bad");
});
