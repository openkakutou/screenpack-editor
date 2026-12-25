import "@openkakutou/web-ui-kit";
import { describe, expect, it } from "vitest";
import { renderScreenpackInput } from "./screenpack-input-view.ts";

describe("the way in", () => {
  it("names the box and the button that make a new screenpack", () => {
    const root = document.createElement("div");

    const stop = renderScreenpackInput(root, { onOpened: () => undefined });

    expect(
      root
        .querySelector('[data-field="newScreenpackName"]')
        ?.getAttribute("label"),
    ).toBe("Or name a new screenpack, made from the default one");
    expect(
      root.querySelector('[data-action="create-screenpack"]')?.textContent,
    ).toBe("Create it");
    stop();
  });
});
