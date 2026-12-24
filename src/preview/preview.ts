// The picture: a screen of the model drawn by the library onto a canvas, with the parts that can
// be chosen on it (click, Tab), outlined, moved (drag, arrow keys) and resized (the corner), each
// gesture one step of the shared history. The picture follows the pointer while it drags; the
// model is edited live and the step is recorded when the gesture ends.
import type { CommandStack } from "@openkakutou/web-ui-kit";
import {
  commitMove,
  commitResize,
  nudgeOfKey,
  nudgePart,
} from "../editor/part-edits.ts";
import {
  type Size,
  findPart,
  isPlaceable,
  resizeFromCorner,
  roundUnits,
  setOffset,
  setSize,
  sizeOf,
} from "../model/parts.ts";
import type { ScreenpackBridgeOptions } from "../wasm/screenpack-bridge.ts";
import { type DrawState, drawScreen } from "../wasm/screenpack-bridge.ts";
import type {
  DrawPart,
  Drawing,
  FileMap,
  Model,
  Problem,
  ScreenName,
} from "../wasm/types.ts";
import type { AssetStore } from "./asset-store.ts";
import {
  cornerHandle,
  hitTest,
  nextPart,
  pixelsToUnits,
} from "./interaction.ts";
import { paintDrawing } from "./painter.ts";

/** What the picture shows the screen at: the whole of every transition has played. */
const ELAPSED_MS = 5000;
/** The corner handle's size, in CSS pixels. */
const HANDLE_PX = 12;

export interface PreviewContext {
  /** The model being edited, and the files its assets are in; `null` before a screenpack is open. */
  current(): { model: Model; assetFiles: FileMap; assets: AssetStore } | null;
  /** Whether the screen is the person's own, so its parts can be edited. */
  isEditable(screen: ScreenName): boolean;
  stack: CommandStack;
  /** The model changed (live, or by a recorded step): the fields and the unsaved mark follow. */
  onEdited(): void;
  /** The chosen part changed (or none). */
  onSelect(id: string | null): void;
  /** The parts of the drawing changed, after each draw. */
  onParts(parts: DrawPart[]): void;
  /** The library could not draw. */
  onProblem(error: string, problems: Problem[]): void;
  bridgeOptions?: ScreenpackBridgeOptions;
  draw?: typeof drawScreen;
  devicePixelRatio?: () => number;
}

export interface PreviewHandle {
  element: HTMLElement;
  setScreen(screen: ScreenName): void;
  /** The state the screen is shown in (title phase, players on the select). */
  setState(state: DrawState): void;
  /** The picture's proportion, width over height. */
  setAspect(ratio: number): void;
  select(id: string | null): void;
  selected(): string | null;
  parts(): DrawPart[];
  /** Draws again (the model changed, a picture arrived). */
  refresh(): Promise<void>;
  dispose(): void;
}

type Gesture =
  | {
      kind: "move";
      id: string;
      startX: number;
      startY: number;
      from: [number, number];
    }
  | { kind: "resize"; id: string; startX: number; startY: number; from: Size };

