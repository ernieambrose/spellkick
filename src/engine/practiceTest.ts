import { shuffle, type Rng } from './rng';
import type { AttemptKind, WordList } from './types';
import { normalizeWord } from './words';

// The Practice Test (APP-46): hear a word, spell it with no letters shown. The first try is the grade.

export const MAX_HINTS = 2; // hint taps per word, as in Scramble

/** Every word on the list once (matched ignoring case; the first spelling is kept), in a random order. */
export function testWords(list: WordList, rng: Rng): string[] {
  const seen = new Map<string, string>();
  for (const w of list.words) if (!seen.has(normalizeWord(w))) seen.set(normalizeWord(w), w);
  return shuffle([...seen.values()], rng);
}

// Case and curly vs straight apostrophes don't matter; apostrophes, hyphens and spaces do.
const foldChar = (c: string) => (c === '’' ? "'" : c.toLowerCase());
const fold = (s: string) => [...normalizeWord(s)].map(foldChar).join('');

export function spelledRight(typed: string, word: string): boolean {
  return fold(typed) === fold(word);
}

/**
 * What Hint puts in the box: the kid's text up to their first wrong character, plus the next
 * correct one (which may be an apostrophe, hyphen or space). null when the box is already right.
 */
export function nextHint(typed: string, word: string): string | null {
  if (spelledRight(typed, word)) return null;
  let i = 0;
  while (i < typed.length && i < word.length && foldChar(typed[i]) === foldChar(word[i])) i++;
  if (i >= word.length) return typed.slice(0, word.length); // the word plus extra characters
  return typed.slice(0, i) + word[i];
}

export type FirstTry = 'clean' | 'hinted' | 'miss';

export interface WordResult {
  word: string;
  first: FirstTry;
  fixedOnRetry: boolean; // missed on the first try, then spelled right on a retry
}

export type Phase = 'start' | 'test' | 'results' | 'missed' | 'missedDone';

export interface TestState {
  phase: Phase;
  words: string[]; // the round being played: the test, then the missed words
  index: number;
  results: WordResult[]; // test first tries, in the order asked
  tried: boolean; // the current word has had at least one Check
  missedRight: number; // missed round: words right on their first Check in that round
}

export type TestAction =
  | { type: 'start' }
  | { type: 'check'; right: boolean; hinted: boolean }
  | { type: 'next' }
  | { type: 'practiceMissed' };

export function initTest(words: string[]): TestState {
  return { phase: 'start', words, index: 0, results: [], tried: false, missedRight: 0 };
}

const firstTry = (right: boolean, hinted: boolean): FirstTry => (!right ? 'miss' : hinted ? 'hinted' : 'clean');

export function testReducer(s: TestState, a: TestAction): TestState {
  switch (a.type) {
    case 'start':
      return s.phase === 'start' ? { ...s, phase: 'test' } : s;
    case 'check': {
      if (s.phase === 'test') {
        const word = s.words[s.index];
        if (!s.tried) {
          return { ...s, tried: true, results: [...s.results, { word, first: firstTry(a.right, a.hinted), fixedOnRetry: false }] };
        }
        if (!a.right) return s;
        const results = s.results.map((r, i) =>
          i === s.results.length - 1 && r.first === 'miss' ? { ...r, fixedOnRetry: true } : r,
        );
        return { ...s, results };
      }
      if (s.phase === 'missed') {
        return { ...s, tried: true, missedRight: s.missedRight + (!s.tried && a.right ? 1 : 0) };
      }
      return s;
    }
    case 'next': {
      if (s.phase !== 'test' && s.phase !== 'missed') return s;
      const index = s.index + 1;
      if (index < s.words.length) return { ...s, index, tried: false };
      return { ...s, index, tried: false, phase: s.phase === 'test' ? 'results' : 'missedDone' };
    }
    case 'practiceMissed': {
      if (s.phase !== 'results') return s;
      const words = s.results.filter((r) => r.first === 'miss').map((r) => r.word);
      return words.length === 0 ? s : { ...s, phase: 'missed', words, index: 0, tried: false, missedRight: 0 };
    }
  }
}

/** What a Check records, given the state before it: the first try on the test is the grade. */
export function attemptFor(s: TestState, right: boolean, hinted: boolean): AttemptKind | null {
  if (s.phase === 'test' && !s.tried) return firstTry(right, hinted);
  return right ? 'practice' : null;
}

export function testScore(results: WordResult[]): { right: number; total: number; percent: number } {
  const right = results.filter((r) => r.first !== 'miss').length;
  const total = results.length;
  return { right, total, percent: total === 0 ? 0 : Math.round((right / total) * 100) };
}

/** 'YYYY-MM-DD' -> 'Fri, Dec 5' (read at local noon so the day never shifts). */
export function formatTestDate(date: string): string {
  return new Date(`${date}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}
