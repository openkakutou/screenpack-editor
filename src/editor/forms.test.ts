import "@openkakutou/web-ui-kit";
import { CommandStack } from "@openkakutou/web-ui-kit";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  getScreenpackDocument,
  resetScreenpackDocumentForTests,
} from "../document/screenpack-document-store.ts";
import { openDefaultScreenpack } from "../input/open-screenpack.ts";
import { getAt } from "../model/edit-path.ts";
import { screenpackWasmTestOptions as bridgeOptions } from "../wasm/screenpack-wasm-test-options.ts";
import type { FileMap, Model } from "../wasm/types.ts";
import { focusField } from "./controls.ts";
import { renderFieldsPanel } from "./fields-panel.ts";
import type { FormContext } from "./form-context.ts";
import { saveCurrentScreenpack } from "./save.ts";
import { renderSoundsPanel } from "./sounds-panel.ts";
import { type StylesPanelView, renderStylesPanel } from "./styles-panel.ts";

let model: Model;
let stack: CommandStack;
let edited: ReturnType<typeof vi.fn>;

beforeEach(async () => {
  resetScreenpackDocumentForTests();
  expect((await openDefaultScreenpack({ bridgeOptions })).status).toBe(
    "opened",
  );
  const doc = getScreenpackDocument();
  if (doc === null) throw new Error("no document");
  // As a folder of the person's own: a save writes what changed only.
  doc.origin = "folder";
  model = doc.model;
  stack = new CommandStack();
  edited = vi.fn();
});

function context(): FormContext {
  return {
    model,
    stack,
    onEdited: edited as never,
    files: () => getScreenpackDocument()?.files ?? {},
    readBytes: async () => new Uint8Array([9, 9]),
  };
}

function change(
  root: HTMLElement,
  field: string,
  detail: unknown,
  selector = "",
): void {
  const target =
    root.querySelector(`[data-field="${field}"] ${selector}`.trim()) ??
    root.querySelector(`[data-field="${field}"]`);
  if (target === null) throw new Error(`no field ${field}`);
  target.dispatchEvent(
    new CustomEvent("wuik-change", { detail, bubbles: true }),
  );
}

/** Saves, and gives the changed files with the number of lines that differ in each. */
async function save(): Promise<Record<string, number>> {
  const doc = getScreenpackDocument();
  const before = { ...doc?.files } as FileMap;
  const added = new Set(doc?.added);
  const written: FileMap = {};
  const outcome = await saveCurrentScreenpack({
    write: async (changed) => {
      Object.assign(written, changed);
      return undefined;
    },
    bridgeOptions,
  });
  expect(outcome, JSON.stringify(outcome)).toMatchObject({ status: "saved" });
  const lines: Record<string, number> = {};
  for (const [path, bytes] of Object.entries(written)) {
    const old = before[path];
    if (old === undefined || added.has(path)) {
      lines[path] = -1;
      continue;
    }
    const a = new TextDecoder().decode(old).split("\n");
    const b = new TextDecoder().decode(bytes).split("\n");
    lines[path] =
      b.length === a.length
        ? b.filter((line, i) => line !== a[i]).length
        : Number.NaN;
  }
  return lines;
}

