# Practice Test (APP-46) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A third kid game, Practice Test: the app says each word of the next test's list, the kid types it with no letters shown, gets feedback and optional retries, then sees an honest result and can optionally practice the missed words.

**Architecture:** The test's rules (which words, spelling match, hints, first-try grading, missed round) live in a pure module `src/engine/practiceTest.ts` with a reducer. `useSession` learns a `'test'` game: it picks every word of `currentList`, exposes that list, and lets the screen end the session with `finish()` instead of finishing when the index runs out. A new route screen `/kid/:id/play/test` drives the reducer, records attempts through `useSession.record`, and ends on the existing `SessionDone`. Scramble and Spot the Misspelling are unchanged.

**Tech Stack:** React 18 + TypeScript, react-router v6, Tailwind, Vitest + Testing Library, oxlint.

**Spec:** `docs/superpowers/specs/2026-12-03-practice-test-design.md`

## Global Constraints

- No database change: `game` is plain text; the new `GameId` value is `'test'`.
- Do not change behavior of Scramble, Spot the Misspelling, or `SessionShell`.
- First try is the grade: record `clean` / `hinted` / `miss` once per word on the test. Right retries and right answers in the missed round record `practice`. Wrong retries record nothing.
- Spelling match ignores case, leading/trailing spaces, and curly vs straight apostrophes (`’` = `'`). Apostrophes, hyphens and inner spaces must be typed.
- Hints: at most 2 per word (`MAX_HINTS = 2`). A hint used before the first Check makes a right first try `hinted`.
- Timing: `SUCCESS_MS = 600` (right → next word), `REVEAL_MS = 2000` (Next word after a miss shows the spelling, then moves on). No timer shown; attempts record `ms: null`.
- Copy (exact): "Great job!", "Not quite.", "You got it!", "Try again", "Next word", "Start test", "Practice test done!", "{right} of {total} right · {percent}%", "✅ Got it ({n})", "❌ Missed ({n})", "needed a hint", "got it on retry", "Practice the {n} missed words" (singular: "Practice the 1 missed word"), "You got {k} of {n} this time", "Done", kid home button "📝 Practice Test".
- Text input: `autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false}`.
- No em dashes in user-facing copy.
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and no Claude-Session line.

## Review Focus

1. **Words with capitals, apostrophes, hyphens or spaces** ("February", "don't", "ice cream", "well-known"): typing them right must count as right, curly apostrophes from an iPad keyboard must match, and Hint must reveal the apostrophe/hyphen/space as the next character. Pinned in Task 1.
2. **A list with the same word twice in different casing** ("Friend", "friend"): asked once, counted once in the total. Pinned in Tasks 1 and 2.
3. **Double taps:** tapping Check twice fast, or tapping during the 600 ms "Great job!" flash, must not record twice or skip a word. Pinned in Task 3.
4. **Opening `/kid/:id/play/test` with no lists, or on a device that can't speak** (bookmarked URL; the home button is hidden): a friendly message and a way home, and no empty session saved. Pinned in Tasks 2 and 5.
5. **Leaving mid-test:** first tries so far stay saved, no session is saved, no results shown. Pinned in Task 2.

---

### Task 1: Practice test rules (pure engine)

**Files:**
- Create: `src/engine/practiceTest.ts`
- Test: `tests/engine/practiceTest.test.ts`

**Interfaces:**
- Consumes: `normalizeWord` (`src/engine/words.ts`), `shuffle`, `Rng` (`src/engine/rng.ts`), `AttemptKind`, `WordList` (`src/engine/types.ts`).
- Produces:
  ```ts
  export const MAX_HINTS = 2;
  export function testWords(list: WordList, rng: Rng): string[]; // unique by normalizeWord (first casing kept), shuffled
  export function spelledRight(typed: string, word: string): boolean;
  export function nextHint(typed: string, word: string): string | null; // new box value, or null if already right
  export type FirstTry = 'clean' | 'hinted' | 'miss';
  export interface WordResult { word: string; first: FirstTry; fixedOnRetry: boolean }
  export type Phase = 'start' | 'test' | 'results' | 'missed' | 'missedDone';
  export interface TestState {
    phase: Phase;
    words: string[];       // the round being played: the test, then the missed words
    index: number;
    results: WordResult[]; // test first tries, in the order asked
    tried: boolean;        // the current word has had at least one Check
    missedRight: number;   // missed round: words right on their first Check in that round
  }
  export type TestAction =
    | { type: 'start' }
    | { type: 'check'; right: boolean; hinted: boolean }
    | { type: 'next' }
    | { type: 'practiceMissed' };
  export function initTest(words: string[]): TestState; // phase 'start'
  export function testReducer(s: TestState, a: TestAction): TestState;
  export function attemptFor(s: TestState, right: boolean, hinted: boolean): AttemptKind | null; // what a Check records, given the state before the Check
  export function testScore(results: WordResult[]): { right: number; total: number; percent: number };
  export function formatTestDate(date: string): string; // 'YYYY-MM-DD' -> 'Fri, Dec 5'
  ```

