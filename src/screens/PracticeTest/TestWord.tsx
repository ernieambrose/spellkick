import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { speak, speechSupported } from '../../app/speech';
import { oneKeystroke } from '../../engine/keystroke';
import { MAX_HINTS, nextHint, spelledRight } from '../../engine/practiceTest';

export const SUCCESS_MS = 600; // "Great job!" shows this long before the next word
export const REVEAL_MS = 2000; // the correct spelling shows this long after Next word

type Status = 'typing' | 'right' | 'wrong' | 'reveal';

interface Props {
  word: string;
  speakOnMount: boolean; // false when the tap that showed the first word already said it
  retry: boolean; // this word already had a Check (so a right answer is "You got it!")
  onCheck(right: boolean, hinted: boolean): void; // every Check
  onNext(): void; // after the success flash, or after the reveal
}

/**
 * One Practice Test word at a time: hear it, type it with no letters shown. The parent changes
 * `word` in place rather than remounting, so the same text box (and the iPad keyboard) stays up.
 */
export function TestWord({ word, speakOnMount, retry, onCheck, onNext }: Props) {
  const [typed, setTyped] = useState('');
  const [locked, setLocked] = useState(''); // hinted start of the word; can't be deleted
  const [hintsUsed, setHintsUsed] = useState(0);
  const [status, setStatus] = useState<Status>('typing');
  const [checked, setChecked] = useState(retry);
  const [shownWord, setShownWord] = useState(word);
  if (word !== shownWord) {
    // A new word: start fresh (React's "reset state when a prop changes" pattern).
    setShownWord(word);
    setTyped('');
    setLocked('');
    setHintsUsed(0);
    setStatus('typing');
    setChecked(retry);
  }
  const busy = useRef(false); // guards a double tap before the re-render disables Check
  const timers = useRef<number[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const canSpeak = speechSupported();
  const spokenFor = useRef(speakOnMount ? null : word); // the word already said aloud

  useEffect(() => {
    if (spokenFor.current === word) return; // also keeps StrictMode's second run quiet
    spokenFor.current = word;
    speak(word);
  }, [word]);

  useEffect(() => {
    busy.current = false;
  }, [word]);

  useEffect(() => {
    if (status === 'typing') input.current?.focus();
  }, [status, word]);

  useEffect(() => () => timers.current.forEach((t) => clearTimeout(t)), []);

  const later = (ms: number, fn: () => void) => timers.current.push(window.setTimeout(fn, ms));
  const typing = status === 'typing';
  const canCheck = typing && typed.trim().length > 0;

  function check(e: FormEvent) {
    e.preventDefault();
    if (!canCheck || busy.current) return;
    busy.current = true;
    const right = spelledRight(typed, word);
    onCheck(right, hintsUsed > 0);
    if (right) {
      setStatus('right');
      later(SUCCESS_MS, onNext);
    } else {
      setStatus('wrong');
      setChecked(true);
    }
  }

  function tryAgain() {
    setTyped(locked);
    setStatus('typing');
    busy.current = false;
  }

  function nextWord() {
    setStatus('reveal');
    later(REVEAL_MS, onNext);
  }

  function hint() {
    if (!typing || hintsUsed >= MAX_HINTS) return;
    const next = nextHint(typed, word);
    if (next === null) return;
    setTyped(next);
    setLocked(next);
    setHintsUsed(hintsUsed + 1);
  }

  // Keep focus in the box when a button is tapped, so the iPad keyboard doesn't close.
  const keepFocus = (e: MouseEvent) => e.preventDefault();

  const pill = 'min-h-12 rounded-full px-6 text-lg font-semibold transition active:scale-95 disabled:opacity-40';

  return (
    <div className="flex flex-col items-center gap-6">
      <p className="text-lg font-semibold text-slate-600">Listen and spell the word</p>

      <form onSubmit={check} className="flex w-full max-w-sm flex-col items-center gap-3">
        <input
          ref={input}
          aria-label="Type the word"
          value={typed}
          onChange={(e) => {
            const v = e.target.value;
            if (typing && oneKeystroke(typed, v)) setTyped(v.startsWith(locked) ? v : locked); // see oneKeystroke
          }}
          readOnly={!typing} // not disabled: disabling blurs the box and closes the iPad keyboard
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
          className={`min-h-14 w-full rounded-2xl border-2 px-4 text-center text-2xl font-semibold outline-none focus:border-primary ${
            status === 'right' ? 'border-mastered bg-mastered-bg text-mastered-text' : 'border-slate-300'
          } ${status === 'wrong' ? 'motion-safe:animate-shake' : ''}`}
        />
        <button type="submit" disabled={!canCheck} className={`${pill} w-full bg-primary text-white`}>
          Check
        </button>
      </form>

      <div aria-live="polite" className="min-h-8 text-center text-xl font-bold">
        {status === 'right' && <p className="text-mastered-text">{checked ? 'You got it!' : 'Great job!'}</p>}
        {status === 'wrong' && <p className="text-slate-600">Not quite.</p>}
        {status === 'reveal' && (
          <p className="text-tricky-text">
            The word is <span className="text-2xl">{word}</span>
          </p>
        )}
      </div>

      {status === 'wrong' && (
        <div className="flex flex-wrap justify-center gap-3">
          <button type="button" onClick={tryAgain} className={`${pill} bg-primary text-white`}>
            Try again
          </button>
          <button type="button" onClick={nextWord} className={`${pill} border border-slate-300 text-slate-600`}>
            Next word
          </button>
        </div>
      )}

      <div className="flex flex-wrap justify-center gap-3">
        {canSpeak && (
          <button type="button" onMouseDown={keepFocus} onClick={() => speak(word)} className={`${pill} bg-review-bg text-review-text`}>
            <span aria-hidden="true">🔊 </span>Hear it
          </button>
        )}
        <button
          type="button"
          disabled={!typing || hintsUsed >= MAX_HINTS}
          onMouseDown={keepFocus}
          onClick={hint}
          className={`${pill} bg-tricky-bg text-tricky-text`}
        >
          <span aria-hidden="true">💡 </span>Hint
        </button>
      </div>
    </div>
  );
}
