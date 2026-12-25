// The way in on the launch screen and in the "Open another" dialog: a drop zone for the screenpack's
// folder, and the game's default screenpack as a second way to start. What is wrong with a folder
// is said in its own words with every file and line, never as a bare "failed".
import type { WuikFileDropZoneElement } from "@openkakutou/web-ui-kit";
import { onLocaleChange, t } from "../i18n/i18n.ts";
import { renderProblems } from "../shell/problems-list.ts";
import type { GatheredFile } from "./folder-entries.ts";
import { createNewScreenpack } from "./new-screenpack.ts";
import {
  type OpenOptions,
  type OpenOutcome,
  openDefaultScreenpack,
  openScreenpackFolder,
} from "./open-screenpack.ts";

export interface ScreenpackInputOptions {
  /** A screenpack opened (the document store holds it). */
  onOpened(): void;
  openOptions?: OpenOptions;
}

function gatheredFilesFrom(detail: {
  files: File[];
  paths?: string[];
}): GatheredFile[] {
  return detail.files.map((file, index) => ({
    file,
    relativePath: detail.paths?.[index] ?? file.name,
  }));
}

function outcomeText(outcome: OpenOutcome): string {
  switch (outcome.status) {
    case "opened":
      return "";
    case "no-name":
      return t("input.noName", "Give the new screenpack a name first.");
    case "empty":
      return t("input.empty", "That folder is empty.");
    case "no-screenpack":
      return t(
        "input.noScreenpack",
        "No screenpack.json in that folder. A screenpack is a folder with a screenpack.json at its top.",
      );
    case "other-format":
      return t(
        "input.otherFormat",
        "{{file}} is a MUGEN or Ikemen GO screenpack. This editor makes OpenKakutou screenpacks, another format: it cannot open or convert that one.",
        { file: outcome.file },
      );
    case "several":
      return t(
        "input.several",
        "That folder holds several screenpacks: {{roots}}. Open one of them.",
        { roots: outcome.roots.join(", ") },
      );
    case "read-error":
      return t("input.readError", "A file could not be read: {{message}}", {
        message: outcome.message,
      });
    case "refused":
      return t("input.refused", "This screenpack cannot be opened:");
  }
}

/** Renders the input into `root`, replacing its content. */
export function renderScreenpackInput(
  root: HTMLElement,
  options: ScreenpackInputOptions,
): () => void {
  root.replaceChildren();
  const panel = document.createElement("div");
  panel.className = "screenpack-input";

  const label = document.createElement("span");
  label.className = "screenpack-input__label";
  const hint = document.createElement("span");
  hint.className = "screenpack-input__hint";
  const dropZone = document.createElement(
    "wuik-file-drop-zone",
  ) as unknown as WuikFileDropZoneElement;
  dropZone.className = "screenpack-input__dropzone";
  dropZone.setAttribute("directory", "");
  dropZone.append(label, hint);

  const or = document.createElement("p");
  or.className = "screenpack-input__or";
  const defaultButton = document.createElement("wuik-button");
  defaultButton.setAttribute("variant", "secondary");
  defaultButton.dataset.action = "start-default";

  const newName = document.createElement("wuik-text-input") as HTMLElement & {
    value: string;
  };
  newName.className = "screenpack-input__new-name";
  newName.dataset.field = "newScreenpackName";
  const createButton = document.createElement("wuik-button");
  createButton.setAttribute("variant", "secondary");
  createButton.dataset.action = "create-screenpack";

  const status = document.createElement("div");
  status.className = "screenpack-input__status";
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  const message = document.createElement("p");
  message.className = "screenpack-input__message";
  const problems = document.createElement("div");
  status.append(message, problems);

  panel.append(dropZone, or, defaultButton, newName, createButton, status);
  root.appendChild(panel);

  let last: OpenOutcome | null = null;
  let busy = false;

  function translate(): void {
    label.textContent = t(
      "input.folderLabel",
      "Open a screenpack folder (the one with screenpack.json in it)",
    );
    hint.textContent = t("input.dropHint", "…or drag and drop it here");
    or.textContent = t("input.or", "or");
    defaultButton.textContent = t(
      "input.startDefault",
      "Start from the game's default screenpack",
    );
    newName.setAttribute(
      "label",
      t("input.newName", "Or name a new screenpack, made from the default one"),
    );
    createButton.textContent = t("input.create", "Create it");
    message.textContent = busy
      ? t("input.reading", "Reading the screenpack…")
      : last === null
        ? ""
        : outcomeText(last);
  }

  async function run(open: () => Promise<OpenOutcome>): Promise<void> {
    busy = true;
    last = null;
    problems.replaceChildren();
    translate();
    dropZone.toggleAttribute("disabled", true);
    defaultButton.toggleAttribute("disabled", true);
    const outcome = await open();
    busy = false;
    last = outcome;
    dropZone.toggleAttribute("disabled", false);
    defaultButton.toggleAttribute("disabled", false);
    translate();
    if (outcome.status === "opened") {
      options.onOpened();
      return;
    }
    status.classList.add("screenpack-input__status--error");
    if (outcome.status === "refused") {
      renderProblems(problems, outcome.problems);
      if (outcome.problems.length === 0) {
        problems.textContent = outcome.message;
      }
    }
  }

  dropZone.addEventListener("wuik-files-selected", (event) => {
    const detail = (event as CustomEvent<{ files: File[]; paths?: string[] }>)
      .detail;
    void run(() =>
      openScreenpackFolder(gatheredFilesFrom(detail), options.openOptions),
    );
  });
  newName.addEventListener("wuik-change", (event) => {
    newName.value = (event as CustomEvent<{ value: string }>).detail.value;
  });
  createButton.addEventListener("click", () => {
    void run(() =>
      createNewScreenpack({ name: newName.value }, options.openOptions),
    );
  });
  defaultButton.addEventListener(
    "click",
    () => void run(() => openDefaultScreenpack(options.openOptions)),
  );

  translate();
  return onLocaleChange(translate);
}
