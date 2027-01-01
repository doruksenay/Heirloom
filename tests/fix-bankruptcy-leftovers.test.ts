import { describe, expect, it } from 'vitest';
import { choose, newGame, openEvent } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { findEvent, packNetWorth } from '../src/content/registry';
import { getCountry } from '../src/engine/world';
import { econOf, reachStage } from '../src/engine/econ-status';
import { houseState } from '../src/engine/home';
import { householdsOnYear, openClaim, type Household } from '../src/engine/households';
import { partnershipsOnYear, type Partnership } from '../src/engine/partnership';
import { familyMemory } from '../src/engine/family-memory';
import { bankruptcySale, debtNudge, fileBankruptcy, sellables } from '../src/content/base/debt-cascade';
import { CLAIM_RATE } from '../src/content/base/claim-sale';
import { lendForShop, siblingBusinessOnYear, siblingBusinessSchedule } from '../src/content/base/sibling-business';
import { familyLoanAfterInherit, familyLoanClaims, familyLoanOnInherit, familyStoryPerson } from '../src/content/base/family-loan';
import { softwareOnYear } from '../src/content/base/software';
import { stakeValue, swOf, vested, type SwStake } from '../src/content/base/software-state';
import { propOf } from '../src/content/property/holdings';
import { checkGame } from '../src/platform/save-guard';
import type { GameState, Lang, Person } from '../src/engine/types';

// After a personal bankruptcy the family trust, the loans given to relatives and the vested part of an employer's
// shares stayed with the player (Doruk 2027-01-01: "düzelttiir la").

const COL = getCountry('tr').costOfLiving;
const life = (lang: Lang = 'tr', age = 45): GameState => {
  const s = newGame(
    { firstName: 'Ada', lastName: 'Kaya', gender: 'female', countryId: 'tr', city: 'Mersin', seed: 21 },
    { entitlements: ['pack.property', 'pack.boss'], settings: { themeId: 'evening', adultContent: false, sound: false, language: lang } },
  );
  s.pending = null;
  const p = s.player;
  p.birthYear = s.year - age;
  p.school = null;
  p.jobId = null;
  p.relations = [];
  p.money = 0;
  p.home = { name: 'Daire', value: 0, owned: false, furniture: [] };
  houseState(p).tier = 'flat';
  reachStage(p, 3, s.year - 1);
  econOf(p).insolvent = 2;
  return s;
};
const def = (id: string) => findEvent(id)!.def;
const fmt = (s: GameState, n: number) => makeCtx(s).h.fmt(n);
const hold = (s: GameState) => s.pending!.choices.find((x) => x.id === 'hold0')!.label;

const trust = (s: GameState) => void (propOf(s.player).trust = 2 * COL);
const sibling = (s: GameState): Person => {
  const c = makeCtx(s);
  const q = c.h.newPerson({ age: 40, lastName: 'Kaya' });
  c.h.addRelation(q, 'sibling', 70);
  return q;
};
const shopLoan = (s: GameState) => {
  const q = sibling(s);
  lendForShop(makeCtx(s), q, 2 * COL);
  s.player.money = 0;
  return q;
};
const family = (s: GameState): Household => {
  const q = makeCtx(s).h.newPerson({ age: 50, lastName: 'Demir' });
  const hh = {
    id: 'h1', kind: 'neighbour', name: 'Demir', headId: q.id, memberIds: [q.id], spouses: {}, parentsOf: {}, gone: {}, cash: 20 * COL, band: 'comfortable', bond: 60,
    lastYear: s.year, log: [], decisions: [],
  } as unknown as Household;
  s.households = { salt: 1, nextId: 2, list: [hh], people: {} } as unknown as GameState['households'];
  openClaim(s, hh, 2 * COL);
  return hh;
};
const buyout = (s: GameState): Partnership => {
  const pt = {
    id: 'pt1', hhId: 'none', trade: 'cafe', since: s.year - 9, holderId: s.player.id, holderName: 'Ada', partnerId: 'x', partnerName: 'Can', playerPut: 50_000, partnerPut: 50_000, base: 100_000,
    fittings: 0, till: 0, state: 'closed', closedHow: 'sold', closedY: s.year - 1, lastYear: s.year, book: [],
    buyout: { payer: 'partner', y: s.year - 1, total: 3 * COL, remaining: 2 * COL, instalment: COL },
  } satisfies Partnership;
  s.partnerships = [pt];
  return pt;
};
const stake = (s: GameState, over: Partial<SwStake> = {}): SwStake => {
  s.player.jobId = 'engineer';
  return (swOf(s.player).stake = { firm: 0, grant: 4 * COL, mult: 1, since: s.year - 2, ...over });
};

const KINDS: [string, (s: GameState) => unknown, number, RegExp, RegExp][] = [
  ['the family trust', trust, 2 * COL, /Aile vakfını kapat/, /family trust/i],
  ['a shop loan to a sibling', shopLoan, 2 * COL * CLAIM_RATE, /alacağını.*banka/, /owes you.*bank/],
  ['a loan to a household', family, 2 * COL * CLAIM_RATE, /Demir ailesinden alacağını/, /Demir family owes you/],
  ['instalments for a sold shop share', buyout, 2 * COL * CLAIM_RATE, /alacağını/, /owes you/],
];