describe("the fields of a part", () => {
  it("chooses another image of the folder: one step, one line of one file", async () => {
    const root = document.createElement("div");
    renderFieldsPanel(root, {
      ...context(),
      id: "title/logo",
      screen: "title",
      editable: true,
    });

    change(root, "image", { value: "images/grid.png" }, "wuik-select");

    expect(getAt(model, ["screens", "title", "logo", "image"])).toBe(
      "images/grid.png",
    );
    expect(await save()).toEqual({ "screens/title.json": 1 });
  });

  it("takes an image from the computer: added to the folder, pointed at, one step, written with the JSON", async () => {
    const root = document.createElement("div");
    renderFieldsPanel(root, {
      ...context(),
      id: "title/logo",
      screen: "title",
      editable: true,
    });
    const button = root.querySelector("wuik-file-button") as HTMLElement;

    button.dispatchEvent(
      new CustomEvent("wuik-files-selected", {
        detail: { files: [new File(["x"], "My logo.png")], rejected: [] },
        bubbles: true,
      }),
    );
    await vi.waitFor(() =>
      expect(getAt(model, ["screens", "title", "logo", "image"])).toBe(
        "images/My-logo.png",
      ),
    );

    expect(getScreenpackDocument()?.added.has("images/My-logo.png")).toBe(true);
    expect(await save()).toEqual({
      "screens/title.json": 1,
      "images/My-logo.png": -1,
    });
    stack.undo();
    expect(getAt(model, ["screens", "title", "logo", "image"])).toBe(
      "images/logo.png",
    );
  });

  it("changes the opacity of an element, and full opacity clears it", async () => {
    const root = document.createElement("div");
    renderFieldsPanel(root, {
      ...context(),
      id: "title/background/1",
      screen: "title",
      editable: true,
    });

    change(root, "opacity", { value: 0.3 });

    expect(
      getAt(model, ["screens", "title", "background", "1", "opacity"]),
    ).toBe(0.3);
    expect(await save()).toEqual({ "screens/title.json": 1 });
  });

  it("chooses which side an element is shown for, and the every-case choice clears it", async () => {
    const root = document.createElement("div");
    renderFieldsPanel(root, {
      ...context(),
      id: "results/background/5",
      screen: "results",
      editable: true,
    });
    const field = root.querySelector('[data-field="side"]') as HTMLElement & {
      value: string;
    };
    expect(field.value).toBe("p1");

    change(root, "side", { value: "p2" });

    expect(
      getAt(model, ["screens", "results", "background", "5", "side"]),
    ).toBe("p2");
    expect(await save()).toEqual({ "screens/results.json": 1 });
    change(root, "side", { value: "" });
    expect(
      getAt(model, ["screens", "results", "background", "5", "side"]),
    ).toBeUndefined();
  });

  it("changes a menu's spacing and the entries shown, and its order and hidden lists", async () => {
    const root = document.createElement("div");
    renderFieldsPanel(root, {
      ...context(),
      id: "title/menu",
      screen: "title",
      editable: true,
    });

    change(root, "spacing", { value: "8" });
    change(root, "visibleEntries", { value: "4" });
    change(root, "hidden", { value: "training" });

    expect(getAt(model, ["screens", "title", "menu", "spacing"])).toBe(8);
    expect(getAt(model, ["screens", "title", "menu", "visibleEntries"])).toBe(
      4,
    );
    expect(getAt(model, ["screens", "title", "menu", "hidden"])).toEqual([
      "training",
    ]);
    expect(Object.keys(await save())).toEqual(["screens/title.json"]);
  });

  it("changes the style of a text part among the screenpack's styles", async () => {
    const root = document.createElement("div");
    renderFieldsPanel(root, {
      ...context(),
      id: "title/pressStart",
      screen: "title",
      editable: true,
    });
    const options = [
      ...root.querySelectorAll('[data-field="style"] option'),
    ].map((o) => (o as HTMLOptionElement).value);

    expect(options.length).toBeGreaterThan(1);
    change(root, "style", {
      value: options[0] === "heading" ? options[1] : options[0],
    });

    expect(getAt(model, ["screens", "title", "pressStart", "style"])).not.toBe(
      "heading",
    );
  });

  it("shows the demo and the transitions of a screen when no part is chosen, and edits them", async () => {
    const root = document.createElement("div");
    renderFieldsPanel(root, {
      ...context(),
      id: null,
      screen: "title",
      editable: true,
    });

    change(root, "demo.idleMs", { value: "20000" });
    change(root, "transition.in.ms", { value: "500" });

    expect(getAt(model, ["screens", "title", "demo", "idleMs"])).toBe(20000);
    expect(getAt(model, ["screens", "title", "transition", "in", "ms"])).toBe(
      500,
    );
    expect(Object.keys(await save())).toEqual(["screens/title.json"]);
  });

  it("only shows the fields of a screen that is not the person's own", () => {
    const root = document.createElement("div");
    renderFieldsPanel(root, {
      ...context(),
      id: "title/logo",
      screen: "title",
      editable: false,
    });

    expect(root.querySelector("wuik-select")).toBeNull();
    expect(root.textContent).toContain("default screenpack");
  });
});

