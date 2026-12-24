// The pictures and fonts a drawing needs, loaded from the files of the screenpack (source 0) and
// of the default screenpack (source 1) the first time a drawing asks for them. The browser's
// decoders are injected so the logic is testable without them.
import type { DrawOp, Drawing, FileMap } from "../wasm/types.ts";
import type { PaintAssets } from "./painter.ts";

const IMAGE = 1;
const TEXT = 2;

export interface AssetStoreOptions {
  /** The files of the screenpack being edited, read when needed (they change with a save). */
  own: () => FileMap;
  /** Its fonts by id: id to file path. */
  ownFonts: () => Record<string, string>;
  defaults: FileMap;
  defaultFonts: Record<string, string>;
  loadBitmap?: (bytes: Uint8Array) => Promise<ImageBitmap>;
  loadFont?: (family: string, bytes: Uint8Array) => Promise<void>;
}

async function browserBitmap(bytes: Uint8Array): Promise<ImageBitmap> {
  return createImageBitmap(new Blob([bytes as BlobPart]));
}

async function browserFont(family: string, bytes: Uint8Array): Promise<void> {
  const face = new FontFace(family, bytes.slice().buffer);
  await face.load();
  document.fonts.add(face);
}

let stores = 0;

export class AssetStore implements PaintAssets {
  readonly #options: AssetStoreOptions;
  readonly #id = ++stores;
  readonly #bitmaps = new Map<string, ImageBitmap>();
  readonly #failed = new Set<string>();
  readonly #fonts = new Set<string>();
  readonly #loadedFonts = new Set<string>();

  constructor(options: AssetStoreOptions) {
    this.#options = options;
  }

  bitmap(source: number, path: string): ImageBitmap | undefined {
    return this.#bitmaps.get(`${source}:${path}`);
  }

  family(source: number, id: string): string {
    return `sp${this.#id}-${source}-${id}`;
  }

  /** The family a font is loaded under, `undefined` while it is not loaded (a form's sample waits for it). */
  loadedFamily(source: number, id: string): string | undefined {
    const family = this.family(source, id);
    return this.#fonts.has(family) && this.#loadedFonts.has(family)
      ? family
      : undefined;
  }

  /** Loads one font by id, for a sample outside the picture; true when it is now loaded. */
  async ensureFont(source: number, id: string): Promise<boolean> {
    const op = { Kind: TEXT, Font: { Source: source, ID: id } } as DrawOp;
    await this.#loadFont(op);
    return this.loadedFamily(source, id) !== undefined;
  }

  /** Loads what the drawing needs and is not loaded yet; true when something new can be painted. */
  async prepare(drawing: Drawing): Promise<boolean> {
    const loads = new Set<Promise<boolean>>();
    const seen = new Set<string>();
    for (const op of drawing.ops) {
      const key = this.#keyOf(op);
      if (key === undefined || seen.has(key)) continue;
      seen.add(key);
      if (op.Kind === IMAGE) loads.add(this.#loadImage(op));
      if (op.Kind === TEXT) loads.add(this.#loadFont(op));
    }
    const results = await Promise.all(loads);
    return results.some(Boolean);
  }

  #keyOf(op: DrawOp): string | undefined {
    if (op.Kind === IMAGE) return `i:${op.Asset.Source}:${op.Asset.Path}`;
    if (op.Kind === TEXT) return `f:${op.Font.Source}:${op.Font.ID}`;
    return undefined;
  }

  #files(source: number): FileMap {
    return source === 1 ? this.#options.defaults : this.#options.own();
  }

  async #loadImage(op: DrawOp): Promise<boolean> {
    const key = `${op.Asset.Source}:${op.Asset.Path}`;
    if (this.#bitmaps.has(key) || this.#failed.has(key)) return false;
    const bytes = this.#files(op.Asset.Source)[op.Asset.Path];
    if (bytes === undefined) {
      this.#failed.add(key);
      return false;
    }
    try {
      const load = this.#options.loadBitmap ?? browserBitmap;
      this.#bitmaps.set(key, await load(bytes));
      return true;
    } catch {
      this.#failed.add(key);
      return false;
    }
  }

  async #loadFont(op: DrawOp): Promise<boolean> {
    const family = this.family(op.Font.Source, op.Font.ID);
    if (this.#fonts.has(family)) return false;
    const fonts =
      op.Font.Source === 1
        ? this.#options.defaultFonts
        : this.#options.ownFonts();
    const path = fonts[op.Font.ID];
    const bytes =
      path === undefined ? undefined : this.#files(op.Font.Source)[path];
    if (bytes === undefined) return false;
    this.#fonts.add(family);
    try {
      await (this.#options.loadFont ?? browserFont)(family, bytes);
      this.#loadedFonts.add(family);
      return true;
    } catch {
      return false;
    }
  }
}
