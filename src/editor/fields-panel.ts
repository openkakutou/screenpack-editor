// The fields of the chosen part, in words, beside the picture: where it hangs from, how far it is
// from there, how big it is, its text and style, its image, colour and opacity, a menu's spacing and
// entries. Each field is a step of the shared history. A part of a screen taken from the default
// screenpack shows what it is and says why it cannot be changed. A screen with no part chosen shows
// the settings of the screen itself (its demo, its transitions).
import { t } from "../i18n/i18n.ts";
import { asObject, getAt } from "../model/edit-path.ts";
import {
  type PartNode,
  findPart,
  isPlaceable,
  sizeOf,
} from "../model/parts.ts";
import { ANCHOR_NAMES, anchorLabel, partLabel } from "../shell/part-labels.ts";
import {
  colourControl,
  fact,
  fileControl,
  listControl,
  note,
  numberControl,
  opacityControl,
  pairFields,
  scopeFields,
  selectControl,
  switchControl,
  textControl,
} from "./controls.ts";
import { ACCEPT } from "./files.ts";
import {
  type FormContext,
  addAndPoint,
  addSheetFromImage,
  setValue,
  setValues,
  styleIds,
} from "./form-context.ts";
import { type Sheet, renderSheetPicker } from "./sheet-picker.ts";
import { transitionFields } from "./transition-fields.ts";

export interface FieldsPanelOptions extends FormContext {
  /** The chosen part's id, `null` when none is. */
  id: string | null;
  /** The screen shown. */
  screen: string;
  /** Whether the screen is the person's own: a part of a borrowed screen is shown, not edited. */
  editable: boolean;
}

