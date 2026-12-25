# screenpack-editor — Codebase index

## Modules
- [`modules/wasm.md`](modules/wasm.md) — bridge to the `screenpack` WebAssembly module: load, resolve, save, create, defaultFiles, draw; typed results with problems (file, path, reason, line)
- [`modules/model.md`](modules/model.md) — a part's id to its object in the model; moving and resizing it
- [`modules/document.md`](modules/document.md) — the open screenpack, its clean snapshot, the shared undo/redo stack
- [`modules/input.md`](modules/input.md) — gathering a folder, finding the screenpack in it, opening it or the default one
- [`modules/preview.md`](modules/preview.md) — the picture: painter, asset store, pointer and keyboard, interaction helpers
- [`modules/editor.md`](modules/editor.md) — history steps (move, resize, field), the fields panel, saving
- [`modules/shell.md`](modules/shell.md) — launch screen, workspace, labels in words, problems list, theme
- [`modules/shortcuts.md`](modules/shortcuts.md), [`modules/i18n.md`](modules/i18n.md) — Save/Undo/Redo shortcuts; EN/FR catalogs

## Observed patterns
- All layout is the library's (`draw` returns a list with the parts marked); the app paints the list and never computes where a part is.
- A gesture edits the model live and records one history step when it ends; the step's `do` and `undo` set absolute values.
- The model is edited in place and compared with a snapshot, as in the other editors.
- Every external effect (WASM fetch, image and font decoders, the page's file writer, the folder picker) is injectable.
- Every form field is a control named by `data-field`, set by path in the model as one history step; the model writes an unset part as `null`, so reads go through `asObject`.
- A file added from the computer is part of the document (`added`) until a save writes it.
- A screen's own elements (`background`, `foreground`) are edited as whole lists, one step each (`editor/elements.ts`); a part the game fills is never taken away, only hidden.
- Writes go through the library, which patches the original bytes; the app never serialises a screenpack itself.

## Other context
- `decisions/` — 001 the picture is drawn by the library; 002 saving; 003 borrowed screens shown; 004 forms edit by path and added files are written beside the JSON; 005 a borrowed screen is copied with what it names; 006 the desktop build uses the library; 007 a first save writes the whole screenpack
- `backlog/` — what comes next
- `../.ux/` — screens and structure
