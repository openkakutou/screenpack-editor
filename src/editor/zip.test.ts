import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { zipOf } from "./zip.ts";

describe("zipOf", () => {
  it("holds each file under its path, readable by another program", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "zip-"));
    try {
      const picture = Uint8Array.from({ length: 1000 }, (_, i) => i % 251);
      const archive = path.join(dir, "a.zip");
      writeFileSync(
        archive,
        zipOf({
          "screenpack.json": new TextEncoder().encode('{"name": "Été"}'),
          "images/é.png": picture,
          "empty.txt": new Uint8Array(),
        }),
      );

      execFileSync("python3", ["-I", "-m", "zipfile", "-e", archive, dir]);

      expect(readFileSync(path.join(dir, "screenpack.json"), "utf-8")).toBe(
        '{"name": "Été"}',
      );
      expect([...readFileSync(path.join(dir, "images", "é.png"))]).toEqual([
        ...picture,
      ]);
      expect(readFileSync(path.join(dir, "empty.txt"))).toHaveLength(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
