import "@openkakutou/web-ui-kit";
import { CommandStack } from "@openkakutou/web-ui-kit";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  getScreenpackDocument,
  resetScreenpackDocumentForTests,
} from "../document/screenpack-document-store.ts";
import { openDefaultScreenpack } from "../input/open-screenpack.ts";
import { getAt } from "../model/edit-path.ts";
import { screenpackWasmTestOptions as bridgeOptions } from "../wasm/screenpack-wasm-test-options.ts";
import type { Model } from "../wasm/types.ts";
import { saveCurrentScreenpack } from "./save.ts";
import { renderSheetEditor } from "./sheet-editor.ts";

const SHEET = "images/cursor.json";
let model: Model;
let stack: CommandStack;
let redraw: ReturnType<typeof vi.fn>;

beforeEach(async () => {
  resetScreenpackDocumentForTests();
  expect((await openDefaultScreenpack({ bridgeOptions })).status).toBe(
    "opened",
  );
  const doc = getScreenpackDocument();
  if (doc === null) throw new Error("no document");
  // As a folder of the person's own: a save writes what changed only.
  doc.origin = "folder";
  model = doc.model as Model;
  stack = new CommandStack();
  redraw = vi.fn();
});

function editor(
  over: Partial<Parameters<typeof renderSheetEditor>[1]> = {},
): HTMLElement {
  const root = document.createElement("div");
  renderSheetEditor(root, {
    model,
    stack,
    onEdited: () => undefined,
    files: () => getScreenpackDocument()?.files ?? {},
    sheetPath: SHEET,
    redraw: redraw as never,
    ...over,
  });
  return root;
}

function change(root: HTMLElement, field: string, detail: unknown): void {
  const target = root.querySelector(`[data-field="${field}"]`);
  if (target === null) throw new Error(`no field ${field}`);
  target.dispatchEvent(
    new CustomEvent("wuik-change", { detail, bubbles: true }),
  );
}

const click = (root: HTMLElement, action: string): void =>
  (root.querySelector(`[data-action="${action}"]`) as HTMLElement).click();

