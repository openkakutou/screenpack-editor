// Saving: the library writes the model over the files it was read from (only the lines of the
// edits change, comments stay) and checks the result; then only the files that changed leave the
// page: written into the screenpack's folder when the browser lets the page write there,
// downloaded in one archive otherwise.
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
import { zipOf } from "./zip.ts";

export type SaveOutcome =
  | { status: "no-document" }
  | { status: "unchanged" }
  | {
      status: "saved";
      changed: string[];
      removed: string[];
      /** Every file was written: the screenpack was on no disk before. */
      whole?: true;
      place?: SavePlace;
    }
  | { status: "refused"; message: string; problems: Problem[] }
  | { status: "write-error"; message: string }
  | { status: "wrong-folder"; folder: string }
  | { status: "cancelled" };

/** Where the files went: a folder of the disk, or an archive downloaded. */
export interface SavePlace {
  kind: "folder" | "archive";
  name: string;
}

export interface SaveTarget {
  /** The screenpack's name. */
  name: string;
  /** The files are the whole screenpack, not the changes of one that is on the disk. */
  whole: boolean;
}

/** Where the changed files go: the page's choice of folder or download, injectable for testing. */
export type FileWriter = (
  changed: FileMap,
  removed: string[],
  target: SaveTarget,
) => Promise<SavePlace | undefined>;

export interface SaveOptions {
  write: FileWriter;
  bridgeOptions?: ScreenpackBridgeOptions;
}

/** Raised by a writer when the person gave up (closed the folder picker). */
export class SaveCancelled extends Error {}

/** Raised by a writer when the folder chosen for the changes of a screenpack does not hold one. */
export class WrongFolder extends Error {
  constructor(readonly folder: string) {
    super(`${folder} holds no screenpack.json`);
  }
}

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
  const whole = doc.origin !== "folder";
  let added = [...doc.added];
  if (whole) {
    added = Object.keys(doc.files);
  }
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
  // A JSON file the library wrote is the one to write: `doc.files` holds it as it was before the edits.
  for (const path of added) {
    if (!result.removed.includes(path)) {
      changed[path] = result.files[path] ?? doc.files[path];
    }
  }
  let place: SavePlace | undefined;
  try {
    place = await options.write(changed, result.removed, {
      name: doc.model.name,
      whole,
    });
  } catch (error) {
    if (error instanceof SaveCancelled) {
      return { status: "cancelled" };
    }
    if (error instanceof WrongFolder) {
      return { status: "wrong-folder", folder: error.folder };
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
  const saved: SaveOutcome = {
    status: "saved",
    changed: Object.keys(changed),
    removed: result.removed,
  };
  if (whole) {
    saved.whole = true;
  }
  if (place !== undefined) {
    saved.place = place;
  }
  return saved;
}

// --- The page's writers ---------------------------------------------------------------------------

interface FileHandle {
  createWritable(): Promise<{
    write(data: BufferSource): Promise<void>;
    close(): Promise<void>;
  }>;
}

interface DirectoryHandle {
  readonly name: string;
  keys(): AsyncIterable<string>;
  getFileHandle(
    name: string,
    options?: { create: boolean },
  ): Promise<FileHandle>;
  getDirectoryHandle(
    name: string,
    options?: { create: boolean },
  ): Promise<DirectoryHandle>;
  removeEntry(name: string): Promise<void>;
}

type DirectoryPicker = (options: {
  mode: "readwrite";
}) => Promise<DirectoryHandle>;

const ROOT_FILE = "screenpack.json";

let folder: DirectoryHandle | null = null;

function directoryPicker(): DirectoryPicker | undefined {
  return (window as unknown as { showDirectoryPicker?: DirectoryPicker })
    .showDirectoryPicker;
}

/** Whether this browser can write into a folder; otherwise a save downloads an archive. */
export function canWriteToFolder(): boolean {
  return directoryPicker() !== undefined;
}

async function askFolder(pick: DirectoryPicker): Promise<DirectoryHandle> {
  try {
    return await pick({ mode: "readwrite" });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new SaveCancelled();
    }
    throw error;
  }
}

async function namesIn(dir: DirectoryHandle): Promise<Set<string>> {
  const names = new Set<string>();
  for await (const name of dir.keys()) {
    names.add(name);
  }
  return names;
}

/** A screenpack's name as the name of a file or a folder: no system refuses it. */
function diskName(name: string): string {
  const clean = name
    .replace(/[\\/:*?"<>|]/g, "-")
    .replace(/[. ]+$/, "")
    .trim();
  if (clean === "") {
    return "screenpack";
  }
  return clean;
}

/**
 * The folder a save writes into, from the one chosen. A whole screenpack goes straight in an empty
 * folder and in a new one of its name in a folder that holds something: the game's `screenpacks`
 * folder, where each screenpack is a folder. The changes of an opened one go in its own folder only.
 */
async function folderFor(
  chosen: DirectoryHandle,
  target: SaveTarget,
): Promise<DirectoryHandle> {
  const names = await namesIn(chosen);
  if (!target.whole) {
    if (!names.has(ROOT_FILE)) {
      throw new WrongFolder(chosen.name);
    }
    return chosen;
  }
  if (names.size === 0) {
    return chosen;
  }
  const wanted = diskName(target.name);
  // Two names that differ by case only are one folder on some systems.
  const taken = new Set([...names].map((name) => name.toLowerCase()));
  let name = wanted;
  for (let n = 2; taken.has(name.toLowerCase()); n += 1) {
    name = `${wanted} ${n}`;
  }
  return chosen.getDirectoryHandle(name, { create: true });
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
  target: SaveTarget,
): Promise<SavePlace> {
  const pick = directoryPicker();
  if (pick === undefined) {
    throw new Error("this browser cannot write into a folder");
  }
  if (folder === null) {
    folder = await folderFor(await askFolder(pick), target);
  }
  for (const [path, bytes] of Object.entries(changed)) {
    const { dir, name } = await inDirectory(folder, path);
    const file = await dir.getFileHandle(name, { create: true });
    const writable = await file.createWritable();
    await writable.write(bytes as BufferSource);
    await writable.close();
  }
  for (const path of removed) {
    const { dir, name } = await inDirectory(folder, path);
    await dir.removeEntry(name);
  }
  return { kind: "folder", name: folder.name };
}

/** Forgets the folder asked for, when another screenpack is opened. */
export function forgetFolder(): void {
  folder = null;
}

function downloadBytes(name: string, bytes: Uint8Array): void {
  const url = URL.createObjectURL(
    new Blob([bytes as BlobPart], { type: "application/zip" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

/**
 * Downloads the files as one archive that keeps their folders: a whole screenpack in a folder of its
 * name, changes as they go over the screenpack's folder. A removed file cannot be removed by a
 * download: the caller says so.
 */
export async function zipDownload(
  changed: FileMap,
  target: SaveTarget,
  download: (name: string, bytes: Uint8Array) => void = downloadBytes,
): Promise<SavePlace> {
  const base = diskName(target.name);
  let files = changed;
  if (target.whole) {
    files = Object.fromEntries(
      Object.entries(changed).map(([path, bytes]) => [
        `${base}/${path}`,
        bytes,
      ]),
    );
  }
  const name = `${base}.zip`;
  download(name, zipOf(files));
  return { kind: "archive", name };
}

/** The writer of this browser: the folder when it can, a download when it cannot. */
export function pageWriter(): FileWriter {
  if (canWriteToFolder()) {
    return writeToFolder;
  }
  return (changed, _removed, target) => zipDownload(changed, target);
}
