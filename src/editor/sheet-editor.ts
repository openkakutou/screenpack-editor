// The editor of a sprite sheet: its frames (cut from the picture, moved, renamed, taken away, or made from
// a picture of the computer that is added to the sheet's own) and its animations (made of frames, their time,
// whether they loop). Every edit is one step; a name that cannot be used is said, in words, beside the form.
import { t } from "../i18n/i18n.ts";
import { readFileAsBytes } from "../input/screenpack-folder.ts";
import { asObject, getAt } from "../model/edit-path.ts";
import {
  fact,
  listControl,
  numberControl,
  pairControl,
  switchControl,
  textControl,
} from "./controls.ts";
import { replaceFileAndSet } from "./files.ts";
import { type FormContext, setValues } from "./form-context.ts";
import {
  type Outcome,
  addAnimation,
  cutFrame,
  deleteAnimation,
  deleteFrame,
  renameFrame,
  setAnimationFrames,
  setAnimationLoop,
  setAnimationTime,
  setFrameRect,
} from "./sheet-edits.ts";
import { sheetImagePath } from "./sheet-picker.ts";

export interface SheetEditorOptions extends FormContext {
  sheetPath: string;
  /** Draws the sheet's picture with another under it and gives the new picture and where the other is. The browser's canvas by default. */
  compose?: (
    sheet: Uint8Array,
    picture: Uint8Array,
  ) => Promise<{ bytes: Uint8Array; rect: [number, number, number, number] }>;
  /** The size of the sheet's picture, when it is known (to refuse a frame outside it). */
  pictureSize?: { width: number; height: number };
  /** The form changed what it shows: draw it again. */
  redraw(): void;
}

const REASONS: Record<string, string> = {
  empty:
    "Give it a name of letters, digits, spaces, dashes or dots, and at least one frame for an animation.",
  taken: "That name is already used on this sheet.",
  unknown: "That frame or animation is not on this sheet.",
  used: "It is shown by an animation or an element: change them first.",
  outside: "The frame must lie inside the sheet's picture and have a size.",
};

function reasonText(reason: string): string {
  return t(`sheet.reason.${reason}`, REASONS[reason] ?? reason);
}

/** The browser's canvas: the sheet's picture with the new one under it, as a PNG. */
export async function composeInBrowser(
  sheet: Uint8Array,
  picture: Uint8Array,
): Promise<{ bytes: Uint8Array; rect: [number, number, number, number] }> {
  const [base, added] = await Promise.all([
    createImageBitmap(new Blob([sheet as BlobPart])),
    createImageBitmap(new Blob([picture as BlobPart])),
  ]);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(base.width, added.width);
  canvas.height = base.height + added.height;
  const ctx = canvas.getContext("2d");
  if (ctx === null) throw new Error("no canvas");
  ctx.drawImage(base, 0, 0);
  ctx.drawImage(added, 0, base.height);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png"),
  );
  if (blob === null) throw new Error("the picture could not be written");
  return {
    bytes: new Uint8Array(await blob.arrayBuffer()),
    rect: [0, base.height, added.width, added.height],
  };
}

interface FrameMap {
  [name: string]: number[];
}

