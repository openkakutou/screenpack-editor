import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getScreenpackDocument,
  hasUnsavedScreenpackChanges,
  resetScreenpackDocumentForTests,
  setScreenpackDocument,
} from "../document/screenpack-document-store.ts";
import { createNewScreenpack } from "../input/new-screenpack.ts";
import { openDefaultScreenpack } from "../input/open-screenpack.ts";
import {
  defaultScreenpackFiles,
  loadScreenpack,
} from "../wasm/screenpack-bridge.ts";
import { screenpackWasmTestOptions as bridgeOptions } from "../wasm/screenpack-wasm-test-options.ts";
import type { FileMap, Model } from "../wasm/types.ts";
import {
  SaveCancelled,
  WrongFolder,
  forgetFolder,
  saveCurrentScreenpack,
  writeToFolder,
  zipDownload,
} from "./save.ts";

beforeEach(() => {
  resetScreenpackDocumentForTests();
});

// The files of the default screenpack, opened as a folder of the person's own: they are on the disk already.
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
    origin: "folder",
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

function text(bytes: Uint8Array | undefined): string {
  return new TextDecoder().decode(bytes);
}

/** Saves and gives the files written. */
async function written(): Promise<FileMap> {
  const files: FileMap = {};
  const outcome = await saveCurrentScreenpack({
    write: async (changed) => void Object.assign(files, changed),
    bridgeOptions,
  });
  expect(outcome.status).toBe("saved");
  if (outcome.status !== "saved") return files;
  // Each file is named once.
  expect([...outcome.changed].sort()).toEqual(Object.keys(files).sort());
  return files;
}

function moveLogo(): void {
  const logo = getScreenpackDocument()?.model.screens.title?.logo as {
    offset: [number, number];
  };
  logo.offset = [0, 33];
}

describe("the first save of a screenpack that is not on the disk yet", () => {
  it("writes the edits made since it was created, not the files it was created from", async () => {
    await createNewScreenpack({ name: "Mine" }, { bridgeOptions });
    moveLogo();

    const files = await written();

    expect(text(files["screens/title.json"])).toContain("[0, 33]");
    expect(text(getScreenpackDocument()?.files["screens/title.json"])).toBe(
      text(files["screens/title.json"]),
    );
  });

  it("writes every file of the default screenpack once it was changed, so that the folder is a screenpack", async () => {
    await openDefaultScreenpack({ bridgeOptions });
    moveLogo();

    const files = await written();

    expect(Object.keys(files)).toEqual(
      expect.arrayContaining([
        "screenpack.json",
        "screens/versus.json",
        "images/logo.png",
        "fonts/NotoSans-Bold.ttf",
      ]),
    );
    expect(text(files["screens/title.json"])).toContain("[0, 33]");
    expect((await loadScreenpack(files, bridgeOptions)).ok).toBe(true);
  });

  it("is followed by saves of what changed only", async () => {
    await openDefaultScreenpack({ bridgeOptions });
    moveLogo();
    await written();
    const doc = getScreenpackDocument();
    if (doc === null) throw new Error("no document");
    doc.model.name = "Renamed";

    expect(Object.keys(await written())).toEqual(["screenpack.json"]);
  });
});

/** A folder of the disk, as the browser's folder chooser gives one. */
class FakeFolder {
  readonly kind = "directory";
  readonly folders = new Map<string, FakeFolder>();
  readonly files = new Map<string, Uint8Array>();
  constructor(readonly name: string) {}
  async *keys(): AsyncGenerator<string> {
    yield* this.folders.keys();
    yield* this.files.keys();
  }
  async getDirectoryHandle(
    name: string,
    options?: { create?: boolean },
  ): Promise<FakeFolder> {
    let found = this.folders.get(name);
    if (found === undefined) {
      if (options?.create !== true) {
        throw new DOMException("no such folder", "NotFoundError");
      }
      found = new FakeFolder(name);
      this.folders.set(name, found);
    }
    return found;
  }
  async getFileHandle(name: string, options?: { create?: boolean }) {
    if (!this.files.has(name) && options?.create !== true) {
      throw new DOMException("no such file", "NotFoundError");
    }
    return {
      createWritable: async () => ({
        write: async (data: Uint8Array) => void this.files.set(name, data),
        close: async () => undefined,
      }),
    };
  }
  async removeEntry(name: string): Promise<void> {
    this.files.delete(name);
  }
}

