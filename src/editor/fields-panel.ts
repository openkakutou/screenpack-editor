// The fields of the chosen part, in words, beside the picture: where it hangs from, how far it is
// from there, how big it is, its text. Each field is a step of the shared history. A part from the
// default screenpack, or one the screen's file does not hold, shows what it is and says why it
// cannot be changed.
import type { CommandStack } from "@openkakutou/web-ui-kit";
import { t } from "../i18n/i18n.ts";
import {
  type PartNode,
  findPart,
  isPlaceable,
  roundUnits,
  sizeOf,
} from "../model/parts.ts";
import { ANCHOR_NAMES, anchorLabel, partLabel } from "../shell/part-labels.ts";
import type { Model } from "../wasm/types.ts";
import { commitValue } from "./part-edits.ts";

export interface FieldsPanelOptions {
  model: Model;
  /** The chosen part's id, `null` when none is. */
  id: string | null;
  /** Whether the screen is the person's own: a part of a borrowed screen is shown, not edited. */
  editable: boolean;
  stack: CommandStack;
  /** The model changed: the picture draws again. */
  onEdited: () => void;
}

function note(text: string): HTMLElement {
  const paragraph = document.createElement("p");
  paragraph.className = "fields__note";
  paragraph.textContent = text;
  return paragraph;
}

function numberField(
  label: string,
  value: number | null,
  onCommit: (value: number | null) => void,
  empty?: string,
): HTMLElement {
  const input = document.createElement("wuik-text-input");
  input.setAttribute("type", "number");
  input.setAttribute("label", label);
  input.setAttribute("step", "0.1");
  if (empty !== undefined) {
    input.setAttribute("placeholder", empty);
  }
  (input as unknown as { value: string }).value =
    value === null ? "" : String(value);
  input.addEventListener("wuik-change", (event) => {
    const text = (event as CustomEvent<{ value: string }>).detail.value.trim();
    if (text === "") {
      onCommit(null);
      return;
    }
    const parsed = Number(text);
    if (Number.isFinite(parsed)) {
      onCommit(roundUnits(parsed));
    }
  });
  return input;
}

function selectField(
  label: string,
  value: string,
  options: [string, string][],
  onCommit: (value: string) => void,
): HTMLElement {
  const select = document.createElement("wuik-select");
  select.setAttribute("label", label);
  for (const [optionValue, text] of options) {
    const option = document.createElement("option");
    option.value = optionValue;
    option.textContent = text;
    select.appendChild(option);
  }
  (select as unknown as { value: string }).value = value;
  select.addEventListener("wuik-change", (event) =>
    onCommit((event as CustomEvent<{ value: string }>).detail.value),
  );
  return select;
}

function textField(
  label: string,
  value: string,
  onCommit: (value: string) => void,
): HTMLElement {
  const input = document.createElement("wuik-text-input");
  input.setAttribute("label", label);
  (input as unknown as { value: string }).value = value;
  input.addEventListener("wuik-change", (event) =>
    onCommit((event as CustomEvent<{ value: string }>).detail.value),
  );
  return input;
}

function fact(label: string, value: string): HTMLElement {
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

/** Fills `root` with the fields of the chosen part, replacing what it held. */
export function renderFieldsPanel(
  root: HTMLElement,
  options: FieldsPanelOptions,
): void {
  root.replaceChildren();
  if (options.id === null) {
    root.appendChild(
      note(
        t(
          "fields.none",
          "Choose a part on the picture or in the list to see its fields.",
        ),
      ),
    );
    return;
  }
  const part = findPart(options.model, options.id);
  const heading = document.createElement("h3");
  heading.className = "fields__heading";
  heading.textContent = partLabel(options.id);
  root.appendChild(heading);

  if (part === undefined) {
    root.appendChild(
      note(
        t(
          "fields.notInFile",
          "This part is not in the screenpack's own files: the game takes it from the default screenpack. Copying it into the screenpack comes in a later version.",
        ),
      ),
    );
    return;
  }
  const edit = (key: string, from: unknown, to: unknown): void =>
    commitValue(
      options.stack,
      options.model,
      options.id as string,
      key,
      from,
      to,
      options.onEdited,
    );

  if (!options.editable) {
    root.appendChild(
      note(
        t(
          "fields.borrowedScreen",
          "This screen comes from the default screenpack, so it cannot be changed here yet.",
        ),
      ),
    );
  }
  const editable = options.editable;

  if (isPlaceable(part)) {
    root.append(...placementFields(part, editable, edit));
  }
  if (typeof part.text === "string") {
    root.appendChild(
      editable
        ? textField(t("fields.text", "Text"), part.text, (value) =>
            edit("text", part.text, value),
          )
        : fact(t("fields.text", "Text"), part.text),
    );
  }
  if (typeof part.style === "string" && part.style !== "") {
    root.appendChild(fact(t("fields.style", "Text style"), part.style));
  }
  if (typeof part.image === "string" && part.image !== "") {
    root.appendChild(fact(t("fields.image", "Image"), part.image));
  }
}

function placementFields(
  part: PartNode,
  editable: boolean,
  edit: (key: string, from: unknown, to: unknown) => void,
): HTMLElement[] {
  const anchors = Object.keys(ANCHOR_NAMES).map((name): [string, string] => [
    name,
    anchorLabel(name),
  ]);
  const offset = part.offset as [number, number];
  const fields: HTMLElement[] = [];
  const pivot = typeof part.pivot === "string" ? part.pivot : "";
  if (!editable) {
    fields.push(
      fact(t("fields.anchor", "Hangs from"), anchorLabel(String(part.anchor))),
      fact(t("fields.offsetX", "Across"), String(offset[0])),
      fact(t("fields.offsetY", "Down"), String(offset[1])),
    );
    return fields;
  }
  fields.push(
    selectField(
      t("fields.anchor", "Hangs from"),
      String(part.anchor),
      anchors,
      (value) => edit("anchor", part.anchor, value),
    ),
    selectField(
      t("fields.pivot", "Held by"),
      pivot,
      [["", t("fields.pivotSame", "Same as where it hangs from")], ...anchors],
      (value) => edit("pivot", part.pivot, value),
    ),
    numberField(t("fields.offsetX", "Across"), offset[0], (value) =>
      edit("offset", part.offset, [value ?? 0, (part.offset as number[])[1]]),
    ),
    numberField(t("fields.offsetY", "Down"), offset[1], (value) =>
      edit("offset", part.offset, [(part.offset as number[])[0], value ?? 0]),
    ),
  );
  const size = sizeOf(part);
  if (size !== null) {
    const empty = t("fields.followsOther", "Follows the other side");
    fields.push(
      numberField(
        t("fields.width", "Width"),
        size[0],
        (value) =>
          edit("size", part.size, [value, (part.size as (number | null)[])[1]]),
        empty,
      ),
      numberField(
        t("fields.height", "Height"),
        size[1],
        (value) =>
          edit("size", part.size, [(part.size as (number | null)[])[0], value]),
        empty,
      ),
    );
  }
  return fields;
}
