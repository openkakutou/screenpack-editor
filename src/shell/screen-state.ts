// What a screen can be shown as: the title before and after "press start", the select with one player or
// two or a team menu open, the screens that have a winner with each side winning. Other screens have a single state.
import { t } from "../i18n/i18n.ts";
import type { DrawState } from "../wasm/screenpack-bridge.ts";
import type { ScreenName } from "../wasm/types.ts";

const WINNER_SCREENS: readonly string[] = ["results", "victory", "continue"];

/** The values and names of the choices a screen is shown as; none when it has a single state. */
export function stateChoices(screen: ScreenName): [string, string][] {
  if (screen === "title") {
    return [
      ["menu", t("shell.state.menu", "Menu")],
      ["pressStart", t("shell.state.pressStart", "Press start")],
    ];
  }
  if (screen === "characterSelect") {
    return [
      ["2", t("shell.state.twoPlayers", "Two players")],
      ["1", t("shell.state.onePlayer", "One player")],
      ["team1", t("shell.state.team1", "Player 1's team menu")],
      ["team2", t("shell.state.team2", "Player 2's team menu")],
    ];
  }
  if (WINNER_SCREENS.includes(screen)) {
    return [
      ["1", t("shell.state.side1", "Player 1")],
      ["2", t("shell.state.side2", "Player 2")],
    ];
  }
  return [];
}

/** The state the picture is drawn in for one of the screen's choices. */
export function stateOf(screen: ScreenName, value: string): DrawState {
  if (value === "pressStart") return { pressStart: true };
  if (WINNER_SCREENS.includes(screen)) return { side: value === "2" ? 2 : 1 };
  if (value === "team1") return { teamMenu: 1 };
  if (value === "team2") return { teamMenu: 2 };
  if (value === "1") return { players: 1 };
  return {};
}

/** The name of the control that chooses the state. */
export function stateLabel(screen: ScreenName): string {
  if (screen === "title") return t("shell.state.title", "Phase");
  if (screen === "characterSelect") return t("shell.state.select", "Players");
  return t("shell.state.side", "Side");
}
