import { beforeEach, describe, expect, it } from "vitest";
import {
  getScreenpackDocument,
  resetScreenpackDocumentForTests,
} from "../document/screenpack-document-store.ts";
import { defaultScreenpackFiles } from "../wasm/screenpack-bridge.ts";
import { screenpackWasmTestOptions as bridgeOptions } from "../wasm/screenpack-wasm-test-options.ts";
import type { GatheredFile } from "./folder-entries.ts";
import {
  openDefaultScreenpack,
  openScreenpackFolder,
} from "./open-screenpack.ts";

beforeEach(() => resetScreenpackDocumentForTests());

async function pickedFolder(
  prefix: string,
  edit?: (files: Record<string, Uint8Array>) => void,
): Promise<GatheredFile[]> {
  const result = await defaultScreenpackFiles(bridgeOptions);
  if (!result.ok) throw new Error(result.error);
  edit?.(result.files);
  return Object.entries(result.files).map(([path, bytes]) => ({
    relativePath: `${prefix}${path}`,
    file: new File([bytes as BlobPart], path.split("/").pop() ?? path),
  }));
}

describe("openDefaultScreenpack", () => {
  it("opens the game's default screenpack, all its screens its own", async () => {
    const outcome = await openDefaultScreenpack({ bridgeOptions });

    expect(outcome).toEqual({ status: "opened" });
    const doc = getScreenpackDocument();
    expect(doc?.origin).toBe("default");
    expect(doc?.fromDefault).toEqual([]);
    expect(Object.keys(doc?.model.screens ?? {})).toHaveLength(12);
  });
});

describe("openScreenpackFolder", () => {
  it("opens a folder holding a screenpack whatever its name, with the screens it leaves to the default", async () => {
    const files = (await pickedFolder("mypack/")).filter(
      (file) => file.relativePath !== "mypack/screens/victory.json",
    );

    const outcome = await openScreenpackFolder(files, { bridgeOptions });

    expect(outcome).toEqual({ status: "opened" });
    const doc = getScreenpackDocument();
    expect(doc?.origin).toBe("folder");
    expect(doc?.fromDefault).toEqual(["victory"]);
  });

  it("keeps the remarks of the library on a screenpack that opens: a part no longer used", async () => {
    const files = await pickedFolder("", (map) => {
      const options = new TextDecoder().decode(map["screens/options.json"]);
      map["screens/options.json"] = Uint8Array.from(
        new TextEncoder().encode(
          options.replace(
            '"formatVersion": 1,',
            '"formatVersion": 1,\n  "tabs": { "anchor": "top" },',
          ),
        ),
      );
    });

    const outcome = await openScreenpackFolder(files, { bridgeOptions });

    expect(outcome).toEqual({ status: "opened" });
    expect(getScreenpackDocument()?.remarks).toEqual([
      expect.objectContaining({
        file: "screens/options.json",
        reason: expect.stringContaining("no longer used"),
      }),
    ]);
  });

  it("says there is no screenpack in a folder without screenpack.json, and opens nothing", async () => {
    const outcome = await openScreenpackFolder(
      [{ relativePath: "x/readme.txt", file: new File(["x"], "readme.txt") }],
      { bridgeOptions },
    );

    expect(outcome).toEqual({ status: "no-screenpack" });
    expect(getScreenpackDocument()).toBeNull();
  });

  it("says a MUGEN or Ikemen GO screenpack is of another format, and opens nothing", async () => {
    const outcome = await openScreenpackFolder(
      ["data/System.def", "data/select.def", "data/system.sff"].map(
        (relativePath) => ({
          relativePath,
          file: new File(["x"], relativePath.slice(5)),
        }),
      ),
      { bridgeOptions },
    );

    expect(outcome).toEqual({
      status: "other-format",
      file: "data/System.def",
    });
    expect(getScreenpackDocument()).toBeNull();
  });

  it("says the folder was empty", async () => {
    expect(await openScreenpackFolder([], { bridgeOptions })).toEqual({
      status: "empty",
    });
  });

  it("lists the screenpacks when a folder holds several side by side", async () => {
    const a = await pickedFolder("packs/a/");
    const b = await pickedFolder("packs/b/");

    const outcome = await openScreenpackFolder([...a, ...b], { bridgeOptions });

    expect(outcome).toEqual({
      status: "several",
      roots: ["packs/a/", "packs/b/"],
    });
  });

  it("refuses a screenpack with problems, naming each file and line, and keeps the document that was open", async () => {
    await openDefaultScreenpack({ bridgeOptions });
    const before = getScreenpackDocument();
    const files = await pickedFolder("", (map) => {
      map["screens/title.json"] = Uint8Array.from(
        new TextEncoder().encode("{ oops"),
      );
    });

    const outcome = await openScreenpackFolder(files, { bridgeOptions });

    expect(outcome.status).toBe("refused");
    if (outcome.status !== "refused") return;
    expect(outcome.problems[0]).toMatchObject({ file: "screens/title.json" });
    expect(outcome.problems[0].line).toBeGreaterThan(0);
    expect(getScreenpackDocument()).toBe(before);
  });
});
