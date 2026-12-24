// The names of screens and parts in words. A part's id is its place in the model ("title/logo",
// "characterSelect/name/p1"); the person reads "Title screen" and "Name · Player 1".
import { t } from "../i18n/i18n.ts";
import type { ScreenName } from "../wasm/types.ts";

export const SCREEN_TITLES: Record<ScreenName, string> = {
  title: "Title screen",
  characterSelect: "Character select",
  stageSelect: "Stage select",
  matchSetup: "Match setup",
  versus: "Versus screen",
  options: "Options",
  pause: "Pause menu",
  moveList: "Move list",
  results: "Results",
  continue: "Continue",
  victory: "Victory",
  error: "Error screen",
};

export const PART_NAMES: Record<string, string> = {
  background: "Background",
  foreground: "Foreground",
  logo: "Logo",
  pressStart: "Press start",
  menu: "Menu",
  demo: "Demo",
  version: "Version",
  title: "Title",
  name: "Name",
  hint: "Hint",
  message: "Message",
  score: "Score",
  countdown: "Countdown",
  portrait: "Portrait",
  grid: "Grid",
  cursor: "Cursor",
  teamMenu: "Team menu",
  arrows: "Arrows",
  left: "Left",
  right: "Right",
  preview: "Preview",
  list: "List",
  scrollbar: "Scrollbar",
  stage: "Stage",
  winner: "Winner",
  controls: "Controls",
  dim: "Dim",
  cell: "Cell",
  emptyCell: "Empty cell",
  random: "Random cell",
  icon: "Icon",
  emptyIcon: "Empty icon",
  track: "Track",
  thumb: "Thumb",
  both: "Both players",
  enemyTitle: "Opponent's title",
  count: "Count of fighters",
  p1: "Player 1",
  p2: "Player 2",
};

export function screenTitle(screen: ScreenName): string {
  return t(`screens.${screen}`, SCREEN_TITLES[screen]);
}

/** "Name · Player 1" for "characterSelect/name/p1"; a list element is numbered from 1: "Background 2". */
export function partLabel(id: string): string {
  const steps = id.split("/").slice(1);
  const words: string[] = [];
  for (const step of steps) {
    if (/^\d+$/.test(step)) {
      const last = words.pop() ?? "";
      words.push(`${last} ${Number(step) + 1}`.trim());
      continue;
    }
    words.push(t(`parts.${step}`, PART_NAMES[step] ?? step));
  }
  return words.join(" · ");
}

export const ANCHOR_NAMES: Record<string, string> = {
  topLeft: "Top left",
  top: "Top",
  topRight: "Top right",
  left: "Left",
  center: "Centre",
  right: "Right",
  bottomLeft: "Bottom left",
  bottom: "Bottom",
  bottomRight: "Bottom right",
};

export function anchorLabel(name: string): string {
  return t(`anchors.${name}`, ANCHOR_NAMES[name] ?? name);
}
