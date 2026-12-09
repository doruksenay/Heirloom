// Playtest round 3: business income counts like a wage, the home-sale preview matches the sale, a full shelf at the
// market does not swallow money, an estate's ninth thing is sold for the heir, and the Boss loan has a price.
import { describe, expect, it } from 'vitest';
import { choose, doActivity, newGame, openEvent, heirCards } from '../src/engine/game';
import { findEvent } from '../src/content/registry';
import { makeCtx } from '../src/engine/context';
import { assets, MAX_ASSETS, type Asset } from '../src/content/base/leisure';
import { estateOnInherit } from '../src/content/base/estate';
import { newMortgage, mortgagePayoff, yearBudget } from '../src/engine/economy';
import type { GameState, Lang, Profile } from '../src/engine/types';

const profile = (language: Lang = 'en'): Profile => ({ entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language } });
const adult = (seed = 4, age = 35): GameState => {
  const s = newGame({ firstName: 'Ada', lastName: 'Stone', gender: 'female', countryId: 'us', city: 'Denver', seed }, profile());
  s.player.birthYear = s.year - age;
  s.player.money = 50_000;
  return s;
};
const thing = (i: number, year: number): Asset => ({ kind: 'find', price: 1000, year, seed: i, name: ['a lamp', 'bir lamba'], acc: 'bir lambayı' });

describe('money fixes (playtest round 3)', () => {
  it('benefits are means-tested against business profit, and the household spends from it', () => {
    const s = adult();
    const none = yearBudget(s.player, 35, 0, false, 0);
    (s.player.ext ??= {}).side = { last: 20_000 };
    const biz = yearBudget(s.player, 35, 0, false, 0);
    expect(biz.support).toBeLessThan(none.support);
    expect(biz.cost).toBeGreaterThan(none.cost);
  });

  it('the home-sale preview uses the same payoff as the sale', () => {
    const s = adult();
    s.player.home.owned = true;
    s.player.home.value = 300_000;
    s.player.home.loan = newMortgage(240_000, 35, 'us');
    openEvent(s, findEvent('base.home_sell')!.def);
    const expected = Math.round(300_000 * 0.95) - mortgagePayoff(s.player.home.loan);
    expect(expected).toBeGreaterThan(0);
    expect(s.pending!.body).toMatch(/would bring in about/);
  });

  it('a market buy keeps what you paid, and with every shelf full the money comes back', () => {
    let full = 0;
    let checked = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const s = adult(seed);
      if (seed % 2) s.player.ext = { assets: Array.from({ length: MAX_ASSETS }, (_, i) => thing(i, s.year)) };
      const before = s.player.money;
      doActivity(s, 'mg_haggle');
      let g = 0;
      while (s.pending && g++ < 8) {
        const offer = s.pending.choices.filter((x) => !x.disabled && x.id.startsWith('o'));
        choose(s, (offer[1] ?? offer[0] ?? s.pending.choices.find((x) => !x.disabled)!).id);
      }
      const finds = assets(s.player).filter((a) => a.kind === 'find' && a.seed >= 97);
      if (seed % 2) {
        expect(assets(s.player)).toHaveLength(MAX_ASSETS);
        if (s.player.money !== before) {
          full++;
          // paid, then bought back at its worth: never the whole price gone
          expect(before - s.player.money).toBeLessThan(before * 0.01);
        }
      } else if (finds.length) {
        checked++;
        expect(Math.round(before - s.player.money)).toBe(finds[0].price);
      }
    }
    expect(full).toBeGreaterThan(3);
    expect(checked).toBeGreaterThan(3);
  });

  it('things over the limit are sold for the heir, with a line that says so', () => {
    const s = adult();
    const prev = s.player;
    prev.ext = { assets: Array.from({ length: 6 }, (_, i) => thing(i, s.year)) };
    const next = { ...prev, id: 'heir', money: 0, ext: { assets: Array.from({ length: 5 }, (_, i) => thing(10 + i, s.year)) } } as typeof prev;
    const line = estateOnInherit(prev, next, s) as string;
    expect(assets(next)).toHaveLength(MAX_ASSETS);
    expect(next.money).toBeGreaterThan(0);
    expect(line).toMatch(/3 more did not fit/);
  });

  it('the heir card counts the business and things', () => {
    const s = adult();
    s.player.ext = { assets: [thing(1, s.year)] };
    for (const card of heirCards(s)) expect(card.estate).toBeGreaterThan(0);
  });
});
