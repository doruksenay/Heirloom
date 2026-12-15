import { describe, expect, it } from 'vitest';
import { ageUp, choose, continueAsChild, finishLife, newGame, openEvent } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { findEvent } from '../src/content/registry';
import { moveTo } from '../src/content/base/activities-home';
import { yearBudget } from '../src/engine/economy';
import { getCountry } from '../src/engine/world';
import type { GameState, Home } from '../src/engine/types';
import {
  CEILING_MIN, MAX_FALL, NEW_CONDITION, PREMIUM_MAX, PREMIUM_MIN, RENEWAL_COOLDOWN, RENEWAL_MIN_AGE, buildingOf, ensureBuilding, listPrice,
  marketIndex, modelValue, newBuildValue, placeOf, playerBuilding, renew, renewalBlock, renewalTerms, stepHome, upkeepBill, type HomePlace,
} from '../src/engine/housing';

// Housing economy V2 (Doruk, 2026-12-15, P0): an owned home follows its city's reference price for its age and
// condition instead of compounding for ever; urban renewal is tied to the building and anchored to the new-build
// price; deferred maintenance wears the building.

function adult(seed = 1, age = 40, city = 'Mersin', country = 'tr'): GameState {
  const s = newGame(
    { firstName: 'Ayşe', lastName: 'Yılmaz', gender: 'female', countryId: country, city, seed },
    { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language: 'tr' } },
  );
  s.player.birthYear = s.year - age;
  s.player.money = 5_000_000;
  return s;
}
const flat = (value: number): Home => ({ name: 'Daire', value: Math.round(value), owned: true, furniture: [] });
const at = (year: number, countryId = 'tr', city = 'Mersin', tier: HomePlace['tier'] = 'flat'): HomePlace => ({ countryId, city, tier, year });

describe('housing V2: no unbounded growth', () => {
  it('the same flat over 300 years stays within the reference band, whatever the upkeep', () => {
    for (const country of ['tr', 'us', 'de', 'jp']) {
      const list = listPrice(country, 'flat');
      for (const paidShare of [0, 1]) {
        const home = flat(list);
        let max = 0;
        for (let y = 2000; y <= 2300; y++) {
          const place = at(y, country, 'X');
          const b = ensureBuilding(home, place, 2000);
          const bill = upkeepBill(home.value, b, place, 1e9, false);
          stepHome(home, place, paidShare ? bill.paid : bill.tax, true, 2000);
          max = Math.max(max, home.value);
        }
        // the old rule (×1.015 a year, cosy) ended at 87× the list price
        expect(max / list).toBeLessThan(PREMIUM_MAX * 1.3 * 1.25);
        expect(home.value / list).toBeGreaterThan(0.4);
      }
    }
  });

  it('thirty years of yearly ticks do not compound the family home', () => {
    const s = adult(3, 30);
    moveTo(makeCtx(s), 'flat', 'buy');
    const list = listPrice('tr', 'flat');
    for (let i = 0; i < 30; i++) ageUp(s);
    expect(s.player.home.owned).toBe(true);
    expect(s.player.home.value / list).toBeLessThan(1.6);
    expect(s.player.home.builtYear).toBeDefined();
    expect(s.player.home.condition).toBeGreaterThan(0);
  });

  it('the market is the same for every family in a city, moves both ways and stays bounded', () => {
    const xs = Array.from({ length: 300 }, (_, i) => marketIndex('tr', 'İstanbul', 2000 + i));
    expect(Math.min(...xs)).toBeGreaterThan(0.7);
    expect(Math.max(...xs)).toBeLessThan(1.3);
    expect(Math.min(...xs)).toBeLessThan(0.9); // real slumps
    expect(Math.max(...xs)).toBeGreaterThan(1.1); // and booms
    expect(marketIndex('tr', 'İstanbul', 2040)).toBe(marketIndex('tr', 'İstanbul', 2040));
    expect(marketIndex('tr', 'İstanbul', 2040)).not.toBe(marketIndex('tr', 'Konya', 2040));
  });
});

