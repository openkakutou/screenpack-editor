// The elements of a screen's own: the pictures, rectangles and texts drawn behind the parts the
// game fills ("background") and in front of them ("foreground"), in the order they are drawn. Adding
// one, taking one away and changing the order are each one step of the history.
import { readFileAsBytes } from "../input/screenpack-folder.ts";
import { getAt } from "../model/edit-path.ts";
import { partPath, roundUnits } from "../model/parts.ts";
import type { Model } from "../wasm/types.ts";
import { FOLDER, addFileAndSetMany, uniquePath } from "./files.ts";
import { type FormContext, decodedSize, setValues } from "./form-context.ts";

export type ElementList = "background" | "foreground";
export const ELEMENT_LISTS: readonly ElementList[] = [
  "background",
  "foreground",
];

type Element = Record<string, unknown>;

export interface PictureSize {
  width: number;
  height: number;
}

/** A 16:9 screen in units (1/100 of the height), the widest most players have. */
const SCREEN_WIDTH = 177.8;
const SCREEN_HEIGHT = 100;
/** A picture at least this large, in pixels, is taken for one of the whole screen. */
const LARGE: PictureSize = { width: 600, height: 400 };
/** The box a smaller picture is put in, in units. */
const SMALL: PictureSize = { width: 100, height: 40 };

export interface ElementPlace {
  screen: string;
  list: ElementList;
  index: number;
}

/** Which element of which list a part's id is; `null` for a part the game fills. */
export function elementAt(id: string): ElementPlace | null {
  const match = /^([^/]+)\/(background|foreground)\/(\d+)$/.exec(id);
  if (match === null) {
    return null;
  }
  return {
    screen: match[1],
    list: match[2] as ElementList,
    index: Number(match[3]),
  };
}

function listPath(screen: string, list: ElementList): string[] {
  return ["screens", screen, list];
}

export function elementsOf(
  model: Model,
  screen: string,
  list: ElementList,
): Element[] {
  const value = getAt(model, listPath(screen, list));
  if (!Array.isArray(value)) {
    return [];
  }
  return value as Element[];
}

function setList(
  context: FormContext,
  screen: string,
  list: ElementList,
  elements: Element[],
): void {
  setValues(context, [[listPath(screen, list), elements]]);
}

function append(
  context: FormContext,
  screen: string,
  list: ElementList,
  element: Element,
): string {
  const elements = elementsOf(context.model, screen, list);
  setList(context, screen, list, [...elements, element]);
  return `${screen}/${list}/${elements.length}`;
}

/** The size that covers the screen with the picture's proportions kept. */
function coverSize(picture: PictureSize): [number, number] {
  const ratio = picture.width / picture.height;
  const width = Math.max(SCREEN_WIDTH, SCREEN_HEIGHT * ratio);
  return [roundUnits(width), roundUnits(width / ratio)];
}

function firstSize(picture: PictureSize): [number, number | null] {
  if (picture.width >= LARGE.width && picture.height >= LARGE.height) {
    return coverSize(picture);
  }
  const ratio = picture.width / picture.height;
  const width = Math.min(SMALL.width, SMALL.height * ratio);
  return [roundUnits(width), null];
}

/**
 * A picture of the person's computer as a new element, in one step with its file: over the whole
 * screen when it is as large as one, else in the middle at a size that can be seen whole.
 */
export async function addImageElement(
  context: FormContext,
  screen: string,
  list: ElementList,
  file: File,
  measure: (bytes: Uint8Array) => Promise<PictureSize> = decodedSize,
): Promise<string> {
  const bytes = await (context.readBytes ?? readFileAsBytes)(file);
  const picture = await measure(bytes);
  const path = uniquePath(context.files(), FOLDER.image, file.name, bytes);
  const elements = elementsOf(context.model, screen, list);
  const element = {
    type: "image",
    image: path,
    anchor: "center",
    offset: [0, 0],
    size: firstSize(picture),
  };
  addFileAndSetMany(
    context.stack,
    context.model,
    path,
    bytes,
    [[listPath(screen, list), [...elements, element]]],
    context.onEdited,
  );
  return `${screen}/${list}/${elements.length}`;
}

export function addRectElement(
  context: FormContext,
  screen: string,
  list: ElementList,
): string {
  return append(context, screen, list, {
    type: "rect",
    color: "#000000b3",
    anchor: "center",
    offset: [0, 0],
    size: [60, 20],
  });
}

export function addTextElement(
  context: FormContext,
  screen: string,
  list: ElementList,
  text: string,
): string {
  return append(context, screen, list, {
    type: "text",
    text,
    style: "default",
    anchor: "center",
    offset: [0, 0],
  });
}

export function removeElement(context: FormContext, id: string): void {
  const place = elementAt(id);
  if (place === null) {
    return;
  }
  const elements = elementsOf(context.model, place.screen, place.list);
  setList(
    context,
    place.screen,
    place.list,
    elements.filter((_, index) => index !== place.index),
  );
}

export function removeAllElements(
  context: FormContext,
  screen: string,
  list: ElementList,
): void {
  setList(context, screen, list, []);
}

/** Whether the element can go one place back (-1) or forward (1) in its list. */
export function canMove(model: Model, id: string, by: -1 | 1): boolean {
  const place = elementAt(id);
  if (place === null) {
    return false;
  }
  const target = place.index + by;
  return (
    target >= 0 && target < elementsOf(model, place.screen, place.list).length
  );
}

/** Puts the element one place back (-1, drawn earlier) or forward (1); gives its new id, `null` when it is at the end. */
export function moveElement(
  context: FormContext,
  id: string,
  by: -1 | 1,
): string | null {
  const place = elementAt(id);
  if (place === null || !canMove(context.model, id, by)) {
    return null;
  }
  const elements = [...elementsOf(context.model, place.screen, place.list)];
  const target = place.index + by;
  const [moved] = elements.splice(place.index, 1);
  elements.splice(target, 0, moved);
  setList(context, place.screen, place.list, elements);
  return `${place.screen}/${place.list}/${target}`;
}

/** Makes an element cover the screen from its centre, a picture (`picture` is its size) with its proportions kept. */
export function fillScreen(
  context: FormContext,
  id: string,
  picture: PictureSize | null,
): void {
  const base = partPath(id);
  let size: [number, number] = [400, SCREEN_HEIGHT];
  if (picture !== null) {
    size = coverSize(picture);
  }
  setValues(context, [
    [[...base, "anchor"], "center"],
    [[...base, "pivot"], undefined],
    [
      [...base, "offset"],
      [0, 0],
    ],
    [[...base, "size"], size],
  ]);
}
