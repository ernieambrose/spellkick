import { oneKeystroke } from '../../src/engine/keystroke';

describe('oneKeystroke', () => {
  it('allows adding one letter', () => expect(oneKeystroke('ne', 'nec')).toBe(true));
  it('allows deleting, even several letters at once', () => {
    expect(oneKeystroke('nec', 'ne')).toBe(true);
    expect(oneKeystroke('nec', '')).toBe(true);
  });
  it('allows replacing a letter', () => expect(oneKeystroke('nex', 'nec')).toBe(true));
  it('refuses a jump of more than one letter (dictation, paste, word suggestions)', () => {
    expect(oneKeystroke('', 'necessary')).toBe(false);
    expect(oneKeystroke('ne', 'nece')).toBe(false);
  });
});
