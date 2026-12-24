import { describe, expect, it } from "vitest";
import type { DrawPart } from "../wasm/types.ts";
import {
  cornerHandle,
  hitTest,
  nextPart,
  pixelsToUnits,
} from "./interaction.ts";

function part(
  id: string,
  x: number,
  y: number,
  w: number,
  h: number,
): DrawPart {
  return { id, x, y, w, h, from: 0, to: 1 };
}

const PARTS = [
  part("title/background/0", 0, 0, 800, 450),
  part("title/logo", 300, 50, 200, 100),
  part("title/menu", 350, 200, 100, 120),
];

describe("hitTest", () => {
  it("is the part on top at the point: the last one drawn", () => {
    expect(hitTest(PARTS, 400, 100)?.id).toBe("title/logo");
    expect(hitTest(PARTS, 400, 250)?.id).toBe("title/menu");
  });

  it("falls to the background where nothing else is, and to nothing outside the picture", () => {
    expect(hitTest(PARTS, 10, 10)?.id).toBe("title/background/0");
    expect(hitTest(PARTS, 900, 10)).toBeUndefined();
  });

  it("takes the smaller part when two parts drawn together cover the point, so a small one under a big one stays reachable", () => {
    const stacked = [
      part("a/small", 100, 100, 20, 20),
      part("a/big", 0, 0, 400, 400),
    ];

    expect(hitTest(stacked, 110, 110)?.id).toBe("a/small");
  });
});

describe("nextPart", () => {
  const ids = PARTS.map((p) => p.id);

  it("goes to the next part, and to the previous one backwards", () => {
    expect(nextPart(ids, "title/logo", false)).toBe("title/menu");
    expect(nextPart(ids, "title/logo", true)).toBe("title/background/0");
  });

  it("starts at the first part going forward and at the last going backward when none is selected", () => {
    expect(nextPart(ids, null, false)).toBe("title/background/0");
    expect(nextPart(ids, null, true)).toBe("title/menu");
  });

  it("leaves the list past its ends, so Tab never traps the keyboard", () => {
    expect(nextPart(ids, "title/menu", false)).toBeNull();
    expect(nextPart(ids, "title/background/0", true)).toBeNull();
  });

  it("is null when there are no parts", () => {
    expect(nextPart([], null, false)).toBeNull();
  });
});

describe("pixelsToUnits", () => {
  it("is a unit per hundredth of the picture's height", () => {
    expect(pixelsToUnits(45, 450)).toBe(10);
    expect(pixelsToUnits(-9, 450)).toBe(-2);
  });
});

describe("cornerHandle", () => {
  it("is a square centred on the bottom-right corner of the part", () => {
    expect(cornerHandle(part("x", 10, 20, 100, 50), 10)).toEqual({
      x: 105,
      y: 65,
      w: 10,
      h: 10,
    });
  });
});
