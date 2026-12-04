import { useId, type ReactNode } from 'react';
import { WordPill, type PillTone } from '../../components/WordPill';
import { testScore, type WordResult } from '../../engine/practiceTest';

interface Props {
  results: WordResult[];
  onPracticeMissed(): void;
  onDone(): void;
}

const pill = 'flex min-h-12 items-center justify-center rounded-full px-6 text-lg font-semibold transition active:scale-95';

/** The honest score: first tries only. Shown at the end of every full test. */
export function TestResults({ results, onPracticeMissed, onDone }: Props) {
  const { right, total, percent } = testScore(results);
  const got = results.filter((r) => r.first !== 'miss');
  const missed = results.filter((r) => r.first === 'miss');

  return (
    <div className="flex flex-col items-center gap-6 text-center">
      <h1 className="text-3xl font-bold text-primary">Practice test done!</h1>
      <p className="text-2xl font-bold text-slate-800">
        {right} of {total} right · {percent}%
      </p>

      {got.length > 0 && (
        <WordGroup title={`✅ Got it (${got.length})`}>
          {got.map((r) => (
            <WordItem key={r.word} word={r.word} tone="mastered" tag={r.first === 'hinted' ? 'needed a hint' : null} />
          ))}
        </WordGroup>
      )}
      {missed.length > 0 && (
        <WordGroup title={`❌ Missed (${missed.length})`}>
          {missed.map((r) => (
            <WordItem key={r.word} word={r.word} tone="tricky" tag={r.fixedOnRetry ? 'got it on retry' : null} />
          ))}
        </WordGroup>
      )}

      <div className="flex w-full max-w-sm flex-col gap-3">
        {missed.length > 0 && (
          <button type="button" onClick={onPracticeMissed} className={`${pill} bg-primary text-white`}>
            Practice the {missed.length} missed word{missed.length === 1 ? '' : 's'}
          </button>
        )}
        <button
          type="button"
          onClick={onDone}
          className={`${pill} ${missed.length > 0 ? 'border border-slate-300 text-slate-600' : 'bg-primary text-white'}`}
        >
          Done
        </button>
      </div>
    </div>
  );
}

function WordGroup({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex w-full flex-col items-center gap-3">
      <h2 id={id} className="text-xl font-bold text-slate-700">
        {title}
      </h2>
      <ul className="flex flex-wrap justify-center gap-2">{children}</ul>
    </section>
  );
}

function WordItem({ word, tone, tag }: { word: string; tone: PillTone; tag: string | null }) {
  return (
    <li>
      <WordPill tone={tone}>
        <span>{word}</span>
        {tag && <span className="ml-2 text-sm font-normal">({tag})</span>}
      </WordPill>
    </li>
  );
}
