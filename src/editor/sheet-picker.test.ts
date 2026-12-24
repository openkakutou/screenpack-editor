import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderSheetPicker, sheetImagePath } from "./sheet-picker.ts";

beforeEach(() => {
  HTMLCanvasElement.prototype.getContext = (() => null) as never;
});

const sheet = {
  image: "cursor.png",
  frames: { off: [32, 0, 32, 32], on: [0, 0, 32, 32] },
  animations: { pulse: { frames: [{ frame: "on", ms: 500 }] } },
};

function picker(over: Partial<Parameters<typeof renderSheetPicker>[0]> = {}) {
  const onFrame = vi.fn();
  const onAnimation = vi.fn();
  const decode = vi.fn(
    async () => ({ width: 64, height: 32 }) as unknown as ImageBitmap,
  );
  const root = renderSheetPicker({
    sheetPath: "images/cursor.json",
    sheet,
    files: { "images/cursor.png": new Uint8Array([1]) },
    frame: "",
    animation: "pulse",
    onFrame,
    onAnimation,
    decode,
    ...over,
  });
  return { root, onFrame, onAnimation, decode };
}

describe("sheetImagePath", () => {
  it("is the picture named by a sheet, in the sheet's own folder", () => {
    expect(sheetImagePath("images/cursor.json", "cursor.png")).toBe(
      "images/cursor.png",
    );
    expect(sheetImagePath("cursor.json", "cursor.png")).toBe("cursor.png");
  });
});

describe("renderSheetPicker", () => {
  it("shows None, a button for each frame in order, and one for each animation, in two named groups", () => {
    const { root } = picker();

    const groups = [...root.querySelectorAll("[role=group]")].map((g) =>
      g.getAttribute("aria-label"),
    );
    expect(groups).toEqual(["Frame", "Animation"]);
    expect(
      [...root.querySelectorAll(".sheet-picker__group:first-child button")].map(
        (b) => b.textContent,
      ),
    ).toEqual(["None", "off", "on"]);
    expect(
      [...root.querySelectorAll(".sheet-picker__group:last-child button")].map(
        (b) => b.textContent,
      ),
    ).toEqual(["pulse"]);
  });

  it("marks the animation chosen as pressed, and none of the frames", () => {
    const { root } = picker();

    const pressed = [...root.querySelectorAll("button[aria-pressed=true]")].map(
      (b) => b.textContent,
    );

    expect(pressed).toEqual(["pulse"]);
  });

  it("reports a frame, an animation, and None as the empty frame", () => {
    const { root, onFrame, onAnimation } = picker();
    const button = (text: string) =>
      [...root.querySelectorAll("button")].find(
        (b) => b.textContent === text,
      ) as HTMLElement;

    button("on").click();
    button("pulse").click();
    button("None").click();

    expect(onFrame.mock.calls).toEqual([["on"], [""]]);
    expect(onAnimation.mock.calls).toEqual([["pulse"]]);
  });

  it("decodes the sheet's picture once for all the thumbnails, and leaves them blank when it cannot", async () => {
    const { decode } = picker();
    expect(decode).toHaveBeenCalledTimes(1);

    const failing = picker({
      decode: async () => {
        throw new Error("bad image");
      },
    });
    await Promise.resolve();
    expect(failing.root.querySelectorAll("canvas")).toHaveLength(4);
  });

  it("has no animation group for a sheet with no animation", () => {
    const { root } = picker({ sheet: { ...sheet, animations: {} } });

    expect(root.querySelectorAll("[role=group]")).toHaveLength(1);
  });
});
