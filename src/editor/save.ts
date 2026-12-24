// Saving: the library writes the model over the files it was read from (only the lines of the
// edits change, comments stay) and checks the result; then only the files that changed leave the
// page: written into the screenpack's folder when the browser lets the page write there,
// downloaded one by one otherwise.
import {
  getScreenpackDocument,
  hasUnsavedScreenpackChanges,
  markScreenpackSaved,
} from "../document/screenpack-document-store.ts";
import {
  type ScreenpackBridgeOptions,
  saveScreenpack,
} from "../wasm/screenpack-bridge.ts";
import type { FileMap, Problem } from "../wasm/types.ts";

export type SaveOutcome =
  | { status: "no-document" }
  | { status: "unchanged" }
  | { status: "saved"; changed: string[]; removed: string[] }
  | { status: "refused"; message: string; problems: Problem[] }
  | { status: "write-error"; message: string }
  | { status: "cancelled" };

/** Where the changed files go: the page's choice of folder or download, injectable for testing. */
export type FileWriter = (changed: FileMap, removed: string[]) => Promise<void>;

export interface SaveOptions {
  write: FileWriter;
  bridgeOptions?: ScreenpackBridgeOptions;
}

/** Raised by a writer when the person gave up (closed the folder picker). */
export class SaveCancelled extends Error {}

export async function saveCurrentScreenpack(
  options: SaveOptions,
): Promise<SaveOutcome> {
  const doc = getScreenpackDocument();
  if (doc === null) {
    return { status: "no-document" };
  }
  if (!hasUnsavedScreenpackChanges()) {
    return { status: "unchanged" };
  }
  const added = [...doc.added];
  const result = await saveScreenpack(
    doc.files,
    doc.model,
    options.bridgeOptions,
  );
  if (!result.ok) {
    return {
      status: "refused",
      message: result.error,
      problems: result.problems,
    };
  }
  const changed: FileMap = {};
  for (const path of result.changed) {
    changed[path] = result.files[path];
  }
  for (const path of added) {
    changed[path] = doc.files[path];
  }
  try {
    await options.write(changed, result.removed);
  } catch (error) {
    if (error instanceof SaveCancelled) {
      return { status: "cancelled" };
    }
    return {
      status: "write-error",
      message: error instanceof Error ? error.message : String(error),
    };
  }
  // The library gives back the JSON files only: the assets stay as they were read.
  const files: FileMap = { ...doc.files, ...result.files };
  for (const path of result.removed) {
    delete files[path];
  }
  doc.files = files;
  markScreenpackSaved();
  return {
    status: "saved",
    changed: [...result.changed, ...added],
    removed: result.removed,
  };
}

// --- The page's writers ---------------------------------------------------------------------------

interface DirectoryHandle {
  getFileHandle(
    name: string,
    options: { create: boolean },
  ): Promise<{
    createWritable(): Promise<{
      write(data: BufferSource): Promise<void>;
      close(): Promise<void>;
    }>;
  }>;
  getDirectoryHandle(
    name: string,
    options: { create: boolean },
  ): Promise<DirectoryHandle>;
  removeEntry(name: string): Promise<void>;
}

type DirectoryPicker = (options: {
  mode: "readwrite";
}) => Promise<DirectoryHandle>;

let folder: DirectoryHandle | null = null;

function directoryPicker(): DirectoryPicker | undefined {
  return (window as unknown as { showDirectoryPicker?: DirectoryPicker })
    .showDirectoryPicker;
}

/** Whether this browser can write into a folder; otherwise a save downloads the changed files. */
export function canWriteToFolder(): boolean {
  return directoryPicker() !== undefined;
}

async function inDirectory(
  root: DirectoryHandle,
  path: string,
): Promise<{ dir: DirectoryHandle; name: string }> {
  const steps = path.split("/");
  const name = steps.pop() ?? path;
  let dir = root;
  for (const step of steps) {
    dir = await dir.getDirectoryHandle(step, { create: true });
  }
  return { dir, name };
}

/** Writes into the screenpack's folder, asked for once per session (the page cannot be given the folder it read). */
export async function writeToFolder(
  changed: FileMap,
  removed: string[],
): Promise<void> {
  const pick = directoryPicker();
  if (pick === undefined) {
    throw new Error("this browser cannot write into a folder");
  }
  if (folder === null) {
    try {
      folder = await pick({ mode: "readwrite" });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        throw new SaveCancelled();
      }
      throw error;
    }
  }
  for (const [path, bytes] of Object.entries(changed)) {
    const { dir, name } = await inDirectory(folder, path);
    const writable = await (
      await dir.getFileHandle(name, { create: true })
    ).createWritable();
    await writable.write(bytes as BufferSource);
    await writable.close();
  }
  for (const path of removed) {
    const { dir, name } = await inDirectory(folder, path);
    await dir.removeEntry(name);
  }
}

/** Forgets the folder asked for, when another screenpack is opened. */
export function forgetFolder(): void {
  folder = null;
}

/** Downloads each changed file under its own name. A removed file cannot be removed from a download: the caller says so. */
export async function downloadFiles(changed: FileMap): Promise<void> {
  for (const [path, bytes] of Object.entries(changed)) {
    const url = URL.createObjectURL(
      new Blob([bytes as BlobPart], { type: "application/json" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = path.split("/").pop() ?? path;
    link.click();
    URL.revokeObjectURL(url);
  }
}

/** The writer of this browser: the folder when it can, downloads when it cannot. */
export function pageWriter(): FileWriter {
  if (canWriteToFolder()) {
    return writeToFolder;
  }
  return async (changed) => downloadFiles(changed);
}
