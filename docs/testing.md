# Testing

```sh
npm run wasm:download -- <version>   # once: public/wasm/screenpack/ (gitignored)
npm test                             # Vitest + jsdom
npm run lint
```

- The bridge test (`src/wasm/screenpack-bridge.test.ts`), the save, open and workspace tests run against the real WebAssembly build, not a mock.
- jsdom has its own `Uint8Array`, which the module refuses: a test builds a file's bytes with `Uint8Array.from(...)`.
- `src/i18n/catalogs.test.ts` reads every `t(key, default)` of the source and checks the default is the English catalog's text, that both catalogs have the same keys and that French keeps the placeholders.

## Visual regression

`npm run test:visual` (`playwright.config.ts`, `tests/visual/`) takes baselines of the launch screen, the workspace (1440 dark, light, French, 1024, 390), the picture of each of the twelve screens, and checks a drag, undo, Tab and the arrow keys. Tolerance `maxDiffPixelRatio: 0.0002`; `tests/visual/screenshot.css` gives the toolbar's version a fixed width. Baselines are made in Playwright's pinned image, never on the bare machine:

```sh
docker run --rm -u "$(id -u):$(id -g)" -e HOME=/tmp -v "$PWD:/work" -w /work --ipc=host \
  mcr.microsoft.com/playwright:v1.62.1-noble \
  npm run test:visual:update
```

The CI job `visual` of `deploy-pages.yml` runs in the same image, pinned by digest.

## Accessibility snapshots

`tests/visual/aria-tree.spec.ts` keeps, per part of the app (the launch screen, the toolbar, the screens and their parts, the picture and its controls, the fields of the screen and of a part, the text styles, the sounds, the open, discard and shortcuts dialogs, the notice of a refused save), the accessibility tree Chromium builds for it (Playwright's `toMatchAriaSnapshot`: role, accessible name, state), as the kit's own `tests/visual/aria-tree.spec.ts` does. The YAML files sit in `tests/visual/aria-tree.spec.ts-snapshots/`, made in the same pinned container (`--update-snapshots`) and read in review.

## The layout against the real game

`tools/fidelity/` (see its README and `docs/fidelity.md`) drives the game's own build with scripted keys and compares its captures with `screenpack/view`'s layout. It needs Docker and the game's checkout; it is not part of `npm test`.
