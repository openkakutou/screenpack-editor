# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.0] - unreleased

### Added

- Open a screenpack folder (picked or dropped), or start from the game's default screenpack; every problem is listed with its file and line.
- The twelve screens, each marked as the screenpack's own or taken from the default one, and a large picture of each, drawn by the `screenpack` library as the game lays a screen out.
- Choose a part on the picture (click, list, Tab), outlined; move it by drag or arrow keys (anchor kept, offset written), resize it from its corner where it has a size, change its fields in words; undo and redo, one step per gesture.
- Save writes only the files that changed, over their original bytes (comments, spacing and line endings stay), into the screenpack's folder where the browser allows it and as downloads otherwise; a change the library would refuse is listed with file and line and nothing is written.
- English and French, light and dark theme, remappable Save, Undo and Redo shortcuts. Needs `screenpack` v0.12.0 (draw and default files), the pin.
