import { describe, expect, it, vi } from "vitest";
import type { DrawOp, Drawing } from "../wasm/types.ts";
import { AssetStore } from "./asset-store.ts";

function drawing(ops: Partial<DrawOp>[]): Drawing {
  return {
    width: 1,
    height: 1,
    glyphs: [],
    parts: [],
    ops: ops.map((op) => ({
      Kind: 0,
      X: 0,
      Y: 0,
      W: 0,
      H: 0,
      Color: { R: 0, G: 0, B: 0, A: 1 },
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
      ...op,
    })),
  };
}

function store(
  over: {
    own?: Record<string, Uint8Array>;
    loadBitmap?: (bytes: Uint8Array) => Promise<ImageBitmap>;
    loadFont?: (family: string, bytes: Uint8Array) => Promise<void>;
  } = {},
) {
  const loadBitmap =
    over.loadBitmap ??
    vi.fn(async () => ({ width: 4, height: 4 }) as unknown as ImageBitmap);
  const loadFont = over.loadFont ?? vi.fn(async () => undefined);
  const assets = new AssetStore({
    own: () =>
      over.own ?? {
        "a.png": new Uint8Array([1]),
        "f.ttf": new Uint8Array([2]),
      },
    ownFonts: () => ({ body: "f.ttf" }),
    defaults: { "d.png": new Uint8Array([3]), "d.ttf": new Uint8Array([4]) },
    defaultFonts: { body: "d.ttf" },
    loadBitmap,
    loadFont,
  });
  return { assets, loadBitmap, loadFont };
}

describe("AssetStore", () => {
  it("loads the image of an op once, from the pack it names, and then has it", async () => {
    const { assets, loadBitmap } = store();
    const list = drawing([
      { Kind: 1, Asset: { Source: 0, Path: "a.png" } },
      { Kind: 1, Asset: { Source: 1, Path: "d.png" } },
    ]);

    const first = await assets.prepare(list);
    const second = await assets.prepare(list);

    expect(first).toBe(true);
    expect(second).toBe(false);
    expect(loadBitmap).toHaveBeenCalledTimes(2);
    expect(assets.bitmap(0, "a.png")).toBeDefined();
    expect(assets.bitmap(1, "d.png")).toBeDefined();
  });

  it("loads the font of a text op under a family of its own, from the pack the op names", async () => {
    const { assets, loadFont } = store();

    await assets.prepare(
      drawing([{ Kind: 2, Font: { Source: 1, ID: "body" } }]),
    );

    expect(loadFont).toHaveBeenCalledWith(
      assets.family(1, "body"),
      new Uint8Array([4]),
    );
  });

  it("loads a font by its id for a sample, and only then says its family", async () => {
    const { assets, loadFont } = store();

    expect(assets.loadedFamily(0, "body")).toBeUndefined();
    const loaded = await assets.ensureFont(0, "body");

    expect(loaded).toBe(true);
    expect(loadFont).toHaveBeenCalledWith(
      assets.family(0, "body"),
      new Uint8Array([2]),
    );
    expect(assets.loadedFamily(0, "body")).toBe(assets.family(0, "body"));
  });

  it("says a font that is not in the folder is not loaded", async () => {
    const { assets } = store();

    expect(await assets.ensureFont(0, "missing")).toBe(false);
  });

  it("does not stop at a file that is missing or that cannot be decoded: the picture is just without it", async () => {
    const { assets } = store({
      loadBitmap: async () => {
        throw new Error("bad image");
      },
    });

    const loaded = await assets.prepare(
      drawing([
        { Kind: 1, Asset: { Source: 0, Path: "a.png" } },
        { Kind: 1, Asset: { Source: 0, Path: "gone.png" } },
      ]),
    );

    expect(loaded).toBe(false);
    expect(assets.bitmap(0, "a.png")).toBeUndefined();
  });

  it("gives two stores two families for the same font id, so a screenpack opened later never borrows the first one's font", () => {
    expect(store().assets.family(0, "body")).not.toBe(
      store().assets.family(0, "body"),
    );
  });
});
