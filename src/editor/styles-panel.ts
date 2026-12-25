// The text styles of the screenpack (the root file's and each screen's own): choose one, change its
// font, size, colour, alignment, outline and shadow, and see a sample of it at the size the picture
// has. Every field is a step of the shared history; the picture follows.
import { t } from "../i18n/i18n.ts";
import { colourParts } from "../model/colours.ts";
import { asObject, getAt } from "../model/edit-path.ts";
import {
  colourControl,
  fact,
  note,
  numberControl,
  onFileOfKind,
  pairControl,
  selectControl,
  switchControl,
  textControl,
} from "./controls.ts";
import { ACCEPT } from "./files.ts";
import { type FormContext, addFontAndUse, setValue } from "./form-context.ts";

export interface StylesPanelView {
  /** The style being edited, as "root:<id>" or "screen:<id>". */
  chosen: string | null;
}

export interface StylesPanelOptions extends FormContext {
  screen: string;
  view: StylesPanelView;
  /** The CSS font family the font id is loaded under, `undefined` while it is not loaded. */
  family(fontId: string): string | undefined;
  /** How many CSS pixels a unit of the format is on the picture. */
  unitPx(): number;
  /** Asks for a font to be loaded, then draws the panel again. */
  ensureFont(fontId: string): void;
  /** The panel changed what it shows (a style chosen, one added): draw it again. */
  redraw(): void;
}

type StyleRef = { scope: "root" | "screen"; id: string };

function parse(chosen: string | null): StyleRef | null {
  if (chosen === null) return null;
  const [scope, ...rest] = chosen.split(":");
  if ((scope !== "root" && scope !== "screen") || rest.length === 0)
    return null;
  return { scope, id: rest.join(":") };
}

function stylePath(ref: StyleRef, screen: string): string[] {
  if (ref.scope === "root") return ["textStyles", ref.id];
  return ["screens", screen, "textStyles", ref.id];
}

function idsAt(options: StylesPanelOptions, path: string[]): string[] {
  const styles = getAt(options.model, path);
  return typeof styles === "object" && styles !== null
    ? Object.keys(styles).sort()
    : [];
}

/** Every style a screen can use, each with the place it is in. */
export function allStyles(
  options: Pick<StylesPanelOptions, "model" | "screen">,
): { key: string; text: string }[] {
  const own = idsAt(options as StylesPanelOptions, [
    "screens",
    options.screen,
    "textStyles",
  ]).map((id) => ({
    key: `screen:${id}`,
    text: t("styles.ofScreen", "{{id}} (this screen)", { id }),
  }));
  const root = idsAt(options as StylesPanelOptions, ["textStyles"]).map(
    (id) => ({ key: `root:${id}`, text: id }),
  );
  return [...root, ...own];
}

const ALIGNS = ["left", "center", "right"];

export function renderStylesPanel(
  root: HTMLElement,
  options: StylesPanelOptions,
): void {
  root.replaceChildren();
  const choices = allStyles(options);
  if (choices.length === 0) {
    root.appendChild(
      note(t("styles.none", "This screenpack has no text style yet.")),
    );
  } else {
    if (
      parse(options.view.chosen) === null ||
      !choices.some((c) => c.key === options.view.chosen)
    ) {
      options.view.chosen = choices[0].key;
    }
    root.appendChild(
      selectControl(
        "styleChoice",
        t("styles.choose", "Text style"),
        options.view.chosen ?? "",
        choices.map((c): [string, string] => [c.key, c.text]),
        (value) => {
          options.view.chosen = value;
          options.redraw();
        },
      ),
    );
  }
  const ref = parse(options.view.chosen);
  if (ref !== null) {
    root.append(...styleForm(options, ref));
  }
  root.appendChild(addStyleForm(options));
}