describe('bankruptcy counts what relatives owe and what was set aside', () => {
  for (const [name, give, value, tr, en] of KINDS) {
    it(`${name}: counted, offered by name, and enough to avoid a bankruptcy when it covers the debt`, () => {
      for (const lang of ['tr', 'en'] as const) {
        const s = life(lang);
        give(s);
        expect(bankruptcySale(makeCtx(s))).toBe(Math.round(value));
        s.player.money = -(Math.round(value) - 1);
        expect(debtNudge(makeCtx(s), false)).toBe('base.debt_sell');
        openEvent(s, def('base.debt_sell'));
        expect(hold(s)).toMatch(lang === 'tr' ? tr : en);
        expect(hold(s)).toContain(fmt(s, value));
        choose(s, 'hold0');
        expect(s.player.money).toBe(1);
        expect(packNetWorth(s)).toBe(0);
      }
    });
    it(`${name}: gone after a bankruptcy, only the rest is written off`, () => {
      const s = life();
      give(s);
      s.player.money = -60 * COL;
      expect(debtNudge(makeCtx(s), false)).toBe('base.debt_bankrupt');
      openEvent(s, def('base.debt_bankrupt'));
      expect(s.pending!.body).not.toContain('satacak bir şey kalmadı');
      const sale = Math.round(value);
      expect(fileBankruptcy(makeCtx(s))).toEqual({ sold: sale, written: 60 * COL - sale });
      expect(s.player.money).toBe(0);
      expect(packNetWorth(s)).toBe(0);
      expect(bankruptcySale(makeCtx(s))).toBe(0);
      const back = checkGame(JSON.parse(JSON.stringify(s)));
      expect(back.ok).toBe(true);
    });
  }

  it('the trust goes last: a debt the rest covers leaves it alone', () => {
    const s = life();
    trust(s);
    buyout(s);
    s.player.money = -COL;
    fileBankruptcy(makeCtx(s));
    expect(propOf(s.player).trust).toBe(2 * COL);
    expect(s.player.money).toBeGreaterThanOrEqual(0);
  });

  it('a sold claim pays the player nothing more and raises no old question', () => {
    const s = life();
    const q = shopLoan(s);
    const hh = family(s);
    const pt = buyout(s);
    q.familyLoan = { decision: 'lent', year: s.year, byId: s.player.id, byName: 'Ada', amount: 2 * COL };
    hh.decisions.push({ y: s.year, gen: 1, byId: s.player.id, byName: 'Ada', kind: 'lent', amt: 2 * COL, withName: 'Can' });
    s.player.money = -60 * COL;
    fileBankruptcy(makeCtx(s));
    s.player.money = 50 * COL;
    for (let i = 0; i < 5; i++) {
      s.year++;
      const c = makeCtx(s);
      siblingBusinessOnYear(c);
      householdsOnYear(s);
      partnershipsOnYear(s);
      expect(siblingBusinessSchedule(c, null)).toBeNull();
      expect(s.player.money).toBe(50 * COL);
    }
    expect(pt.buyout!.remaining).toBe(0);
    expect(familyMemory(s, hh, undefined, { anyGen: true }).outcome).toBe('lost');
    // and the heir is not asked about a loan the bank holds
    const next = structuredClone(s.player);
    next.id = 'heir';
    next.relations = [];
    familyLoanOnInherit(s.player, next, s);
    s.player = next;
    expect(familyLoanClaims(s)).toBe(0);
    expect(familyLoanAfterInherit(s)).toBeNull();
    expect(familyStoryPerson(s)).toBeUndefined();
  });
});

describe('shares in an employer: the vested part is the player’s, the rest is not yet', () => {
  it('the vested half is sold, the other half vests later and is counted once', () => {
    const s = life();
    const st = stake(s);
    const half = Math.round(2 * COL * 0.85);
    expect(bankruptcySale(makeCtx(s))).toBe(half);
    s.player.money = -60 * COL;
    expect(fileBankruptcy(makeCtx(s)).sold).toBe(half);
    expect(swOf(s.player).stake).toBe(st);
    expect(stakeValue(st, s.year)).toBe(0);
    expect(vested(st, s.year + 1)).toBeCloseTo(0.25);
    expect(vested(st, s.year + 9)).toBeCloseTo(0.5);
    // sold again when more has vested: never more than the grant in all
    s.year += 2;
    expect(sellables(makeCtx(s)).find((x) => x.id === 'shares')!.value).toBe(half);
    s.player.money = -60 * COL;
    fileBankruptcy(makeCtx(s));
    expect(swOf(s.player).stake).toBeUndefined();
  });
  it('leaving the job after the sale ends the stake without a payment', () => {
    const s = life();
    stake(s);
    s.player.money = -60 * COL;
    fileBankruptcy(makeCtx(s));
    s.player.jobId = null;
    softwareOnYear(makeCtx(s));
    expect(swOf(s.player).stake).toBeUndefined();
    expect(s.player.money).toBe(0);
  });
  it('nothing vested yet: nothing to sell, and the grant stays', () => {
    const s = life();
    stake(s, { since: s.year });
    expect(bankruptcySale(makeCtx(s))).toBe(0);
    s.player.money = -60 * COL;
    fileBankruptcy(makeCtx(s));
    expect(swOf(s.player).stake).toBeDefined();
  });
  it('fully vested or kept after leaving: sold whole, as before', () => {
    for (const over of [{ since: 0 }, { left: 0 }] as Partial<SwStake>[]) {
      const s = life();
      stake(s, 'left' in over ? { left: s.year - 1, since: s.year - 3 } : { since: s.year - 9 });
      expect(bankruptcySale(makeCtx(s))).toBeGreaterThan(0);
      s.player.money = -60 * COL;
      fileBankruptcy(makeCtx(s));
      expect(swOf(s.player).stake).toBeUndefined();
    }
  });
});
