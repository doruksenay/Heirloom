import { describe, expect, it } from 'vitest';
import { ageUp, choose, continueAsChild, doActivity, finishLife, newGame, openEvent } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { cashStatements } from '../src/engine/cash-ledger';
import { findEvent, packPanels } from '../src/content/registry';
import {
  CAR_LOAN_TERM,
  CAR_TIERS,
  CLASSIC_TIER,
  carLoanPayoff,
  carOf,
  carOffer,
  carOnInherit,
  carRunningCost,
  carsOnYear,
  carValue,
  priceOf,
  type Car,
} from '../src/content/base/street-cars';
import { garagePanel, garageOnYear, garageSchedule, longCommute } from '../src/content/base/garage';
import { streetNetWorth } from '../src/content/base/street';
import { houseState } from '../src/engine/home';
import type { GameState, Lang } from '../src/engine/types';

function start(countryId = 'tr', lang: Lang = 'tr', seed = 11): GameState {
  const s = newGame(
    { firstName: 'Ayşe', lastName: 'Yılmaz', gender: 'female', countryId, city: countryId === 'tr' ? 'İzmir' : 'Chicago', seed },
    { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language: lang } },
  );
  s.pending = null;
  s.player.birthYear = s.year - 35;
  s.player.jailYears = 0;
  s.player.flags.license = s.year - 10;
  s.player.jobId = 'teacher';
  s.player.jobLevel = 1;
  s.player.money = 500_000;
  s.player.actionsThisYear = {};
  return s;
}

function giveCar(s: GameState, extra: Partial<Car> = {}): Car {
  const car: Car = { tier: 1, boughtYear: s.year - 2, madeYear: s.year - 7, price: 4_000, value: 3_000, condition: 90, ...extra };
  s.player.ext = { ...(s.player.ext ?? {}), car };
  return car;
}

/** The showroom → the payment question, as the player taps it. */
function shop(s: GameState, tier: number, pay: 'cash' | 'loan' | 'back') {
  doActivity(s, 'car_buy');
  expect(s.pending?.eventId).toBe('base.car_shop');
  choose(s, `tier${tier}`);
  expect(s.pending?.eventId).toBe('base.car_pay');
  const opt = s.pending!.choices.find((x) => x.id === pay)!;
  return { opt, go: () => choose(s, pay) };
}

/** The current year's statement: rows add up to the balance change. */
function statementAddsUp(s: GameState) {
  const st = cashStatements(s)[0];
  const sum = st.rows.reduce((a, r) => a + r.amount, 0);
  expect(sum).toBe(st.closing - st.opening);
  return st;
}
const row = (s: GameState, key: string) => cashStatements(s)[0].rows.filter((r) => r.key === key).reduce((a, r) => a + r.amount, 0);

