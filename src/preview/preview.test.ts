import { CommandStack } from "@openkakutou/web-ui-kit";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { findPart } from "../model/parts.ts";
import type { Drawing, Model } from "../wasm/types.ts";
import type { AssetStore } from "./asset-store.ts";
import {
  type PreviewContext,
  type PreviewHandle,
  createPreview,
} from "./preview.ts";

class FakeResizeObserver {
  observe(): void {}
  disconnect(): void {}
}

const DRAWING: Drawing = {
  width: 800,
  height: 450,
  ops: [],
  glyphs: [],
  parts: [
    { id: "title/background/0", x: 0, y: 0, w: 800, h: 450, from: 0, to: 1 },
    { id: "title/logo", x: 300, y: 50, w: 200, h: 100, from: 1, to: 2 },
    { id: "title/version", x: 700, y: 420, w: 80, h: 20, from: 2, to: 3 },
    { id: "title/menu", x: 300, y: 200, w: 200, h: 117, from: 3, to: 4 },
  ],
};

function model(): Model {
  return {
    name: "x",
    fonts: {},
    screens: {
      title: {
        background: [
          { anchor: "topLeft", pivot: "", offset: [0, 0], size: [400, 100] },
        ],
        logo: { anchor: "top", pivot: "", offset: [0, 14], size: [100, null] },
        menu: {
          anchor: "center",
          pivot: "",
          offset: [0, 4],
          size: null,
          spacing: 6.5,
          visibleEntries: 0,
        },
      },
    },
  };
}

let preview: PreviewHandle;
let current: Model;
let stack: CommandStack;
let onEdited: ReturnType<typeof vi.fn>;
let onSelect: ReturnType<typeof vi.fn>;
let editable = true;

function build(): void {
  current = model();
  stack = new CommandStack();
  onEdited = vi.fn();
  onSelect = vi.fn();
  const context: PreviewContext = {
    current: () => ({
      model: current,
      assetFiles: {},
      assets: { prepare: async () => false } as unknown as AssetStore,
    }),
    isEditable: () => editable,
    stack,
    onEdited: onEdited as never,
    onSelect: onSelect as never,
    onParts: () => undefined,
    onProblem: () => undefined,
    draw: (async () => ({ ok: true, drawing: DRAWING })) as never,
    devicePixelRatio: () => 1,
  };
  preview = createPreview(context);
  document.body.appendChild(preview.element);
  Object.defineProperty(preview.element, "clientWidth", { value: 800 });
  Object.defineProperty(preview.element, "clientHeight", { value: 450 });
  preview.element.getBoundingClientRect = () => ({
    left: 0,
    top: 0,
    width: 800,
    height: 450,
    right: 800,
    bottom: 450,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  });
}

function pointer(
  type: string,
  x: number,
  y: number,
  target?: EventTarget,
): void {
  const event = new MouseEvent(type, {
    clientX: x,
    clientY: y,
    button: 0,
    bubbles: true,
  });
  (target ?? preview.element).dispatchEvent(event);
}

beforeEach(async () => {
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
  HTMLCanvasElement.prototype.getContext = (() => null) as never;
  editable = true;
  build();
  preview.setScreen("title");
  await preview.refresh();
});