function styleForm(options: StylesPanelOptions, ref: StyleRef): HTMLElement[] {
  const base = stylePath(ref, options.screen);
  const style = asObject(getAt(options.model, base)) ?? {};
  const set = (key: string, value: unknown): void =>
    setValue(options, [...base, key], value);
  const fonts = Object.keys(options.model.fonts).sort();
  const outline = asObject<{ color?: string; width?: number }>(style.outline);
  const shadow = asObject<{ color?: string; offset?: [number, number] }>(
    style.shadow,
  );
  const fields: HTMLElement[] = [
    sample(options, style),
    fontControl(options, base, String(style.font ?? ""), fonts, set),
    numberControl(
      "size",
      t("styles.size", "Size (units of the picture's height)"),
      Number(style.size ?? 0),
      (value) => set("size", value ?? 0),
    ),
    colourControl(
      "color",
      t("styles.colour", "Colour"),
      String(style.color ?? "#ffffff"),
      (value) => set("color", value),
    ),
    selectControl(
      "align",
      t("styles.align", "Alignment"),
      String(style.align || "left"),
      ALIGNS.map((a): [string, string] => [a, t(`styles.align.${a}`, a)]),
      (value) => set("align", value),
    ),
    switchControl(
      "uppercase",
      t("styles.uppercase", "Capital letters"),
      Boolean(style.uppercase),
      (value) => set("uppercase", value),
    ),
    switchControl(
      "outline",
      t("styles.outline", "Outline"),
      outline !== undefined,
      (on) => set("outline", on ? { color: "#000000", width: 0.2 } : undefined),
    ),
  ];
  if (outline !== undefined) {
    fields.push(
      colourControl(
        "outline.color",
        t("styles.outlineColour", "Outline colour"),
        String(outline.color ?? "#000000"),
        (value) => set("outline", { ...outline, color: value }),
      ),
      numberControl(
        "outline.width",
        t("styles.outlineWidth", "Outline width"),
        Number(outline.width ?? 0),
        (value) => set("outline", { ...outline, width: value ?? 0 }),
      ),
    );
  }
  const fit = asObject<{ width?: number; minSize?: number }>(style.fit);
  fields.push(
    switchControl(
      "fit",
      t("styles.fit", "Fit to a width"),
      fit !== undefined,
      (on) =>
        set(
          "fit",
          on
            ? {
                width: 40,
                minSize: Math.max(
                  1,
                  Math.round(Number(style.size ?? 3) * 0.7 * 10) / 10,
                ),
              }
            : undefined,
        ),
    ),
  );
  if (fit !== undefined) {
    fields.push(
      numberControl(
        "fit.width",
        t("styles.fitWidth", "Width (units)"),
        Number(fit.width ?? 0),
        (value) => set("fit", { ...fit, width: value ?? 0 }),
      ),
      numberControl(
        "fit.minSize",
        t("styles.fitMinSize", "Smallest size (units)"),
        Number(fit.minSize ?? 0),
        (value) => set("fit", { ...fit, minSize: value ?? 0 }),
      ),
    );
  }
  fields.push(
    switchControl(
      "shadow",
      t("styles.shadow", "Shadow"),
      shadow !== undefined,
      (on) =>
        set(
          "shadow",
          on ? { color: "#00000080", offset: [0.2, 0.2] } : undefined,
        ),
    ),
  );
  if (shadow !== undefined) {
    const offset = shadow.offset ?? [0, 0];
    fields.push(
      colourControl(
        "shadow.color",
        t("styles.shadowColour", "Shadow colour"),
        String(shadow.color ?? "#00000080"),
        (value) => set("shadow", { ...shadow, color: value }),
      ),
      pairControl(
        "shadow.offset",
        t("styles.shadowOffset", "Shadow offset"),
        [offset[0], offset[1]],
        (across, down) =>
          set("shadow", { ...shadow, offset: [across ?? 0, down ?? 0] }),
        {
          firstLabel: t("styles.shadowX", "Across"),
          secondLabel: t("styles.shadowY", "Down"),
        },
      ),
    );
  }
  if (ref.scope === "screen") {
    fields.push(
      fact(
        t("styles.where", "Where"),
        t("styles.screenOnly", "Only this screen's own parts use it"),
      ),
    );
  }
  return fields;
}

