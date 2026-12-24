// The transition of a screen or of an element: how it appears and how it leaves. Each side is an
// effect (fade, slide, scale) with its time, delay, easing and where it comes from. An effect is
// written whole, since the format needs its kind and its time together; "none" removes it.
import { t } from "../i18n/i18n.ts";
import { asObject, getAt } from "../model/edit-path.ts";
import { numberControl, selectControl } from "./controls.ts";
import { type FormContext, setValue } from "./form-context.ts";

const KINDS = ["none", "fade", "slide", "scale"];
const EASINGS = ["", "linear", "easeIn", "easeOut", "easeInOut"];
const SIDES = ["left", "right", "top", "bottom"];
const DEFAULT_MS = 300;

type Path = readonly string[];

/** The fields of the in and out effects of the transition at `base` ("transition" is a key of the node at `base`). */
export function transitionFields(
  context: FormContext,
  base: Path,
  prefix: string,
): HTMLElement[] {
  const fields: HTMLElement[] = [];
  for (const side of ["in", "out"] as const) {
    const path = [...base, "transition", side];
    const effect = asObject(getAt(context.model, path)) ?? {};
    const key = `${prefix}${side}`;
    const kind = String(effect.kind ?? "none");
    const label =
      side === "in"
        ? t("fields.transitionIn", "Appears: effect")
        : t("fields.transitionOut", "Leaves: effect");
    fields.push(
      selectControl(
        `${key}.kind`,
        label,
        kind,
        KINDS.map((k): [string, string] => [k, t(`effects.${k}`, k)]),
        (value) => {
          if (value === "none") {
            setValue(context, path, undefined);
          } else if (kind === "none") {
            setValue(context, path, {
              kind: value,
              ms: DEFAULT_MS,
              ...(value === "scale" ? { from: 0.8 } : {}),
              ...(value === "slide" ? { from: "left" } : {}),
            });
          } else {
            setValue(context, path, { ...effect, kind: value });
          }
        },
      ),
    );
    if (kind === "none") continue;
    fields.push(
      numberControl(
        `${key}.ms`,
        t("fields.transitionMs", "Time (ms)"),
        Number(effect.ms ?? 0),
        (value) => setValue(context, [...path, "ms"], value ?? 0),
        { integer: true },
      ),
      numberControl(
        `${key}.delayMs`,
        t("fields.transitionDelay", "Delay (ms)"),
        Number(effect.delayMs ?? 0),
        (value) => setValue(context, [...path, "delayMs"], value ?? 0),
        { integer: true },
      ),
      selectControl(
        `${key}.easing`,
        t("fields.transitionEasing", "Easing"),
        String(effect.easing ?? ""),
        EASINGS.map((e): [string, string] => [
          e,
          e === ""
            ? t("effects.easingDefault", "Ease out (default)")
            : t(`effects.${e}`, e),
        ]),
        (value) => setValue(context, [...path, "easing"], value),
      ),
    );
    if (kind === "slide") {
      fields.push(
        selectControl(
          `${key}.from`,
          t("fields.transitionFrom", "Comes from"),
          String(effect.from ?? "left"),
          SIDES.map((s): [string, string] => [s, t(`sides.${s}`, s)]),
          (value) => setValue(context, [...path, "from"], value),
        ),
      );
    }
    if (kind === "scale") {
      fields.push(
        numberControl(
          `${key}.from`,
          t("fields.transitionScale", "Starts at (share of its size)"),
          Number(effect.from ?? 0.8),
          (value) => setValue(context, [...path, "from"], value ?? 1),
        ),
      );
    }
  }
  return fields;
}
