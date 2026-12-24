# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- The picture's shape is chosen (16:9 or 4:3, the game's web captures are 4:3), and so is the state shown: the title before or after "press start", the character select with one player or two. Needs `screenpack` with `draw`'s state argument.

### Changed

- The pane titles are one line of text, no box; the screens' parts are listed under their own screen; the side columns are narrower so the picture is wider (864 px at 1440 x 900), and at 1100 px and below the fields go under the picture, which keeps the width of the middle column.
- The sample content is made up (twenty neutral first names, five stage names): none belongs to a real game.

## [0.1.0] - unreleased

### Added

- Open a screenpack folder (picked or dropped), or start from the game's default screenpack; every problem is listed with its file and line.
- The twelve screens, each marked as the screenpack's own or taken from the default one, and a large picture of each, drawn by the `screenpack` library as the game lays a screen out.
- Choose a part on the picture (click, list, Tab), outlined; move it by drag or arrow keys (anchor kept, offset written), resize it from its corner where it has a size, change its fields in words; undo and redo, one step per gesture.
- Save writes only the files that changed, over their original bytes (comments, spacing and line endings stay), into the screenpack's folder where the browser allows it and as downloads otherwise; a change the library would refuse is listed with file and line and nothing is written.
- English and French, light and dark theme, remappable Save, Undo and Redo shortcuts. Needs `screenpack` v0.12.0 (draw and default files), the pin.