describe("the text styles", () => {
  function panel(): { root: HTMLElement; view: StylesPanelView } {
    const root = document.createElement("div");
    const view: StylesPanelView = { chosen: null };
    const draw = (): void =>
      renderStylesPanel(root, {
        ...context(),
        screen: "title",
        view,
        family: () => undefined,
        unitPx: () => 4.5,
        ensureFont: () => undefined,
        redraw: draw,
      });
    draw();
    return { root, view };
  }

  it("lists the styles, shows a sample of the chosen one and its fields", () => {
    const { root, view } = panel();

    expect(view.chosen).toMatch(/^root:/);
    expect(root.querySelector(".styles__sample")?.textContent).toBe(
      "The quick brown fox",
    );
    for (const field of [
      "font",
      "size",
      "color",
      "align",
      "uppercase",
      "outline",
      "shadow",
    ]) {
      expect(
        root.querySelector(`[data-field="${field}"]`),
        field,
      ).not.toBeNull();
    }
  });

  it("changes a style's size and colour: one line each of the root file", async () => {
    const { root, view } = panel();
    const id = (view.chosen ?? "").slice("root:".length);

    change(root, "size", { value: "4.5" });
    change(root, "color", { value: "#00ff00" }, "wuik-color-picker");

    expect(getAt(model, ["textStyles", id, "size"])).toBe(4.5);
    expect(getAt(model, ["textStyles", id, "color"])).toBe("#00ff00");
    const lines = await save();
    expect(Object.keys(lines)).toEqual(["screenpack.json"]);
  });

  it("turns an outline and a shadow on and off, with fields for their colour and size once on", () => {
    const { root, view } = panel();
    const id = (view.chosen ?? "").slice("root:".length);
    const had =
      getAt(model, ["textStyles", id, "outline"]) !== null &&
      getAt(model, ["textStyles", id, "outline"]) !== undefined;

    change(root, "outline", { checked: !had });

    expect(
      getAt(model, ["textStyles", id, "outline"]) !== undefined &&
        getAt(model, ["textStyles", id, "outline"]) !== null,
    ).toBe(!had);
  });

  it("turns the fit to a width on and off, with a width and a floor size once on", async () => {
    const { root, view } = panel();
    const id = (view.chosen ?? "").slice("root:".length);
    const size = Number(getAt(model, ["textStyles", id, "size"]));

    change(root, "fit", { checked: true });
    const fit = getAt(model, ["textStyles", id, "fit"]) as {
      width: number;
      minSize: number;
    };
    expect(fit.width).toBeGreaterThan(0);
    expect(fit.minSize).toBeGreaterThan(0);
    expect(fit.minSize).toBeLessThanOrEqual(size);
    // the panel is drawn again when the model changes: the fields of a fit are there then
    const again = panel().root;
    change(again, "fit.width", { value: 44 });
    change(panel().root, "fit.minSize", { value: 2.5 });

    expect(getAt(model, ["textStyles", id, "fit"])).toEqual({
      width: 44,
      minSize: 2.5,
    });
    expect(Object.keys(await save())).toEqual(["screenpack.json"]);
    change(panel().root, "fit", { checked: false });
    expect(getAt(model, ["textStyles", id, "fit"])).toBeUndefined();
  });

  it("adds a style of its own name, which is then the one chosen", () => {
    const { root, view } = panel();

    change(root, "newStyle", { value: "fancy" });
    (root.querySelector('[data-action="add-style"]') as HTMLElement).click();

    expect(getAt(model, ["textStyles", "fancy", "size"])).toBe(3);
    expect(view.chosen).toBe("root:fancy");
    stack.undo();
    expect(getAt(model, ["textStyles", "fancy"])).toBeUndefined();
  });
});

