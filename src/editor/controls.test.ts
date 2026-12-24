import "@openkakutou/web-ui-kit";
import { describe, expect, it, vi } from "vitest";
import {
  colourControl,
  fileControl,
  listControl,
  numberControl,
  opacityControl,
  pairControl,
  selectControl,
  switchControl,
  textControl,
} from "./controls.ts";

function change(element: HTMLElement, detail: unknown): void {
  element.dispatchEvent(
    new CustomEvent("wuik-change", { detail, bubbles: true }),
  );
}

describe("the controls", () => {
  it("name their field, so a problem can open it", () => {
    const control = textControl("text", "Text", "Press start", () => undefined);

    expect(control.dataset.field).toBe("text");
    expect(control.getAttribute("label")).toBe("Text");
  });

  it("textControl reports the text typed", () => {
    const onCommit = vi.fn();
    const control = textControl("text", "Text", "a", onCommit);

    change(control, { value: "b" });

    expect(onCommit).toHaveBeenCalledWith("b");
  });

  it("numberControl reports a number rounded to a tenth, null for an empty box, and nothing for what is no number", () => {
    const onCommit = vi.fn();
    const control = numberControl("size", "Size", 3, onCommit);

    change(control, { value: "3.14" });
    change(control, { value: "" });
    change(control, { value: "abc" });

    expect(onCommit.mock.calls).toEqual([[3.1], [null]]);
  });

  it("numberControl can ask for whole numbers", () => {
    const onCommit = vi.fn();
    const control = numberControl("visibleEntries", "Entries", 6, onCommit, {
      integer: true,
    });

    change(control, { value: "7.6" });

    expect(onCommit).toHaveBeenCalledWith(8);
  });

  it("selectControl lists the choices, shows the value and reports the one chosen", () => {
    const onCommit = vi.fn();
    const control = selectControl(
      "align",
      "Align",
      "left",
      [
        ["left", "Left"],
        ["center", "Centre"],
      ],
      onCommit,
    );

    change(control, { value: "center" });

    expect(
      [...control.querySelectorAll("option")].map((o) => o.textContent),
    ).toEqual(["Left", "Centre"]);
    expect(onCommit).toHaveBeenCalledWith("center");
  });

  it("switchControl reports on and off", () => {
    const onCommit = vi.fn();
    const control = switchControl("uppercase", "Capitals", false, onCommit);

    change(control, { checked: true });

    expect(onCommit).toHaveBeenCalledWith(true);
  });

  it("colourControl gives back #rrggbb for an opaque colour and #rrggbbaa when its opacity is set", () => {
    const onCommit = vi.fn();
    const control = colourControl("color", "Colour", "#ff5c38", onCommit);
    const picker = control.querySelector("wuik-color-picker") as HTMLElement;
    const slider = control.querySelector("wuik-slider") as HTMLElement;

    change(picker, { value: "#00ff00" });
    change(slider, { value: 0.5 });

    expect(onCommit.mock.calls).toEqual([["#00ff00"], ["#00ff0080"]]);
  });

  it("opacityControl reports a share from 0 to 1, and null (opaque, unset) at 1", () => {
    const onCommit = vi.fn();
    const control = opacityControl("opacity", "Opacity", null, onCommit);

    change(control, { value: 0.4 });
    change(control, { value: 1 });

    expect(onCommit.mock.calls).toEqual([[0.4], [null]]);
  });

  it("listControl reports the ids written, comma-separated, trimmed, empty ones dropped", () => {
    const onCommit = vi.fn();
    const control = listControl("order", "Order", ["a", "b"], onCommit);

    change(control, { value: " a, ,c " });

    expect(onCommit).toHaveBeenCalledWith(["a", "c"]);
  });

  it("fileControl offers the files of its kind with the current one chosen, and reports the choice", () => {
    const onChoose = vi.fn();
    const control = fileControl(
      "image",
      "Image",
      "image",
      "images/a.png",
      {
        "images/a.png": new Uint8Array(),
        "images/b.png": new Uint8Array(),
        "x.ttf": new Uint8Array(),
      },
      onChoose,
      () => undefined,
    );
    const select = control.querySelector("wuik-select") as HTMLElement;

    change(select, { value: "images/b.png" });

    expect([...control.querySelectorAll("option")].map((o) => o.value)).toEqual(
      ["images/a.png", "images/b.png"],
    );
    expect(onChoose).toHaveBeenCalledWith("images/b.png");
  });

  it("fileControl hands a file chosen on the computer to the caller, and keeps a value that is not in the folder", () => {
    const onAdd = vi.fn();
    const control = fileControl(
      "image",
      "Image",
      "image",
      "images/missing.png",
      {},
      () => undefined,
      onAdd,
    );
    const button = control.querySelector("wuik-file-button") as HTMLElement;
    const file = new File(["x"], "mine.png");

    button.dispatchEvent(
      new CustomEvent("wuik-files-selected", {
        detail: { files: [file], rejected: [] },
        bubbles: true,
      }),
    );

    expect(onAdd).toHaveBeenCalledWith(file);
    expect([...control.querySelectorAll("option")].map((o) => o.value)).toEqual(
      ["images/missing.png"],
    );
  });

  it("fileControl shows a file's name without its folder, and the folder where two files share a name", () => {
    const control = fileControl(
      "sound",
      "Sound",
      "sound",
      "sounds/a.ogg",
      {
        "sounds/a.ogg": new Uint8Array(),
        "sounds/b.ogg": new Uint8Array(),
        "sounds/old/b.ogg": new Uint8Array(),
      },
      () => undefined,
      () => undefined,
    );

    expect(
      [...control.querySelectorAll("option")].map((o) => o.textContent),
    ).toEqual(["a.ogg", "sounds/b.ogg", "sounds/old/b.ogg"]);
  });

  it("pairControl reports both boxes as numbers, to a tenth, and an empty box as null when it may be", () => {
    const onCommit = vi.fn();
    const control = pairControl("size", "Size", [100, null], onCommit, {
      firstLabel: "Width",
      secondLabel: "Height",
      nullable: true,
    });

    change(control, { first: "120.04", second: "" });
    change(control, { first: "abc", second: "5" });

    expect(control.dataset.field).toBe("size");
    expect(control.getAttribute("label")).toBe("Size");
    expect(onCommit.mock.calls).toEqual([[120, null]]);
  });

  it("pairControl reads an empty box as zero when it may not be empty, and rounds whole numbers", () => {
    const onCommit = vi.fn();
    const control = pairControl("grid", "Grid", [10, 3], onCommit, {
      firstLabel: "Columns",
      secondLabel: "Rows",
      integer: true,
    });

    change(control, { first: "11.6", second: "" });

    expect(onCommit).toHaveBeenCalledWith(12, 0);
  });
});