describe("the sprite sheet editor", () => {
  it("lists the frames of the sheet with their rectangle and the animations with their frames and time", () => {
    const root = editor();

    expect(
      [...root.querySelectorAll("[data-frame]")].map(
        (r) => (r as HTMLElement).dataset.frame,
      ),
    ).toEqual(["off", "on"]);
    expect(
      root.querySelector('[data-field="animation.pulse.frames"]'),
    ).not.toBeNull();
    expect(
      root.querySelector('[data-field="animation.pulse.ms"]'),
    ).not.toBeNull();
  });

  it("renames a frame where it is used, as one step", () => {
    const root = editor();

    change(root, "frame.on.name", { value: "lit" });

    expect(getAt(model, ["sheets", SHEET, "frames", "lit"])).toEqual([
      0, 0, 96, 96,
    ]);
    expect(getAt(model, ["sheets", SHEET, "frames", "on"])).toBeUndefined();
    expect(
      getAt(model, [
        "sheets",
        SHEET,
        "animations",
        "pulse",
        "frames",
        "0",
        "frame",
      ]),
    ).toBe("lit");
    expect(redraw).toHaveBeenCalled();
    stack.undo();
    expect(getAt(model, ["sheets", SHEET, "frames", "on"])).toEqual([
      0, 0, 96, 96,
    ]);
    expect(
      getAt(model, [
        "sheets",
        SHEET,
        "animations",
        "pulse",
        "frames",
        "0",
        "frame",
      ]),
    ).toBe("on");
    expect(stack.canUndo).toBe(false);
  });

  it("says why a name cannot be used and changes nothing", () => {
    const root = editor();

    change(root, "frame.on.name", { value: "off" });

    expect(root.querySelector(".sheet-editor__status")?.textContent).toBe(
      "That name is already used on this sheet.",
    );
    expect(stack.canUndo).toBe(false);
  });

  it("moves a frame's rectangle and cuts a new frame from the picture", () => {
    const root = editor();

    change(root, "frame.on.at", { first: "4", second: "2" });
    change(root, "newFrameName", { value: "blink" });
    change(root, "newFrameAt", { first: "64", second: "0" });
    change(root, "newFrameSize", { first: "16", second: "8" });
    click(root, "cut-frame");

    expect(getAt(model, ["sheets", SHEET, "frames", "on"])).toEqual([
      4, 2, 96, 96,
    ]);
    expect(getAt(model, ["sheets", SHEET, "frames", "blink"])).toEqual([
      64, 0, 16, 8,
    ]);
  });

  it("refuses to take away a frame that is shown, and takes away one that is not", () => {
    const root = editor();
    click(
      root.querySelector('[data-frame="on"]') as HTMLElement,
      "delete-frame",
    );
    expect(root.querySelector(".sheet-editor__status")?.textContent).toContain(
      "shown by an animation",
    );

    change(root, "newFrameName", { value: "spare" });
    click(root, "cut-frame");
    const again = editor();
    click(
      again.querySelector('[data-frame="spare"]') as HTMLElement,
      "delete-frame",
    );

    expect(getAt(model, ["sheets", SHEET, "frames", "spare"])).toBeUndefined();
  });

  it("makes an animation of frames, with a time, and changes the frames, the time and the loop of one", async () => {
    const root = editor();

    change(root, "newAnimationName", { value: "blink" });
    change(root, "newAnimationFrames", { value: "on, off, on" });
    change(root, "newAnimationTime", { value: "120" });
    click(root, "make-animation");
    change(root, "animation.pulse.ms", { value: "80" });
    change(root, "animation.pulse.loop", { checked: false });

    expect(
      getAt(model, ["sheets", SHEET, "animations", "blink", "frames"]),
    ).toEqual([
      { frame: "on", ms: 120 },
      { frame: "off", ms: 120 },
      { frame: "on", ms: 120 },
    ]);
    expect(
      getAt(model, [
        "sheets",
        SHEET,
        "animations",
        "pulse",
        "frames",
        "1",
        "ms",
      ]),
    ).toBe(80);
    expect(getAt(model, ["sheets", SHEET, "animations", "pulse", "loop"])).toBe(
      false,
    );
    const lines = await saveLines();
    expect(Object.keys(lines)).toEqual(["images/cursor.json"]);
  });

  it("adds a picture of the computer as a frame: the sheet's picture is longer, the frame is the new part, one step", async () => {
    const compose = vi.fn(async (_sheet: Uint8Array, _picture: Uint8Array) => ({
      bytes: new Uint8Array([7, 7, 7]),
      rect: [0, 32, 20, 10] as [number, number, number, number],
    }));
    const root = editor({
      compose,
      readBytes: async () => new Uint8Array([1]),
    });
    const before = getScreenpackDocument()?.files["images/cursor.png"];

    (
      root.querySelector('[data-field="addPictureFrame"]') as HTMLElement
    ).dispatchEvent(
      new CustomEvent("wuik-files-selected", {
        detail: { files: [new File(["x"], "spark.png")], rejected: [] },
        bubbles: true,
      }),
    );
    await vi.waitFor(() =>
      expect(getAt(model, ["sheets", SHEET, "frames", "spark"])).toEqual([
        0, 32, 20, 10,
      ]),
    );

    expect(getScreenpackDocument()?.files["images/cursor.png"]).toEqual(
      new Uint8Array([7, 7, 7]),
    );
    expect(getScreenpackDocument()?.added.has("images/cursor.png")).toBe(true);
    expect(compose).toHaveBeenCalledTimes(1);
    stack.undo();
    expect(getScreenpackDocument()?.files["images/cursor.png"]).toBe(before);
    expect(getScreenpackDocument()?.added.has("images/cursor.png")).toBe(false);
    expect(getAt(model, ["sheets", SHEET, "frames", "spark"])).toBeUndefined();
  });
});

async function saveLines(): Promise<Record<string, number>> {
  const written: Record<string, Uint8Array> = {};
  const outcome = await saveCurrentScreenpack({
    write: async (changed) => void Object.assign(written, changed),
    bridgeOptions,
  });
  expect(outcome.status, JSON.stringify(outcome)).toBe("saved");
  return Object.fromEntries(Object.keys(written).map((k) => [k, 1]));
}
