// The game's default screenpack as the library carries it: its files and fonts, which the picture
// needs for every part a screenpack leaves to it. Read once.
import {
  type ScreenpackBridgeOptions,
  defaultScreenpackFiles,
  loadScreenpack,
} from "../wasm/screenpack-bridge.ts";
import type { FileMap, Model } from "../wasm/types.ts";

export interface DefaultPack {
  files: FileMap;
  /** Its fonts: id to file path. */
  fonts: Record<string, string>;
  /** Its model, which a screen taken from it is copied from. */
  model: Model;
}

let cached: Promise<DefaultPack> | null = null;

export function loadDefaultPack(
  options: ScreenpackBridgeOptions = {},
): Promise<DefaultPack> {
  if (cached === null) {
    cached = (async () => {
      const files = await defaultScreenpackFiles(options);
      if (!files.ok) {
        throw new Error(files.error);
      }
      const loaded = await loadScreenpack(files.files, options);
      if (!loaded.ok) {
        throw new Error(loaded.error);
      }
      return {
        files: files.files,
        fonts: loaded.model.fonts,
        model: loaded.model,
      };
    })().catch((error: unknown) => {
      cached = null;
      throw error;
    });
  }
  return cached;
}

const ASSET_EXTENSIONS = /\.(png|webp|jpe?g|gif|ttf|otf)$/i;

/** The files the picture reads (images and fonts): the library is given these, not the sounds. */
export function pictureFiles(files: FileMap): FileMap {
  return Object.fromEntries(
    Object.entries(files).filter(([name]) => ASSET_EXTENSIONS.test(name)),
  );
}
