import { describe, expect, it } from "vitest";
import type { DrawOp, Drawing } from "../wasm/types.ts";
import {
  type PaintAssets,
  cssColor,
  familyOf,
  paintDrawing,
} from "./painter.ts";

const ZERO = { R: 0, G: 0, B: 0, A: 0 };

function op(patch: Partial<DrawOp>): DrawOp {
  return {
    Kind: 0,
    X: 0,
    Y: 0,
    W: 0,
    H: 0,
    Color: { R: 1, G: 1, B: 1, A: 1 },
    Asset: { Source: 0, Path: "" },
    U0: 0,
    V0: 0,
    U1: 1,
    V1: 1,
    Font: { Source: 0, ID: "" },
    Px: 0,
    First: 0,
    N: 0,
    Radius: 0,
    ...patch,
  };
}

function drawing(
  ops: DrawOp[],
  glyphs: { R: number; X: number }[] = [],
): Drawing {
  return { width: 800, height: 450, ops, glyphs, parts: [] };
}

/** A canvas context that remembers what it was asked to do. */
function recorder() {
  const calls: unknown[][] = [];
  const state: Record<string, unknown> = {};
  const ctx = new Proxy(state, {
    get(target, name: string) {
      if (name in target) return target[name];
      return (...args: unknown[]) => {
        calls.push([
          name,
          ...args,
          {
            fillStyle: target.fillStyle,
            globalAlpha: target.globalAlpha,
            font: target.font,
          },
        ]);
        if (name === "createPattern") return { setTransform: () => undefined };
        return undefined;
      };
    },
    set(target, name: string, value) {
      target[name] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, calls };
}

const NO_ASSETS: PaintAssets = { bitmap: () => undefined, family: familyOf };

describe("cssColor", () => {
  it("writes a colour of 0..1 components as rgba()", () => {
    expect(cssColor({ R: 1, G: 0.5, B: 0, A: 0.25 })).toBe(
      "rgba(255, 128, 0, 0.25)",
    );
  });
});

describe("paintDrawing", () => {
  it("fills a rectangle with its colour", () => {
    const { ctx, calls } = recorder();

    paintDrawing(
      ctx,
      drawing([
        op({
          Kind: 0,
          X: 10,
          Y: 20,
          W: 30,
          H: 40,
          Color: { R: 1, G: 0, B: 0, A: 1 },
        }),
      ]),
      NO_ASSETS,
    );

    const fill = calls.find((call) => call[0] === "fillRect");
    expect(fill?.slice(1, 5)).toEqual([10, 20, 30, 40]);
    expect((fill?.[5] as { fillStyle: string }).fillStyle).toBe(
      "rgba(255, 0, 0, 1)",
    );
  });

  it("draws the region of an image the texture coordinates name, scaled to the box", () => {
    const { ctx, calls } = recorder();
    const bitmap = { width: 200, height: 100 } as unknown as ImageBitmap;
    const assets: PaintAssets = { bitmap: () => bitmap, family: familyOf };

    paintDrawing(
      ctx,
      drawing([
        op({
          Kind: 1,
          X: 5,
          Y: 6,
          W: 50,
          H: 25,
          Asset: { Source: 0, Path: "a.png" },
          U0: 0.5,
          V0: 0,
          U1: 1,
          V1: 0.5,
        }),
      ]),
      assets,
    );

    expect(calls.find((call) => call[0] === "drawImage")?.slice(1, 10)).toEqual(
      [bitmap, 100, 0, 100, 50, 5, 6, 50, 25],
    );
  });

  it("paints a repeating image as a pattern, since its texture coordinates run past 1", () => {
    const { ctx, calls } = recorder();
    const bitmap = { width: 16, height: 16 } as unknown as ImageBitmap;
    const assets: PaintAssets = { bitmap: () => bitmap, family: familyOf };

    paintDrawing(
      ctx,
      drawing([
        op({
          Kind: 1,
          X: 0,
          Y: 0,
          W: 160,
          H: 160,
          Asset: { Source: 0, Path: "t.png" },
          U1: 10,
          V1: 10,
        }),
      ]),
      assets,
    );

    expect(calls.some((call) => call[0] === "createPattern")).toBe(true);
    expect(calls.some((call) => call[0] === "drawImage")).toBe(false);
  });

  it("leaves out an image whose file is not loaded yet", () => {
    const { ctx, calls } = recorder();

    paintDrawing(
      ctx,
      drawing([
        op({ Kind: 1, W: 10, H: 10, Asset: { Source: 0, Path: "late.png" } }),
      ]),
      NO_ASSETS,
    );

    expect(calls.some((call) => call[0] === "drawImage")).toBe(false);
  });

  it("writes a text run glyph by glyph at the pen offsets the layout measured, in the font of its pack", () => {
    const { ctx, calls } = recorder();
    const glyphs = [
      { R: 72, X: 0 },
      { R: 105, X: 12.5 },
    ];

    paintDrawing(
      ctx,
      drawing(
        [
          op({
            Kind: 2,
            X: 100,
            Y: 50,
            Px: 18,
            First: 0,
            N: 2,
            Font: { Source: 1, ID: "body" },
          }),
        ],
        glyphs,
      ),
      NO_ASSETS,
    );

    const texts = calls.filter((call) => call[0] === "fillText");
    expect(texts.map((call) => call.slice(1, 4))).toEqual([
      ["H", 100, 50],
      ["i", 112.5, 50],
    ]);
    expect((texts[0][4] as { font: string }).font).toBe(
      `18px "${familyOf(1, "body")}"`,
    );
  });

  it("stands a placeholder in for a portrait, which belongs to a character the screenpack does not have", () => {
    const { ctx, calls } = recorder();

    paintDrawing(
      ctx,
      drawing([
        op({
          Kind: 3,
          X: 1,
          Y: 2,
          W: 30,
          H: 40,
          Color: { R: 1, G: 1, B: 1, A: 1 },
        }),
      ]),
      NO_ASSETS,
    );

    expect(
      calls.some((call) => call[0] === "fillRect" || call[0] === "roundRect"),
    ).toBe(true);
  });

  it("rounds the corners of a rectangle that asks for it", () => {
    const { ctx, calls } = recorder();

    paintDrawing(
      ctx,
      drawing([
        op({ Kind: 0, W: 20, H: 10, Radius: 4, Color: { ...ZERO, A: 1 } }),
      ]),
      NO_ASSETS,
    );

    expect(calls.some((call) => call[0] === "roundRect")).toBe(true);
  });
});