describe('housing V2: urban renewal', () => {
  const oldFlat = (year: number, age: number, condition = 70) => {
    const home = flat(listPrice('tr', 'flat'));
    const b = ensureBuilding(home, at(year), year);
    home.builtYear = year - age;
    home.condition = condition;
    home.premium = b.premium;
    home.value = Math.round(modelValue(buildingOf(home, at(year)), at(year)));
    return home;
  };

  it('needs an old or worn building and never comes back for the same building within the cooldown', () => {
    expect(renewalBlock(oldFlat(2050, 10), at(2050))).toBe('young');
    const home = oldFlat(2050, RENEWAL_MIN_AGE + 5);
    expect(renewalBlock(home, at(2050))).toBe('');
    renew(home, at(2050), 'on_time');
    expect(home.builtYear).toBe(2050);
    expect(home.renewedYear).toBe(2050);
    expect(home.condition).toBe(NEW_CONDITION);
    for (let y = 2051; y < 2050 + RENEWAL_COOLDOWN; y++) {
      // even a neglected new building is not offered again within the cooldown
      home.condition = 10;
      expect(renewalBlock(home, at(y))).not.toBe('');
    }
  });

  it('the new value is the new-build reference, not a multiple of the old value; a run-away value gets no offer', () => {
    const home = oldFlat(2060, 50, 40);
    const t = renewalTerms(home, at(2060));
    const expected = Math.round(newBuildValue(home.premium!, at(2060)) * (t.slump ? 0.92 : 1));
    renew(home, at(2060), 'on_time');
    expect(home.value).toBe(expected);
    // the old exploit: a home already worth 26 flats was multiplied again; now there is nothing to gain, so no offer
    const inflated = oldFlat(2060, 50, 40);
    inflated.value = listPrice('tr', 'flat') * 26;
    expect(renewalBlock(inflated, at(2060))).toBe('no-gain');
  });

  it('holding out wins at most a bounded premium, and costs scale with the home', () => {
    const home = oldFlat(2070, 60, 30);
    home.premium = 1.3;
    const r = renew(home, at(2070), 'holdout_win');
    expect(home.premium).toBeLessThanOrEqual(PREMIUM_MAX);
    expect(r.cost).toBeGreaterThan(0);
    // a bust contractor: more years of rent and money to finish the building; it can cost more than it gains
    const a = oldFlat(2070, 45, 75);
    const bust = renew(a, at(2070), 'bust');
    const b = oldFlat(2070, 45, 75);
    const ok = renew(b, at(2070), 'on_time');
    expect(bust.cost).toBeGreaterThan(ok.cost * 2);
    // a bigger home pays more to wait (rent at the home's scale)
    const house: Home = { ...oldFlat(2070, 45, 75) };
    house.value = listPrice('tr', 'house');
    delete house.bTier;
    const big = renewalTerms(house, at(2070, 'tr', 'Mersin', 'house'));
    expect(big.rent).toBeGreaterThan(renewalTerms(oldFlat(2070, 45, 75), at(2070)).rent * 1.8);
  });

  it('tr.kentsel: offered for an old building, pays what it says, then not again for the same building', () => {
    const s = adult(11, 45);
    moveTo(makeCtx(s), 'flat', 'buy');
    const def = findEvent('tr.kentsel')!.def;
    const c = makeCtx(s);
    playerBuilding(s.player, s.year);
    s.player.home.builtYear = s.year - 20;
    s.player.home.condition = 80;
    expect(def.when!(c)).toBe(false); // a 20-year-old building in good shape: no contractor
    s.player.home.builtYear = s.year - 55;
    s.player.home.condition = 45;
    expect(def.when!(makeCtx(s))).toBe(true);
    const money = s.player.money;
    expect(openEvent(s, def)).toBeTruthy();
    const after = Number(s.pending!.vars.after);
    expect(after).toBeGreaterThan(s.player.home.value);
    choose(s, 'sign');
    expect(s.player.money).toBeLessThan(money);
    expect(s.player.home.builtYear).toBe(s.year);
    expect(s.player.home.renewedYear).toBe(s.year);
    expect(s.player.home.value).toBe(after);
    // the same building again (another life could see the card again): blocked by its age and the cooldown
    expect(renewalBlock(s.player.home, placeOf(s.player, s.year + 10))).not.toBe('');
  });
});

