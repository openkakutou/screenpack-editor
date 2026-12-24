// What the pointer and the keyboard mean on the picture, apart from the page: which part is under
// a point, which part Tab goes to, how many units a movement of pixels is.
import type { DrawPart } from "../wasm/types.ts";

function area(part: DrawPart): number {
  return part.w * part.h;
}

function contains(part: DrawPart, x: number, y: number): boolean {
  return (
    x >= part.x && x <= part.x + part.w && y >= part.y && y <= part.y + part.h
  );
}

/**
 * The part a click at (x, y) means: of those covering the point, the one drawn last (on top); but
 * when a part drawn earlier is much smaller than that one, it is the small one, which a big part
 * on top of it would otherwise hide for good.
 */
export function hitTest(
  parts: readonly DrawPart[],
  x: number,
  y: number,
): DrawPart | undefined {
  const covering = parts.filter((part) => contains(part, x, y));
  const onTop = covering[covering.length - 1];
  if (onTop === undefined) {
    return undefined;
  }
  const hidden = covering.filter(
    (part) => part !== onTop && area(part) * 4 < area(onTop),
  );
  if (hidden.length === 0) {
    return onTop;
  }
  return hidden.reduce((smallest, part) =>
    area(part) < area(smallest) ? part : smallest,
  );
}

/** The part Tab (or Shift+Tab) goes to; `null` past either end, which hands the keyboard on. */
export function nextPart(
  ids: readonly string[],
  current: string | null,
  backwards: boolean,
): string | null {
  if (ids.length === 0) {
    return null;
  }
  const index = current === null ? -1 : ids.indexOf(current);
  if (index < 0) {
    return backwards ? ids[ids.length - 1] : ids[0];
  }
  const target = backwards ? index - 1 : index + 1;
  return ids[target] ?? null;
}

/** Units of the screenpack format (a hundredth of the screen's height) in a distance in pixels. */
export function pixelsToUnits(pixels: number, heightPx: number): number {
  return (pixels * 100) / heightPx;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The handle that resizes a part: a square of `size` pixels centred on its bottom-right corner. */
export function cornerHandle(part: DrawPart, size: number): Box {
  return {
    x: part.x + part.w - size / 2,
    y: part.y + part.h - size / 2,
    w: size,
    h: size,
  };
}
