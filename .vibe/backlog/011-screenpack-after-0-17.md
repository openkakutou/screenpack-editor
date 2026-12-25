---
status: todo
---
# Take the screenpack release after v0.17.0

## Description
Three corrections of the library were made with the first screenpack made from nothing (screenpack's changelog, Unreleased). The editor is ready for them and waits for the release:
- an element taken out of a list or moved in it changes its own lines only (v0.17.0 writes the lines of the elements after it again; the result loads and draws the same);
- a wrong value is one problem of a refused save (v0.17.0 lists every field around it too, "not allowed here");
- `draw` opens a side's team menu when it is asked (`teamMenu`), as the game does; v0.17.0 always draws player 1's over the portrait.

## Acceptance Criteria
- [ ] the pin is the new release (`deploy-pages.yml`, `README.md`, `desktop/go.mod`)
- [ ] the baselines of the character select are made again (no team menu over the portrait), with one for a team menu
- [ ] a test removes an element from the default title and finds one line fewer in the file
