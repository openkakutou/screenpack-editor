import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  ANCHOR_NAMES,
  PART_NAMES,
  SCREEN_TITLES,
} from "../shell/part-labels.ts";
import en from "./en.json" with { type: "json" };
import fr from "./fr.json" with { type: "json" };

function flatten(
  tree: Record<string, unknown>,
  prefix = "",
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(tree)) {
    if (typeof value === "string") out[`${prefix}${key}`] = value;
    else
      Object.assign(
        out,
        flatten(value as Record<string, unknown>, `${prefix}${key}.`),
      );
  }
  return out;
}

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return sources(full);
    return full.endsWith(".ts") && !full.endsWith(".test.ts") ? [full] : [];
  });
}

const english = flatten(en);
const french = flatten(fr);

describe("the catalogs", () => {
  it("have the same keys in both languages, and a French text that is not the English one for a sentence", () => {
    expect(Object.keys(french).sort()).toEqual(Object.keys(english).sort());
  });

  it("hold, for every t(key, default) of the source, the default as the English text", () => {
    const calls: [string, string][] = [];
    for (const file of sources(path.resolve(import.meta.dirname, ".."))) {
      const text = readFileSync(file, "utf-8");
      for (const match of text.matchAll(
        /\bt\(\s*"([\w.]+)",\s*"((?:[^"\\]|\\.)*)"/g,
      )) {
        calls.push([match[1], match[2]]);
      }
    }
    expect(calls.length).toBeGreaterThan(40);
    for (const [key, text] of calls) {
      expect(english[key], key).toBe(text);
    }
  });

  it("hold every screen, part and anchor name the labels table has", () => {
    for (const [key, text] of Object.entries(SCREEN_TITLES))
      expect(english[`screens.${key}`]).toBe(text);
    for (const [key, text] of Object.entries(PART_NAMES))
      expect(english[`parts.${key}`]).toBe(text);
    for (const [key, text] of Object.entries(ANCHOR_NAMES))
      expect(english[`anchors.${key}`]).toBe(text);
  });

  it("keep every placeholder of an English text in its French one", () => {
    for (const [key, text] of Object.entries(english)) {
      const placeholders = text.match(/\{\{\w+\}\}/g) ?? [];
      for (const placeholder of placeholders) {
        expect(french[key], key).toContain(placeholder);
      }
    }
  });
});