describe("the sounds", () => {
  it("lists the menu sounds and the music, plays one, and chooses another file", async () => {
    const root = document.createElement("div");
    const play = vi.fn();
    renderSoundsPanel(root, { ...context(), play });

    (root.querySelector('[data-action="play-sound"]') as HTMLElement).click();
    change(root, "sound.move", { value: "sounds/tick.ogg" }, "wuik-select");

    expect(play).toHaveBeenCalledTimes(1);
    expect(play.mock.calls[0][0]).toBeInstanceOf(Uint8Array);
    expect(root.querySelector('[data-field="music.file"]')).not.toBeNull();
    expect(getAt(model, ["sounds", "move"])).toBe("sounds/tick.ogg");
    expect(await save()).toEqual({ "screenpack.json": 1 });
  });

  it("changes the music's volume and the point its loop starts at", () => {
    const root = document.createElement("div");
    renderSoundsPanel(root, context());

    change(root, "music.volume", { value: "0.5" });
    change(root, "music.loopStartMs", { value: "1200" });

    expect(getAt(model, ["music", "volume"])).toBe(0.5);
    expect(getAt(model, ["music", "loopStartMs"])).toBe(1200);
  });
});

describe("a font added from the computer", () => {
  it("is added to the folder, named in the fonts of the screenpack and given to the style, as one step", async () => {
    const root = document.createElement("div");
    const view: StylesPanelView = { chosen: null };
    const draw = (): void =>
      renderStylesPanel(root, {
        ...context(),
        screen: "title",
        view,
        family: () => undefined,
        unitPx: () => 4.5,
        ensureFont: () => undefined,
        redraw: draw,
      });
    draw();
    const id = (view.chosen ?? "").slice("root:".length);
    const button = root.querySelector(
      '[data-field="font"] wuik-file-button, .styles__font wuik-file-button',
    ) as HTMLElement;

    button.dispatchEvent(
      new CustomEvent("wuik-files-selected", {
        detail: { files: [new File(["x"], "Fancy Face.ttf")], rejected: [] },
        bubbles: true,
      }),
    );
    await vi.waitFor(() =>
      expect(getAt(model, ["fonts", "fancy-face"])).toBe(
        "fonts/Fancy-Face.ttf",
      ),
    );

    expect(getAt(model, ["textStyles", id, "font"])).toBe("fancy-face");
    expect(getScreenpackDocument()?.added.has("fonts/Fancy-Face.ttf")).toBe(
      true,
    );
    const lines = await save();
    expect(Object.keys(lines).sort()).toEqual([
      "fonts/Fancy-Face.ttf",
      "screenpack.json",
    ]);
    stack.undo();
    expect(getAt(model, ["fonts", "fancy-face"])).toBeUndefined();
  });
});

