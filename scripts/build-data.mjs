import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import YAML from "yaml";

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "scripts", "lib", "data");
for (const name of ["kits", "snares", "live-band"]) {
  const data = YAML.parse(fs.readFileSync(path.join(dir, name + ".yml"), "utf8"));
  fs.writeFileSync(path.join(dir, name + ".json"), JSON.stringify(data) + "\n");
  console.log(name + ".json", fs.statSync(path.join(dir, name + ".json")).size, "bytes");
}
