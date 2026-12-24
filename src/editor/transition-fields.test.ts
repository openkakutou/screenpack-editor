import "@openkakutou/web-ui-kit";
import { CommandStack } from "@openkakutou/web-ui-kit";
import { describe, expect, it, vi } from "vitest";
import { getAt } from "../model/edit-path.ts";
import type { Model } from "../wasm/types.ts";
import { transitionFields } from "./transition-fields.ts";

function context(model: Model) {
  return {
    model,
    stack: new CommandStack(),
    onEdited: vi.fn(),
    files: () => ({}),
  };
}

function change(fields: HTMLElement[], key: string, detail: unknown): void {
  const field = fields.find((f) => f.dataset.field === key);
  if (field === undefined) throw new Error(`no field ${key}`);
  field.dispatchEvent(
    new CustomEvent("wuik-change", { detail, bubbles: true }),
  );
}

const base = ["screens", "title", "logo"];

describe("transitionFields", () => {
  it("shows no more than the kind for a side with no effect", () => {
    const model: Model = {
      name: "x",
      fonts: {},
      screens: { title: { logo: { transition: null } } },
    };

    const fields = transitionFields(context(model), base, "t.");

    expect(fields.map((f) => f.dataset.field)).toEqual([
      "t.in.kind",
      "t.out.kind",
    ]);
  });

  it("writes a new effect whole: its kind with a time, as the format needs", () => {
    const model: Model = {
      name: "x",
      fonts: {},
      screens: { title: { logo: { transition: null } } },
    };
    const ctx = context(model);

    change(transitionFields(ctx, base, "t."), "t.in.kind", { value: "fade" });

    expect(getAt(model, [...base, "transition", "in"])).toEqual({
      kind: "fade",
      ms: 300,
    });
  });

  it("starts a slide from the left and a scale at 0.8", () => {
    const model: Model = {
      name: "x",
      fonts: {},
      screens: { title: { logo: { transition: null } } },
    };
    const ctx = context(model);

    change(transitionFields(ctx, base, "t."), "t.in.kind", { value: "slide" });
    change(transitionFields(ctx, base, "t."), "t.out.kind", { value: "scale" });

    expect(getAt(model, [...base, "transition", "in", "from"])).toBe("left");
    expect(getAt(model, [...base, "transition", "out", "from"])).toBe(0.8);
  });

  it("shows time, delay and easing for an effect, and edits each; 'none' takes the effect away and undo brings it back", () => {
    const model: Model = {
      name: "x",
      fonts: {},
      screens: {
        title: {
          logo: { transition: { in: { kind: "fade", ms: 250 }, out: null } },
        },
      },
    };
    const ctx = context(model);
    const fields = transitionFields(ctx, base, "t.");

    expect(fields.map((f) => f.dataset.field)).toEqual([
      "t.in.kind",
      "t.in.ms",
      "t.in.delayMs",
      "t.in.easing",
      "t.out.kind",
    ]);
    change(fields, "t.in.ms", { value: "500" });
    expect(getAt(model, [...base, "transition", "in", "ms"])).toBe(500);
    change(fields, "t.in.kind", { value: "none" });
    expect(getAt(model, [...base, "transition", "in"])).toBeUndefined();
    ctx.stack.undo();
    expect(getAt(model, [...base, "transition", "in", "kind"])).toBe("fade");
  });
});
