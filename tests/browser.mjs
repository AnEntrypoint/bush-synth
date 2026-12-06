import { spawn } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import assert from "assert";
import { fileURLToPath } from "url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const chromium = process.env.CHROMIUM || "chromium";
const port = Number(process.env.CDP_PORT || 9333);
const pageUrl = process.env.PAGE_URL || "http://127.0.0.1:8787/web/index.html";
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "bush-synth-cdp-"));

const proc = spawn(chromium, [
  "--headless=new", "--no-sandbox", "--disable-gpu", "--autoplay-policy=no-user-gesture-required",
  "--remote-debugging-port=" + port, "--user-data-dir=" + profile, "about:blank",
], { stdio: "ignore" });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function json(url) {
  for (let i = 0; i < 100; i++) {
    try { return await (await fetch(url)).json(); } catch { await sleep(100); }
  }
  throw new Error("no devtools at " + url);
}

const targets = await json("http://127.0.0.1:" + port + "/json/list");
const page = targets.find((t) => t.type === "page");
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let seq = 0;
const pending = new Map();
ws.onmessage = (m) => {
  const msg = JSON.parse(m.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
};
const send = (method, params = {}) => new Promise((resolve) => {
  const id = ++seq;
  pending.set(id, resolve);
  ws.send(JSON.stringify({ id, method, params }));
});
const evaluate = async (expression) => {
  const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? "eval error");
  return r.result.result.value;
};

await send("Runtime.enable");
await send("Page.enable");
await send("Page.navigate", { url: pageUrl + "#play" });

const waitFor = async (expr, ms, label) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const v = await evaluate(expr).catch(() => null);
    if (v) return v;
    await sleep(250);
  }
  throw new Error("timed out waiting for " + label);
};

try {
  const wasm = await waitFor("document.getElementById('wasm').className.includes('on') ? document.getElementById('wasm').textContent : null", 240000, "wasm verification");
  console.log("wasm:", wasm);
  await waitFor("!!(window.bushSynth && window.bushSynth.engine())", 20000, "engine");
  const rackState = await waitFor("(() => { const s = window.bushSynth.engine().status(); return s.rack && s.rack.state === 'running' ? s.rack.state : null; })()", 240000, "rack running");
  console.log("rack:", rackState);
  const sections = [];
  let loudest = -200;
  for (let i = 0; i < 12; i++) {
    await sleep(1000);
    const snap = await evaluate(`(() => {
      const e = window.bushSynth.engine(), s = e.status(), a = e.analyser, td = new Float32Array(a.fftSize);
      a.getFloatTimeDomainData(td);
      let acc = 0; for (const x of td) acc += x * x;
      return { section: s.cur && s.cur.name, idx: s.cur && s.cur.idx, elapsed: +s.elapsed.toFixed(1), rmsDb: +(10 * Math.log10(acc / td.length + 1e-20)).toFixed(1), out: s.rack && s.rack.out, kit: s.live && s.live.kit, parts: s.live && s.live.parts };
    })()`);
    sections.push(snap);
    loudest = Math.max(loudest, snap.rmsDb);
  }
  console.log(JSON.stringify(sections.slice(0, 3), null, 1));
  console.log("last:", JSON.stringify(sections[sections.length - 1]));
  console.log("loudest rms dB over 12 s:", loudest);
  assert.ok(loudest > -50, "no audio reached the analyser");
  const muted = await evaluate(`(() => {
    const e = window.bushSynth.engine(), kit = e.director.params.kit, id = Object.keys(kit.hits)[0];
    e.mix.drums[id] = { gain: 1, mute: true };
    e.refresh();
    const gains = Object.values(e.mixed(e.director.params).kit.hits[id]).flat().filter((x) => x && typeof x.g === "number").map((x) => x.g);
    e.mix.drums[id].mute = false;
    e.refresh();
    return { id, entries: gains.length, allSilent: gains.length > 0 && gains.every((g) => g === 0) };
  })()`);
  console.log("drum mute:", JSON.stringify(muted));
  assert.ok(muted.allSilent, "muting a drum track did not silence its hits");
  const takeBytes = await evaluate(`(async () => {
    const e = window.bushSynth.engine();
    e.startRecording();
    await new Promise((r) => setTimeout(r, 2500));
    const blob = await e.stopRecording();
    return blob ? blob.size : 0;
  })()`);
  console.log("recorded take bytes:", takeBytes);
  assert.ok(takeBytes > 1000, "recording produced no audio");
  await evaluate("document.getElementById('play').click(), true");
  await sleep(1500);
  const stopped = await evaluate("window.bushSynth.engine().playing");
  assert.equal(stopped, false, "stop did not stop");
  console.log("browser test passed");
} finally {
  ws.close();
  const exited = new Promise((r) => proc.once("exit", r));
  proc.kill("SIGTERM");
  await Promise.race([exited, sleep(5000)]);
  fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