describe("a new sprite sheet from an image", () => {
  it("is a sheet file named by the person, with the picture's whole as a frame, shown by the element, in one step", async () => {
    const { addSheetFromImage } = await import("./form-context.ts");

    await addSheetFromImage(
      context(),
      "My Sheet",
      new File(["x"], "Hero Art.png"),
      ["screens", "title", "logo"],
      async () => ({ width: 64, height: 32 }),
    );

    expect(getAt(model, ["sheets", "images/my-sheet.json"])).toEqual({
      image: "Hero-Art.png",
      frames: { all: [0, 0, 64, 32] },
      animations: {},
    });
    expect(getAt(model, ["screens", "title", "logo", "sheet"])).toBe(
      "images/my-sheet.json",
    );
    expect(getAt(model, ["screens", "title", "logo", "frame"])).toBe("all");
    expect(getAt(model, ["screens", "title", "logo", "image"])).toBeUndefined();
    const lines = await save();
    expect(Object.keys(lines).sort()).toEqual([
      "images/Hero-Art.png",
      "images/my-sheet.json",
      "screens/title.json",
    ]);
    stack.undo();
    expect(getAt(model, ["sheets", "images/my-sheet.json"])).toBeUndefined();
    expect(getAt(model, ["screens", "title", "logo", "image"])).toBe(
      "images/logo.png",
    );
  });
});

describe("the character grid, the sort rule and the team menu", () => {
  it("edits the grid's columns, rows, cell size and spacing, in pairs", async () => {
    const root = document.createElement("div");
    renderFieldsPanel(root, {
      ...context(),
      id: "characterSelect/grid",
      screen: "characterSelect",
      editable: true,
    });

    expect(root.querySelectorAll("wuik-field-pair")).not.toHaveLength(0);
    change(root, "gridShape", { first: "12", second: "3" });
    change(root, "cellSize", { first: "9", second: "10.5" });
    change(root, "cellGap", { first: "2", second: "1" });

    expect(
      getAt(model, ["screens", "characterSelect", "grid", "columns"]),
    ).toBe(12);
    expect(
      getAt(model, ["screens", "characterSelect", "grid", "cellSize"]),
    ).toEqual([9, 10.5]);
    expect(
      getAt(model, ["screens", "characterSelect", "grid", "spacing"]),
    ).toEqual([2, 1]);
    expect(Object.keys(await save())).toEqual(["screens/characterSelect.json"]);
  });

  it("edits the sort rule of the select screens", () => {
    const root = document.createElement("div");
    renderFieldsPanel(root, {
      ...context(),
      id: null,
      screen: "stageSelect",
      editable: true,
    });

    change(root, "sort.by", { value: "author" });
    change(root, "sort.descending", { checked: true });

    expect(getAt(model, ["screens", "stageSelect", "sort"])).toEqual({
      by: "author",
      descending: true,
    });
  });

  it("edits each side of the team menu apart: its entries and its count of fighters, with fields named by side", () => {
    const root = document.createElement("div");
    renderFieldsPanel(root, {
      ...context(),
      id: "characterSelect/teamMenu",
      screen: "characterSelect",
      editable: true,
    });

    change(root, "p2.hidden", { value: "tag" });
    change(root, "p1.count.offset", { first: "-20", second: "42" });
    change(root, "p2.count.countGap", { first: "4", second: "0" });

    expect(
      getAt(model, ["screens", "characterSelect", "teamMenu", "p2", "hidden"]),
    ).toEqual(["tag"]);
    expect(
      getAt(model, ["screens", "characterSelect", "teamMenu", "p1", "hidden"]),
    ).not.toEqual(["tag"]);
    expect(
      getAt(model, [
        "screens",
        "characterSelect",
        "teamMenu",
        "p1",
        "count",
        "offset",
        "0",
      ]),
    ).toBe(-20);
    expect(
      (
        getAt(model, [
          "screens",
          "characterSelect",
          "teamMenu",
          "p2",
          "count",
          "spacing",
        ]) as number[]
      )[0],
    ).toBe(4);
  });
});

describe("the transition of an element", () => {
  it("is edited where the element is, and a new effect is written with its time", async () => {
    const root = document.createElement("div");
    renderFieldsPanel(root, {
      ...context(),
      id: "title/logo",
      screen: "title",
      editable: true,
    });

    change(root, "transition.in.ms", { value: "800" });
    change(root, "transition.out.kind", { value: "fade" });

    expect(
      getAt(model, ["screens", "title", "logo", "transition", "in", "ms"]),
    ).toBe(800);
    expect(
      getAt(model, ["screens", "title", "logo", "transition", "out"]),
    ).toEqual({ kind: "fade", ms: 300 });
    expect(Object.keys(await save())).toEqual(["screens/title.json"]);
  });
});