- [ ] **Step 1: Write the failing tests**

```ts
describe('testWords', () => {
  it('every unique word of the list, shuffled, first casing kept', () => {
    const list = { ...baseList, words: ['Friend', 'because', 'friend', 'said', 'laugh'] };
    const words = testWords(list, seededRng(1));
    expect([...words].sort()).toEqual(['because', 'Friend', 'said', 'laugh'].sort()); // display casing as stored
    expect(words).toHaveLength(4);
  });
  it('ignores the words-per-practice size: 23 words in, 23 out', () => {
    expect(testWords({ ...baseList, words: twentyThree }, seededRng(1))).toHaveLength(23);
  });
});

describe('spelledRight', () => {
  it.each([
    ['february', 'February', true],
    ['  because ', 'because', true],
    ['don’t', "don't", true],     // curly apostrophe from an iPad keyboard
    ["don't", 'don’t', true],
    ['dont', "don't", false],     // apostrophe must be typed
    ['wellknown', 'well-known', false],
    ['icecream', 'ice cream', false],
    ['ice  cream', 'ice cream', true], // inner runs of spaces collapse, as normalizeWord does
    ['becuase', 'because', false],
  ])('%j vs %j -> %s', (typed, word, want) => expect(spelledRight(typed, word)).toBe(want));
});

describe('nextHint', () => {
  it('keeps the right start and adds the next correct character', () => {
    expect(nextHint('', 'because')).toBe('b');
    expect(nextHint('bec', 'because')).toBe('beca');
    expect(nextHint('bex', 'because')).toBe('bec');       // replaces from the first wrong letter
    expect(nextHint('BEC', 'because')).toBe('BECa');      // keeps the kid's casing for what they typed right
  });
  it('reveals apostrophes, hyphens and spaces as the next character', () => {
    expect(nextHint('don', "don't")).toBe("don'");
    expect(nextHint('don’', "don't")).toBe('don’t');      // curly typed apostrophe counts as right
    expect(nextHint('well', 'well-known')).toBe('well-');
    expect(nextHint('ice', 'ice cream')).toBe('ice ');
  });
  it('null when the box already spells the word', () => expect(nextHint('because', 'because')).toBeNull());
});

describe('testReducer', () => {
  const play = (words: string[], ...actions: TestAction[]) => actions.reduce(testReducer, initTest(words));
  const check = (right: boolean, hinted = false): TestAction => ({ type: 'check', right, hinted });
  const next: TestAction = { type: 'next' };

  it('starts on the start screen, then the first word', () => {
    expect(initTest(['a', 'b']).phase).toBe('start');
    expect(play(['a', 'b'], { type: 'start' })).toMatchObject({ phase: 'test', index: 0, tried: false });
  });
  it('the first Check is the grade; a right retry marks fixedOnRetry', () => {
    const s = play(['laugh', 'said', 'enough'], { type: 'start' },
      check(true), next,               // laugh: clean
      check(false), check(true), next, // said: miss, then right on retry
      check(true, true), next);        // enough: hinted
    expect(s.results).toEqual([
      { word: 'laugh', first: 'clean', fixedOnRetry: false },
      { word: 'said', first: 'miss', fixedOnRetry: true },
      { word: 'enough', first: 'hinted', fixedOnRetry: false },
    ]);
    expect(s.phase).toBe('results');
  });
  it('a miss then Next word stays a miss without a retry tag', () => {
    const s = play(['said'], { type: 'start' }, check(false), check(false), next);
    expect(s.results).toEqual([{ word: 'said', first: 'miss', fixedOnRetry: false }]);
  });
  it('practiceMissed plays every first-try miss, including ones fixed on retry', () => {
    const s = play(['a', 'b', 'c'], { type: 'start' },
      check(false), next, check(false), check(true), next, check(true), next, { type: 'practiceMissed' });
    expect(s).toMatchObject({ phase: 'missed', words: ['a', 'b'], index: 0, missedRight: 0 });
  });
  it('the missed round counts first-Check rights and ends on missedDone without touching the test results', () => {
    const before = play(['a', 'b'], { type: 'start' }, check(false), next, check(false), next);
    const s = [{ type: 'practiceMissed' } as const, check(true), next, check(false), check(true), next]
      .reduce(testReducer, before);
    expect(s).toMatchObject({ phase: 'missedDone', missedRight: 1 });
    expect(s.results).toEqual(before.results);
  });
});

describe('attemptFor', () => {
  it('test first try: clean, hinted or miss; right retry: practice; wrong retry: nothing', () => {
    const fresh = testReducer(initTest(['a']), { type: 'start' });
    expect(attemptFor(fresh, true, false)).toBe('clean');
    expect(attemptFor(fresh, true, true)).toBe('hinted');
    expect(attemptFor(fresh, false, true)).toBe('miss');
    const retried = testReducer(fresh, { type: 'check', right: false, hinted: false });
    expect(attemptFor(retried, true, false)).toBe('practice');
    expect(attemptFor(retried, false, false)).toBeNull();
  });
  it('missed round: right is practice, wrong is nothing', () => {
    const missed = { ...initTest(['a']), phase: 'missed' as const };
    expect(attemptFor(missed, true, false)).toBe('practice');
    expect(attemptFor(missed, false, false)).toBeNull();
  });
});

describe('testScore', () => {
  it('hinted counts as right; percent rounds', () => {
    const r = (first: FirstTry) => ({ word: 'w', first, fixedOnRetry: false });
    expect(testScore([r('clean'), r('hinted'), r('miss')])).toEqual({ right: 2, total: 3, percent: 67 });
    expect(testScore([])).toEqual({ right: 0, total: 0, percent: 0 });
  });
});

it('formatTestDate', () => expect(formatTestDate('2026-12-04')).toBe('Fri, Dec 4'));
```

