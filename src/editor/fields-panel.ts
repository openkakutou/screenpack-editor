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
import {
  ANCHOR_NAMES,
  PART_NAMES,
  anchorLabel,
  partLabel,
} from "../shell/part-labels.ts";
import {
  colourControl,
  fact,
  fileControl,
  listControl,
  note,
  numberControl,
  onFileOfKind,
  opacityControl,
  pairControl,
  scopeFields,
  selectControl,
  switchControl,
  textControl,
} from "./controls.ts";
import {
  type ElementList,
  type PictureSize,
  addImageElement,
  addRectElement,
  addTextElement,
  canMove,
  elementAt,
  fillScreen,
  moveElement,
  removeAllElements,
  removeElement,
} from "./elements.ts";
import { ACCEPT } from "./files.ts";
import { foldedSection } from "./folded-section.ts";
import {
  type FormContext,
  addAndPoint,
  addSheetFromImage,
  decodedSize,
  setValue,
  setValues,
  styleIds,
} from "./form-context.ts";
import { renderSheetEditor } from "./sheet-editor.ts";
import { type Sheet, renderSheetPicker } from "./sheet-picker.ts";
import { transitionFields } from "./transition-fields.ts";

export interface FieldsPanelOptions extends FormContext {
  /** Chooses another part, or none: the element just added, or moved to another place of its list. */
  onSelect?: (id: string | null) => void;
  /** Where the part's place (anchor, pivot, position, size) goes when it is not in the column: under the picture. */
  placeHost?: HTMLElement;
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
  options.placeHost?.replaceChildren();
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
  if (options.editable && elementAt(id) !== null) {
    root.appendChild(elementActions(id, options, part));
  }
  const base = ["screens", ...id.split("/")];
  const at = (key: string): string[] => [...base, key];
  const edit = (key: string, value: unknown): void =>
    setValue(options, at(key), value);
  const editable = options.editable;

  // The fields in folded sections, as stage-editor's element panel: where the part is first, open; what it
  // looks like, its sprite sheet, its transition, its menu and its grid under it, folded until asked for.
  const content = contentFields(part, options, editable, at, edit);
  const section = (
    key: string,
    title: string,
    fields: HTMLElement[],
    open: boolean,
  ): void => {
    if (fields.length === 0) return;
    const folded = foldedSection(key, title, open, "fields__section");
    folded.body.append(...fields);
    root.appendChild(folded.details);
  };
  const place = isPlaceable(part) ? placementFields(part, editable, edit) : [];
  if (options.placeHost !== undefined) {
    options.placeHost.append(...place);
  } else {
    section("place", t("fields.sectionPlace", "Place"), place, true);
  }
  const placeIsInColumn = options.placeHost === undefined;
  section(
    "look",
    t("fields.sectionLook", "Look"),
    content.look,
    !placeIsInColumn,
  );
  section(
    "sprite",
    t("fields.sectionSprite", "Sprite sheet"),
    content.sprite,
    false,
  );
  if (editable && typeof part.sheet === "string" && part.sheet !== "") {
    const host = document.createElement("div");
    renderSheetEditor(host, {
      ...options,
      sheetPath: part.sheet,
      redraw: options.redraw ?? (() => undefined),
    });
    section(
      "sheetEdit",
      t("fields.sectionSheetEdit", "Edit the sprite sheet"),
      [host],
      false,
    );
  }
  section(
    "transition",
    t("fields.sectionTransition", "Transition"),
    content.transition,
    false,
  );
  section(
    "menu",
    t("fields.sectionMenu", "Menu"),
    menuFields(part, options, editable, edit),
    false,
  );
  section(
    "grid",
    t("fields.sectionGrid", "Grid"),
    gridFields(part, editable, edit),
    false,
  );
  elementSections(part, options, editable, base, "", section);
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
      if (editable) {
        for (const textKey of ["title", "enemyTitle"]) {
          const text = asObject<PartNode>((sub as PartNode)[textKey]);
          if (text === undefined) continue;
          const textBase = [...at(side), textKey];
          const textEdit = (key: string, value: unknown): void =>
            setValue(options, [...textBase, key], value);
          const styles = styleIds(options.model, options.screen).map(
            (id): [string, string] => [id, id],
          );
          const fields: HTMLElement[] = [
            ...(isPlaceable(text) ? placementFields(text, true, textEdit) : []),
            selectControl(
              "style",
              t("fields.style", "Text style"),
              String(text.style ?? ""),
              styles,
              (value) => textEdit("style", value),
            ),
          ];
          section(
            `${side}.${textKey}`,
            t(
              `parts.${textKey}`,
              textKey === "title" ? "Title" : "Opponent's title",
            ),
            scopeFields(fields, `${side}.${textKey}.`),
            false,
          );
        }
        elementSections(
          sub as PartNode,
          options,
          editable,
          [...at(side)],
          `${side}.`,
          section,
        );
      }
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
    pairControl(
      "offset",
      t("fields.position", "Position"),
      [offset[0], offset[1]],
      (across, down) => edit("offset", [across ?? 0, down ?? 0]),
      {
        firstLabel: t("fields.offsetX", "Across"),
        secondLabel: t("fields.offsetY", "Down"),
      },
    ),
  ];
  const size = sizeOf(part);
  if (size !== null) {
    fields.push(
      pairControl(
        "size",
        t("fields.size", "Size (empty follows the other side)"),
        [size[0], size[1]],
        (width, height) => edit("size", [width, height]),
        {
          firstLabel: t("fields.width", "Width"),
          secondLabel: t("fields.height", "Height"),
          nullable: true,
        },
      ),
    );
  }
  return fields;
}

