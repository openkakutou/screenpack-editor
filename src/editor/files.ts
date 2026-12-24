// The files of the screenpack a field can take (an image, a font, a sound), and adding one from
// the person's computer: a step of the history, written by the next save along with the JSON.
import type { CommandStack } from "@openkakutou/web-ui-kit";
import { getScreenpackDocument } from "../document/screenpack-document-store.ts";
import { type Path, getAt, removeAt, setAt } from "../model/edit-path.ts";
import type { FileMap, Model } from "../wasm/types.ts";

export type FileKind = "image" | "font" | "sound";

const EXTENSIONS: Record<FileKind, RegExp> = {
  image: /\.(png|webp|jpe?g|gif)$/i,
  font: /\.(ttf|otf)$/i,
  sound: /\.(ogg|wav|mp3)$/i,
};

/** What a file chooser should offer for a kind: the same extensions. */
export const ACCEPT: Record<FileKind, string> = {
  image: ".png,.webp,.jpg,.jpeg,.gif",
  font: ".ttf,.otf",
  sound: ".ogg,.wav,.mp3",
};

/** The folder a new file of a kind goes in. */
export const FOLDER: Record<FileKind, string> = {
  image: "images",
  font: "fonts",
  sound: "sounds",
};

export function filesOfKind(files: FileMap, kind: FileKind): string[] {
  return Object.keys(files)
    .filter((path) => EXTENSIONS[kind].test(path))
    .sort();
}

/** `folder/name`, with a character a path should not have turned into a hyphen, and a number added when the name is taken. */
export function uniquePath(
  files: FileMap,
  folder: string,
  name: string,
): string {
  const clean = name
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/-\./g, ".")
    .replace(/^-|-$/g, "");
  const dot = clean.lastIndexOf(".");
  const stem = dot > 0 ? clean.slice(0, dot) : clean;
  const extension = dot > 0 ? clean.slice(dot) : "";
  let candidate = `${folder}/${stem}${extension}`;
  for (let n = 2; files[candidate] !== undefined; n += 1) {
    candidate = `${folder}/${stem}-${n}${extension}`;
  }
  return candidate;
}

/** Adds a file to the open screenpack as a step; the next save writes it. */
export function addFile(
  stack: CommandStack,
  path: string,
  bytes: Uint8Array,
  changed: () => void,
): void {
  stack.push({
    do: () => {
      const doc = getScreenpackDocument();
      if (doc === null) return;
      doc.files = { ...doc.files, [path]: bytes };
      doc.added.add(path);
      changed();
    },
    undo: () => {
      const doc = getScreenpackDocument();
      if (doc === null) return;
      const files = { ...doc.files };
      delete files[path];
      doc.files = files;
      doc.added.delete(path);
      changed();
    },
  });
}

/**
 * Adds a file and points a field of the model at it as one step (a new image for an element): the
 * undo takes both back.
 */
export function addFileAndSet(
  stack: CommandStack,
  model: Model,
  path: string,
  bytes: Uint8Array,
  field: Path,
  changed: () => void,
): void {
  const before = getAt(model, field);
  stack.push({
    do: () => {
      const doc = getScreenpackDocument();
      if (doc === null) return;
      doc.files = { ...doc.files, [path]: bytes };
      doc.added.add(path);
      setAt(model, field, path);
      changed();
    },
    undo: () => {
      const doc = getScreenpackDocument();
      if (doc === null) return;
      const files = { ...doc.files };
      delete files[path];
      doc.files = files;
      doc.added.delete(path);
      if (before === undefined) {
        removeAt(model, field);
      } else {
        setAt(model, field, before);
      }
      changed();
    },
  });
}

/**
 * Adds a file and sets several fields of the model as one step (a font added from the computer: the
 * file, its id in `fonts`, and the style that now uses it). `undefined` as a value removes the key.
 */
export function addFileAndSetMany(
  stack: CommandStack,
  model: Model,
  path: string,
  bytes: Uint8Array,
  sets: readonly (readonly [Path, unknown])[],
  changed: () => void,
): void {
  const before = sets.map(([field]) => getAt(model, field));
  const put = (field: Path, value: unknown): void => {
    if (value === undefined) removeAt(model, field);
    else setAt(model, field, value);
  };
  stack.push({
    do: () => {
      const doc = getScreenpackDocument();
      if (doc === null) return;
      doc.files = { ...doc.files, [path]: bytes };
      doc.added.add(path);
      for (const [field, value] of sets) put(field, value);
      changed();
    },
    undo: () => {
      const doc = getScreenpackDocument();
      if (doc === null) return;
      const files = { ...doc.files };
      delete files[path];
      doc.files = files;
      doc.added.delete(path);
      sets.forEach(([field], i) => put(field, before[i]));
      changed();
    },
  });
}

/**
 * Replaces the bytes of a file of the folder and sets fields of the model as one step (a picture added to a
 * sprite sheet: the sheet's picture is longer, and a frame points at the new part). The file is written by the
 * next save; undo puts the old bytes back.
 */
export function replaceFileAndSet(
  stack: CommandStack,
  model: Model,
  path: string,
  bytes: Uint8Array,
  sets: readonly (readonly [Path, unknown])[],
  changed: () => void,
): void {
  const before = sets.map(([field]) => getAt(model, field));
  const put = (field: Path, value: unknown): void => {
    if (value === undefined) removeAt(model, field);
    else setAt(model, field, value);
  };
  let old: Uint8Array | undefined;
  let wasAdded = false;
  stack.push({
    do: () => {
      const doc = getScreenpackDocument();
      if (doc === null) return;
      old = doc.files[path];
      wasAdded = doc.added.has(path);
      doc.files = { ...doc.files, [path]: bytes };
      doc.added.add(path);
      for (const [field, value] of sets) put(field, value);
      changed();
    },
    undo: () => {
      const doc = getScreenpackDocument();
      if (doc === null || old === undefined) return;
      doc.files = { ...doc.files, [path]: old };
      if (!wasAdded) doc.added.delete(path);
      sets.forEach(([field], i) => put(field, before[i]));
      changed();
    },
  });
}
