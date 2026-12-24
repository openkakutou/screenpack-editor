// What is wrong in a screenpack, one line each in the form a person can follow to the file:
// "screens/title.json:12: /menu/anchor: value must be one of ...".
import { t } from "../i18n/i18n.ts";
import type { Problem } from "../wasm/types.ts";

const SHOWN = 12;

export function problemText(problem: Problem): string {
  const place =
    problem.line === undefined || problem.line === 0
      ? problem.file
      : `${problem.file}:${problem.line}`;
  if (problem.path === "") {
    return `${place}: ${problem.reason}`;
  }
  return `${place}: ${problem.path}: ${problem.reason}`;
}

export interface ProblemActions {
  /** Whether a problem has a field to open. */
  canOpen(problem: Problem): boolean;
  /** Opens the screen, part and field the problem is about. */
  open(problem: Problem): void;
}

/** Fills `root` with the problems (the first few, then how many more), replacing what it held. */
export function renderProblems(
  root: HTMLElement,
  problems: readonly Problem[],
  actions?: ProblemActions,
): void {
  root.replaceChildren();
  if (problems.length === 0) {
    return;
  }
  const list = document.createElement("ul");
  list.className = "problems";
  for (const problem of problems.slice(0, SHOWN)) {
    const item = document.createElement("li");
    const text = document.createElement("span");
    text.textContent = problemText(problem);
    item.appendChild(text);
    if (actions?.canOpen(problem)) {
      const button = document.createElement("wuik-button");
      button.setAttribute("variant", "ghost");
      button.dataset.action = "open-problem";
      button.textContent = t("problems.open", "Show the field");
      button.addEventListener("click", () => actions.open(problem));
      item.appendChild(button);
    }
    list.appendChild(item);
  }
  root.appendChild(list);
  if (problems.length > SHOWN) {
    const more = document.createElement("p");
    more.className = "problems__more";
    more.textContent = t("problems.more", "and {{count}} more", {
      count: String(problems.length - SHOWN),
    });
    root.appendChild(more);
  }
}
