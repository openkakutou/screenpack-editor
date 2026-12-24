# The picture against the real game

The picture is laid out by `screenpack/view`, a port of the game's own layout (`.vibe/decisions/001`). What was compared with the real game, and what was not:

| Screen | Compared with | Result |
|---|---|---|
| Title, press-start phase, 1280 x 720 | The game's native build (`native/dist/openkakutou-linux-amd64`, 180 frames, default screenpack) run in the game's own toolchain image under Xvfb, `-width 1280 -height 720 -capture` | Press-start text: the game's ink spans x 509..773, the library's advance box x 505.2..776.9 (an advance box is a few pixels wider than the ink); vertical centres 541 and 541.05. Logo: ink x 297..980, library box x 280..1000 (the image has transparent padding). No difference found. |
| Title (menu), character select, match setup | The game's web captures (`game/tests/visual/screens.visual.spec.ts-snapshots`, 960 x 720) | By eye: same layout rules (anchors, sizes, grid, cursors, menu cursor, titles). Differences are content (the game's captures hold one fighter or its own rows), the 4:3 shape, and the sample portraits. |
| Stage select, versus, options, pause, move list, results, continue, victory, error | Nothing | The game's capture script (`native/scripts/captures.sh`) takes the title and matches only; reaching the other screens needs scripted key input, which was not built. Not compared. |

The game's native capture is reproducible with a copy of `native/testdata/content` and the binary in a scratch folder, run with `docker run … openkakutou-native:<hash> Xvfb … ./game -content content -width 1280 -height 720 -frames 180 -capture title.png`.
