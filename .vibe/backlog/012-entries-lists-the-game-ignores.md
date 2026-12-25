---
status: todo
---
# A menu's first and hidden entries, once the game reads them

## Description
`docs/format.md` of `screenpack` gives every menu an `order` and a `hidden` list. The game reads the team menu's only: a title screen saved with `hidden: ["arcade", "survival"]` and `order: ["versus"]` still shows its entries in its own order (seen in the native game, 2026-12-25). To correct in `game`; until then the form says so under the two boxes.

## Acceptance Criteria
- [ ] the game reads both lists on every menu
- [ ] the picture shows them (sample entries with their ids, in `screenpack/view`)
- [ ] entries are chosen from a list of names, not typed as ids, and the note is gone