describe('garage pilot: buying', () => {
  it('cash: the price leaves once, as an asset purchase, and the car is there', () => {
    const s = start();
    const before = s.player.money;
    const price = priceOf(makeCtx(s), 1);
    const { opt, go } = shop(s, 1, 'cash');
    expect(opt.disabled).toBeFalsy();
    go();
    expect(s.pending).toBeNull();
    expect(carOf(s.player)!.tier).toBe(1);
    expect(carOf(s.player)!.loan).toBeUndefined();
    expect(before - s.player.money).toBe(price);
    expect(row(s, 'assetPurchase')).toBe(-price);
    statementAddsUp(s);
  });

  it('loan: only the down payment leaves now; instalments are paid yearly, once, until the loan is gone', () => {
    const s = start();
    const price = priceOf(makeCtx(s), 1);
    const before = s.player.money;
    shop(s, 1, 'loan').go();
    const car = carOf(s.player)!;
    expect(car.loan).toBeDefined();
    const down = before - s.player.money;
    expect(down).toBe(Math.round(price * 0.25));
    expect(car.loan!.principal).toBe(price - down);
    const owedAtStart = car.loan!.balance;
    expect(owedAtStart).toBe(car.loan!.payment * CAR_LOAN_TERM);
    expect(owedAtStart).toBeGreaterThan(price - down); // interest
    let instalments = 0;
    let running = 0;
    for (let y = 0; y < CAR_LOAN_TERM + 2; y++) {
      s.year++;
      s.player.cashLedger = [];
      const m0 = s.player.money;
      const run = carRunningCost(s.player, carOf(s.player)!);
      carsOnYear(makeCtx(s));
      instalments += -row(s, 'loan');
      running += -row(s, 'vehicle');
      expect(m0 - s.player.money).toBe(-row(s, 'loan') - row(s, 'vehicle'));
      expect(-row(s, 'vehicle')).toBe(run);
      statementAddsUp(s);
    }
    expect(instalments).toBe(owedAtStart);
    expect(carOf(s.player)!.loan).toBeUndefined();
    expect(running).toBeGreaterThan(0);
  });

  it('no job, no loan: the bank says no, cash still works', () => {
    const s = start();
    s.player.jobId = null;
    const { opt } = shop(s, 1, 'loan');
    expect(opt.disabled).toBe(true);
    expect(s.pending!.choices.find((x) => x.id === 'cash')!.disabled).toBeFalsy();
  });

  it('the payment question shows the price, the yearly cost and the loan in local money', () => {
    const s = start();
    shop(s, CLASSIC_TIER, 'back');
    expect(s.pending!.body).toMatch(/₺/);
    expect(s.pending!.body).toMatch(/Yıllık gideri/);
    choose(s, 'back');
    expect(carOf(s.player)).toBeUndefined();
    const u = start('us', 'en');
    shop(u, 0, 'back');
    expect(u.pending!.body).toMatch(/\$/);
    expect(u.pending!.body).toMatch(/a year/);
  });
});

describe('garage pilot: selling', () => {
  it('the offer pays off the loan first; the net is right and the statement shows both', () => {
    const s = start();
    shop(s, 2, 'loan').go();
    s.player.actionsThisYear = {};
    const car = carOf(s.player)!;
    const offer = carOffer(car);
    const owed = carLoanPayoff(car);
    expect(owed).toBeGreaterThan(0);
    s.player.cashLedger = [];
    const before = s.player.money;
    doActivity(s, 'car_sell');
    expect(s.pending?.eventId).toBe('base.car_sell_offer');
    expect(s.pending!.body).toContain('bankaya');
    choose(s, 'sell');
    expect(carOf(s.player)).toBeUndefined();
    expect(s.player.money - before).toBe(offer - owed);
    expect(row(s, 'assetSale')).toBe(offer);
    expect(row(s, 'loan')).toBe(-owed);
    statementAddsUp(s);
  });

  it('the same car cannot be sold twice, and an offer for one car never sells another', () => {
    const s = start();
    giveCar(s);
    doActivity(s, 'car_sell');
    const pend = structuredClone(s.pending!);
    choose(s, 'sell');
    const after = s.player.money;
    // the same question answered again (a stale card, a reload): nothing more is paid
    s.pending = structuredClone(pend);
    choose(s, 'sell');
    expect(s.player.money).toBe(after);
    // a new car in the garage: the old offer does not sell it
    giveCar(s, { tier: 3, price: 9_000, value: 9_000, uid: 'other' });
    s.pending = structuredClone(pend);
    s.pending.choices = s.pending.choices.map((x) => ({ ...x, disabled: false }));
    choose(s, 'sell');
    expect(carOf(s.player)?.uid).toBe('other');
    expect(s.player.money).toBe(after);
  });

  it('an underwater car needs the savings to cover the loan', () => {
    const s = start();
    giveCar(s, { value: 1_000, loan: { balance: 6_000, payment: 1_500, yearsLeft: 4, term: 4, principal: 5_000, rate: 0.14 } });
    s.player.money = 0;
    doActivity(s, 'car_sell');
    expect(s.pending!.choices.find((x) => x.id === 'sell')!.disabled).toBe(true);
  });
});

