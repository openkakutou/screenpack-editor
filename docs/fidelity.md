# The picture against the real game

The picture is laid out by `screenpack/view`, a port of the game's own layout (`.vibe/decisions/001`). This is what was measured against the game itself, and what was not.

> The measure below was made against the game's build of screenpack v0.14.0, whose default screenpack is the one `tools/fidelity` lays out at that version. The default screenpack of the tree after it has panels, accent bars and a moved team menu (screenpack's changelog) that the game does not draw until it takes the next release: run the tool against a checkout at v0.14.0 to repeat the measure.

## Method (`tools/fidelity/`)

The game's native build (`game/native/dist/openkakutou-linux-amd64`) runs in the game's own toolchain image under Xvfb at 960 x 720, keys sent with `xdotool`, each screen captured with ImageMagick. Two contents were used: the game's test content (`native/testdata/content`: two fighters with no portrait, one stage) and its reference content (`native/testdata/reference`: Kung Fu Man with portraits, which fights, wins and loses). The same screen is laid out with `view` in the state the capture shows (its entries, cursor, names), painted by a plain rasteriser, and compared: the boxes of the bright ink (text, underlines, the stage select's arrows) and, where nothing the editor does not draw is on the screen, the whole picture. A portrait is not drawn by the editor (it has no character): the areas a portrait covers are painted black in both pictures before the boxes are found.

Keys that reach each screen (Return confirms, Down moves, Left and Right change a value, Escape pauses):

- title press start: none; title menu: Return; options: Down x 13 then Return;
- Free Battle (Down, Return): the team menu opens on the character select; Return picks "Single"; Return picks the fighter; the second player's team menu and grid follow; Return again, the stage select; Return, the versus screen;
- Versus (Down x 9, Return): the same without the team menus, then the match setup; there, Up x 3, Left (best of 1), Down, Left x 2 (30 seconds), Down, Right (player 2 is the CPU), Down, Return starts a match that player 1 loses: the results screen follows after about a minute;
- Arcade (Return on the first entry), fighter, then waiting 70 seconds with player 1 idle: the continue screen counts down;
- pause: Escape in a match; move list: Escape, Down x 3, Return;
- error: the content has no stages folder.

## Result

Every box of ink (titles, menu entries, values, names, underline, countdown, arrows) is within one pixel of the game's, in the twenty states below.

| Screen (state) | Ink boxes, game against view | Whole picture (RMSE, pixels off by more than 6 %) |
|---|---|---|
| Title, press start | 2 against 2, worst 1 px | 1.1 %, 0.5 % |
| Title menu, first entry | 8 against 8, worst 1 px | 1.6 %, 1.1 % |
| Character select, player 1 picking (test content) | 4 against 4, worst 1 px | 1.6 %, 0.6 % |
| Character select, Kung Fu Man | 2 against 2, 0 px | not compared (portraits) |
| Character select, team menu open for player 1 | 6 against 6, worst 1 px | 4.4 %, 1.9 % (the grid's small portraits) |
| Character select, team menu open for player 2 | 7 against 7, worst 1 px | not compared |
| Character select, both players | 3 against 3, 0 px | not compared |
| Stage select, one stage | 2 against 2, worst 1 px | 1.5 %, 0.5 % |
| Stage select, several stages (arrows) | 4 against 4, worst 1 px | 1.6 %, 0.5 % |
| Match setup | 6 against 6, worst 1 px | 1.3 %, 0.8 % |
| Versus | 4 against 4, worst 1 px | 1.1 %, 0.3 % |
| Versus, Kung Fu Man | 3 against 3, worst 1 px | not compared |
| Options | 7 against 7, worst 1 px | 1.2 %, 0.5 % |
| Pause (over the match) | 7 against 7, worst 1 px | not compared |
| Move list (over the match) | 2 against 2, worst 1 px | not compared |
| Results | 5 against 5, worst 1 px | not compared |
| Continue | 4 against 4, worst 1 px | not compared |
| Error | 4 against 4, worst 1 px | 2.7 %, 1.1 % |

The cursors' boxes (the title menu, the match setup, the options) are within one pixel too. What is left in the whole pictures is the way each renderer paints text (antialiasing, the outline and the shadow of the glyphs) and the phase of the scrolling grid behind the screens, which depends on the time since the screen appeared. The percentages are of the rasteriser's picture, not of the editor's canvas: the canvas paints the same list with the browser's text.

Nothing needed correcting in `screenpack/view`: no difference above a pixel was found. The samples the editor draws are now the game's own entries (the title's fifteen, the pause menu's six, the options' six, the match setup's four rows, "Player 1 wins", "Continue?", "Congratulations!", the error's text), with made-up names where the game shows a character's.

## A screenpack made in the editor, played in the game

Made from nothing with the editor (screenpack v0.17.0), saved, put in `screenpacks/` and chosen in `config/appearance.json`, then played by the native game (built with screenpack v0.17.0) at 1280 x 720 and compared by eye with the editor's picture, side by side (2026-12-25): the title (prompt and menu), the character select (one and two cursors, both on one cell), the versus, the results (player 2 winning) and the victory (reached with a mode of one short CPU fight) show the same pictures, texts and places; the title and the select at 960 x 720 too, the background cut at the sides. What the editor cannot show stays its own: stand-ins for portraits, made-up names, twenty characters where the game has four.

Found in the game, not in the picture:
- a menu's `order` and `hidden` lists do nothing on the title: the game reads the team menu's only (the form says so);
- a side whose team menu is open has no portrait, name nor cursor: `draw` of screenpack v0.17.0 showed player 1's menu over the portrait whatever the state; since v0.18.0 `draw` opens the menu of the side it is asked for (`teamMenu`) and the editor's picture shows what the game does (the editor's "Player 1's team menu" and "Player 2's team menu" choices on the character select). Not played again in the game since the correction.

## Not compared

- Victory was compared by eye only (above): its boxes were not measured.
- A screen over the match (pause, move list) was compared by its text only; the cursor boxes of the character select and of the pause were not measured.
- A menu whose cursor is past the first entries (the window of entries moves), and the options' other pages.
- Portraits: the editor draws a stand-in panel, since a screenpack has no character.
- The move list with moves (the fighters of the test content have none: the game shows "No move list").
