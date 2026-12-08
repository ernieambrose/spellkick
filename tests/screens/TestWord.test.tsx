import { act, fireEvent, render, screen } from '@testing-library/react';
import { TestWord } from '../../src/screens/PracticeTest/TestWord';
import { typeLetters } from '../helpers/typing';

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

function typeAndCheck(value: string) {
  typeLetters(screen.getByRole('textbox', { name: 'Type the word' }), value);
  fireEvent.click(screen.getByRole('button', { name: 'Check' }));
}

const props = { speakOnMount: false, retry: false, onCheck: () => {}, onNext: () => {} };

beforeEach(() => {
  vi.useFakeTimers();
  mockSpeech();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('TestWord', () => {
  it('speaks the word on mount only when asked, and Hear it repeats it', () => {
    const speak = mockSpeech();
    const { unmount } = render(<TestWord {...props} word="because" speakOnMount />);
    expect(speak.mock.calls[0][0]).toMatchObject({ text: 'because' });
    fireEvent.click(screen.getByRole('button', { name: /Hear it/ }));
    expect(speak).toHaveBeenCalledTimes(2);
    unmount();
    speak.mockClear();
    render(<TestWord {...props} word="because" />);
    expect(speak).not.toHaveBeenCalled();
  });

  it('never shows the word before an answer', () => {
    render(<TestWord {...props} word="because" />);
    expect(screen.queryByText(/because/i)).toBeNull();
  });

  it('Check is disabled while the box is empty', () => {
    render(<TestWord {...props} word="because" />);
    expect(screen.getByRole('button', { name: 'Check' })).toBeDisabled();
  });

  it('right: Great job!, then onNext after 600 ms; a second Check tap records nothing', () => {
    const onCheck = vi.fn();
    const onNext = vi.fn();
    render(<TestWord {...props} word="because" onCheck={onCheck} onNext={onNext} />);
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
    const onCheck = vi.fn();
    const onNext = vi.fn();
    render(<TestWord {...props} word="because" onCheck={onCheck} onNext={onNext} />);
    typeAndCheck('becuase');
    expect(screen.getByText('Not quite.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByRole('textbox', { name: 'Type the word' })).toHaveValue('');
    typeAndCheck('becaus');
    fireEvent.click(screen.getByRole('button', { name: 'Next word' }));
    expect(screen.getByText('because')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1999));
    expect(onNext).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(onNext).toHaveBeenCalledOnce();
    expect(onCheck.mock.calls).toEqual([
      [false, false],
      [false, false],
    ]);
  });

  it('a right retry says You got it!', () => {
    render(<TestWord {...props} word="because" retry />);
    typeAndCheck('because');
    expect(screen.getByText('You got it!')).toBeInTheDocument();
  });

  it('a wrong Check then a right one in the same mount says You got it!', () => {
    render(<TestWord {...props} word="because" />);
    typeAndCheck('becuase');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    typeAndCheck('because');
    expect(screen.getByText('You got it!')).toBeInTheDocument();
  });

  it('Hint fills the next letter, at most twice, and makes the Check hinted; Try again keeps hinted letters', () => {
    const onCheck = vi.fn();
    render(<TestWord {...props} word="don't" onCheck={onCheck} />);
    const hint = screen.getByRole('button', { name: /Hint/ });
    fireEvent.click(hint);
    fireEvent.click(hint);
    expect(screen.getByRole('textbox', { name: 'Type the word' })).toHaveValue('do');
    expect(hint).toBeDisabled();
    typeAndCheck('dont');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByRole('textbox', { name: 'Type the word' })).toHaveValue('do');
    expect(onCheck).toHaveBeenLastCalledWith(false, true);
  });

  it('hinted letters cannot be deleted', () => {
    render(<TestWord {...props} word="because" />);
    fireEvent.click(screen.getByRole('button', { name: /Hint/ }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Type the word' }), { target: { value: '' } });
    expect(screen.getByRole('textbox', { name: 'Type the word' })).toHaveValue('b');
  });

  it('the box has autocorrect, autocapitalize and spellcheck off', () => {
    render(<TestWord {...props} word="because" />);
    const box = screen.getByRole('textbox', { name: 'Type the word' });
    expect(box).toHaveAttribute('autocorrect', 'off');
    expect(box).toHaveAttribute('autocapitalize', 'off');
    expect(box).toHaveAttribute('spellcheck', 'false');
  });

  // iPad: a disabled or replaced box closes the on-screen keyboard, and Safari won't reopen it
  // without a tap. So one box stays mounted and focusable for the whole round.
  it('keeps the same box, focused, when the next word arrives', () => {
    const speak = mockSpeech();
    const { rerender } = render(<TestWord {...props} word="because" />);
    const first = screen.getByRole('textbox', { name: 'Type the word' });
    typeAndCheck('because');
    rerender(<TestWord {...props} word="said" />);
    const box = screen.getByRole('textbox', { name: 'Type the word' });
    expect(box).toBe(first);
    expect(box).toHaveValue('');
    expect(box).toHaveFocus();
    expect(speak.mock.calls.at(-1)![0]).toMatchObject({ text: 'said' });
    expect(screen.queryByText('Great job!')).toBeNull();
    expect(screen.getByRole('button', { name: /Hint/ })).toBeEnabled();
  });

  it('the box stays enabled (read-only) while the result shows, so the keyboard stays up', () => {
    render(<TestWord {...props} word="because" />);
    typeAndCheck('becuase');
    const box = screen.getByRole('textbox', { name: 'Type the word' });
    expect(box).toBeEnabled();
    expect(box).toHaveAttribute('readonly');
  });

  it('Hint and Hear it do not take focus from the box', () => {
    render(<TestWord {...props} word="because" />);
    expect(fireEvent.mouseDown(screen.getByRole('button', { name: /Hint/ }))).toBe(false); // default prevented
    expect(fireEvent.mouseDown(screen.getByRole('button', { name: /Hear it/ }))).toBe(false);
  });
});

describe('TestWord: dictation', () => {
  const box = () => screen.getByRole('textbox', { name: 'Type the word' });
  it('ignores a whole word dropped in at once, so dictation cannot answer', () => {
    render(<TestWord word="because" {...props} />);
    fireEvent.change(box(), { target: { value: 'because' } });
    expect(box()).toHaveValue('');
    fireEvent.change(box(), { target: { value: 'b' } });
    fireEvent.change(box(), { target: { value: 'b ecause' } });
    expect(box()).toHaveValue('b');
  });
  it('still takes letters typed one at a time', () => {
    render(<TestWord word="because" {...props} />);
    typeLetters(box(), 'because');
    expect(box()).toHaveValue('because');
  });
});
