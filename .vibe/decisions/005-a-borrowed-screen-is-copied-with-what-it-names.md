---
date: 2026-12-24
status: accepted
---
# A screen taken from the default is copied with what it names; a new screenpack is the default under a name

**Context.** Decision 003 showed a screen taken from the default screenpack but did not edit it, because a copy that lacks the default's images, fonts and styles does not load.
**Decision.** `makeScreenMine` copies the screen from the default's model and everything it names that the screenpack lacks: each string that is a file of the default pack (images, sounds), each sprite sheet (its entry of the model, which the library writes as the sheet's file, and its picture), each text style by the keys that name styles (the root style joins the screenpack's root when it has none of that id, else it becomes the screen's own style so the screenpack's other screens keep their look), and each style's font. It is one step of the history; the files copied are `added` and written by the next save. A new screenpack (`createNewScreenpack`) is the default's model under a name, written through the library's `create`, every file of it `added`: the first save writes them all.
**Rejected.** Copying only the screen file (does not load); renaming the colliding assets (the screenpack's own file of the same name wins: a name collision keeps the screenpack's).
**Limit.** A part of a screen taken from the default (`fromDefault` names "screen/part") is not copied alone.
