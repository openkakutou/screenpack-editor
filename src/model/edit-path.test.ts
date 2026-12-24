import { describe, expect, it } from "vitest";
import type { Model } from "../wasm/types.ts";
import { colourParts, joinColour } from "./colours.ts";
import { getAt, removeAt, setAt } from "./edit-path.ts";

function model(): Model {
  return {
    name: "x",
    fonts: { body: "fonts/a.ttf" },
    screens: {},
    textStyles: { default: { size: 3.5, color: "#ffffff" } },
  };
}

describe("getAt, setAt, removeAt", () => {
  it("reads a value by its path in the model", () => {
    expect(getAt(model(), ["textStyles", "default", "size"])).toBe(3.5);
    expect(getAt(model(), ["textStyles", "gone", "size"])).toBeUndefined();
  });

  it("sets a value, making the objects on the way it lacks", () => {
    const m = model();

    setAt(m, ["textStyles", "default", "outline", "width"], 0.2);

    expect(getAt(m, ["textStyles", "default", "outline"])).toEqual({
      width: 0.2,
    });
  });

  it("goes through a list by index, in both directions, and keeps the list a list", () => {
    const m = model();
    m.screens = { title: { background: [{ opacity: 1 }, { opacity: 0.6 }] } };

    setAt(m, ["screens", "title", "background", "1", "opacity"], 0.3);
    removeAt(m, ["screens", "title", "background", "0", "opacity"]);

    expect(m.screens).toEqual({
      title: { background: [{}, { opacity: 0.3 }] },
    });
    expect(getAt(m, ["screens", "title", "background", "1", "opacity"])).toBe(
      0.3,
    );
  });

  it("removes a value and leaves its neighbours", () => {
    const m = model();

    removeAt(m, ["textStyles", "default", "size"]);

    expect(m.textStyles).toEqual({ default: { color: "#ffffff" } });
  });

  it("does nothing to remove a value that is not there", () => {
    const m = model();

    removeAt(m, ["nothing", "here"]);

    expect(m.name).toBe("x");
  });
});

describe("colours", () => {
  it("splits #rrggbbaa into the picker's #rrggbb and an opacity from 0 to 1", () => {
    expect(colourParts("#ff5c3880")).toEqual({
      hex: "#ff5c38",
      alpha: 128 / 255,
    });
    expect(colourParts("#ff5c38")).toEqual({ hex: "#ff5c38", alpha: 1 });
  });

  it("falls back to black, opaque, for a text that is no colour", () => {
    expect(colourParts("red")).toEqual({ hex: "#000000", alpha: 1 });
  });

  it("joins them back, leaving the alpha out when it is full", () => {
    expect(joinColour("#ff5c38", 1)).toBe("#ff5c38");
    expect(joinColour("#ff5c38", 128 / 255)).toBe("#ff5c3880");
    expect(joinColour("#FF5C38", 0)).toBe("#ff5c3800");
  });
});
