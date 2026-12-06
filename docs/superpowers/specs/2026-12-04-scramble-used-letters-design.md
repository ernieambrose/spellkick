# Scramble typing mode: grey out used letters (APP-48): short design

**Why:** In Scramble's typing mode the scrambled letters show as one line of text. Ernie's son asked to see which letters he has already used as he types.

**Approaches:**
- **A. Mark letters in the existing line (chosen).** Split the line into one span per letter; each typed letter uses up the first unused matching letter, shown grey and crossed out. Small, local to `Scramble.tsx`.
- **B. Reuse the tile tray in typing mode.** Heavier: the tray is a set of buttons with its own tap behavior, which typing mode doesn't want.

**Design (approved by Ernie):**
- Each typed letter (same letter rules as the game: case ignored, spaces, hyphens and apostrophes skipped) crosses out one matching scrambled letter: grey and line-through.
- Deleting a letter brings it back. Hinted letters are in the box, so they count as used.
- A typed letter that isn't left in the puzzle crosses out nothing.
- Screen readers: each used letter carries hidden text "used".
- Tile mode is unchanged.
