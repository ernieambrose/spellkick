import { fireEvent, render, screen } from '@testing-library/react';
import { ProfileContext, type ActiveProfile } from '../../src/app/profileContext';
import type { SessionWord } from '../../src/engine/selection';
import { Scramble } from '../../src/screens/Games/Scramble';
import { typeLetters } from '../helpers/typing';

const sessionWord = (word: string): SessionWord => ({ word, role: 'current', listId: 'list-1', state: 'new' });

const profileCtx = (id: string): ActiveProfile => ({
  activeId: id,
  profile: null,
  loadFailed: false,
  reload: () => {},
  select: () => {},
  clear: () => {},
});

function mount(profileId: string, word = 'necessary') {
  return render(
    <ProfileContext.Provider value={profileCtx(profileId)}>
      <Scramble
        key={word}
        word={sessionWord(word)}
        allWords={[word]}
        fallbackWords={[]}
        onResult={vi.fn()}
        onSkip={vi.fn()}
        timerOn={false}
        seed={42}
      />
    </ProfileContext.Provider>,
  );
}

const input = () => screen.queryByRole('textbox', { name: 'Type the word' });

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe('Scramble: remembers tap or type per kid', () => {
  it('starts on tiles by default', () => {
    mount('kid-1');
    expect(input()).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Type instead' })).toBeInTheDocument();
  });

  it('keeps typing mode on the next word, focused, and stores it', () => {
    const { rerender } = mount('kid-1', 'necessary');
    fireEvent.click(screen.getByRole('button', { name: 'Type instead' }));
    expect(localStorage.getItem('spellkick.scrambleMode.kid-1')).toBe('type');
    rerender(
      <ProfileContext.Provider value={profileCtx('kid-1')}>
        <Scramble
          key="because"
          word={sessionWord('because')}
          allWords={[]}
          fallbackWords={[]}
          onResult={vi.fn()}
          onSkip={vi.fn()}
          timerOn={false}
          seed={42}
        />
      </ProfileContext.Provider>,
    );
    expect(input()).toBeInTheDocument();
    expect(input()).toHaveFocus();
  });

  it('keeps tiles mode on the next word after toggling back', () => {
    const first = mount('kid-1');
    fireEvent.click(screen.getByRole('button', { name: 'Type instead' }));
    fireEvent.click(screen.getByRole('button', { name: 'Use tiles' }));
    expect(localStorage.getItem('spellkick.scrambleMode.kid-1')).toBe('tiles');
    first.unmount();
    mount('kid-1', 'because');
    expect(input()).not.toBeInTheDocument();
  });

  it('persists for the same profile across a fresh mount', () => {
    const first = mount('kid-1');
    fireEvent.click(screen.getByRole('button', { name: 'Type instead' }));
    first.unmount();
    mount('kid-1');
    expect(input()).toHaveFocus();
  });

  it('keeps separate modes per profile', () => {
    const first = mount('kid-1');
    fireEvent.click(screen.getByRole('button', { name: 'Type instead' }));
    first.unmount();
    mount('kid-2');
    expect(input()).not.toBeInTheDocument();
  });

  it('falls back to tiles and still toggles when localStorage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied');
    });
    mount('kid-1');
    expect(input()).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Type instead' }));
    expect(input()).toBeInTheDocument();
  });
});

describe('Scramble typing mode: used letters', () => {
  // Text of each scrambled letter; a used one reads "N used".
  const shown = () => [...screen.getByRole('group', { name: 'Scrambled letters' }).children].map((c) => c.textContent);
  const used = () => shown().filter((t) => t?.endsWith(' used'));

  it('greys out the letters already typed, and frees them on delete', () => {
    mount('kid-1');
    fireEvent.click(screen.getByRole('button', { name: 'Type instead' }));
    expect(shown()).toHaveLength(9);
    expect(used()).toEqual([]);
    fireEvent.change(input()!, { target: { value: 'n' } });
    expect(used()).toEqual(['N used']);
    typeLetters(input()!, 'nes');
    expect(used()).toEqual(expect.arrayContaining(['N used', 'E used', 'S used']));
    expect(used()).toHaveLength(3);
    fireEvent.change(input()!, { target: { value: '' } });
    expect(used()).toEqual([]);
  });

  it('hinted letters count as used', () => {
    mount('kid-1');
    fireEvent.click(screen.getByRole('button', { name: 'Type instead' }));
    fireEvent.click(screen.getByRole('button', { name: 'Hint' }));
    expect(used()).toEqual(['N used']);
  });
});

describe('Scramble typing mode: dictation', () => {
  it('ignores a whole word dropped in at once, and takes letters one at a time', () => {
    mount('kid-1');
    fireEvent.click(screen.getByRole('button', { name: 'Type instead' }));
    fireEvent.change(input()!, { target: { value: 'necessary' } });
    expect(input()).toHaveValue('');
    typeLetters(input()!, 'nec');
    expect(input()).toHaveValue('nec');
  });
});
