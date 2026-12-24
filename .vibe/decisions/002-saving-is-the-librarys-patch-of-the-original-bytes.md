---
date: 2026-12-24
status: accepted
---
# Saving hands the model back to the library, which patches the original bytes

**Context.** Roadmap `029` wants unchanged files byte for byte, comments included, and an edit to rewrite its own lines only. `screenpack` v0.11.0 does that (`Document.Save`, its decision 005).

**Decision.** The editor keeps the files as read next to the model it edits in place. `save(files, model)` gives back the JSON files (unchanged ones as read) with the lists of changed and removed paths; the editor writes only those, then takes the result as the new files (the assets stay as they were: the library gives back JSON files only, a bug the first workspace test caught). A model the library would not load again is refused with `file:line: path: reason` and nothing is written. "Unsaved" is a difference between a snapshot of the model taken when it was last clean and the model now, so an edit that is undone is not unsaved.
**Where files go.** Into the screenpack's folder through `showDirectoryPicker` (asked once per session: the page is given the files of a dropped folder, not a handle on it), else downloaded one by one. A removed file cannot be removed by a download: the notice names it.
**Rejected.** Printing the model with `JSON.stringify` (comments lost); a snapshot flag flipped by every edit callback (an undone edit would stay unsaved).
