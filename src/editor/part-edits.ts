// What the picture changes in the model, as steps of the shared history: moving a part (its
// offset), resizing it (its size). A drag edits the model live while it lasts, so the picture
// follows the pointer; when it ends, `commit*` records it as one step, whose `do` puts the end
// value, and whose `undo` puts back the start.
import type { CommandStack } from "@openkakutou/web-ui-kit";
import { type Path, removeAt, setAt } from "../model/edit-path.ts";
import {
  type Size,
  findPart,
  moveOffset,
  setOffset,
  setSize,
} from "../model/parts.ts";
import type { Model } from "../wasm/types.ts";

const NUDGES: Record<string, { dx: number; dy: number }> = {
  ArrowLeft: { dx: -1, dy: 0 },
  ArrowRight: { dx: 1, dy: 0 },
  ArrowUp: { dx: 0, dy: -1 },
  ArrowDown: { dx: 0, dy: 1 },
};

/** What an arrow key moves by: one unit, ten with Shift; `null` for any other key. */
export function nudgeOfKey(
  key: string,
  shift: boolean,
): { dx: number; dy: number } | null {
  const base = NUDGES[key];
  if (base === undefined) return null;
  const step = shift ? 10 : 1;
  return { dx: base.dx * step, dy: base.dy * step };
}

type Offset = [number, number];

/** Records a finished drag as one step. A drag that came back to its start leaves no step. */
export function commitMove(
  stack: CommandStack,
  model: Model,
  id: string,
  from: Offset,
  to: Offset,
  changed: () => void,
): void {
  if (from[0] === to[0] && from[1] === to[1]) {
    return;
  }
  stack.push({
    do: () => {
      setOffset(findPart(model, id), to);
      changed();
    },
    undo: () => {
      setOffset(findPart(model, id), from);
      changed();
    },
  });
}

/** Records a finished resize as one step. */
export function commitResize(
  stack: CommandStack,
  model: Model,
  id: string,
  from: Size,
  to: Size,
  changed: () => void,
): void {
  if (from[0] === to[0] && from[1] === to[1]) {
    return;
  }
  stack.push({
    do: () => {
      setSize(findPart(model, id), to);
      changed();
    },
    undo: () => {
      setSize(findPart(model, id), from);
      changed();
    },
  });
}

/**
 * Moves a part by an arrow key. Key presses of the same part that follow each other closely join
 * into one history step (the stack's coalescing), so holding a key is one undo.
 */
export function nudgePart(
  stack: CommandStack,
  model: Model,
  id: string,
  dx: number,
  dy: number,
  changed: () => void,
): void {
  const part = findPart(model, id);
  if (part === undefined || !Array.isArray(part.offset)) {
    return;
  }
  const original = [...(part.offset as Offset)] as Offset;
  stack.push({
    coalesceKey: `nudge:${id}`,
    do: () => {
      const target = findPart(model, id);
      if (target === undefined) return;
      setOffset(target, original);
      moveOffset(target, dx, dy);
      changed();
    },
    undo: () => {
      setOffset(findPart(model, id), original);
      changed();
    },
  });
}

/**
 * Sets one field of a part (its anchor, its text, its offset typed in a box) as a step. The edits of
 * one field that follow each other closely join into one step.
 */
export function commitValue(
  stack: CommandStack,
  model: Model,
  id: string,
  key: string,
  from: unknown,
  to: unknown,
  changed: () => void,
): void {
  if (JSON.stringify(from) === JSON.stringify(to)) {
    return;
  }
  const put = (value: unknown): void => {
    const part = findPart(model, id);
    if (part !== undefined) {
      part[key] = value;
    }
    changed();
  };
  stack.push({
    coalesceKey: `field:${id}:${key}`,
    do: () => put(to),
    undo: () => put(from),
  });
}

/**
 * Sets a value of the model by its path (a text style's size, a sound's file) as a step; `undefined`
 * removes the key. `from` is what was there, `undefined` when nothing was. The edits of one value
 * that follow each other closely join into one step.
 */
export function commitAt(
  stack: CommandStack,
  model: Model,
  path: Path,
  from: unknown,
  to: unknown,
  changed: () => void,
): void {
  if (JSON.stringify(from) === JSON.stringify(to)) {
    return;
  }
  const put = (value: unknown): void => {
    if (value === undefined) {
      removeAt(model, path);
    } else {
      setAt(model, path, value);
    }
    changed();
  };
  stack.push({
    coalesceKey: `at:${path.join("/")}`,
    do: () => put(to),
    undo: () => put(from),
  });
}