describe("writing into the folder the person chose", () => {
  const all: FileMap = {
    "screenpack.json": Uint8Array.from([1]),
    "screens/title.json": Uint8Array.from([2]),
  };

  function choose(folder: FakeFolder): void {
    vi.stubGlobal("showDirectoryPicker", async () => folder);
  }

  beforeEach(() => forgetFolder());
  afterEach(() => vi.unstubAllGlobals());

  it("puts a whole screenpack straight in an empty folder", async () => {
    const folder = new FakeFolder("sunridge");
    choose(folder);

    const place = await writeToFolder(all, [], { name: "Mine", whole: true });

    expect(place).toEqual({ kind: "folder", name: "sunridge" });
    expect([...folder.files.keys()]).toEqual(["screenpack.json"]);
    expect(folder.folders.get("screens")?.files.has("title.json")).toBe(true);
  });

  it("makes a folder of the screenpack's name in one that holds something, and leaves what is there", async () => {
    const folder = new FakeFolder("screenpacks");
    await folder.getDirectoryHandle("Sun: ridge", { create: true });
    await folder.getDirectoryHandle("Sun- ridge", { create: true });
    choose(folder);

    const place = await writeToFolder(all, [], {
      name: "Sun: ridge",
      whole: true,
    });

    expect(place).toEqual({ kind: "folder", name: "Sun- ridge 2" });
    expect(folder.files.size).toBe(0);
    expect(folder.folders.get("Sun- ridge")?.files.size).toBe(0);
    expect(
      folder.folders.get("Sun- ridge 2")?.files.has("screenpack.json"),
    ).toBe(true);
    // The next save goes to the same place, not to the folder around it.
    await writeToFolder({ "screens/versus.json": Uint8Array.from([3]) }, [], {
      name: "Sun: ridge",
      whole: false,
    });
    expect(
      folder.folders
        .get("Sun- ridge 2")
        ?.folders.get("screens")
        ?.files.has("versus.json"),
    ).toBe(true);
  });

  it("refuses to put the changes of an opened screenpack in a folder that is not one, and asks again next time", async () => {
    const wrong = new FakeFolder("documents");
    choose(wrong);
    const changes = { "screens/title.json": Uint8Array.from([2]) };
    const target = { name: "Mine", whole: false };

    await expect(writeToFolder(changes, [], target)).rejects.toBeInstanceOf(
      WrongFolder,
    );
    expect(wrong.folders.size).toBe(0);

    const right = new FakeFolder("mine");
    await right.getFileHandle("screenpack.json", { create: true });
    right.files.set("screenpack.json", Uint8Array.from([0]));
    choose(right);
    await writeToFolder(changes, [], target);
    expect(right.folders.get("screens")?.files.has("title.json")).toBe(true);
  });

  it("is given up when the person closes the chooser", async () => {
    vi.stubGlobal("showDirectoryPicker", async () => {
      throw new DOMException("closed", "AbortError");
    });

    await expect(
      writeToFolder(all, [], { name: "Mine", whole: true }),
    ).rejects.toBeInstanceOf(SaveCancelled);
  });
});

describe("the download of a browser that cannot write into a folder", () => {
  it("is one archive that keeps the folders, named after the screenpack", async () => {
    const downloads: { name: string; bytes: Uint8Array }[] = [];

    const place = await zipDownload(
      { "screens/title.json": Uint8Array.from([65, 66]) },
      { name: "Sunridge", whole: true },
      (name, bytes) => void downloads.push({ name, bytes }),
    );

    expect(place).toEqual({ kind: "archive", name: "Sunridge.zip" });
    expect(downloads).toHaveLength(1);
    expect(downloads[0].name).toBe("Sunridge.zip");
    // A whole screenpack unpacks into a folder of its own.
    expect(text(downloads[0].bytes)).toContain("Sunridge/screens/title.json");
  });
});