(`baseList` is a `WordList` literal; `twentyThree` is 23 distinct words.)

- [ ] **Step 2: Run and confirm they fail**

Run: `npx vitest run tests/engine/practiceTest.test.ts`
Expected: FAIL, cannot resolve `src/engine/practiceTest`.

- [ ] **Step 3: Implement `src/engine/practiceTest.ts`**

Compare with a `fold(s)` helper: `normalizeWord(s).replace(/’/g, "'")`. `nextHint` walks characters of the folded typed text against the folded word, keeps the kid's original characters up to the first mismatch, then appends the word's next character. `testReducer` is a plain switch; `check` in phase `test` pushes a result only when `!tried`, and sets `fixedOnRetry` on the last result when `tried && right`. `formatTestDate` parses at local noon (`new Date(\`${date}T12:00:00\`)`) and uses `toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })`.

- [ ] **Step 4: Run and confirm they pass**

Run: `npx vitest run tests/engine/practiceTest.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/engine/practiceTest.ts tests/engine/practiceTest.test.ts
git commit -m "feat(engine): practice test rules (APP-46)"
```

---

### Task 2: `useSession` learns the `'test'` game

**Files:**
- Modify: `src/engine/types.ts:2` (`GameId` gains `'test'`)
- Modify: `src/screens/Session/games.ts` (registry typed over the shell's games only)
- Modify: `src/screens/Session/SessionShell.tsx:10,31` (use `ShellGameId`)
- Modify: `src/screens/Session/useSession.ts`
- Test: `tests/screens/useSession.test.ts` (new `describe('the practice test')`)

**Interfaces:**
- Consumes: `currentList` (`src/engine/selection.ts`), `testWords` (Task 1), `summarize` (`src/engine/mastery.ts`).
- Produces:
  ```ts
  // games.ts
  export type ShellGameId = Exclude<GameId, 'test'>;
  export const GAMES: Record<ShellGameId, ComponentType<GameProps>>;
  // useSession.ts: SessionState gains
  list: WordList | null; // the test's list ('test' only; null otherwise, or when the kid has no lists)
  finish(): void;        // 'test' only: end the session now (saves it, fills summary). Ignored for other games.
  ```
  For `'test'`, `done` is true only after `finish()`; it never becomes true just because `index >= words.length`. The other games keep today's rule.

- [ ] **Step 1: Write the failing tests** (reuse the file's `felix`, `wrapper`, `now`, `seededRng`; add a `setupTest(seed)` that renders `useSession('test', …)`)

```ts
describe('the practice test', () => {
  const list = (id: string, testDate: string | null, words: string[]): WordList => ({
    id, profileId: felix.id, name: id, testDate, source: 'school', author: null, words,
    createdAt: '2026-10-20T12:00:00.000Z',
  });

  it('asks every unique word of the next upcoming test, whatever the session size', async () => {
    const { hook } = await setupTest(async (repo) => {
      await repo.saveList(list('next', '2026-10-30', [...twentyThree, 'Friend', 'friend']));
      await repo.saveList(list('later', '2026-11-06', ['zebra']));
    });
    const s = hook.result.current;
    expect(s.words).toHaveLength(24); // 23 + one 'friend'
    expect(s.words.every((w) => w.role === 'current' && w.listId === 'next')).toBe(true);
    expect(s.list?.id).toBe('next');
  });

  it('is not done until finish(), then saves one test session', async () => {
    const { repo, hook } = await setupTest(seedOneList);
    act(() => hook.result.current.next()); // index moves past nothing that ends it
    expect(hook.result.current.done).toBe(false);
    act(() => hook.result.current.record({ word: hook.result.current.words[0].word, kind: 'clean', ms: null }));
    act(() => hook.result.current.finish());
    await waitFor(() => expect(hook.result.current.done).toBe(true));
    const sessions = await repo.listSessions(felix.id);
    expect(sessions).toHaveLength(1);
    expect(sessions[0]).toMatchObject({ game: 'test', mode: 'normal', points: 10 }); // clean, no timer bonus with ms null
  });

  it('no lists: no words, not done, nothing saved', async () => {
    const { repo, hook } = await setupTest();
    expect(hook.result.current).toMatchObject({ words: [], list: null, done: false });
    expect(await repo.listSessions(felix.id)).toHaveLength(0);
  });

  it('leaving mid-test keeps first tries and saves no session', async () => {
    const { repo, hook } = await setupTest(seedOneList);
    act(() => hook.result.current.record({ word: hook.result.current.words[0].word, kind: 'miss', ms: null }));
    hook.unmount();
    expect(await repo.listAttempts(felix.id)).toHaveLength(1);
    expect(await repo.listSessions(felix.id)).toHaveLength(0);
  });
});

it('finish() does nothing for other games', async () => {
  const { hook } = await setup();
  act(() => hook.result.current.finish());
  expect(hook.result.current.done).toBe(false);
});
```

- [ ] **Step 2: Run and confirm they fail**

Run: `npx vitest run tests/screens/useSession.test.ts`
Expected: FAIL (`finish` / `list` missing; type errors on `'test'`).

- [ ] **Step 3: Implement**

- `types.ts`: `GameId = 'scramble' | 'misspell' | 'test'`.
- `games.ts`: add `ShellGameId`, retype `GAMES`. `SessionShell.tsx`: `isGame` narrows to `ShellGameId`; `RunProps.game: ShellGameId`.
- `useSession.ts` `loadSetup`: for `game === 'test'`, skip `usableFor`; `list = currentList(lists, localDate(now))`; `words = list ? testWords(list, rng).map((word) => ({ word, role: 'current', listId: list.id, state: before.get(normalizeWord(word)) ?? 'new' })) : []` where `before = summarize(priorAttempts)`. Store `list` on `Setup` (null for other games).
- Add `const [ended, setEnded] = useState(false)`; `done = setup !== null && (game === 'test' ? ended : index >= words.length)`; `finish = useCallback(() => { if (game === 'test') setEnded(true); }, [game])`.

- [ ] **Step 4: Run the hook tests and the whole suite**

Run: `npx vitest run tests/screens/useSession.test.ts && npm test && npm run typecheck`
Expected: all PASS (Scramble and Spot tests unchanged).

- [ ] **Step 5: Commit**

```bash
git add src/engine/types.ts src/screens/Session tests/screens/useSession.test.ts
git commit -m "feat(session): a 'test' game that asks the whole upcoming list (APP-46)"
```

---

### Task 3: One test word (`TestWord`)

**Files:**
- Create: `src/screens/PracticeTest/TestWord.tsx`
- Test: `tests/screens/TestWord.test.tsx`

**Interfaces:**
- Consumes: `spelledRight`, `nextHint`, `MAX_HINTS` (Task 1); `speak`, `speechSupported` (`src/app/speech.ts`).
- Produces:
  ```ts
  export const SUCCESS_MS = 600;
  export const REVEAL_MS = 2000;
  export function TestWord(props: {
    word: string;
    speakOnMount: boolean;                         // false when the tap that showed it already spoke it
    retry: boolean;                                // true once this word has had a Check (for "You got it!")
    onCheck(right: boolean, hinted: boolean): void; // every Check
    onNext(): void;                                 // after the success flash, or after the reveal
  }): JSX.Element;
  ```
  The parent keys it by round and index, so each word mounts fresh.

Behavior: status `'typing' | 'right' | 'wrong' | 'reveal'`. Check (form submit, disabled when the box is empty or status isn't `'typing'`) calls `onCheck` once, then: right → status `right`, text "Great job!" (or "You got it!" if this word already had a Check), `onNext` after `SUCCESS_MS`. Wrong → status `wrong`, "Not quite." with **Try again** (box back to the hinted prefix, status `typing`, refocus) and **Next word** (status `reveal`, "The word is {word}", `onNext` after `REVEAL_MS`). Hint (max 2, only while `typing`) sets the box to `nextHint(...)` and locks that prefix the way Scramble does (`onChange` rejects edits that don't start with it). `hinted` passed to `onCheck` is `hintsUsed > 0`. Hear it calls `speak(word)`. Timers cleared on unmount. The word is never shown before the reveal.

- [ ] **Step 1: Write the failing tests** (use the `mockSpeech` helper pattern from `tests/screens/Scramble.test.tsx`; `vi.useFakeTimers()` for the delays)

```ts
it('speaks the word on mount only when asked, and Hear it repeats it', () => {
  const speak = mockSpeech();
  const { unmount } = render(<TestWord word="because" speakOnMount retry={false} onCheck={vi.fn()} onNext={vi.fn()} />);
  expect(speak.mock.calls[0][0]).toMatchObject({ text: 'because' });
  fireEvent.click(screen.getByRole('button', { name: /Hear it/ }));
  expect(speak).toHaveBeenCalledTimes(2);
  unmount();
  speak.mockClear();
  render(<TestWord word="because" speakOnMount={false} retry={false} onCheck={vi.fn()} onNext={vi.fn()} />);
  expect(speak).not.toHaveBeenCalled();
});

it('never shows the word before an answer', () => {
  render(<TestWord word="because" speakOnMount={false} retry={false} onCheck={vi.fn()} onNext={vi.fn()} />);
  expect(screen.queryByText(/because/i)).toBeNull();
});

it('right: Great job!, then onNext after 600 ms; a second Check tap records nothing', () => {
  const onCheck = vi.fn(), onNext = vi.fn();
  render(<TestWord word="because" speakOnMount={false} retry={false} onCheck={onCheck} onNext={onNext} />);
  typeAndCheck('Because');
  fireEvent.click(screen.getByRole('button', { name: 'Check' }));
  expect(onCheck.mock.calls).toEqual([[true, false]]);
  expect(screen.getByText('Great job!')).toBeInTheDocument();
  act(() => vi.advanceTimersByTime(599));
  expect(onNext).not.toHaveBeenCalled();
  act(() => vi.advanceTimersByTime(1));
  expect(onNext).toHaveBeenCalledOnce();
});

it('wrong: Not quite. Try again clears the box; Next word reveals the spelling for 2 s', () => {
  const onCheck = vi.fn(), onNext = vi.fn();
  render(<TestWord word="because" speakOnMount={false} retry={false} onCheck={onCheck} onNext={onNext} />);
  typeAndCheck('becuase');
  expect(screen.getByText('Not quite.')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(screen.getByRole('textbox')).toHaveValue('');
  typeAndCheck('becaus');
  fireEvent.click(screen.getByRole('button', { name: 'Next word' }));
  expect(screen.getByText('because')).toBeInTheDocument();
  act(() => vi.advanceTimersByTime(2000));
  expect(onNext).toHaveBeenCalledOnce();
  expect(onCheck.mock.calls).toEqual([[false, false], [false, false]]);
});

it('a right retry says You got it!', () => {
  render(<TestWord word="because" speakOnMount={false} retry onCheck={vi.fn()} onNext={vi.fn()} />);
  typeAndCheck('because');
  expect(screen.getByText('You got it!')).toBeInTheDocument();
});

it('Hint fills the next letter, at most twice, and makes the Check hinted; Try again keeps hinted letters', () => {
  const onCheck = vi.fn();
  render(<TestWord word="don't" speakOnMount={false} retry={false} onCheck={onCheck} onNext={vi.fn()} />);
  const hint = screen.getByRole('button', { name: /Hint/ });
  fireEvent.click(hint);
  fireEvent.click(hint);
  expect(screen.getByRole('textbox')).toHaveValue('do');
  expect(hint).toBeDisabled();
  typeAndCheck('dont');
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(screen.getByRole('textbox')).toHaveValue('do');
  expect(onCheck).toHaveBeenLastCalledWith(false, true);
});

it('the box has autocorrect, autocapitalize and spellcheck off', () => {
  render(<TestWord word="because" speakOnMount={false} retry={false} onCheck={vi.fn()} onNext={vi.fn()} />);
  const box = screen.getByRole('textbox');
  expect(box).toHaveAttribute('autocorrect', 'off');
  expect(box).toHaveAttribute('autocapitalize', 'off');
  expect(box).toHaveAttribute('spellcheck', 'false');
});
```

(`typeAndCheck(v)` changes the textbox to `v` and clicks Check.)

- [ ] **Step 2: Run and confirm they fail**

Run: `npx vitest run tests/screens/TestWord.test.tsx`
Expected: FAIL, module not found.

- [ ] **Step 3: Implement `TestWord`**, styled like Scramble's typing mode (same pill classes, `aria-live="polite"` feedback area, `motion-safe:animate-shake` on a miss). Prompt line: "Listen and spell the word".

- [ ] **Step 4: Run and confirm they pass**

Run: `npx vitest run tests/screens/TestWord.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/screens/PracticeTest/TestWord.tsx tests/screens/TestWord.test.tsx
git commit -m "feat(test): one practice-test word with hints and retries (APP-46)"
```

---

### Task 4: Results (`TestResults`)

**Files:**
- Create: `src/screens/PracticeTest/TestResults.tsx`
- Test: `tests/screens/TestResults.test.tsx`

**Interfaces:**
- Consumes: `WordResult`, `testScore` (Task 1); `WordPill` (`src/components/WordPill`) for word chips if it fits.
- Produces: `export function TestResults(props: { results: WordResult[]; onPracticeMissed(): void; onDone(): void }): JSX.Element`

- [ ] **Step 1: Write the failing tests**

```ts
const r = (word: string, first: FirstTry, fixedOnRetry = false) => ({ word, first, fixedOnRetry });

it('shows the score, the right words with hint tags, and the missed words with retry tags', () => {
  render(<TestResults results={[r('because', 'clean'), r('said', 'hinted'), r('laugh', 'miss', true), r('enough', 'miss')]}
    onPracticeMissed={vi.fn()} onDone={vi.fn()} />);
  expect(screen.getByRole('heading', { name: 'Practice test done!' })).toBeInTheDocument();
  expect(screen.getByText('2 of 4 right · 50%')).toBeInTheDocument();
  const got = within(screen.getByRole('region', { name: /Got it \(2\)/ }));
  expect(got.getByText('said').closest('li')).toHaveTextContent('needed a hint');
  const missed = within(screen.getByRole('region', { name: /Missed \(2\)/ }));
  expect(missed.getByText('laugh').closest('li')).toHaveTextContent('got it on retry');
  expect(missed.getByText('enough').closest('li')).not.toHaveTextContent('got it on retry');
});

it('offers practice of the missed words, and Done', () => {
  const onPracticeMissed = vi.fn(), onDone = vi.fn();
  render(<TestResults results={[r('a', 'miss'), r('b', 'clean')]} onPracticeMissed={onPracticeMissed} onDone={onDone} />);
  fireEvent.click(screen.getByRole('button', { name: 'Practice the 1 missed word' }));
  fireEvent.click(screen.getByRole('button', { name: 'Done' }));
  expect(onPracticeMissed).toHaveBeenCalledOnce();
  expect(onDone).toHaveBeenCalledOnce();
});

it('no misses: no practice button and no Missed section', () => {
  render(<TestResults results={[r('a', 'clean')]} onPracticeMissed={vi.fn()} onDone={vi.fn()} />);
  expect(screen.queryByRole('button', { name: /Practice the/ })).toBeNull();
  expect(screen.queryByRole('region', { name: /Missed/ })).toBeNull();
});
```

(Sections are `<section aria-labelledby>` with an `h2` "✅ Got it (n)" / "❌ Missed (n)"; words in a `<ul>`.)

- [ ] **Step 2: Run and confirm they fail**

Run: `npx vitest run tests/screens/TestResults.test.tsx`
Expected: FAIL, module not found.

- [ ] **Step 3: Implement `TestResults`**

- [ ] **Step 4: Run and confirm they pass**

Run: `npx vitest run tests/screens/TestResults.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/screens/PracticeTest/TestResults.tsx tests/screens/TestResults.test.tsx
git commit -m "feat(test): practice-test results screen (APP-46)"
```

---

### Task 5: The Practice Test screen and route

**Files:**
- Create: `src/screens/PracticeTest/PracticeTest.tsx`
- Modify: `src/App.tsx:54` (add `<Route path="play/test" element={<PracticeTest />} />` next to `play/:game`)
- Test: `tests/screens/PracticeTest.test.tsx`

**Interfaces:**
- Consumes: `useSession('test')` with `list`, `words`, `record`, `finish`, `done`, `summary`, `loading`, `error`, `retry` (Task 2); `initTest`, `testReducer`, `attemptFor`, `formatTestDate` (Task 1); `TestWord` (Task 3); `TestResults` (Task 4); `SessionDone`; `speak`, `speechSupported`.
- Produces: `export function PracticeTest(): JSX.Element` (reads `:id` from the route). "Play again" on `SessionDone` remounts the run with a fresh shuffle, as `SessionShell` does with a `round` key.

Screen states, in order of precedence:
- `!speechSupported()`: "Practice Test needs your device's voice to say the words." plus the ← home link. No session work starts (render this before mounting the run).
- `error === 'load'`: same message and buttons as `SessionShell`'s load error.
- `loading`: "Getting your words ready…".
- `words.length === 0`: "No spelling list yet. Ask a grown-up to add one." plus home link.
- `done`: `SessionDone`.
- Header (all phases below): ← home link, "Practice test: {list.name}" and " · {formatTestDate(testDate)}" when there is a test date; during `test`/`missed`, a `ProgressBar` and "{index + 1} of {words.length}".
- `start`: list name, "{n} words", **Start test**. Its click calls `speak(firstWord)` then dispatches `start`.
- `test` / `missed`: `<TestWord key={\`${phase}-${index}\`} word={words[index]} speakOnMount={index > 0} retry={tried} … />`. `onCheck(right, hinted)`: `kind = attemptFor(state, right, hinted)`; if not null, `record({ word, kind, ms: null })`; then dispatch `check`. `onNext`: dispatch `next`.
- `results`: `TestResults`; practice button speaks the first missed word then dispatches `practiceMissed`; Done calls `finish()`.
- `missedDone`: "You got {missedRight} of {words.length} this time" and **Done** → `finish()`.

Keep state in `useReducer(testReducer, words, initTest)` inside a child that mounts after loading, so `words` is final.

- [ ] **Step 1: Write the failing integration tests** (full `App` with `createMemoryRepo` and `stubAuth`, as in `tests/screens/ScrambleSession.test.tsx`; `mockSpeech`; a list with `testDate: '2099-01-01'` and 3 words; read the spoken word from `speak.mock.calls.at(-1)[0].text` to know which word is asked)

```ts
it('runs a whole test: right, miss + fixed on retry, miss; results; missed round; done screen', async () => {
  // words: ['because', 'said', 'laugh']
  // Start test -> word 1 spoken. Answer the spoken word right -> "Great job!" -> "2 of 3".
  // Word 2: wrong, Try again, right -> "You got it!". Word 3: wrong, Next word.
  // Results: "1 of 3 right · 33%"; one Missed word tagged "got it on retry".
  // Attempts in the repo: one clean, two miss, one practice (no record for the wrong retry).
  // Practice the 2 missed words: right, then wrong + Next word -> "You got 1 of 2 this time".
  // Done -> "Nice work!"; one session saved with game 'test'.
});

it('Done on the results skips the missed round and saves the session', async () => { /* … */ });

it('header shows the list name, test date and progress', async () => {
  // "Practice test: Week 9 · Thu, Jan 1" for testDate 2099-01-01; "1 of 3" after Start.
});

it('no lists: says so, saves nothing', async () => { /* "No spelling list yet." and zero sessions */ });

it('no speech: says the game needs a voice', async () => {
  vi.stubGlobal('speechSynthesis', undefined);
  // "Practice Test needs your device's voice to say the words."
});
```

Write each test body out in full; the comments above fix what each asserts. Use `vi.useFakeTimers({ shouldAdvanceTime: true })` or `findBy…` with `{ timeout: 3000 }` for the 600 ms / 2 s delays.

- [ ] **Step 2: Run and confirm they fail**

Run: `npx vitest run tests/screens/PracticeTest.test.tsx`
Expected: FAIL (route redirects home; screen missing).

- [ ] **Step 3: Implement `PracticeTest.tsx` and add the route**

- [ ] **Step 4: Run and confirm they pass, then the whole suite**

Run: `npx vitest run tests/screens/PracticeTest.test.tsx && npm test`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/screens/PracticeTest/PracticeTest.tsx src/App.tsx tests/screens/PracticeTest.test.tsx
git commit -m "feat(test): Practice Test screen and route (APP-46)"
```

---

### Task 6: Kid home button

**Files:**
- Modify: `src/screens/KidHome/KidHome.tsx:116-126` (nav)
- Test: `tests/screens/KidHome.test.tsx`

**Interfaces:**
- Consumes: `speechSupported` (`src/app/speech.ts`); `lists` already loaded in `KidHome`.
- Produces: a `Link` to `${base}/play/test`, text "📝 Practice Test" (emoji `aria-hidden`), `bg-primary text-white`, placed after Spot the Misspelling and before Practice extra words. Shown only when `speechSupported() && lists.length > 0`.

- [ ] **Step 1: Write the failing tests** (use the file's existing render helper and `mockSpeech`)

```ts
it('shows Practice Test after Spot the Misspelling when there is a list and a voice', async () => {
  mockSpeech();
  await renderHome(/* with one list */);
  const links = within(await screen.findByRole('navigation', { name: 'Games' })).getAllByRole('link');
  expect(links.map((l) => l.textContent?.trim())).toEqual([
    '🔀 Scramble', '🔍 Spot the Misspelling', '📝 Practice Test', '➕ Practice extra words',
  ]);
  expect(screen.getByRole('link', { name: /Practice Test/ })).toHaveAttribute('href', `/kid/${felix.id}/play/test`);
});

it('hides Practice Test without speech', async () => {
  vi.stubGlobal('speechSynthesis', undefined);
  await renderHome(/* with one list */);
  await screen.findByRole('navigation', { name: 'Games' });
  expect(screen.queryByRole('link', { name: /Practice Test/ })).toBeNull();
});

it('hides Practice Test with no lists', async () => {
  mockSpeech();
  await renderHome(/* no lists */);
  await screen.findByRole('navigation', { name: 'Games' });
  expect(screen.queryByRole('link', { name: /Practice Test/ })).toBeNull();
});
```

Match the link-text assertion to how the existing tests read nav text (adjust whitespace handling if the emoji span renders differently).

- [ ] **Step 2: Run and confirm they fail**

Run: `npx vitest run tests/screens/KidHome.test.tsx`
Expected: FAIL, no Practice Test link.

- [ ] **Step 3: Add the link**

- [ ] **Step 4: Run and confirm they pass**

Run: `npx vitest run tests/screens/KidHome.test.tsx`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/screens/KidHome/KidHome.tsx tests/screens/KidHome.test.tsx
git commit -m "feat(home): Practice Test button (APP-46)"
```

---

### Task 7: Full verification

- [ ] **Step 1: Run everything**

Run: `npm test && npm run lint && npm run typecheck && npm run build`
Expected: all pass, no new lint warnings.

- [ ] **Step 2: Try it in the browser**

Run `npm run dev`, open a kid with a list, play a short test end to end (right, hint, miss + retry, miss + Next word, results, missed round, Done). Confirm Scramble and Spot the Misspelling still play one word each.

- [ ] **Step 3: Commit any fixes** with a message naming what was fixed.
