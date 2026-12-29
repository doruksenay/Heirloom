import { describe, expect, it } from 'vitest';
import { ageUp, choose, lastYearMoney, newGame } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { propertyPack } from '../src/content/property';
import { DEPOSIT, PRICE_USD, RENT_YIELD, SALE_COST, STOCKS_FULL, STOCKS_RETURN, buy, holdingRent, holdingUpkeep, canBuy, inKindOf, priceOf, propOf, propertyTaxOf, propertyWorth, sell } from '../src/content/property/holdings';
import { tierPrice, tierRent } from '../src/content/base/activities-home';
import { homeTier } from '../src/engine/home';
import { getCountry } from '../src/engine/world';
import { packNetWorth } from '../src/content/registry';
import type { GameState, Profile } from '../src/engine/types';

// Money P0 (Doruk, 2026-12-11): the Property pack at the Home pack's scale. Before: a flat to let cost ₺144K while
// the family's flat was worth ₺2.12M, rent was ₺9K a year, and nothing counted in the net worth.

const profile: Profile = { entitlements: ['pack.property'], settings: { themeId: 'evening', adultContent: false, sound: false } };
const start = (countryId = 'tr', age = 40): GameState => {
  const s = newGame({ firstName: 'Ada', lastName: 'Stone', gender: 'female', countryId, city: countryId === 'tr' ? 'Mersin' : 'Denver', seed: 21 }, profile);
  s.player.birthYear = s.year - age;
  return s;
};
const lira = (s: GameState, v: number) => v * getCountry(s.player.countryId).currency.rate;

