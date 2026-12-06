import {
  attemptFor,
  formatTestDate,
  initTest,
  nextHint,
  spelledRight,
  testReducer,
  testScore,
  testWords,
  type FirstTry,
  type TestAction,
} from '../../src/engine/practiceTest';
import { seededRng } from '../../src/engine/rng';
import type { WordList } from '../../src/engine/types';

const baseList: WordList = {
  id: 'l1',
  profileId: 'p1',
  name: 'Unit 7',
  testDate: '2026-12-05',
  source: 'school',
  author: null,
  words: [],
  createdAt: '2026-11-30T12:00:00.000Z',
};
const twentyThree = Array.from({ length: 23 }, (_, i) => `word${i}`);

describe('testWords', () => {
  it('every unique word of the list, shuffled, first casing kept', () => {
    const list = { ...baseList, words: ['Friend', 'because', 'friend', 'said', 'laugh'] };
    const words = testWords(list, seededRng(1));
    expect([...words].sort()).toEqual(['because', 'Friend', 'said', 'laugh'].sort());
    expect(words).toHaveLength(4);
  });

  it('ignores the words-per-practice size: 23 words in, 23 out', () => {
    expect(testWords({ ...baseList, words: twentyThree }, seededRng(1))).toHaveLength(23);
  });

  it('shuffles', () => {
    expect(testWords({ ...baseList, words: twentyThree }, seededRng(1))).not.toEqual(twentyThree);
  });
});

describe('spelledRight', () => {
  it.each([
    ['february', 'February', true],
    ['  because ', 'because', true],
    ['don’t', "don't", true], // curly apostrophe from an iPad keyboard
    ["don't", 'don’t', true],
    ['dont', "don't", false], // apostrophe must be typed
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
    expect(nextHint('bex', 'because')).toBe('bec'); // replaces from the first wrong letter
    expect(nextHint('BEC', 'because')).toBe('BECa'); // keeps the kid's casing for what they typed right
  });

  it('reveals apostrophes, hyphens and spaces as the next character', () => {
    expect(nextHint('don', "don't")).toBe("don'");
    expect(nextHint('don’', "don't")).toBe('don’t'); // a curly typed apostrophe counts as right
    expect(nextHint('well', 'well-known')).toBe('well-');
    expect(nextHint('ice', 'ice cream')).toBe('ice ');
  });

  it('null when the box already spells the word', () => expect(nextHint('because', 'because')).toBeNull());
});

describe('testReducer', () => {
  const play = (words: string[], ...actions: TestAction[]) => actions.reduce(testReducer, initTest(words));
  const check = (right: boolean, hinted = false): TestAction => ({ type: 'check', right, hinted });
  const next: TestAction = { type: 'next' };
  const start: TestAction = { type: 'start' };

  it('starts on the start screen, then the first word', () => {
    expect(initTest(['a', 'b']).phase).toBe('start');
    expect(play(['a', 'b'], start)).toMatchObject({ phase: 'test', index: 0, tried: false });
  });

  it('the first Check is the grade; a right retry marks fixedOnRetry', () => {
    const s = play(
      ['laugh', 'said', 'enough'],
      start,
      check(true),
      next, // laugh: clean
      check(false),
      check(true),
      next, // said: miss, then right on retry
      check(true, true),
      next, // enough: hinted
    );
    expect(s.results).toEqual([
      { word: 'laugh', first: 'clean', fixedOnRetry: false },
      { word: 'said', first: 'miss', fixedOnRetry: true },
      { word: 'enough', first: 'hinted', fixedOnRetry: false },
    ]);
    expect(s.phase).toBe('results');
  });

  it('a miss then Next word stays a miss without a retry tag', () => {
    const s = play(['said'], start, check(false), check(false), next);
    expect(s.results).toEqual([{ word: 'said', first: 'miss', fixedOnRetry: false }]);
  });

  it('practiceMissed plays every first-try miss, including ones fixed on retry', () => {
    const s = play(
      ['a', 'b', 'c'],
      start,
      check(false),
      next,
      check(false),
      check(true),
      next,
      check(true),
      next,
      { type: 'practiceMissed' },
    );
    expect(s).toMatchObject({ phase: 'missed', words: ['a', 'b'], index: 0, tried: false, missedRight: 0 });
  });

  it('the missed round counts first-Check rights and ends on missedDone without touching the test results', () => {
    const before = play(['a', 'b'], start, check(false), next, check(false), next);
    const s = [{ type: 'practiceMissed' } as const, check(true), next, check(false), check(true), next].reduce(
      testReducer,
      before,
    );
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
