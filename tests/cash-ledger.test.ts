import { describe, expect, it } from 'vitest';
import { ageUp, choose, doActivity, lastYearMoney, newGame, openEvent } from '../src/engine/game';
import { findEvent } from '../src/content/registry';
import { sideBiz } from '../src/content/base/side-business';
import { siblingBusinessRequest, siblingDisposition } from '../src/content/base/sibling-business';
import { DEPOSIT, priceOf, propOf, sell } from '../src/content/property/holdings';
import { cashDisplayAmounts, cashStatements, type CashCategory, type CashStatement } from '../src/engine/cash-ledger';
import { makeCtx } from '../src/engine/context';
import { stableSeed } from '../src/engine/rng';
import type { GameState } from '../src/engine/types';
import { getCountry } from '../src/engine/world';
import { checkGame } from '../src/platform/save-guard';

function adult(countryId = 'tr', entitlements: string[] = []): GameState {
  const s = newGame({
    firstName: 'Ada', lastName: 'Kaya', gender: 'female', countryId, city: getCountry(countryId).cities[0], seed: 21,
  }, { entitlements, settings: { themeId: 'evening', language: 'en', sound: false, adultContent: false } });
  s.player.birthYear = s.year - 35;
  s.player.stats.health = 100;
  s.player.relations = [];
  const { h } = makeCtx(s);
  h.setJob('engineer');
  h.money(100_000);
  return s;
}

function reload(s: GameState): GameState {
  const loaded = checkGame(JSON.parse(JSON.stringify(s)));
  if (!loaded.ok) throw new Error(loaded.problems.join(', '));
  expect(loaded.repaired).toEqual([]);
  return loaded.game;
}

const sum = (statement: Pick<CashStatement, 'rows'>) => statement.rows.reduce((total, row) => total + row.amount, 0);
const amount = (statement: CashStatement, key: CashCategory) =>
  statement.rows.filter((row) => row.key === key).reduce((total, row) => total + row.amount, 0);

function checkStatement(s: GameState): CashStatement {
  const statement = cashStatements(s)[0];
  expect(statement).toMatchObject({ year: s.year, countryId: s.player.countryId, current: true, closing: s.player.money });
  expect(statement.opening + sum(statement)).toBe(statement.closing);
  const rate = getCountry(statement.countryId).currency.rate;
  const shown = cashDisplayAmounts(statement, rate);
  expect(shown.opening).toBe(Math.round(statement.opening * rate));
  expect(shown.closing).toBe(Math.round(statement.closing * rate));
  expect(shown.opening + sum(shown)).toBe(shown.closing);
  return statement;
}

function advance(s: GameState): CashStatement {
  const year = s.year;
  ageUp(s);
  expect(s.year).toBe(year + 1);
  for (let i = 0; s.pending && i < 8; i++) {
    const options = s.pending.choices.filter((choice) => !choice.disabled);
    const choice = options.find(({ id }) => ['none', 'wait', 'keep', 'skip', 'stay', 'later'].includes(id)) ?? options[0];
    if (!choice) throw new Error(`No choice for ${s.pending.eventId}`);
    choose(s, choice.id);
  }
  expect(s.pending).toBeNull();
  expect(s.dead).toBeNull();
  return checkStatement(s);
}

