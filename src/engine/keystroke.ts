/**
 * True when a text box change could come from one keystroke: at most one character added.
 * Dictation, paste and keyboard word suggestions drop in a whole word at once; the spelling
 * games refuse those so the kid has to spell it. Deleting any amount is fine.
 */
export function oneKeystroke(prev: string, next: string): boolean {
  return next.length <= prev.length + 1;
}
