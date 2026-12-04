import { useReducer, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { speak, speechSupported } from '../../app/speech';
import { ProgressBar } from '../../components/ProgressBar';
import { attemptFor, formatTestDate, initTest, testReducer } from '../../engine/practiceTest';
import type { WordList } from '../../engine/types';
import { SessionDone } from '../Session/SessionDone';
import { useSession, type RecordInput } from '../Session/useSession';
import { TestResults } from './TestResults';
import { TestWord } from './TestWord';

const pillLink =
  'flex min-h-12 items-center justify-center rounded-full px-6 text-lg font-semibold transition active:scale-95';

// /kid/:id/play/test. "Play again" remounts the run with a fresh shuffle.
export function PracticeTest() {
  const { id } = useParams();
  const [round, setRound] = useState(0);
  const home = `/kid/${id}`;
  if (!speechSupported()) {
    return (
      <Page home={home}>
        <Message>Practice Test needs your device's voice to say the words.</Message>
      </Page>
    );
  }
  return <TestRun key={round} home={home} onPlayAgain={() => setRound((r) => r + 1)} />;
}

function TestRun({ home, onPlayAgain }: { home: string; onPlayAgain(): void }) {
  const s = useSession('test');
  if (s.error) {
    return (
      <Page home={home}>
        <Message>Couldn't get your words. Check your connection.</Message>
        <div className="flex flex-wrap justify-center gap-3">
          <button type="button" onClick={s.retry} className={`${pillLink} bg-primary text-white`}>
            Try again
          </button>
          <Link to={home} className={`${pillLink} border border-slate-300 text-slate-600`}>
            Go home
          </Link>
        </div>
      </Page>
    );
  }
  if (s.loading) {
    return (
      <Page home={home}>
        <p className="py-20 text-center text-lg text-slate-500">Getting your words ready…</p>
      </Page>
    );
  }
  if (s.done) {
    return (
      <main className="mx-auto flex min-h-screen max-w-2xl flex-col gap-6 px-4 py-6">
        <SessionDone summary={s.summary} awardsHref={`${home}/awards`} homeHref={home} onPlayAgain={onPlayAgain} />
      </main>
    );
  }
  if (!s.list || s.words.length === 0) {
    return (
      <Page home={home}>
        <Message>No spelling list yet. Ask a grown-up to add one.</Message>
      </Page>
    );
  }
  return (
    <TestFlow
      home={home}
      list={s.list}
      words={s.words.map((w) => w.word)}
      record={s.record}
      finish={s.finish}
    />
  );
}

interface FlowProps {
  home: string;
  list: WordList;
  words: string[];
  record(r: RecordInput): void;
  finish(): void;
}

function TestFlow({ home, list, words, record, finish }: FlowProps) {
  const [state, dispatch] = useReducer(testReducer, words, initTest);
  const { phase, index } = state;
  const word = state.words[index];
  const title = `Practice test: ${list.name}${list.testDate ? ` · ${formatTestDate(list.testDate)}` : ''}`;

  function start() {
    speak(state.words[0]); // inside the tap, so iPhone/iPad Safari lets speech play
    dispatch({ type: 'start' });
  }

  function practiceMissed() {
    const firstMissed = state.results.find((r) => r.first === 'miss');
    if (firstMissed) speak(firstMissed.word);
    dispatch({ type: 'practiceMissed' });
  }

  function onCheck(right: boolean, hinted: boolean) {
    const kind = attemptFor(state, right, hinted);
    if (kind) record({ word, kind, ms: null });
    dispatch({ type: 'check', right, hinted });
  }

  const playing = phase === 'test' || phase === 'missed';

  return (
    <Page
      home={home}
      header={
        playing && (
          <>
            <div className="flex-1">
              <ProgressBar value={index} max={state.words.length} label="Test progress" />
            </div>
            <span className="text-sm font-semibold text-slate-500">
              {index + 1} of {state.words.length}
            </span>
          </>
        )
      }
    >
      <p className="text-center font-semibold text-slate-600">{title}</p>
      {phase === 'start' && (
        <div className="flex flex-col items-center gap-5 py-8 text-center">
          <p className="text-2xl font-bold text-slate-800">{state.words.length} words</p>
          <button type="button" onClick={start} className={`${pillLink} bg-primary text-white`}>
            Start test
          </button>
        </div>
      )}
      {playing && (
        <section className="rounded-3xl bg-white p-6 shadow-sm sm:p-8">
          <TestWord
            key={phase} // one box per round; see TestWord
            word={word}
            speakOnMount={index > 0}
            retry={state.tried}
            onCheck={onCheck}
            onNext={() => dispatch({ type: 'next' })}
          />
        </section>
      )}
      {phase === 'results' && (
        <TestResults results={state.results} onPracticeMissed={practiceMissed} onDone={finish} />
      )}
      {phase === 'missedDone' && (
        <div className="flex flex-col items-center gap-5 py-8 text-center">
          <p className="text-2xl font-bold text-slate-800">
            You got {state.missedRight} of {state.words.length} this time
          </p>
          <button type="button" onClick={finish} className={`${pillLink} bg-primary text-white`}>
            Done
          </button>
        </div>
      )}
    </Page>
  );
}

function Page({ home, header, children }: { home: string; header?: ReactNode; children: ReactNode }) {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col gap-6 px-4 py-6">
      <div className="flex items-center gap-3">
        <Link
          to={home}
          aria-label="Back to home"
          className="flex min-h-11 min-w-11 items-center justify-center rounded-full border border-slate-300 font-semibold text-slate-600 hover:bg-white"
        >
          ←
        </Link>
        {header}
      </div>
      {children}
    </main>
  );
}

function Message({ children }: { children: ReactNode }) {
  return <p className="py-12 text-center text-xl font-semibold text-slate-700">{children}</p>;
}
