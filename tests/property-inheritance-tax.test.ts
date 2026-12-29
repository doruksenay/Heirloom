import { describe, expect, it } from 'vitest';
import { continueAsChild, finishLife, newGame } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { cashStatements } from '../src/engine/cash-ledger';
import { propertyPack } from '../src/content/property';
import {
  PROPERTY_ALLOWANCE_USD,
  PROPERTY_TAX,
  SALE_COST,
  buy,
  inKindOf,
  payPropertyTax,
  priceOf,
  propOf,
  propertyTaxOf,
  propertyWorth,
} from '../src/content/property/holdings';
import { getCountry } from '../src/engine/world';
import { checkGame } from '../src/platform/save-guard';
import type { GameState, Player } from '../src/engine/types';

// Doruk, 2026-12-14: in the Property pack the inheritance is taxed (not split between brothers and sisters). The heir
// pays PROPERTY_TAX on the holdings less their loan above an allowance of about one small flat, from the inherited cash
// first, then by selling the part of the holdings the tax needs. One settlement per hand-over or death; the Bank
// statement keeps its existing inheritance line; old saves still load and inherit.

const start = (countryId = 'tr', age = 80): GameState => {
  const s = newGame(
    { firstName: 'Ada', lastName: 'Stone', gender: 'female', countryId, city: countryId === 'tr' ? 'Mersin' : 'Denver', seed: 33 },
    { entitlements: ['pack.property'], settings: { themeId: 'evening', adultContent: false, sound: false } },
  );
  s.pending = null;
  s.player.birthYear = s.year - age;
  return s;
};
const allowance = (p: Player) => PROPERTY_ALLOWANCE_USD * (getCountry(p.countryId).costOfLiving / 17000);
const heirOf = (s: GameState): Player => {
  const next = structuredClone(s.player);
  next.ext = {};
  next.money = 0;
  next.flags = {};
  return next;
};