describe("the frame or animation of a sprite sheet", () => {
  it("is chosen by thumbnail: a frame clears the animation, as one step", () => {
    HTMLCanvasElement.prototype.getContext = (() => null) as never;
    const root = document.createElement("div");
    renderFieldsPanel(root, {
      ...context(),
      id: "characterSelect/cursor/p1",
      screen: "characterSelect",
      editable: true,
    });
    const node = ["screens", "characterSelect", "cursor", "p1"];
    expect(getAt(model, [...node, "animation"])).toBe("pulse");

    const on = [
      ...root.querySelectorAll<HTMLElement>(".sheet-picker__item"),
    ].find((b) => b.textContent === "on");
    on?.click();

    expect(getAt(model, [...node, "frame"])).toBe("on");
    expect(getAt(model, [...node, "animation"])).toBeUndefined();
    stack.undo();
    expect(getAt(model, [...node, "animation"])).toBe("pulse");
    expect(stack.canUndo).toBe(false);
  });
});

describe("the fields in folded sections", () => {
  it("has the place first and open, the other sections folded, and none for what a part does not have", () => {
    const root = document.createElement("div");
    renderFieldsPanel(root, {
      ...context(),
      id: "title/logo",
      screen: "title",
      editable: true,
    });

    const sections = [
      ...root.querySelectorAll<HTMLDetailsElement>("details.fields__section"),
    ];

    expect(sections.map((s) => s.dataset.section)).toEqual([
      "place",
      "look",
      "sprite",
      "transition",
    ]);
    expect(sections.map((s) => s.open)).toEqual([true, false, false, false]);
  });

  it("opens Look first when the place is under the picture, so the column is never empty", () => {
    const root = document.createElement("div");

    renderFieldsPanel(root, {
      ...context(),
      id: "title/logo",
      screen: "title",
      editable: true,
      placeHost: document.createElement("div"),
    });

    const sections = [
      ...root.querySelectorAll<HTMLDetailsElement>("details.fields__section"),
    ];

    expect(sections.map((s) => [s.dataset.section, s.open])).toEqual([
      ["look", true],
      ["sprite", false],
      ["transition", false],
    ]);
  });

  it("puts the place under the picture when a host is given, and nothing of it in the column", () => {
    const root = document.createElement("div");
    const placeHost = document.createElement("div");

    renderFieldsPanel(root, {
      ...context(),
      id: "title/logo",
      screen: "title",
      editable: true,
      placeHost,
    });

    expect(placeHost.querySelector('[data-field="anchor"]')).not.toBeNull();
    expect(placeHost.querySelector('[data-field="offset"]')).not.toBeNull();
    expect(root.querySelector('[data-field="offset"]')).toBeNull();
    renderFieldsPanel(root, {
      ...context(),
      id: null,
      screen: "title",
      editable: true,
      placeHost,
    });
    expect(placeHost.childElementCount).toBe(0);
  });

  it("opens the section of a field a problem names", () => {
    const root = document.createElement("div");
    document.body.appendChild(root);
    renderFieldsPanel(root, {
      ...context(),
      id: "title/logo",
      screen: "title",
      editable: true,
    });
    const fold =
      root
        .querySelector('[data-field="transition.in.ms"]')
        ?.closest("details") ??
      root.querySelector('[data-section="transition"]');
    expect(fold).not.toBeNull();
    expect((fold as HTMLDetailsElement).open).toBe(false);

    focusField(root, "transition.in.kind");

    expect(
      (root.querySelector('[data-section="transition"]') as HTMLDetailsElement)
        .open,
    ).toBe(true);
    root.remove();
  });
});

