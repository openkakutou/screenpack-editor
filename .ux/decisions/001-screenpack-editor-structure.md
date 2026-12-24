---
id: 001
date: 2026-12-24
status: accepted
---

# Structure: launch screen, then a toolbar over three panes

**Context.** The editor's job is to choose a part on a screen, move it and see the result. Same family as `lifebar-editor` and `stage-editor`.

**Options.** (A) launch screen, then screens and parts on the left, the picture large in the middle, the fields on the right (chosen). (B) Tabs for picture and fields: hides the picture while a field is typed in. (C) The picture in a floating panel: covers what is edited.

**Decision.** A. Under 900px the picture comes first and stays in sight.

**Smaller decisions.**
- A part of a screen the screenpack takes from the default screenpack is drawn and listed but not edited: its assets and styles live in the default screenpack, so a copy needs the files too. Said on screen, in the fields, and in the backlog.
- The picture is 16:9. The game's own web captures are 4:3 (see `.vibe/decisions/001`); units are a hundredth of the height, so a part has the same size relative to the height in both.
- Sample content stands in for what the game fills in: menu entries, twenty names, a stand-in panel for each portrait.
