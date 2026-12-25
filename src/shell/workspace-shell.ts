// The workspace: a toolbar over three panes: the screens (and the parts of the one shown), the
// picture, and the fields of the chosen part. See .ux/screens/workspace.md.
import type { WuikLocaleSwitcherElement } from "@openkakutou/web-ui-kit";
import { commandStack } from "../document/command-stack-store.ts";
import {
  getScreenpackDocument,
  hasUnsavedScreenpackChanges,
  notifyScreenpackDocumentChanged,
  onScreenpackDocumentChange,
} from "../document/screenpack-document-store.ts";
import { focusField } from "../editor/controls.ts";
import { ELEMENT_LISTS, elementAt, elementsOf } from "../editor/elements.ts";
import { renderFieldsPanel } from "../editor/fields-panel.ts";
import type { FormContext } from "../editor/form-context.ts";
import { makeScreenMine } from "../editor/make-mine.ts";
import {
  type FileWriter,
  type SaveOutcome,
  forgetFolder,
  pageWriter,
  saveCurrentScreenpack,
} from "../editor/save.ts";
import { renderSoundsPanel } from "../editor/sounds-panel.ts";
import {
  type StylesPanelView,
  renderStylesPanel,
} from "../editor/styles-panel.ts";
import {
  type UndoRedoControlsHandle,
  renderUndoRedoControls,
} from "../editor/undo-redo-controls.ts";
import { getI18n, onLocaleChange, t } from "../i18n/i18n.ts";
import type { OpenOptions } from "../input/open-screenpack.ts";
import { renderScreenpackInput } from "../input/screenpack-input-view.ts";
import { asObject } from "../model/edit-path.ts";
import { findPart } from "../model/parts.ts";
import { AssetStore } from "../preview/asset-store.ts";
import { type PreviewHandle, createPreview } from "../preview/preview.ts";
import { appShortcutManager } from "../shortcuts/app-shortcut-manager.ts";
import { handleAppShortcutKeydown } from "../shortcuts/app-shortcuts.ts";
import { bindShortcutLabel } from "../shortcuts/shortcut-label.ts";
import { renderShortcutsPanelSection } from "../shortcuts/shortcuts-panel-section.ts";
import type { ScreenpackBridgeOptions } from "../wasm/screenpack-bridge.ts";
import {
  type DrawPart,
  type FileMap,
  type Model,
  SCREEN_NAMES,
  type ScreenName,
} from "../wasm/types.ts";
import {
  type DefaultPack,
  loadDefaultPack,
  pictureFiles,
} from "./default-pack.ts";
import { APP_TITLE } from "./launch-screen.ts";
import { partLabel, screenTitle } from "./part-labels.ts";
import { locateProblem } from "./problem-target.ts";
import { type ProblemActions, renderProblems } from "./problems-list.ts";
import { stateChoices, stateLabel, stateOf } from "./screen-state.ts";
import { createThemeSwitch } from "./theme.ts";

export interface WorkspaceShellOptions {
  /** Forwarded to the folder input of the "Open another" dialog; injectable for testing. */
  openOptions?: OpenOptions;
  bridgeOptions?: ScreenpackBridgeOptions;
  /** Where a save's changed files go; the page's own (a folder, or downloads) by default. */
  writer?: FileWriter;
}

export interface WorkspaceHandle {
  /** A screenpack was opened: start over with the one in the store. */
  showScreenpack(): void;
  /** Stops listening to the page and to the store. */
  dispose(): void;
}

/** How long the replay of a screen's transitions lasts, and the end of the time slider: past it, every transition is over. */
const REPLAY_MS = 2000;

let currentDispose: (() => void) | undefined;

/** A pane's title: one line of text, no box. */
function heading(): HTMLElement {
  const title = document.createElement("h2");
  title.className = "workspace__title";
  return title;
}

/** Puts the focus on a list row's own button: the row is a host, which has no focus of its own. */
function focusRow(row: HTMLElement | null): void {
  const button = row?.shadowRoot?.querySelector("button") ?? row;
  button?.focus();
}

function textButton(
  variant: string,
  action: string,
  text: string,
): HTMLElement {
  const button = document.createElement("wuik-button");
  button.setAttribute("variant", variant);
  button.dataset.action = action;
  button.textContent = text;
  return button;
}

