// Test-only: Node-backed stand-ins for the screenpack bridge's fetches, reading the real
// downloaded assets from public/wasm/screenpack/ (gitignored, fetched by `npm run wasm:download`).
import { readFileSync } from "node:fs";
import path from "node:path";

const dir = path.resolve(
  import.meta.dirname,
  "..",
  "..",
  "public",
  "wasm",
  "screenpack",
);

export const screenpackWasmTestOptions = {
  fetchWasmExecSource: async () =>
    readFileSync(path.join(dir, "wasm_exec.js"), "utf-8"),
  fetchWasmBytes: async () =>
    new Uint8Array(readFileSync(path.join(dir, "screenpack.wasm"))),
};
