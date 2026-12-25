import { CommandStack } from "@openkakutou/web-ui-kit";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  getScreenpackDocument,
  hasUnsavedScreenpackChanges,
  resetScreenpackDocumentForTests,
  setScreenpackDocument,
} from "../document/screenpack-document-store.ts";
import { getAt } from "../model/edit-path.ts";
import {
  addFile,
  addFileAndSetMany,
  filesOfKind,
  uniquePath,
} from "./files.ts";

beforeEach(() => {
  resetScreenpackDocumentForTests();
  setScreenpackDocument({
    name: "x",
    files: {
      "images/a.png": new Uint8Array([1]),
      "images/sheet.json": new Uint8Array([2]),
      "fonts/f.ttf": new Uint8Array([3]),
      "sounds/move.ogg": new Uint8Array([4]),
      "screenpack.json": new Uint8Array([5]),
    },
    model: { name: "x", fonts: {}, screens: {} },
    fromDefault: [],
    origin: "folder",
    added: new Set(),
  });
});

describe("filesOfKind", () => {
  it("lists the files of the folder a field can take, by kind, in order", () => {
    const files = getScreenpackDocument()?.files ?? {};

    expect(filesOfKind(files, "image")).toEqual(["images/a.png"]);
    expect(filesOfKind(files, "font")).toEqual(["fonts/f.ttf"]);
    expect(filesOfKind(files, "sound")).toEqual(["sounds/move.ogg"]);
  });
});

describe("uniquePath", () => {
  it("puts a file in its folder under its own name, or a numbered one when the name is taken", () => {
    const files = getScreenpackDocument()?.files ?? {};

    expect(uniquePath(files, "images", "b.png")).toBe("images/b.png");
    expect(uniquePath(files, "images", "a.png")).toBe("images/a-2.png");
  });

  it("keeps to characters a screenpack path allows", () => {
    expect(uniquePath({}, "images", "My logo (1).PNG")).toBe(
      "images/My-logo-1.PNG",
    );
  });
});

describe("addFile", () => {
  it("adds a file to the document as one step, marked to be written, and undo takes it out", () => {
    const stack = new CommandStack();
    const changed = vi.fn();

    addFile(stack, "images/b.png", new Uint8Array([9]), changed);

    const doc = getScreenpackDocument();
    expect(doc?.files["images/b.png"]).toEqual(new Uint8Array([9]));
    expect(doc?.added.has("images/b.png")).toBe(true);
    expect(hasUnsavedScreenpackChanges()).toBe(true);
    stack.undo();
    expect(doc?.files["images/b.png"]).toBeUndefined();
    expect(doc?.added.size).toBe(0);
    expect(hasUnsavedScreenpackChanges()).toBe(false);
    expect(changed).toHaveBeenCalledTimes(2);
  });
});

describe("a file added a second time", () => {
  it("is the one of the folder when it is the same, which undo leaves there, and another one when it differs", () => {
    const stack = new CommandStack();
    const doc = getScreenpackDocument();
    if (doc === null) throw new Error("no document");
    const picture = new Uint8Array([7, 8]);
    doc.files["images/hills.png"] = picture;

    const same = uniquePath(
      doc.files,
      "images",
      "hills.png",
      new Uint8Array([7, 8]),
    );
    expect(same).toBe("images/hills.png");
    expect(
      uniquePath(doc.files, "images", "hills.png", new Uint8Array([7])),
    ).toBe("images/hills-2.png");
    addFileAndSetMany(
      stack,
      doc.model,
      same,
      new Uint8Array([7, 8]),
      [[["screens", "title", "logo", "image"], same]],
      () => undefined,
    );
    expect(doc.added.has(same)).toBe(false);
    stack.undo();

    expect(doc.files[same]).toEqual(picture);
  });
});

describe("addFileAndSetMany with one field", () => {
  it("adds a file and points a field of the model at it as one step, undo takes both back", () => {
    const stack = new CommandStack();
    const doc = getScreenpackDocument();
    if (doc === null) throw new Error("no document");

    addFileAndSetMany(
      stack,
      doc.model,
      "images/new.png",
      new Uint8Array([7]),
      [[["screens", "title", "logo", "image"], "images/new.png"]],
      () => undefined,
    );

    expect(getAt(doc.model, ["screens", "title", "logo", "image"])).toBe(
      "images/new.png",
    );
    expect(doc.files["images/new.png"]).toEqual(new Uint8Array([7]));
    stack.undo();
    expect(
      getAt(doc.model, ["screens", "title", "logo", "image"]),
    ).toBeUndefined();
    expect(doc.files["images/new.png"]).toBeUndefined();
    expect(stack.canUndo).toBe(false);
    stack.redo();
    expect(doc.added.has("images/new.png")).toBe(true);
  });
});

describe("addFileAndSetMany", () => {
  it("adds a file and sets several fields as one step, and undo restores each, removing the ones that were not there", () => {
    const stack = new CommandStack();
    const doc = getScreenpackDocument();
    if (doc === null) throw new Error("no document");
    doc.model.fonts = { body: "fonts/f.ttf" };

    addFileAndSetMany(
      stack,
      doc.model,
      "fonts/New.ttf",
      new Uint8Array([5]),
      [
        [["fonts", "new"], "fonts/New.ttf"],
        [["textStyles", "big", "font"], "new"],
      ],
      () => undefined,
    );

    expect(doc.model.fonts.new).toBe("fonts/New.ttf");
    expect(getAt(doc.model, ["textStyles", "big", "font"])).toBe("new");
    stack.undo();
    expect(doc.model.fonts).toEqual({ body: "fonts/f.ttf" });
    expect(getAt(doc.model, ["textStyles", "big", "font"])).toBeUndefined();
    expect(doc.files["fonts/New.ttf"]).toBeUndefined();
    expect(stack.canUndo).toBe(false);
  });
});
