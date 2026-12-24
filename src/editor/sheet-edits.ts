// What changes in the model when a sprite sheet's frames and animations are edited: each operation says
// the values to set (`undefined` removes a key), so one step of the history does it and undoes it. A frame
// or an animation that is renamed is renamed where it is used: in the sheet's animations and in every
// element that shows it.
import { type Path, asObject, getAt } from "../model/edit-path.ts";
import type { Model } from "../wasm/types.ts";

export type Change = readonly [Path, unknown];
export type Outcome =
  | { ok: true; changes: Change[] }
  | { ok: false; reason: "empty" | "taken" | "unknown" | "used" | "outside" };

const NAME = /^[A-Za-z0-9][A-Za-z0-9 _.-]*$/;

/** The elements of the model that show the sheet: where they are (a path of keys) and what they are. */
export function sheetUsers(
  model: Model,
  sheetPath: string,
): { path: string[]; node: Record<string, unknown> }[] {
  const found: { path: string[]; node: Record<string, unknown> }[] = [];
  const walk = (value: unknown, path: string[]): void => {
    if (Array.isArray(value)) {
      value.forEach((item, i) => walk(item, [...path, String(i)]));
      return;
    }
    const node = asObject(value);
    if (node === undefined) return;
    if (node.sheet === sheetPath) found.push({ path, node });
    for (const [key, child] of Object.entries(node))
      walk(child, [...path, key]);
  };
  walk(model.screens, ["screens"]);
  return found;
}

function sheetOf(
  model: Model,
  sheetPath: string,
): {
  frames: Record<string, number[]>;
  animations: Record<
    string,
    { frames?: { frame: string; ms: number }[] | null; loop?: boolean | null }
  >;
} {
  const sheet = asObject(getAt(model, ["sheets", sheetPath])) ?? {};
  return {
    frames: asObject<Record<string, number[]>>(sheet.frames) ?? {},
    animations:
      asObject<
        Record<
          string,
          {
            frames?: { frame: string; ms: number }[] | null;
            loop?: boolean | null;
          }
        >
      >(sheet.animations) ?? {},
  };
}

function checkName(name: string): "empty" | null {
  return NAME.test(name.trim()) ? null : "empty";
}

/** Cuts a new frame out of the sheet's picture: a name and a rectangle (x, y, width, height) in pixels. */
export function cutFrame(
  model: Model,
  sheetPath: string,
  name: string,
  rect: readonly [number, number, number, number],
  picture?: { width: number; height: number },
): Outcome {
  const clean = name.trim();
  if (checkName(clean) !== null) return { ok: false, reason: "empty" };
  if (clean in sheetOf(model, sheetPath).frames)
    return { ok: false, reason: "taken" };
  const [x, y, w, h] = rect;
  const outside =
    w < 1 ||
    h < 1 ||
    x < 0 ||
    y < 0 ||
    (picture !== undefined &&
      (x + w > picture.width || y + h > picture.height));
  if (outside) return { ok: false, reason: "outside" };
  return {
    ok: true,
    changes: [
      [
        ["sheets", sheetPath, "frames", clean],
        [x, y, w, h],
      ],
    ],
  };
}

/** Moves or resizes a frame's rectangle. */
export function setFrameRect(
  model: Model,
  sheetPath: string,
  name: string,
  rect: readonly [number, number, number, number],
  picture?: { width: number; height: number },
): Outcome {
  if (!(name in sheetOf(model, sheetPath).frames))
    return { ok: false, reason: "unknown" };
  const [x, y, w, h] = rect;
  if (
    w < 1 ||
    h < 1 ||
    x < 0 ||
    y < 0 ||
    (picture !== undefined && (x + w > picture.width || y + h > picture.height))
  )
    return { ok: false, reason: "outside" };
  return {
    ok: true,
    changes: [
      [
        ["sheets", sheetPath, "frames", name],
        [x, y, w, h],
      ],
    ],
  };
}

