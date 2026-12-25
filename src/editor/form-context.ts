// What a form needs to change the screenpack: the model, the shared history, the files, and what to
// tell the shell afterwards. One object, so every form edits the same way.
import type { CommandStack } from "@openkakutou/web-ui-kit";
import { readFileAsBytes } from "../input/screenpack-folder.ts";
import {
  type Path,
  asObject,
  getAt,
  removeAt,
  setAt,
} from "../model/edit-path.ts";
import type { FileMap, Model } from "../wasm/types.ts";
import {
  FOLDER,
  type FileKind,
  addFileAndSetMany,
  uniquePath,
} from "./files.ts";
import { commitAt } from "./part-edits.ts";

export interface FormContext {
  model: Model;
  stack: CommandStack;
  /** The model or the files changed: the picture draws again, the unsaved mark follows. */
  onEdited(): void;
  files(): FileMap;
  readBytes?: (file: File) => Promise<Uint8Array>;
  /** The form shows something else now (a file was added, a frame renamed): draw it again. */
  redraw?: () => void;
}

/** Sets a value of the model as a step. `undefined` removes the key. */
export function setValue(
  context: FormContext,
  path: Path,
  value: unknown,
): void {
  commitAt(
    context.stack,
    context.model,
    path,
    getAt(context.model, path),
    value,
    context.onEdited,
  );
}

/**
 * Takes a file from the person's computer into the screenpack's folder and points a field at it, as one
 * step. `also` are other values the step sets (the sprite sheet a still picture takes the place of).
 */
export async function addAndPoint(
  context: FormContext,
  kind: FileKind,
  file: File,
  field: Path,
  also: readonly (readonly [Path, unknown])[] = [],
): Promise<void> {
  const bytes = await (context.readBytes ?? readFileAsBytes)(file);
  const path = uniquePath(context.files(), FOLDER[kind], file.name, bytes);
  addFileAndSetMany(
    context.stack,
    context.model,
    path,
    bytes,
    [[field, path], ...also],
    context.onEdited,
  );
  context.redraw?.();
}

/** The ids of the text styles a screen can use: its own, then the root file's. */
export function styleIds(model: Model, screen: string): string[] {
  const root = Object.keys(asObject(model.textStyles) ?? {});
  const own = Object.keys(
    asObject(getAt(model, ["screens", screen, "textStyles"])) ?? {},
  );
  return [...new Set([...own, ...root])].sort();
}

/** An id for a font added from the computer: the file's name, lower-case, made of letters and digits, not one the model has. */
export function newFontId(model: Model, fileName: string): string {
  const stem =
    fileName
      .replace(/\.[^.]+$/, "")
      .replace(/[^A-Za-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .toLowerCase() || "font";
  let id = stem;
  for (let n = 2; model.fonts[id] !== undefined; n += 1) {
    id = `${stem}-${n}`;
  }
  return id;
}

/** Takes a font file from the computer into the folder, names it in `fonts` and gives it to a text style: one step. */
export async function addFontAndUse(
  context: FormContext,
  file: File,
  styleFont: Path,
): Promise<void> {
  const bytes = await (context.readBytes ?? readFileAsBytes)(file);
  const path = uniquePath(context.files(), FOLDER.font, file.name, bytes);
  const id = newFontId(context.model, file.name);
  addFileAndSetMany(
    context.stack,
    context.model,
    path,
    bytes,
    [
      [["fonts", id], path],
      [styleFont, id],
    ],
    context.onEdited,
  );
  context.redraw?.();
}

/** A path for a new sprite sheet's file, from the name the person gave it, not one the model has. */
export function newSheetPath(model: Model, name: string): string {
  const stem =
    name
      .trim()
      .replace(/[^A-Za-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .toLowerCase() || "sheet";
  const sheets = asObject(model.sheets) ?? {};
  let path = `images/${stem}.json`;
  for (let n = 2; sheets[path] !== undefined; n += 1) {
    path = `images/${stem}-${n}.json`;
  }
  return path;
}

/** The size of a picture in pixels, read by the browser. */
export async function decodedSize(
  bytes: Uint8Array,
): Promise<{ width: number; height: number }> {
  const bitmap = await createImageBitmap(new Blob([bytes as BlobPart]));
  const size = { width: bitmap.width, height: bitmap.height };
  bitmap.close();
  return size;
}

/**
 * A new sprite sheet from an image of the computer: the image goes in the folder, the sheet is a file of
 * its own named by the person, with one frame ("all") that is the whole picture, and the element that asked
 * shows that frame. One step.
 */
export async function addSheetFromImage(
  context: FormContext,
  name: string,
  file: File,
  element: Path,
  measure: (
    bytes: Uint8Array,
  ) => Promise<{ width: number; height: number }> = decodedSize,
): Promise<void> {
  const bytes = await (context.readBytes ?? readFileAsBytes)(file);
  const size = await measure(bytes);
  const imagePath = uniquePath(context.files(), FOLDER.image, file.name, bytes);
  const sheetPath = newSheetPath(
    context.model,
    name === "" ? file.name.replace(/\.[^.]+$/, "") : name,
  );
  const sheet = {
    image: imagePath.slice(imagePath.lastIndexOf("/") + 1),
    frames: { all: [0, 0, size.width, size.height] },
    animations: {},
  };
  addFileAndSetMany(
    context.stack,
    context.model,
    imagePath,
    bytes,
    [
      [["sheets", sheetPath], sheet],
      [[...element, "sheet"], sheetPath],
      [[...element, "frame"], "all"],
      [[...element, "animation"], undefined],
      [[...element, "image"], undefined],
    ],
    context.onEdited,
  );
  context.redraw?.();
}

/** Sets several values of the model as one step (a frame chosen clears the animation, and the other way). `undefined` removes a key. */
export function setValues(
  context: FormContext,
  changes: readonly (readonly [Path, unknown])[],
): void {
  const before = changes.map(([path]) => getAt(context.model, path));
  const put = (path: Path, value: unknown): void => {
    if (value === undefined) removeAt(context.model, path);
    else setAt(context.model, path, value);
  };
  context.stack.push({
    do: () => {
      for (const [path, value] of changes) put(path, value);
      context.onEdited();
    },
    undo: () => {
      changes.forEach(([path], i) => put(path, before[i]));
      context.onEdited();
    },
  });
}