describe('Property pack at the home scale', () => {
  it('prices a let flat like the Home pack prices homes', () => {
    for (const country of ['tr', 'us', 'de']) {
      const s = start(country);
      const c = makeCtx(s);
      expect(priceOf(s.player, 'flat')).toBe(tierPrice(c, homeTier('studio')!));
      expect(priceOf(s.player, 'flat2')).toBe(tierPrice(c, homeTier('flat')!));
    }
    const s = start('tr');
    // the example from the analysis: a family flat is ₺2.12M; a flat to let is now ₺1.24M (studio) or ₺2.12M, not ₺144K
    expect(lira(s, priceOf(s.player, 'flat2'))).toBeGreaterThan(2_000_000);
    expect(lira(s, priceOf(s.player, 'flat'))).toBeGreaterThan(1_000_000);
    expect(PRICE_USD.flat).toBeLessThan(PRICE_USD.flat2);
  });

  it('lets a flat for what a family renting the same flat pays', () => {
    const s = start('tr');
    const c = makeCtx(s);
    const rent = priceOf(s.player, 'flat2') * RENT_YIELD.flat2!;
    const paid = tierRent(c, homeTier('flat')!);
    expect(Math.abs(rent - paid) / paid).toBeLessThan(0.02);
  });

  it('pays rent, takes upkeep and grows the value every year; the Bank sheet books both', () => {
    const s = start('tr');
    s.player.money = 3 * priceOf(s.player, 'flat2');
    buy(makeCtx(s), 'flat2');
    const v0 = propOf(s.player).v.flat2!;
    ageUp(s);
    let g = 0;
    while (s.pending && g++ < 10) choose(s, s.pending.choices.find((x) => !x.disabled)!.id);
    expect(propOf(s.player).v.flat2!).toBeGreaterThan(v0);
    const b = lastYearMoney(s.player)!;
    expect(b.extra?.rentIn).toBeGreaterThan(0);
    expect(b.extra?.propCost).toBeLessThan(0);
    // net of upkeep a let flat yields about 3% a year, plus 1% growth: a real investment, not a money machine
    expect((b.extra!.rentIn! + b.extra!.propCost!) / v0).toBeGreaterThan(0.025);
    expect((b.extra!.rentIn! + b.extra!.propCost!) / v0).toBeLessThan(0.04);
  });

  it('counts in the net worth and sells at its value less costs', () => {
    const s = start('us');
    s.player.money = 200_000;
    const c = makeCtx(s);
    buy(c, 'flat');
    expect(packNetWorth(s)).toBeGreaterThanOrEqual(priceOf(s.player, 'flat'));
    const before = s.player.money;
    sell(c, 'flat');
    expect(s.player.money - before).toBe(Math.round(priceOf(s.player, 'flat') * (1 - SALE_COST)));
    expect(propertyWorth(s.player)).toBe(0);
    expect(s.player.flags.prop_flat_sold).toBeDefined();
  });

  it('lends for let property only to a borrower the bank accepts, and the loan comes off the net worth', () => {
    const s = start('us', 35);
    s.player.money = priceOf(s.player, 'flat') * DEPOSIT + 100;
    s.player.jobId = null;
    expect(canBuy(makeCtx(s), 'flat', true)).toBe(false); // no job, no loan
    s.player.jobId = 'teacher';
    s.player.lastSalary = 60_000;
    const c = makeCtx(s);
    expect(canBuy(c, 'flat')).toBe(false);
    expect(canBuy(c, 'flat', true)).toBe(true);
    buy(c, 'flat', true);
    expect(propOf(s.player).loan).toBeDefined();
    expect(propertyWorth(s.player)).toBeLessThan(priceOf(s.player, 'flat') * 0.5);
    expect(canBuy(c, 'shop', true)).toBe(false); // one loan at a time
  });

  it('goes to the heir with its value, counts in the heir share, and pays out the family trust', () => {
    const s = start('tr', 80);
    s.player.money = 5 * priceOf(s.player, 'flat2');
    const c = makeCtx(s);
    buy(c, 'flat2');
    buy(c, 'land');
    propOf(s.player).trust = 15_000;
    // net of the inheritance tax on the holdings (2026-12-14, tests/property-inheritance-tax.test.ts)
    const gross = propOf(s.player).v.flat2! + propOf(s.player).v.land!;
    expect(inKindOf(s)).toBe(gross - propertyTaxOf(s.player));
    const next = structuredClone(s.player);
    next.ext = {};
    next.money = 0;
    const line = propertyPack.onInherit!(s.player, next, s) as string;
    // the trust pays part of the tax; the rest sells part of the most liquid holding (the land)
    expect(next.money).toBe(Math.max(0, 15_000 - propertyTaxOf(s.player)));
    expect((next.ext!.prop as { v: Record<string, number> }).v.flat2).toBe(propOf(s.player).v.flat2);
    expect(line).toMatch(/property|mülk/i);
  });

  it('downsizing really moves the family into a flat and pays the difference', () => {
    const s = start('tr', 70);
    const col = getCountry('tr').costOfLiving;
    s.player.home = { ...s.player.home, owned: true, value: Math.round(260_000 * (col / 17000)), furniture: ['garden_mangal', 'sofa_basic'] };
    s.player.ext = { ...(s.player.ext ?? {}), house: { tier: 'house' } };
    const ev = propertyPack.events.find((e) => e.id === 'prop.downsize')!;
    const c = makeCtx(s);
    expect(ev.when!(c)).toBe(true);
    const before = s.player.money;
    ev.choices!.find((x) => x.id === 'move')!.resolve(c);
    expect(s.player.money).toBeGreaterThan(before);
    expect((s.player.ext!.house as { tier: string }).tier).toBe('flat');
    expect(s.player.home.furniture).not.toContain('garden_mangal');
    expect(s.player.home.stored).toContain('garden_mangal');
    expect(ev.when!(makeCtx(s))).toBe(false);
  });

  it('does not compound for centuries: buildings follow the market and their age (V2.1), a fund pays its return out', () => {
    const s = start('us', 30);
    s.player.money = 10 * priceOf(s.player, 'flat2');
    s.player.jobId = 'teacher';
    const c = makeCtx(s);
    buy(c, 'flat2');
    buy(c, 'stocks');
    const price = priceOf(s.player, 'flat2');
    let hi = 0;
    for (let i = 0; i < 400; i++) {
      s.year++;
      propertyPack.onYear!(makeCtx(s));
      hi = Math.max(hi, propOf(s.player).v.flat2!);
    }
    // no compounding and no money cap: the market (±25%) and the building's quality bound it
    expect(hi).toBeLessThan(1.3 * price);
    expect(propOf(s.player).v.flat2).toBeGreaterThan(0.5 * price);
    expect(propOf(s.player).v.flat2).toBeLessThan(1.1 * price);
    const fund = propOf(s.player).v.stocks!;
    expect(fund).toBeLessThanOrEqual((STOCKS_FULL + 0.06) * getCountry('us').costOfLiving);
    const before = s.player.money;
    s.player.jobId = null;
    s.year++;
    const rent = Math.round(holdingRent(s.player, 'flat2', s.year));
    const upkeep = Math.round(holdingUpkeep(s.player, 'flat2', propOf(s.player).v.flat2!, s.year));
    propertyPack.onYear!(makeCtx(s));
    // rent, fund dividend, less upkeep: the dividend is paid out, the fund stays put
    expect(propOf(s.player).v.stocks).toBe(fund);
    expect(s.player.money - before).toBe(rent - upkeep + Math.round(fund * STOCKS_RETURN));
    // rent follows the market rent of a typical flat, not the value: at most the yield on the price × the market top
    expect(rent).toBeLessThanOrEqual(RENT_YIELD.flat2! * price * 1.25 + 1);
  });
});

