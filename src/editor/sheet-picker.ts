// The frames and animations of a sprite sheet shown as thumbnails to choose from, instead of names
// in a list: each frame is its rectangle of the sheet's picture, each animation its first frame.
import { t } from "../i18n/i18n.ts";
import type { FileMap } from "../wasm/types.ts";

export interface Sheet {
  image: string;
  frames: Record<string, number[]>;
  animations: Record<
    string,
    { frames?: { frame: string; ms: number }[] | null }
  >;
}

export interface SheetPickerOptions {
  sheetPath: string;
  sheet: Sheet;
  files: FileMap;
  frame: string;
  animation: string;
  onFrame(id: string): void;
  onAnimation(id: string): void;
  /** Decodes the sheet's picture; the browser's by default, injectable for testing. */
  decode?: (bytes: Uint8Array) => Promise<ImageBitmap>;
}

const THUMB = 44;

/** The path of the sheet's picture in the files: it is named relative to the sheet's own file. */
export function sheetImagePath(sheetPath: string, image: string): string {
  const slash = sheetPath.lastIndexOf("/");
  return slash < 0 ? image : `${sheetPath.slice(0, slash)}/${image}`;
}

function paint(
  canvas: HTMLCanvasElement,
  bitmap: ImageBitmap,
  region: number[],
): void {
  const ctx = canvas.getContext("2d");
  if (ctx === null || region.length < 4 || region[2] <= 0 || region[3] <= 0) {
    return;
  }
  const scale = Math.min(THUMB / region[2], THUMB / region[3]);
  const w = region[2] * scale;
  const h = region[3] * scale;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(
    bitmap,
    region[0],
    region[1],
    region[2],
    region[3],
    (THUMB - w) / 2,
    (THUMB - h) / 2,
    w,
    h,
  );
}

function item(
  label: string,
  selected: boolean,
  onChoose: () => void,
): { button: HTMLButtonElement; canvas: HTMLCanvasElement } {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "sheet-picker__item";
  button.setAttribute("aria-pressed", String(selected));
  const canvas = document.createElement("canvas");
  canvas.width = THUMB;
  canvas.height = THUMB;
  canvas.setAttribute("aria-hidden", "true");
  const name = document.createElement("span");
  name.textContent = label;
  button.append(canvas, name);
  button.addEventListener("click", onChoose);
  return { button, canvas };
}

function group(label: string): HTMLElement {
  const box = document.createElement("div");
  box.className = "sheet-picker__group";
  box.setAttribute("role", "group");
  box.setAttribute("aria-label", label);
  return box;
}

/** The picker: a "None" and a thumbnail for each frame, and for each animation. */
export function renderSheetPicker(options: SheetPickerOptions): HTMLElement {
  const root = document.createElement("div");
  root.className = "sheet-picker";
  root.dataset.field = "sheetFrame";
  const draws: { canvas: HTMLCanvasElement; region: number[] }[] = [];

  const frames = group(t("fields.frame", "Frame"));
  const noFrame = item(
    t("fields.nothing", "None"),
    options.frame === "" && options.animation === "",
    () => options.onFrame(""),
  );
  frames.appendChild(noFrame.button);
  for (const id of Object.keys(options.sheet.frames).sort()) {
    const entry = item(
      id,
      options.frame === id && options.animation === "",
      () => options.onFrame(id),
    );
    draws.push({ canvas: entry.canvas, region: options.sheet.frames[id] });
    frames.appendChild(entry.button);
  }
  root.appendChild(frames);

  const animationIds = Object.keys(options.sheet.animations).sort();
  if (animationIds.length > 0) {
    const animations = group(t("fields.animation", "Animation"));
    for (const id of animationIds) {
      const entry = item(id, options.animation === id, () =>
        options.onAnimation(id),
      );
      const first = options.sheet.animations[id].frames?.[0]?.frame;
      draws.push({
        canvas: entry.canvas,
        region:
          (first === undefined ? undefined : options.sheet.frames[first]) ?? [],
      });
      animations.appendChild(entry.button);
    }
    root.appendChild(animations);
  }

  const bytes =
    options.files[sheetImagePath(options.sheetPath, options.sheet.image)];
  if (bytes !== undefined) {
    const decode =
      options.decode ??
      (async (data: Uint8Array) =>
        createImageBitmap(new Blob([data as BlobPart])));
    void decode(bytes)
      .then((bitmap) => {
        for (const { canvas, region } of draws) paint(canvas, bitmap, region);
      })
      .catch(() => undefined);
  }
  return root;
}
