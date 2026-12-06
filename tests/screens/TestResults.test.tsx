import { fireEvent, render, screen, within } from '@testing-library/react';
import type { FirstTry } from '../../src/engine/practiceTest';
import { TestResults } from '../../src/screens/PracticeTest/TestResults';

const r = (word: string, first: FirstTry, fixedOnRetry = false) => ({ word, first, fixedOnRetry });

describe('TestResults', () => {
  it('shows the score, the right words with hint tags, and the missed words with retry tags', () => {
    render(
      <TestResults
        results={[r('because', 'clean'), r('said', 'hinted'), r('laugh', 'miss', true), r('enough', 'miss')]}
        onPracticeMissed={vi.fn()}
        onDone={vi.fn()}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Practice test done!' })).toBeInTheDocument();
    expect(screen.getByText('2 of 4 right · 50%')).toBeInTheDocument();
    const got = within(screen.getByRole('region', { name: /Got it \(2\)/ }));
    expect(got.getByText('said').closest('li')).toHaveTextContent('needed a hint');
    expect(got.getByText('because').closest('li')).not.toHaveTextContent('needed a hint');
    const missed = within(screen.getByRole('region', { name: /Missed \(2\)/ }));
    expect(missed.getByText('laugh').closest('li')).toHaveTextContent('got it on retry');
    expect(missed.getByText('enough').closest('li')).not.toHaveTextContent('got it on retry');
  });

  it('offers practice of the missed words, and Done', () => {
    const onPracticeMissed = vi.fn();
    const onDone = vi.fn();
    render(<TestResults results={[r('a', 'miss'), r('b', 'clean')]} onPracticeMissed={onPracticeMissed} onDone={onDone} />);
    fireEvent.click(screen.getByRole('button', { name: 'Practice the 1 missed word' }));
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(onPracticeMissed).toHaveBeenCalledOnce();
    expect(onDone).toHaveBeenCalledOnce();
  });

  it('says "words" for more than one miss', () => {
    render(<TestResults results={[r('a', 'miss'), r('b', 'miss')]} onPracticeMissed={vi.fn()} onDone={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Practice the 2 missed words' })).toBeInTheDocument();
  });

  it('no misses: no practice button and no Missed section', () => {
    render(<TestResults results={[r('a', 'clean')]} onPracticeMissed={vi.fn()} onDone={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /Practice the/ })).toBeNull();
    expect(screen.queryByRole('region', { name: /Missed/ })).toBeNull();
  });

  it('all missed: no Got it section', () => {
    render(<TestResults results={[r('a', 'miss')]} onPracticeMissed={vi.fn()} onDone={vi.fn()} />);
    expect(screen.queryByRole('region', { name: /Got it/ })).toBeNull();
    expect(screen.getByText('0 of 1 right · 0%')).toBeInTheDocument();
  });
});
