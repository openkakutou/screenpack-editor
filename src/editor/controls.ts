import { t } from "../i18n/i18n.ts";
// The controls the forms are made of, each a kit component with a label in words, named by
// `data-field` (the key of the field it edits) so that a problem about that field can open it. A
// control reports what the person chose; it knows nothing of the model.
import { colourParts, joinColour } from "../model/colours.ts";
import { roundUnits } from "../model/parts.ts";
import type { FileMap } from "../wasm/types.ts";
import { ACCEPT, type FileKind, filesOfKind, refusalOf } from "./files.ts";

type ValueElement = HTMLElement & { value: string };

function detailValue(event: Event): string {
  return String((event as CustomEvent<{ value: unknown }>).detail.value ?? "");
}

function named(element: HTMLElement, key: string, label: string): void {
  element.dataset.field = key;
  element.setAttribute("label", label);
}

export function textControl(
  key: string,
  label: string,
  value: string,
  onCommit: (value: string) => void,
): HTMLElement {
  const input = document.createElement("wuik-text-input") as ValueElement;
  named(input, key, label);
  input.value = value;
  input.addEventListener("wuik-change", (event) =>
    onCommit(detailValue(event)),
  );
  return input;
}

export interface NumberOptions {
  placeholder?: string;
  /** Whole numbers only (a count of entries, a time in milliseconds). */
  integer?: boolean;
  step?: string;
}

/** A number box: a tenth of a unit is as fine as the format needs, an empty box is `null`. */
export function numberControl(
  key: string,
  label: string,
  value: number | null,
  onCommit: (value: number | null) => void,
  options: NumberOptions = {},
): HTMLElement {
  const input = document.createElement("wuik-text-input") as ValueElement;
  named(input, key, label);
  input.setAttribute("type", "number");
  input.setAttribute("step", options.step ?? (options.integer ? "1" : "0.1"));
  if (options.placeholder !== undefined) {
    input.setAttribute("placeholder", options.placeholder);
  }
  input.value = value === null ? "" : String(value);
  input.addEventListener("wuik-change", (event) => {
    const text = detailValue(event).trim();
    if (text === "") {
      onCommit(null);
      return;
    }
    const parsed = Number(text);
    if (!Number.isFinite(parsed)) {
      return;
    }
    onCommit(options.integer ? Math.round(parsed) : roundUnits(parsed));
  });
  return input;
}

export function selectControl(
  key: string,
  label: string,
  value: string,
  choices: readonly (readonly [string, string])[],
  onCommit: (value: string) => void,
): HTMLElement {
  const select = document.createElement("wuik-select") as ValueElement;
  named(select, key, label);
  for (const [optionValue, text] of choices) {
    const option = document.createElement("option");
    option.value = optionValue;
    option.textContent = text;
    select.appendChild(option);
  }
  select.value = value;
  select.addEventListener("wuik-change", (event) =>
    onCommit(detailValue(event)),
  );
  return select;
}

export function switchControl(
  key: string,
  label: string,
  checked: boolean,
  onCommit: (checked: boolean) => void,
): HTMLElement {
  const field = document.createElement("wuik-switch");
  named(field, key, label);
  if (checked) {
    field.setAttribute("checked", "");
  }
  field.addEventListener("wuik-change", (event) => {
    onCommit(
      Boolean((event as CustomEvent<{ checked: boolean }>).detail.checked),
    );
  });
  return field;
}