describe('bank cash reconciliation', () => {
  it('carries the actual closing balance into the next year and books side income exactly once', () => {
    const s = adult('de');
    doActivity(s, 'sb_start');
    expect(s.pending?.eventId).toBe('base.sb_start');
    choose(s, 'bakery');
    expect(sideBiz(s.player)?.kind).toBe('bakery');
    const opening = s.player.money;

    const first = advance(s);
    expect(first).toMatchObject({ opening, partial: false });
    const pay = lastYearMoney(s.player)!.pay;
    expect(pay).toBeGreaterThan(0);
    expect(amount(first, 'pay')).toBe(Math.round(pay));
    const firstProfit = sideBiz(s.player)!.last;
    expect(firstProfit).toBeGreaterThan(0);
    // Round 2: the business keeps its own till; the household books only what was actually paid home.
    expect(amount(first, 'side')).toBe(0);
    expect(amount(first, 'companyDistribution')).toBe(sideBiz(s.player)!.paid ?? 0);
    const saved = reload(s);

    const second = advance(saved);
    expect(second).toMatchObject({ opening: first.closing, partial: false });
    expect(amount(second, 'side')).toBe(0);
    expect(amount(second, 'companyDistribution')).toBe(sideBiz(saved.player)!.paid ?? 0);
    expect(cashStatements(saved)[1]).toEqual({ ...first, current: false });
  });

  it('reconciles an optional rental purchase, its rent and loan, and the net sale proceeds', () => {
    const s = adult('tr', ['pack.property']);
    expect(s.enabledPacks).toContain('property');
    advance(s);
    doActivity(s, 'prop_listings');
    const listing = findEvent('prop.listing_flat')!.def;
    expect(listing.when?.(makeCtx(s))).toBe(true);
    expect(openEvent(s, listing)).toBe(true);
    expect(s.pending?.choices.find(({ id }) => id === 'loan')?.disabled).toBe(false);
    const beforeBuy = s.player.money;
    const purchases = amount(checkStatement(s), 'assetPurchase');
    const deposit = Math.round(priceOf(s.player, 'flat') * DEPOSIT);

    choose(s, 'loan');
    expect(s.player.money).toBe(beforeBuy - deposit);
    expect(propOf(s.player).loan).toBeDefined();
    expect(amount(checkStatement(s), 'assetPurchase')).toBe(purchases - deposit);

    const annual = advance(s);
    const extra = lastYearMoney(s.player)!.extra!;
    expect(extra.rentIn).toBeGreaterThan(0);
    expect(extra.propCost).toBeLessThan(0);
    expect(extra.propLoan).toBeLessThan(0);
    expect(amount(annual, 'rentIn')).toBe(extra.rentIn);
    expect(amount(annual, 'propCost')).toBe(extra.propCost);
    expect(amount(annual, 'propLoan')).toBe(extra.propLoan);

    const beforeSale = s.player.money;
    const sales = amount(annual, 'assetSale');
    const proceeds = sell(makeCtx(s), 'flat');
    expect(proceeds).toBeGreaterThan(0);
    expect(s.player.money).toBe(beforeSale + proceeds);
    expect(propOf(s.player).loan).toBeUndefined();
    expect(amount(checkStatement(s), 'assetSale')).toBe(sales + proceeds);
  });

  it('books the agreed family principal and the following year’s installment once each', () => {
    const s = adult();
    const { h } = makeCtx(s);
    const sibling = h.newPerson({ age: 26 });
    sibling.stats.health = 100;
    h.addRelation(sibling, 'sibling', 80);
    const age = Array.from({ length: 20 }, (_, index) => 24 + index).find((candidate) => {
      sibling.birthYear = s.year - candidate;
      return siblingDisposition(sibling) === 'steadfast'
        && stableSeed(`${sibling.id}:${sibling.birthYear}:shop:${s.year + 1}`) % 100 >= 30;
    });
    if (age === undefined) throw new Error('No sibling with a viable first year');
    expect(siblingBusinessRequest.when?.(makeCtx(s))).toBe(true);
    expect(openEvent(s, siblingBusinessRequest)).toBe(true);
    const principal = getCountry(s.player.countryId).costOfLiving;
    const beforeLoan = s.player.money;
    choose(s, 'lend');

    const paid = checkStatement(s);
    expect(s.player.money).toBe(beforeLoan - principal);
    expect(amount(paid, 'familyLoanOut')).toBe(-principal);
    const saved = reload(s);
    choose(saved, 'lend');
    expect(checkStatement(saved)).toEqual(paid);

    const next = advance(saved);
    const installment = Math.ceil(principal / 4);
    expect(next.opening).toBe(paid.closing);
    expect(saved.people[sibling.id].siblingBusiness?.remaining).toBe(principal - installment);
    expect(amount(next, 'familyLoanIn')).toBe(installment);
    expect(amount(next, 'familyLoanOut')).toBe(0);
    expect(cashStatements(saved)[1]).toEqual({ ...paid, current: false });
  });

  it('starts a partial statement from a legacy balance and accounts for later unclassified changes', () => {
    const older = adult('de');
    delete older.player.cashLedger;
    const s = reload(older);
    const opening = s.player.money;
    expect(cashStatements(s)).toEqual([]);

    const untouched = reload(s);
    expect(advance(untouched)).toMatchObject({ opening, partial: false });
    expect(cashStatements(untouched)).toHaveLength(1);

    makeCtx(s).h.money(12.6);
    const partial = checkStatement(s);
    expect(partial).toMatchObject({ opening, closing: opening + 13, partial: true });
    const otherBefore = amount(partial, 'other');
    s.player.money -= 7;
    const ledgerBeforeRead = structuredClone(s.player.cashLedger);
    const adjusted = checkStatement(s);
    expect(s.player.cashLedger).toEqual(ledgerBeforeRead);
    expect(amount(adjusted, 'other')).toBe(otherBefore - 7);
    expect(adjusted).toMatchObject({ opening, closing: opening + 6, partial: true });

    const saved = reload(s);
    expect(checkStatement(saved)).toEqual(adjusted);
    expect(advance(saved)).toMatchObject({ opening: adjusted.closing, partial: false });
    expect(cashStatements(saved)[1]).toEqual({ ...adjusted, current: false });
  });

  it.each(['de', 'uk'])('reconciles mixed movements against a negative balance at the %s exchange rate', (country) => {
    const s = adult(country);
    delete s.player.cashLedger;
    s.player.money = -15;
    const { h } = makeCtx(s);
    h.money(7);
    h.money(-2);
    const statement = checkStatement(s);
    expect(statement).toMatchObject({ opening: -15, closing: -10 });
    expect(statement.rows.map(({ amount }) => amount)).toEqual(expect.arrayContaining([7, -2]));
    const rate = getCountry(country).currency.rate;
    const independentlyRounded = Math.round(statement.opening * rate)
      + statement.rows.reduce((total, row) => total + Math.round(row.amount * rate), 0);
    expect(independentlyRounded).not.toBe(Math.round(statement.closing * rate));
  });

  it('uses the destination currency for the open year and preserves the closed year’s currency after a move', () => {
    const s = adult('de');
    const before = checkStatement(s);
    advance(s);
    doActivity(s, 'move_abroad');
    expect(s.pending?.eventId).toBe('base.ab_choose');
    const option = s.pending?.choices.find(({ id, disabled }) => id.startsWith('d') && !disabled && typeof s.pending?.vars[id] === 'string');
    if (!option) throw new Error('No available move abroad');
    const destination = String(s.pending!.vars[option.id]);
    expect(destination).not.toBe('de');
    choose(s, option.id);
    expect(s.player.countryId).toBe(destination);
    expect(checkStatement(s).countryId).toBe(destination);

    const saved = reload(s);
    expect(cashStatements(saved).find(({ year }) => year === before.year)).toEqual({ ...before, current: false });
    expect(advance(saved).countryId).toBe(destination);
  });
});
