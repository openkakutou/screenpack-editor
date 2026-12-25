---
slug: launch-screen
title: Launch screen
status: implemented
source: [src/shell/launch-screen.ts, src/input/screenpack-input-view.ts]
---

# Launch screen

## Purpose
Open the first screenpack of the session: a folder, or the game's default one.

## Layout
One centred column on the full frame, theme switch and language top right, no toolbar: the name and one sentence on what the editor does; a drop zone (the kit's folder picker) labelled "Open a screenpack folder (the one with screenpack.json in it)"; "or"; a button "Start from the game's default screenpack"; one line on what you get. The status under the buttons says what went wrong in words; a refused screenpack lists up to twelve problems, `file:line: path: reason`, and how many more.

## Interactions
| Element | Action | Result |
|---|---|---|
| Drop zone | Pick or drop a folder | The folder holding `screenpack.json` nearest its top is read; the workspace opens, or the problems are listed |
| Drop zone | A folder with a `system.def` | "… is a MUGEN or Ikemen GO screenpack": another format, not opened nor converted |
| Default button | Click | The library's default screenpack opens |
