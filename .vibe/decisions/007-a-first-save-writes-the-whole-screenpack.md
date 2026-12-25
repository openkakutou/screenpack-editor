---
date: 2026-12-25
status: accepted
---
# A screenpack that is on no disk is saved whole, in a folder of its own

**Context.** A screenpack started from a name or from the game's default one exists in the page only. The save treated it as an opened folder: it wrote the changed files (no `screenpack.json`, a folder the game skips), or, for a new one, every file as it was before the edits. The browser never says which folder it was given before it is chosen, and the natural choice is the game's `screenpacks` folder, where each screenpack is a folder.
**Decision.** `origin` other than `folder` means "on no disk": the save writes every file, the library's text winning over the bytes read, then the document becomes a folder's. `writeToFolder` puts a whole screenpack straight in an empty folder and in a new folder of its name in one that holds something, never over what is there; changes go only in a folder that holds a `screenpack.json`. A browser with no folder chooser downloads one archive (`zip.ts`, files stored as they are: sixty lines, no dependency) with the same layout.
**Reason.** What is saved must load in the game with no other step than putting the folder where the game looks.
**Rejected.** Always making a folder (an empty folder made for the screenpack would hold another one, and the game would skip it); asking for the name of the folder (one more question for what the name already says).