export function renameFrame(
  model: Model,
  sheetPath: string,
  from: string,
  to: string,
): Outcome {
  const next = to.trim();
  const sheet = sheetOf(model, sheetPath);
  if (!(from in sheet.frames)) return { ok: false, reason: "unknown" };
  if (checkName(next) !== null) return { ok: false, reason: "empty" };
  if (next === from) return { ok: true, changes: [] };
  if (next in sheet.frames) return { ok: false, reason: "taken" };
  const changes: Change[] = [
    [["sheets", sheetPath, "frames", next], sheet.frames[from]],
    [["sheets", sheetPath, "frames", from], undefined],
  ];
  for (const [animation, value] of Object.entries(sheet.animations)) {
    (value.frames ?? []).forEach((entry, i) => {
      if (entry.frame === from)
        changes.push([
          [
            "sheets",
            sheetPath,
            "animations",
            animation,
            "frames",
            String(i),
            "frame",
          ],
          next,
        ]);
    });
  }
  for (const user of sheetUsers(model, sheetPath)) {
    if (user.node.frame === from) changes.push([[...user.path, "frame"], next]);
  }
  return { ok: true, changes };
}

/** Takes a frame away, unless an animation or an element still shows it. */
export function deleteFrame(
  model: Model,
  sheetPath: string,
  name: string,
): Outcome {
  const sheet = sheetOf(model, sheetPath);
  if (!(name in sheet.frames)) return { ok: false, reason: "unknown" };
  const inAnimation = Object.values(sheet.animations).some((a) =>
    (a.frames ?? []).some((f) => f.frame === name),
  );
  const inElement = sheetUsers(model, sheetPath).some(
    (u) => u.node.frame === name,
  );
  if (inAnimation || inElement) return { ok: false, reason: "used" };
  return {
    ok: true,
    changes: [[["sheets", sheetPath, "frames", name], undefined]],
  };
}

/** Makes an animation of frames of the sheet, each shown for `ms`. */
export function addAnimation(
  model: Model,
  sheetPath: string,
  name: string,
  frames: readonly string[],
  ms: number,
): Outcome {
  const clean = name.trim();
  const sheet = sheetOf(model, sheetPath);
  if (checkName(clean) !== null || frames.length === 0)
    return { ok: false, reason: "empty" };
  if (clean in sheet.animations) return { ok: false, reason: "taken" };
  if (frames.some((frame) => !(frame in sheet.frames)))
    return { ok: false, reason: "unknown" };
  return {
    ok: true,
    changes: [
      [
        ["sheets", sheetPath, "animations", clean],
        { frames: frames.map((frame) => ({ frame, ms })), loop: null },
      ],
    ],
  };
}

/** Sets an animation's frames (kept at their time when they are the same frame at the same place) and the time of the new ones. */
export function setAnimationFrames(
  model: Model,
  sheetPath: string,
  name: string,
  frames: readonly string[],
  ms: number,
): Outcome {
  const sheet = sheetOf(model, sheetPath);
  const current = sheet.animations[name];
  if (current === undefined) return { ok: false, reason: "unknown" };
  if (frames.length === 0) return { ok: false, reason: "empty" };
  if (frames.some((frame) => !(frame in sheet.frames)))
    return { ok: false, reason: "unknown" };
  const kept = current.frames ?? [];
  const next = frames.map((frame, i) => ({
    frame,
    ms: kept[i]?.frame === frame ? kept[i].ms : ms,
  }));
  return {
    ok: true,
    changes: [[["sheets", sheetPath, "animations", name, "frames"], next]],
  };
}

/** Sets the time of every frame of an animation. */
export function setAnimationTime(
  model: Model,
  sheetPath: string,
  name: string,
  ms: number,
): Outcome {
  const current = sheetOf(model, sheetPath).animations[name];
  if (current === undefined) return { ok: false, reason: "unknown" };
  const frames = (current.frames ?? []).map((entry) => ({
    frame: entry.frame,
    ms,
  }));
  return {
    ok: true,
    changes: [[["sheets", sheetPath, "animations", name, "frames"], frames]],
  };
}

export function setAnimationLoop(
  model: Model,
  sheetPath: string,
  name: string,
  loop: boolean,
): Outcome {
  if (!(name in sheetOf(model, sheetPath).animations))
    return { ok: false, reason: "unknown" };
  return {
    ok: true,
    changes: [
      [["sheets", sheetPath, "animations", name, "loop"], loop ? null : false],
    ],
  };
}

export function deleteAnimation(
  model: Model,
  sheetPath: string,
  name: string,
): Outcome {
  if (!(name in sheetOf(model, sheetPath).animations))
    return { ok: false, reason: "unknown" };
  if (sheetUsers(model, sheetPath).some((u) => u.node.animation === name))
    return { ok: false, reason: "used" };
  return {
    ok: true,
    changes: [[["sheets", sheetPath, "animations", name], undefined]],
  };
}