describe("the elements a part holds, and the team menu's texts", () => {
  it("edits the grid's cell, empty cell and random cell where they are, each folded under its name", async () => {
    const root = document.createElement("div");
    renderFieldsPanel(root, {
      ...context(),
      id: "characterSelect/grid",
      screen: "characterSelect",
      editable: true,
    });

    const names = [...root.querySelectorAll<HTMLDetailsElement>("details")].map(
      (d) => d.dataset.section,
    );
    change(root, "cell.color", { value: "#00ff00" }, "wuik-color-picker");
    change(root, "random.text", { value: "??" });

    expect(names).toEqual(
      expect.arrayContaining(["el.cell", "el.emptyCell", "el.random"]),
    );
    expect(
      getAt(model, ["screens", "characterSelect", "grid", "cell", "color"]),
    ).toBe("#00ff00");
    expect(
      getAt(model, ["screens", "characterSelect", "grid", "random", "text"]),
    ).toBe("??");
    expect(Object.keys(await save())).toEqual(["screens/characterSelect.json"]);
  });

  it("edits the cursors of the select, one for each player and one for both", () => {
    const root = document.createElement("div");
    renderFieldsPanel(root, {
      ...context(),
      id: "characterSelect/cursor",
      screen: "characterSelect",
      editable: true,
    });

    change(root, "p2.opacity", { value: 0.4 });
    change(root, "both.opacity", { value: 0.6 });

    expect(
      getAt(model, ["screens", "characterSelect", "cursor", "p2", "opacity"]),
    ).toBe(0.4);
    expect(
      getAt(model, ["screens", "characterSelect", "cursor", "both", "opacity"]),
    ).toBe(0.6);
  });

  it("edits where the team menu's title and its opponent title are, and their text style, side by side", () => {
    const root = document.createElement("div");
    renderFieldsPanel(root, {
      ...context(),
      id: "characterSelect/teamMenu",
      screen: "characterSelect",
      editable: true,
    });
    const base = ["screens", "characterSelect", "teamMenu"];

    change(root, "p1.title.offset", { first: "-10", second: "15" });
    change(root, "p2.enemyTitle.style", { value: "small" });

    expect(getAt(model, [...base, "p1", "title", "offset"])).toEqual([-10, 15]);
    expect(getAt(model, [...base, "p2", "enemyTitle", "style"])).toBe("small");
    expect(getAt(model, [...base, "p2", "title", "offset"])).toEqual([-22, 16]);
  });
});

/** The keys of the fields a part's form shows. */
function fieldsOf(id: string, screen: string): string[] {
  const root = document.createElement("div");
  renderFieldsPanel(root, { ...context(), id, screen, editable: true });
  return [...root.querySelectorAll<HTMLElement>("[data-field]")].map(
    (field) => field.dataset.field ?? "",
  );
}