/** A line of text in the style, at the size it has on the picture. */
function sample(
  options: StylesPanelOptions,
  style: Record<string, unknown>,
): HTMLElement {
  const box = document.createElement("div");
  box.className = "styles__sample";
  box.dataset.field = "sample";
  const fontId = String(style.font ?? "");
  const family = options.family(fontId);
  if (family === undefined && fontId !== "") {
    options.ensureFont(fontId);
  }
  const unit = options.unitPx();
  const text = document.createElement("span");
  text.textContent = t("styles.sample", "The quick brown fox");
  const colour = colourParts(String(style.color ?? "#ffffff"));
  text.style.fontFamily = family === undefined ? "" : `"${family}"`;
  text.style.fontSize = `${Math.max(8, Number(style.size ?? 3) * unit)}px`;
  text.style.color = `${colour.hex}`;
  text.style.opacity = String(colour.alpha);
  text.style.textAlign = String(style.align || "left");
  text.style.textTransform = style.uppercase ? "uppercase" : "none";
  const outline = asObject<{ color?: string; width?: number }>(style.outline);
  if (outline !== undefined) {
    text.style.setProperty(
      "-webkit-text-stroke",
      `${Number(outline.width ?? 0) * unit * 2}px ${colourParts(String(outline.color ?? "#000000")).hex}`,
    );
    text.style.setProperty("paint-order", "stroke fill");
  }
  const shadow = asObject<{ color?: string; offset?: [number, number] }>(
    style.shadow,
  );
  if (shadow !== undefined) {
    const offset = shadow.offset ?? [0, 0];
    text.style.textShadow = `${offset[0] * unit}px ${offset[1] * unit}px 0 ${colourParts(String(shadow.color ?? "#00000080")).hex}`;
  }
  box.appendChild(text);
  return box;
}

function addStyleForm(options: StylesPanelOptions): HTMLElement {
  const wrap = document.createElement("div");
  wrap.className = "styles__add";
  let name = "";
  const input = textControl(
    "newStyle",
    t("styles.newName", "Name of a new style"),
    "",
    (value) => {
      name = value.trim();
    },
  );
  const button = document.createElement("wuik-button");
  button.setAttribute("variant", "secondary");
  button.dataset.action = "add-style";
  button.textContent = t("styles.add", "Add a style");
  button.addEventListener("click", () => {
    const font = Object.keys(options.model.fonts)[0] ?? "";
    if (
      name === "" ||
      getAt(options.model, ["textStyles", name]) !== undefined
    ) {
      return;
    }
    setValue(options, ["textStyles", name], {
      font,
      size: 3,
      color: "#ffffff",
    });
    options.view.chosen = `root:${name}`;
    options.redraw();
  });
  wrap.append(input, button);
  return wrap;
}

/** The style's font: chosen among the screenpack's fonts, or a font file added from the computer. */
function fontControl(
  options: StylesPanelOptions,
  base: string[],
  value: string,
  fonts: string[],
  set: (key: string, value: unknown) => void,
): HTMLElement {
  const wrap = document.createElement("div");
  wrap.className = "control-file styles__font";
  wrap.dataset.field = "font";
  const select = selectControl(
    "font-choice",
    t("styles.font", "Font"),
    value,
    fonts.map((f): [string, string] => [f, f]),
    (chosen) => set("font", chosen),
  );
  select.removeAttribute("data-field");
  const add = document.createElement("wuik-file-button");
  add.setAttribute("accept", ACCEPT.font);
  add.textContent = t("controls.addFile", "Add…");
  add.setAttribute(
    "aria-label",
    t("styles.addFont", "Add a font file from your computer"),
  );
  const refused = document.createElement("p");
  refused.className = "control-file__refused";
  refused.setAttribute("role", "alert");
  onFileOfKind(add, "font", refused, (file) => {
    void addFontAndUse(options, file, [...base, "font"]);
  });
  wrap.append(select, add, refused);
  return wrap;
}
