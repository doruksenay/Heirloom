import { describe, expect, it } from 'vitest';
import { choose, newGame, openEvent } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { findEvent } from '../src/content/registry';
import { buy, owns, priceOf, propOf, propertyWorth, type HoldingId } from '../src/content/property/holdings';
import { mortgagePayoff, newMortgage } from '../src/engine/economy';
import { crimeState } from '../src/content/crime/state';
import { fameState } from '../src/content/fame/state';
import type { GameState, Lang } from '../src/engine/types';

// Playtest round 7: property cards (#70), amounts before the choice, the mansion's payoff, hidden costs (#65).

const start = (lang: Lang = 'tr', age = 66, kin: ('child' | 'sibling')[] = []): GameState => {
  const s = newGame(
    { firstName: 'Ada', lastName: 'Kaya', gender: 'female', countryId: 'tr', city: 'Mersin', seed: 21 },
    { entitlements: ['pack.property', 'pack.fame', 'pack.crime_world'], settings: { themeId: 'evening', adultContent: true, sound: false, language: lang } },
  );
  s.pending = null;
  s.player.birthYear = s.year - age;
  s.player.relations = [];
  const c = makeCtx(s);
  for (const k of kin) c.h.addRelation(c.h.newPerson({ age: 40 }), k, 70);
  s.player.money = 100 * priceOf(s.player, 'flat');
  return s;
};
const def = (id: string) => findEvent(id)!.def;
const open = (s: GameState, id: string) => openEvent(s, def(id));
const label = (s: GameState, id: string) => s.pending!.choices.find((x) => x.id === id)!.label;
const own = (s: GameState, id: HoldingId, loan = false) => buy(makeCtx(s), id, loan);
const lastLine = (s: GameState) => s.player.log.slice(-4).map((l) => l.text).join(' ');

describe('property cards fit the life', () => {
  it('the letter to the children needs something to leave, and hands nothing over', () => {
    const s = start('tr', 66, ['child']);
    expect(def('prop.estate_gift').when!(makeCtx(s))).toBe(false);
    own(s, 'stocks');
    expect(def('prop.estate_gift').when!(makeCtx(s))).toBe(false);
    own(s, 'flat');
    expect(def('prop.estate_gift').when!(makeCtx(s))).toBe(true);
    const before = propertyWorth(s.player);
    open(s, 'prop.estate_gift');
    expect(JSON.stringify(s.pending)).not.toMatch(/devret/i);
    choose(s, 'gift');
    expect(propertyWorth(s.player)).toBe(before);
    expect(lastLine(s)).toMatch(/hâlâ senin adına/);
  });

  it('the flat shared with brothers and sisters needs both parents gone', () => {
    const s = start('tr', 45, ['sibling']);
    expect(def('prop.coowned').when!(makeCtx(s))).toBe(true);
    const c = makeCtx(s);
    const mom = c.h.newPerson({ age: 75, gender: 'female' });
    c.h.addRelation(mom, 'mother', 70);
    expect(def('prop.coowned').when!(makeCtx(s))).toBe(false);
    mom.deathYear = s.year;
    expect(def('prop.coowned').when!(makeCtx(s))).toBe(true);
  });

  it('a renovated home has no tenant, and a car owner is not told they have no car', () => {
    const s = start();
    s.player.home = { name: 'Ev', value: 60_000, owned: true, furniture: [] };
    open(s, 'prop.renovation');
    choose(s, 'do');
    expect(lastLine(s)).toMatch(/Sırf izlemek için/);
    expect(lastLine(s)).not.toMatch(/Kira arttı/);
    own(s, 'flat');
    open(s, 'prop.renovation');
    choose(s, 'do');
    expect(lastLine(s)).toMatch(/Kira arttı/);
    const t = start();
    t.player.ext = { ...t.player.ext, car: { tier: 1, boughtYear: t.year, price: 9000, value: 9000, condition: 80 } };
    open(t, 'prop.parking');
    choose(t, 'buy');
    expect(lastLine(t)).toMatch(/Kendi araban/);
  });
});

