import { describe, expect, it } from 'vitest';
import { ageUp, choose, continueAsChild, doActivity, finishLife, newGame } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { cashStatements } from '../src/engine/cash-ledger';
import { mortgagePayment, mortgagePayoff } from '../src/engine/economy';
import { homeTier } from '../src/engine/home';
import { liveStory, homeLook } from '../src/engine/home-story';
import { moveTo, tierPrice } from '../src/content/base/activities-home';
import { renovateBlock, renovationCost } from '../src/content/base/home-living';
import { carLoanPayoff, carOf, carRunningCost } from '../src/content/base/street-cars';
import { streetNetWorth } from '../src/content/base/street';
import { checkGame } from '../src/platform/save-guard';
import type { GameState } from '../src/engine/types';

// Integration of the five 2026-12-14 pilots (fitness, boxer, family loan, living homes, garage) on one branch.
// Doruk: in one save, the home loan instalment, the car loan instalment and a renovation fall in the same year; each
// reaches the bank statement once, and at the hand-over the heir gets the home, the car, the heirlooms and what is
// still owed on them.

function family(seed: number): { s: GameState; heirId: string } {
  const s = newGame(
    { firstName: 'Ayşe', lastName: 'Yılmaz', gender: 'female', countryId: 'tr', city: 'İzmir', seed },
    { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language: 'tr' } },
  );
  s.pending = null;
  s.player.birthYear = s.year - 40;
  s.player.school = null;
  s.player.jailYears = 0;
  s.player.flags.license = s.year - 20;
  s.player.jobId = 'teacher';
  s.player.jobLevel = 2;
  s.player.actionsThisYear = {};
  const c = makeCtx(s);
  const heir = c.h.newPerson({ age: 16, gender: 'male', lastName: 'Yılmaz' });
  heir.firstName = 'Mehmet';
  c.h.addRelation(heir, 'child', 85);
  return { s, heirId: heir.id };
}

const rows = (s: GameState, key: string) => {
  const st = cashStatements(s)[0];
  return st.rows.filter((r) => r.key === key).map((r) => r.amount);
};
const one = (s: GameState, key: string) => {
  const r = rows(s, key);
  expect(r.length, key).toBe(1);
  return r[0];
};
const addsUp = (s: GameState) => {
  const st = cashStatements(s)[0];
  expect(st.rows.reduce((a, r) => a + r.amount, 0)).toBe(st.closing - st.opening);
};

/** Past this year's questions without selling the car or the home. */
function settle(s: GameState) {
  for (let guard = 0; s.pending && guard < 20; guard++) {
    const open = s.pending.choices.filter((x) => !x.disabled);
    const calm = open.find((x) => /^(keep|no|decline|later|stay|refuse|ignore|pass|skip|hold)/.test(x.id)) ?? open[open.length - 1];
    choose(s, calm.id);
  }
}

/** A teacher with a mortgaged flat and a car on credit. */
function owner(seed: number) {
  const { s, heirId } = family(seed);
  const c = makeCtx(s);
  // the car, on the showroom's loan
  c.h.money(400_000 - s.player.money, 'family');
  doActivity(s, 'car_buy');
  expect(s.pending?.eventId).toBe('base.car_shop');
  choose(s, 'tier1');
  expect(s.pending?.eventId).toBe('base.car_pay');
  choose(s, 'loan');
  expect(carOf(s.player)?.loan).toBeDefined();
  // the flat, with a third down and a mortgage for the rest
  const price = tierPrice(makeCtx(s), homeTier('flat')!);
  makeCtx(s).h.money(Math.round(price * 0.35) - s.player.money, 'family');
  moveTo(makeCtx(s), 'flat', 'buy');
  expect(s.player.home.owned).toBe(true);
  expect(s.player.home.loan).toBeDefined();
  return { s, heirId };
}