interface Groups {
  look: HTMLElement[];
  sprite: HTMLElement[];
  transition: HTMLElement[];
}

function contentFields(
  part: PartNode,
  options: FieldsPanelOptions,
  editable: boolean,
  at: (key: string) => string[],
  edit: (key: string, value: unknown) => void,
): Groups {
  const fields: HTMLElement[] = [];
  const sprite: HTMLElement[] = [];
  const transition: HTMLElement[] = [];
  const styles = styleIds(options.model, options.screen).map(
    (style): [string, string] => [style, style],
  );
  const isShape = part.type === "image" || part.type === "rect";
  if (typeof part.text === "string" && !isShape) {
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
    return { look: fields, sprite, transition };
  }
  if (part.type === "image" && typeof part.image === "string") {
    // A still picture takes the place of the sprite sheet: an element shows one or the other.
    const noSheet: [string[], unknown][] = [];
    if (typeof part.sheet === "string" && part.sheet !== "") {
      for (const key of ["sheet", "frame", "animation"]) {
        noSheet.push([at(key), undefined]);
      }
    }
    fields.push(
      fileControl(
        "image",
        t("fields.image", "Image"),
        "image",
        part.image,
        options.files(),
        (path) => setValues(options, [[at("image"), path], ...noSheet]),
        (file) => {
          void addAndPoint(options, "image", file, at("image"), noSheet);
        },
      ),
    );
  }
  const element = at("").slice(0, -1);
  if (typeof part.sheet === "string" && part.sheet !== "") {
    sprite.push(...sheetFields(part, options, at));
  } else if (part.type === "image") {
    sprite.push(...newSheetFields(options, element));
  }
  if (part.type === "image" && !part.sheet) {
    fields.push(...tileFields(part, edit));
  }
  if (part.type === "rect") {
    fields.push(
      colourControl(
        "color",
        t("fields.colour", "Colour"),
        String(part.color ?? "#ffffff"),
        (value) => edit("color", value),
      ),
      numberControl(
        "radius",
        t("fields.radius", "Round corners (units)"),
        Number(part.radius ?? 0),
        (value) => edit("radius", Math.max(0, value ?? 0)),
      ),
    );
  }
  if (part.type !== undefined) {
    transition.push(...transitionFields(options, element, "transition."));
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
  if (part.type !== undefined) {
    fields.push(
      switchControl(
        "visible",
        t("fields.visible", "Shown"),
        part.visible !== false,
        (shown) => {
          // Shown is the format's default, written as nothing.
          if (shown) edit("visible", undefined);
          else edit("visible", false);
        },
      ),
    );
  }
  // The game says which side won on three screens only: elsewhere an element with a side is never drawn.
  const ofScreen = elementAt(element.slice(1).join("/")) !== null;
  const saysSide = SIDE_SCREENS.includes(options.screen) && ofScreen;
  if (saysSide || (typeof part.side === "string" && part.side !== "")) {
    fields.push(
      selectControl(
        "side",
        t("fields.shownFor", "Shown for"),
        typeof part.side === "string" ? part.side : "",
        [
          ["", t("fields.shownForAny", "Every case")],
          ["p1", t("fields.shownForP1", "When player 1 won or continues")],
          ["p2", t("fields.shownForP2", "When player 2 won or continues")],
        ],
        (value) => edit("side", value === "" ? undefined : value),
      ),
    );
  }
  return { look: fields, sprite, transition };
}

// How a still picture fills its size: once, or repeated and moving.
function tileFields(
  part: PartNode,
  edit: (key: string, value: unknown) => void,
): HTMLElement[] {
  const tile = String(part.tile || "none");
  const fields = [
    selectControl(
      "tile",
      t("fields.tile", "Repeated"),
      tile,
      [
        ["none", t("tiles.none", "No: stretched to its size")],
        ["x", t("tiles.x", "Across")],
        ["y", t("tiles.y", "Down")],
        ["both", t("tiles.both", "Across and down")],
      ],
      (value) => {
        if (value === "none") edit("tile", undefined);
        else edit("tile", value);
      },
    ),
  ];
  if (tile === "none") return fields;
  const scroll = (
    Array.isArray(part.scroll) ? part.scroll : [0, 0]
  ) as number[];
  fields.push(
    pairControl(
      "scroll",
      t("fields.scroll", "Moves by (units a second)"),
      [scroll[0], scroll[1]],
      (across, down) => {
        if (!across && !down) edit("scroll", undefined);
        else edit("scroll", [across ?? 0, down ?? 0]);
      },
      {
        firstLabel: t("fields.offsetX", "Across"),
        secondLabel: t("fields.offsetY", "Down"),
      },
    ),
  );
  return fields;
}

function actionButton(
  action: string,
  text: string,
  onClick: () => void,
): HTMLElement {
  const button = document.createElement("wuik-button");
  button.setAttribute("variant", "secondary");
  button.dataset.action = action;
  button.textContent = text;
  button.addEventListener("click", onClick);
  return button;
}

// What can be done with an element of the screen's own, over its fields: take it away, change what it is
// drawn over, make it cover the screen.
function elementActions(
  id: string,
  options: FieldsPanelOptions,
  part: PartNode,
): HTMLElement {
  const row = document.createElement("div");
  row.className = "fields__actions";
  row.append(
    actionButton("remove-element", t("elements.remove", "Take away"), () => {
      removeElement(options, id);
      options.onSelect?.(null);
    }),
  );
  for (const [action, text, by] of [
    ["element-back", t("elements.back", "Send back"), -1],
    ["element-forward", t("elements.forward", "Bring forward"), 1],
  ] as const) {
    const button = actionButton(action, text, () => {
      const moved = moveElement(options, id, by);
      if (moved !== null) options.onSelect?.(moved);
    });
    button.toggleAttribute("disabled", !canMove(options.model, id, by));
    row.append(button);
  }
  if (part.type !== "text") {
    row.append(
      actionButton("fill-screen", t("elements.fill", "Fill the screen"), () => {
        void fill(id, options, part);
      }),
    );
  }
  return row;
}

async function fill(
  id: string,
  options: FieldsPanelOptions,
  part: PartNode,
): Promise<void> {
  const bytes = options.files()[String(part.image ?? "")];
  let picture: PictureSize | null = null;
  // A repeated picture has no proportions to keep.
  if (bytes !== undefined && !part.tile) {
    picture = await decodedSize(bytes);
  }
  fillScreen(options, id, picture);
  options.redraw?.();
}

// The ways to put something of one's own on the screen, and to start it from nothing.
function newElementFields(options: FieldsPanelOptions): HTMLElement[] {
  let list: ElementList = "background";
  const where = selectControl(
    "newElementList",
    t("elements.where", "Where"),
    list,
    [
      ["background", t("elements.behind", "Behind the screen's parts")],
      ["foreground", t("elements.inFront", "In front of the screen's parts")],
    ],
    (value) => {
      list = value as ElementList;
    },
  );
  const refused = document.createElement("p");
  refused.className = "control-file__refused";
  refused.setAttribute("role", "alert");
  const picture = document.createElement("wuik-file-button");
  picture.setAttribute("accept", ACCEPT.image);
  picture.dataset.field = "addPicture";
  picture.textContent = t("elements.addPicture", "Add a picture…");
  onFileOfKind(picture, "image", refused, (file) => {
    addImageElement(options, options.screen, list, file).then(
      (id) => options.onSelect?.(id),
      () => {
        refused.textContent = t(
          "elements.unreadable",
          "{{name}} cannot be read as a picture.",
          { name: file.name },
        );
      },
    );
  });
  const row = document.createElement("div");
  row.className = "fields__actions";
  row.append(
    picture,
    actionButton("add-rect", t("elements.addRect", "Add a rectangle"), () =>
      options.onSelect?.(addRectElement(options, options.screen, list)),
    ),
    actionButton("add-text", t("elements.addText", "Add a text"), () =>
      options.onSelect?.(
        addTextElement(
          options,
          options.screen,
          list,
          t("elements.newText", "New text"),
        ),
      ),
    ),
    actionButton(
      "remove-all-elements",
      t("elements.removeAll", "Take them all away"),
      () => {
        removeAllElements(options, options.screen, list);
        options.redraw?.();
      },
    ),
  );
  return [where, row, refused];
}

// The screenpack's own name, author and version.
function packFields(options: FieldsPanelOptions): HTMLElement[] {
  const labels: [string, string][] = [
    ["name", t("pack.name", "Name")],
    ["author", t("pack.author", "Author")],
    ["version", t("pack.version", "Version")],
  ];
  return labels.map(([key, label]) =>
    textControl(
      `pack.${key}`,
      label,
      String(options.model[key] ?? ""),
      (value) => {
        // The format takes no empty one: the box goes back to what it was.
        if (value.trim() === "") {
          options.redraw?.();
          return;
        }
        setValue(options, [key], value.trim());
      },
    ),
  );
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
  const refused = document.createElement("p");
  refused.className = "control-file__refused";
  refused.setAttribute("role", "alert");
  onFileOfKind(add, "image", refused, (file) => {
    void addSheetFromImage(options, name, file, element);
  });
  return [input, add, refused];
}

/** The one menu whose `order` and `hidden` the game reads (seen in the game: docs/fidelity.md). */
const TEAM_MENU = "characterSelect/teamMenu";
/** The screens on which the game says which side won or continues. */
const SIDE_SCREENS = ["results", "continue", "victory"];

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
      note(entriesNote(options.id)),
    );
  }
  return fields;
}

