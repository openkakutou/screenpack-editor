// The screenpack being edited: its files as read, the model read from them (edited in place), the
// screens it takes from the default screenpack, and whether it differs from what was last known
// clean. A plain module-level variable with a test-only reset, like the other editors' stores.
import type { FileMap, Model, Problem } from "../wasm/types.ts";

export interface ScreenpackDocument {
  /** The screenpack's own name, shown in the toolbar. */
  name: string;
  /** The files as they were read (or last saved): a save writes the edits over them. */
  files: FileMap;
  /** The model, edited in place by the editor. */
  model: Model;
  /** The screens (and parts, "screen/part") the screenpack leaves to the default one. */
  fromDefault: string[];
  /**
   * Where it came from: a folder the person opened, the game's default screenpack, or a name given to a
   * copy of it. The last two are on no disk until the first save, which writes every file.
   */
  origin: "folder" | "default" | "new";
  /** The files added since the last save (an image, a sound): the library writes JSON only, these are written too. */
  added: Set<string>;
  /** What the library says of a screenpack that opens all the same (a part no longer used, an unknown file). */
  remarks?: Problem[];
}

let current: ScreenpackDocument | null = null;
// A snapshot of the model whenever it was last known clean (loaded, or saved): "unsaved" is a
// difference in value, so an edit that is reverted is not one.
let cleanSnapshot: string | null = null;
const listeners = new Set<() => void>();

export function onScreenpackDocumentChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Tells the listeners the document was edited in place (an edit, an undo or a redo). */
export function notifyScreenpackDocumentChanged(): void {
  for (const listener of [...listeners]) listener();
}

export function getScreenpackDocument(): ScreenpackDocument | null {
  return current;
}

export function setScreenpackDocument(doc: ScreenpackDocument): void {
  current = doc;
  cleanSnapshot = JSON.stringify(doc.model);
  notifyScreenpackDocumentChanged();
}

export function hasUnsavedScreenpackChanges(): boolean {
  return (
    current !== null &&
    (JSON.stringify(current.model) !== cleanSnapshot || current.added.size > 0)
  );
}

/** The files written are now what the model says: nothing is left to save. */
export function markScreenpackSaved(): void {
  if (current !== null) {
    cleanSnapshot = JSON.stringify(current.model);
    current.added.clear();
    current.origin = "folder";
    current.name = current.model.name;
  }
  notifyScreenpackDocumentChanged();
}

/** Forgets the document. Test-only. */
export function resetScreenpackDocumentForTests(): void {
  current = null;
  cleanSnapshot = null;
  listeners.clear();
}
