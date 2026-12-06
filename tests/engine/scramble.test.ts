import { seededRng } from '../../src/engine/rng';
import { containsBlocked } from '../../src/engine/safety';
import { makeScramble, usedTiles } from '../../src/engine/scramble';

describe('makeScramble', () => {
  const rng = seededRng(1);
  it('uses exactly the word letters', () =>
    expect([...makeScramble('separate', rng)!].sort().join('')).toBe('AAEEPRST'));
  it('never returns the word itself', () => {
    for (let i = 0; i < 500; i++) expect(makeScramble('tab', seededRng(i))).not.toBe('TAB');
  });
  it('returns null for unscramblable words', () => {
    expect(makeScramble('aa', rng)).toBeNull();
    expect(makeScramble('at', rng)).toBeNull();
  });
  it('strips punctuation and spaces', () =>
    expect([...makeScramble("don't", rng)!].sort().join('')).toBe('DNOT'));
  it('never returns a blocked arrangement for separate', () => {
    for (let i = 0; i < 2000; i++) {
      const s = makeScramble('separate', seededRng(i));
      expect(s).not.toBeNull();
      expect(containsBlocked(s!)).toBe(false);
    }
  });
  it('is deterministic for a seed', () =>
    expect(makeScramble('separate', seededRng(7))).toBe(makeScramble('separate', seededRng(7))));
});

describe('usedTiles', () => {
  const tiles = [...'SNECYSERA']; // a scramble of NECESSARY
  it('each typed letter uses the first unused matching tile, ignoring case', () => {
    expect(usedTiles(tiles, 'ne')).toEqual([false, true, true, false, false, false, false, false, false]);
  });
  it('repeated letters use separate tiles', () => {
    const used = usedTiles(tiles, 'ss');
    expect(used.filter(Boolean)).toHaveLength(2);
    expect(used[0]).toBe(true);
    expect(used[5]).toBe(true);
  });
  it('letters not left in the puzzle use nothing', () => {
    expect(usedTiles(tiles, 'zzz').some(Boolean)).toBe(false);
    expect(usedTiles(tiles, 'sss').filter(Boolean)).toHaveLength(2); // only two S tiles
  });
  it('skips spaces, hyphens and apostrophes', () => {
    expect(usedTiles([...'TNOD'], 'don’t')).toEqual([true, true, true, true]);
    expect(usedTiles([...'TNOD'], "d-o n'")).toEqual([false, true, true, true]);
  });
  it('nothing typed: nothing used', () => expect(usedTiles(tiles, '').some(Boolean)).toBe(false));
});