afterEach(() => {
  preview.dispose();
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

describe("the picture", () => {
  it("chooses the part under a click, outlines it, and tells the shell", () => {
    pointer("pointerdown", 400, 100);

    expect(preview.selected()).toBe("title/logo");
    expect(onSelect).toHaveBeenLastCalledWith("title/logo");
    const outline = preview.element.querySelector(
      ".preview__outline",
    ) as HTMLElement;
    expect(outline.hidden).toBe(false);
    expect([
      outline.style.left,
      outline.style.top,
      outline.style.width,
      outline.style.height,
    ]).toEqual(["300px", "50px", "200px", "100px"]);
  });

  it("moves a part by a drag, in units of a hundredth of the height, as one step of the history", () => {
    pointer("pointerdown", 400, 100);

    pointer("pointermove", 436, 127); // 36 px across = 8 units, 27 px down = 6 units of 4.5 px
    pointer("pointerup", 436, 127);

    expect(findPart(current, "title/logo")).toMatchObject({
      anchor: "top",
      offset: [8, 20],
    });
    stack.undo();
    expect(findPart(current, "title/logo")?.offset).toEqual([0, 14]);
    expect(stack.canUndo).toBe(false);
  });

  it("leaves no step for a click that did not move", () => {
    pointer("pointerdown", 400, 100);
    pointer("pointerup", 400, 100);

    expect(stack.canUndo).toBe(false);
  });

  it("does not move a part of a screen that is not the person's own", () => {
    editable = false;
    pointer("pointerdown", 400, 100);

    pointer("pointermove", 500, 200);
    pointer("pointerup", 500, 200);

    expect(preview.selected()).toBe("title/logo");
    expect(findPart(current, "title/logo")?.offset).toEqual([0, 14]);
  });

  it("does not move a part the model does not hold, the version taken from the default", () => {
    pointer("pointerdown", 720, 430);

    pointer("pointermove", 760, 400);
    pointer("pointerup", 760, 400);

    expect(preview.selected()).toBe("title/version");
    expect(stack.canUndo).toBe(false);
  });

  it("resizes from the corner handle, as one step", () => {
    pointer("pointerdown", 400, 100);
    const handle = preview.element.querySelector(
      ".preview__handle",
    ) as HTMLElement;
    expect(handle.hidden).toBe(false);

    pointer("pointerdown", 500, 150, handle);
    pointer("pointermove", 545, 150, handle); // 45 px = 10 units; pivot at the top centre: 20 units more width
    pointer("pointerup", 545, 150, handle);

    expect(findPart(current, "title/logo")?.size).toEqual([120, null]);
    stack.undo();
    expect(findPart(current, "title/logo")?.size).toEqual([100, null]);
  });

  it("puts the part back when Escape cancels the drag", () => {
    pointer("pointerdown", 400, 100);
    pointer("pointermove", 480, 160);

    preview.element.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    pointer("pointerup", 480, 160);

    expect(findPart(current, "title/logo")?.offset).toEqual([0, 14]);
    expect(stack.canUndo).toBe(false);
  });

  it("goes through the parts with Tab and Shift+Tab, and lets the keyboard leave past the last", () => {
    const key = (shiftKey: boolean) =>
      preview.element.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Tab",
          shiftKey,
          bubbles: true,
          cancelable: true,
        }),
      );

    key(false);
    expect(preview.selected()).toBe("title/background/0");
    key(false);
    expect(preview.selected()).toBe("title/logo");
    key(true);
    expect(preview.selected()).toBe("title/background/0");
    key(true);
    expect(preview.selected()).toBeNull();
  });

  it("moves the chosen part by an arrow key, one unit, ten with Shift", () => {
    preview.select("title/logo");
    const arrow = (key: string, shiftKey = false) =>
      preview.element.dispatchEvent(
        new KeyboardEvent("keydown", {
          key,
          shiftKey,
          bubbles: true,
          cancelable: true,
        }),
      );

    arrow("ArrowLeft");
    arrow("ArrowDown", true);

    expect(findPart(current, "title/logo")?.offset).toEqual([-1, 24]);
  });
});

