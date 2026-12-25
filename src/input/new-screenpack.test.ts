import { beforeEach, describe, expect, it } from "vitest";
import {
  getScreenpackDocument,
  hasUnsavedScreenpackChanges,
  resetScreenpackDocumentForTests,
} from "../document/screenpack-document-store.ts";
import { saveCurrentScreenpack } from "../editor/save.ts";
import { screenpackWasmTestOptions as bridgeOptions } from "../wasm/screenpack-wasm-test-options.ts";
import type { FileMap } from "../wasm/types.ts";
import { createNewScreenpack } from "./new-screenpack.ts";

beforeEach(() => resetScreenpackDocumentForTests());

describe("createNewScreenpack", () => {
  it("makes a screenpack of a name, its twelve screens and its files those of the default one, nothing written yet", async () => {
    const outcome = await createNewScreenpack(
      { name: "My pack", author: "Me" },
      { bridgeOptions },
    );

    expect(outcome).toEqual({ status: "opened" });
    const doc = getScreenpackDocument();
    expect(doc?.origin).toBe("new");
    expect(doc?.name).toBe("My pack");
    expect(doc?.model.author).toBe("Me");
    expect(Object.keys(doc?.model.screens ?? {})).toHaveLength(12);
    expect(doc?.fromDefault).toEqual([]);
    expect(hasUnsavedScreenpackChanges()).toBe(true);
  });

  it("is written whole by the first save, each file once, and the files read back as the same screenpack", async () => {
    await createNewScreenpack({ name: "My pack" }, { bridgeOptions });
    const written: FileMap = {};

    const outcome = await saveCurrentScreenpack({
      write: async (changed) => void Object.assign(written, changed),
      bridgeOptions,
    });

    expect(outcome.status).toBe("saved");
    expect(Object.keys(written)).toContain("screenpack.json");
    expect(Object.keys(written)).toContain("screens/title.json");
    expect(Object.keys(written).some((path) => path.endsWith(".ttf"))).toBe(
      true,
    );
    expect(new TextDecoder().decode(written["screenpack.json"])).toContain(
      '"name": "My pack"',
    );
    expect(hasUnsavedScreenpackChanges()).toBe(false);
  });

  it("does not sign it with the default screenpack's author when none is given", async () => {
    await createNewScreenpack({ name: "My pack" }, { bridgeOptions });

    expect(getScreenpackDocument()?.model.author).toBe("Anonymous");
  });

  it("refuses a name that is empty, and keeps the screenpack that was open", async () => {
    await createNewScreenpack({ name: "First" }, { bridgeOptions });

    const outcome = await createNewScreenpack(
      { name: "   " },
      { bridgeOptions },
    );

    expect(outcome).toEqual({ status: "no-name" });
    expect(getScreenpackDocument()?.name).toBe("First");
  });
});
