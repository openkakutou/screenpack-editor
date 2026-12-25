---
status: done
---
# A first screenpack made from nothing, played in the game

## Description
As a maker with the app only: a title (background, title, menu), a character select (grid, cursors, portraits, names), a versus and a win screen, saved, then played in OpenKakutou's native game. The format is OpenKakutou's own (roadmap decision `029`): Ikemen GO has nothing to compare with. What stopped the maker is in the changelog.

## Acceptance Criteria
- [x] the four screens are made with the maker's pictures only, in 53 gestures
- [x] the saved folder is played by the game as the picture shows it (`docs/fidelity.md`)
- [x] a value changed in an opened screenpack changes its line only
- [x] every defect has a test; most failed first (not the left out `offset`, the scroll to a save message, nor the reuse of an identical file)
