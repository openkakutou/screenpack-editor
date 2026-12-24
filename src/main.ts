import "@openkakutou/web-ui-kit/tokens.css";
import "@openkakutou/web-ui-kit";
import "./style.css";
import { initAppI18n, onLocaleChange, t } from "./i18n/i18n.ts";
import type { OpenOptions } from "./input/open-screenpack.ts";
import { APP_TITLE, renderLaunchScreen } from "./shell/launch-screen.ts";
import { startTheme } from "./shell/theme.ts";
import {
  type WorkspaceHandle,
  type WorkspaceShellOptions,
  renderWorkspaceShell,
} from "./shell/workspace-shell.ts";
import { appVersion } from "./version.ts";

/**
 * `renderApp` is only ever really invoked once per page (from `mount()`), but tests call it
 * repeatedly: torn down at the top of every call, so a subscription from a previous call never fires
 * against content no longer on the page.
 */
let currentUnsubscribeLocaleChange: (() => void) | undefined;
let currentWorkspace: WorkspaceHandle | undefined;

/** A design token only `web-ui-kit`'s tokens stylesheet defines: if it resolves to nothing, the stylesheet did not load. */
const TOKEN_PROBE = "--wuik-color-bg";

export function designTokensLoaded(
  target: Element = document.documentElement,
): boolean {
  return getComputedStyle(target).getPropertyValue(TOKEN_PROBE).trim() !== "";
}

export interface RenderAppOptions {
  /** Overridable for testing; defaults to the real stylesheet probe. */
  designTokensLoaded?: () => boolean;
  /** Forwarded to the folder input; injectable for testing. */
  openOptions?: OpenOptions;
  /** Forwarded to the workspace; injectable for testing. */
  workspace?: Pick<WorkspaceShellOptions, "bridgeOptions" | "writer">;
}

/**
 * Builds the app's root: the launch screen until a first screenpack is opened, then the workspace
 * for the rest of the session (see .ux/decisions/001-screenpack-editor-structure.md). If the design
 * tokens stylesheet failed to load, a plain error is shown instead.
 */
export function renderApp(
  root: HTMLElement,
  version: string,
  options: RenderAppOptions = {},
): void {
  currentUnsubscribeLocaleChange?.();
  currentUnsubscribeLocaleChange = undefined;
  currentWorkspace?.dispose();
  currentWorkspace = undefined;
  root.replaceChildren();
  document.title = `${APP_TITLE} — v${version}`;

  const tokensLoaded = options.designTokensLoaded ?? designTokensLoaded;
  if (!tokensLoaded()) {
    renderDesignTokensError(root);
    currentUnsubscribeLocaleChange = onLocaleChange(() =>
      renderDesignTokensError(root),
    );
    return;
  }

  renderLaunchScreen(root, {
    openOptions: options.openOptions,
    onOpened: () => {
      const workspace = renderWorkspaceShell(root, version, {
        ...options.workspace,
        openOptions: options.openOptions,
      });
      currentWorkspace = workspace;
      workspace.showScreenpack();
    },
  });
}

/** Styled with no `web-ui-kit` tokens or elements: it renders exactly when those failed to load. */
function renderDesignTokensError(root: HTMLElement): void {
  root.replaceChildren();
  const container = document.createElement("div");
  container.className = "design-tokens-error";
  const heading = document.createElement("h1");
  heading.textContent = t(
    "errors.designTokensFailedHeading",
    "{{title}} failed to load",
    { title: APP_TITLE },
  );
  const body = document.createElement("p");
  body.textContent = t(
    "errors.designTokensFailedBody",
    "The design system's tokens stylesheet didn't load. Try reloading the page; if this keeps happening, please report it.",
  );
  container.append(heading, body);
  root.appendChild(container);
}

/**
 * Waits for the window's `load` (every stylesheet referenced at parse time has settled by then, so
 * the probe is accurate), and for i18n, before the first render: the first paint is already in the
 * right language.
 */
async function mount(): Promise<void> {
  startTheme();
  await initAppI18n();
  const app = document.querySelector<HTMLDivElement>("#app");
  if (app) {
    renderApp(app, appVersion);
  }
}

if (document.readyState === "complete") {
  void mount();
} else {
  window.addEventListener("load", () => void mount(), { once: true });
}