// What the two lists of entries do in the game: a menu's entries are named in no other place.
function entriesNote(id: string | null): string {
  if (id === TEAM_MENU) {
    return t(
      "fields.teamEntries",
      "The entries are named single, simul, turns and tag.",
    );
  }
  return t(
    "fields.entriesNotUsed",
    "The game does not use these two lists on this screen yet: it shows its own entries in its own order.",
  );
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
  const pack = foldedSection(
    "pack",
    t("pack.heading", "This screenpack"),
    false,
    "fields__section",
  );
  pack.body.append(...packFields(options));
  fields.push(pack.details);
  if (!options.editable) {
    return fields;
  }
  const heading = document.createElement("h3");
  heading.className = "fields__heading";
  heading.textContent = t("fields.screenHeading", "This screen");
  fields.push(heading, ...newElementFields(options));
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
  return [
    pairControl(
      "gridShape",
      t("fields.gridShape", "Grid"),
      [part.columns, Number(part.rows ?? 1)],
      (columns, rows) => {
        edit("columns", columns ?? 1);
        edit("rows", rows ?? 1);
      },
      {
        firstLabel: t("fields.columns", "Columns"),
        secondLabel: t("fields.rows", "Rows"),
        integer: true,
      },
    ),
    pairControl(
      "cellSize",
      t("fields.cellSize", "Cell size"),
      [cell[0], cell[1]],
      (width, height) => edit("cellSize", [width ?? 1, height ?? 1]),
      {
        firstLabel: t("fields.width", "Width"),
        secondLabel: t("fields.height", "Height"),
      },
    ),
    pairControl(
      "cellGap",
      t("fields.cellGap", "Space between cells"),
      [gap[0], gap[1]],
      (across, down) => edit("spacing", [across ?? 0, down ?? 0]),
      {
        firstLabel: t("fields.offsetX", "Across"),
        secondLabel: t("fields.offsetY", "Down"),
      },
    ),
  ];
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
      pairControl(
        "countGap",
        t("fields.countGap", "Icons apart"),
        [gap[0], gap[1]],
        (across, down) => edit("spacing", [across ?? 0, down ?? 0]),
        {
          firstLabel: t("fields.offsetX", "Across"),
          secondLabel: t("fields.offsetY", "Down"),
        },
      ),
    );
  }
  return fields;
}

// The elements a part holds (a grid's cells, a cursor, a scrollbar's track, an icon): each folded under its name,
// with what an element has to say about itself (its look, its sprite sheet, its transition). Where they are is
// the part's business, not theirs.
function elementSections(
  part: PartNode,
  options: FieldsPanelOptions,
  editable: boolean,
  base: string[],
  prefix: string,
  section: (
    key: string,
    title: string,
    fields: HTMLElement[],
    open: boolean,
  ) => void,
): void {
  if (!editable) return;
  for (const [name, value] of Object.entries(part)) {
    const child = asObject<PartNode>(value);
    if (child === undefined || typeof child.type !== "string") continue;
    const childBase = [...base, name];
    const at = (key: string): string[] => [...childBase, key];
    const groups = contentFields(child, options, true, at, (key, next) =>
      setValue(options, at(key), next),
    );
    section(
      `el.${prefix}${name}`,
      t(`parts.${name}`, PART_NAMES[name] ?? name),
      scopeFields(
        [...groups.look, ...groups.sprite, ...groups.transition],
        `${prefix}${name}.`,
      ),
      false,
    );
  }
}