describe('amounts are on the card before the choice', () => {
  for (const lang of ['tr', 'en'] as Lang[]) {
    it(`listings (${lang})`, () => {
      for (const [id, h] of [['prop.listing_flat', 'flat'], ['prop.first_flat', 'flat'], ['prop.listing_second', 'flat2'], ['prop.parking', 'parking'], ['prop.shop_unit', 'shop'], ['prop.first_shares', 'stocks'], ['prop.land', 'land'], ['prop.summer_house', 'summer']] as [string, HoldingId][]) {
        const s = start(lang, 45);
        open(s, id);
        const price = makeCtx(s).h.fmt(priceOf(s.player, h));
        expect(label(s, 'buy'), id).toContain(price);
        const loan = s.pending!.choices.find((x) => x.id === 'loan');
        if (loan) expect(loan.label).toContain(price);
        const cash = s.player.money;
        choose(s, 'buy');
        expect(cash - s.player.money).toBe(priceOf(s.player, h));
      }
      const s = start(lang, 45);
      open(s, 'prop.auction');
      const bid = label(s, 'bid');
      const cash = s.player.money;
      choose(s, 'bid');
      expect(bid).toContain(makeCtx(s).h.fmt(cash - s.player.money));
    });

    it(`sales say what is left after the 5% (and the loan) (${lang})`, () => {
      const sale = (s: GameState, id: string, choice: string) => {
        open(s, id);
        const said = label(s, choice);
        const cash = s.player.money;
        choose(s, choice);
        expect(said, id).toContain(makeCtx(s).h.fmt(s.player.money - cash));
        expect(said).toMatch(/5/);
        return said;
      };
      const s = start(lang, 45);
      own(s, 'flat');
      sale(s, 'prop.sell_flat', 'sell');
      expect(owns(s.player, 'flat')).toBe(false);
      own(s, 'land');
      sale(s, 'prop.rezone', 'sell');
      const l = start(lang, 45);
      propOf(l.player).v.flat = priceOf(l.player, 'flat');
      propOf(l.player).loan = newMortgage(Math.round(priceOf(l.player, 'flat') * 0.6), 45, 'tr');
      expect(sale(l, 'prop.sell_flat', 'sell')).toMatch(/kredi|loan/);
      expect(propOf(l.player).loan).toBeUndefined();
      const d = start(lang, 70);
      d.player.home = { name: 'Ev', value: 200_000, owned: true, furniture: [] };
      d.player.ext = { ...d.player.ext, house: { tier: 'villa' } };
      sale(d, 'prop.downsize', 'move');
    });

    it(`the elder's smaller flat, the flight and the ceremony (${lang})`, () => {
      const s = start(lang, 70, ['child']);
      s.player.home = { name: 'Ev', value: 200_000, owned: true, furniture: [] };
      s.player.ext = { ...s.player.ext, house: { tier: 'house' } };
      for (const [id, choice] of [['base.elder_downsize', 'sell'], ['crime.trial', 'flee'], ['fame.award', 'attend']]) {
        if (id === 'crime.trial') crimeState(s.player).charge = { crime: 'burglary', years: 2, year: s.year };
        open(s, id);
        const said = label(s, choice);
        const cash = s.player.money;
        choose(s, choice);
        expect(said, id).toContain(makeCtx(s).h.fmt(Math.abs(s.player.money - cash)));
      }
    });
  }
});

describe('the mansion', () => {
  it('clears the old home\'s loan at its payoff today, like every other sale', () => {
    const s = start('tr', 45);
    fameState(s.player).path = 'music';
    s.player.home = { name: 'Ev', value: 100_000, owned: true, furniture: [], loan: newMortgage(60_000, 40, 'tr') };
    const owed = mortgagePayoff(s.player.home.loan);
    expect(owed).toBeLessThan(s.player.home.loan!.balance);
    open(s, 'fame.mansion');
    const price = Number(s.pending!.vars!.price);
    const cash = s.player.money;
    choose(s, 'buy');
    expect(s.player.money).toBe(cash + 100_000 - owed - price);
    expect(s.player.home.loan).toBeUndefined();
    expect(lastLine(s)).toContain(makeCtx(s).h.fmt(owed));
  });
});