export function createPreview(context: PreviewContext): PreviewHandle {
  const frame = document.createElement("div");
  frame.className = "preview__frame";
  frame.tabIndex = 0;
  frame.setAttribute("role", "application");
  const canvas = document.createElement("canvas");
  canvas.className = "preview__canvas";
  const outline = document.createElement("div");
  outline.className = "preview__outline";
  outline.hidden = true;
  const handle = document.createElement("div");
  handle.className = "preview__handle";
  handle.hidden = true;
  frame.append(canvas, outline, handle);

  const draw = context.draw ?? drawScreen;
  let screen: ScreenName = "title";
  let selected: string | null = null;
  let drawing: Drawing | null = null;
  let state: DrawState = {};
  let gesture: Gesture | null = null;
  let token = 0;
  let pending: Promise<void> | null = null;
  let again = false;

  const dpr = (): number =>
    context.devicePixelRatio?.() ?? Math.min(2, window.devicePixelRatio || 1);

  function sizeCanvas(): { width: number; height: number } {
    const scale = dpr();
    const width = Math.max(1, Math.round(frame.clientWidth * scale));
    const height = Math.max(1, Math.round(frame.clientHeight * scale));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    return { width, height };
  }

  function placeOutline(): void {
    const part = drawing?.parts.find((candidate) => candidate.id === selected);
    if (part === undefined) {
      outline.hidden = true;
      handle.hidden = true;
      return;
    }
    const scale = 1 / dpr();
    outline.hidden = false;
    outline.style.left = `${part.x * scale}px`;
    outline.style.top = `${part.y * scale}px`;
    outline.style.width = `${part.w * scale}px`;
    outline.style.height = `${part.h * scale}px`;
    const current = context.current();
    const resizable =
      current !== null &&
      context.isEditable(screen) &&
      sizeOf(findPart(current.model, part.id)) !== null;
    handle.hidden = !resizable;
    if (resizable) {
      const box = cornerHandle(part, HANDLE_PX * dpr());
      handle.style.left = `${box.x * scale}px`;
      handle.style.top = `${box.y * scale}px`;
    }
  }

  async function drawOnce(): Promise<void> {
    const current = context.current();
    if (current === null) {
      return;
    }
    const { width, height } = sizeCanvas();
    const mine = ++token;
    const result = await draw(
      current.assetFiles,
      current.model,
      screen,
      width,
      height,
      ELAPSED_MS,
      state,
      context.bridgeOptions,
    );
    if (mine !== token) {
      return;
    }
    if (!result.ok) {
      context.onProblem(result.error, result.problems);
      return;
    }
    drawing = result.drawing;
    await current.assets.prepare(result.drawing);
    if (mine !== token) {
      return;
    }
    const ctx = canvas.getContext("2d");
    if (ctx !== null) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      paintDrawing(ctx, result.drawing, current.assets);
    }
    placeOutline();
    context.onParts(result.drawing.parts);
  }

  // One draw at a time: while one runs, further requests fold into a single one after it.
  function refresh(): Promise<void> {
    if (pending !== null) {
      again = true;
      return pending;
    }
    pending = (async () => {
      do {
        again = false;
        await drawOnce();
      } while (again);
      pending = null;
    })();
    return pending;
  }

  function select(id: string | null): void {
    if (selected === id) {
      return;
    }
    selected = id;
    placeOutline();
    context.onSelect(id);
  }

  function pointOf(event: PointerEvent): { x: number; y: number } {
    const box = frame.getBoundingClientRect();
    return {
      x: ((event.clientX - box.left) * canvas.width) / (box.width || 1),
      y: ((event.clientY - box.top) * canvas.height) / (box.height || 1),
    };
  }

  function editablePart(id: string) {
    const current = context.current();
    if (current === null || !context.isEditable(screen)) {
      return undefined;
    }
    return findPart(current.model, id);
  }

  frame.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || drawing === null) {
      return;
    }
    frame.focus();
    const point = pointOf(event);
    if (event.target === handle && selected !== null) {
      const part = editablePart(selected);
      const size = sizeOf(part);
      if (size !== null) {
        gesture = {
          kind: "resize",
          id: selected,
          startX: point.x,
          startY: point.y,
          from: size,
        };
        frame.setPointerCapture?.(event.pointerId);
      }
      return;
    }
    const hit = hitTest(drawing.parts, point.x, point.y);
    select(hit?.id ?? null);
    if (hit === undefined) {
      return;
    }
    const part = editablePart(hit.id);
    if (isPlaceable(part)) {
      gesture = {
        kind: "move",
        id: hit.id,
        startX: point.x,
        startY: point.y,
        from: [...(part.offset as [number, number])] as [number, number],
      };
      frame.setPointerCapture?.(event.pointerId);
    }
  });

  frame.addEventListener("pointermove", (event) => {
    const current = context.current();
    if (gesture === null || current === null) {
      return;
    }
    const point = pointOf(event);
    const dx = pixelsToUnits(point.x - gesture.startX, canvas.height);
    const dy = pixelsToUnits(point.y - gesture.startY, canvas.height);
    const part = findPart(current.model, gesture.id);
    if (part === undefined) {
      return;
    }
    if (gesture.kind === "move") {
      setOffset(part, [
        roundUnits(gesture.from[0] + dx),
        roundUnits(gesture.from[1] + dy),
      ]);
    } else {
      setSize(part, gesture.from);
      resizeFromCorner(part, dx, dy);
    }
    context.onEdited();
    void refresh();
  });

  function endGesture(): void {
    const current = context.current();
    const ended = gesture;
    gesture = null;
    if (ended === null || current === null) {
      return;
    }
    const part = findPart(current.model, ended.id);
    if (part === undefined) {
      return;
    }
    if (ended.kind === "move") {
      commitMove(
        context.stack,
        current.model,
        ended.id,
        ended.from,
        [...(part.offset as [number, number])] as [number, number],
        context.onEdited,
      );
    } else {
      const to = sizeOf(part);
      if (to !== null) {
        commitResize(
          context.stack,
          current.model,
          ended.id,
          ended.from,
          to,
          context.onEdited,
        );
      }
    }
  }

  frame.addEventListener("pointerup", endGesture);
  frame.addEventListener("pointercancel", endGesture);

  function cancelGesture(): void {
    const current = context.current();
    const ended = gesture;
    gesture = null;
    if (ended === null || current === null) {
      return;
    }
    const part = findPart(current.model, ended.id);
    if (ended.kind === "move") setOffset(part, ended.from);
    else setSize(part, ended.from);
    context.onEdited();
    void refresh();
  }

  frame.addEventListener("keydown", (event) => {
    const current = context.current();
    if (event.key === "Escape") {
      if (gesture !== null) {
        cancelGesture();
      } else {
        select(null);
      }
      return;
    }
    if (
      event.key === "Tab" &&
      !event.ctrlKey &&
      !event.altKey &&
      !event.metaKey
    ) {
      const ids = (drawing?.parts ?? []).map((part) => part.id);
      const target = nextPart(ids, selected, event.shiftKey);
      if (target !== null) {
        event.preventDefault();
        select(target);
      } else {
        select(null);
      }
      return;
    }
    const nudge = nudgeOfKey(event.key, event.shiftKey);
    if (
      nudge === null ||
      selected === null ||
      current === null ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey
    ) {
      return;
    }
    event.preventDefault();
    if (isPlaceable(editablePart(selected))) {
      nudgePart(
        context.stack,
        current.model,
        selected,
        nudge.dx,
        nudge.dy,
        () => {
          context.onEdited();
          void refresh();
        },
      );
    }
  });

  const observer = new ResizeObserver(() => void refresh());
  observer.observe(frame);

  return {
    element: frame,
    setScreen(next) {
      screen = next;
      selected = null;
      drawing = null;
      placeOutline();
      context.onSelect(null);
      void refresh();
    },
    setState(next) {
      state = next;
      void refresh();
    },
    setAspect(ratio) {
      frame.style.setProperty("--ratio", String(ratio));
      void refresh();
    },
    select,
    selected: () => selected,
    parts: () => drawing?.parts ?? [],
    refresh,
    dispose() {
      observer.disconnect();
    },
  };
}
