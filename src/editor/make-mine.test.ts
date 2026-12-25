import { CommandStack } from "@openkakutou/web-ui-kit";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  getScreenpackDocument,
  hasUnsavedScreenpackChanges,
  resetScreenpackDocumentForTests,
} from "../document/screenpack-document-store.ts";
import { openScreenpackFolder } from "../input/open-screenpack.ts";
import type { DefaultPack } from "../shell/default-pack.ts";
import {
  defaultScreenpackFiles,
  loadScreenpack,
} from "../wasm/screenpack-bridge.ts";
import { screenpackWasmTestOptions as bridgeOptions } from "../wasm/screenpack-wasm-test-options.ts";
import type { FileMap } from "../wasm/types.ts";
import { makeScreenMine } from "./make-mine.ts";
import { saveCurrentScreenpack } from "./save.ts";

let defaults: DefaultPack;

beforeEach(async () => {
  resetScreenpackDocumentForTests();
  const files = await defaultScreenpackFiles(bridgeOptions);
  if (!files.ok) throw new Error(files.error);
  const loaded = await loadScreenpack(files.files, bridgeOptions);
  if (!loaded.ok) throw new Error(loaded.error);
  defaults = {
    files: files.files,
    fonts: loaded.model.fonts,
    model: loaded.model,
  };
});

/** A screenpack that is the default one without its title screen and the logo only that screen shows. */
async function packWithoutTitle(
  without: string[] = ["screens/title.json", "images/logo.png"],
): Promise<void> {
  const own = Object.entries(defaults.files).filter(
    ([name]) => !without.includes(name),
  );
  const gathered = own.map(([path, bytes]) => ({
    relativePath: path,
    file: new File([bytes as BlobPart], path.split("/").pop() ?? path),
  }));
  const outcome = await openScreenpackFolder(gathered, { bridgeOptions });
  expect(outcome).toEqual({ status: "opened" });
}

describe("makeScreenMine", () => {
  it("copies a screen taken from the default into the screenpack, with the files it names, and the screen is then its own", async () => {
    await packWithoutTitle();
    const doc = getScreenpackDocument();
    expect(doc?.fromDefault).toContain("title");
    const changed = vi.fn();

    const copied = makeScreenMine(
      new CommandStack(),
      "title",
      defaults,
      changed,
    );

    expect(doc?.model.screens.title).toBeDefined();
    expect(doc?.fromDefault).not.toContain("title");
    expect(copied).toContain("images/logo.png");
    expect(doc?.files["images/logo.png"]).toEqual(
      defaults.files["images/logo.png"],
    );
    expect(doc?.added.has("images/logo.png")).toBe(true);
    expect(hasUnsavedScreenpackChanges()).toBe(true);
    expect(changed).toHaveBeenCalled();
  });

  it("is one undo step that takes the screen and its files out again", async () => {
    await packWithoutTitle();
    const stack = new CommandStack();
    makeScreenMine(stack, "title", defaults, () => undefined);

    stack.undo();

    const doc = getScreenpackDocument();
    expect(doc?.model.screens.title).toBeUndefined();
    expect(doc?.fromDefault).toContain("title");
    expect(doc?.files["images/logo.png"]).toBeUndefined();
    expect(hasUnsavedScreenpackChanges()).toBe(false);
    expect(stack.canUndo).toBe(false);
  });

  it("is saved as a new screen file and its images, and the result loads", async () => {
    await packWithoutTitle();
    makeScreenMine(new CommandStack(), "title", defaults, () => undefined);
    const written: FileMap = {};

    const outcome = await saveCurrentScreenpack({
      write: async (changed) => {
        Object.assign(written, changed);
        return undefined;
      },
      bridgeOptions,
    });

    expect(outcome.status).toBe("saved");
    expect(Object.keys(written).sort()).toEqual([
      "images/logo.png",
      "screens/title.json",
    ]);
    const doc = getScreenpackDocument();
    const reloaded = await loadScreenpack(
      { ...doc?.files, ...written } as FileMap,
      bridgeOptions,
    );
    expect(reloaded.ok, JSON.stringify(reloaded)).toBe(true);
  });

  it("copies a sprite sheet with its picture, and the entry of the model that the library writes as the sheet's file", async () => {
    await packWithoutTitle([
      "screens/characterSelect.json",
      "images/cursor.json",
      "images/cursor.png",
    ]);
    const doc = getScreenpackDocument();

    const copied = makeScreenMine(
      new CommandStack(),
      "characterSelect",
      defaults,
      () => undefined,
    );

    expect(copied).toContain("images/cursor.png");
    expect(Object.keys((doc?.model.sheets ?? {}) as object)).toContain(
      "images/cursor.json",
    );
    const written: FileMap = {};
    const outcome = await saveCurrentScreenpack({
      write: async (changed) => void Object.assign(written, changed),
      bridgeOptions,
    });
    expect(outcome.status).toBe("saved");
    expect(Object.keys(written)).toContain("images/cursor.json");
    expect(Object.keys(written)).toContain("screens/characterSelect.json");
  });

  it("copies a text style and its font that the screenpack lacks, and keeps its own style of the same name for the other screens", async () => {
    await packWithoutTitle(["screens/error.json"]);
    const doc = getScreenpackDocument();
    if (doc === null) throw new Error("no document");
    const model = structuredClone(defaults.model);
    (model.textStyles as Record<string, unknown>).fancy = {
      font: "display",
      size: 5,
      color: "#ff0000",
    };
    (model.fonts as Record<string, string>).display = "fonts/NotoSans-Bold.ttf";
    (model.screens.error as { title: { style: string } }).title.style = "fancy";
    doc.model.fonts = {
      body: doc.model.fonts.body ?? "fonts/NotoSans-Regular.ttf",
    };
    (doc.model.textStyles as Record<string, unknown>).fancy = {
      font: "body",
      size: 1,
      color: "#00ff00",
    };

    makeScreenMine(
      new CommandStack(),
      "error",
      { ...defaults, model, fonts: model.fonts },
      () => undefined,
    );

    // the screenpack has a "fancy" of its own: the copy's one stays with the screen
    expect(
      (doc.model.textStyles as Record<string, { size: number }>).fancy.size,
    ).toBe(1);
    expect(
      (
        doc.model.screens.error as {
          textStyles: Record<string, { size: number }>;
        }
      ).textStyles.fancy.size,
    ).toBe(5);
    expect(doc.model.fonts.display).toBe("fonts/NotoSans-Bold.ttf");
  });

  it("does nothing for a screen the screenpack already has", async () => {
    await packWithoutTitle();
    const stack = new CommandStack();

    expect(makeScreenMine(stack, "options", defaults, () => undefined)).toEqual(
      [],
    );
    expect(stack.canUndo).toBe(false);
  });
});
