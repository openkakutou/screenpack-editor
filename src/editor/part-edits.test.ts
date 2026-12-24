import { CommandStack } from "@openkakutou/web-ui-kit";
import { describe, expect, it, vi } from "vitest";
import { getAt, setAt } from "../model/edit-path.ts";
import { findPart } from "../model/parts.ts";
import type { Model } from "../wasm/types.ts";
import {
  commitAt,
  commitMove,
  commitResize,
  commitValue,
  nudgeOfKey,
  nudgePart,
} from "./part-edits.ts";

function model(): Model {
  return {
    name: "x",
    fonts: {},
    screens: {
      title: {
        logo: { anchor: "top", pivot: "", offset: [0, 14], size: [100, null] },
      },
    },
  };
}

describe("nudgeOfKey", () => {
  it("is one unit for an arrow key and ten with Shift, nothing for another key", () => {
    expect(nudgeOfKey("ArrowLeft", false)).toEqual({ dx: -1, dy: 0 });
    expect(nudgeOfKey("ArrowDown", true)).toEqual({ dx: 0, dy: 10 });
    expect(nudgeOfKey("a", false)).toBeNull();
  });
});

describe("commitMove", () => {
  it("is one history step for a whole drag, and undo puts the offset back", () => {
    const m = model();
    const stack = new CommandStack();
    const logo = findPart(m, "title/logo");
    // the drag moved the offset live, step by step, before it is committed
    if (logo) logo.offset = [5, 20];

    commitMove(stack, m, "title/logo", [0, 14], [5, 20], () => undefined);
    stack.undo();

    expect(logo?.offset).toEqual([0, 14]);
    expect(stack.canUndo).toBe(false);
    stack.redo();
    expect(logo?.offset).toEqual([5, 20]);
  });

  it("records nothing for a drag that ended where it began", () => {
    const stack = new CommandStack();

    commitMove(stack, model(), "title/logo", [0, 14], [0, 14], () => undefined);

    expect(stack.canUndo).toBe(false);
  });

  it("tells the caller after the move, the undo and the redo", () => {
    const changed = vi.fn();
    const stack = new CommandStack();
    commitMove(stack, model(), "title/logo", [0, 14], [1, 14], changed);

    stack.undo();
    stack.redo();

    expect(changed).toHaveBeenCalledTimes(3);
  });
});

describe("nudgePart", () => {
  it("moves the offset by the arrow and joins the key presses that follow it into one step", () => {
    const m = model();
    const stack = new CommandStack();

    nudgePart(stack, m, "title/logo", 1, 0, () => undefined);
    nudgePart(stack, m, "title/logo", 1, 0, () => undefined);

    expect(findPart(m, "title/logo")?.offset).toEqual([2, 14]);
    stack.undo();
    expect(findPart(m, "title/logo")?.offset).toEqual([0, 14]);
    expect(stack.canUndo).toBe(false);
  });

  it("does nothing for a part the model does not hold", () => {
    const stack = new CommandStack();

    nudgePart(stack, model(), "title/version", 1, 0, () => undefined);

    expect(stack.canUndo).toBe(false);
  });
});

describe("commitResize", () => {
  it("is one step that undo takes back to the old size", () => {
    const m = model();
    const stack = new CommandStack();
    const logo = findPart(m, "title/logo");
    if (logo) logo.size = [120, null];

    commitResize(
      stack,
      m,
      "title/logo",
      [100, null],
      [120, null],
      () => undefined,
    );
    stack.undo();

    expect(logo?.size).toEqual([100, null]);
  });
});

describe("commitValue", () => {
  it("sets a field of a part as one step, and undo puts the old value back", () => {
    const m = model();
    const stack = new CommandStack();

    commitValue(
      stack,
      m,
      "title/logo",
      "anchor",
      "top",
      "left",
      () => undefined,
    );

    expect(findPart(m, "title/logo")?.anchor).toBe("left");
    stack.undo();
    expect(findPart(m, "title/logo")?.anchor).toBe("top");
    stack.redo();
    expect(findPart(m, "title/logo")?.anchor).toBe("left");
  });

  it("joins the edits of one field that follow each other, typing in a box for one", () => {
    const m = model();
    const stack = new CommandStack();

    commitValue(
      stack,
      m,
      "title/logo",
      "offset",
      [0, 14],
      [1, 14],
      () => undefined,
    );
    commitValue(
      stack,
      m,
      "title/logo",
      "offset",
      [1, 14],
      [12, 14],
      () => undefined,
    );
    stack.undo();

    expect(findPart(m, "title/logo")?.offset).toEqual([0, 14]);
    expect(stack.canUndo).toBe(false);
  });

  it("records nothing when the value does not change", () => {
    const stack = new CommandStack();

    commitValue(
      stack,
      model(),
      "title/logo",
      "anchor",
      "top",
      "top",
      () => undefined,
    );

    expect(stack.canUndo).toBe(false);
  });
});

describe("commitAt", () => {
  it("sets a value of the model by its path as one step, and undo takes it back, even a made object", () => {
    const m = model();
    const stack = new CommandStack();

    commitAt(
      stack,
      m,
      ["textStyles", "heading", "outline", "width"],
      undefined,
      0.2,
      () => undefined,
    );

    expect(getAt(m, ["textStyles", "heading", "outline", "width"])).toBe(0.2);
    stack.undo();
    expect(
      getAt(m, ["textStyles", "heading", "outline", "width"]),
    ).toBeUndefined();
    stack.redo();
    expect(getAt(m, ["textStyles", "heading", "outline", "width"])).toBe(0.2);
  });

  it("removes the key when the new value is undefined, and undo puts it back", () => {
    const m = model();
    setAt(m, ["sounds", "move"], "sounds/move.ogg");
    const stack = new CommandStack();

    commitAt(
      stack,
      m,
      ["sounds", "move"],
      "sounds/move.ogg",
      undefined,
      () => undefined,
    );

    expect(getAt(m, ["sounds", "move"])).toBeUndefined();
    stack.undo();
    expect(getAt(m, ["sounds", "move"])).toBe("sounds/move.ogg");
  });

  it("joins the edits of one value that follow each other, and records nothing for no change", () => {
    const m = model();
    const stack = new CommandStack();

    commitAt(stack, m, ["name"], "x", "xy", () => undefined);
    commitAt(stack, m, ["name"], "xy", "xyz", () => undefined);
    commitAt(stack, m, ["name"], "xyz", "xyz", () => undefined);
    stack.undo();

    expect(m.name).toBe("x");
    expect(stack.canUndo).toBe(false);
  });
});
