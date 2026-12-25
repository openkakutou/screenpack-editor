import "@openkakutou/web-ui-kit";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { commandStack } from "../document/command-stack-store.ts";
import {
  getScreenpackDocument,
  hasUnsavedScreenpackChanges,
  resetScreenpackDocumentForTests,
} from "../document/screenpack-document-store.ts";
import {
  openDefaultScreenpack,
  openScreenpackFolder,
} from "../input/open-screenpack.ts";
import { findPart } from "../model/parts.ts";
import { defaultScreenpackFiles } from "../wasm/screenpack-bridge.ts";
import { screenpackWasmTestOptions as bridgeOptions } from "../wasm/screenpack-wasm-test-options.ts";
import type { FileMap } from "../wasm/types.ts";
import {
  type WorkspaceHandle,
  renderWorkspaceShell,
} from "./workspace-shell.ts";

class FakeResizeObserver {
  observe(): void {}
  disconnect(): void {}
}

let workspace: WorkspaceHandle | undefined;

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
  HTMLCanvasElement.prototype.getContext = (() => null) as never;
  resetScreenpackDocumentForTests();
  commandStack.clear();
  document.body.replaceChildren();
});

afterEach(() => {
  workspace?.dispose();
  workspace = undefined;
  vi.unstubAllGlobals();
});

async function open(
  writer = vi.fn(async (_c: FileMap, _r: string[]) => undefined),
  origin: "folder" | "default" = "folder",
) {
  const outcome = await openDefaultScreenpack({ bridgeOptions });
  expect(outcome.status).toBe("opened");
  const doc = getScreenpackDocument();
  if (doc !== null) doc.origin = origin;
  const root = document.createElement("div");
  document.body.appendChild(root);
  workspace = renderWorkspaceShell(root, "0.0.0", { bridgeOptions, writer });
  workspace.showScreenpack();
  await vi.waitFor(
    () => expect(root.querySelector('[data-part="title/logo"]')).not.toBeNull(),
    { timeout: 15000 },
  );
  return { root, writer };
}

