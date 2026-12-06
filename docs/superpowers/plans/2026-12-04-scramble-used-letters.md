# Scramble Used Letters (APP-48) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In Scramble's typing mode, each typed letter greys out and crosses out one matching scrambled letter.

**Architecture:** A pure helper decides which scrambled letters are used by the typed text; `Scramble.tsx` renders the letter line as one span per letter using it.

**Tech Stack:** React 18 + TypeScript, Tailwind, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-04-scramble-used-letters-design.md`

## Global Constraints

- Letter rules match the game's `letters()`: case ignored; spaces, hyphens, straight and curly apostrophes skipped.
- Tile mode unchanged. No change to checking, hints or results.
- Used letter: grey + `line-through`, with screen-reader-only text " used".
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`, no Claude-Session line.

## Review Focus

1. **Repeated letters** ("necessary" has two S and two E): each typed S uses one S, the second S uses the other. Pinned in Task 1.
2. **Typed letters not in the puzzle, or more copies than the puzzle has:** cross out nothing extra. Pinned in Task 1.
3. **Deleting letters:** the letter comes back. Pinned in Task 1 (pure: shorter text, fewer used).
4. **Hinted prefix:** counts as used, since it's in the box. Pinned in Task 1 (component test).
5. **Words with apostrophes/hyphens** ("don't"): typing the apostrophe crosses out nothing and doesn't shift which letters are used. Pinned in Task 1.

---

### Task 1: Used-letter marking

**Files:**
- Modify: `src/engine/scramble.ts` (add `usedTiles`)
- Modify: `src/screens/Games/Scramble.tsx:201` (the `tiles.join(' ')` line)
- Test: `tests/engine/scramble.test.ts`, `tests/screens/ScrambleMode.test.tsx`

**Interfaces:**
- Produces: `export function usedTiles(tiles: string[], typed: string): boolean[]` — `tiles` are uppercase single letters; result[i] is true when tile i is used up. Each typed letter (uppercased, `[\s'’-]` skipped) marks the first unused tile with that letter.

- [ ] **Step 1: Write the failing tests**

```ts
// tests/engine/scramble.test.ts
describe('usedTiles', () => {
  const tiles = [...'SNECYSERA']; // a scramble of NECESSARY
  it('each typed letter uses the first unused matching tile, ignoring case', () => {
    expect(usedTiles(tiles, 'ne')).toEqual([false, true, true, false, false, false, false, false, false]);
  });
  it('repeated letters use separate tiles', () => {
    expect(usedTiles(tiles, 'ss').filter(Boolean)).toHaveLength(2);
    expect(usedTiles(tiles, 'ss')[0]).toBe(true);
    expect(usedTiles(tiles, 'ss')[5]).toBe(true);
  });
  it('letters not left in the puzzle use nothing', () => {
    expect(usedTiles(tiles, 'zzz').some(Boolean)).toBe(false);
    expect(usedTiles(tiles, 'sss').filter(Boolean)).toHaveLength(2); // only two S tiles
  });
  it('skips spaces, hyphens and apostrophes', () => {
    expect(usedTiles([...'TNOD'], "don’t")).toEqual([true, true, true, true]);
    expect(usedTiles([...'TNOD'], "d-o n'")).toEqual([false, true, true, true]);
  });
  it('nothing typed: nothing used', () => expect(usedTiles(tiles, '').some(Boolean)).toBe(false));
});

// tests/screens/ScrambleMode.test.tsx (render Scramble with a fixed seed, as the file does)
it('typing mode greys out the letters already typed, and frees them on delete', () => {
  // switch to typing; type the word's first letter
  // the "Scrambled letters" group has exactly one letter whose text ends in "used", and it is that letter
  // change the box back to '' -> no letter is used
});
it('hinted letters count as used', () => {
  // typing mode; tap Hint once -> one letter used
});
```

Write the two component tests in full, reading the letter spans from `within(screen.getByRole('group', { name: 'Scrambled letters' }))`.

- [ ] **Step 2: Run and confirm they fail**

Run: `npx vitest run tests/engine/scramble.test.ts tests/screens/ScrambleMode.test.tsx`
Expected: FAIL (`usedTiles` not exported; no "Scrambled letters" group).

- [ ] **Step 3: Implement** `usedTiles` in `src/engine/scramble.ts`; in `Scramble.tsx` replace the `<p>` with `<div role="group" aria-label="Scrambled letters">` of one `<span>` per tile (gap instead of the joined spaces). Used spans add `text-slate-400 line-through` and `<span className="sr-only"> used</span>`.

- [ ] **Step 4: Run and confirm they pass, then the whole suite**

Run: `npx vitest run tests/engine/scramble.test.ts tests/screens/ScrambleMode.test.tsx && npm test && npm run lint && npm run typecheck && npm run build`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add src/engine/scramble.ts src/screens/Games/Scramble.tsx tests/engine/scramble.test.ts tests/screens/ScrambleMode.test.tsx docs/superpowers
git commit -m "feat(scramble): grey out letters already typed in typing mode (APP-48)"
```
