import "@openkakutou/web-ui-kit";
import { CommandStack } from "@openkakutou/web-ui-kit";
import { beforeEach, describe, expect, it } from "vitest";
import {
  getScreenpackDocument,
  resetScreenpackDocumentForTests,
} from "../document/screenpack-document-store.ts";
import { openDefaultScreenpack } from "../input/open-screenpack.ts";
import { getAt } from "../model/edit-path.ts";
import { screenpackWasmTestOptions as bridgeOptions } from "../wasm/screenpack-wasm-test-options.ts";
import type { Model } from "../wasm/types.ts";
import {
  addImageElement,
  addRectElement,
  addTextElement,
  elementAt,
  fillScreen,
  moveElement,
  removeAllElements,
  removeElement,
} from "./elements.ts";
import type { FormContext } from "./form-context.ts";
import { saveCurrentScreenpack } from "./save.ts";

let model: Model;
let stack: CommandStack;
let context: FormContext;

beforeEach(async () => {
  resetScreenpackDocumentForTests();
  await openDefaultScreenpack({ bridgeOptions });
  const doc = getScreenpackDocument();
  if (doc === null) throw new Error("no document");
  model = doc.model;
  stack = new CommandStack();
  context = {
    model,
    stack,
    onEdited: () => undefined,
    files: () => getScreenpackDocument()?.files ?? {},
    readBytes: async () => new Uint8Array([1, 2]),
  };
});

function list(name: string): Record<string, unknown>[] {
  return (getAt(model, ["screens", "title", name]) ?? []) as Record<
    string,
    unknown
  >[];
}

function images(): unknown[] {
  return list("background").map((element) => element.image);
}

async function saves(): Promise<void> {
  const outcome = await saveCurrentScreenpack({
    write: async () => undefined,
    bridgeOptions,
  });
  expect(outcome, JSON.stringify(outcome)).toMatchObject({ status: "saved" });
}

describe("elementAt", () => {
  it("is an element of a background or a foreground, and nothing for a part the game fills", () => {
    expect(elementAt("title/background/2")).toEqual({
      screen: "title",
      list: "background",
      index: 2,
    });
    expect(elementAt("title/logo")).toBeNull();
    expect(elementAt("characterSelect/name/p1")).toBeNull();
  });
});

describe("the elements of a screen", () => {
  it("takes a picture of the computer that covers the screen behind the parts, in one step", async () => {
    const id = await addImageElement(
      context,
      "title",
      "background",
      new File(["x"], "hills.png"),
      async () => ({ width: 1280, height: 720 }),
    );

    expect(id).toBe("title/background/4");
    expect(list("background")[4]).toEqual({
      type: "image",
      image: "images/hills.png",
      anchor: "center",
      offset: [0, 0],
      size: [177.8, 100],
    });
    await saves();
    stack.undo();
    expect(list("background")).toHaveLength(4);
    expect(context.files()["images/hills.png"]).toBeUndefined();
  });

  it("covers a wide screen with a square picture and keeps a small picture's proportions", async () => {
    await addImageElement(
      context,
      "title",
      "background",
      new File(["x"], "square.png"),
      async () => ({ width: 1000, height: 1000 }),
    );
    await addImageElement(
      context,
      "title",
      "foreground",
      new File(["x"], "mark.png"),
      async () => ({ width: 300, height: 200 }),
    );

    expect(list("background")[4].size).toEqual([177.8, 177.8]);
    expect(list("foreground")[0].size).toEqual([60, null]);
  });

  it("adds a rectangle and a text the library accepts", async () => {
    expect(addRectElement(context, "title", "foreground")).toBe(
      "title/foreground/0",
    );
    expect(addTextElement(context, "title", "foreground", "Hello")).toBe(
      "title/foreground/1",
    );

    expect(list("foreground").map((element) => element.type)).toEqual([
      "rect",
      "text",
    ]);
    await saves();
  });

  it("takes one away, moves one, takes all away: each its own undo step", async () => {
    const before = images();

    removeElement(context, "title/background/1");
    expect(images()).toEqual([before[0], before[2], before[3]]);
    expect(moveElement(context, "title/background/2", -1)).toBe(
      "title/background/1",
    );
    expect(images()).toEqual([before[0], before[3], before[2]]);
    expect(moveElement(context, "title/background/0", -1)).toBeNull();
    removeAllElements(context, "title", "background");
    expect(images()).toEqual([]);
    await saves();

    stack.undo();
    stack.undo();
    stack.undo();
    expect(images()).toEqual(before);
  });

  it("takes an element out of the default title and the saved file has one line fewer", async () => {
    const title = "screens/title.json";
    const decoder = new TextDecoder();
    const before = getScreenpackDocument()?.files[title];
    if (before === undefined) throw new Error("no title file");
    const linesBefore = decoder.decode(before).split("\n").length;

    removeElement(context, "title/background/1");
    let written: Uint8Array | undefined;
    const outcome = await saveCurrentScreenpack({
      write: async (changed) => {
        written = changed[title];
        return undefined;
      },
      bridgeOptions,
    });

    expect(outcome, JSON.stringify(outcome)).toMatchObject({ status: "saved" });
    if (written === undefined) throw new Error("the title was not written");
    expect(decoder.decode(written).split("\n").length).toBe(linesBefore - 1);
  });

  it("makes an element fill the screen from its centre", () => {
    fillScreen(context, "title/background/2", { width: 640, height: 480 });

    expect(list("background")[2]).toMatchObject({
      anchor: "center",
      offset: [0, 0],
      size: [177.8, 133.4],
    });
    stack.undo();
    expect(list("background")[2].anchor).toBe("bottomLeft");
  });
});