describe("a menu on the picture", () => {
  function handles() {
    return {
      spacing: preview.element.querySelector(
        ".preview__handle--spacing",
      ) as HTMLElement,
      entries: preview.element.querySelector(
        ".preview__handle--entries",
      ) as HTMLElement,
    };
  }

  it("has a handle for its spacing and one for the entries it shows, and a part with no spacing has none", () => {
    pointer("pointerdown", 400, 250);
    expect(preview.selected()).toBe("title/menu");
    expect(handles().spacing.hidden).toBe(false);
    expect(handles().entries.hidden).toBe(false);

    pointer("pointerdown", 400, 100);

    expect(handles().spacing.hidden).toBe(true);
    expect(handles().entries.hidden).toBe(true);
  });

  it("drags the spacing from the bottom-left handle: each of the rows moves by its share, one step", () => {
    pointer("pointerdown", 400, 250);
    const handle = handles().spacing;

    pointer("pointerdown", 300, 317, handle);
    pointer("pointermove", 300, 344, handle); // 27 px = 6 units; the box holds 4 rows of 29.25 px
    pointer("pointerup", 300, 344, handle);

    expect(findPart(current, "title/menu")?.spacing).toBe(8);
    stack.undo();
    expect(findPart(current, "title/menu")?.spacing).toBe(6.5);
    expect(stack.canUndo).toBe(false);
  });

  it("drags the entries shown from the bottom-right handle: one more for each pitch, and undo gives back the 'all' it had", () => {
    pointer("pointerdown", 400, 250);
    const handle = handles().entries;

    pointer("pointerdown", 500, 317, handle);
    pointer("pointermove", 500, 377, handle); // two pitches down
    pointer("pointerup", 500, 377, handle);

    expect(findPart(current, "title/menu")?.visibleEntries).toBe(6);
    stack.undo();
    expect(findPart(current, "title/menu")?.visibleEntries).toBe(0);
  });

  it("drags a menu laid out in a row along the row: the spacing from the left handle, the entries from the right", () => {
    (findPart(current, "title/menu") as Record<string, unknown>).direction =
      "horizontal";
    pointer("pointerdown", 400, 250);
    expect(handles().spacing.classList.contains("preview__handle--along")).toBe(
      true,
    );

    pointer("pointerdown", 300, 317, handles().spacing);
    pointer("pointermove", 327, 317, handles().spacing); // 27 px along the row = 6 units over 7 pitches
    pointer("pointerup", 327, 317, handles().spacing);
    pointer("pointerdown", 500, 317, handles().entries);
    pointer("pointermove", 590, 317, handles().entries); // three pitches along
    pointer("pointerup", 590, 317, handles().entries);

    expect(findPart(current, "title/menu")?.spacing).toBeGreaterThan(6.5);
    expect(findPart(current, "title/menu")?.visibleEntries).toBeGreaterThan(0);
  });

  it("leaves the menu alone when Escape cancels the drag", () => {
    pointer("pointerdown", 400, 250);
    const handle = handles().spacing;
    pointer("pointerdown", 300, 317, handle);
    pointer("pointermove", 300, 400, handle);

    preview.element.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    pointer("pointerup", 300, 400, handle);

    expect(findPart(current, "title/menu")?.spacing).toBe(6.5);
    expect(stack.canUndo).toBe(false);
  });
});

describe("the time a screen is shown at", () => {
  it("draws at the time asked, and at the end of every transition otherwise", async () => {
    const seen: number[] = [];
    preview.dispose();
    document.body.replaceChildren();
    current = model();
    preview = createPreview({
      current: () => ({
        model: current,
        assetFiles: {},
        assets: { prepare: async () => false } as unknown as AssetStore,
      }),
      isEditable: () => true,
      stack: new CommandStack(),
      onEdited: () => undefined,
      onSelect: () => undefined,
      onParts: () => undefined,
      onProblem: () => undefined,
      draw: (async (
        _f: unknown,
        _m: unknown,
        _s: unknown,
        _w: unknown,
        _h: unknown,
        elapsed: number,
      ) => {
        seen.push(elapsed);
        return { ok: true, drawing: DRAWING };
      }) as never,
      devicePixelRatio: () => 1,
    });
    document.body.appendChild(preview.element);
    preview.setScreen("title");
    await preview.refresh();

    preview.setElapsed(120);
    await preview.refresh();

    expect(seen[0]).toBe(5000);
    expect(seen[seen.length - 1]).toBe(120);
  });

  it("replays from the start to the end over the time given, then stays at the end", async () => {
    const seen: number[] = [];
    let now = 0;
    const waiting: (() => void)[] = [];
    preview.dispose();
    document.body.replaceChildren();
    current = model();
    preview = createPreview({
      current: () => ({
        model: current,
        assetFiles: {},
        assets: { prepare: async () => false } as unknown as AssetStore,
      }),
      isEditable: () => true,
      stack: new CommandStack(),
      onEdited: () => undefined,
      onSelect: () => undefined,
      onParts: () => undefined,
      onProblem: () => undefined,
      draw: (async (
        _f: unknown,
        _m: unknown,
        _s: unknown,
        _w: unknown,
        _h: unknown,
        elapsed: number,
      ) => {
        seen.push(elapsed);
        return { ok: true, drawing: DRAWING };
      }) as never,
      devicePixelRatio: () => 1,
      clock: {
        now: () => now,
        next: (callback) => void waiting.push(callback),
      },
    });
    document.body.appendChild(preview.element);
    preview.setScreen("title");
    await preview.refresh();
    seen.length = 0;

    const playing = preview.replay(1000);
    for (const t of [250, 600, 1000]) {
      await vi
        .waitFor(() => expect(waiting.length).toBeGreaterThan(0), {
          timeout: 200,
        })
        .catch(() => undefined);
      now = t;
      waiting.shift()?.();
      await Promise.resolve();
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    await playing;

    expect(seen[0]).toBe(0);
    expect(seen).toContain(250);
    expect(seen[seen.length - 1]).toBe(5000);
  });
});
