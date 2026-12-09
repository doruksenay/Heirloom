// Playtest round 4 (P1): part-timers and pensioners slid into debt without a word, and a home could be rented with
// no idea of what it did to the budget. Now the log warns before the savings run out, a part-timer sees the job
// board, and a move that would leave the budget in the red shows the numbers first (the player can still go ahead).
import { describe, expect, it } from 'vitest';
import { ageUp, choose, newGame, openEvent } from '../src/engine/game';
import { findEvent } from '../src/content/registry';
import { makeCtx } from '../src/engine/context';
import { homeBudgetPreview, homeMoveRisky } from '../src/content/base/activities-home';
import { currentTier, houseState } from '../src/engine/home';
import { getCountry } from '../src/engine/world';
import type { GameState, Profile } from '../src/engine/types';

const profile: Profile = { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language: 'en' } };
const adult = (age: number, job: string | null, money: number): GameState => {
  const s = newGame({ firstName: 'Ada', lastName: 'Stone', gender: 'female', countryId: 'us', city: 'Denver', seed: 11 }, profile);
  const p = s.player;
  p.birthYear = s.year - age;
  p.school = null;
  p.education = 'highschool';
  p.jobId = job;
  p.jobLevel = 0;
  p.money = money;
  p.home = { name: 'Flat', value: 0, owned: false, furniture: [] };
  houseState(p).tier = 'flat';
  return s;
};
const col = getCountry('us').costOfLiving;
const settle = (s: GameState) => {
  let g = 0;
  while (s.pending && g++ < 8) choose(s, s.pending.choices.find((x) => !x.disabled)!.id);
};

describe('budget preview for a new home', () => {
  it('a rented villa on a modest wage shows a budget in the red; a plain flat does not', () => {
    const s = adult(30, 'retail', col);
    const c = makeCtx(s);
    const villa = homeBudgetPreview(c, 'villa', 'rent');
    expect(villa.after.costs).toBeGreaterThan(villa.now.costs);
    expect(villa.after.net).toBeLessThan(0);
    expect(homeMoveRisky(c, 'villa', 'rent')).toBe(true);
    expect(homeMoveRisky(c, 'studio', 'rent')).toBe(false);
  });

  it('picking a risky listing asks again with the numbers; "anyway" moves, "back out" stays', () => {
    for (const pick of ['anyway', 'back'] as const) {
      const s = adult(30, 'retail', col);
      openEvent(s, findEvent('base.home_listings')!.def);
      s.pending!.vars.t0 = 'villa';
      s.pending!.vars.m0 = 'rent';
      s.pending!.choices.find((x) => x.id === 'l0')!.disabled = false;
      choose(s, 'l0');
      expect(s.pending?.eventId).toBe('base.home_confirm');
      expect(currentTier(s.player)).toBe('flat');
      const ctx = makeCtx(s, s.pending!.vars);
      const def = findEvent('base.home_confirm')!.def;
      const text = typeof def.text === 'function' ? def.text(ctx) : def.text;
      expect(text).toContain('could put you in debt');
      choose(s, pick);
      expect(currentTier(s.player)).toBe(pick === 'anyway' ? 'villa' : 'flat');
      expect(s.player.ext?.homeOffer).toBeUndefined();
    }
  });
});

describe('warning before the savings run out', () => {
  it('a pensioner whose costs outrun the pension is told once, with the reason', () => {
    const s = adult(80, null, Math.round(col * 0.4));
    s.player.retired = true;
    s.player.lastSalary = Math.round(col * 0.6);
    ageUp(s);
    settle(s);
    const warn = s.player.log.filter((l) => l.text.includes('Your savings shrink'));
    expect(warn.length).toBe(1);
    expect(warn[0].text).toContain('pension');
    ageUp(s);
    settle(s);
    expect(s.player.log.filter((l) => l.text.includes('Your savings shrink')).length).toBe(1);
  });

  it('a part-timer past 24 sees the job board, and it says why', () => {
    const s = adult(38, 'babysitter', col * 3);
    let board = false;
    for (let y = 0; y < 3 && !board; y++) {
      ageUp(s);
      if (s.pending?.eventId === 'base.job_board') {
        board = true;
        const def = findEvent('base.job_board')!.def;
        const ctx = makeCtx(s, s.pending.vars);
        const text = typeof def.text === 'function' ? def.text(ctx) : def.text;
        if (s.pending.vars.job0) expect(text).toContain('part-time');
      }
      settle(s);
    }
    expect(board).toBe(true);
  });
});
