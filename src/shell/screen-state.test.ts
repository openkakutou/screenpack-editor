import { describe, expect, it } from "vitest";
import { stateChoices, stateOf } from "./screen-state.ts";

describe("the states a screen can be shown in", () => {
  it("offers the title's phases and the select's number of players", () => {
    expect(stateChoices("title").map(([value]) => value)).toEqual([
      "menu",
      "pressStart",
    ]);
    expect(stateChoices("characterSelect").map(([value]) => value)).toEqual([
      "2",
      "1",
      "team1",
      "team2",
    ]);
  });

  it("offers the side that won on the screens that have a winner, and nothing on the others", () => {
    for (const screen of ["results", "victory", "continue"] as const) {
      expect(stateChoices(screen).map(([value]) => value)).toEqual(["1", "2"]);
    }
    expect(stateChoices("pause")).toEqual([]);
  });

  it("turns a choice into the state the picture is drawn in", () => {
    expect(stateOf("title", "pressStart")).toEqual({ pressStart: true });
    expect(stateOf("characterSelect", "1")).toEqual({ players: 1 });
    expect(stateOf("characterSelect", "team2")).toEqual({ teamMenu: 2 });
    expect(stateOf("results", "2")).toEqual({ side: 2 });
    expect(stateOf("results", "1")).toEqual({ side: 1 });
    expect(stateOf("title", "menu")).toEqual({});
  });
});
