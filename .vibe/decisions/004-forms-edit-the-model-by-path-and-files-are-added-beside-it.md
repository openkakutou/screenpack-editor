---
date: 2026-12-24
status: accepted
---
# Forms edit the model by its path, and a file added is written beside the JSON

**Context.** The first run edited the offset and size of a part. The creator's first changes are wider: a text style, a colour, an opacity, an image, a sound.
**Decision.** Every form control reports a value (`controls.ts`); the form puts it in the model by its path of keys (`commitAt`: one step of the history, `undefined` removes the key, a key made of nothing is not written because the library omits zero values), never by a patch of its own. The control names its field (`data-field`), which is how a problem of the library is led to it. The model writes an unset part as `null`: every read goes through `asObject`. An image, font or sound added from the computer is a step that adds the file to the document (`files`, `added`) and points the field at it (`addFileAndSet`): one undo takes both back. The library writes JSON only, so a save writes the changed JSON and the added files (`added`), and a screenpack with only an added file is unsaved.
**Reason.** One mechanism for every field means one place for undo, coalescing of typing, and the unsaved mark; the lines a save changes are the library's patch of those keys (tests count them).
**Rejected.** A bespoke setter per form (each would have to get undo, coalescing and null handling right); a form that writes the file text itself (loses the library's check).

A switch (outline on, shadow on) changes which fields a form has, so the forms are drawn again with the focus put back where it was.