export function renderWorkspaceShell(
  root: HTMLElement,
  version: string,
  options: WorkspaceShellOptions,
): WorkspaceHandle {
  currentDispose?.();
  root.replaceChildren();
  const stops: (() => void)[] = [];
  const shell = document.createElement("wuik-app-shell");

  // --- Toolbar --------------------------------------------------------------
  const toolbar = document.createElement("wuik-toolbar");
  toolbar.slot = "toolbar";
  toolbar.setAttribute("role", "banner");
  const toolbarRow = document.createElement("div");
  toolbarRow.className = "workspace__toolbar";

  const brand = document.createElement("div");
  brand.className = "workspace__brand";
  const title = document.createElement("h1");
  title.className = "app-title";
  title.textContent = APP_TITLE;
  const versionLabel = document.createElement("span");
  versionLabel.className = "app-version";
  versionLabel.textContent = `v${version}`;
  brand.append(title, versionLabel);

  const file = document.createElement("div");
  file.className = "workspace__file";
  const fileName = document.createElement("span");
  fileName.className = "workspace__file-name";
  const fileState = document.createElement("wuik-tag");
  fileState.className = "workspace__file-state";
  file.append(fileName, fileState);

  const actions = document.createElement("div");
  actions.className = "workspace__actions";
  const undoRedoHost = document.createElement("div");
  undoRedoHost.className = "app-undo-redo";
  const undoRedo: UndoRedoControlsHandle = renderUndoRedoControls(undoRedoHost);
  const openButton = textButton(
    "secondary",
    "open-screenpack",
    t("shell.openAnother", "Open another screenpack…"),
  );
  const saveButton = textButton("primary", "save", t("actions.save", "Save"));
  const shortcutsButton = textButton(
    "ghost",
    "show-shortcuts",
    t("shell.shortcuts", "Shortcuts"),
  );
  const localeSwitcher = document.createElement(
    "wuik-locale-switcher",
  ) as unknown as WuikLocaleSwitcherElement;
  localeSwitcher.className = "locale-switcher";
  localeSwitcher.i18n = getI18n();
  actions.append(
    undoRedoHost,
    openButton,
    saveButton,
    shortcutsButton,
    createThemeSwitch(),
    localeSwitcher,
  );

  stops.push(
    bindShortcutLabel(
      undoRedo.undoButton,
      appShortcutManager,
      "undo",
      t("actions.undo", "Undo"),
    ),
    bindShortcutLabel(
      undoRedo.redoButton,
      appShortcutManager,
      "redo",
      t("actions.redo", "Redo"),
    ),
    bindShortcutLabel(
      saveButton,
      appShortcutManager,
      "save-export",
      t("actions.save", "Save"),
    ),
  );
  toolbarRow.append(brand, file, actions);
  toolbar.appendChild(toolbarRow);
  shell.appendChild(toolbar);

  // --- Panes ---------------------------------------------------------------
  const main = document.createElement("main");
  main.className = "workspace";

  const listPane = document.createElement("div");
  listPane.className = "workspace__lists workspace__pane";
  const screensHeader = heading();
  const screensList = document.createElement("div");
  screensList.className = "workspace__screens";
  screensList.setAttribute("role", "list");
  listPane.append(screensHeader, screensList);

  const previewPane = document.createElement("div");
  previewPane.className = "workspace__preview workspace__pane";
  const previewHeader = heading();
  const stageStatus = document.createElement("p");
  stageStatus.className = "workspace__stage-status";
  stageStatus.setAttribute("role", "status");
  const stage = document.createElement("div");
  stage.className = "workspace__stage";
  const stageNotes = document.createElement("div");
  stageNotes.className = "workspace__stage-notes";
  const controls = document.createElement("div");
  controls.className = "workspace__controls";
  const aspectSelect = document.createElement("wuik-select");
  aspectSelect.className = "workspace__control";
  for (const value of ["16:9", "4:3"]) {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = value;
    aspectSelect.appendChild(option);
  }
  const stateSelect = document.createElement("wuik-select");
  stateSelect.className = "workspace__control";
  controls.append(aspectSelect, stateSelect);
  // Under the picture: the time the screen is shown at (a transition seen part-way) and a replay of them.
  const timeline = document.createElement("div");
  timeline.className = "workspace__timeline";
  const replayButton = textButton(
    "secondary",
    "replay",
    t("shell.replay", "Replay the transitions"),
  );
  const timeSlider = document.createElement("wuik-slider") as HTMLElement & {
    value: number;
  };
  timeSlider.className = "workspace__time";
  timeSlider.dataset.field = "time";
  timeSlider.setAttribute("min", "0");
  timeSlider.setAttribute("max", String(REPLAY_MS));
  timeSlider.setAttribute("step", "10");
  timeSlider.setAttribute("value", String(REPLAY_MS));
  timeline.append(replayButton, timeSlider);
  // Also under the picture: where the chosen part is (its anchor, position and size), to type a number
  // next to the part it moves.
  const placeHost = document.createElement("div");
  placeHost.className = "workspace__place";
  placeHost.setAttribute("role", "group");
  previewPane.append(
    previewHeader,
    controls,
    stage,
    timeline,
    placeHost,
    stageStatus,
    stageNotes,
  );

  const fieldsPane = document.createElement("div");
  fieldsPane.className = "workspace__fields workspace__pane";
  const fieldsHeader = heading();
  const fieldsBody = document.createElement("div");
  fieldsBody.className = "workspace__fields-body";
  const stylesBody = document.createElement("div");
  stylesBody.className = "workspace__fields-body";
  const soundsBody = document.createElement("div");
  soundsBody.className = "workspace__fields-body";
  // The right column has three tabs: the fields of the chosen part (or the screen), the text styles,
  // and the sounds. Each is a form of the same kind.
  const sideTabs = document.createElement("wuik-tabs") as HTMLElement & {
    select(index: number): void;
  };
  sideTabs.className = "workspace__side-tabs";
  const fieldsTab = document.createElement("wuik-tab-panel");
  fieldsTab.className = "workspace__tab";
  fieldsTab.appendChild(fieldsBody);
  const stylesTab = document.createElement("wuik-tab-panel");
  stylesTab.className = "workspace__tab";
  stylesTab.appendChild(stylesBody);
  const soundsTab = document.createElement("wuik-tab-panel");
  soundsTab.className = "workspace__tab";
  soundsTab.appendChild(soundsBody);
  sideTabs.append(fieldsTab, stylesTab, soundsTab);
  fieldsPane.append(fieldsHeader, sideTabs);

  main.append(listPane, previewPane, fieldsPane);
  const notice = document.createElement("div");
  notice.className = "workspace__notice";
  notice.setAttribute("role", "status");
  const frame = document.createElement("div");
  frame.className = "workspace__frame";
  frame.append(notice, main);
  shell.appendChild(frame);

  // --- Dialogs ---------------------------------------------------------------
  const discardDialog = document.createElement("wuik-dialog");
  const discardHeading = document.createElement("span");
  discardHeading.slot = "heading";
  const discardText = document.createElement("p");
  const discardActions = document.createElement("div");
  discardActions.className = "workspace__dialog-actions";
  const keepButton = textButton(
    "secondary",
    "keep-editing",
    t("shell.discard.keep", "Keep editing"),
  );
  const discardButton = textButton(
    "primary",
    "discard-changes",
    t("shell.discard.discard", "Discard and open"),
  );
  discardActions.append(keepButton, discardButton);
  discardDialog.append(discardHeading, discardText, discardActions);

  const openDialog = document.createElement("wuik-dialog");
  const openHeading = document.createElement("span");
  openHeading.slot = "heading";
  const openBody = document.createElement("div");
  openDialog.append(openHeading, openBody);

  const shortcutsHost = document.createElement("div");
  const shortcutsPanel = renderShortcutsPanelSection(
    shortcutsHost,
    appShortcutManager,
  );
  const shortcutsDialog = document.createElement("wuik-dialog");
  const shortcutsHeading = document.createElement("span");
  shortcutsHeading.slot = "heading";
  shortcutsDialog.append(shortcutsHeading, shortcutsHost);

  shell.append(openDialog, discardDialog, shortcutsDialog);
  root.appendChild(shell);

  // --- State --------------------------------------------------------------
  let screen: ScreenName = SCREEN_NAMES[0];
  let parts: DrawPart[] = [];
  let selected: string | null = null;
  let assets: AssetStore | null = null;
  let assetFiles: FileMap = {};
  let assetFilesSource: FileMap | null = null;
  let defaultReady = false;

  function isEditable(name: ScreenName): boolean {
    return !(getScreenpackDocument()?.fromDefault.includes(name) ?? false);
  }

  function currentFiles(): FileMap {
    const doc = getScreenpackDocument();
    if (doc === null) return {};
    if (assetFilesSource !== doc.files) {
      assetFilesSource = doc.files;
      assetFiles = pictureFiles(doc.files);
    }
    return assetFiles;
  }

  let defaultPack: DefaultPack | null = null;

  // A problem the library reports opens the screen, the part and the field it is about.
  const problemActions: ProblemActions = {
    canOpen(problem) {
      const doc = getScreenpackDocument();
      return doc !== null && locateProblem(problem, doc.model) !== null;
    },
    open(problem) {
      const doc = getScreenpackDocument();
      const target = doc === null ? null : locateProblem(problem, doc.model);
      if (target === null) return;
      if (target.tab === "fields") {
        if (target.screen !== screen) chooseScreen(target.screen);
        preview.select(target.partId);
        sideTabs.select(0);
        showFields();
        focusField(fieldsBody, target.field);
      } else if (target.tab === "styles") {
        if (target.screen !== undefined && target.screen !== screen)
          chooseScreen(target.screen);
        stylesView.chosen = target.styleKey;
        sideTabs.select(1);
        showFields();
        focusField(stylesBody, target.field);
      } else {
        sideTabs.select(2);
        showFields();
        focusField(soundsBody, target.field);
      }
    },
  };

  const preview: PreviewHandle = createPreview({
    current() {
      const doc = getScreenpackDocument();
      if (doc === null || assets === null || !defaultReady) return null;
      return { model: doc.model, assetFiles: currentFiles(), assets };
    },
    isEditable,
    stack: commandStack,
    onEdited() {
      afterEdit();
      showFields();
    },
    onSelect(id) {
      selected = id;
      showFields();
      markSelectedPart();
      describeSelection();
    },
    onParts(next) {
      parts = next;
      showParts();
    },
    onProblem(error, problems) {
      const text = document.createElement("p");
      text.textContent = t(
        "shell.drawFailed",
        "The picture could not be drawn: {{error}}",
        { error },
      );
      const list = document.createElement("div");
      renderProblems(list, problems, problemActions);
      showNotice(text, list);
    },
    bridgeOptions: options.bridgeOptions,
  });
  stage.appendChild(preview.element);
  stops.push(() => preview.dispose());

  function afterEdit(): void {
    undoRedo.refresh();
    showFileState();
    void preview.refresh();
  }

  function showFileState(): void {
    const doc = getScreenpackDocument();
    fileName.textContent = doc?.model.name ?? "";
    const dirty = hasUnsavedScreenpackChanges();
    file.dataset.state = dirty ? "unsaved" : "saved";
    fileState.hidden = !dirty;
    fileState.textContent = dirty ? t("shell.unsaved", "Unsaved changes") : "";
  }

  // The screens, each followed, for the one shown, by its parts: a part belongs to its screen.
  function showScreens(): void {
    // The list is drawn again after every choice and every picture: the row that has the focus keeps it.
    const focused = screensList.contains(document.activeElement)
      ? (document.activeElement?.closest("wuik-list-row") as HTMLElement | null)
      : null;
    const keep =
      focused === null
        ? null
        : { screen: focused.dataset.screen, part: focused.dataset.part };
    screensList.replaceChildren();
    const doc = getScreenpackDocument();
    for (const name of SCREEN_NAMES) {
      const row = document.createElement("wuik-list-row");
      row.setAttribute("role", "listitem");
      row.dataset.screen = name;
      if (name === screen) row.setAttribute("selected", "");
      const label = document.createElement("span");
      label.textContent = screenTitle(name);
      row.appendChild(label);
      // Only a screen taken from the default screenpack carries a tag: "own" is what most are.
      if (doc?.fromDefault.includes(name) ?? false) {
        const tag = document.createElement("wuik-tag");
        tag.slot = "end";
        tag.dataset.source = "default";
        tag.textContent = t("screens.fromDefault", "Default");
        row.appendChild(tag);
      }
      row.addEventListener("click", () => chooseScreen(name));
      screensList.appendChild(row);
      if (name === screen) {
        for (const { id, shown } of partsOfScreen()) {
          screensList.appendChild(partRow(id, shown));
        }
      }
    }
    if (keep !== null) {
      const selector =
        keep.part !== undefined
          ? `[data-part="${keep.part}"]`
          : `[data-screen="${keep.screen}"]`;
      focusRow(
        screensList.querySelector<HTMLElement>(`wuik-list-row${selector}`),
      );
    }
  }

  // The parts of the screen shown, in the order they are drawn: every element of its own, those the picture
  // does not show too (hidden, or of the side that lost), and the parts the game fills as drawn.
  function partsOfScreen(): { id: string; shown: boolean }[] {
    const drawn = parts.map((part) => part.id);
    const model = getScreenpackDocument()?.model;
    const own = model?.screens[screen];
    if (model === undefined || !own || !isEditable(screen)) {
      return drawn.map((id) => ({ id, shown: true }));
    }
    const [behind, inFront] = ELEMENT_LISTS.map((list) =>
      elementsOf(model, screen, list).map((_, i) => `${screen}/${list}/${i}`),
    );
    const filled = drawn.filter((id) => elementAt(id) === null);
    const hidden = Object.entries(own)
      .filter(([, value]) => asObject(value)?.visible === false)
      .map(([key]) => `${screen}/${key}`);
    return [...behind, ...filled, ...hidden, ...inFront].map((id) => ({
      id,
      shown: drawn.includes(id),
    }));
  }

  function partRow(id: string, shown: boolean): HTMLElement {
    const row = document.createElement("wuik-list-row");
    row.className = "workspace__part";
    row.setAttribute("role", "listitem");
    row.dataset.part = id;
    row.textContent = partLabel(id);
    if (!shown) {
      const tag = document.createElement("wuik-tag");
      tag.slot = "end";
      tag.textContent = t("parts.notShown", "Not shown");
      row.appendChild(tag);
    }
    if (id === selected) row.setAttribute("selected", "");
    row.addEventListener("click", () => preview.select(id));
    return row;
  }

  function showParts(): void {
    showScreens();
  }

  function markSelectedPart(): void {
    for (const row of screensList.querySelectorAll<HTMLElement>(
      "wuik-list-row[data-part]",
    )) {
      row.toggleAttribute("selected", row.dataset.part === selected);
    }
  }

  function formContext(model: Model): FormContext {
    return {
      model,
      stack: commandStack,
      onEdited: afterEdit,
      files: () => getScreenpackDocument()?.files ?? {},
      redraw: showFields,
    };
  }

  const stylesView: StylesPanelView = { chosen: null };

  function showFields(): void {
    const doc = getScreenpackDocument();
    if (doc === null) return;
    // An undo took away the element that was chosen.
    if (
      selected !== null &&
      elementAt(selected) !== null &&
      isEditable(screen) &&
      findPart(doc.model, selected) === undefined
    ) {
      preview.select(null);
      return;
    }
    const context = formContext(doc.model);
    renderFieldsPanel(fieldsBody, {
      ...context,
      id: selected,
      screen,
      editable: isEditable(screen),
      placeHost,
      onSelect(id) {
        // The same id can be another element now (the one after the one taken away).
        preview.select(null);
        preview.select(id);
        showFields();
        showScreens();
      },
    });
    renderStylesPanel(stylesBody, {
      ...context,
      screen,
      view: stylesView,
      family: (fontId) => assets?.loadedFamily(0, fontId),
      unitPx: () => preview.element.clientHeight / 100,
      ensureFont: (fontId) => {
        void assets?.ensureFont(0, fontId).then((loaded) => {
          if (loaded) showFields();
        });
      },
      redraw: showFields,
    });
    renderSoundsPanel(soundsBody, context);
  }

  // A switch changes which fields a form has: draw the forms again, the focus kept where it was.
  function showFieldsKeepingFocus(): void {
    const active = document.activeElement?.closest(
      "[data-field]",
    ) as HTMLElement | null;
    const key = active?.dataset.field;
    showFields();
    if (key !== undefined) {
      focusField(fieldsPane, key);
    }
  }
  fieldsPane.addEventListener("wuik-change", (event) => {
    if ((event.target as HTMLElement).tagName === "WUIK-SWITCH") {
      queueMicrotask(showFieldsKeepingFocus);
    }
  });

  function describeSelection(): void {
    const doc = getScreenpackDocument();
    if (selected === null || doc === null) {
      stageStatus.textContent = "";
      return;
    }
    const part = findPart(doc.model, selected);
    const offset =
      part !== undefined && Array.isArray(part.offset) ? part.offset : null;
    if (offset === null) {
      stageStatus.textContent = partLabel(selected);
      return;
    }
    stageStatus.textContent = t(
      "shell.selection",
      "{{part}}: {{x}} across, {{y}} down",
      {
        part: partLabel(selected),
        x: String(offset[0]),
        y: String(offset[1]),
      },
    );
  }

  function chooseScreen(name: ScreenName): void {
    screen = name;
    selected = null;
    showScreens();
    showStageNotes();
    showStateControl();
    preview.setScreen(name);
  }

  // What a screen can be shown as: the title before and after "press start", the select with one
  // player or two. Other screens have a single state.
  let stateValue = "";
  function showStateControl(): void {
    stateSelect.replaceChildren();
    stateValue = "";
    const choices = stateChoices(screen);
    stateSelect.hidden = choices.length === 0;
    for (const [value, text] of choices) {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = text;
      stateSelect.appendChild(option);
    }
    stateSelect.setAttribute("label", stateLabel(screen));
    if (choices.length > 0) {
      stateValue = choices[0][0];
      (stateSelect as unknown as { value: string }).value = stateValue;
    }
    preview.setState({});
  }

  replayButton.addEventListener("click", () => {
    timeSlider.value = 0;
    void preview.replay(REPLAY_MS).then(() => {
      timeSlider.value = REPLAY_MS;
    });
  });
  timeSlider.addEventListener("wuik-input", (event) => {
    const ms = Number((event as CustomEvent<{ value: unknown }>).detail.value);
    preview.setElapsed(ms >= REPLAY_MS ? 5000 : ms);
  });

  aspectSelect.addEventListener("wuik-change", (event) => {
    const value = (event as CustomEvent<{ value: string }>).detail.value;
    preview.setAspect(value === "4:3" ? 4 / 3 : 16 / 9);
  });
  stateSelect.addEventListener("wuik-change", (event) => {
    stateValue = (event as CustomEvent<{ value: string }>).detail.value;
    preview.setState(stateOf(screen, stateValue));
  });

  function showStageNotes(): void {
    stageNotes.replaceChildren();
    if (isEditable(screen)) return;
    const text = document.createElement("p");
    text.textContent = t(
      "shell.borrowed",
      "This screen comes from the default screenpack: you see it as the game draws it. Make it yours to change it.",
    );
    const button = textButton(
      "secondary",
      "make-mine",
      t("shell.makeMine", "Make this screen mine"),
    );
    button.addEventListener("click", () => {
      if (defaultPack === null) return;
      const copied = makeScreenMine(commandStack, screen, defaultPack, () => {
        afterEdit();
        showScreens();
        showStageNotes();
        showFields();
      });
      const done = document.createElement("p");
      done.textContent = t(
        "shell.madeMine",
        "{{screen}} is now the screenpack's own. Files copied with it: {{files}}",
        {
          screen: screenTitle(screen),
          files:
            copied.length === 0
              ? t("shell.noFiles", "none")
              : copied.join(", "),
        },
      );
      showNotice(done);
    });
    stageNotes.append(text, button);
  }

  function translate(): void {
    screensHeader.textContent = t("shell.screens", "Screens");
    previewHeader.textContent = t("shell.picture", "Picture");
    fieldsHeader.textContent = t("shell.fields", "Fields");
    fieldsTab.setAttribute("label", t("shell.tabFields", "Fields"));
    placeHost.setAttribute("aria-label", t("fields.sectionPlace", "Place"));
    stylesTab.setAttribute("label", t("shell.tabStyles", "Text styles"));
    soundsTab.setAttribute("label", t("shell.tabSounds", "Sounds"));
    openButton.textContent = t("shell.openAnother", "Open another screenpack…");
    shortcutsButton.textContent = t("shell.shortcuts", "Shortcuts");
    shortcutsHeading.textContent = t(
      "shell.shortcutsHeading",
      "Keyboard shortcuts",
    );
    openHeading.textContent = t("shell.openHeading", "Open another screenpack");
    discardHeading.textContent = t(
      "shell.discard.heading",
      "Discard your changes?",
    );
    discardText.textContent = t(
      "shell.discard.text",
      "This screenpack has changes that are not saved. Opening another one loses them.",
    );
    keepButton.textContent = t("shell.discard.keep", "Keep editing");
    discardButton.textContent = t("shell.discard.discard", "Discard and open");
    stage.setAttribute(
      "aria-label",
      t(
        "shell.pictureLabel",
        "Picture of the screen: Tab chooses a part, the arrow keys move it",
      ),
    );
    preview.element.setAttribute(
      "aria-label",
      t(
        "shell.pictureLabel",
        "Picture of the screen: Tab chooses a part, the arrow keys move it",
      ),
    );
    showScreens();
    showParts();
    showFields();
    showFileState();
    showStageNotes();
    describeSelection();
    replayButton.textContent = t("shell.replay", "Replay the transitions");
    timeSlider.setAttribute(
      "label",
      t("shell.time", "Time since the screen appeared (ms)"),
    );
    aspectSelect.setAttribute(
      "label",
      t("shell.aspect", "Shape of the picture"),
    );
    showStateControl();
  }

  // --- Actions --------------------------------------------------------------
  async function save(): Promise<void> {
    const outcome = await saveCurrentScreenpack({
      write: options.writer ?? pageWriter(),
      bridgeOptions: options.bridgeOptions,
    });
    showSaveOutcome(outcome);
    showFileState();
    undoRedo.refresh();
  }

  /** Puts a message in the bar under the toolbar, with a button that takes it away. */
  function showNotice(...content: HTMLElement[]): void {
    const close = textButton(
      "ghost",
      "close-notice",
      t("shell.closeNotice", "Close"),
    );
    close.addEventListener("click", () => notice.replaceChildren());
    const body = document.createElement("div");
    body.className = "workspace__notice-body";
    body.append(...content);
    notice.replaceChildren(body, close);
    // The workspace may be scrolled down to the fields, on a narrow screen: the message must be seen.
    notice.scrollIntoView?.({ block: "nearest" });
  }

  function savedText(outcome: SaveOutcome & { status: "saved" }): string {
    const files = outcome.changed.join(", ");
    const count = String(outcome.changed.length);
    const place = outcome.place;
    const folderName = place?.name ?? "";
    if (outcome.whole !== true) {
      if (place?.kind === "archive") {
        return t(
          "save.savedArchive",
          "Saved {{count}} file(s) in {{archive}}: {{files}}. Unpack it over your screenpack's folder.",
          { count, archive: place.name, files },
        );
      }
      return t("save.saved", "Saved {{count}} file(s): {{files}}", {
        count,
        files,
      });
    }
    if (place?.kind === "archive") {
      return t(
        "save.savedWholeArchive",
        "Saved the whole screenpack, {{count}} files, in {{archive}}. To play with it, unpack it in the game's screenpacks folder, then choose it in the game: Options, Appearance.",
        { count, archive: place.name },
      );
    }
    return t(
      "save.savedWhole",
      "Saved the whole screenpack, {{count}} files, in the folder {{folder}}. To play with it, put that folder in the game's screenpacks folder, then choose it in the game: Options, Appearance.",
      { count, folder: folderName },
    );
  }

  function showSaveOutcome(outcome: SaveOutcome): void {
    notice.replaceChildren();
    const text = document.createElement("p");
    switch (outcome.status) {
      case "no-document":
      case "cancelled":
        return;
      case "unchanged":
        text.textContent = t(
          "save.unchanged",
          "Nothing changed: nothing to save.",
        );
        break;
      case "saved":
        text.textContent = savedText(outcome);
        if (outcome.removed.length > 0) {
          text.textContent += ` ${t("save.removed", "Remove by hand: {{files}}", { files: outcome.removed.join(", ") })}`;
        }
        break;
      case "wrong-folder":
        text.textContent = t(
          "save.wrongFolder",
          "Nothing was written: the folder {{folder}} holds no screenpack.json. Save again and choose the folder of this screenpack.",
          { folder: outcome.folder },
        );
        break;
      case "write-error":
        text.textContent = t(
          "save.writeError",
          "The files could not be written: {{message}}",
          { message: outcome.message },
        );
        break;
      case "refused": {
        text.textContent = t(
          "save.refused",
          "The screenpack was not saved, because what you changed would not load:",
        );
        const list = document.createElement("div");
        renderProblems(list, outcome.problems, problemActions);
        showNotice(text, list);
        return;
      }
    }
    showNotice(text);
  }

  saveButton.addEventListener("click", () => void save());
  function afterUndoOrRedo(): void {
    afterEdit();
    showFields();
    showScreens();
  }
  undoRedo.undoButton.addEventListener("click", afterUndoOrRedo);
  undoRedo.redoButton.addEventListener("click", afterUndoOrRedo);
  shortcutsButton.addEventListener("click", () =>
    shortcutsDialog.toggleAttribute("open", true),
  );
  let stopInput: (() => void) | undefined;
  function showOpenDialog(): void {
    stopInput?.();
    stopInput = renderScreenpackInput(openBody, {
      openOptions: options.openOptions,
      onOpened: () => {
        openDialog.removeAttribute("open");
        forgetFolder();
        showScreenpack();
      },
    });
    openDialog.toggleAttribute("open", true);
  }
  stops.push(() => stopInput?.());
  openButton.addEventListener("click", () => {
    if (hasUnsavedScreenpackChanges()) {
      discardDialog.toggleAttribute("open", true);
      return;
    }
    showOpenDialog();
  });
  keepButton.addEventListener("click", () =>
    discardDialog.removeAttribute("open"),
  );
  discardButton.addEventListener("click", () => {
    discardDialog.removeAttribute("open");
    showOpenDialog();
  });

  function onKeydown(event: KeyboardEvent): void {
    handleAppShortcutKeydown(event, appShortcutManager, {
      onSaveExport: () => void save(),
      onUndo: () => {
        undoRedo.undo();
        afterUndoOrRedo();
      },
      onRedo: () => {
        undoRedo.redo();
        afterUndoOrRedo();
      },
    });
  }
  document.addEventListener("keydown", onKeydown);
  stops.push(() => document.removeEventListener("keydown", onKeydown));

  function onBeforeUnload(event: BeforeUnloadEvent): void {
    if (hasUnsavedScreenpackChanges()) {
      event.preventDefault();
    }
  }
  window.addEventListener("beforeunload", onBeforeUnload);
  stops.push(() => window.removeEventListener("beforeunload", onBeforeUnload));

  stops.push(onLocaleChange(translate));
  stops.push(onScreenpackDocumentChange(showFileState));

  function showScreenpack(): void {
    const doc = getScreenpackDocument();
    if (doc === null) return;
    notice.replaceChildren();
    if (doc.remarks !== undefined && doc.remarks.length > 0) {
      const text = document.createElement("p");
      text.textContent = t(
        "shell.remarks",
        "This screenpack opens, with these remarks:",
      );
      const list = document.createElement("div");
      renderProblems(list, doc.remarks, problemActions);
      showNotice(text, list);
    }
    commandStack.clear();
    selected = null;
    screen = SCREEN_NAMES[0];
    void loadDefaultPack(options.bridgeOptions).then((pack) => {
      defaultPack = pack;
      defaultReady = true;
      assets = new AssetStore({
        own: () => currentFiles(),
        ownFonts: () => getScreenpackDocument()?.model.fonts ?? {},
        defaults: pack.files,
        defaultFonts: pack.fonts,
      });
      preview.setScreen(screen);
    });
    translate();
    undoRedo.refresh();
  }

  currentDispose = () => {
    for (const stop of stops) stop();
    shortcutsPanel.manager = undefined;
  };
  translate();
  notifyScreenpackDocumentChanged();
  return {
    showScreenpack,
    dispose() {
      currentDispose?.();
      currentDispose = undefined;
    },
  };
}
