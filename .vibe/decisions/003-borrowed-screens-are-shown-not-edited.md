---
date: 2026-12-24
status: accepted
---
# A screen or part taken from the default screenpack is shown, not edited

**Context.** A screenpack may leave screens out; the game then draws the default's, with the default's images, fonts and text styles.
**Decision.** In 0.1.0 such a screen is drawn (the library resolves it) and its parts listed, with the tag "Default", but not edited: the fields are read-only and say why. Copying the screen into the screenpack would also have to copy the default's files it names (images, fonts, styles) or the result would not load.
**Next.** Backlog item 003: "make this screen mine", copying the screen file and the assets it names, then editing it.
