import { describe, expect, it } from 'vitest';
import { ageUp, choose, newGame, openEvent } from '../src/engine/game';
import { siblingBusinessOnYear, siblingBusinessRequest, siblingDisposition } from '../src/content/base/sibling-business';
import { makeCtx } from '../src/engine/context';
import { stableSeed } from '../src/engine/rng';
import type { GameState, Person, RelationKind } from '../src/engine/types';
import { getCountry } from '../src/engine/world';
import { checkGame } from '../src/platform/save-guard';

function adult(seed = 11): GameState {
  const s = newGame({ firstName: 'Ada', lastName: 'Kaya', gender: 'female', countryId: 'tr', city: 'İzmir', seed }, {
    entitlements: [],
    settings: { themeId: 'evening', language: 'tr', adultContent: false, sound: false },
  });
  s.player.birthYear = s.year - 29;
  s.player.relations = [];
  s.player.money = getCountry(s.player.countryId).costOfLiving * 10;
  s.player.stats.health = 100;
  return s;
}

function addRelative(s: GameState, kind: RelationKind, age = 29): Person {
  const { h } = makeCtx(s);
  const person = h.newPerson({ age, lastName: s.player.lastName });
  person.stats.health = 100;
  h.addRelation(person, kind, 75);
  return person;
}

function reload(s: GameState): GameState {
  const loaded = checkGame(JSON.parse(JSON.stringify(s)));
  if (!loaded.ok) throw new Error(loaded.problems.join(', '));
  expect(loaded.repaired).toEqual([]);
  return loaded.game;
}

function eligible(s: GameState): boolean {
  return siblingBusinessRequest.when?.(makeCtx(s)) ?? false;
}

function openRequest(s: GameState, sibling: Person): number {
  const principal = getCountry(s.player.countryId).costOfLiving;
  expect(eligible(s)).toBe(true);
  expect(openEvent(s, siblingBusinessRequest)).toBe(true);
  expect(s.pending).toMatchObject({ eventId: 'base.sibling_business', vars: { pid: sibling.id, amt: principal } });
  return principal;
}

function closeness(s: GameState, sibling: Person): number {
  return s.player.relations.find(({ personId }) => personId === sibling.id)!.closeness;
}

function openShop(disposition: ReturnType<typeof siblingDisposition>, trade: 'viable' | 'downturn') {
  const s = adult();
  const sibling = addRelative(s, 'sibling');
  // Pick a sibling and opening year with two predictable years of trade.
  const openingYear = s.year;
  let found = false;
  for (let offset = 0; offset < 10 && !found; offset++) {
    s.year = openingYear + offset;
    s.player.birthYear = s.year - 29;
    found = Array.from({ length: 31 }, (_, index) => s.year - index - 22).some((birthYear) => {
      sibling.birthYear = birthYear;
      return siblingDisposition(sibling) === disposition && [s.year + 1, s.year + 2].every((year) => {
        const roll = stableSeed(`${sibling.id}:${birthYear}:shop:${year}`) % 100;
        return (roll < 30 ? 'downturn' : 'viable') === trade;
      });
    });
  }
  if (!found) throw new Error(`Could not arrange ${trade} years for a ${disposition} sibling`);
  const principal = openRequest(s, sibling);
  choose(s, 'lend');
  expect(sibling.siblingBusiness).toMatchObject({ disposition, cash: principal / 2, remaining: principal });
  return { s, sibling, principal };
}

function runShopYear(s: GameState): void {
  s.year++;
  siblingBusinessOnYear(makeCtx(s));
}

