import { describe, expect, it } from "vitest";
import type { GatheredFile } from "./folder-entries.ts";
import {
  findScreenpackRoot,
  readScreenpackFiles,
} from "./screenpack-folder.ts";

function gathered(...paths: string[]): GatheredFile[] {
  return paths.map((relativePath) => ({
    relativePath,
    file: new File([relativePath], relativePath.split("/").pop() ?? ""),
  }));
}

describe("findScreenpackRoot", () => {
  it("is the folder that holds screenpack.json, whatever the folder picked was", () => {
    const files = gathered(
      "mine/screenpack.json",
      "mine/screens/title.json",
      "mine/images/a.png",
    );

    expect(findScreenpackRoot(files)).toEqual({
      status: "found",
      root: "mine/",
    });
  });

  it("is the empty prefix when the files are already relative to the screenpack", () => {
    expect(
      findScreenpackRoot(gathered("screenpack.json", "screens/title.json")),
    ).toEqual({
      status: "found",
      root: "",
    });
  });

  it("takes the one nearest the top when a folder holds a screenpack among others' files", () => {
    const files = gathered(
      "packs/a/screenpack.json",
      "packs/a/backup/screenpack.json",
    );

    expect(findScreenpackRoot(files)).toEqual({
      status: "found",
      root: "packs/a/",
    });
  });

  it("asks for a choice when several screenpacks share the nearest level", () => {
    const files = gathered(
      "packs/a/screenpack.json",
      "packs/b/screenpack.json",
    );

    expect(findScreenpackRoot(files)).toEqual({
      status: "several",
      roots: ["packs/a/", "packs/b/"],
    });
  });

  it("says so when there is no screenpack.json, or no file at all", () => {
    expect(findScreenpackRoot(gathered("mine/readme.txt"))).toEqual({
      status: "none",
    });
    expect(findScreenpackRoot([])).toEqual({ status: "empty" });
  });
});

describe("readScreenpackFiles", () => {
  it("reads the files under the root by their path inside the screenpack, and leaves the others", async () => {
    const files = gathered(
      "mine/screenpack.json",
      "mine/screens/title.json",
      "other/x.txt",
    );

    const read = await readScreenpackFiles(files, "mine/");

    expect(Object.keys(read).sort()).toEqual([
      "screenpack.json",
      "screens/title.json",
    ]);
    expect(new TextDecoder().decode(read["screenpack.json"])).toBe(
      "mine/screenpack.json",
    );
  });

  it("leaves out the files a system adds", async () => {
    const files = gathered("screenpack.json", ".DS_Store", "images/Thumbs.db");

    const read = await readScreenpackFiles(files, "");

    expect(Object.keys(read)).toEqual(["screenpack.json"]);
  });
});
