// The parts of a screen in the model: how a part's id (the library's "title/logo",
// "title/background/1", "characterSelect/name/p1") leads to its object in the model, and the two
// things the preview does to one: move its offset and resize it. The anchor is never touched: a
// part moved on the picture keeps the corner it hangs from, only its offset changes.
import type { Model } from "../wasm/types.ts";

export type PartNode = Record<string, unknown>;

/** Where a part's object is in the model: `screens`, its screen, then the rest of its id. */
export function partPath(id: string): string[] {
  return ["screens", ...id.split("/")];
}

/** The part's object in the model, `undefined` when the model does not hold it (a screen or a part taken from the default). */
export function findPart(model: Model, id: string): PartNode | undefined {
  let node: unknown = model;
  for (const step of partPath(id)) {
    if (typeof node !== "object" || node === null) {
      return undefined;
    }
    node = (node as Record<string, unknown>)[step];
  }
  if (typeof node !== "object" || node === null || Array.isArray(node)) {
    return undefined;
  }
  return node as PartNode;
}

/** Whether the part is placed by an anchor and an offset, as the parts that can be moved are. */
export function isPlaceable(part: PartNode | undefined): part is PartNode {
  return (
    part !== undefined &&
    typeof part.anchor === "string" &&
    Array.isArray(part.offset) &&
    part.offset.length === 2
  );
}

/** One decimal of a unit is as fine as a placement needs, and keeps the file free of long fractions. */
export function roundUnits(value: number): number {
  const rounded = Math.round(value * 10) / 10;
  return rounded === 0 ? 0 : rounded;
}

/** Moves the part's offset by the units given and returns the offset it had, for undo. */
export function moveOffset(
  part: PartNode | undefined,
  dx: number,
  dy: number,
): [number, number] | undefined {
  if (!isPlaceable(part)) {
    return undefined;
  }
  const offset = part.offset as [number, number];
  const before: [number, number] = [offset[0], offset[1]];
  part.offset = [roundUnits(before[0] + dx), roundUnits(before[1] + dy)];
  return before;
}

/** Puts the offset back to a value, as it was before a move. */
export function setOffset(
  part: PartNode | undefined,
  offset: [number, number],
): void {
  if (part !== undefined) {
    part.offset = [offset[0], offset[1]];
  }
}

export type Size = [number | null, number | null];

/** The part's size in units, a side `null` when it follows the other; `null` for a part with no size. */
export function sizeOf(part: PartNode | undefined): Size | null {
  if (
    part === undefined ||
    !Array.isArray(part.size) ||
    part.size.length !== 2
  ) {
    return null;
  }
  return [part.size[0] as number | null, part.size[1] as number | null];
}

export function setSize(part: PartNode | undefined, size: Size): void {
  if (part !== undefined) {
    part.size = [size[0], size[1]];
  }
}

const SIDE_FACTORS: Record<string, [number, number]> = {
  topLeft: [0, 0],
  top: [0.5, 0],
  topRight: [1, 0],
  left: [0, 0.5],
  center: [0.5, 0.5],
  right: [1, 0.5],
  bottomLeft: [0, 1],
  bottom: [0.5, 1],
  bottomRight: [1, 1],
};

/** How far along its width and height a part's pivot is: the pivot, or the anchor when there is none. */
function pivotFactors(part: PartNode): [number, number] {
  const name =
    typeof part.pivot === "string" && part.pivot !== ""
      ? part.pivot
      : part.anchor;
  return SIDE_FACTORS[String(name)] ?? [0.5, 0.5];
}

const MIN_SIDE = 1;

/**
 * Resizes by dragging the bottom-right corner by dx, dy units. A part grows around its pivot, so
 * the corner follows the pointer only if the size changes by the move over the share of the part
 * right of (below) the pivot. A side that is `null` stays `null`.
 */
export function resizeFromCorner(part: PartNode, dx: number, dy: number): void {
  const size = sizeOf(part);
  if (size === null) {
    return;
  }
  const [fx, fy] = pivotFactors(part);
  const grow = (
    side: number | null,
    delta: number,
    factor: number,
  ): number | null => {
    if (side === null || factor >= 1) {
      return side;
    }
    return roundUnits(Math.max(MIN_SIDE, side + delta / (1 - factor)));
  };
  setSize(part, [grow(size[0], dx, fx), grow(size[1], dy, fy)]);
}
