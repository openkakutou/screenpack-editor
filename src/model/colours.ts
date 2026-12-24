// The format writes a colour as #rrggbb or #rrggbbaa; the kit's picker takes #rrggbb, and the
// opacity is a field of its own.
const COLOUR = /^#([0-9a-fA-F]{6})([0-9a-fA-F]{2})?$/;

export function colourParts(text: string): { hex: string; alpha: number } {
  const match = COLOUR.exec(text);
  if (match === null) {
    return { hex: "#000000", alpha: 1 };
  }
  const alpha =
    match[2] === undefined ? 1 : Number.parseInt(match[2], 16) / 255;
  return { hex: `#${match[1].toLowerCase()}`, alpha };
}

export function joinColour(hex: string, alpha: number): string {
  const base = hex.toLowerCase();
  if (alpha >= 1) {
    return base;
  }
  const byte = Math.round(Math.max(0, alpha) * 255);
  return `${base}${byte.toString(16).padStart(2, "0")}`;
}
