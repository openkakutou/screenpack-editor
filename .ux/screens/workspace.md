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
Toolbar: name and version, the screenpack's name with a dot and "Unsaved changes" while it differs from the last save, Undo, Redo, "Open another screenpack…", Save (primary), Shortcuts, theme, language. A notice bar under it holds the result of a save (files written, or the problems that stopped it) and is hidden when empty. Three panes: Screens (twelve rows; a screen taken from the default screenpack carries a "Default" tag, the parts of the screen shown listed under it); Picture (16:9 or 4:3, the state of the title or the select chosen above it, as large as the pane allows, a line under it naming the chosen part and its offset); the right column in three tabs: Fields (the chosen part's, or the screen's own settings when none is chosen), Text styles (a style chosen, its sample, its fields, a way to add one), Sounds (each menu sound and the music: file, play, add). Under 900px the page scrolls and the picture comes first, sticky.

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
| Field | Change | One step; the picture follows |
| Part of a screen taken from the default | Choose | Shown, fields read-only; "Make this screen mine" under the picture copies the screen with what it names |
| Image, sound field | Choose a file, or "Add from your computer…" | One step; an added file is written with the next save |
| Problem of a save | "Show the field" | The screen, part and tab are opened and the field has the focus |
| Save | Click, Ctrl+S | Only changed files are written (a chosen folder, else downloads) |