describe('garage pilot: the heir', () => {
  function family(s: GameState) {
    const c = makeCtx(s);
    const kid = c.h.newPerson({ age: 30, lastName: s.player.lastName });
    c.h.addRelation(kid, 'child', 70);
    return kid;
  }

  it('the car goes to the heir with its loan, once; the old player keeps nothing', () => {
    const s = start();
    shop(s, 1, 'loan').go();
    const car = structuredClone(carOf(s.player)!);
    const kid = family(s);
    const prevId = s.player.id;
    const prev = s.player;
    s.player.deathCause = 'old age';
    finishLife(s);
    continueAsChild(s, kid.id);
    expect(s.player.id).toBe(kid.id);
    const mine = carOf(s.player)!;
    expect(mine.loan).toEqual(car.loan);
    expect(mine.family).toEqual(['Ayşe']);
    expect(mine.uid).toBe(car.uid);
    expect(carOf(prev)).toBeUndefined();
    expect(s.people[prevId]).toBeDefined();
    // handing on again from the same old player gives nothing
    const other = start();
    other.player.ext = {};
    expect(carOnInherit(prev, other.player, s)).toBeUndefined();
    expect(carOf(other.player)).toBeUndefined();
    // the heir sees the loan in the log and on the garage card, and it counts against net worth
    expect(s.player.log.some((l) => /Kredisi de seninle/.test(l.text))).toBe(true);
    const panel = garagePanel(s)!;
    expect(panel.rows.find((r) => r.label === 'Kalan kredi')).toBeDefined();
    expect(panel.rows.find((r) => r.label === 'Ailede')!.value).toBe('2. kuşak');
    expect(panel.note).toContain('Ayşe');
    expect(streetNetWorth(s)).toBe(mine.value - carLoanPayoff(mine));
    // and pays it
    const owed = mine.loan!.balance;
    for (let y = 0; y < CAR_LOAN_TERM; y++) {
      s.year++;
      carsOnYear(makeCtx(s));
    }
    expect(carOf(s.player)!.loan).toBeUndefined();
    expect(owed).toBeGreaterThan(0);
  });

  it('a family classic asks the heir once: restore, sell or leave it', () => {
    const s = start();
    giveCar(s, { tier: CLASSIC_TIER, classic: true, madeYear: s.year - 45, price: 7_200, value: 7_200, condition: 80 });
    const kid = family(s);
    s.player.deathCause = 'old age';
    finishLife(s);
    continueAsChild(s, kid.id);
    s.pending = null;
    const c = makeCtx(s);
    expect(garageSchedule(c, null)).toBe('base.garage_classic_heir');
    expect(garageSchedule(c, null)).toBeNull();
    openEvent(s, findEvent('base.garage_classic_heir')!.def);
    expect(s.pending!.title).toMatch(/annenin|Ayşe/);
    choose(s, 'restore');
    expect(carOf(s.player)!.condition).toBe(100);
  });
});

describe('garage pilot: the classic is a story, not an investment', () => {
  it('kept up, its value holds (never rises by itself); neglected, it falls to a floor; it never turns to scrap', () => {
    const s = start();
    giveCar(s, { tier: CLASSIC_TIER, classic: true, madeYear: s.year - 45, price: 7_200, value: 7_200, condition: 100 });
    s.year++;
    carsOnYear(makeCtx(s));
    expect(carOf(s.player)!.value).toBe(7_200);
    carOf(s.player)!.condition = 10;
    for (let y = 0; y < 40; y++) {
      s.year++;
      carsOnYear(makeCtx(s));
      expect(carOf(s.player)!.value).toBeLessThanOrEqual(7_200);
    }
    expect(carOf(s.player)!.value).toBe(Math.round(7_200 * 0.4));
    expect(carOf(s.player)!.scrap).toBeUndefined();
  });

  it('the showroom offers the three pilot cars among the others', () => {
    const s = start();
    doActivity(s, 'car_buy');
    const ids = s.pending!.choices.map((x) => x.id);
    expect(ids).toEqual([...CAR_TIERS.map((_, i) => `tier${i}`), 'leave']);
  });
});

