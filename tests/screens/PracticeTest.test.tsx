import { act, fireEvent, render, screen } from '@testing-library/react';
import App from '../../src/App';
import { createMemoryRepo } from '../../src/data/memoryRepo';
import type { Profile } from '../../src/engine/types';
import { stubAuth } from '../helpers/auth';
import { typeLetters } from '../helpers/typing';

// The Practice Test through the real app: route, session, recording, results, done screen.
const felix: Profile = {
  id: 'kid-1',
  name: 'Felix',
  grade: 3,
  generatedLevel: 3,
  pinHash: null,
  timerOn: true,
  theme: 'default',
  createdAt: '2026-10-01T12:00:00.000Z',
};
const WORDS = ['because', 'said', 'laugh'];

function mockSpeech() {
  const speak = vi.fn();
  vi.stubGlobal('speechSynthesis', { speak, cancel: vi.fn() });
  vi.stubGlobal(
    'SpeechSynthesisUtterance',
    class {
      text: string;
      lang = '';
      rate = 1;
      constructor(text: string) {
        this.text = text;
      }
    },
  );
  return speak;
}

async function open(withList = true) {
  const repo = createMemoryRepo();
  await repo.saveProfile(felix);
  if (withList) {
    const base = { profileId: felix.id, source: 'school' as const, author: null, createdAt: '2026-10-20T12:00:00.000Z' };
    await repo.saveList({ ...base, id: 'list-1', name: 'Week 9', testDate: '2099-01-01', words: WORDS });
    await repo.saveList({ ...base, id: 'list-2', name: 'Week 8', testDate: null, words: ['zebra'] });
  }
  localStorage.setItem('spellkick.activeProfile', felix.id);
  window.history.pushState({}, '', `/kid/${felix.id}/play/test`);
  render(<App repo={repo} authClient={stubAuth({ signedIn: true })} />);
  return repo;
}

let speak: ReturnType<typeof mockSpeech>;
const spoken = () => speak.mock.calls.at(-1)![0].text as string;
const box = () => screen.getByRole('textbox', { name: 'Type the word' });
function answer(value: string) {
  typeLetters(box(), value);
  fireEvent.click(screen.getByRole('button', { name: 'Check' }));
}
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ shouldAdvanceTime: true });
  speak = mockSpeech();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('Practice Test', () => {
  it('runs a whole test: right, miss fixed on retry, miss; results; missed round; done screen', async () => {
    const repo = await open();
    fireEvent.click(await screen.findByRole('button', { name: 'Start test' }));
    expect(screen.getByText('1 of 3')).toBeInTheDocument();

    const first = spoken(); // right on the first try
    answer(first);
    expect(screen.getByText('Great job!')).toBeInTheDocument();
    wait(600);
    expect(screen.getByText('2 of 3')).toBeInTheDocument();

    const second = spoken(); // wrong, then right on a retry
    expect(second).not.toBe(first);
    answer('xx');
    expect(screen.getByText('Not quite.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    answer('yy'); // a wrong retry records nothing
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    answer(second);
    expect(screen.getByText('You got it!')).toBeInTheDocument();
    wait(600);

    const third = spoken(); // wrong, then Next word
    answer('zz');
    fireEvent.click(screen.getByRole('button', { name: 'Next word' }));
    expect(screen.getByText(third)).toBeInTheDocument();
    wait(2000);

    expect(screen.getByRole('heading', { name: 'Practice test done!' })).toBeInTheDocument();
    expect(screen.getByText('1 of 3 right · 33%')).toBeInTheDocument();
    expect(screen.getByText(second).closest('li')).toHaveTextContent('got it on retry');
    expect(screen.getByText(third).closest('li')).not.toHaveTextContent('got it on retry');

    const kinds = (await repo.listAttempts(felix.id)).map((a) => `${a.word}:${a.kind}`).sort();
    expect(kinds).toEqual([`${first}:clean`, `${second}:miss`, `${second}:practice`, `${third}:miss`].sort());

    fireEvent.click(screen.getByRole('button', { name: 'Practice the 2 missed words' }));
    expect(screen.getByText('1 of 2')).toBeInTheDocument();
    answer(spoken());
    wait(600);
    answer('nope');
    fireEvent.click(screen.getByRole('button', { name: 'Next word' }));
    wait(2000);
    expect(screen.getByText('You got 1 of 2 this time')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(await screen.findByRole('heading', { name: 'Nice work!' })).toBeInTheDocument();
    const sessions = await repo.listSessions(felix.id);
    expect(sessions).toHaveLength(1);
    expect(sessions[0].game).toBe('test');
    expect((await repo.listAttempts(felix.id)).filter((a) => a.kind === 'practice')).toHaveLength(2);
  });

  it('Done on the results skips the missed round and saves the session', async () => {
    const repo = await open();
    fireEvent.click(await screen.findByRole('button', { name: 'Start test' }));
    for (let i = 0; i < 3; i++) {
      answer('wrong');
      fireEvent.click(screen.getByRole('button', { name: 'Next word' }));
      wait(2000);
    }
    expect(screen.getByText('0 of 3 right · 0%')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(await screen.findByRole('heading', { name: 'Nice work!' })).toBeInTheDocument();
    expect(await repo.listSessions(felix.id)).toHaveLength(1);
  });

  it('start screen and header show the list, the test date and the word count', async () => {
    await open();
    expect(await screen.findByText('Practice test: Week 9 · Thu, Jan 1')).toBeInTheDocument();
    expect(screen.getByText('3 words')).toBeInTheDocument();
    expect(speak).not.toHaveBeenCalled(); // nothing is said before the Start tap
    fireEvent.click(screen.getByRole('button', { name: 'Start test' }));
    expect(speak).toHaveBeenCalledOnce(); // the tap says the first word (unlocks iPhone speech)
    expect(WORDS).toContain(spoken());
  });

  it('uses one box for the whole test, so the iPad keyboard stays open', async () => {
    await open();
    fireEvent.click(await screen.findByRole('button', { name: 'Start test' }));
    const first = box();
    answer(spoken());
    wait(600);
    expect(screen.getByText('2 of 3')).toBeInTheDocument();
    expect(box()).toBe(first);
  });

  it('no lists: says so, saves nothing', async () => {
    const repo = await open(false);
    expect(await screen.findByText('No spelling list yet. Ask a grown-up to add one.')).toBeInTheDocument();
    expect(await repo.listSessions(felix.id)).toHaveLength(0);
  });

  it('no speech: says the game needs a voice', async () => {
    vi.stubGlobal('speechSynthesis', undefined);
    await open();
    expect(await screen.findByText("Practice Test needs your device's voice to say the words.")).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start test' })).toBeNull();
  });
});