export function renderSheetEditor(
  root: HTMLElement,
  options: SheetEditorOptions,
): void {
  root.replaceChildren();
  const status = document.createElement("p");
  status.className = "sheet-editor__status";
  status.setAttribute("role", "status");
  const sheet = asObject(getAt(options.model, ["sheets", options.sheetPath]));
  if (sheet === undefined) {
    root.appendChild(
      fact(t("fields.sheet", "Sprite sheet"), options.sheetPath),
    );
    return;
  }
  const frames = asObject<FrameMap>(sheet.frames) ?? {};
  const animations =
    asObject<
      Record<
        string,
        {
          frames?: { frame: string; ms: number }[] | null;
          loop?: boolean | null;
        }
      >
    >(sheet.animations) ?? {};
  const apply = (outcome: Outcome): void => {
    if (!outcome.ok) {
      status.textContent = reasonText(outcome.reason);
      return;
    }
    status.textContent = "";
    if (outcome.changes.length > 0) {
      setValues(options, outcome.changes);
    }
    options.redraw();
  };

  const framesBox = document.createElement("div");
  framesBox.className = "sheet-editor__group";
  const framesTitle = document.createElement("h4");
  framesTitle.className = "fields__subheading";
  framesTitle.textContent = t("sheet.frames", "Frames");
  framesBox.appendChild(framesTitle);
  for (const name of Object.keys(frames).sort()) {
    const rect = frames[name];
    const row = document.createElement("div");
    row.className = "sheet-editor__row";
    row.dataset.frame = name;
    row.append(
      textControl(
        `frame.${name}.name`,
        t("sheet.frameName", "Frame name"),
        name,
        (value) =>
          apply(renameFrame(options.model, options.sheetPath, name, value)),
      ),
      pairControl(
        `frame.${name}.at`,
        t("sheet.frameAt", "Where in the picture"),
        [rect[0], rect[1]],
        (x, y) =>
          apply(
            setFrameRect(
              options.model,
              options.sheetPath,
              name,
              [x ?? 0, y ?? 0, rect[2], rect[3]],
              options.pictureSize,
            ),
          ),
        { firstLabel: "X", secondLabel: "Y", integer: true },
      ),
      pairControl(
        `frame.${name}.size`,
        t("sheet.frameSize", "Size in the picture"),
        [rect[2], rect[3]],
        (w, h) =>
          apply(
            setFrameRect(
              options.model,
              options.sheetPath,
              name,
              [rect[0], rect[1], w ?? 0, h ?? 0],
              options.pictureSize,
            ),
          ),
        {
          firstLabel: t("fields.width", "Width"),
          secondLabel: t("fields.height", "Height"),
          integer: true,
        },
      ),
      button(
        "delete-frame",
        t("sheet.deleteFrame", "Take this frame away"),
        () => apply(deleteFrame(options.model, options.sheetPath, name)),
      ),
    );
    framesBox.appendChild(row);
  }
  root.appendChild(framesBox);

  // A new frame cut from the picture, or a picture of the computer added to the sheet.
  let newName = "";
  let newRect: [number, number, number, number] = [0, 0, 16, 16];
  const cut = document.createElement("div");
  cut.className = "sheet-editor__row";
  cut.append(
    textControl(
      "newFrameName",
      t("sheet.newFrameName", "Name of a new frame"),
      "",
      (value) => {
        newName = value;
      },
    ),
    pairControl(
      "newFrameAt",
      t("sheet.frameAt", "Where in the picture"),
      [0, 0],
      (x, y) => {
        newRect = [x ?? 0, y ?? 0, newRect[2], newRect[3]];
      },
      { firstLabel: "X", secondLabel: "Y", integer: true },
    ),
    pairControl(
      "newFrameSize",
      t("sheet.frameSize", "Size in the picture"),
      [16, 16],
      (w, h) => {
        newRect = [newRect[0], newRect[1], w ?? 0, h ?? 0];
      },
      {
        firstLabel: t("fields.width", "Width"),
        secondLabel: t("fields.height", "Height"),
        integer: true,
      },
    ),
    button("cut-frame", t("sheet.cutFrame", "Cut this frame"), () =>
      apply(
        cutFrame(
          options.model,
          options.sheetPath,
          newName,
          newRect,
          options.pictureSize,
        ),
      ),
    ),
  );
  const addPicture = document.createElement("wuik-file-button");
  addPicture.setAttribute("accept", ".png,.webp");
  addPicture.dataset.field = "addPictureFrame";
  addPicture.textContent = t("sheet.addPicture", "Add a picture as a frame…");
  addPicture.addEventListener("wuik-files-selected", (event) => {
    const file = (event as CustomEvent<{ files: File[] }>).detail.files[0];
    if (file !== undefined)
      void addPictureAsFrame(options, file, newName, apply, status);
  });
  root.append(cut, addPicture);

  const animationsTitle = document.createElement("h4");
  animationsTitle.className = "fields__subheading";
  animationsTitle.textContent = t("sheet.animations", "Animations");
  root.appendChild(animationsTitle);
  for (const name of Object.keys(animations).sort()) {
    const animation = animations[name];
    const list = (animation.frames ?? []).map((entry) => entry.frame);
    const row = document.createElement("div");
    row.className = "sheet-editor__row";
    row.dataset.animation = name;
    const time = animation.frames?.[0]?.ms ?? 100;
    row.append(
      fact(t("sheet.animationName", "Animation"), name),
      listControl(
        `animation.${name}.frames`,
        t("sheet.animationFrames", "Frames, in order"),
        list,
        (ids) =>
          apply(
            setAnimationFrames(
              options.model,
              options.sheetPath,
              name,
              ids,
              time,
            ),
          ),
      ),
      numberControl(
        `animation.${name}.ms`,
        t("sheet.animationTime", "Time of each frame (ms)"),
        time,
        (value) =>
          apply(
            setAnimationTime(
              options.model,
              options.sheetPath,
              name,
              value ?? 100,
            ),
          ),
        { integer: true },
      ),
      switchControl(
        `animation.${name}.loop`,
        t("sheet.animationLoop", "Loops"),
        animation.loop !== false,
        (on) =>
          apply(setAnimationLoop(options.model, options.sheetPath, name, on)),
      ),
      button(
        "delete-animation",
        t("sheet.deleteAnimation", "Take this animation away"),
        () => apply(deleteAnimation(options.model, options.sheetPath, name)),
      ),
    );
    root.appendChild(row);
  }
  let animationName = "";
  let animationFrames: string[] = [];
  let animationTime = 100;
  const make = document.createElement("div");
  make.className = "sheet-editor__row";
  make.append(
    textControl(
      "newAnimationName",
      t("sheet.newAnimationName", "Name of a new animation"),
      "",
      (value) => {
        animationName = value;
      },
    ),
    listControl(
      "newAnimationFrames",
      t("sheet.animationFrames", "Frames, in order"),
      [],
      (ids) => {
        animationFrames = ids;
      },
    ),
    numberControl(
      "newAnimationTime",
      t("sheet.animationTime", "Time of each frame (ms)"),
      animationTime,
      (value) => {
        animationTime = value ?? 100;
      },
      { integer: true },
    ),
    button(
      "make-animation",
      t("sheet.makeAnimation", "Make this animation"),
      () =>
        apply(
          addAnimation(
            options.model,
            options.sheetPath,
            animationName,
            animationFrames,
            animationTime,
          ),
        ),
    ),
  );
  root.append(make, status);
}