describe('pilot integration: home loan + car loan + renovation in the same year', () => {
  it('each line reaches the statement once, and the statement adds up', () => {
    let checked = 0;
    for (const seed of [3, 11, 19]) {
      const { s } = owner(seed);
      const homePay = mortgagePayment(s.player);
      const carPay = Math.min(carOf(s.player)!.loan!.payment, carOf(s.player)!.loan!.balance);
      const running = carRunningCost(s.player, carOf(s.player)!);
      makeCtx(s).h.money(2_000_000, 'family'); // enough for the year and the builders
      settle(s);
      ageUp(s);
      settle(s);
      if (!carOf(s.player)?.loan || !s.player.home.loan) continue; // an event sold something: not this case
      // the builders, the same year
      const cost = renovationCost(makeCtx(s));
      expect(renovateBlock(makeCtx(s))).toBe('');
      doActivity(s, 'home_renovate');
      expect(s.pending?.eventId).toBe('base.home_renovate');
      choose(s, 'sage');
      expect(homeLook(s.player)).toBe('improved');
      expect(one(s, 'instalment')).toBe(-homePay);
      expect(one(s, 'loan')).toBe(-carPay);
      expect(one(s, 'vehicle')).toBeLessThanOrEqual(-running); // running costs, plus a repair if one came up
      expect(one(s, 'assetPurchase')).toBe(-cost);
      addsUp(s);
      checked++;
    }
    expect(checked).toBeGreaterThanOrEqual(2);
  });
});

describe('pilot integration: the hand-over', () => {
  it('the heir gets the home with its loan and story, the car with its loan, the heirlooms; nothing twice', () => {
    const { s, heirId } = owner(5);
    makeCtx(s).h.money(2_000_000, 'family');
    settle(s);
    doActivity(s, 'home_renovate');
    choose(s, 'cream');
    settle(s);
    s.people[heirId].birthYear = s.year - 30;
    const prev = s.player;
    const home = structuredClone(prev.home);
    const car = structuredClone(carOf(prev)!);
    const heirlooms = s.dynasty.heirlooms.map((h) => h.uid);
    const gens = s.dynasty.heirlooms.map((h) => h.generations);
    expect(heirlooms.length).toBeGreaterThan(0);
    const renovated = (prev.ext?.house as { renovatedYear?: number }).renovatedYear;
    prev.deathCause = 'old age';
    finishLife(s);
    continueAsChild(s, heirId);
    const p = s.player;
    expect(p.id).toBe(heirId);
    // the home: same value, same loan (balance, payment, rate), the story and the builders' last visit
    expect(p.home.owned).toBe(true);
    expect(p.home.value).toBe(home.value);
    expect(p.home.loan).toEqual(home.loan);
    expect(mortgagePayoff(p.home.loan)).toBe(mortgagePayoff(home.loan));
    expect(liveStory(p)!.owners.map((o) => o.name)).toEqual(['Ayşe', 'Mehmet']);
    expect((p.ext?.house as { renovatedYear?: number }).renovatedYear).toBe(renovated);
    expect(homeLook(p)).toBe('improved');
    // the car: the same car, the same loan, once; the old player keeps nothing
    const mine = carOf(p)!;
    expect(mine.uid).toBe(car.uid);
    expect(mine.loan).toEqual(car.loan);
    expect(carOf(prev)).toBeUndefined();
    expect(streetNetWorth(s)).toBe(mine.value - carLoanPayoff(mine));
    // the heirlooms: the same pieces, passed on once
    expect(s.dynasty.heirlooms.map((h) => h.uid)).toEqual(heirlooms);
    expect(s.dynasty.heirlooms.map((h) => h.generations)).toEqual(gens.map((g) => g + 1));
    for (const h of s.dynasty.heirlooms) expect(h.story[h.story.length - 1]).toMatch(/Ayşe, \d+ yılında onu Mehmet/);
    // a reload keeps all of it
    const t: GameState = JSON.parse(JSON.stringify(s));
    expect(checkGame(t).ok).toBe(true);
    expect(carOf(t.player)?.loan).toEqual(car.loan);
    expect(t.player.home.loan).toEqual(home.loan);
    // the heir's first year: both instalments, each once
    const homePay = mortgagePayment(p);
    const carPay = Math.min(mine.loan!.payment, mine.loan!.balance);
    settle(s);
    ageUp(s);
    settle(s);
    expect(one(s, 'instalment')).toBe(-homePay);
    expect(one(s, 'loan')).toBe(-carPay);
    addsUp(s);
  });
});