describe('housing V2: old saves and heirs', () => {
  it('a home without the new fields gets them derived; an inflated value comes down slowly, not in one year', () => {
    const s = adult(5, 50);
    s.player.home = { name: 'Daire', value: Math.round(listPrice('tr', 'flat') * 26), owned: true, furniture: [] };
    s.player.ext = { ...(s.player.ext ?? {}), house: { tier: 'flat', movedYear: s.year - 60 } };
    const saved = JSON.parse(JSON.stringify(s)) as GameState;
    const b = buildingOf(saved.player.home, placeOf(saved.player, saved.year), saved.year - 60);
    expect(b.premium).toBeGreaterThanOrEqual(PREMIUM_MIN);
    expect(b.premium).toBeLessThanOrEqual(PREMIUM_MAX);
    expect(b.builtYear).toBeLessThan(saved.year - 60);
    const v0 = saved.player.home.value;
    ageUp(saved);
    expect(saved.player.home.builtYear).toBe(b.builtYear);
    expect(saved.player.home.value).toBeGreaterThanOrEqual(Math.floor(v0 * (1 - MAX_FALL)) - 1);
    expect(saved.player.home.value).toBeLessThan(v0);
  });

  it('the building record goes to the heir with the home', () => {
    const s = adult(7, 70);
    moveTo(makeCtx(s), 'flat', 'buy');
    for (let i = 0; i < 3; i++) ageUp(s);
    const c = makeCtx(s);
    const heir = c.h.newPerson({ age: 40, gender: 'male', lastName: 'Yılmaz' });
    c.h.addRelation(heir, 'child', 80);
    s.player.home.renewedYear = s.year - 5;
    const before = { ...s.player.home };
    s.player.deathCause = 'old age';
    finishLife(s);
    continueAsChild(s, heir.id);
    const h = s.player.home;
    expect(h.owned).toBe(true);
    for (const k of ['bTier', 'builtYear', 'condition', 'premium', 'renewedYear', 'kept'] as const) expect(h[k]).toEqual(before[k]);
  });
});

describe('housing V2: upkeep, cash and the value of owning', () => {
  it('a low-income owner in debt pays only the essentials and the building wears; an earner keeps it', () => {
    const place = at(2050);
    const run = (income: number, inDebt: boolean) => {
      const home = flat(listPrice('tr', 'flat'));
      ensureBuilding(home, place, 2050);
      home.builtYear = 2020;
      home.condition = 85;
      for (let y = 2050; y < 2070; y++) {
        const p = at(y);
        const bill = upkeepBill(home.value, ensureBuilding(home, p, 2050), p, income, inDebt);
        stepHome(home, p, bill.paid, false, 2050);
      }
      return home;
    };
    const col = getCountry('tr').costOfLiving;
    const poor = run(0.5 * col, true);
    const kept = run(2 * col, false);
    expect(poor.condition!).toBeLessThan(kept.condition! - 20);
    expect(poor.neglect).toBeGreaterThanOrEqual(19);
    expect(poor.value).toBeLessThan(kept.value);
    expect(kept.condition!).toBeGreaterThanOrEqual(CEILING_MIN);
  });

  it('a valuable home costs real money: the tax cannot be put off', () => {
    const col = getCountry('tr').costOfLiving;
    const place = at(2050, 'tr', 'Mersin', 'villa');
    const villa: Home = { name: 'Villa', value: Math.round(listPrice('tr', 'villa')), owned: true, furniture: [] };
    const b = ensureBuilding(villa, place, 2050);
    const bill = upkeepBill(villa.value, b, place, col, true);
    expect(bill.paid).toBeGreaterThanOrEqual(bill.essential);
    // more than the round-2 cap gave an ordinary family (12% of the living costs)
    expect(bill.paid).toBeGreaterThan(0.12 * col);
  });

  it('owning still beats renting on a typical career, even in an old building', () => {
    const s = adult(9, 40);
    const salary = 2.2 * getCountry('tr').costOfLiving / 0.75;
    const renter = yearBudget(s.player, 40, salary, true, 1);
    moveTo(makeCtx(s), 'flat', 'buy');
    s.player.money = 5_000_000;
    playerBuilding(s.player, s.year);
    s.player.home.builtYear = s.year - 70;
    s.player.home.condition = 40;
    const owner = yearBudget(s.player, 40, salary, true, 1);
    // household income V2 (Doruk 12:52 item 5): the owner's discount no longer cuts lifestyle spending, so compare what
    // living there costs: everything but the lifestyle and the spending that grows with savings
    const housingCost = (b: typeof owner) => b.cost - (b.lines!.lifestyle + b.lines!.wealth);
    expect(housingCost(owner)).toBeLessThan(housingCost(renter));
    expect(owner.lines!.upkeep).toBeGreaterThan(0);
  });
});