function button(
  action: string,
  text: string,
  onClick: () => void,
): HTMLElement {
  const element = document.createElement("wuik-button");
  element.setAttribute("variant", "secondary");
  element.dataset.action = action;
  element.textContent = text;
  element.addEventListener("click", onClick);
  return element;
}

// A picture of the computer becomes a frame: the sheet's picture grows under it, the frame is the new part.
async function addPictureAsFrame(
  options: SheetEditorOptions,
  file: File,
  name: string,
  apply: (outcome: Outcome) => void,
  status: HTMLElement,
): Promise<void> {
  const frameName =
    name.trim() === "" ? file.name.replace(/\.[^.]+$/, "") : name;
  const taken = cutFrame(
    options.model,
    options.sheetPath,
    frameName,
    [0, 0, 1, 1],
  );
  if (!taken.ok) {
    apply(taken);
    return;
  }
  const sheet = asObject(getAt(options.model, ["sheets", options.sheetPath]));
  const imagePath = sheetImagePath(
    options.sheetPath,
    String(sheet?.image ?? ""),
  );
  const sheetBytes = options.files()[imagePath];
  if (sheetBytes === undefined) {
    status.textContent = t(
      "sheet.noPicture",
      "The sheet's picture is not in the folder.",
    );
    return;
  }
  try {
    const picture = await (options.readBytes ?? readFileAsBytes)(file);
    const composed = await (options.compose ?? composeInBrowser)(
      sheetBytes,
      picture,
    );
    replaceFileAndSet(
      options.stack,
      options.model,
      imagePath,
      composed.bytes,
      [
        [
          ["sheets", options.sheetPath, "frames", frameName.trim()],
          composed.rect,
        ],
      ],
      options.onEdited,
    );
    options.redraw();
  } catch (error) {
    status.textContent = t(
      "sheet.pictureFailed",
      "The picture could not be added: {{message}}",
      { message: error instanceof Error ? error.message : String(error) },
    );
  }
}
