# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.0] - 2026-12-25

The first public version.

### Added

- What a screen draws of its own is the maker's: add a picture, a rectangle or a text behind or in front of the screen's parts, take one away or all of them, send one back or bring it forward, make it fill the screen. A picture as large as a screen covers it as it is added. Each is one undo step.
- Every element of a screen is in the list, those the picture does not show too ("Not shown": hidden, or of the side that did not win), so none of the default screenpack's is left behind unseen.
- An element's "Shown" switch, a picture repeated and moving, a rectangle's round corners.
- The screenpack's name, author and version.
- The team menu of each player as a state of the character select (`screenpack` v0.18.0 draws the menu of the side asked for, in place of that side's cursor, portrait and name; v0.17.0 always drew player 1's over the portrait).
- The remarks of the library on a screenpack that opens (the options' `tabs`, no longer used since `screenpack` v0.17.0).
- A folder of a MUGEN or Ikemen GO screenpack (`system.def`) is named for what it is: another format, not opened nor converted.
- After the first save, how to play with the screenpack; the notice can be closed.
- The two lists of a menu's entries (first, hidden) say when the game does not use them: only the team menu's are read (seen in the game, `docs/fidelity.md`).
- An element's "Shown for" field (every case, or only when player 1 or player 2 won or continues), and a text style's "Fit to a width" switch with its width and smallest size: the two new optional fields of the screenpack format. The results, victory and continue screens can be shown as each side winning.
- The sprite sheet editor (a folded section of any part that shows a sheet): frames cut from the picture by a rectangle, moved, renamed (where they are used too: the sheet's animations and every element that shows them), taken away when nothing shows them, or made from a picture of the computer, which the browser's canvas draws under the sheet's own picture; animations made of frames with a time, whether they loop, their frames and time changed, taken away when nothing shows them. Each is one undo step; a name that cannot be used is said beside the form.
- A menu laid out in a row is dragged along the row from the same two handles.
- The team menu's title and opponent title (their place and text style), and the elements a part holds: the grid's cell, empty cell and random cell, the cursors of the select (a player's, the other's, both), a scrollbar's track and thumb, a count's icons, each folded under its name with its look, sprite sheet and transition.
- The native build, `desktop/` (Fyne, Go): it uses the `screenpack` library directly to open a folder, draw each screen as the game does, move a part with the arrow keys and save only the lines that changed; workflows `desktop.yml` (Linux and Windows) and `desktop-macos.yml` (once a day), as the other editors have them (`.vibe/decisions/006`).
- A font added from the computer for a text style (the file goes in the folder, its name in the screenpack's fonts, the style takes it: one step).
- The frames and animations of a sprite sheet are chosen by thumbnail; a new sprite sheet is made from an image of the computer and named by the person (one frame, the whole picture).
- A menu's spacing and the entries it shows are dragged on the picture, from two handles at the bottom of its box.
- The character grid's columns, rows, cell size and spacing; the select screens' sort rule; each side of the team menu's count of fighters (its place and the icons' spacing).
- The transition of an element, and of a screen, with its kind, time, delay, easing and where it comes from; under the picture, a replay of the transitions and a slider for the time since the screen appeared.
- The keyboard walk (the name of a new screenpack, the tabs, the button that makes a screen one's own) and a sound played through the audio context are tested in real Chromium: the sound's length and the context's own clock are read from the Play button.
- `tools/fidelity/` compares twenty states of the game's own screens with the layout, among them the results, continue and error screens, the character select with two players and the team menu.
- Forms for what a creator changes first, each field one step of the history, seen at once on the picture, and saved as its own lines:
  - the text styles (font, size, colour with its opacity, alignment, capitals, outline, shadow) in a tab of their own, with a sample at the size the picture has, and a way to add a style;
  - the colour of a rectangle or a text, the opacity of an element, its image (chosen among the images of the folder or added from the computer; the file is written by the next save), the frame or animation it shows from its sprite sheet;
  - the sounds of the menus and the menu music, listed, played, chosen among the sound files of the folder or added;
  - a menu's spacing, entries shown at once, direction, styles, and the order and the hidden entries; the same for each side of the team menu; the title's demo; a screen's transitions.
- A screen taken from the default screenpack is made the screenpack's own by one button: the screen is copied with the images, sprite sheets, fonts, sounds and text styles it names that the screenpack lacks; one undo step.
- A new screenpack from a name, made from the default one; the first save writes all its files.
- A problem of a refused save or of a drawing that failed has a button that opens its screen, part and field (or its text style, or its sound).
- An accessibility snapshot per part of the app (`tests/visual/aria-tree.spec.ts`), and `tools/fidelity/`: the game's own build driven with scripted keys, its captures laid against `screenpack/view`'s layout.
- The picture's shape is chosen (16:9 or 4:3, the game's web captures are 4:3), and so is the state shown: the title before or after "press start", the character select with one player or two. Needs `screenpack` with `draw`'s state argument.
- Open a screenpack folder (picked or dropped), or start from the game's default screenpack; every problem is listed with its file and line.
- The twelve screens, each marked as the screenpack's own or taken from the default one, and a large picture of each, drawn by the `screenpack` library as the game lays a screen out.
- Choose a part on the picture (click, list, Tab), outlined; move it by drag or arrow keys (anchor kept, offset written), resize it from its corner where it has a size, change its fields in words; undo and redo, one step per gesture.
- Save writes only the files that changed, over their original bytes (comments, spacing and line endings stay), into the screenpack's folder where the browser allows it and as downloads otherwise; a change the library would refuse is listed with file and line and nothing is written.
- English and French, light and dark theme, remappable Save, Undo and Redo shortcuts. Needs `screenpack` v0.12.0 (draw and default files), the pin.

### Changed

- `screenpack` v0.18.0 (web and desktop builds) and `@openkakutou/web-ui-kit` 0.29.5.
- The same picture used on two screens is one file of the screenpack.
- The picture of each of the twelve screens and the workspace's baselines are those of the default screenpack's new look (slanted red and blue sides, see screenpack's changelog).
- `@openkakutou/web-ui-kit` 0.29.0: a position, a size, a grid, a gap and a shadow's offset are the kit's `wuik-field-pair` (one name, two boxes); a colour's and an opacity's names are the kit's `show-label`; the language switcher is named by the kit.
- A part's fields are in folded sections (look, sprite sheet, sprite sheet editor, transition, menu, grid, the elements it holds), none open; where the part is (its anchor, pivot, position and size) is under the picture, next to the part it moves, in the room the picture left.
- The default screenpack's looks, which every player sees first, are better (see `screenpack`'s changelog); the pictures show it.
- The fields of a position and of a size are two to a row; a sound's file, "Add…" and "Play" are on one line; only a screen taken from the default screenpack carries a tag ("Default", "Par défaut").
- The samples the picture draws are the game's own entries (the title's menu, the pause menu, the options, the match setup, the results, the continue and the error texts).
- A sound is played through the page's audio context.
- `@openkakutou/web-ui-kit` 0.28.0.
- A save writes the files added since the last one (images, fonts, sounds) with the changed JSON; a screenpack with only an added file is unsaved.
- The pane titles are one line of text, no box; the screens' parts are listed under their own screen; the side columns are narrower so the picture is wider (864 px at 1440 x 900), and at 1100 px and below the fields go under the picture, which keeps the width of the middle column.
- The sample content is made up (twenty neutral first names, five stage names): none belongs to a real game.

### Fixed

- Taking an element out of a list changes its own lines only in the saved file, and a wrong value is one problem of a refused save, not every field around it (both from `screenpack` v0.18.0; a test takes an element out of the default title and finds one line fewer).
- The first save of a new screenpack wrote the files it was made from over the edits: what was changed was lost, and the save said it had worked. The edited files are written.
- A screenpack started from the game's default one was saved without the files that had not changed: the folder was no screenpack and the game skipped it. Its first save writes every file.
- A save wrote into any folder that was chosen. A whole screenpack now goes in a folder of its own name when the chosen one holds something (the game's `screenpacks` folder), and the changes of an opened one are refused by a folder with no `screenpack.json`.
- A browser that cannot write into a folder got one download per file, the folders lost: it gets one archive that keeps them.
- On the launch screen, the box that names a new screenpack had no label and its button no text.
- A message (a save done or refused) is scrolled to when the workspace is scrolled down to the fields.
- A picture, a sound or a font of a format the game does not read could be chosen (JPEG, GIF, WAV, MP3), and the save was then refused: the choosers offer PNG and WebP, OGG, TTF and OTF, and say so for any other file.
- Fields the format refuses are no longer offered: a text on a picture or a rectangle, a colour on a text. "Shown for" is asked only on the results, continue and victory screens: anywhere else it made the element vanish.
- A still picture chosen for an element that shows a sprite sheet (the select's cursors) takes its place; both were written and the save was refused.
- A form shows the file just added (it kept naming the one before), and follows the Undo and Redo buttons.
- The fields scroll in their own column: reaching a low one scrolled the whole workspace and hid the picture.
- A new screenpack is no longer signed by the author of the default one.
- Ctrl+Z and Ctrl+Y typed in a field of the kit (a text box, a number box) undo the text of the field, not the document: the shortcut looked at the kit element holding the field instead of the field itself (`event.composedPath()[0]`).

[Unreleased]: https://github.com/openkakutou/screenpack-editor/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/openkakutou/screenpack-editor/releases/tag/v0.1.0
