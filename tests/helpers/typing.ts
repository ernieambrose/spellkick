import { fireEvent } from '@testing-library/react';

/** Type into a box one letter at a time, the way a kid does (the games refuse whole-word jumps). */
export function typeLetters(box: HTMLElement, value: string) {
  if (value === '') fireEvent.change(box, { target: { value } });
  for (let i = 1; i <= value.length; i++) fireEvent.change(box, { target: { value: value.slice(0, i) } });
}