describe('garage pilot: a car changes real choices, and there is a way without one', () => {
  it('a job across town: the car drives there; without it the bus wears you down until you buy one', () => {
    const def = findEvent('base.garage_far_job')!.def;
    const s = start();
    s.player.jobLevel = 0;
    giveCar(s);
    openEvent(s, def);
    expect(s.pending!.choices.map((x) => x.id)).toEqual(['drive', 'bus', 'stay']);
    const t = start();
    t.player.jobLevel = 0;
    openEvent(t, def);
    const ids = t.pending!.choices.map((x) => x.id);
    expect(ids).not.toContain('drive');
    expect(ids).toEqual(expect.arrayContaining(['bus', 'buy', 'shuttle', 'stay']));
    choose(t, 'bus');
    expect(t.player.jobLevel).toBe(1);
    expect(longCommute(t.player)).toBe(true);
    const h = t.player.stats.happiness;
    garageOnYear(makeCtx(t));
    expect(t.player.stats.happiness).toBeLessThan(h);
    expect(garagePanel(t)!.rows.find((r) => r.label === 'İşe yol')!.tone).toBe('bad');
    giveCar(t);
    expect(longCommute(t.player)).toBe(false);
    const h2 = t.player.stats.happiness;
    garageOnYear(makeCtx(t));
    expect(t.player.stats.happiness).toBe(h2);
  });

  it('an ageing parent far away: a car, a hired car, the coach or the phone', () => {
    const def = findEvent('base.garage_family_visit')!.def;
    const s = start();
    houseState(s.player).tier = 'flat'; // round 8: a parent you still live with is not far away
    const c = makeCtx(s);
    const mum = c.h.newPerson({ gender: 'female', age: 70 });
    c.h.addRelation(mum, 'mother', 50);
    expect(def.when!(makeCtx(s))).toBe(true);
    openEvent(s, def);
    expect(s.pending!.choices.map((x) => x.id)).toEqual(['hire', 'bus', 'call']);
    s.pending = null;
    // driving her own old car up to her gate means more than any other visit
    giveCar(s, { family: [mum.firstName] });
    openEvent(s, def);
    expect(s.pending!.choices.map((x) => x.id)).toEqual(['drive', 'bus', 'call']);
    const before = s.player.relations.find((r) => r.personId === mum.id)!.closeness;
    choose(s, 'drive');
    expect(s.player.relations.find((r) => r.personId === mum.id)!.closeness).toBeGreaterThanOrEqual(before + 10);
  });
});

describe('garage pilot: older saves and the bank card', () => {
  it('a car from an older save (no id, no loan, no family) loads, shows and sells', () => {
    const s = start('us', 'en');
    s.player.ext = { car: { tier: 0, boughtYear: s.year - 3, price: 3_000, value: 2_000, condition: 60 } };
    const json = JSON.parse(JSON.stringify(s)) as GameState;
    const panel = garagePanel(json)!;
    expect(panel.title).toBe('Garage');
    expect(panel.rows.find((r) => r.label === 'Yearly cost')!.value).toMatch(/^\$/);
    expect(panel.rows.find((r) => r.label === 'Loan owed')).toBeUndefined();
    expect(carValue(json)).toBe(2_000);
    expect(packPanels(json).some((p) => p.title === 'Garage')).toBe(true);
    ageUp(json);
    while (json.pending) choose(json, json.pending.choices.find((x) => !x.disabled)!.id);
    json.player.actionsThisYear = {};
    if (carOf(json.player)) {
      doActivity(json, 'car_sell');
      choose(json, 'sell');
      expect(carOf(json.player)).toBeUndefined();
    }
  });

  it('a player without a car sees no garage card', () => {
    const s = start();
    expect(garagePanel(s)).toBeNull();
  });
});
