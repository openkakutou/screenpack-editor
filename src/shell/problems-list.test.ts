import { describe, expect, it } from "vitest";
import { problemText, renderProblems } from "./problems-list.ts";

describe("problemText", () => {
  it("names the file, the line, the place in the file and the reason", () => {
    expect(
      problemText({
        file: "screens/title.json",
        path: "/menu/anchor",
        reason: "not allowed",
        line: 12,
      }),
    ).toBe("screens/title.json:12: /menu/anchor: not allowed");
  });

  it("leaves out the line when the library has none, and the place when the whole file is at fault", () => {
    expect(
      problemText({
        file: "screenpack.json",
        path: "",
        reason: "missing file",
      }),
    ).toBe("screenpack.json: missing file");
  });
});

describe("renderProblems", () => {
  it("lists a dozen and says how many more there are", () => {
    const root = document.createElement("div");
    const problems = Array.from({ length: 15 }, (_, i) => ({
      file: `f${i}.json`,
      path: "",
      reason: "bad",
    }));

    renderProblems(root, problems);

    expect(root.querySelectorAll("li")).toHaveLength(12);
    expect(root.textContent).toContain("and 3 more");
  });

  it("is empty for no problem", () => {
    const root = document.createElement("div");
    root.textContent = "old";

    renderProblems(root, []);

    expect(root.childElementCount).toBe(0);
  });
});