/** A colour: the kit's picker for #rrggbb and a slider for the opacity, written together as #rrggbbaa. */
export function colourControl(
  key: string,
  label: string,
  value: string,
  onCommit: (value: string) => void,
): HTMLElement {
  const wrap = document.createElement("div");
  wrap.className = "control-colour";
  wrap.dataset.field = key;
  const parts = colourParts(value);
  let hex = parts.hex;
  let alpha = parts.alpha;
  const picker = document.createElement("wuik-color-picker") as ValueElement;
  picker.setAttribute("label", label);
  picker.setAttribute("show-label", "");
  picker.setAttribute("value", hex);
  picker.addEventListener("wuik-change", (event) => {
    hex = detailValue(event);
    onCommit(joinColour(hex, alpha));
  });
  const slider = document.createElement("wuik-slider") as HTMLElement & {
    value: number;
  };
  slider.setAttribute(
    "label",
    t("controls.colourOpacity", "Opacity of the colour"),
  );
  slider.setAttribute("show-label", "");
  slider.setAttribute("min", "0");
  slider.setAttribute("max", "1");
  slider.setAttribute("step", "0.01");
  slider.setAttribute("value", String(alpha));
  slider.addEventListener("wuik-change", (event) => {
    alpha = Number(detailValue(event));
    onCommit(joinColour(hex, alpha));
  });
  wrap.append(picker, slider);
  return wrap;
}

/** The opacity of an element: 1 is the format's default, so full opacity is written as no value. */
export function opacityControl(
  key: string,
  label: string,
  value: number | null,
  onCommit: (value: number | null) => void,
): HTMLElement {
  const wrap = document.createElement("div");
  wrap.className = "control-colour";
  wrap.dataset.field = key;
  const slider = document.createElement("wuik-slider") as HTMLElement & {
    value: number;
  };
  slider.setAttribute("label", label);
  slider.setAttribute("show-label", "");
  slider.setAttribute("min", "0");
  slider.setAttribute("max", "1");
  slider.setAttribute("step", "0.05");
  slider.setAttribute("value", String(value ?? 1));
  wrap.append(slider);
  // The slider's change bubbles: the wrapper listens, so the control is one element to the form.
  wrap.addEventListener("wuik-change", (event) => {
    const next = Number(detailValue(event));
    onCommit(next >= 1 ? null : next);
  });
  return wrap;
}

/** A list of ids written in one box, comma-separated. */
export function listControl(
  key: string,
  label: string,
  values: readonly string[],
  onCommit: (values: string[]) => void,
): HTMLElement {
  return textControl(key, label, values.join(", "), (text) => {
    onCommit(
      text
        .split(",")
        .map((item) => item.trim())
        .filter((item) => item !== ""),
    );
  });
}

/**
 * A file of the screenpack's folder: chosen among the files of its kind, or added from the
 * person's computer ("Add…"). A value that is not among the files is kept as the one chosen.
 */
export function fileControl(
  key: string,
  label: string,
  kind: FileKind,
  value: string,
  files: FileMap,
  onChoose: (path: string) => void,
  onAdd: (file: File) => void,
): HTMLElement {
  const wrap = document.createElement("div");
  wrap.className = "control-file";
  wrap.dataset.field = key;
  const paths = filesOfKind(files, kind);
  if (value !== "" && !paths.includes(value)) {
    paths.unshift(value);
  }
  const select = selectControl(
    `${key}-choice`,
    label,
    value,
    paths.map((path) => [path, shortName(path, paths)] as const),
    onChoose,
  );
  select.removeAttribute("data-field");
  const add = document.createElement("wuik-file-button");
  add.setAttribute("accept", ACCEPT[kind]);
  add.textContent = t("controls.addFile", "Add…");
  add.setAttribute(
    "aria-label",
    t("controls.addFileLong", "Add a file from your computer"),
  );
  const refused = document.createElement("p");
  refused.className = "control-file__refused";
  refused.setAttribute("role", "alert");
  onFileOfKind(add, kind, refused, onAdd);
  wrap.append(select, add, refused);
  return wrap;
}

/** Gives the file chosen with a file button, or says in `refused` why it cannot be used. */
export function onFileOfKind(
  button: HTMLElement,
  kind: FileKind,
  refused: HTMLElement,
  onFile: (file: File) => void,
): void {
  button.addEventListener("wuik-files-selected", (event) => {
    // The kit's button checks the file against its `accept` and gives the ones left out in `rejected`.
    const { files, rejected = [] } = (
      event as CustomEvent<{ files: File[]; rejected?: File[] }>
    ).detail;
    refused.textContent = "";
    if (rejected.length > 0) {
      refused.textContent = refusalOf(rejected[0], kind);
    }
    if (files.length > 0) {
      onFile(files[0]);
    }
  });
}

