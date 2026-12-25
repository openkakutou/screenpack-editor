// Opening a screenpack: the folder the person picked or dropped, or the game's default one. The
// library reads it (every problem is reported with file and line), and the document is only
// replaced once the screenpack opened: a refused folder leaves the open one as it was.
import { setScreenpackDocument } from "../document/screenpack-document-store.ts";
import {
  type ScreenpackBridgeOptions,
  defaultScreenpackFiles,
  loadScreenpack,
  resolveScreenpack,
} from "../wasm/screenpack-bridge.ts";
import type { FileMap, Problem } from "../wasm/types.ts";
import type { GatheredFile } from "./folder-entries.ts";
import {
  findScreenpackRoot,
  otherFormatFile,
  readScreenpackFiles,
} from "./screenpack-folder.ts";

export type OpenOutcome =
  | { status: "opened" }
  | { status: "empty" }
  | { status: "no-name" }
  | { status: "no-screenpack" }
  | { status: "other-format"; file: string }
  | { status: "several"; roots: string[] }
  | { status: "refused"; message: string; problems: Problem[] }
  | { status: "read-error"; message: string };

export interface OpenOptions {
  bridgeOptions?: ScreenpackBridgeOptions;
  readFileBytes?: (file: File) => Promise<Uint8Array>;
}

async function openFiles(
  files: FileMap,
  origin: "folder" | "default",
  options: OpenOptions,
): Promise<OpenOutcome> {
  const loaded = await loadScreenpack(files, options.bridgeOptions);
  if (!loaded.ok) {
    return {
      status: "refused",
      message: loaded.error,
      problems: loaded.problems,
    };
  }
  const resolved = await resolveScreenpack(files, options.bridgeOptions);
  if (!resolved.ok) {
    return {
      status: "refused",
      message: resolved.error,
      problems: resolved.problems,
    };
  }
  setScreenpackDocument({
    name: loaded.model.name,
    files,
    model: loaded.model,
    fromDefault: resolved.fromDefault,
    origin,
    added: new Set(),
    remarks: loaded.warnings,
  });
  return { status: "opened" };
}

/** Opens the screenpack found in the files a folder gave. */
export async function openScreenpackFolder(
  gathered: readonly GatheredFile[],
  options: OpenOptions = {},
): Promise<OpenOutcome> {
  const found = findScreenpackRoot(gathered);
  if (found.status === "empty") return { status: "empty" };
  if (found.status === "none") {
    const other = otherFormatFile(gathered);
    if (other !== null) return { status: "other-format", file: other };
    return { status: "no-screenpack" };
  }
  if (found.status === "several")
    return { status: "several", roots: found.roots };
  let files: FileMap;
  try {
    files = await readScreenpackFiles(
      gathered,
      found.root,
      options.readFileBytes,
    );
  } catch (error) {
    return {
      status: "read-error",
      message: error instanceof Error ? error.message : String(error),
    };
  }
  return openFiles(files, "folder", options);
}

/** Opens the game's default screenpack, which the library carries. */
export async function openDefaultScreenpack(
  options: OpenOptions = {},
): Promise<OpenOutcome> {
  const defaults = await defaultScreenpackFiles(options.bridgeOptions);
  if (!defaults.ok) {
    return {
      status: "refused",
      message: defaults.error,
      problems: defaults.problems,
    };
  }
  return openFiles({ ...defaults.files }, "default", options);
}
