# The picture against the real game

The picture is laid out by `screenpack/view`, a port of the game's own layout (`.vibe/decisions/001`). This is what was measured against the game itself, and what was not.

## Method (`tools/fidelity/`)

The game's native build (`game/native/dist/openkakutou-linux-amd64`, the default screenpack, the test content of `game/native/testdata/content`) runs in the game's own toolchain image under Xvfb at 960 x 720, keys sent with `xdotool`, each screen captured with ImageMagick. The same screen is laid out with `view` in the state the capture shows (its entries, cursor, names), painted by a plain rasteriser, and compared: the boxes of the bright ink (text, the underline), the boxes of the cursors, and the whole picture.

Keys used (Return confirms, Down moves, Escape pauses): title press-start (none); title menu (Return); character select (Free Battle or Versus: Return from the menu, the team menu opens first: Return); stage select (pick both fighters, Return); match setup (Return); versus (Return, shown for about two seconds); pause (Escape in the match); move list (Escape, Down x 3, Return); options (the menu entry after Down x 13).

## Result

| Screen (state) | Ink boxes, game against view | Cursor box | Whole picture, RMSE | Pixels off by more than 6 % |
|---|---|---|---|---|
| Title, press start | 2 against 2, worst 1 px | - | 1.1 % | 0.5 % |
| Title menu, first entry chosen | 8 against 8, worst 1 px | 1 px (top edge) | 1.6 % | 1.1 % |
| Character select, player 1 picking | 4 against 4, worst 1 px | not compared | 1.6 % | 0.6 % |
| Stage select | 2 against 2, worst 1 px | - | 1.5 % | 0.5 % |
| Match setup, "Start match" chosen | 6 against 6, worst 1 px | 1 px (top edge) | 1.3 % | 0.8 % |
| Versus | 4 against 4, worst 1 px | - | 1.1 % | 0.3 % |
| Options, first entry chosen | 7 against 7, worst 1 px | 0 px | 1.2 % | 0.5 % |
| Pause (over the match) | 7 against 7, worst 1 px (text only) | not compared | not compared | - |
| Move list (over the match) | 2 against 2, worst 1 px | not compared | not compared | - |

Every text box, underline and cursor is within one pixel of the game's. What is left of the difference in the whole picture is the way each renderer paints text (antialiasing, the outline and shadow of the glyphs) and the phase of the scrolling grid behind the screens, which depends on the time since the screen appeared. The pixel counts are of the rasteriser's picture, not of the editor's canvas: the canvas paints the same list with the browser's text, so its glyphs differ the same way.

Nothing needed correcting in `screenpack/view`: no difference above a pixel was found.

## Not compared

- Results, continue, victory and error: the scripted keys did not reach them (a match has to end, a run has to be lost, a file has to fail to load).
- The character select with two players or with the team menu open, the stage select with arrows, a menu whose cursor is not on the first entries (the window of entries moves), and the game's own states beyond those above.
- Portraits: the test fighters have none; the editor draws a stand-in panel.
- The move list with moves (the fighter of the test content has none: the game shows "No move list").
