# screenpack-editor

An editor for an [OpenKakutou](https://github.com/openkakutou) screenpack, the folder of files that says how the game's screens look. It reads, checks, draws and writes a screenpack through the shared [`screenpack`](https://github.com/openkakutou/screenpack) library's WebAssembly build. It is OpenKakutou's own format: a MUGEN or Ikemen GO screenpack (`system.def`) is neither opened nor converted, and those games do not read what this editor saves (roadmap decision `029`).

<!-- vibe:begin:features -->
Available now (0.1.0): open, see, place, save.

- Make a screenpack of your own from a name: clear a screen, add your pictures, rectangles and texts behind or in front of its parts, order them, and save a folder the game plays with.
- Open a screenpack folder (picked or dropped), or start from the game's default screenpack. What is wrong with a folder is listed with file and line.
- The twelve screens, each marked "Own" or "Default" (a screen the screenpack leaves to the default one).
- A large picture of each screen, laid out by the library as the game lays it out (units, anchors, pivots, offsets, menus, transitions), with sample content: menus with entries, a roster, stand-ins for portraits.
- The picture can be shown at 16:9 or 4:3, and in a state: the title's prompt or menu, the select with one player or two.
- Choose a part by click, in the list, or with Tab; it is outlined. Move it by drag or arrow keys (1 unit, 10 with Shift): its anchor is kept, its offset is written. Resize it from the corner where it has a size. Its fields are beside, in words. One undo step per gesture.
- Forms in words for what a creator changes first: text styles (with a sample), colours, opacity, images (from the folder or your computer), sprite frames, menu sounds and music, menus (spacing, entries shown, order, hidden), the title's demo, a screen's transitions.
- Frames and animations of a sprite sheet chosen by thumbnail, a new sprite sheet from an image, a font from your computer; a menu's spacing and entries dragged on the picture; the character grid, the sort rule and the team menu's count; the transitions of a screen or an element, replayed under the picture.
- A sprite sheet's frames cut, moved, renamed or made from a picture, and its animations made; the elements a part holds (a grid's cells, the cursors, a scrollbar); the team menu's texts.
- A screen taken from the default screenpack is made yours with one button; a new screenpack starts from a name.
- A problem of a save opens the field it is about.
- Save writes only the files that changed, over the original bytes: comments, spacing, order and line endings stay. Written into the screenpack's folder where the browser allows it, downloaded otherwise.
- English and French, light and dark theme, remappable Save/Undo/Redo shortcuts.
<!-- vibe:end:features -->

## Install

Requires Node.js `^20.19.0` or `>=22.12.0`.

```sh
npm install
npm run wasm:download -- v0.18.0   # the screenpack library's WebAssembly build, into public/wasm/screenpack/
npm run dev
```

```sh
npm test            # Vitest
npm run lint        # Biome
npm run test:visual # Playwright; see docs/testing.md for the pinned container
```

## Desktop build

`desktop/` is a native build (Go, [Fyne](https://fyne.io)) for Linux, Windows and Mac: it opens a screenpack folder, draws each screen as the game does through the `screenpack` library, moves a part with the arrow keys (Shift for ten) and saves only the lines that changed. It does not have the web build's forms.

```sh
cd desktop
go test ./...
go build -o screenpack-editor .
```

Building needs a C compiler and the platform's GUI libraries (on Debian: `gcc pkg-config libgl1-mesa-dev xorg-dev libwayland-dev libxkbcommon-dev`). To build against a sibling checkout of `screenpack`, put a `go.work` in `desktop/` with `use (. ../../screenpack)`; it is not committed. Tagged versions attach the packaged apps to the release (`.github/workflows/desktop.yml`; the Mac apps are built by hand with `desktop-macos.yml`).

## Documentation

- [`docs/testing.md`](docs/testing.md) — the suites and the visual baselines
- [`.vibe/decisions/`](.vibe/decisions/) — why it is built this way
- [`.ux/`](.ux/) — the screens and their structure
