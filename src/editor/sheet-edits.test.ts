import { describe, expect, it } from "vitest";
import type { Model } from "../wasm/types.ts";
import {
  addAnimation,
  cutFrame,
  deleteAnimation,
  deleteFrame,
  renameFrame,
  setAnimationFrames,
  setAnimationLoop,
  setAnimationTime,
  setFrameRect,
  sheetUsers,
} from "./sheet-edits.ts";

function model(): Model {
  return {
    name: "x",
    fonts: {},
    sheets: {
      "images/cursor.json": {
        image: "cursor.png",
        frames: { on: [0, 0, 32, 32], off: [32, 0, 32, 32] },
        animations: {
          pulse: {
            frames: [
              { frame: "on", ms: 500 },
              { frame: "off", ms: 250 },
            ],
            loop: null,
          },
        },
      },
    },
    screens: {
      characterSelect: {
        cursor: {
          p1: {
            type: "image",
            sheet: "images/cursor.json",
            animation: "pulse",
          },
          p2: { type: "image", sheet: "images/cursor.json", frame: "on" },
        },
      },
      title: { logo: { type: "image", image: "images/logo.png", sheet: "" } },
    },
  } as unknown as Model;
}

const sheet = "images/cursor.json";

describe("sheetUsers", () => {
  it("finds the elements that show a sheet, wherever they are in the screens", () => {
    const users = sheetUsers(model(), sheet);

    expect(users.map((u) => u.path.join("/"))).toEqual([
      "screens/characterSelect/cursor/p1",
      "screens/characterSelect/cursor/p2",
    ]);
  });
});

describe("cutFrame and setFrameRect", () => {
  it("cuts a named frame from the picture", () => {
    expect(cutFrame(model(), sheet, " blink ", [64, 0, 16, 16])).toEqual({
      ok: true,
      changes: [
        [
          ["sheets", sheet, "frames", "blink"],
          [64, 0, 16, 16],
        ],
      ],
    });
  });

  it("refuses a name that is empty, taken or odd, and a rectangle that is empty, negative or past the picture", () => {
    expect(cutFrame(model(), sheet, "", [0, 0, 1, 1])).toEqual({
      ok: false,
      reason: "empty",
    });
    expect(cutFrame(model(), sheet, "on", [0, 0, 1, 1])).toEqual({
      ok: false,
      reason: "taken",
    });
    expect(cutFrame(model(), sheet, "a", [0, 0, 0, 5])).toEqual({
      ok: false,
      reason: "outside",
    });
    expect(
      cutFrame(model(), sheet, "a", [60, 0, 10, 10], { width: 64, height: 32 }),
    ).toEqual({ ok: false, reason: "outside" });
  });

  it("moves or resizes a frame that is there", () => {
    expect(setFrameRect(model(), sheet, "on", [2, 2, 30, 30])).toEqual({
      ok: true,
      changes: [
        [
          ["sheets", sheet, "frames", "on"],
          [2, 2, 30, 30],
        ],
      ],
    });
    expect(setFrameRect(model(), sheet, "nope", [0, 0, 1, 1])).toEqual({
      ok: false,
      reason: "unknown",
    });
  });
});

describe("renameFrame", () => {
  it("renames the frame, in the sheet's animations and in the elements that show it", () => {
    const outcome = renameFrame(model(), sheet, "on", "lit");

    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.changes).toEqual([
      [
        ["sheets", sheet, "frames", "lit"],
        [0, 0, 32, 32],
      ],
      [["sheets", sheet, "frames", "on"], undefined],
      [["sheets", sheet, "animations", "pulse", "frames", "0", "frame"], "lit"],
      [["screens", "characterSelect", "cursor", "p2", "frame"], "lit"],
    ]);
  });

  it("changes nothing for the same name, and refuses an empty, a taken and an unknown one", () => {
    expect(renameFrame(model(), sheet, "on", "on")).toEqual({
      ok: true,
      changes: [],
    });
    expect(renameFrame(model(), sheet, "on", "")).toEqual({
      ok: false,
      reason: "empty",
    });
    expect(renameFrame(model(), sheet, "on", "off")).toEqual({
      ok: false,
      reason: "taken",
    });
    expect(renameFrame(model(), sheet, "zzz", "a")).toEqual({
      ok: false,
      reason: "unknown",
    });
  });
});

