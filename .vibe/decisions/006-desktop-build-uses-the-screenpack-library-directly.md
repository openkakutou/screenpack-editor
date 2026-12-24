---
date: 2026-12-24
status: accepted
---
# The desktop build uses the screenpack library directly

**Context.** The other editors have a native Fyne build (`desktop/`) beside the web one (roadmap decision `022`: Linux and Windows on pushes and tags, Mac once a day). `lifebar-editor` ports its parser to Go, since lifebar has no Go library. The screenpack format has one: `screenpack`, the very library the web build runs as WebAssembly.
**Decision.** `desktop/` is a Go module that requires `github.com/openkakutou/screenpack` and calls it: `LoadDocument` and `Save` (every problem with file and line; only the lines of an edit change; comments stay), and `view` for the layout of each screen. Three packages: `internal/session` (the open screenpack, moves of parts, undo and redo, saving the changed files through a temp file each), `internal/paint` (a plain rasteriser of the library's draw list into an image: rects, image regions, text runs, a stand-in for each portrait) and `internal/ui` (Fyne: the screens and the parts of the one shown, the picture, the arrow keys, Open, Save, Undo, Redo). None of the model's JSON or layout is rewritten in the desktop code: there is no second implementation to keep equal.
**What it does, and what it does not.** It opens a folder, shows each screen as the game draws it, moves the chosen part (arrows, Shift for ten) and saves. The forms, the drag on the picture, the new-screenpack and make-it-mine flows of the web build are not in it: the web build is the full editor, the desktop one is a window on the same library for a player who wants a file on disk and no browser. Its backlog is the web build's.
**Building locally.** `desktop/go.work` (not committed) puts a sibling checkout of `screenpack` first, `use (. ../../screenpack)`, while the library is not on the module proxy at the version needed; CI has no `go.work` and takes the version in `go.mod`. A release of the library is followed by a bump of that version.
**Rejected.** A port of the format to Go inside this repo (the library exists); a webview around the web build (roadmap `022` chose native).
