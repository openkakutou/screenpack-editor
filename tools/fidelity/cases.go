package main

import "github.com/openkakutou/screenpack/view"

type testCase struct {
	name string
	game string
	fill func(l *view.Layout, d *view.DrawList, v view.View)
}

const elapsed = 3000

func cases() []testCase {
	menu := []string{"Arcade", "Free Battle", "Survival", "Survival Co-op", "Team Arcade", "Team Co-op", "Team Versus", "Time Attack", "Training", "Versus", "Versus Co-op", "Watch", "Replays", "Options", "Quit"}
	fighter := []view.Entry{{Display: "Fighter"}, {Display: "Rival"}}
	return []testCase{
		{"title-press", "v0", func(l *view.Layout, d *view.DrawList, v view.View) {
			l.Title(d, v, view.TitleState{Phase: view.PhasePressStart, ElapsedMs: elapsed})
		}},
		{"title-menu", "v1", func(l *view.Layout, d *view.DrawList, v view.View) {
			l.Title(d, v, view.TitleState{Phase: view.PhaseMenu, Entries: menu, Cursor: 0, ElapsedMs: elapsed})
		}},
		{"select-p1", "v3", func(l *view.Layout, d *view.DrawList, v view.View) {
			l.CharacterSelect(d, v, view.SelectState{Title: "Player 1: select your fighter", Roster: fighter, Cells: []int{0, 1}, Sides: [2]view.SideSelect{{Shown: true, Cursor: 0}, {}}, ElapsedMs: elapsed})
		}},
		{"stage", "v5", func(l *view.Layout, d *view.DrawList, v view.View) {
			l.StageSelect(d, v, view.StageSelectState{Title: "Select a stage", Roster: []view.Entry{{Display: "Training Room"}}, Cells: []int{0}, Cursor: 0, ElapsedMs: elapsed})
		}},
		{"setup", "v6", func(l *view.Layout, d *view.DrawList, v view.View) {
			l.MatchSetup(d, v, view.MatchSetupState{Title: "Match setup", Cursor: 3, ElapsedMs: elapsed, Rows: []view.Row{
				{Label: "Rounds", Values: [2]string{"best of 3"}}, {Label: "Time", Values: [2]string{"99 seconds"}},
				{Label: "Player 2", Values: [2]string{"Human"}}, {Label: "Start match"}}})
		}},
		{"versus", "v7", func(l *view.Layout, d *view.DrawList, v view.View) {
			l.Versus(d, v, view.VersusState{P1: "Fighter", P2: "Fighter", Stage: "Training Room", ElapsedMs: elapsed})
		}},
		{"pause", "p0", func(l *view.Layout, d *view.DrawList, v view.View) {
			l.Pause(d, v, view.PauseState{Title: "Pause", Entries: []string{"Continue", "Restart", "Character Change", "Move List", "Options", "Exit"}, Cursor: 0, ElapsedMs: elapsed})
		}},
		{"movelist", "ml0", func(l *view.Layout, d *view.DrawList, v view.View) {
			l.MoveList(d, v, view.MoveListState{Title: "Fighter", ElapsedMs: elapsed, Lines: []view.MoveLine{{{Align: view.MoveLeft, Runs: []view.MoveRun{{Text: "No move list"}}}}}})
		}},
		{"options", "o0", func(l *view.Layout, d *view.DrawList, v view.View) {
			l.Options(d, v, view.OptionsState{Title: "Options", Cursor: 0, ElapsedMs: elapsed, Rows: []view.Row{{Label: "Gameplay"}, {Label: "Audio"}, {Label: "Video"}, {Label: "Controls"}, {Label: "Appearance"}, {Label: "Back"}}})
		}},
	}
}