describe("deleteFrame", () => {
  it("refuses a frame that an animation or an element shows", () => {
    expect(deleteFrame(model(), sheet, "on")).toEqual({
      ok: false,
      reason: "used",
    });
    expect(deleteFrame(model(), sheet, "off")).toEqual({
      ok: false,
      reason: "used",
    });
  });

  it("takes away a frame nothing shows", () => {
    const m = model();
    (m.sheets as Record<string, { frames: Record<string, number[]> }>)[
      sheet
    ].frames.spare = [0, 32, 8, 8];

    expect(deleteFrame(m, sheet, "spare")).toEqual({
      ok: true,
      changes: [[["sheets", sheet, "frames", "spare"], undefined]],
    });
  });
});

describe("animations", () => {
  it("makes an animation of frames of the sheet, each for the same time", () => {
    expect(
      addAnimation(model(), sheet, "blink", ["on", "off", "on"], 120),
    ).toEqual({
      ok: true,
      changes: [
        [
          ["sheets", sheet, "animations", "blink"],
          {
            frames: [
              { frame: "on", ms: 120 },
              { frame: "off", ms: 120 },
              { frame: "on", ms: 120 },
            ],
            loop: null,
          },
        ],
      ],
    });
  });

  it("refuses an animation with no frame, a taken name, or a frame the sheet lacks", () => {
    expect(addAnimation(model(), sheet, "blink", [], 100)).toEqual({
      ok: false,
      reason: "empty",
    });
    expect(addAnimation(model(), sheet, "pulse", ["on"], 100)).toEqual({
      ok: false,
      reason: "taken",
    });
    expect(addAnimation(model(), sheet, "blink", ["gone"], 100)).toEqual({
      ok: false,
      reason: "unknown",
    });
  });

  it("keeps the time of a frame that stays where it is when the frames are changed", () => {
    const outcome = setAnimationFrames(
      model(),
      sheet,
      "pulse",
      ["on", "off", "on"],
      90,
    );

    expect(outcome).toEqual({
      ok: true,
      changes: [
        [
          ["sheets", sheet, "animations", "pulse", "frames"],
          [
            { frame: "on", ms: 500 },
            { frame: "off", ms: 250 },
            { frame: "on", ms: 90 },
          ],
        ],
      ],
    });
  });

  it("sets the time of every frame, and whether it loops (an unset loop is the format's default, on)", () => {
    expect(setAnimationTime(model(), sheet, "pulse", 80)).toEqual({
      ok: true,
      changes: [
        [
          ["sheets", sheet, "animations", "pulse", "frames"],
          [
            { frame: "on", ms: 80 },
            { frame: "off", ms: 80 },
          ],
        ],
      ],
    });
    expect(setAnimationLoop(model(), sheet, "pulse", false)).toEqual({
      ok: true,
      changes: [[["sheets", sheet, "animations", "pulse", "loop"], false]],
    });
    expect(setAnimationLoop(model(), sheet, "pulse", true)).toEqual({
      ok: true,
      changes: [[["sheets", sheet, "animations", "pulse", "loop"], null]],
    });
  });

  it("refuses to delete an animation an element shows", () => {
    expect(deleteAnimation(model(), sheet, "pulse")).toEqual({
      ok: false,
      reason: "used",
    });
    const m = model();
    (m.sheets as Record<string, { animations: Record<string, unknown> }>)[
      sheet
    ].animations.spare = { frames: [{ frame: "on", ms: 1 }] };
    expect(deleteAnimation(m, sheet, "spare")).toEqual({
      ok: true,
      changes: [[["sheets", sheet, "animations", "spare"], undefined]],
    });
  });
});