describe("the workspace", () => {
  it("lists the twelve screens, none tagged since all are the screenpack's own, and the parts of the first one", async () => {
    const { root } = await open();

    const screens = [...root.querySelectorAll<HTMLElement>("[data-screen]")];
    expect(screens).toHaveLength(12);
    expect(root.querySelectorAll("[data-source]")).toHaveLength(0);
    expect(root.querySelector('[data-part="title/menu"]')?.textContent).toBe(
      "Menu",
    );
    expect(
      root.querySelector('[data-part="title/background/0"]')?.textContent,
    ).toBe("Background 1");
  });

  it("shows the fields of a part chosen in the list, in words", async () => {
    const { root } = await open();

    (root.querySelector('[data-part="title/logo"]') as HTMLElement).click();

    const fields = root.querySelector(".workspace__fields-body") as HTMLElement;
    expect(fields.querySelector(".fields__heading")?.textContent).toBe("Logo");
    // Where the part is goes under the picture; what it looks like stays in the column.
    const place = root.querySelector(".workspace__place") as HTMLElement;
    expect(
      place.querySelector('wuik-select[label="Hangs from"]'),
    ).not.toBeNull();
    expect(
      place.querySelector('wuik-field-pair[data-field="offset"]'),
    ).not.toBeNull();
    expect(
      place.querySelector('wuik-field-pair[data-field="size"]'),
    ).not.toBeNull();
    expect(fields.querySelector('details[data-section="look"]')).not.toBeNull();
  });

  it("moves the chosen part with the arrow keys, keeps its anchor, and undo puts it back", async () => {
    const { root } = await open();
    (root.querySelector('[data-part="title/logo"]') as HTMLElement).click();
    const doc = getScreenpackDocument();
    const logo = findPart(doc?.model ?? ({} as never), "title/logo");
    const before = [...(logo?.offset as number[])];
    const anchor = logo?.anchor;

    (root.querySelector(".preview__frame") as HTMLElement).dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "ArrowRight",
        shiftKey: true,
        bubbles: true,
      }),
    );

    expect(logo?.offset).toEqual([before[0] + 10, before[1]]);
    expect(logo?.anchor).toBe(anchor);
    expect(hasUnsavedScreenpackChanges()).toBe(true);
    expect(
      root.querySelector(".workspace__file")?.getAttribute("data-state"),
    ).toBe("unsaved");
    (root.querySelector('[data-action="undo"]') as HTMLElement).click();
    expect(logo?.offset).toEqual(before);
    expect(hasUnsavedScreenpackChanges()).toBe(false);
  });

  it("leaves Ctrl+Z to a kit field being typed in, and undoes the document from anywhere else", async () => {
    const { root } = await open();
    (root.querySelector('[data-part="title/logo"]') as HTMLElement).click();
    const doc = getScreenpackDocument();
    const logo = findPart(doc?.model ?? ({} as never), "title/logo");
    const before = [...(logo?.offset as number[])];
    (root.querySelector(".preview__frame") as HTMLElement).dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "ArrowRight",
        shiftKey: true,
        bubbles: true,
      }),
    );
    const moved = [...(logo?.offset as number[])];
    expect(moved).not.toEqual(before);
    // The kit keeps its <input> in a shadow root: the event, retargeted, reaches the document as the kit element's.
    const field = root.querySelector("wuik-text-input") as HTMLElement;
    const typed = field.shadowRoot?.querySelector("input") as HTMLInputElement;
    expect(typed).not.toBeNull();

    typed.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "z",
        ctrlKey: true,
        bubbles: true,
        composed: true,
      }),
    );
    expect(logo?.offset).toEqual(moved);

    (root.querySelector(".preview__frame") as HTMLElement).dispatchEvent(
      new KeyboardEvent("keydown", { key: "z", ctrlKey: true, bubbles: true }),
    );
    expect(logo?.offset).toEqual(before);
  });

  it("saves only the file of the move, through the writer, and is clean after", async () => {
    const { root, writer } = await open();
    (root.querySelector('[data-part="title/logo"]') as HTMLElement).click();
    (root.querySelector(".preview__frame") as HTMLElement).dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }),
    );

    (root.querySelector('[data-action="save"]') as HTMLElement).click();

    await vi.waitFor(() => expect(writer).toHaveBeenCalledTimes(1));
    expect(Object.keys(writer.mock.calls[0][0])).toEqual([
      "screens/title.json",
    ]);
    await vi.waitFor(() => expect(hasUnsavedScreenpackChanges()).toBe(false));
    expect(root.querySelector(".workspace__notice")?.textContent).toContain(
      "screens/title.json",
    );
  });

  it("says nothing was saved when nothing changed", async () => {
    const { root, writer } = await open();

    (root.querySelector('[data-action="save"]') as HTMLElement).click();

    await vi.waitFor(() =>
      expect(root.querySelector(".workspace__notice")?.textContent).toContain(
        "Nothing changed",
      ),
    );
    expect(writer).not.toHaveBeenCalled();
  });

  it("asks before opening another screenpack when there are unsaved changes", async () => {
    const { root } = await open();
    (root.querySelector('[data-part="title/logo"]') as HTMLElement).click();
    (root.querySelector(".preview__frame") as HTMLElement).dispatchEvent(
      new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }),
    );

    (
      root.querySelector('[data-action="open-screenpack"]') as HTMLElement
    ).click();

    expect(
      root
        .querySelector('[data-action="discard-changes"]')
        ?.closest("wuik-dialog")
        ?.hasAttribute("open"),
    ).toBe(true);
  });

  it("has the text styles and the sounds in tabs beside the fields, each with its form", async () => {
    const { root } = await open();

    const tabs = [...root.querySelectorAll("wuik-tab-panel")].map((tab) =>
      tab.getAttribute("label"),
    );
    expect(tabs).toEqual(["Fields", "Text styles", "Sounds"]);
    expect(root.querySelector(".styles__sample")).not.toBeNull();
    expect(root.querySelector('[data-field="sound.move"]')).not.toBeNull();
  });

  it("makes a screen taken from the default the screenpack's own with one button, and it is then editable", async () => {
    const defaults = await defaultScreenpackFiles(bridgeOptions);
    if (!defaults.ok) throw new Error(defaults.error);
    const own = Object.entries(defaults.files).filter(
      ([path]) => path !== "screens/victory.json",
    );
    const outcome = await openScreenpackFolder(
      own.map(([path, bytes]) => ({
        relativePath: path,
        file: new File([bytes as BlobPart], path.split("/").pop() ?? path),
      })),
      { bridgeOptions },
    );
    expect(outcome.status).toBe("opened");
    const root = document.createElement("div");
    document.body.appendChild(root);
    workspace = renderWorkspaceShell(root, "0.0.0", {
      bridgeOptions,
      writer: async () => undefined,
    });
    workspace.showScreenpack();
    await vi.waitFor(
      () =>
        expect(root.querySelector('[data-part="title/logo"]')).not.toBeNull(),
      { timeout: 15000 },
    );
    (root.querySelector('[data-screen="victory"]') as HTMLElement).click();
    expect(
      root
        .querySelector('[data-screen="victory"] [data-source]')
        ?.getAttribute("data-source"),
    ).toBe("default");

    (root.querySelector('[data-action="make-mine"]') as HTMLElement).click();

    await vi.waitFor(() =>
      expect(
        root
          .querySelector('[data-screen="victory"] [data-source]')
          ?.getAttribute("data-source"),
      ).toBeUndefined(),
    );
    expect(root.querySelector('[data-action="make-mine"]')).toBeNull();
    expect(root.querySelector(".workspace__notice")?.textContent).toContain(
      "now the screenpack's own",
    );
    expect(hasUnsavedScreenpackChanges()).toBe(true);
  });

  it("opens the field a problem of a refused save is about", async () => {
    const { root } = await open();
    (root.querySelector('[data-part="title/logo"]') as HTMLElement).click();
    const logo = findPart(
      getScreenpackDocument()?.model ?? ({} as never),
      "title/logo",
    );
    if (logo) logo.anchor = "nowhere";
    (root.querySelector('[data-screen="options"]') as HTMLElement).click();
    (root.querySelector('[data-action="save"]') as HTMLElement).click();
    await vi.waitFor(() =>
      expect(root.querySelector('[data-action="open-problem"]')).not.toBeNull(),
    );

    (root.querySelector('[data-action="open-problem"]') as HTMLElement).click();

    await vi.waitFor(() =>
      expect(root.querySelector(".fields__heading")?.textContent).toBe("Logo"),
    );
    expect(
      root.querySelector('[data-screen="title"]')?.hasAttribute("selected"),
    ).toBe(true);
    await vi.waitFor(() =>
      expect(
        root
          .querySelector('[data-part="title/logo"]')
          ?.hasAttribute("selected"),
      ).toBe(true),
    );
  });

  it("keeps the focus on the row of the list that has it when the list is drawn again, so the keyboard does not start over", async () => {
    const { root } = await open();
    const rowButton = (screen: string) =>
      root
        .querySelector(`[data-screen="${screen}"]`)
        ?.shadowRoot?.querySelector("button") as HTMLButtonElement;
    rowButton("options").focus();
    rowButton("options").click();

    await vi.waitFor(() =>
      expect(
        root.querySelector('[data-screen="options"]')?.hasAttribute("selected"),
      ).toBe(true),
    );
    await vi.waitFor(() =>
      expect(root.querySelector('[data-part^="options/"]')).not.toBeNull(),
    );

    const row = root.querySelector('[data-screen="options"]') as HTMLElement;
    expect(row.shadowRoot?.activeElement).toBe(rowButton("options"));
  });

  it("lists every element of a screen, those the picture does not show too, and opens their fields", async () => {
    const { root } = await open();
    (root.querySelector('[data-screen="results"]') as HTMLElement).click();
    await vi.waitFor(() =>
      expect(root.querySelector('[data-part="results/menu"]')).not.toBeNull(),
    );

    const rows = [
      ...root.querySelectorAll<HTMLElement>('[data-part^="results/back"]'),
    ].map((row) => row.dataset.part);
    expect(rows).toEqual(
      Array.from({ length: 12 }, (_, i) => `results/background/${i}`),
    );
    // Shown when player 2 won; the picture shows player 1's.
    const other = root.querySelector(
      '[data-part="results/background/6"]',
    ) as HTMLElement;
    expect(other.querySelector("wuik-tag")?.textContent).toBe("Not shown");
    other.click();
    expect(root.querySelector(".fields__heading")?.textContent).toBe(
      "Background 7",
    );
    expect(root.querySelector('[data-field="image"]')).not.toBeNull();
  });

  it("takes an element away and back with the undo button, the list and the fields following", async () => {
    const { root } = await open();
    (
      root.querySelector('[data-part="title/background/3"]') as HTMLElement
    ).click();

    (
      root.querySelector('[data-action="remove-element"]') as HTMLElement
    ).click();

    expect(root.querySelector('[data-part="title/background/3"]')).toBeNull();
    expect(root.querySelector(".fields__heading")?.textContent).toBe(
      "This screen",
    );
    (root.querySelector('[data-action="undo"]') as HTMLElement).click();
    expect(
      root.querySelector('[data-part="title/background/3"]'),
    ).not.toBeNull();
  });

  it("adds an element to the screen shown and chooses it", async () => {
    const { root } = await open();

    (root.querySelector('[data-action="add-rect"]') as HTMLElement).click();

    expect(root.querySelector(".fields__heading")?.textContent).toBe(
      "Background 5",
    );
    expect(
      root
        .querySelector('[data-part="title/background/4"]')
        ?.hasAttribute("selected"),
    ).toBe(true);
  });

  it("shows the remarks of the library on the screenpack just opened", async () => {
    const { root } = await open();
    const doc = getScreenpackDocument();
    if (doc === null) throw new Error("no document");
    doc.remarks = [
      { file: "screens/options.json", path: "/tabs", reason: "not used" },
    ];

    workspace?.showScreenpack();

    expect(root.querySelector(".workspace__notice")?.textContent).toContain(
      "screens/options.json: /tabs: not used",
    );
  });

  it("follows the name of the screenpack in the toolbar", async () => {
    const { root } = await open();

    root
      .querySelector('[data-field="pack.name"]')
      ?.dispatchEvent(
        new CustomEvent("wuik-change", { detail: { value: "Sunridge" } }),
      );

    expect(root.querySelector(".workspace__file-name")?.textContent).toBe(
      "Sunridge",
    );
  });

  it("says how many files a first save wrote and how to play with them, not their names, and the notice closes", async () => {
    const { root } = await open(undefined, "default");
    (root.querySelector('[data-action="add-rect"]') as HTMLElement).click();

    (root.querySelector('[data-action="save"]') as HTMLElement).click();

    const notice = root.querySelector(".workspace__notice") as HTMLElement;
    await vi.waitFor(() => expect(notice.textContent).toContain("Saved"));
    expect(notice.textContent).not.toContain("screens/versus.json");
    expect(notice.textContent).toContain("screenpacks");
    (
      notice.querySelector('[data-action="close-notice"]') as HTMLElement
    ).click();
    expect(notice.childElementCount).toBe(0);
  });
});
