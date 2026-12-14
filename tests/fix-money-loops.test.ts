import { describe, expect, it } from 'vitest';
import { choose, doActivity, newGame } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { RESTART_YEARS, saleValue, sideBiz } from '../src/content/base/side-business';
import { saleShare } from '../src/content/boss/state';
import type { GameState, Profile } from '../src/engine/types';

const free: Profile = { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false } };
const start = (): GameState => {
  const s = newGame({ firstName: 'Max', lastName: 'Sterling', gender: 'male', countryId: 'us', city: 'Austin', seed: 4 }, free);
  s.year = s.player.birthYear + 30;
  s.player.money = 50_000;
  s.player.stats.smarts = 80;
  return s;
};

describe('playtest round 2: money loops are closed (P1)', () => {
  it('a business flipped after a year sells for about its kit; one built over years is worth several years of profit', () => {
    const s = start();
    const c = makeCtx(s);
    const young = { kind: 'tutor' as const, since: s.year - 1, level: 0, rep: 45, last: 3600 };
    const old = { kind: 'tutor' as const, since: s.year - 10, level: 2, rep: 80, last: 9000 };
    // the old loop: a $150 tutoring business sold a year later for $11,280
    expect(saleValue(c, young)).toBeLessThan(1500);
    expect(saleValue(c, young)).toBeLessThan(young.last); // a year's profit is worth more than flipping it
    expect(saleValue(c, old)).toBeGreaterThan(old.last * 2);
  });

  it('after a sale no new business can be started for a few years', () => {
    const s = start();
    (s.player.ext ??= {}).side = { kind: 'stall', since: s.year - 2, level: 0, rep: 50, last: 3000 };
    doActivity(s, 'sb_close');
    expect(s.pending?.eventId).toBe('base.sb_close');
    choose(s, 'sell');
    expect(sideBiz(s.player)).toBeUndefined();
    s.player.actionsThisYear = {};
    doActivity(s, 'sb_start');
    expect(s.pending).toBeNull();
    s.year += RESTART_YEARS;
    s.player.actionsThisYear = {};
    doActivity(s, 'sb_start');
    expect(s.pending?.eventId).toBe('base.sb_start');
  });

  it('a company sale takes its overdraft off the payout (Boss pack)', () => {
    expect(saleShare(2_440_000, 1, -3_000_000)).toBe(0);
    expect(saleShare(1_000_000, 0.5, -200_000)).toBe(Math.round(1_000_000 * 0.5 * 0.8 - 100_000));
    // round 5: cash in the account is paid out to the owner (taxed as a dividend) instead of going to the buyer
    expect(saleShare(1_000_000, 1, 50_000)).toBe(800_000 + 37_500);
  });
});
