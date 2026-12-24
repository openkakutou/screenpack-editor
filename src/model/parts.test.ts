import { describe, expect, it } from "vitest";
import type { Model } from "../wasm/types.ts";
import {
  findPart,
  isPlaceable,
  moveOffset,
  partPath,
  resizeFromCorner,
  roundUnits,
  sizeOf,
} from "./parts.ts";

function sampleModel(): Model {
  return {
    name: "Sample",
    fonts: {},
    screens: {
      title: {
        background: [
          {
            type: "image",
            anchor: "topLeft",
            offset: [0, 0],
            size: [100, 100],
          },
        ],
        logo: {
          type: "image",
          anchor: "top",
          pivot: "",
          offset: [0, 14],
          size: [100, null],
        },
        menu: { anchor: "center", pivot: "top", offset: [0, 4], spacing: 6.5 },
      },
      characterSelect: {
        name: { p1: { anchor: "bottomLeft", offset: [4, -4] } },
        cursor: { p1: { type: "rect" } },
      },
    },
  };
}

describe("partPath", () => {
  it("is the part's place in the model: screens, the screen, then the rest of its id", () => {
    expect(partPath("title/logo")).toEqual(["screens", "title", "logo"]);
    expect(partPath("title/background/0")).toEqual([
      "screens",
      "title",
      "background",
      "0",
    ]);
    expect(partPath("characterSelect/name/p1")).toEqual([
      "screens",
      "characterSelect",
      "name",
      "p1",
    ]);
  });
});

describe("findPart", () => {
  it("finds a part, an element of a list, and a part of a side", () => {
    const model = sampleModel();
    expect(findPart(model, "title/logo")).toBe(model.screens.title?.logo);
    expect(findPart(model, "title/background/0")).toBeDefined();
    expect(findPart(model, "characterSelect/name/p1")).toBeDefined();
  });

  it("finds nothing for a part the model does not have, or a list element past its end", () => {
    const model = sampleModel();
    expect(findPart(model, "title/version")).toBeUndefined();
    expect(findPart(model, "title/background/3")).toBeUndefined();
    expect(findPart(model, "versus/portrait/p1")).toBeUndefined();
  });
});

describe("isPlaceable", () => {
  it("is true for a part with an anchor and an offset, and false for the others", () => {
    const model = sampleModel();
    expect(isPlaceable(findPart(model, "title/logo"))).toBe(true);
    expect(isPlaceable(findPart(model, "characterSelect/cursor/p1"))).toBe(
      false,
    );
    expect(isPlaceable(undefined)).toBe(false);
  });
});

describe("moveOffset", () => {
  it("moves the offset by the given units and keeps the anchor", () => {
    const model = sampleModel();
    const logo = findPart(model, "title/logo");

    const before = moveOffset(logo, 3, -2);

    expect(before).toEqual([0, 14]);
    expect(logo).toMatchObject({ anchor: "top", offset: [3, 12] });
  });

  it("rounds to a tenth of a unit, so a drag leaves no 0.30000000000000004 in the file", () => {
    const logo = findPart(sampleModel(), "title/logo");

    moveOffset(logo, 0.1, 0.2);
    moveOffset(logo, 0.1, 0.1);

    expect(logo?.offset).toEqual([0.2, 14.3]);
  });
});

describe("roundUnits", () => {
  it("keeps one decimal", () => {
    expect(roundUnits(0.30000000000000004)).toBe(0.3);
    expect(roundUnits(-2.04)).toBe(-2);
  });
});

describe("sizeOf", () => {
  it("is the size of a part that has one, with its null sides", () => {
    const model = sampleModel();
    expect(sizeOf(findPart(model, "title/logo"))).toEqual([100, null]);
    expect(sizeOf(findPart(model, "title/menu"))).toBeNull();
  });
});

describe("resizeFromCorner", () => {
  it("grows the sides that have a value by what the corner moved, as far as the pivot lets the edge follow", () => {
    const part = {
      anchor: "topLeft",
      pivot: "",
      offset: [0, 0],
      size: [40, 20],
    };

    resizeFromCorner(part, 10, 5);

    expect(part.size).toEqual([50, 25]);
  });

  it("doubles the change of a part pivoted at its centre, since the far edge moves half as much", () => {
    const part = {
      anchor: "center",
      pivot: "",
      offset: [0, 0],
      size: [40, 20],
    };

    resizeFromCorner(part, 5, 5);

    expect(part.size).toEqual([50, 30]);
  });

  it("leaves a null side null, so the part keeps its aspect", () => {
    const part = {
      anchor: "top",
      pivot: "topLeft",
      offset: [0, 14],
      size: [100, null],
    };

    resizeFromCorner(part, 10, 8);

    expect(part.size).toEqual([110, null]);
  });

  it("never makes a side smaller than one unit", () => {
    const part = {
      anchor: "topLeft",
      pivot: "",
      offset: [0, 0],
      size: [10, 10],
    };

    resizeFromCorner(part, -50, -50);

    expect(part.size).toEqual([1, 1]);
  });
});
