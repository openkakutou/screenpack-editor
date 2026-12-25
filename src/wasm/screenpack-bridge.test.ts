import { describe, expect, it } from "vitest";
import {
  defaultScreenpackFiles,
  drawScreen,
  loadScreenpack,
  resolveScreenpack,
  saveScreenpack,
} from "./screenpack-bridge.ts";
import { screenpackWasmTestOptions as options } from "./screenpack-wasm-test-options.ts";
import type { FileMap, Model } from "./types.ts";

async function defaults(): Promise<FileMap> {
  const result = await defaultScreenpackFiles(options);
  if (!result.ok) throw new Error(result.error);
  return result.files;
}

async function loaded(files: FileMap): Promise<Model> {
  const result = await loadScreenpack(files, options);
  if (!result.ok) throw new Error(result.error);
  return result.model;
}

describe("the screenpack bridge", () => {
  it("gives the default screenpack's files, assets included", async () => {
    const files = await defaults();

    expect(Object.keys(files)).toContain("screenpack.json");
    expect(Object.keys(files)).toContain("screens/title.json");
    expect(Object.keys(files).some((name) => name.endsWith(".ttf"))).toBe(true);
  });

  it("loads the default screenpack into a model with its twelve screens", async () => {
    const model = await loaded(await defaults());

    expect(Object.keys(model.screens)).toHaveLength(12);
  });

  it("names the file and line of what is wrong, without throwing", async () => {
    const files = await defaults();
    const text = new TextDecoder().decode(files["screens/title.json"]);
    // jsdom has its own Uint8Array: the module only takes the one of the page.
    files["screens/title.json"] = Uint8Array.from(
      new TextEncoder().encode(`${text}\n{`),
    );

    const result = await loadScreenpack(files, options);

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.problems[0]).toMatchObject({ file: "screens/title.json" });
    expect(result.problems[0].line).toBeGreaterThan(0);
  });

  it("says no screen comes from the default for a complete screenpack", async () => {
    const result = await resolveScreenpack(await defaults(), options);

    expect(result).toMatchObject({ ok: true, fromDefault: [] });
  });

  it("lists the screens a screenpack leaves to the default", async () => {
    const files = Object.fromEntries(
      Object.entries(await defaults()).filter(
        ([name]) => name !== "screens/victory.json",
      ),
    );

    const result = await resolveScreenpack(files, options);

    expect(result.ok && result.fromDefault).toEqual(["victory"]);
  });

  it("draws a screen with the parts that can be selected", async () => {
    const files = await defaults();
    const model = await loaded(files);

    const result = await drawScreen(
      files,
      model,
      "title",
      800,
      450,
      5000,
      {},
      options,
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.drawing.parts.map((part) => part.id)).toContain("title/logo");
  });

  it("draws the title in the press-start phase, with the prompt and no menu", async () => {
    const files = await defaults();
    const model = await loaded(files);

    const result = await drawScreen(
      files,
      model,
      "title",
      800,
      450,
      5000,
      { pressStart: true },
      options,
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const ids = result.drawing.parts.map((part) => part.id);
    expect(ids).toContain("title/pressStart");
    expect(ids).not.toContain("title/menu");
  });

  it("draws the select with a side's team menu open and that side's portrait and name gone", async () => {
    const files = await defaults();
    const model = await loaded(files);

    const first = await drawScreen(
      files,
      model,
      "characterSelect",
      800,
      450,
      5000,
      { teamMenu: 1 },
      options,
    );
    const second = await drawScreen(
      files,
      model,
      "characterSelect",
      800,
      450,
      5000,
      { teamMenu: 2 },
      options,
    );

    expect(first.ok && second.ok).toBe(true);
    if (!first.ok || !second.ok) return;
    const firstIds = first.drawing.parts.map((part) => part.id);
    const secondIds = second.drawing.parts.map((part) => part.id);
    expect(firstIds).toContain("characterSelect/teamMenu");
    expect(firstIds).not.toContain("characterSelect/portrait/p1");
    expect(firstIds).not.toContain("characterSelect/name/p1");
    expect(secondIds).toContain("characterSelect/teamMenu");
    expect(secondIds).not.toContain("characterSelect/portrait/p2");
    expect(secondIds).toContain("characterSelect/portrait/p1");
  });

  it("rejects a screen it does not know, as a failure and not an exception", async () => {
    const files = await defaults();
    const model = await loaded(files);

    const result = await drawScreen(
      files,
      model,
      "credits" as never,
      800,
      450,
      0,
      {},
      options,
    );

    expect(result.ok).toBe(false);
  });

  it("saves an unedited model with no file changed", async () => {
    const files = await defaults();

    const result = await saveScreenpack(files, await loaded(files), options);

    expect(result).toMatchObject({ ok: true, changed: [], removed: [] });
  });

  it("saves one move as one changed line of one file, the others as they were", async () => {
    const files = await defaults();
    const model = await loaded(files);
    const logo = model.screens.title?.logo as { offset: [number, number] };
    logo.offset = [0, logo.offset[1] + 10];

    const result = await saveScreenpack(files, model, options);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.changed).toEqual(["screens/title.json"]);
    const before = new TextDecoder()
      .decode(files["screens/title.json"])
      .split("\n");
    const after = new TextDecoder()
      .decode(result.files["screens/title.json"])
      .split("\n");
    expect(after).toHaveLength(before.length);
    expect(after.filter((line, i) => line !== before[i])).toHaveLength(1);
  });
});
