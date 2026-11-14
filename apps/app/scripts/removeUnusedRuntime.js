import { readdirSync, rmSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const assetsFolder = join(dirname(fileURLToPath(import.meta.url)), "../dist/assets");
const UNUSED_RUNTIME = /^ort-wasm-.*\.wasm$/;

let removedBytes = 0;
for (const file of readdirSync(assetsFolder)) {
  if (!UNUSED_RUNTIME.test(file)) continue;
  removedBytes += statSync(join(assetsFolder, file)).size;
  rmSync(join(assetsFolder, file));
}
if (removedBytes) console.log(`Removed ${(removedBytes / 1e6).toFixed(1)} MB of runtime the app loads from /ort instead`);