describe('a sibling’s business loan', () => {
  it('requires savings and a living adult sibling with a real relation', () => {
    const s = adult();
    const friend = addRelative(s, 'friend');
    addRelative(s, 'sibling', 16);
    const deceased = addRelative(s, 'sibling');
    deceased.deathYear = s.year;
    const missing = addRelative(s, 'sibling');
    delete s.people[missing.id];
    expect(eligible(s)).toBe(false);

    const sibling = addRelative(s, 'sibling');
    const threshold = getCountry(s.player.countryId).costOfLiving * 5;
    s.player.money = threshold - 1;
    expect(eligible(s)).toBe(false);
    s.player.money = threshold;
    sibling.estate = threshold;
    expect(eligible(s)).toBe(false);
    sibling.estate = undefined;
    openRequest(s, sibling);
    expect(friend.siblingBusiness).toBeUndefined();
  });

  it.each([11, 15, 28])('withdraws and records the agreed principal exactly once across reload (seed %i)', (seed) => {
    const initial = adult(seed);
    const sibling = addRelative(initial, 'sibling');
    const openingBalance = initial.player.money;
    const principal = openRequest(initial, sibling);
    const s = reload(initial);

    choose(s, 'lend');
    expect(s.player.money).toBe(openingBalance - principal);
    expect(s.people[sibling.id].siblingBusiness).toMatchObject({
      lenderId: s.player.id, principal, remaining: principal, startedYear: s.year, state: 'trading',
    });
    const accepted = reload(s);
    expect(accepted.people[sibling.id].siblingBusiness).toEqual(s.people[sibling.id].siblingBusiness);
    choose(accepted, 'lend');
    expect(accepted.player.money).toBe(openingBalance - principal);
    expect(eligible(accepted)).toBe(false);
  });

  it('refuses without transferring cash and stops repeat requests from that sibling', () => {
    const s = adult();
    const sibling = addRelative(s, 'sibling');
    const openingBalance = s.player.money;
    openRequest(s, sibling);

    choose(s, 'refuse');
    expect(s.player.money).toBe(openingBalance);
    expect(sibling.siblingBusiness).toBeUndefined();
    const saved = reload(s);
    expect(eligible(saved)).toBe(false);
    saved.year += 6;
    expect(eligible(saved)).toBe(false);
    const otherSibling = addRelative(saved, 'sibling');
    openRequest(saved, otherSibling);
  });

  it.each(['balance', 'relation'] as const)('revalidates a pending loan after its %s changes', (changed) => {
    const s = adult();
    const sibling = addRelative(s, 'sibling');
    const principal = openRequest(s, sibling);
    if (changed === 'balance') s.player.money = principal - 1;
    if (changed === 'relation') s.player.relations = [];
    const openingBalance = s.player.money;

    choose(s, 'lend');
    expect(s.player.money).toBe(openingBalance);
    expect(sibling.siblingBusiness).toBeUndefined();
  });

  it('collects a real installment once a year from a sibling who honors the loan', () => {
    const { s, sibling, principal } = openShop('steadfast', 'viable');
    const openingBalance = s.player.money;
    const installment = principal / 4;
    const cash = sibling.siblingBusiness!.cash;

    runShopYear(s);
    const debt = sibling.siblingBusiness!;
    expect(debt).toMatchObject({ remaining: principal - installment, lastOutcome: 'paid' });
    expect(debt.cash).toBeGreaterThan(cash - installment);
    expect(s.player.money).toBe(openingBalance + installment);

    const loaded = reload(s);
    siblingBusinessOnYear(makeCtx(loaded));
    expect(loaded.player.money).toBe(s.player.money);
    expect(loaded.people[sibling.id].siblingBusiness).toEqual(debt);

    runShopYear(loaded);
    expect(loaded.player.money).toBe(openingBalance + 2 * installment);
    expect(loaded.people[sibling.id].siblingBusiness?.remaining).toBe(principal - 2 * installment);
  });

  it('gives a real confrontation when a sibling with enough cash refuses to pay', () => {
    const { s, sibling, principal } = openShop('evasive', 'viable');
    const openingBalance = s.player.money;
    runShopYear(s);
    expect(sibling.siblingBusiness).toMatchObject({ remaining: principal, lastOutcome: 'refused' });
    expect(s.player.money).toBe(openingBalance);
    s.player.relations.find(({ personId }) => personId === sibling.id)!.closeness = 45;

    ageUp(s);
    expect(s.pending).toMatchObject({ eventId: 'base.sibling_repayment', vars: { pid: sibling.id } });
    const loaded = reload(s);
    const before = loaded.player.money;
    const relationship = closeness(loaded, sibling);
    const cash = loaded.people[sibling.id].siblingBusiness!.cash;
    expect(cash).toBeGreaterThan(principal / 4);
    choose(loaded, 'confront');

    expect(loaded.player.money).toBe(before);
    expect(closeness(loaded, sibling)).toBeLessThan(relationship);
    expect(loaded.people[sibling.id].siblingBusiness).toMatchObject({ remaining: principal, cash, lastOutcome: 'refused' });
    const after = closeness(loaded, sibling);
    choose(loaded, 'confront');
    expect(loaded.player.money).toBe(before);
    expect(closeness(loaded, sibling)).toBe(after);
  });

  it('retains the unpaid balance when the business fails, including after reload', () => {
    const { s, sibling, principal } = openShop('steadfast', 'downturn');
    const openingBalance = s.player.money;
    runShopYear(s);
    runShopYear(s);

    expect(s.player.money).toBe(openingBalance);
    expect(sibling.siblingBusiness).toMatchObject({ lenderId: s.player.id, state: 'failed', remaining: principal, cash: 0 });
    const loaded = reload(s);
    runShopYear(loaded);
    expect(loaded.player.money).toBe(openingBalance);
    expect(loaded.people[sibling.id].siblingBusiness).toMatchObject({ state: 'failed', remaining: principal, cash: 0 });
    expect(eligible(loaded)).toBe(false);
  });
});
