---
status: done
---
# Transition replay, sprite-sheet thumbnails, fonts

## Description
A transition is replayed on the picture (and seen at a time the person chooses), the frames and animations of a sheet are chosen by thumbnail, a font file is added from the computer, and an element's own transition has a form.

## Acceptance Criteria
- [x] a replay of a transition on the picture
- [x] frame and animation pickers showing the sheet
- [x] a font added from the computer, as an image is
- [x] the transition of an element

## Not in it
Thumbnails of a sheet are cut from its picture by the frames' rectangles: a frame of a sheet whose picture cannot be decoded shows a blank thumbnail with its name. Frames cannot yet be added to a sheet or have their rectangles edited (a new sheet has one frame, the whole picture).
