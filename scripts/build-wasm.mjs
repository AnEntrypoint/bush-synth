import fs from "fs";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourcePath = "scripts/live/rack-next.program.js";
const source = fs.readFileSync(path.join(root, sourcePath), "utf8");
const found = source.match(/const RACK = \{"wasm": "([A-Za-z0-9+/=]+)"/);
if (!found) throw new Error("no embedded wasm in " + sourcePath);
const bytes = Buffer.from(found[1], "base64");
if (bytes.readUInt32LE(0) !== 0x6d736100) throw new Error("embedded blob is not a wasm module");
const module = new WebAssembly.Module(bytes);
const manifest = {
  file: "rack.wasm",
  source: sourcePath,
  bytes: bytes.length,
  sha256: crypto.createHash("sha256").update(bytes).digest("hex"),
  valid: WebAssembly.validate(bytes),
  exports: WebAssembly.Module.exports(module).length,
  imports: WebAssembly.Module.imports(module).map((i) => i.module + "." + i.name),
  processor: (source.match(/PROC_NAME = "([^"]+)"/) ?? [])[1] ?? null,
};
const dist = path.join(root, "dist");
fs.mkdirSync(dist, { recursive: true });
fs.writeFileSync(path.join(dist, "rack.wasm"), bytes);
fs.writeFileSync(path.join(dist, "rack.json"), JSON.stringify(manifest, null, 2) + "\n");
console.log("dist/rack.wasm", manifest.bytes, "bytes", manifest.sha256.slice(0, 16), "exports", manifest.exports, "valid", manifest.valid);