describe('Property pack inheritance tax', () => {
  it('lets one small flat pass untaxed', () => {
    const s = start();
    s.player.money = priceOf(s.player, 'flat');
    buy(makeCtx(s), 'flat');
    expect(propOf(s.player).v.flat!).toBeLessThanOrEqual(allowance(s.player));
    expect(propertyTaxOf(s.player)).toBe(0);
    expect(inKindOf(s)).toBe(propOf(s.player).v.flat);
    const next = heirOf(s);
    next.money = 5_000;
    const line = propertyPack.onInherit!(s.player, next, s) as string;
    expect(next.money).toBe(5_000);
    expect(line).not.toMatch(/tax|vergi/i);
  });

  it('taxes a portfolio above the allowance and takes it from the inherited cash first', () => {
    const s = start();
    s.player.money = 10 * priceOf(s.player, 'flat2');
    const c = makeCtx(s);
    buy(c, 'flat2');
    buy(c, 'shop');
    buy(c, 'land');
    const gross = propertyWorth(s.player);
    const tax = propertyTaxOf(s.player);
    expect(tax).toBe(Math.round((gross - allowance(s.player)) * PROPERTY_TAX));
    expect(inKindOf(s)).toBe(gross - tax);
    const next = heirOf(s);
    next.money = tax * 3;
    const line = propertyPack.onInherit!(s.player, next, s) as string;
    expect(next.money).toBe(tax * 2);
    // nothing was sold: the heir holds what the old player held
    expect((next.ext!.prop as { v: object }).v).toEqual(propOf(s.player).v);
    expect(line).toMatch(/inheritance tax/);
  });

  it('sells the part of the most liquid holding the tax needs when the cash runs out, and never leaves the heir in debt', () => {
    const s = start();
    s.player.money = 10 * priceOf(s.player, 'flat2');
    const c = makeCtx(s);
    buy(c, 'flat2');
    buy(c, 'flat');
    buy(c, 'shop');
    const tax = propertyTaxOf(s.player);
    const cash = Math.round(tax / 2);
    const shop = propOf(s.player).v.shop!;
    expect(shop * (1 - SALE_COST)).toBeGreaterThan(tax - cash); // the shop covers what the cash cannot
    const next = heirOf(s);
    next.money = cash;
    expect(payPropertyTax(structuredClone(next), 0, s.year).tax).toBe(0);
    s.lang = 'tr';
    const line = propertyPack.onInherit!(s.player, next, s) as string;
    expect(next.money).toBe(0);
    const v = (next.ext!.prop as { v: Record<string, number> }).v;
    expect(v.flat2).toBe(propOf(s.player).v.flat2);
    expect(v.flat).toBe(propOf(s.player).v.flat);
    expect(v.shop).toBeLessThan(shop);
    expect(Math.abs(shop - v.shop - (tax - cash) / (1 - SALE_COST))).toBeLessThan(2);
    expect(line).toMatch(/veraset vergisi için bir kısmı satıldı/);
  });

  it('a holding sold whole for the tax stays sold: its old flag does not bring it back', () => {
    const s = start();
    s.player.money = 10 * priceOf(s.player, 'flat2');
    const c = makeCtx(s);
    buy(c, 'flat2');
    buy(c, 'shop');
    buy(c, 'parking');
    const next = heirOf(s);
    // the family story carries the flags (engine/dynasty.ts)
    next.flags = { prop_flat2: s.year, prop_shop: s.year, prop_parking: s.year };
    const paid = payPropertyTax(Object.assign(next, { ext: { prop: structuredClone(propOf(s.player)) } }), propertyTaxOf(s.player), s.year);
    expect(paid.sold[0]).toBe('parking');
    expect(propOf(next).v.parking).toBeUndefined();
    expect(propOf(next).v.shop).toBeGreaterThan(0);
    expect(paid.tax).toBe(propertyTaxOf(s.player));
  });

  it('the last let property sold for the tax pays its loan off first', () => {
    const s = start('tr', 60);
    s.player.jobId = 'teacher';
    s.player.lastSalary = 40_000;
    s.player.money = priceOf(s.player, 'flat2');
    const c = makeCtx(s);
    buy(c, 'flat2', true);
    s.player.money = 10 * priceOf(s.player, 'flat2');
    buy(c, 'summer');
    const st = propOf(s.player);
    st.v.flat2 = 3 * priceOf(s.player, 'flat2'); // a large let flat with its loan
    const tax = propertyTaxOf(s.player);
    const next = heirOf(s);
    next.ext = { prop: structuredClone(st) };
    const paid = payPropertyTax(next, tax, s.year);
    expect(paid.sold).toEqual(['summer', 'flat2']);
    expect(propOf(next).loan).toBeUndefined();
    expect(propOf(next).v.flat2).toBeUndefined();
    // the rest of the sale, after the loan and the tax, is the heir's cash
    expect(next.money).toBeGreaterThan(0);
    expect(paid.tax).toBe(tax);
  });

  it('a death settles the tax once, keeps the statement on its existing lines, and survives a reload', () => {
    const s = start('tr', 70);
    s.lang = 'tr';
    const c = makeCtx(s);
    const heir = c.h.newPerson({ age: 40, gender: 'male', lastName: 'Stone' });
    c.h.addRelation(heir, 'child', 85);
    s.player.money = 10 * priceOf(s.player, 'flat2');
    buy(c, 'flat2');
    buy(c, 'shop');
    buy(c, 'summer');
    const tax = propertyTaxOf(s.player);
    const held = { ...propOf(s.player).v };
    expect(tax).toBeGreaterThan(0);
    s.player.deathCause = 'old age';
    finishLife(s);
    const share = s.player.money; // one child: all the cash, less the cash inheritance tax (base)
    continueAsChild(s, heir.id);
    const p = s.player;
    expect(p.id).toBe(heir.id);
    // the cash covered the tax: every holding came over, and the tax left the cash once
    expect(propOf(p).v).toEqual(held);
    const st = cashStatements(s)[0];
    expect(st.rows.every((r) => ['inheritance', 'family', 'inheritedDebt'].includes(r.key))).toBe(true);
    const inherited = st.rows.find((r) => r.key === 'inheritance')!.amount;
    expect(inherited).toBeLessThan(share - tax + 1);
    expect(p.log.some((l) => /veraset vergisi ödendi/.test(l.text) && l.text.includes('Mülk için'))).toBe(true);
    const t: GameState = JSON.parse(JSON.stringify(s));
    expect(checkGame(t).ok).toBe(true);
    expect(propertyWorth(t.player)).toBe(propertyWorth(p));
  });

  it('an old save (flags, no values) still inherits, taxed at today\'s prices', () => {
    const s = start('us', 80);
    s.player.flags.prop_flat = s.year - 30;
    s.player.flags.prop_shop = s.year - 20;
    delete s.player.ext?.prop;
    const old: GameState = JSON.parse(JSON.stringify(s));
    expect(checkGame(old).ok).toBe(true);
    const due = Math.round((priceOf(old.player, 'flat') + priceOf(old.player, 'shop') - allowance(old.player)) * PROPERTY_TAX);
    expect(propertyTaxOf(old.player)).toBe(due);
    const next = heirOf(old);
    next.money = due;
    propertyPack.onInherit!(old.player, next, old);
    expect(next.money).toBe(0);
    expect(propertyWorth(next)).toBe(priceOf(old.player, 'flat') + priceOf(old.player, 'shop'));
  });
});
