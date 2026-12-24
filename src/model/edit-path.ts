// Reading and writing a value of the model by its path of keys, for the forms that edit what is
// not a part of a screen (a text style, a sound, a screen's music).
import type { Model } from "../wasm/types.ts";

export type Path = readonly string[];

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function getAt(model: Model, path: Path): unknown {
  let node: unknown = model;
  for (const key of path) {
    if (!isObject(node) && !Array.isArray(node)) {
      return undefined;
    }
    node = (node as Record<string, unknown>)[key];
  }
  return node;
}

/** Sets the value, making the objects of the path that are missing. */
export function setAt(model: Model, path: Path, value: unknown): void {
  let node: Record<string, unknown> = model;
  for (const key of path.slice(0, -1)) {
    const next = node[key];
    if (isObject(next) || Array.isArray(next)) {
      node = next as Record<string, unknown>;
    } else {
      const made: Record<string, unknown> = {};
      node[key] = made;
      node = made;
    }
  }
  node[path[path.length - 1]] = value;
}

/** Removes the value; the library reads a key that is absent as unset. */
export function removeAt(model: Model, path: Path): void {
  let node: unknown = model;
  for (const key of path.slice(0, -1)) {
    if (!isObject(node) && !Array.isArray(node)) {
      return;
    }
    node = (node as Record<string, unknown>)[key];
  }
  if (isObject(node) || Array.isArray(node)) {
    delete (node as Record<string, unknown>)[path[path.length - 1]];
  }
}

/** The object at a value of the model, `undefined` for what is not one: the model writes an unset part as `null`. */
export function asObject<T extends object = Record<string, unknown>>(
  value: unknown,
): T | undefined {
  return isObject(value) ? (value as T) : undefined;
}
