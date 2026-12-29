import { describe, expect, it } from 'vitest';
import { newGame, warnBudget } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { BUY_COST, BUY_RESERVE, MIN_DOWN, homePurchaseQuote, homeQuoteTerms, marketPrice, moveTo, tierPrice } from '../src/content/base/activities-home';
import { OWNER_DISCOUNT, PARTNER_SHARE, canBorrow, mortgagePayoff, newMortgage, yearBudget } from '../src/engine/economy';
import { getCountry } from '../src/engine/world';
import { homeTier } from '../src/engine/home';
import { MAX_FALL as MAX_FALL_CHECK, buildingOf, listPrice, marketIndex, placeOf, stepHome, upkeepBill } from '../src/engine/housing';
import { settleEstate } from '../src/engine/estate';
import {
  HOLDING_PREMIUM_MAX, RENT_YIELD, VACANCY_MONTHS, VACANCY_ODDS, buy, holdingModel, holdingRent, holdingUpkeep, priceOf, propOf, revalue, vacancyOf,
} from '../src/content/property/holdings';
import { propertyPack } from '../src/content/property';
import type { GameState, Person } from '../src/engine/types';

// Economy V2.1 · task 6 (Doruk 2026-12-17, P1: mortgage and real-estate balance). Controlled tests of the rules changed
// in this round; the engine simulation is scripts/econ-v2/house-buyrent.ts (report: ekonomi-v21-2026-12-17/konut).

const profile = { entitlements: ['pack.property'], settings: { themeId: 'evening', adultContent: false, sound: true, language: 'tr' as const } };
function adult(age = 30, city = 'Mersin', country = 'tr', seed = 5): GameState {
  const s = newGame({ firstName: 'Ayşe', lastName: 'Yılmaz', gender: 'female', countryId: country, city, seed }, profile);
  s.player.birthYear = s.year - age;
  return s;
}
const col = (s: GameState) => getCountry(s.player.countryId).costOfLiving;
/** First year from `from` whose market index is below / above the threshold. */
function yearWhere(city: string, test: (m: number) => boolean, from = 2030): number {
  for (let y = from; y < from + 200; y++) if (test(marketIndex('tr', city, y))) return y;
  throw new Error('no such year');
}

describe('owner-occupied home: the rent saved is the whole home’s rent', () => {
  it('a couple that owns saves the same rent as a single owner (the partner’s share goes to the household)', () => {
    const s = adult(35);
    const p = s.player;
    const c0 = col(s);
    const rent = (owned: boolean, partner: boolean, kids: number) => {
      p.home = { name: 'Daire', value: listPrice('tr', 'flat'), owned, furniture: [] };
      p.ext = { ...(p.ext ?? {}), house: { tier: 'flat' } };
      p.money = 2 * c0;
      return yearBudget(p, 35, 0, partner, kids, { year: s.year });
    };
    for (const kids of [0, 2]) {
      const k = 1 + 0.22 * kids;
      // single: unchanged (30% of the basics)
      const single = rent(false, false, kids).lines!.rent - 0;
      expect(single).toBeCloseTo((1 - OWNER_DISCOUNT) * c0 * k, 0);
      // a renting couple: the player pays PARTNER_SHARE of the rent, as before
      const coupleRent = rent(false, true, kids).lines!;
      expect(coupleRent.rent).toBeCloseTo((1 - OWNER_DISCOUNT) * PARTNER_SHARE * c0 * k, 0);
      // owner couple: basics without the whole home's rent
      const owner = rent(true, true, kids).lines!;
      const basicsRenter = coupleRent.living + coupleRent.kids + coupleRent.rent;
      expect(basicsRenter - (owner.living + owner.kids)).toBeCloseTo((1 - OWNER_DISCOUNT) * c0 * k, 0);
    }
  });
});

