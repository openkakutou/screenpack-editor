---
date: 2026-12-24
status: accepted
---
# The picture is drawn by the screenpack library, from a `view` package

**Context.** The editor shows each screen "as the game draws it". How the game draws a screen is Go code: `game/native/internal/ui` turns a resolved screenpack and a state into a draw list (rects, image regions, text runs), which native paints with OpenGL and the web build with a canvas. That package is `internal` to the game module and holds, besides layout, the game's flow (`game.Flow`, `game.Entry`, `mode`).

**Options.**
1. *A second renderer in TypeScript* (units, anchors, pivots, menus, wrapping, transitions, tiling and scrolling, text measuring with each font): about 1,700 lines of layout that must be kept equal to the Go ones for good. Every fix in the game would be a second fix here; text widths would come from a canvas, not the font's advances the game uses.
2. *Import the game's `ui` package*: impossible (`internal`), and the game is another agent's tree.
3. *A `view` package in `screenpack`* holding the draw-list layout, with sample states in place of the game's flow, compiled into the same WASM the editor already loads (`draw`). Cost: a port of `ui`'s layout (about 1,700 lines, copied then trimmed of the flow types) and one new dependency of `screenpack`, `golang.org/x/image` (fonts and WebP sizes), which the game already uses. The editor then has no layout code at all.

**Decision.** Option 3 (done in `screenpack` v0.12.0, its decision 006). The editor only paints the list (`src/preview/painter.ts`), loads pictures and fonts, and hit-tests the parts the list marks (`Marks` in the draw list give each part its id and box).

**What the game should take later (not done: `../game` is another agent's).** Replace `native/internal/ui`'s layout files (`layout.go`, `element.go`, `menu.go`, `text.go`, `title.go`, `screens.go`, `select.go`, `movelist.go`, `error.go`) with `screenpack/view`, keeping in the game `pack.go`'s flow-facing parts (sounds, music, demo, team modes, sorting) and `flowscreens.go`, which turns a `Flow` into the state structs. The state types (`TitleState`, `SelectState`, `Row`, `Members`…) are the same names and fields, except that `view.Entry` replaces `game.Entry` and `view.MoveLine` replaces `game.MoveLine`. Until then the two copies must be kept equal by hand: a change to a layout rule goes in both.

**How faithful it is** (checked against the game's captures, `game/tests/visual/screens.visual.spec.ts-snapshots`, see the report of this run): the rules are the game's; what differs is the content (sample states) and the aspect (the editor 16:9, the game's web captures 4:3).

**Rejected.** Option 1 and 2 above. Also drawing in the browser through the game's `core.wasm`: it needs the characters, stages and the whole flow mounted to draw a screen.
