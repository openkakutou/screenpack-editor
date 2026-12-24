import { describe, expect, it } from "vitest";
import type { Model } from "../wasm/types.ts";
import { locateProblem } from "./problem-target.ts";

const model: Model = {
  name: "x",
  fonts: {},
  screens: {
    title: {
      background: [{ type: "image" }, { type: "rect", color: "#fff" }],
      logo: { anchor: "top", offset: [0, 1] },
      menu: { anchor: "center", spacing: 6 },
      demo: { enabled: true },
      transition: { in: { kind: "fade" } },
      textStyles: { local: { size: 2 } },
    },
    characterSelect: { name: { p1: { anchor: "left" } } },
  },
};

const problem = (file: string, path: string) => ({
  file,
  path,
  reason: "bad",
  line: 3,
});

describe("locateProblem", () => {
  it("finds the part and the field a screen file's problem is about", () => {
    expect(
      locateProblem(problem("screens/title.json", "/menu/anchor"), model),
    ).toEqual({
      tab: "fields",
      screen: "title",
      partId: "title/menu",
      field: "anchor",
    });
  });

  it("names the fields the way the form does: offset is the box across, size the width", () => {
    expect(
      locateProblem(problem("screens/title.json", "/logo/offset"), model),
    ).toMatchObject({ field: "offset" });
    expect(
      locateProblem(problem("screens/title.json", "/logo/size"), model),
    ).toMatchObject({ field: "size" });
  });

  it("names the grid's pair and its gap, and drops a list's index from the field", () => {
    const m: Model = {
      name: "x",
      fonts: {},
      screens: {
        characterSelect: {
          grid: { anchor: "bottom", columns: 10, rows: 3, spacing: [1, 1] },
        },
        title: { logo: { anchor: "top", offset: [0, 1] } },
      },
    };

    expect(
      locateProblem(problem("screens/characterSelect.json", "/grid/rows"), m),
    ).toMatchObject({ field: "gridShape" });
    expect(
      locateProblem(
        problem("screens/characterSelect.json", "/grid/spacing/0"),
        m,
      ),
    ).toMatchObject({ field: "cellGap" });
    expect(
      locateProblem(problem("screens/title.json", "/logo/offset/1"), m),
    ).toMatchObject({ field: "offset" });
  });

  it("goes into a list by index, and into the parts of a side", () => {
    expect(
      locateProblem(
        problem("screens/title.json", "/background/1/color"),
        model,
      ),
    ).toMatchObject({ partId: "title/background/1", field: "color" });
    expect(
      locateProblem(
        problem("screens/characterSelect.json", "/name/p1/anchor"),
        model,
      ),
    ).toMatchObject({ partId: "characterSelect/name/p1", field: "anchor" });
  });

  it("opens the screen's own settings for what is not a part drawn on the picture", () => {
    expect(
      locateProblem(problem("screens/title.json", "/demo/idleMs"), model),
    ).toEqual({
      tab: "fields",
      screen: "title",
      partId: null,
      field: "demo.idleMs",
    });
    expect(
      locateProblem(problem("screens/title.json", "/transition/in/ms"), model),
    ).toMatchObject({ partId: null, field: "transition.in.ms" });
  });

  it("opens the text styles tab, on the style, for a style's problem in the root file or a screen's", () => {
    expect(
      locateProblem(
        problem("screenpack.json", "/textStyles/heading/size"),
        model,
      ),
    ).toEqual({ tab: "styles", styleKey: "root:heading", field: "size" });
    expect(
      locateProblem(
        problem("screens/title.json", "/textStyles/local/size"),
        model,
      ),
    ).toEqual({
      tab: "styles",
      screen: "title",
      styleKey: "screen:local",
      field: "size",
    });
    expect(
      locateProblem(
        problem("screenpack.json", "/textStyles/heading/outline/width"),
        model,
      ),
    ).toMatchObject({ field: "outline.width" });
  });

  it("opens the sounds tab on the sound or the music", () => {
    expect(
      locateProblem(problem("screenpack.json", "/sounds/move"), model),
    ).toEqual({ tab: "sounds", field: "sound.move" });
    expect(
      locateProblem(problem("screenpack.json", "/music/file"), model),
    ).toEqual({ tab: "sounds", field: "music.file" });
  });

  it("says there is no field to open for a problem of the file as a whole, a sheet file or a root field", () => {
    expect(locateProblem(problem("screens/title.json", ""), model)).toBeNull();
    expect(
      locateProblem(problem("images/cursor.json", "/frames/a"), model),
    ).toBeNull();
    expect(
      locateProblem(problem("screenpack.json", "/name"), model),
    ).toBeNull();
    expect(
      locateProblem(problem("screens/credits.json", "/logo/anchor"), model),
    ).toBeNull();
  });
});