/** Fills `root` with the fields of the chosen part (or of the screen), replacing what it held. */
export function renderFieldsPanel(
  root: HTMLElement,
  options: FieldsPanelOptions,
): void {
  root.replaceChildren();
  if (options.id === null) {
    root.append(...screenFields(options));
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
  const id = options.id;
  const base = ["screens", ...id.split("/")];
  const at = (key: string): string[] => [...base, key];
  const edit = (key: string, value: unknown): void =>
    setValue(options, at(key), value);
  const editable = options.editable;

  if (isPlaceable(part)) {
    root.append(...placementFields(part, editable, edit));
  }
  root.append(...contentFields(part, options, editable, at, edit));
  root.append(...menuFields(part, options, editable, edit));
  root.append(...gridFields(part, editable, edit));
  for (const side of ["p1", "p2"]) {
    const sub = part[side];
    if (
      typeof sub === "object" &&
      sub !== null &&
      !Array.isArray(sub) &&
      "order" in sub
    ) {
      const title = document.createElement("h4");
      title.className = "fields__subheading";
      title.textContent = t(
        `parts.${side}`,
        side === "p1" ? "Player 1" : "Player 2",
      );
      root.appendChild(title);
      root.append(
        ...scopeFields(
          menuFields(sub as PartNode, options, editable, (key, value) =>
            setValue(options, [...at(side), key], value),
          ),
          `${side}.`,
        ),
      );
      const count = asObject<PartNode>((sub as PartNode).count);
      if (editable && count !== undefined) {
        const heading = document.createElement("h5");
        heading.className = "fields__subheading";
        heading.textContent = t("fields.count", "Count of fighters");
        root.append(
          heading,
          ...scopeFields(
            countFields(count, options, [...at(side), "count"]),
            `${side}.count.`,
          ),
        );
      }
    }
  }
}

function placementFields(
  part: PartNode,
  editable: boolean,
  edit: (key: string, value: unknown) => void,
): HTMLElement[] {
  const anchors = Object.keys(ANCHOR_NAMES).map((name): [string, string] => [
    name,
    anchorLabel(name),
  ]);
  const offset = part.offset as [number, number];
  const pivot = typeof part.pivot === "string" ? part.pivot : "";
  if (!editable) {
    return [
      fact(t("fields.anchor", "Hangs from"), anchorLabel(String(part.anchor))),
      fact(t("fields.offsetX", "Across"), String(offset[0])),
      fact(t("fields.offsetY", "Down"), String(offset[1])),
    ];
  }
  const fields: HTMLElement[] = [
    selectControl(
      "anchor",
      t("fields.anchor", "Hangs from"),
      String(part.anchor),
      anchors,
      (value) => edit("anchor", value),
    ),
    selectControl(
      "pivot",
      t("fields.pivot", "Held by"),
      pivot,
      [["", t("fields.pivotSame", "Same as where it hangs from")], ...anchors],
      (value) => edit("pivot", value),
    ),
    numberControl(
      "offsetX",
      t("fields.offsetX", "Across"),
      offset[0],
      (value) => edit("offset", [value ?? 0, (part.offset as number[])[1]]),
    ),
    numberControl("offsetY", t("fields.offsetY", "Down"), offset[1], (value) =>
      edit("offset", [(part.offset as number[])[0], value ?? 0]),
    ),
  ];
  const size = sizeOf(part);
  if (size !== null) {
    const empty = t("fields.followsOther", "Automatic");
    fields.push(
      numberControl(
        "width",
        t("fields.width", "Width"),
        size[0],
        (value) => edit("size", [value, (part.size as (number | null)[])[1]]),
        { placeholder: empty },
      ),
      numberControl(
        "height",
        t("fields.height", "Height"),
        size[1],
        (value) => edit("size", [(part.size as (number | null)[])[0], value]),
        { placeholder: empty },
      ),
    );
  }
  return pairFields(
    pairFields(fields, "offsetX", "offsetY"),
    "width",
    "height",
  );
}

function contentFields(
  part: PartNode,
  options: FieldsPanelOptions,
  editable: boolean,
  at: (key: string) => string[],
  edit: (key: string, value: unknown) => void,
): HTMLElement[] {
  const fields: HTMLElement[] = [];
  const styles = styleIds(options.model, options.screen).map(
    (style): [string, string] => [style, style],
  );
  if (typeof part.text === "string") {
    fields.push(
      editable
        ? textControl("text", t("fields.text", "Text"), part.text, (value) =>
            edit("text", value),
          )
        : fact(t("fields.text", "Text"), part.text),
    );
  }
  if (typeof part.style === "string" && part.style !== "") {
    fields.push(
      editable
        ? selectControl(
            "style",
            t("fields.style", "Text style"),
            part.style,
            styles,
            (value) => edit("style", value),
          )
        : fact(t("fields.style", "Text style"), part.style),
    );
  }
  if (!editable) {
    if (typeof part.image === "string" && part.image !== "") {
      fields.push(fact(t("fields.image", "Image"), part.image));
    }
    return fields;
  }
  if (part.type === "image" && typeof part.image === "string") {
    fields.push(
      fileControl(
        "image",
        t("fields.image", "Image"),
        "image",
        part.image,
        options.files(),
        (path) => edit("image", path),
        (file) => {
          void addAndPoint(options, "image", file, at("image"));
        },
      ),
    );
  }
  const element = at("").slice(0, -1);
  if (typeof part.sheet === "string" && part.sheet !== "") {
    fields.push(...sheetFields(part, options, at));
  } else if (part.type === "image") {
    fields.push(...newSheetFields(options, element));
  }
  if (part.type === "rect" || part.type === "text") {
    fields.push(
      colourControl(
        "color",
        t("fields.colour", "Colour"),
        String(part.color ?? "#ffffff"),
        (value) => edit("color", value),
      ),
    );
  }
  if (part.type !== undefined) {
    fields.push(...transitionFields(options, element, "transition."));
  }
  if (part.type !== undefined) {
    const opacity = typeof part.opacity === "number" ? part.opacity : null;
    fields.push(
      opacityControl(
        "opacity",
        t("fields.opacity", "Opacity"),
        opacity,
        (value) => edit("opacity", value),
      ),
    );
  }
  return fields;
}

// The frame or the animation of a sprite sheet an element shows, chosen by thumbnail among the sheet's own.
function sheetFields(
  part: PartNode,
  options: FieldsPanelOptions,
  at: (key: string) => string[],
): HTMLElement[] {
  const sheetPath = String(part.sheet);
  const sheet = asObject<Sheet>(getAt(options.model, ["sheets", sheetPath]));
  const fields: HTMLElement[] = [
    fact(t("fields.sheet", "Sprite sheet"), sheetPath),
  ];
  if (sheet === undefined) return fields;
  fields.push(
    renderSheetPicker({
      sheetPath,
      sheet: {
        image: String(sheet.image ?? ""),
        frames: asObject<Record<string, number[]>>(sheet.frames) ?? {},
        animations: asObject<Sheet["animations"]>(sheet.animations) ?? {},
      },
      files: options.files(),
      frame: String(part.frame ?? ""),
      animation: String(part.animation ?? ""),
      onFrame: (id) =>
        setValues(options, [
          [at("frame"), id === "" ? undefined : id],
          [at("animation"), undefined],
        ]),
      onAnimation: (id) =>
        setValues(options, [
          [at("animation"), id],
          [at("frame"), undefined],
        ]),
    }),
  );
  return fields;
}

// A new sprite sheet named by the person, from an image of their computer, for an element that shows an image.
function newSheetFields(
  options: FieldsPanelOptions,
  element: string[],
): HTMLElement[] {
  let name = "";
  const input = textControl(
    "newSheetName",
    t("fields.newSheetName", "Name of a new sprite sheet"),
    "",
    (value) => {
      name = value.trim();
    },
  );
  const add = document.createElement("wuik-file-button");
  add.setAttribute("accept", ACCEPT.image);
  add.dataset.field = "newSheet";
  add.textContent = t("fields.newSheet", "New sprite sheet from an image…");
  add.addEventListener("wuik-files-selected", (event) => {
    const file = (event as CustomEvent<{ files: File[] }>).detail.files[0];
    if (file !== undefined) {
      void addSheetFromImage(options, name, file, element);
    }
  });
  return [input, add];
}

const DIRECTIONS: [string, string][] = [
  ["vertical", "Vertical"],
  ["horizontal", "Horizontal"],
];

// A menu's own fields: spacing and how many entries show, its looks, and the order and hiding of entries.
function menuFields(
  part: PartNode,
  options: FieldsPanelOptions,
  editable: boolean,
  edit: (key: string, value: unknown) => void,
): HTMLElement[] {
  if (typeof part.spacing !== "number" && !("order" in part)) {
    return [];
  }
  if (!editable) {
    return [];
  }
  const fields: HTMLElement[] = [];
  const styles = styleIds(options.model, options.screen).map(
    (style): [string, string] => [style, style],
  );
  const none = t("fields.nothing", "None");
  if (typeof part.spacing === "number") {
    fields.push(
      numberControl(
        "spacing",
        t("fields.spacing", "Space between entries"),
        part.spacing,
        (value) => edit("spacing", value ?? 0),
      ),
      numberControl(
        "visibleEntries",
        t("fields.visibleEntries", "Entries shown at once"),
        Number(part.visibleEntries ?? 0),
        (value) => edit("visibleEntries", value ?? 0),
        { integer: true },
      ),
      selectControl(
        "direction",
        t("fields.direction", "Direction"),
        String(part.direction || "vertical"),
        DIRECTIONS.map(([v, text]): [string, string] => [
          v,
          t(`directions.${v}`, text),
        ]),
        (value) => edit("direction", value),
      ),
    );
    for (const [key, label] of [
      ["style", t("fields.entryStyle", "Entry style")],
      ["activeStyle", t("fields.activeStyle", "Chosen entry style")],
      ["disabledStyle", t("fields.disabledStyle", "Disabled entry style")],
      ["valueStyle", t("fields.valueStyle", "Value style")],
      ["flaggedStyle", t("fields.flaggedStyle", "Flagged entry style")],
    ] as const) {
      if (key in part) {
        fields.push(
          selectControl(
            key,
            label,
            String(part[key] ?? ""),
            [["", none], ...styles],
            (value) => edit(key, value),
          ),
        );
      }
    }
  }
  if ("order" in part) {
    fields.push(
      listControl(
        "order",
        t("fields.order", "Entries listed first, in order"),
        asList(part.order),
        (values) => edit("order", values),
      ),
      listControl(
        "hidden",
        t("fields.hidden", "Entries hidden"),
        asList(part.hidden),
        (values) => edit("hidden", values),
      ),
    );
  }
  return fields;
}

function asList(value: unknown): string[] {
  return Array.isArray(value) ? value.map(String) : [];
}

// With no part chosen: the settings of the screen that are not a place on the picture.
function screenFields(options: FieldsPanelOptions): HTMLElement[] {
  const screenPath = ["screens", options.screen];
  const screen = asObject(getAt(options.model, screenPath));
  if (screen === undefined) {
    return [
      note(
        t(
          "fields.none",
          "Choose a part on the picture or in the list to see its fields.",
        ),
      ),
    ];
  }
  const fields: HTMLElement[] = [
    note(
      t(
        "fields.none",
        "Choose a part on the picture or in the list to see its fields.",
      ),
    ),
  ];
  if (!options.editable) {
    return fields;
  }
  const heading = document.createElement("h3");
  heading.className = "fields__heading";
  heading.textContent = t("fields.screenHeading", "This screen");
  fields.push(heading);
  const demo = asObject(screen.demo);
  if (demo !== undefined) {
    const set = (key: string, value: unknown): void =>
      setValue(options, [...screenPath, "demo", key], value);
    fields.push(
      switchControl(
        "demo.enabled",
        t("fields.demoEnabled", "Demo when idle"),
        Boolean(demo.enabled),
        (value) => set("enabled", value),
      ),
      numberControl(
        "demo.idleMs",
        t("fields.demoIdle", "Idle time before the demo (ms)"),
        Number(demo.idleMs ?? 0),
        (value) => set("idleMs", value ?? 0),
        { integer: true },
      ),
      numberControl(
        "demo.fightMs",
        t("fields.demoFight", "Length of a demo fight (ms)"),
        Number(demo.fightMs ?? 0),
        (value) => set("fightMs", value ?? 0),
        { integer: true },
      ),
      switchControl(
        "demo.lifebar",
        t("fields.demoLifebar", "Show the lifebar in the demo"),
        Boolean(demo.lifebar),
        (value) => set("lifebar", value),
      ),
    );
  }
  const sort = asObject(screen.sort);
  if (sort !== undefined) {
    fields.push(
      selectControl(
        "sort.by",
        t("fields.sortBy", "Sort the list by"),
        String(sort.by ?? "folder"),
        [
          ["folder", t("sort.folder", "Folder")],
          ["displayName", t("sort.displayName", "Name")],
          ["author", t("sort.author", "Author")],
        ],
        (value) => setValue(options, [...screenPath, "sort", "by"], value),
      ),
      switchControl(
        "sort.descending",
        t("fields.sortDescending", "Largest first"),
        Boolean(sort.descending),
        (value) =>
          setValue(options, [...screenPath, "sort", "descending"], value),
      ),
    );
  }
  fields.push(...transitionFields(options, screenPath, "transition."));
  return fields;
}

// The character grid: how many cells, how big, how far apart.
function gridFields(
  part: PartNode,
  editable: boolean,
  edit: (key: string, value: unknown) => void,
): HTMLElement[] {
  if (!editable || typeof part.columns !== "number") {
    return [];
  }
  const cell = (
    Array.isArray(part.cellSize) ? part.cellSize : [0, 0]
  ) as number[];
  const gap = (Array.isArray(part.spacing) ? part.spacing : [0, 0]) as number[];
  const fields = [
    numberControl(
      "columns",
      t("fields.columns", "Columns"),
      part.columns,
      (value) => edit("columns", value ?? 1),
      { integer: true },
    ),
    numberControl(
      "rows",
      t("fields.rows", "Rows"),
      Number(part.rows ?? 1),
      (value) => edit("rows", value ?? 1),
      { integer: true },
    ),
    numberControl(
      "cellWidth",
      t("fields.cellWidth", "Cell width"),
      cell[0],
      (value) => edit("cellSize", [value ?? 1, cell[1]]),
    ),
    numberControl(
      "cellHeight",
      t("fields.cellHeight", "Cell height"),
      cell[1],
      (value) => edit("cellSize", [cell[0], value ?? 1]),
    ),
    numberControl(
      "gapX",
      t("fields.gapX", "Space between cells, across"),
      gap[0],
      (value) => edit("spacing", [value ?? 0, gap[1]]),
    ),
    numberControl(
      "gapY",
      t("fields.gapY", "Space between cells, down"),
      gap[1],
      (value) => edit("spacing", [gap[0], value ?? 0]),
    ),
  ];
  return pairFields(
    pairFields(
      pairFields(fields, "columns", "rows"),
      "cellWidth",
      "cellHeight",
    ),
    "gapX",
    "gapY",
  );
}

// A team menu side's count of fighters: where its icons start and how far apart they are.
function countFields(
  count: PartNode,
  options: FieldsPanelOptions,
  base: string[],
): HTMLElement[] {
  const edit = (key: string, value: unknown): void =>
    setValue(options, [...base, key], value);
  const fields = isPlaceable(count) ? placementFields(count, true, edit) : [];
  const gap = (Array.isArray(count.spacing) ? count.spacing : null) as
    | number[]
    | null;
  if (gap !== null) {
    fields.push(
      pairFieldsOf(
        numberControl(
          "countGapX",
          t("fields.countGapX", "Icons apart, across"),
          gap[0],
          (value) => edit("spacing", [value ?? 0, gap[1]]),
        ),
        numberControl(
          "countGapY",
          t("fields.countGapY", "Icons apart, down"),
          gap[1],
          (value) => edit("spacing", [gap[0], value ?? 0]),
        ),
      ),
    );
  }
  return fields;
}

function pairFieldsOf(a: HTMLElement, b: HTMLElement): HTMLElement {
  return pairFields(
    [a, b],
    String(a.dataset.field),
    String(b.dataset.field),
  )[0];
}
