// Where a problem the library reports is in the editor: the screen, the part and the field a form
// shows for it, or the style or sound it is about. A problem is given as a file and a JSON Pointer.
import { findPart } from "../model/parts.ts";
import { type Model, SCREEN_NAMES, type ScreenName } from "../wasm/types.ts";
import type { Problem } from "../wasm/types.ts";

export type ProblemTarget =
  | { tab: "fields"; screen: ScreenName; partId: string | null; field: string }
  | { tab: "styles"; screen?: ScreenName; styleKey: string; field: string }
  | { tab: "sounds"; field: string };

// The forms name some fields differently from the file: the grid's columns and rows are one pair.
const FORM_FIELD: Record<string, string> = {
  columns: "gridShape",
  rows: "gridShape",
};

function segments(pointer: string): string[] {
  return pointer
    .split("/")
    .slice(1)
    .map((s) => s.replace(/~1/g, "/").replace(/~0/g, "~"));
}

function screenOf(file: string): ScreenName | null {
  const match = /^screens\/([A-Za-z]+)\.json$/.exec(file);
  const name = match?.[1];
  return SCREEN_NAMES.find((candidate) => candidate === name) ?? null;
}

function styleTarget(
  rest: string[],
  screen: ScreenName | null,
): ProblemTarget | null {
  // rest: ["textStyles", id, field, ...]
  if (rest.length < 3) return null;
  const key = `${screen === null ? "root" : "screen"}:${rest[1]}`;
  const field = rest.slice(2).join(".");
  if (screen === null) return { tab: "styles", styleKey: key, field };
  return { tab: "styles", screen, styleKey: key, field };
}

export function locateProblem(
  problem: Problem,
  model: Model,
): ProblemTarget | null {
  const path = segments(problem.path);
  if (problem.file === "screenpack.json") {
    if (path[0] === "textStyles") return styleTarget(path, null);
    if (path[0] === "sounds" && path[1] !== undefined)
      return { tab: "sounds", field: `sound.${path[1]}` };
    if (path[0] === "music" && path[1] !== undefined)
      return { tab: "sounds", field: `music.${path[1]}` };
    return null;
  }
  const screen = screenOf(problem.file);
  if (screen === null || path.length < 2) {
    return null;
  }
  if (path[0] === "textStyles") return styleTarget(path, screen);
  // The part is the longest prefix of the pointer that is an object of the screen, the field what follows it.
  for (let end = path.length - 1; end >= 1; end -= 1) {
    const id = [screen, ...path.slice(0, end)].join("/");
    const node = findPart(model, id);
    if (node === undefined) continue;
    const rest = path.slice(end);
    const drawn =
      typeof node.anchor === "string" ||
      typeof node.style === "string" ||
      typeof node.type === "string" ||
      "order" in node;
    if (drawn && path[0] !== "demo" && path[0] !== "transition") {
      return {
        tab: "fields",
        screen,
        partId: id,
        field: formField(node, rest),
      };
    }
    break;
  }
  return { tab: "fields", screen, partId: null, field: path.join(".") };
}

// The key of the form's field for a pointer's rest: a list's index is not a field; the grid's spacing is its cell gap.
function formField(node: Record<string, unknown>, rest: string[]): string {
  if (rest[0] === "spacing" && typeof node.columns === "number") {
    return "cellGap";
  }
  const named = FORM_FIELD[rest[0]];
  if (named !== undefined) {
    return named;
  }
  return rest.filter((step) => !/^\d+$/.test(step)).join(".");
}
