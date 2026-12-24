import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  getScreenpackDocument,
  hasUnsavedScreenpackChanges,
  resetScreenpackDocumentForTests,
  setScreenpackDocument,
} from "../document/screenpack-document-store.ts";
import {
  defaultScreenpackFiles,
  loadScreenpack,
} from "../wasm/screenpack-bridge.ts";
import { screenpackWasmTestOptions as bridgeOptions } from "../wasm/screenpack-wasm-test-options.ts";
import type { FileMap, Model } from "../wasm/types.ts";
import { saveCurrentScreenpack } from "./save.ts";

beforeEach(() => {
  resetScreenpackDocumentForTests();
});

async function openDefault(): Promise<{ files: FileMap; model: Model }> {
  const files = await defaultScreenpackFiles(bridgeOptions);
  if (!files.ok) throw new Error(files.error);
  const loaded = await loadScreenpack(files.files, bridgeOptions);
  if (!loaded.ok) throw new Error(loaded.error);
  setScreenpackDocument({
    name: loaded.model.name,
    files: files.files,
    model: loaded.model,
    fromDefault: [],
    origin: "default",
    added: new Set(),
  });
  return { files: files.files, model: loaded.model };
}

describe("saveCurrentScreenpack", () => {
  it("writes nothing for a screenpack that was not edited, and says so", async () => {
    await openDefault();
    const write = vi.fn(async () => undefined);

    const outcome = await saveCurrentScreenpack({ write, bridgeOptions });

    expect(outcome).toEqual({ status: "unchanged" });
    expect(write).not.toHaveBeenCalled();
  });

  it("writes only the files an edit changed, then takes them as the files read", async () => {
    const { model } = await openDefault();
    const logo = model.screens.title?.logo as { offset: [number, number] };
    logo.offset = [0, logo.offset[1] + 5];
    const write = vi.fn(
      async (_changed: FileMap, _removed: string[]) => undefined,
    );

    const outcome = await saveCurrentScreenpack({ write, bridgeOptions });

    expect(outcome).toEqual({
      status: "saved",
      changed: ["screens/title.json"],
      removed: [],
    });
    expect(Object.keys(write.mock.calls[0][0])).toEqual(["screens/title.json"]);
    expect(hasUnsavedScreenpackChanges()).toBe(false);
    expect(
      new TextDecoder().decode(
        getScreenpackDocument()?.files["screens/title.json"],
      ),
    ).toContain(`${logo.offset[1]}`);
  });

  it("writes a file added since the last save, with the changed JSON, then forgets it", async () => {
    await openDefault();
    const doc = getScreenpackDocument();
    if (doc === null) throw new Error("no document");
    doc.files["images/mine.png"] = new Uint8Array([1, 2, 3]);
    doc.added.add("images/mine.png");
    const write = vi.fn(
      async (_changed: FileMap, _removed: string[]) => undefined,
    );

    const outcome = await saveCurrentScreenpack({ write, bridgeOptions });

    expect(outcome).toEqual({
      status: "saved",
      changed: ["images/mine.png"],
      removed: [],
    });
    expect(Object.keys(write.mock.calls[0][0])).toEqual(["images/mine.png"]);
    expect(doc?.added.size).toBe(0);
    expect(hasUnsavedScreenpackChanges()).toBe(false);
  });

  it("keeps the assets in the files after a save: the library gives back the JSON files only", async () => {
    const { model } = await openDefault();
    model.name = "Renamed";

    await saveCurrentScreenpack({
      write: async () => undefined,
      bridgeOptions,
    });

    const files = Object.keys(getScreenpackDocument()?.files ?? {});
    expect(files.some((name) => name.endsWith(".ttf"))).toBe(true);
    expect(files.some((name) => name.endsWith(".png"))).toBe(true);
    expect(
      new TextDecoder().decode(
        getScreenpackDocument()?.files["screenpack.json"],
      ),
    ).toContain("Renamed");
  });

  it("writes nothing and keeps the edit when the library refuses it, naming the file and the line", async () => {
    const { model } = await openDefault();
    (model.screens.title?.logo as { anchor: string }).anchor = "nowhere";
    const write = vi.fn(async () => undefined);

    const outcome = await saveCurrentScreenpack({ write, bridgeOptions });

    expect(outcome.status).toBe("refused");
    if (outcome.status !== "refused") return;
    expect(outcome.problems[0]).toMatchObject({
      file: "screens/title.json",
      path: "/logo/anchor",
    });
    expect(outcome.problems[0].line).toBeGreaterThan(0);
    expect(write).not.toHaveBeenCalled();
    expect(hasUnsavedScreenpackChanges()).toBe(true);
  });

  it("keeps the edit and says why when the files cannot be written", async () => {
    const { model } = await openDefault();
    model.name = "Other";
    const write = vi.fn(async () => {
      throw new Error("permission denied");
    });

    const outcome = await saveCurrentScreenpack({ write, bridgeOptions });

    expect(outcome).toEqual({
      status: "write-error",
      message: "permission denied",
    });
    expect(hasUnsavedScreenpackChanges()).toBe(true);
  });

  it("does nothing without a document", async () => {
    expect(
      await saveCurrentScreenpack({
        write: async () => undefined,
        bridgeOptions,
      }),
    ).toEqual({ status: "no-document" });
  });
});