/** A file's name without its folder, unless another file has the same name: the choice is narrow, the folder is the kind's own. */
export function shortName(path: string, all: readonly string[]): string {
  const name = path.slice(path.lastIndexOf("/") + 1);
  const same = all.filter(
    (other) => other.slice(other.lastIndexOf("/") + 1) === name,
  );
  return same.length > 1 ? path : name;
}

export function fact(label: string, value: string): HTMLElement {
  const row = document.createElement("div");
  row.className = "fields__fact";
  const name = document.createElement("span");
  name.className = "fields__fact-name";
  name.textContent = label;
  const text = document.createElement("span");
  text.textContent = value;
  row.append(name, text);
  return row;
}

export function note(text: string): HTMLElement {
  const paragraph = document.createElement("p");
  paragraph.className = "fields__note";
  paragraph.textContent = text;
  return paragraph;
}

/** Puts the focus in the field of a form that a problem names; true when there was one. */
export function focusField(root: ParentNode, key: string): boolean {
  const field = root.querySelector<HTMLElement>(`[data-field="${key}"]`);
  if (field === null) {
    return false;
  }
  // A field in a folded section is opened to: the focus must land where it can be seen.
  const fold = field.closest("details");
  if (fold !== null) {
    fold.open = true;
  }
  const inner = field.querySelector<HTMLElement>(
    "input, select, button, [tabindex]",
  );
  const target =
    typeof (field as { focus?: unknown }).focus === "function" ? field : inner;
  (inner ?? target)?.focus();
  return true;
}

export interface PairOptions {
  firstLabel: string;
  secondLabel: string;
  /** Whole numbers only. */
  integer?: boolean;
  /** An empty box is `null` (a side that follows the other) rather than 0. */
  nullable?: boolean;
}

function parseBox(
  text: string,
  options: PairOptions,
): number | null | undefined {
  const trimmed = text.trim();
  if (trimmed === "") {
    return options.nullable ? null : 0;
  }
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) {
    return undefined;
  }
  return options.integer ? Math.round(parsed) : roundUnits(parsed);
}

/** Two numbers on one row with one name, the kit's `wuik-field-pair` (a position, a size, a count of columns and rows). */
export function pairControl(
  key: string,
  label: string,
  values: readonly [number | null, number | null],
  onCommit: (first: number | null, second: number | null) => void,
  options: PairOptions,
): HTMLElement {
  const field = document.createElement("wuik-field-pair") as HTMLElement & {
    first: string;
    second: string;
  };
  field.dataset.field = key;
  field.setAttribute("label", label);
  field.setAttribute("first-label", options.firstLabel);
  field.setAttribute("second-label", options.secondLabel);
  field.setAttribute("step", options.integer ? "1" : "0.1");
  field.first = values[0] === null ? "" : String(values[0]);
  field.second = values[1] === null ? "" : String(values[1]);
  field.addEventListener("wuik-change", (event) => {
    const detail = (event as CustomEvent<{ first: string; second: string }>)
      .detail;
    const first = parseBox(detail.first, options);
    const second = parseBox(detail.second, options);
    if (first !== undefined && second !== undefined) {
      onCommit(first, second);
    }
  });
  return field;
}

/** Prefixes the field keys of controls, for a form that holds the same fields twice (one team menu per side). */
export function scopeFields(
  elements: HTMLElement[],
  prefix: string,
): HTMLElement[] {
  for (const element of elements) {
    const named = [
      element,
      ...element.querySelectorAll<HTMLElement>("[data-field]"),
    ];
    for (const node of named) {
      if (node.dataset.field !== undefined) {
        node.dataset.field = `${prefix}${node.dataset.field}`;
      }
    }
  }
  return elements;
}
