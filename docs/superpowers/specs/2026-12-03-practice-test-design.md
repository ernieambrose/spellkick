# Practice Test (APP-46): design

## Why
Ernie's son asked for a way to practice the real spelling test: hear a word, spell it with nothing to copy from. Scramble and Spot the Misspelling both show letters; this game doesn't. Success is that a practice run feels like the real test and ends with an honest score, plus an easy way to work on the words he missed.

## Goals
- A third game, **Practice Test**, on the kid home screen.
- The app says the word. He types it into an empty box. No letters shown.
- Uses **every word** on the next upcoming test's list, so it feels like the real test.
- After each word, immediate feedback, and an optional retry on a miss.
- At the end, the full result first. Then an optional round of just the missed words.

## Non-goals (for now)
- Picking which test to practice (always the next upcoming one). Later.
- Root word, meaning, definitions. Later (APP-36).
- Bonus words treated differently (APP-47).
- Scramble letter greying (APP-48, same PR, built after this).

## Anti-goals
- A score that's kinder than the real test would be. The first try is the grade.
- Making retries or the missed-words round feel required. Both are always skippable.
- Changing how Scramble or Spot the Misspelling behave.

## Approaches
- **A. Fit it into the shared game screen.** That screen ends a word on a miss and finishes on the standard "Nice work!" screen. Retry, results and the missed round would mean special cases in shared code used by both existing games. Rejected: risk to working games.
- **B. Its own screen that reuses the pieces. (Chosen by Ernie.)** A new flow: test, results, missed-words round, the usual finish screen. Reuses list selection, attempt recording, session saving, streaks, badges, speech and the hint logic. Existing games untouched.
- **C. Standalone, saves nothing.** Simplest, but the practice wouldn't count toward progress or show in the parent view. Rejected: works against the point.

## The flow

### Start
- Route: `/kid/:id/play/test`. New `GameId` value `'test'`. No database change: `game` is plain text.
- Words: every unique word on `currentList(lists, today)` (the earliest list with a test today or later; if none, the most recent list). Shuffled. Ignores the kid's "words per practice" setting.
- Header shows the list name, and the test date when there is one, e.g. "Practice test: Unit 7 · Fri Dec 5", plus "3 of 23".
- A short start screen first: the list name, "23 words", and a **Start test** button. That tap speaks the first word, which also unlocks speech on iPhone/iPad (Safari blocks speech that doesn't start from a tap). Later words are spoken automatically.

### Each word
- The word is spoken automatically when it appears. **Hear it** repeats it.
- An empty text box (autocorrect, autocapitalize and spellcheck off) and a **Check** button.
- **Hint** fills in the next correct letter, at most 2 per word (same as Scramble).
- **Right:** "Great job!", then the next word after a moment.
- **Wrong:** "Not quite." Two buttons:
  - **Try again:** clears the box (keeps any hinted letters). Unlimited tries.
  - **Next word:** shows the correct spelling for a moment, then moves on.
- If a retry is right: "You got it!", then the next word.

### What gets recorded
- The **first try** is the grade and counts toward word progress, recorded as now: `clean`, `hinted` (used a hint, then right), or `miss`.
- Retries and the missed-words round are recorded as `practice`: a few points, no effect on word progress (existing rule).

### Results (always shown when the test ends)
```
  Practice test done!
  18 of 23 right · 78%

  ✅ Got it (18)
  because  friend  said (needed a hint)  ...
  ❌ Missed (5)
  laugh (got it on retry)  enough  ...

  [ Practice the 5 missed words ]
  [ Done ]
```
- Percent = first-try right (including "needed a hint") / words on the test, rounded.
- A missed word later spelled right on a retry stays in Missed, tagged "got it on retry".
- No misses: no practice button, just Done.

### Practice the missed words (optional)
- Every word missed on the first try (including ones fixed on a retry). Same screen, same Try again / Next word. Doesn't change the test score.
- Ends with "You got 4 of 5 this time", then Done.

### Done
- The usual finish screen (streak, points, stars, badges, mastered today, still tricky). Saves the session as today, with `game: 'test'`.

### Kid home
- New button "📝 Practice Test" after Spot the Misspelling.
- Hidden when the device can't speak (the game can't work without a voice) or the kid has no lists.

## Builder's calls (marked so Ernie can check them)
- **Spelling match:** ignores upper/lower case, spaces at the ends, and curly vs straight apostrophes. Apostrophes, hyphens and inner spaces must be typed ("don't", not "dont"), as on a real test.
- **Start screen:** needed so speech works on iPhone/iPad (see Start).
- **Duplicates:** a word listed twice (any casing) is asked once.
- **Hints before the first Check** count toward that first try: right with a hint used = "needed a hint".
- **Timer:** off in the Practice Test, even if the kid's timer setting is on.
- **Hints:** 2 per word, like Scramble.
- **Leaving mid-test** (back arrow): first tries so far are already saved, as in the other games. No results screen.
- **Code layout:** the test's own state (first-try results, retries, missed round) lives in a new hook or reducer, unit-tested apart from the screen. It reuses `currentList`, `normalizeWord`, `speak`, scoring and the session save from `useSession` where it can, without changing behavior for the other games.