describe('buying a home: market price, buying costs, a reserve', () => {
  it('the price follows the city market; a home bought in a slump is not marked down again', () => {
    const slump = yearWhere('Mersin', (m) => m < 0.88);
    const boom = yearWhere('Mersin', (m) => m > 1.12);
    const def = homeTier('flat')!;
    for (const y of [slump, boom]) {
      const s = adult(40);
      s.year = y;
      s.player.birthYear = y - 40;
      const c = makeCtx(s);
      expect(marketPrice(c, def)).toBe(Math.round(tierPrice(c, def) * marketIndex('tr', 'Mersin', y)));
      s.player.money = 10 * marketPrice(c, def);
      const q = homePurchaseQuote(c, 'flat')!;
      expect(q.price).toBe(marketPrice(c, def));
      expect(q.fee).toBe(Math.round(q.price * BUY_COST));
      const before = s.player.money;
      moveTo(c, 'flat', 'buy');
      expect(before - s.player.money).toBe(q.price + q.fee!);
      expect(s.player.home.value).toBe(q.price);
      // the first year's value stays near the price paid (the model holds the market of the purchase), and the building
      // is a typical one: no instant loss in a slump, no instant gain in a boom
      const home = s.player.home;
      const place = placeOf(s.player, y + 1);
      const b = buildingOf(home, place, y);
      const bill = upkeepBill(home.value, b, place, 1e9, false);
      stepHome(home, place, bill.paid, false, y);
      expect(Math.abs(home.value / q.price - marketIndex('tr', 'Mersin', y + 1) / marketIndex('tr', 'Mersin', y))).toBeLessThan(0.06);
    }
  });

  it('shows the buying costs and the reserve in the offer, in both languages', () => {
    const s = adult(30);
    s.player.jobId = 'doctor';
    s.player.jobLevel = 1;
    const c = makeCtx(s);
    const price = marketPrice(c, homeTier('flat')!);
    s.player.money = Math.round(price * 0.4);
    const q = homePurchaseQuote(c, 'flat')!;
    expect(q.loan).toBeDefined();
    expect(q.reserve).toBe(Math.round(Math.min(s.player.money - q.fee! - price * MIN_DOWN, BUY_RESERVE * col(s))));
    expect(q.down + q.fee! + q.reserve!).toBe(s.player.money);
    const tr = homeQuoteTerms(c, q);
    expect(tr).toMatch(/Alım masrafı \(tapu harcı, emlakçı\)/);
    expect(tr).toMatch(/acil durumlar için bankada kalıyor/);
    s.lang = 'en';
    const en = homeQuoteTerms(makeCtx(s), q);
    expect(en).toMatch(/Buying costs/);
    expect(en).toMatch(/stays in the bank for emergencies/);
    // after the purchase the reserve is still in the bank
    moveTo(c, 'flat', 'buy');
    expect(s.player.money).toBe(q.reserve);
    expect(Math.abs(mortgagePayoff(s.player.home.loan) - (q.price - q.down))).toBeLessThan(0.002 * q.price);
  });

  it('when the bank will not lend the reserve too, every coin goes into the down payment (as before)', () => {
    let found = 0;
    for (const job of ['barista', 'teacher', 'nurse'])
      for (const age of [30, 45, 55, 60, 63]) {
        const s = adult(age);
        s.player.jobId = job;
        s.player.jobLevel = 0;
        const c = makeCtx(s);
        const price = marketPrice(c, homeTier('flat')!);
        for (let share = 0.24; share < 0.95; share += 0.01) {
          s.player.money = Math.round(price * share);
          const q = homePurchaseQuote(c, 'flat');
          if (!q?.loan || q.reserve) continue;
          const spare = s.player.money - Math.round(price * BUY_COST);
          if (Math.min(spare - price * MIN_DOWN, BUY_RESERVE * col(s)) < 1) continue;
          // no reserve offered: the bigger loan really failed the bank's test, and everything went into the down payment
          found++;
          expect(q.down).toBe(spare);
        }
      }
    expect(found).toBeGreaterThan(0);
  });
});

