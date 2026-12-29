// Play test round 5, package 5 (2026-12-29): the first screen and single texts. The story opens at its first line at age 0;
// a priced choice names its price; small Turkish and English text fixes; the web alpha speaks of no purchases; every pack
// card lists what is in the pack, and only things the pack really has.
import { describe, expect, it } from 'vitest';
import { logScrollTop } from '../src/ui/skins';

describe('#20 the life story of a newborn opens at its first line', () => {
  it('top when the screen opens at age 0, the newest line otherwise', () => {
    expect(logScrollTop(0, true, 900)).toBe(0);
    expect(logScrollTop(0, false, 900)).toBe(900); // a line that arrives while the screen is open stays in view
    expect(logScrollTop(1, true, 900)).toBe(900);
    expect(logScrollTop(34, false, 900)).toBe(900);
  });
});
