import { describe, expect, it } from 'vitest';
import { choose, continueAsChild, finishLife, newGame, openEvent } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { findEvent } from '../src/content/registry';
import { homePurchaseQuote, moveTo } from '../src/content/base/activities-home';
import { homeStoryView, renovate, renovateBlock } from '../src/content/base/home-living';
import { houseState } from '../src/engine/home';
import { checkGame } from '../src/platform/save-guard';
import type { GameState, Lang } from '../src/engine/types';

// Playtest round 6, package 7: buying costs are said before and after a purchase (#27), a new home has no renovation
// wait from the old one (#39), "the family's first home" only once (#41), the fight card tells the real purse (#44).

function adult(lang: Lang = 'tr', money = 50_000_000, seed = 1): GameState {
  const s = newGame(
    { firstName: 'Ayşe', lastName: 'Yılmaz', gender: 'female', countryId: 'tr', city: 'İzmir', seed },
    { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language: lang } },
  );
  s.player.birthYear = s.year - 35;
  s.player.money = money;
  return s;
}
const digits = (t: string) => Number(t.replace(/\D/g, ''));
/** Every money amount in a text, in order. */
const amounts = (t: string) => (t.match(/₺[\d.,]*\d/g) ?? []).map(digits);
const reload = (s: GameState): GameState => {
  const r = checkGame(JSON.parse(JSON.stringify(s)));
  if (!r.ok) throw new Error(r.problems.join(', '));
  return r.game;
};
/** A worker who can only buy with a loan. */
function borrower(lang: Lang): GameState {
  const s = adult(lang, 40_000);
  s.player.education = 'university';
  s.player.major = 'engineering';
  makeCtx(s).h.setJob('engineer');
  expect(homePurchaseQuote(makeCtx(s), 'flat')?.loan).toBeTruthy();
  return s;
}

describe('#27 buying costs', () => {
  for (const lang of ['tr', 'en'] as const) {
    it(`a cash purchase: the log's price and costs are what left the account (${lang})`, () => {
      const s = adult(lang);
      const quote = homePurchaseQuote(makeCtx(s), 'flat')!;
      const before = s.player.money;
      const line = moveTo(makeCtx(s), 'flat', 'buy');
      expect(quote.fee).toBeGreaterThan(0);
      // the lira shown is rounded, so compare the total the same way
      const [price, fee] = amounts(line);
      const paid = amounts(makeCtx(s).h.fmt(before - s.player.money))[0];
      expect(Math.abs(price + fee - paid)).toBeLessThanOrEqual(40);
      expect(amounts(line)).toEqual([...amounts(makeCtx(s).h.fmt(quote.price)), ...amounts(makeCtx(s).h.fmt(quote.fee!))]);
    });

    it(`an owner who sells to buy reads the sale, the price and the costs (${lang})`, () => {
      const s = adult(lang);
      moveTo(makeCtx(s), 'flat', 'buy');
      const quote = homePurchaseQuote(makeCtx(s), 'house')!;
      const before = s.player.money;
      const line = moveTo(makeCtx(s), 'house', 'buy');
      const [sale, price, fee] = amounts(line);
      const net = amounts(makeCtx(s).h.fmt(before - s.player.money))[0];
      expect(Math.abs(price + fee - sale - net)).toBeLessThanOrEqual(60);
      expect(line).toContain(makeCtx(s).h.fmt(quote.fee!));
    });

    it(`a purchase on a loan says the down payment and the costs (${lang})`, () => {
      const s = borrower(lang);
      const quote = homePurchaseQuote(makeCtx(s), 'flat')!;
      const before = s.player.money;
      const line = moveTo(makeCtx(s), 'flat', 'buy');
      expect(before - s.player.money).toBe(quote.down + quote.fee!);
      for (const x of [quote.price, quote.down, quote.fee!, quote.loan!.payment]) expect(line).toContain(makeCtx(s).h.fmt(x));
    });
  }

  it('every listing that buys shows the costs on its button, before anything is paid', () => {
    let first = 0;
    let owner = 0;
    let loan = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const s = seed % 3 === 0 ? borrower('tr') : adult('tr', 50_000_000, seed);
      s.rng = seed * 7919;
      if (seed % 3 === 1) moveTo(makeCtx(s), 'flat', 'buy');
      openEvent(s, findEvent('base.home_listings')!.def);
      for (const [id, key] of [['l0', 't0'], ['l1', 't1'], ['loan', 'loan']]) {
        const tier = s.pending!.vars[key] as 'flat' | undefined;
        if (!tier || (id !== 'loan' && s.pending!.vars[`m${id[1]}`] !== 'buy')) continue;
        const quote = homePurchaseQuote(makeCtx(s), tier)!;
        const label = s.pending!.choices.find((x) => x.id === id)!.label;
        expect(label).toContain(`${makeCtx(s).h.fmt(quote.price)} + ${makeCtx(s).h.fmt(quote.fee!)} masraf`);
        if (id === 'loan') loan++;
        else if (s.player.home.owned) owner++;
        else first++;
      }
    }
    expect(Math.min(first, owner, loan)).toBeGreaterThan(0);
  });
});

