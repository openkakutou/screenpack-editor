import { t } from "../i18n/i18n.ts";
// The controls the forms are made of, each a kit component with a label in words, named by
// `data-field` (the key of the field it edits) so that a problem about that field can open it. A
// control reports what the person chose; it knows nothing of the model.
import { colourParts, joinColour } from "../model/colours.ts";
import { roundUnits } from "../model/parts.ts";
import type { FileMap } from "../wasm/types.ts";
import { ACCEPT, type FileKind, filesOfKind } from "./files.ts";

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
  slider.setAttribute("min", "0");
  slider.setAttribute("max", "1");
  slider.setAttribute("step", "0.01");
  slider.setAttribute("value", String(alpha));
  slider.addEventListener("wuik-change", (event) => {
    alpha = Number(detailValue(event));
    onCommit(joinColour(hex, alpha));
  });
  // The kit's picker names itself for assistive technology only: the caption is the visible label.
  const caption = document.createElement("span");
  caption.className = "fields__fact-name";
  caption.setAttribute("aria-hidden", "true");
  caption.textContent = label;
  wrap.append(caption, picker, slider);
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
  const caption = document.createElement("span");
  caption.className = "fields__fact-name";
  caption.setAttribute("aria-hidden", "true");
  caption.textContent = label;
  const slider = document.createElement("wuik-slider") as HTMLElement & {
    value: number;
  };
  slider.setAttribute("label", label);
  slider.setAttribute("min", "0");
  slider.setAttribute("max", "1");
  slider.setAttribute("step", "0.05");
  slider.setAttribute("value", String(value ?? 1));
  wrap.append(caption, slider);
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
  add.addEventListener("wuik-files-selected", (event) => {
    const file = (event as CustomEvent<{ files: File[] }>).detail.files[0];
    if (file !== undefined) {
      onAdd(file);
    }
  });
  wrap.append(select, add);
  return wrap;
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
  const inner = field.querySelector<HTMLElement>(
    "input, select, button, [tabindex]",
  );
  const target =
    typeof (field as { focus?: unknown }).focus === "function" ? field : inner;
  (inner ?? target)?.focus();
  return true;
}

/** Two controls in one row (a position's two boxes, a size's): each takes half. */
export function pair(first: HTMLElement, second: HTMLElement): HTMLElement {
  const row = document.createElement("div");
  row.className = "controls__pair";
  row.append(first, second);
  return row;
}

/** Puts the two controls of a list that carry these field keys in one row, where the first stood. */
export function pairFields(
  fields: HTMLElement[],
  first: string,
  second: string,
): HTMLElement[] {
  const a = fields.find((field) => field.dataset.field === first);
  const b = fields.find((field) => field.dataset.field === second);
  if (a === undefined || b === undefined) {
    return fields;
  }
  const row = pair(a, b);
  return fields.flatMap((field) => {
    if (field === a) return [row];
    if (field === b) return [];
    return [field];
  });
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
