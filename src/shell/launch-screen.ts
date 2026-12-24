// The launch screen: the one sequential step of the app, opening the first screenpack of the
// session. No toolbar, since there is nothing to navigate to yet, apart from the theme and the
// language. See .ux/screens/launch-screen.md.
import type { WuikLocaleSwitcherElement } from "@openkakutou/web-ui-kit";
import { getI18n, onLocaleChange, t } from "../i18n/i18n.ts";
import {
  type ScreenpackInputOptions,
  renderScreenpackInput,
} from "../input/screenpack-input-view.ts";
import { createThemeSwitch } from "./theme.ts";

// The app's own brand name: a proper noun, never translated.
export const APP_TITLE = "Screenpack Editor";

let stops: (() => void)[] = [];

export function renderLaunchScreen(
  root: HTMLElement,
  input: ScreenpackInputOptions,
): void {
  for (const stop of stops) stop();
  stops = [];
  root.replaceChildren();

  const frame = document.createElement("div");
  frame.className = "launch-screen";

  const localeSwitcher = document.createElement(
    "wuik-locale-switcher",
  ) as unknown as WuikLocaleSwitcherElement;
  localeSwitcher.className = "locale-switcher";
  localeSwitcher.i18n = getI18n();
  const tools = document.createElement("div");
  tools.className = "launch-screen__tools";
  tools.append(createThemeSwitch(), localeSwitcher);

  const card = document.createElement("div");
  card.className = "launch-screen__card";
  const header = document.createElement("header");
  const title = document.createElement("h1");
  title.className = "launch-screen__title";
  title.textContent = APP_TITLE;
  const intro = document.createElement("p");
  intro.className = "launch-screen__intro";
  header.append(title, intro);

  const inputContainer = document.createElement("div");
  stops.push(renderScreenpackInput(inputContainer, input));

  const features = document.createElement("p");
  features.className = "launch-screen__features";

  function translate(): void {
    localeSwitcher.setAttribute("label", t("app.languageLabel", "Language"));
    intro.textContent = t(
      "launchScreen.intro",
      "Change how the game's screens look and save your screenpack without losing a comment: see each screen as the game draws it, move its parts, and every other line of the files stays as it was.",
    );
    features.textContent = t(
      "launchScreen.gist",
      "You get the twelve screens, the picture of each one, and the fields of the part you choose.",
    );
  }
  translate();

  card.append(header, inputContainer, features);
  frame.append(tools, card);
  root.appendChild(frame);
  stops.push(onLocaleChange(translate));
}
