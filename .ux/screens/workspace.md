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
Toolbar: name and version, the screenpack's name with a dot and "Unsaved changes" while it differs from the last save, Undo, Redo, "Open another screenpack…", Save (primary), Shortcuts, theme, language. A notice bar under it holds the result of a save (files written, or the problems that stopped it) and is hidden when empty. Three panes: Screens (twelve rows with an "Own" or "Default" tag) over "Parts of this screen"; Picture (16:9, as large as the pane allows, a line under it naming the chosen part and its offset); Fields of the chosen part. Under 900px the page scrolls and the picture comes first, sticky.

## Interactions
| Element | Action | Result |
|---|---|---|
| Screen row | Click | Its picture and its parts |
| Part row, picture | Click; Tab and Shift+Tab on the picture | Part outlined (orange box, corner handle where it has a size), its fields shown; past the last part Tab leaves the picture |
| Picture | Drag a part | Offset follows live (units of 1/100 of the height, a tenth of a unit); one undo step; Escape cancels |
| Picture | Arrow keys, Shift+arrow keys | Move the chosen part by 1 or 10 units; presses that follow each other are one step |
| Corner handle | Drag | The size grows so the corner follows the pointer (as far as the pivot lets it); a side that follows the other stays so |
| Field | Change | One step; the picture follows |
| Part of a screen taken from the default | Choose | Shown, fields read-only, with the reason |
| Save | Click, Ctrl+S | Only changed files are written (a chosen folder, else downloads) |