describe('investment property follows the market and its age (no compounding, vacancy)', () => {
  it('rent is the market rent of a typical unit, not a share of a grown value; vacancy costs about the expected share', () => {
    const s = adult(40, 'Mersin', 'tr');
    s.player.money = 100 * priceOf(s.player, 'flat2');
    const c = makeCtx(s);
    buy(c, 'flat2');
    let gross = 0;
    let full = 0;
    let empty = 0;
    for (let y = s.year; y < s.year + 300; y++) {
      const r = holdingRent(s.player, 'flat2', y);
      const f = priceOf(s.player, 'flat2') * marketIndex('tr', 'Mersin', y) * RENT_YIELD.flat2!;
      gross += r;
      full += f;
      if (vacancyOf(s.player, 'flat2', y) > 0) empty++;
      expect(vacancyOf(s.player, 'flat2', y)).toBe(vacancyOf(s.player, 'flat2', y)); // deterministic
    }
    expect(empty / 300).toBeGreaterThan(VACANCY_ODDS * 0.5);
    expect(empty / 300).toBeLessThan(VACANCY_ODDS * 1.6);
    expect(1 - gross / full).toBeCloseTo((empty / 300) * (VACANCY_MONTHS / 12), 2);
  });

  it('an older save’s grown value (twice the price) comes down slowly, and a building ages', () => {
    const s = adult(40);
    const st = propOf(s.player);
    const price = priceOf(s.player, 'flat2');
    st.v.flat2 = 2 * price; // the old 1%-a-year growth at its cap
    s.player.flags.prop_flat = s.year;
    s.player.flags.prop_flat2 = s.year;
    let last = st.v.flat2!;
    for (let i = 0; i < 40; i++) {
      s.year++;
      propertyPack.onYear!(makeCtx(s));
      const v = propOf(s.player).v.flat2!;
      expect(v).toBeGreaterThanOrEqual(Math.floor(last * (1 - MAX_FALL_CHECK)) - 1);
      last = v;
    }
    expect(propOf(s.player).since?.flat2).toBeDefined();
    expect(last).toBeLessThan(1.3 * price);
    // age: the same market, 40 years older, is worth less and costs more to keep
    const y = s.year;
    const young = holdingModel({ ...s.player, ext: { ...s.player.ext, prop: { ...propOf(s.player), since: { flat2: y } } } }, 'flat2', y)!;
    const old = holdingModel(s.player, 'flat2', y)!;
    expect(old).toBeLessThan(young);
    const st2 = propOf(s.player);
    const upOld = holdingUpkeep(s.player, 'flat2', price, y);
    st2.since!.flat2 = y;
    expect(holdingUpkeep(s.player, 'flat2', price, y)).toBeLessThan(upOld);
  });

  it('a rezoning lasts (premium), within bounds; the building record goes to the heir', () => {
    const s = adult(40);
    s.player.money = 10 * priceOf(s.player, 'land');
    const c = makeCtx(s);
    buy(c, 'land');
    revalue(c, 'land', 3);
    for (let i = 0; i < 20; i++) {
      s.year++;
      propertyPack.onYear!(makeCtx(s));
    }
    expect(propOf(s.player).v.land!).toBeGreaterThan(2 * priceOf(s.player, 'land'));
    revalue(c, 'land', 3);
    expect(propOf(s.player).pr!.land).toBeLessThanOrEqual(HOLDING_PREMIUM_MAX);
    const next = structuredClone(s.player);
    next.ext = {};
    propertyPack.onInherit!(s.player, next, s);
    const st = next.ext!.prop as { since?: Record<string, number>; pr?: Record<string, number> };
    expect(st.since?.land).toBe(propOf(s.player).since!.land);
    expect(st.pr?.land).toBe(propOf(s.player).pr!.land);
  });
});

describe('the heir keeping the home: the bank counts the estate’s income', () => {
  it('rent from let property that comes with the estate counts beside the heir’s salary', () => {
    const s = adult(70);
    const p = s.player;
    p.home = { name: 'Daire', value: listPrice('tr', 'flat'), owned: true, furniture: [] };
    p.ext = { ...(p.ext ?? {}), house: { tier: 'flat' } };
    p.money = 0;
    const heir: Person = { id: 'k1', firstName: 'Ali', lastName: 'Yılmaz', gender: 'male', birthYear: s.year - 30, stats: { happiness: 50, health: 80, smarts: 50, looks: 50 }, jobId: null } as unknown as Person;
    const sib: Person = { ...heir, id: 'k2', firstName: 'Ece' } as Person;
    s.people[heir.id] = heir;
    s.people[sib.id] = sib;
    const kids = [heir, sib];
    // no salary, no estate income: no loan to buy the sister out
    const before = settleEstate(s, { person: heir, kind: 'child' }, kids, 'death');
    // rent of a let flat that passes with the estate (this year's books)
    p.cashLedger = [{ year: s.year, credits: { rentIn: Math.round(col(s) * 2) }, debits: {} } as unknown as NonNullable<typeof p.cashLedger>[number]];
    const after = settleEstate(s, { person: heir, kind: 'child' }, kids, 'death');
    const need = before.homeEquity / 2;
    expect(canBorrow(30, 0, need, 'tr', 0)).toBe(false);
    expect(canBorrow(30, 0, need, 'tr', col(s) * 2)).toBe(true);
    expect(before.homeTo).toBe('sold');
    expect(after.homeTo).toBe('heir');
  });
});

describe('the budget warning names the home-loan instalment and when it ends', () => {
  it('an owner whose savings shrink because of the instalment hears about the instalment, not "you spend more than you earn"', () => {
    const s = adult(35);
    const p = s.player;
    p.jobId = 'teacher';
    p.home = { name: 'Daire', value: listPrice('tr', 'flat'), owned: true, furniture: [], loan: newMortgage(listPrice('tr', 'flat') * 0.8, 35, 'tr') };
    p.ext = { ...(p.ext ?? {}), house: { tier: 'flat' } };
    const pay = p.home.loan!.payment;
    p.money = Math.round(pay);
    const n = p.log.length;
    warnBudget(makeCtx(s), -Math.round(pay / 2), false);
    const line = p.log.slice(n).map((e) => e.text).join(' ');
    expect(line).toMatch(/konut kredisi taksiti/);
    expect(line).toMatch(new RegExp(`Taksitler ${p.home.loan!.yearsLeft} yıl sonra bitiyor`));
  });
});
