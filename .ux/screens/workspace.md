---
slug: workspace
title: Workspace
status: implemented
source: [src/shell/workspace-shell.ts, src/preview/preview.ts, src/editor/fields-panel.ts, src/style.css]
---

# Workspace

## Purpose
Place the parts of the game's screens and save, without losing a comment.

## Layout
Toolbar: name and version, the screenpack's name with a dot and "Unsaved changes" while it differs from the last save, Undo, Redo, "Open another screenpack…", Save (primary), Shortcuts, theme, language. A notice bar under it holds the result of a save (files written, or the problems that stopped it) and is hidden when empty; a Close button takes it away. Three panes: Screens (twelve rows; a screen taken from the default screenpack carries a "Default" tag, the parts of the screen shown listed under it: every element of its own, with a "Not shown" tag for one the picture does not draw); Picture (16:9 or 4:3, the state of the title or the select chosen above it, as large as the pane allows, a line under it naming the chosen part and its offset); the right column in three tabs: Fields (the chosen part's, or the screen's own settings when none is chosen), Text styles (a style chosen, its sample, its fields, a way to add one), Sounds (each menu sound and the music: file, play, add). Under 900px the page scrolls and the picture comes first, sticky.

## Interactions
| Element | Action | Result |
|---|---|---|
| Screen row | Click | Its picture and its parts |
| Part row, picture | Click; Tab and Shift+Tab on the picture | Part outlined (orange box, corner handle where it has a size), its fields shown; past the last part Tab leaves the picture |
| Picture | Drag a part | Offset follows live (units of 1/100 of the height, a tenth of a unit); one undo step; Escape cancels |
| Picture | Arrow keys, Shift+arrow keys | Move the chosen part by 1 or 10 units; presses that follow each other are one step |
| Menu handles | Drag | At the bottom of a menu's box: the left one sets the spacing (every row moves by its share), the right one the entries shown (one more for each pitch dragged); one step each, Escape cancels |
| Replay, time slider | Click, drag | Under the picture: the screen's transitions play from the start, or are seen at the time the slider says (past its end every transition is over) |
| Corner handle | Drag | The size grows so the corner follows the pointer (as far as the pivot lets it); a side that follows the other stays so |
| Screen with no part chosen | Add a picture, a rectangle, a text; Take them all away | Behind or in front of the screen's parts ("Where"); the new element is chosen. A picture of 600 x 400 pixels or more covers the screen |
| Element (background, foreground) | Take away, Send back, Bring forward, Fill the screen | Over its fields; one step each; the choice follows the element |
| "This screenpack" (no part chosen) | Change | The name, author and version of the screenpack |
| File chooser | A file the game does not read | Refused under the box, with the formats that are read; nothing changes |
| Field | Change | One step; the picture follows |
| Part of a screen taken from the default | Choose | Shown, fields read-only; "Make this screen mine" under the picture copies the screen with what it names |
| Image, sound field | Choose a file, or "Add from your computer…" | One step; an added file is written with the next save |
| Problem of a save | "Show the field" | The screen, part and tab are opened and the field has the focus |
| Save | Click, Ctrl+S | Only changed files are written, in the screenpack's folder (a folder with no `screenpack.json` is refused), else one archive is downloaded. The first save of a screenpack that is on no disk writes it whole, in a folder of its name when the chosen one holds something, and says how to play with it |
