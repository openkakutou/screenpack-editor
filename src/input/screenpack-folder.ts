// From the files a folder gave (a picked folder or a dropped one) to the files of one screenpack:
// which folder is the screenpack (the one with `screenpack.json`, nearest the top), and its files
// read as bytes by their path inside it.
import type { FileMap } from "../wasm/types.ts";
import type { GatheredFile } from "./folder-entries.ts";

const ROOT_FILE = "screenpack.json";
const SYSTEM_FILES = new Set([".DS_Store", "Thumbs.db", "desktop.ini"]);

export type RootResult =
  | { status: "found"; root: string }
  | { status: "several"; roots: string[] }
  | { status: "none" }
  | { status: "empty" };

/** The file of a MUGEN or Ikemen GO screenpack, which is of another format, when the files hold one. */
export function otherFormatFile(files: readonly GatheredFile[]): string | null {
  const found = files.find((file) =>
    /(^|\/)system\.def$/i.test(file.relativePath),
  );
  return found?.relativePath ?? null;
}

function depth(path: string): number {
  return path.split("/").length;
}

/** The folder (with its trailing slash, "" for the top) that holds the screenpack in the gathered files. */
export function findScreenpackRoot(files: readonly GatheredFile[]): RootResult {
  if (files.length === 0) {
    return { status: "empty" };
  }
  const roots = files
    .map((file) => file.relativePath)
    .filter((path) => path === ROOT_FILE || path.endsWith(`/${ROOT_FILE}`))
    .map((path) => path.slice(0, path.length - ROOT_FILE.length));
  if (roots.length === 0) {
    return { status: "none" };
  }
  const nearest = Math.min(...roots.map(depth));
  const level = roots.filter((root) => depth(root) === nearest).sort();
  if (level.length > 1) {
    return { status: "several", roots: level };
  }
  return { status: "found", root: level[0] };
}

/** Reads a file's bytes. `FileReader`, not `Blob.arrayBuffer`: the same call works in every browser and in jsdom. */
export function readFileAsBytes(file: File): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () =>
      reject(reader.error ?? new Error(`cannot read ${file.name}`));
    reader.readAsArrayBuffer(file);
  });
}

/** The bytes of every file under `root`, by path inside the screenpack. */
export async function readScreenpackFiles(
  files: readonly GatheredFile[],
  root: string,
  readBytes: (file: File) => Promise<Uint8Array> = readFileAsBytes,
): Promise<FileMap> {
  const inside = files.filter(
    (file) =>
      file.relativePath.startsWith(root) && !SYSTEM_FILES.has(file.file.name),
  );
  const entries = await Promise.all(
    inside.map(
      async (file) =>
        [
          file.relativePath.slice(root.length),
          await readBytes(file.file),
        ] as const,
    ),
  );
  return Object.fromEntries(entries);
}