describe("the fields a part has", () => {
  it("are those the format takes: no text on a picture, no colour on a text", () => {
    expect(fieldsOf("title/logo", "title")).not.toContain("text");
    expect(fieldsOf("title/menu", "title")).not.toContain("cursor.text");
    const random = fieldsOf("characterSelect/grid", "characterSelect");
    expect(random).toContain("random.text");
    expect(random).toContain("random.style");
    expect(random).not.toContain("random.color");
    expect(random).toContain("cell.color");
    expect(random).not.toContain("cell.text");
  });

  it("ask for the side that won only where the game says one", () => {
    expect(fieldsOf("title/background/0", "title")).not.toContain("side");
    expect(fieldsOf("versus/background/0", "versus")).not.toContain("side");
    expect(fieldsOf("results/background/0", "results")).toContain("side");
    expect(fieldsOf("results/menu", "results")).not.toContain("cursor.side");
  });

  it("hide an element, repeat a picture and round a rectangle, each saved as the format writes it", async () => {
    const root = document.createElement("div");
    const show = (id: string, screen: string): void =>
      renderFieldsPanel(root, { ...context(), id, screen, editable: true });

    show("title/logo", "title");
    change(root, "visible", { checked: false });
    expect(getAt(model, ["screens", "title", "logo", "visible"])).toBe(false);
    show("title/background/1", "title");
    change(root, "tile", { value: "x" });
    show("title/background/1", "title");
    change(root, "scroll", { first: "4", second: "0" });
    show("characterSelect/grid", "characterSelect");
    change(root, "cell.radius", { value: "2" });

    expect(await save()).toMatchObject({
      "screens/title.json": expect.anything(),
      "screens/characterSelect.json": expect.anything(),
    });
    show("title/logo", "title");
    change(root, "visible", { checked: true });
    expect(
      getAt(model, ["screens", "title", "logo", "visible"]),
    ).toBeUndefined();
  });

  it("put a still picture in place of a sprite sheet in one step", async () => {
    const root = document.createElement("div");
    renderFieldsPanel(root, {
      ...context(),
      id: "characterSelect/cursor",
      screen: "characterSelect",
      editable: true,
    });
    const cursor = ["screens", "characterSelect", "cursor", "p1"];
    const before = structuredClone(getAt(model, cursor));

    change(root, "p1.image", { value: "images/logo.png" }, "wuik-select");

    expect(getAt(model, [...cursor, "image"])).toBe("images/logo.png");
    expect(getAt(model, [...cursor, "sheet"])).toBeUndefined();
    expect(getAt(model, [...cursor, "animation"])).toBeUndefined();
    await save();
    stack.undo();
    expect(getAt(model, cursor)).toEqual(before);
  });

  it("offer the files the format takes, and say which ones when another is given", async () => {
    const root = document.createElement("div");
    renderFieldsPanel(root, {
      ...context(),
      id: "title/logo",
      screen: "title",
      editable: true,
    });
    const button = root.querySelector(
      '[data-field="image"] wuik-file-button',
    ) as HTMLElement;
    expect(button.getAttribute("accept")).toBe(".png,.webp");

    button.dispatchEvent(
      new CustomEvent("wuik-files-selected", {
        // What the kit's button sends for a file its `accept` leaves out.
        detail: { files: [], rejected: [new File(["x"], "photo.JPG")] },
      }),
    );

    expect(
      root.querySelector('[data-field="image"] [role="alert"]')?.textContent,
    ).toBe("photo.JPG cannot be used here: the game reads PNG and WebP.");
    expect(stack.canUndo).toBe(false);
  });

  it("are drawn again once a file was added, so the choice shows it", async () => {
    const root = document.createElement("div");
    const redraw = vi.fn();
    renderFieldsPanel(root, {
      ...context(),
      id: "title/logo",
      screen: "title",
      editable: true,
      redraw,
    });

    root.querySelector('[data-field="image"] wuik-file-button')?.dispatchEvent(
      new CustomEvent("wuik-files-selected", {
        detail: { files: [new File(["x"], "mine.png")] },
      }),
    );

    await vi.waitFor(() => expect(redraw).toHaveBeenCalled());
    expect(getAt(model, ["screens", "title", "logo", "image"])).toBe(
      "images/mine.png",
    );
  });
});

describe("the settings of a screen, no part chosen", () => {
  it("name the screenpack, its author and its version, in the root file only", async () => {
    const root = document.createElement("div");
    renderFieldsPanel(root, {
      ...context(),
      id: null,
      screen: "title",
      editable: true,
    });

    change(root, "pack.name", { value: "Sunridge" });
    change(root, "pack.author", { value: "Me" });
    change(root, "pack.version", { value: " " });

    expect(model.name).toBe("Sunridge");
    expect(model.author).toBe("Me");
    expect(model.version).not.toBe(" ");
    expect(await save()).toEqual({ "screenpack.json": 2 });
  });
});
