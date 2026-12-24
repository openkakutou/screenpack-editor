// What a form needs to change the screenpack: the model, the shared history, the files, and what to
// tell the shell afterwards. One object, so every form edits the same way.
import type { CommandStack } from "@openkakutou/web-ui-kit";
import { readFileAsBytes } from "../input/screenpack-folder.ts";
import { type Path, asObject, getAt } from "../model/edit-path.ts";
import type { FileMap, Model } from "../wasm/types.ts";
import { FOLDER, type FileKind, addFileAndSet, uniquePath } from "./files.ts";
import { commitAt } from "./part-edits.ts";

export interface FormContext {
  model: Model;
  stack: CommandStack;
  /** The model or the files changed: the picture draws again, the unsaved mark follows. */
  onEdited(): void;
  files(): FileMap;
  readBytes?: (file: File) => Promise<Uint8Array>;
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

/** Takes a file from the person's computer into the screenpack's folder and points a field at it, as one step. */
export async function addAndPoint(
  context: FormContext,
  kind: FileKind,
  file: File,
  field: Path,
): Promise<void> {
  const bytes = await (context.readBytes ?? readFileAsBytes)(file);
  const path = uniquePath(context.files(), FOLDER[kind], file.name);
  addFileAndSet(
    context.stack,
    context.model,
    path,
    bytes,
    field,
    context.onEdited,
  );
}

/** The ids of the text styles a screen can use: its own, then the root file's. */
export function styleIds(model: Model, screen: string): string[] {
  const root = Object.keys(asObject(model.textStyles) ?? {});
  const own = Object.keys(
    asObject(getAt(model, ["screens", screen, "textStyles"])) ?? {},
  );
  return [...new Set([...own, ...root])].sort();
}
