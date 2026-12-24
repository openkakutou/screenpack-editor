# CLAUDE.md — screenpack-editor

## Project overview

An editor for an OpenKakutou screenpack (the folder of JSON-with-comments files that says how the game's twelve screens look): open a screenpack folder, or start from the game's default one; see each screen as the game draws it; choose a part (click, list, Tab), move it (drag, arrow keys), resize it where it has a size, change its fields in words; undo and redo; save only the files that changed, comments kept. It adopts the org's shared [`web-ui-kit`](https://github.com/openkakutou/web-ui-kit) design system. Roadmap item `028`.

**Stack:** TypeScript / Vite (static build) / Vitest / Biome / Playwright (visual)
**Type:** frontend (static site, no backend), with a native Fyne build in `desktop/` (Go, using the `screenpack` library directly; Linux and Windows on pushes and tags, Mac once a day: `.github/workflows/desktop*.yml`, `.vibe/decisions/006`)

## Project language

English — all documentation, backlog items, code comments and other generated content for this project must be written in English.

## WASM dependency on `screenpack` <!-- keep -->

Reading, checking, writing and drawing a screenpack is the `screenpack` Go library (github.com/openkakutou/screenpack), not reimplemented here: `load`, `resolve`, `save` and `create` (decision 005 there), and `draw` and `defaultFiles` (its `view` package, decision 006 there). This repo consumes its WebAssembly build, loaded client-side. `npm run wasm:download -- <version>` (e.g. `v0.14.0`) fetches the pinned release assets into `public/wasm/screenpack/` (gitignored).

**The current pin lives in exactly one place: the `wasm:download -- vX.Y.Z` argument in `.github/workflows/deploy-pages.yml`** (two steps: `build` and `visual`). Org policy: exact pins, bumped by the producer's own release step (roadmap `.vibe/decisions/016`). The pin must be a release that has `draw` and `defaultFiles`; when bumping by hand, also update the version in `README.md`.

## Compatibility target

Not applicable to the screenpack format: it is OpenKakutou's own (roadmap decision `029`), with no MUGEN or Ikemen GO counterpart. How the game draws a screen is the reference for the picture (see `.vibe/decisions/001`).

## Architecture

```
src/
├── main.ts            # composition root: launch screen, then the workspace
├── wasm/              # bridge to the screenpack module (load, resolve, save, create, defaultFiles, draw)
├── model/parts.ts     # a part's id -> its object in the model; move and resize, pure
├── document/          # the open screenpack (store with a clean snapshot), the shared undo/redo stack
├── input/             # folder gathering, finding the screenpack in it, opening it or the default
├── preview/           # the picture: painter (draw list -> canvas), asset store, pointer/keyboard, interaction helpers
├── editor/            # steps of the history, the form controls and panels (fields, text styles, sounds), files, make a screen mine, save, undo/redo buttons
├── shell/             # launch screen, workspace (toolbar, three panes), labels in words, problems list, theme
├── shortcuts/         # Save, Undo, Redo on the kit's ShortcutManager, rebind panel
└── i18n/              # EN and FR catalogs
```

@.vibe/index.md

## Development workflow (Vibe Coding)

The user is the **Product Owner only**. They describe requirements and evaluate outcomes.

### Definition of Done

- [ ] Implementation code is written
- [ ] Tests covering the nominal path and the edge and error paths exist and pass
- [ ] `npm run lint` exits with code 0 (Biome)
- [ ] `npm test` passes (needs `public/wasm/screenpack/`, see above)
- [ ] `npm run test:visual` passes through the pinned container (`docs/testing.md`) when a screen changed
- [ ] No debug artifacts

### TDD workflow

Write the test first, run it and see it fail, write the code, run it green, then lint.

## Testing conventions

- Tests are co-located, `*.test.ts` next to the file. Vitest, jsdom.
- The bridge and everything built on it run against the real downloaded WASM build, not a mock.
- jsdom has its own `Uint8Array`: a file handed to the module in a test is built with `Uint8Array.from(...)`.
- Names describe behaviour.

## Constraints

- No backend; static site. No new dependency without asking.
- Every user-visible string goes through `t(key, "English default")` and has an entry in `en.json` and `fr.json` (a test checks the defaults match the catalog).
- Every visual value is a `web-ui-kit` token.
