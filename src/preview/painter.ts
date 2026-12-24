// Paints a drawing of the library (rects, image regions, text runs) onto a canvas. All layout is
// the library's: this only executes the list, the way the game's renderer does. Images and fonts
// come from a store that has loaded them; one that is not loaded yet is left out of the picture.
import type { Color, DrawOp, Drawing } from "../wasm/types.ts";

const RECT = 0;
const IMAGE = 1;
const TEXT = 2;
const PORTRAIT = 3;

export interface PaintAssets {
  /** The loaded picture of a file of the pack (source 0) or of the default screenpack (source 1). */
  bitmap(source: number, path: string): ImageBitmap | undefined;
  /** The CSS font family the font of a pack was loaded under. */
  family(source: number, id: string): string;
}

/** The family a font is loaded under, the same for the painter and the store. */
export function familyOf(source: number, id: string): string {
  return `sp-${source}-${id}`;
}

export function cssColor(color: Color): string {
  const channel = (value: number): number => Math.round(value * 255);
  return `rgba(${channel(color.R)}, ${channel(color.G)}, ${channel(color.B)}, ${color.A})`;
}

function paintRect(ctx: CanvasRenderingContext2D, op: DrawOp): void {
  ctx.fillStyle = cssColor(op.Color);
  if (op.Radius > 0) {
    ctx.beginPath();
    ctx.roundRect(op.X, op.Y, op.W, op.H, op.Radius);
    ctx.fill();
    return;
  }
  ctx.fillRect(op.X, op.Y, op.W, op.H);
}

function paintImage(
  ctx: CanvasRenderingContext2D,
  op: DrawOp,
  assets: PaintAssets,
): void {
  const bitmap = assets.bitmap(op.Asset.Source, op.Asset.Path);
  if (bitmap === undefined || op.W <= 0 || op.H <= 0) {
    return;
  }
  ctx.globalAlpha = op.Color.A;
  const tiled =
    op.U1 - op.U0 > 1 || op.V1 - op.V0 > 1 || op.U0 < 0 || op.V0 < 0;
  if (tiled) {
    // The texture coordinates run past the image: it repeats. One cell is the box over the span.
    const cellW = op.W / (op.U1 - op.U0);
    const cellH = op.H / (op.V1 - op.V0);
    const pattern = ctx.createPattern(bitmap, "repeat");
    if (pattern !== null) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(op.X, op.Y, op.W, op.H);
      ctx.clip();
      ctx.translate(op.X - op.U0 * cellW, op.Y - op.V0 * cellH);
      ctx.scale(cellW / bitmap.width, cellH / bitmap.height);
      ctx.fillStyle = pattern;
      ctx.fillRect(
        op.U0 * bitmap.width,
        op.V0 * bitmap.height,
        (op.U1 - op.U0) * bitmap.width,
        (op.V1 - op.V0) * bitmap.height,
      );
      ctx.restore();
    }
  } else {
    ctx.drawImage(
      bitmap,
      op.U0 * bitmap.width,
      op.V0 * bitmap.height,
      (op.U1 - op.U0) * bitmap.width,
      (op.V1 - op.V0) * bitmap.height,
      op.X,
      op.Y,
      op.W,
      op.H,
    );
  }
  ctx.globalAlpha = 1;
}

function paintText(
  ctx: CanvasRenderingContext2D,
  op: DrawOp,
  drawing: Drawing,
  assets: PaintAssets,
): void {
  ctx.font = `${op.Px}px "${assets.family(op.Font.Source, op.Font.ID)}"`;
  ctx.fillStyle = cssColor(op.Color);
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  for (const glyph of drawing.glyphs.slice(op.First, op.First + op.N)) {
    ctx.fillText(String.fromCodePoint(glyph.R), op.X + glyph.X, op.Y);
  }
}

// A portrait is a character's picture and a screenpack has no character: a quiet panel stands in.
function paintPortrait(ctx: CanvasRenderingContext2D, op: DrawOp): void {
  ctx.beginPath();
  ctx.roundRect(op.X, op.Y, op.W, op.H, Math.min(op.W, op.H) / 12);
  ctx.fillStyle = "rgba(255, 255, 255, 0.12)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
  ctx.lineWidth = 1;
  ctx.stroke();
}

/** Paints every op of the drawing, in order, later on top. */
export function paintDrawing(
  ctx: CanvasRenderingContext2D,
  drawing: Drawing,
  assets: PaintAssets,
): void {
  for (const op of drawing.ops) {
    switch (op.Kind) {
      case RECT:
        paintRect(ctx, op);
        break;
      case IMAGE:
        paintImage(ctx, op, assets);
        break;
      case TEXT:
        paintText(ctx, op, drawing, assets);
        break;
      case PORTRAIT:
        paintPortrait(ctx, op);
        break;
    }
  }
}
