import "@openkakutou/web-ui-kit";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { commandStack } from "../document/command-stack-store.ts";
import {
  getScreenpackDocument,
  hasUnsavedScreenpackChanges,
  resetScreenpackDocumentForTests,
} from "../document/screenpack-document-store.ts";
import { openDefaultScreenpack } from "../input/open-screenpack.ts";
import { findPart } from "../model/parts.ts";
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
) {
  const outcome = await openDefaultScreenpack({ bridgeOptions });
  expect(outcome.status).toBe("opened");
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
  it("lists the twelve screens, each marked own, and the parts of the first one", async () => {
    const { root } = await open();

    const screens = [...root.querySelectorAll<HTMLElement>("[data-screen]")];
    expect(screens).toHaveLength(12);
    expect(root.querySelectorAll('[data-source="own"]')).toHaveLength(12);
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
    expect(
      fields.querySelector('wuik-select[label="Hangs from"]'),
    ).not.toBeNull();
    expect(
      fields.querySelector('wuik-text-input[label="Across"]'),
    ).not.toBeNull();
    expect(
      fields.querySelector('wuik-text-input[label="Width"]'),
    ).not.toBeNull();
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
});
