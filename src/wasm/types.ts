// The shapes the `screenpack` library's WebAssembly module speaks, as this app uses them.

/** The screenpack files by relative path, as the module takes them. */
export type FileMap = Record<string, Uint8Array>;

/** One thing wrong in a screenpack: where (file, JSON Pointer, line when known) and why. */
export interface Problem {
  file: string;
  path: string;
  reason: string;
  line?: number;
}

/** The screens of a screenpack, in the order the game meets them. */
export const SCREEN_NAMES = [
  "title",
  "characterSelect",
  "stageSelect",
  "matchSetup",
  "versus",
  "options",
  "pause",
  "moveList",
  "results",
  "continue",
  "victory",
  "error",
] as const;

export type ScreenName = (typeof SCREEN_NAMES)[number];

/** The model as JSON (the library's `Screenpack`): edited in place, sent back to save and draw. */
export interface Model {
  name: string;
  fonts: Record<string, string>;
  screens: Partial<Record<ScreenName, Record<string, unknown>>>;
  [key: string]: unknown;
}

export interface Color {
  R: number;
  G: number;
  B: number;
  A: number;
}

/** Where an asset's file is: the pack being edited (0) or the default screenpack (1). */
export interface AssetRef {
  Source: number;
  Path: string;
}

export interface DrawOp {
  /** 0 rect, 1 image, 2 text, 3 portrait. */
  Kind: number;
  X: number;
  Y: number;
  W: number;
  H: number;
  Color: Color;
  Asset: AssetRef;
  U0: number;
  V0: number;
  U1: number;
  V1: number;
  Font: { Source: number; ID: string };
  Px: number;
  First: number;
  N: number;
  Radius: number;
}

export interface DrawGlyph {
  R: number;
  X: number;
}

/** A part of a screen as drawn: its id ("title/logo") and the box it covers, in pixels. */
export interface DrawPart {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  from: number;
  to: number;
}

export interface Drawing {
  width: number;
  height: number;
  ops: DrawOp[];
  glyphs: DrawGlyph[];
  parts: DrawPart[];
}
