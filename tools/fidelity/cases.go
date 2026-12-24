package main

import "github.com/openkakutou/screenpack/view"

// A case is one capture of the game and the state of the screen in it: the entries, the cursor, the names.
type testCase struct {
	name string
	// game is the capture's name in the captures folder.
	game string
	// ignore lists the areas of the capture the editor does not draw (a character's portrait).
	ignore []seg
	fill   func(l *view.Layout, d *view.DrawList, v view.View)
}

const elapsed = 3000

func cases() []testCase {
	menu := []string{"Arcade", "Free Battle", "Survival", "Survival Co-op", "Team Arcade", "Team Co-op", "Team Versus", "Time Attack", "Training", "Versus", "Versus Co-op", "Watch", "Replays", "Options", "Quit"}
	fighter := []view.Entry{{Display: "Fighter"}, {Display: "Rival"}}
	kfm := []view.Entry{{Display: "Kung Fu Man"}, {Display: "Kung Fu Man"}}
	pause := []string{"Continue", "Restart", "Character Change", "Move List", "Options", "Exit"}
	none := []seg(nil)
	teams := []view.Row{{Label: "Single"}, {Label: "Simul"}, {Label: "Turns"}, {Label: "Tag"}}
	return []testCase{
		{"title-press", "v0", none, func(l *view.Layout, d *view.DrawList, v view.View) {
			l.Title(d, v, view.TitleState{Phase: view.PhasePressStart, ElapsedMs: elapsed})
		}},
		{"title-menu", "v1", none, func(l *view.Layout, d *view.DrawList, v view.View) {
			l.Title(d, v, view.TitleState{Phase: view.PhaseMenu, Entries: menu, Cursor: 0, ElapsedMs: elapsed})
		}},
		{"select-p1", "v3", none, func(l *view.Layout, d *view.DrawList, v view.View) {
			l.CharacterSelect(d, v, view.SelectState{Title: "Player 1: select your fighter", Roster: fighter, Cells: []int{0, 1}, Sides: [2]view.SideSelect{{Shown: true, Cursor: 0}, {}}, ElapsedMs: elapsed})
		}},
		{"stage", "v5", none, func(l *view.Layout, d *view.DrawList, v view.View) {
			l.StageSelect(d, v, view.StageSelectState{Title: "Select a stage", Roster: []view.Entry{{Display: "Training Room"}}, Cells: []int{0}, Cursor: 0, ElapsedMs: elapsed})
		}},
		{"setup", "v6", none, func(l *view.Layout, d *view.DrawList, v view.View) {
			l.MatchSetup(d, v, view.MatchSetupState{Title: "Match setup", Cursor: 3, ElapsedMs: elapsed, Rows: []view.Row{
				{Label: "Rounds", Values: [2]string{"best of 3"}}, {Label: "Time", Values: [2]string{"99 seconds"}},
				{Label: "Player 2", Values: [2]string{"Human"}}, {Label: "Start match"}}})
		}},
		{"versus", "v7", none, func(l *view.Layout, d *view.DrawList, v view.View) {
			l.Versus(d, v, view.VersusState{P1: "Fighter", P2: "Fighter", Stage: "Training Room", ElapsedMs: elapsed})
		}},
		{"pause", "p0", none, func(l *view.Layout, d *view.DrawList, v view.View) {
			l.Pause(d, v, view.PauseState{Title: "Pause", Entries: pause, Cursor: 0, ElapsedMs: elapsed})
		}},
		{"movelist", "ml0", none, func(l *view.Layout, d *view.DrawList, v view.View) {
			l.MoveList(d, v, view.MoveListState{Title: "Fighter", ElapsedMs: elapsed, Lines: []view.MoveLine{{{Align: view.MoveLeft, Runs: []view.MoveRun{{Text: "No move list"}}}}}})
		}},
		{"options", "o0", none, func(l *view.Layout, d *view.DrawList, v view.View) {
			l.Options(d, v, view.OptionsState{Title: "Options", Cursor: 0, ElapsedMs: elapsed, Rows: []view.Row{{Label: "Gameplay"}, {Label: "Audio"}, {Label: "Video"}, {Label: "Controls"}, {Label: "Appearance"}, {Label: "Back"}}})
		}},
		// With a real character (Kung Fu Man): its portrait is not drawn by the editor, so the areas it covers are ignored.
		{"select-kfm", "ka1", []seg{{20, 100, 320, 420}, {100, 450, 420, 570}}, func(l *view.Layout, d *view.DrawList, v view.View) {
			l.CharacterSelect(d, v, view.SelectState{Title: "Player 1: select your fighter", Roster: kfm, Cells: []int{0, 1}, Sides: [2]view.SideSelect{{Shown: true, Cursor: 0}, {}}, ElapsedMs: elapsed})
		}},
		{"versus-kfm", "ka2", []seg{{0, 120, 960, 600}}, func(l *view.Layout, d *view.DrawList, v view.View) {
			l.Versus(d, v, view.VersusState{P1: "Kung Fu Man", P2: "Kung Fu Man", Stage: "Training Room", ElapsedMs: elapsed})
		}},
		{"results", "rw10", []seg{{0, 90, 480, 600}}, func(l *view.Layout, d *view.DrawList, v view.View) {
			l.Results(d, v, view.ResultsState{Message: "Player 2 wins", Score: "0 - 1", Winner: "Kung Fu Man", Entries: []string{"Rematch", "Back to selection"}, Cursor: 0, ElapsedMs: elapsed})
		}},
		{"continue", "kaw9", []seg{{0, 90, 480, 650}}, func(l *view.Layout, d *view.DrawList, v view.View) {
			l.Continue(d, v, view.ContinueState{Message: "Continue?", Countdown: "2", Entries: []string{"Yes", "No"}, ElapsedMs: elapsed})
		}},
		// The team menu, with two players, the stage select with several stages, the error screen.
		{"team-menu-p1", "t1", []seg{{50, 450, 840, 580}}, func(l *view.Layout, d *view.DrawList, v view.View) {
			l.CharacterSelect(d, v, view.SelectState{Title: "Player 1: select your fighter", Roster: kfm, Cells: []int{0, 1}, ElapsedMs: elapsed,
				TeamMenu: view.TeamMenuState{Open: true, Side: 0, Title: "Choose your team", Rows: teams, Cursor: 0}})
		}},
		{"team-menu-p2", "t3", []seg{{0, 100, 480, 430}, {50, 450, 840, 580}}, func(l *view.Layout, d *view.DrawList, v view.View) {
			l.CharacterSelect(d, v, view.SelectState{Title: "Player 2: select your fighter", Roster: kfm, Cells: []int{0, 1}, Sides: [2]view.SideSelect{{Shown: true, Cursor: 0}, {}}, ElapsedMs: elapsed,
				TeamMenu: view.TeamMenuState{Open: true, Side: 1, Enemy: false, Title: "Choose the opponent's team", Rows: teams, Cursor: 0}})
		}},
		{"select-two-players", "t4", []seg{{0, 100, 960, 430}, {50, 450, 840, 580}}, func(l *view.Layout, d *view.DrawList, v view.View) {
			l.CharacterSelect(d, v, view.SelectState{Title: "Player 2: select your fighter", Roster: kfm, Cells: []int{0, 1}, Sides: [2]view.SideSelect{{Shown: true, Cursor: 0}, {Shown: true, Cursor: 0}}, ElapsedMs: elapsed})
		}},
		{"stage-several", "t5", []seg{{0, 0, 0, 0}}, func(l *view.Layout, d *view.DrawList, v view.View) {
			l.StageSelect(d, v, view.StageSelectState{Title: "Select a stage", Roster: []view.Entry{{Display: "Start Positions"}, {Display: "Training Room"}}, Cells: []int{0, 1}, Cursor: 0, ElapsedMs: elapsed})
		}},
		{"error", "es0", none, func(l *view.Layout, d *view.DrawList, v view.View) {
			l.Error(d, v, view.ErrorState{Title: "Something went wrong", Message: "Cannot read the content: the stages folder is missing: nostage/stages. Use -content to point at the content folder.", Hint: "Press Enter to quit", ElapsedMs: elapsed})
		}},
	}
}
