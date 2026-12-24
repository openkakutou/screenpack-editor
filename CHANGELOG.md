# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- An element's "Shown for" field (every case, or only when player 1 or player 2 won or continues), and a text style's "Fit to a width" switch with its width and smallest size: the two new optional fields of the screenpack format. The results, victory and continue screens can be shown as each side winning.
- The sprite sheet editor (a folded section of any part that shows a sheet): frames cut from the picture by a rectangle, moved, renamed (where they are used too: the sheet's animations and every element that shows them), taken away when nothing shows them, or made from a picture of the computer, which the browser's canvas draws under the sheet's own picture; animations made of frames with a time, whether they loop, their frames and time changed, taken away when nothing shows them. Each is one undo step; a name that cannot be used is said beside the form.
- A menu laid out in a row is dragged along the row from the same two handles.
- The team menu's title and opponent title (their place and text style), and the elements a part holds: the grid's cell, empty cell and random cell, the cursors of the select (a player's, the other's, both), a scrollbar's track and thumb, a count's icons, each folded under its name with its look, sprite sheet and transition.
- The native build, `desktop/` (Fyne, Go): it uses the `screenpack` library directly to open a folder, draw each screen as the game does, move a part with the arrow keys and save only the lines that changed; workflows `desktop.yml` (Linux and Windows) and `desktop-macos.yml` (once a day), as the other editors have them (`.vibe/decisions/006`).

### Changed

- `@openkakutou/web-ui-kit` 0.29.2.
- The picture of each of the twelve screens and the workspace's baselines are those of the default screenpack's new look (slanted red and blue sides, see screenpack's changelog).
- `@openkakutou/web-ui-kit` 0.29.0: a position, a size, a grid, a gap and a shadow's offset are the kit's `wuik-field-pair` (one name, two boxes); a colour's and an opacity's names are the kit's `show-label`; the language switcher is named by the kit.
- A part's fields are in folded sections (look, sprite sheet, sprite sheet editor, transition, menu, grid, the elements it holds), none open; where the part is (its anchor, pivot, position and size) is under the picture, next to the part it moves, in the room the picture left.
- The default screenpack's looks, which every player sees first, are better (see `screenpack`'s changelog); the pictures show it.

### Added

- A font added from the computer for a text style (the file goes in the folder, its name in the screenpack's fonts, the style takes it: one step).
- The frames and animations of a sprite sheet are chosen by thumbnail; a new sprite sheet is made from an image of the computer and named by the person (one frame, the whole picture).
- A menu's spacing and the entries it shows are dragged on the picture, from two handles at the bottom of its box.
- The character grid's columns, rows, cell size and spacing; the select screens' sort rule; each side of the team menu's count of fighters (its place and the icons' spacing).
- The transition of an element, and of a screen, with its kind, time, delay, easing and where it comes from; under the picture, a replay of the transitions and a slider for the time since the screen appeared.
- The keyboard walk (the name of a new screenpack, the tabs, the button that makes a screen one's own) and a sound played through the audio context are tested in real Chromium: the sound's length and the context's own clock are read from the Play button.
- `tools/fidelity/` compares twenty states of the game's own screens with the layout, among them the results, continue and error screens, the character select with two players and the team menu.

### Changed

- The fields of a position and of a size are two to a row; a sound's file, "Add…" and "Play" are on one line; only a screen taken from the default screenpack carries a tag ("Default", "Par défaut").
- The samples the picture draws are the game's own entries (the title's menu, the pause menu, the options, the match setup, the results, the continue and the error texts).
- A sound is played through the page's audio context.

### Added

- Forms for what a creator changes first, each field one step of the history, seen at once on the picture, and saved as its own lines:
  - the text styles (font, size, colour with its opacity, alignment, capitals, outline, shadow) in a tab of their own, with a sample at the size the picture has, and a way to add a style;
  - the colour of a rectangle or a text, the opacity of an element, its image (chosen among the images of the folder or added from the computer; the file is written by the next save), the frame or animation it shows from its sprite sheet;
  - the sounds of the menus and the menu music, listed, played, chosen among the sound files of the folder or added;
  - a menu's spacing, entries shown at once, direction, styles, and the order and the hidden entries; the same for each side of the team menu; the title's demo; a screen's transitions.
- A screen taken from the default screenpack is made the screenpack's own by one button: the screen is copied with the images, sprite sheets, fonts, sounds and text styles it names that the screenpack lacks; one undo step.
- A new screenpack from a name, made from the default one; the first save writes all its files.
- A problem of a refused save or of a drawing that failed has a button that opens its screen, part and field (or its text style, or its sound).
- An accessibility snapshot per part of the app (`tests/visual/aria-tree.spec.ts`), and `tools/fidelity/`: the game's own build driven with scripted keys, its captures laid against `screenpack/view`'s layout.

### Changed

- `@openkakutou/web-ui-kit` 0.28.0.
- A save writes the files added since the last one (images, fonts, sounds) with the changed JSON; a screenpack with only an added file is unsaved.

### Added

- The picture's shape is chosen (16:9 or 4:3, the game's web captures are 4:3), and so is the state shown: the title before or after "press start", the character select with one player or two. Needs `screenpack` with `draw`'s state argument.

### Changed

- The pane titles are one line of text, no box; the screens' parts are listed under their own screen; the side columns are narrower so the picture is wider (864 px at 1440 x 900), and at 1100 px and below the fields go under the picture, which keeps the width of the middle column.
- The sample content is made up (twenty neutral first names, five stage names): none belongs to a real game.

### Fixed

- Ctrl+Z and Ctrl+Y typed in a field of the kit (a text box, a number box) undo the text of the field, not the document: the shortcut looked at the kit element holding the field instead of the field itself (`event.composedPath()[0]`).

## [0.1.0] - unreleased

### Added

- Open a screenpack folder (picked or dropped), or start from the game's default screenpack; every problem is listed with its file and line.
- The twelve screens, each marked as the screenpack's own or taken from the default one, and a large picture of each, drawn by the `screenpack` library as the game lays a screen out.
- Choose a part on the picture (click, list, Tab), outlined; move it by drag or arrow keys (anchor kept, offset written), resize it from its corner where it has a size, change its fields in words; undo and redo, one step per gesture.
- Save writes only the files that changed, over their original bytes (comments, spacing and line endings stay), into the screenpack's folder where the browser allows it and as downloads otherwise; a change the library would refuse is listed with file and line and nothing is written.
- English and French, light and dark theme, remappable Save, Undo and Redo shortcuts. Needs `screenpack` v0.12.0 (draw and default files), the pin.
