// A screen the screenpack leaves to the default one is made the screenpack's own: the screen is
// copied from the default's model with what it names (the images, the sprite sheets and their
// pictures, the sounds, the text styles and their fonts) that the screenpack does not already
// have, so that the copy loads and looks as the game drew it. One step of the history.
import type { CommandStack } from "@openkakutou/web-ui-kit";
import { getScreenpackDocument } from "../document/screenpack-document-store.ts";
import { asObject } from "../model/edit-path.ts";
import type { DefaultPack } from "../shell/default-pack.ts";
import type { FileMap, Model } from "../wasm/types.ts";

const STYLE_KEYS = new Set([
  "style",
  "activeStyle",
  "disabledStyle",
  "valueStyle",
  "flaggedStyle",
  "slotStyle",
  "waitingStyle",
]);

type Json = Record<string, unknown>;

function clone<T>(value: T): T {
  return structuredClone(value);
}

function dirname(path: string): string {
  const slash = path.lastIndexOf("/");
  return slash < 0 ? "" : path.slice(0, slash);
}

function join(dir: string, name: string): string {
  return dir === "" ? name : `${dir}/${name}`;
}

interface Needs {
  files: Set<string>;
  sheets: Set<string>;
  styles: Set<string>;
}

// Everything the screen names: a string that is a file of the default pack, a sprite sheet, a text style.
function collect(
  value: unknown,
  key: string,
  defaults: DefaultPack,
  needs: Needs,
): void {
  if (typeof value === "string") {
    if (STYLE_KEYS.has(key) && value !== "") needs.styles.add(value);
    const sheets = asObject(defaults.model.sheets) ?? {};
    if (sheets[value] !== undefined) {
      needs.sheets.add(value);
    } else if (
      !value.endsWith(".json") &&
      defaults.files[value] !== undefined
    ) {
      needs.files.add(value);
    }
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collect(item, key, defaults, needs);
    return;
  }
  const object = asObject(value);
  if (object === undefined) return;
  for (const [name, item] of Object.entries(object)) {
    // a `frames` map of icons names frames, not files; its values are still looked at
    collect(item, name, defaults, needs);
  }
}

interface Saved {
  screen: unknown;
  sheets: Record<string, unknown>;
  fonts: Record<string, unknown>;
  textStyles: Record<string, unknown>;
  screenStyles: unknown;
  files: string[];
  fromDefault: string[];
}

/** Makes the screen the screenpack's own. Gives the files it had to copy (none when the screen was already its own). */
export function makeScreenMine(
  stack: CommandStack,
  screen: string,
  defaults: DefaultPack,
  changed: () => void,
): string[] {
  const doc = getScreenpackDocument();
  const source = asObject<Json>(
    defaults.model.screens[screen as keyof Model["screens"]],
  );
  if (
    doc === null ||
    source === undefined ||
    !doc.fromDefault.includes(screen)
  ) {
    return [];
  }
  const copy = clone(source);
  const needs: Needs = {
    files: new Set(),
    sheets: new Set(),
    styles: new Set(),
  };
  collect(copy, "", defaults, needs);

  const ownRoot = asObject(doc.model.textStyles) ?? {};
  const defaultRoot = asObject(defaults.model.textStyles) ?? {};
  const defaultScreenStyles = asObject(source.textStyles) ?? {};
  const newRoot: Json = {};
  const screenStyles: Json = { ...(asObject(copy.textStyles) ?? {}) };
  const newFonts: Json = {};
  for (const id of needs.styles) {
    const style =
      asObject<Json>(defaultScreenStyles[id]) ??
      asObject<Json>(defaultRoot[id]);
    if (style === undefined || defaultScreenStyles[id] !== undefined) {
      if (style !== undefined)
        collectFont(style, doc.model, defaults, newFonts, needs);
      continue;
    }
    // A root style the screenpack lacks joins its root; one it has with another look stays its own for this screen.
    if (ownRoot[id] === undefined) newRoot[id] = clone(style);
    else screenStyles[id] = clone(style);
    collectFont(style, doc.model, defaults, newFonts, needs);
  }
  if (Object.keys(screenStyles).length > 0) copy.textStyles = screenStyles;

  const newSheets: Json = {};
  const ownSheets = asObject(doc.model.sheets) ?? {};
  for (const sheet of needs.sheets) {
    if (ownSheets[sheet] !== undefined) continue;
    const entry = clone(
      asObject<Json>(asObject(defaults.model.sheets)?.[sheet]) ?? {},
    );
    newSheets[sheet] = entry;
    if (typeof entry.image === "string")
      needs.files.add(join(dirname(sheet), entry.image));
  }

  const copiedFiles = [...needs.files]
    .filter((path) => doc.files[path] === undefined)
    .sort();
  const saved: Saved = {
    screen: undefined,
    sheets: {},
    fonts: {},
    textStyles: {},
    screenStyles: undefined,
    files: copiedFiles,
    fromDefault: [...doc.fromDefault],
  };

  stack.push({
    do: () => {
      const current = getScreenpackDocument();
      if (current === null) return;
      saved.fromDefault = [...current.fromDefault];
      current.model.screens = { ...current.model.screens, [screen]: copy };
      const sheets = { ...(asObject(current.model.sheets) ?? {}) };
      Object.assign(sheets, newSheets);
      current.model.sheets = sheets;
      current.model.fonts = {
        ...current.model.fonts,
        ...(newFonts as Record<string, string>),
      };
      current.model.textStyles = {
        ...(asObject(current.model.textStyles) ?? {}),
        ...newRoot,
      };
      const files: FileMap = { ...current.files };
      for (const path of copiedFiles) {
        files[path] = defaults.files[path];
        current.added.add(path);
      }
      for (const id of Object.keys(newFonts)) {
        const path = String(newFonts[id]);
        if (files[path] === undefined) {
          files[path] = defaults.files[path];
          current.added.add(path);
        }
      }
      current.files = files;
      current.fromDefault = current.fromDefault.filter(
        (entry) => entry !== screen && !entry.startsWith(`${screen}/`),
      );
      changed();
    },
    undo: () => {
      const current = getScreenpackDocument();
      if (current === null) return;
      const screens = { ...current.model.screens };
      delete screens[screen as keyof Model["screens"]];
      current.model.screens = screens;
      for (const key of Object.keys(newSheets))
        delete (current.model.sheets as Json)[key];
      for (const key of Object.keys(newFonts)) delete current.model.fonts[key];
      for (const key of Object.keys(newRoot))
        delete (current.model.textStyles as Json)[key];
      const files = { ...current.files };
      for (const path of [
        ...copiedFiles,
        ...Object.values(newFonts).map(String),
      ]) {
        if (current.added.has(path)) {
          delete files[path];
          current.added.delete(path);
        }
      }
      current.files = files;
      current.fromDefault = saved.fromDefault;
      changed();
    },
  });
  return [
    ...copiedFiles,
    ...Object.values(newFonts)
      .map(String)
      .filter((path) => doc.files[path] === undefined),
  ];
}

// The font a copied style names: the screenpack's own font of that id when it has one, else the default's.
function collectFont(
  style: Json,
  own: Model,
  defaults: DefaultPack,
  newFonts: Json,
  needs: Needs,
): void {
  const id = String(style.font ?? "");
  if (id === "" || own.fonts[id] !== undefined) return;
  const path = defaults.fonts[id];
  if (path !== undefined) {
    newFonts[id] = path;
    needs.files.add(path);
  }
}