describe('#39 the renovation wait stays with the old home', () => {
  it('a home bought in the renovation year can be renovated; the old one could not', () => {
    const s = adult();
    moveTo(makeCtx(s), 'flat', 'buy');
    renovate(makeCtx(s), 'sage');
    expect(renovateBlock(makeCtx(s))).toMatch(/Bir sonraki tadilat/);
    moveTo(makeCtx(s), 'house', 'buy');
    expect(renovateBlock(makeCtx(s))).toBe('');
  });

  it('so can a flat moved into by selling the big house', () => {
    const s = adult();
    moveTo(makeCtx(s), 'house', 'buy');
    s.player.birthYear = s.year - 70;
    const kid = makeCtx(s).h.newPerson({ age: 30 });
    makeCtx(s).h.addRelation(kid, 'child', 80);
    renovate(makeCtx(s), 'sage');
    openEvent(s, findEvent('base.elder_downsize')!.def);
    choose(s, 'sell');
    expect(renovateBlock(makeCtx(s))).toBe('');
    expect(homeStoryView(s.player, 'tr').lines[0]).not.toMatch(/ilk/);
  });
});

describe('#41 the family’s first home', () => {
  const first = (s: GameState) => /ilk kendi evi/.test(homeStoryView(s.player, 'tr').lines[0]);

  it('is said of the first home only: not after a move, nor after years of renting', () => {
    const s = adult();
    moveTo(makeCtx(s), 'flat', 'buy');
    expect(first(s)).toBe(true);
    expect(first(reload(s))).toBe(true);
    moveTo(makeCtx(s), 'house', 'buy');
    expect(first(s)).toBe(false);
    expect(homeStoryView(s.player, 'tr').state).toBe('Kendi evin');
    expect(homeStoryView(s.player, 'en').state).toBe('Your own home');

    const r = adult();
    moveTo(makeCtx(r), 'flat', 'buy');
    moveTo(makeCtx(r), 'flat', 'rent');
    moveTo(makeCtx(r), 'house', 'buy');
    expect(first(r)).toBe(false);
  });

  it('an heir knows of the parent’s home, kept or sold', () => {
    for (const keep of [true, false]) {
      const s = adult();
      moveTo(makeCtx(s), 'flat', 'buy');
      if (!keep) moveTo(makeCtx(s), 'flat', 'rent');
      s.player.birthYear = s.year - 70;
      const heir = makeCtx(s).h.newPerson({ age: 40, lastName: 'Yılmaz' });
      makeCtx(s).h.addRelation(heir, 'child', 80);
      s.player.deathCause = 'old age';
      finishLife(s);
      continueAsChild(s, heir.id);
      s.player.money = 50_000_000;
      moveTo(makeCtx(s), 'house', 'buy');
      expect(first(s)).toBe(false);
    }
  });

  it('an older save loads; its home makes no claim it cannot know, and the next one is not the first', () => {
    const s = adult();
    moveTo(makeCtx(s), 'flat', 'buy');
    const h = houseState(s.player) as unknown as { owned?: true; story?: { first?: true } };
    delete h.owned;
    delete h.story!.first;
    const old = reload(s);
    expect(homeStoryView(old.player, 'tr').lines[0]).toBe(`${old.year} yılında aldın.`);
    // sold in the older version: only the achievement remembers it
    moveTo(makeCtx(old), 'flat', 'rent');
    delete (houseState(old.player) as { owned?: true }).owned;
    moveTo(makeCtx(old), 'house', 'buy');
    expect(first(old)).toBe(false);
  });
});

describe('#44 the fight card', () => {
  for (const lang of ['tr', 'en'] as const) {
    it(`says the team's share and the smaller purse after a loss when there is a purse (${lang})`, () => {
      const s = adult(lang);
      const c = makeCtx(s);
      c.h.setJob('boxer');
      const def = findEvent('base.job_fx_card')!.def;
      s.player.jobLevel = 1;
      expect(openEvent(s, def)).toBe(true);
      expect(s.pending!.body).toContain(lang === 'tr' ? 'Bunun %30’u ekibine gider; yenilirsen ödül düşer.' : 'Your team takes 30% of it, and a loss pays less.');
    });
    it(`says nothing of it to an amateur, who has no purse (${lang})`, () => {
      const s = adult(lang);
      makeCtx(s).h.setJob('boxer');
      s.player.jobLevel = 0;
      openEvent(s, findEvent('base.job_fx_card')!.def);
      expect(s.pending!.body).not.toMatch(/30/);
    });
  }
});
