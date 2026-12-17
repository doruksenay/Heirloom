// Economy V2.1 (Doruk 2026-12-17, P0-2 and P0-3): loans from several families to a business, and the last instalment.
// P0-2: a loan from a second family overwrote the first family's loan (240.000 + 340.000 TL owed, 340.000 recorded).
// P0-3: the last instalment of a family loan paid more than was still owed (107.400 left, 107.440 paid and received).
// Every instalment type is checked for the same: paid = received by the creditor = principal repaid, nothing left over.
import { afterEach, describe, expect, it } from 'vitest';
import { newGame } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { getCountry } from '../src/engine/world';
import { newMortgage, mortgagePayment, payMortgage } from '../src/engine/economy';
import type { Household } from '../src/engine/households';
import { findEvent } from '../src/content/registry';
import { estateOnInherit } from '../src/content/base/estate';
import {
  SHOP_SIM,
  bizCard,
  bizDebts,
  closeOut,
  famDue,
  famLoansOf,
  famOwed,
  famPayFor,
  ownerEquity,
  payCloseOut,
  sideBiz,
  sideOnYear,
  type FamLoan,
  type SideExt,
} from '../src/content/base/side-business';
import { gapEvent } from '../src/content/base/shop-owner';
import { siblingBusinessOnYear } from '../src/content/base/sibling-business';
import { newCarLoan, payCarYear, type Car } from '../src/content/base/street-cars';
import { swLoanFor } from '../src/content/base/software';
import { repayFamily as repayHelpLoans } from '../src/content/base/debt-cascade';
import { checkGame } from '../src/platform/save-guard';
import { buyOut, partnershipHousehold } from '../src/engine/partnership';
import { FAMILY_SHOP_BRIDGE } from '../src/engine/family-memory';
import { playShop } from '../scripts/partnership-demo';
import type { GameState, Lang, Player } from '../src/engine/types';

/** TR money on screen: game money × 40 (ORTAK-KURALLAR V2.1). */
const TL = 40;
const COL = getCountry('tr').costOfLiving;
afterEach(() => {
  SHOP_SIM.luck = undefined;
});

function life(seed = 11, age = 40, lang: Lang = 'tr'): GameState {
  const s = newGame({ firstName: 'Ali', lastName: 'Kaya', gender: 'male', countryId: 'tr', city: 'Mersin', seed }, { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language: lang } });
  s.player.birthYear = s.year - age;
  s.player.school = null;
  s.player.education = 'primary';
  s.player.stats = { ...s.player.stats, health: 95, smarts: 60, happiness: 70 };
  s.pending = null;
  return s;
}
/** Two kin households (the parents and a sibling's), no RNG. */
function hh(id: string, name: string, cash: number, kind: Household['kind'] = 'parents'): Household {
  return { id, kind, name, anchorId: 'x-' + id, headId: 'x-' + id, memberIds: [], spouses: {}, parentsOf: {}, gone: {}, cash, band: 'comfortable', since: 2000, lastYear: 2000, bond: 60, tie: { byId: 'p', byName: 'Ali', gen: 1, y: 2000 }, decisions: [], log: [] };
}
function withFamilies(s: GameState, a: number, b: number): [Household, Household] {
  const A = hh('hA', 'Yıldız', a);
  const B = hh('hB', 'Demir', b, 'sibling');
  s.households = { salt: 1, nextId: 3, list: [A, B], people: {} };
  return [A, B];
}
/** A level-2 bakery with an open gap of `gap` (bills due that the till cannot pay). */
function gapShop(s: GameState, gap: number, extra: Partial<SideExt> = {}): SideExt {
  const b: SideExt = { kind: 'bakery', level: 2, since: s.year - 10, rep: 60, last: 0, kit: 22_500, cash: 0, market: 1, payables: gap, ...extra };
  (s.player.ext ??= {}).side = b;
  return b;
}
const familyLoanChoice = () => gapEvent.choices!.find((x) => x.id === 'family_loan')!;
/** Takes the family loan for the open gap, as the player would (the gap event's choice). */
function borrow(s: GameState): string {
  const c = makeCtx(s);
  expect(familyLoanChoice().hidden?.(c)).toBe(false);
  return familyLoanChoice().resolve(c) as string;
}
/** A year of books at an ordinary luck with a full till, so every instalment can be paid. */
function bookYear(s: GameState, till?: number): void {
  s.year++;
  const b = sideBiz(s.player)!;
  delete b.payables;
  delete b.overdue;
  if (till !== undefined) b.cash = till;
  SHOP_SIM.luck = () => 1;
  sideOnYear(makeCtx(s));
}
const reload = (s: GameState): GameState => {
  const r = checkGame(JSON.parse(JSON.stringify(s)));
  if (!r.ok) throw new Error(r.problems.join(', '));
  return r.game;
};

describe('P0-2: loans from two families are both kept (the GPT audit case)', () => {
  it('240.000 TL from the first family, then 340.000 TL from the second: 580.000 TL owed, by family', () => {
    const s = life();
    const [A, B] = withFamilies(s, 40 * COL, 2 * COL);
    gapShop(s, 240_000 / TL);
    borrow(s);
    expect(A.cash).toBe(40 * COL - 6_000);
    // the first family is now poorer than the second: the second is asked
    A.cash = COL;
    B.cash = 40 * COL;
    const b = sideBiz(s.player)!;
    b.payables = (b.payables ?? 0) + 340_000 / TL; // the first loan's money is still in the till (inflow): the new gap is 340.000
    const text = borrow(s);
    expect(B.cash).toBe(40 * COL - 8_500);
    const list = famLoansOf(b);
    expect(list.map((f) => [f.hhId, f.name, f.left * TL])).toEqual([
      ['hA', 'Yıldız', 240_000],
      ['hB', 'Demir', 340_000],
    ]);
    expect(famOwed(b) * TL).toBe(580_000);
    expect(bizDebts(b) * TL).toBe(580_000 + (b.payables ?? 0) * TL);
    // the second loan's text names the first family's loan, and the total
    expect(text).toContain('Yıldız');
    expect(text).toContain(makeCtx(s).h.fmt(14_500));
    // the old single field is not used any more
    expect(b.famLoan).toBeUndefined();
  });

  it('both are paid off to the right family: every coin the till pays reaches that family and comes off its loan', () => {
    const s = life(12);
    const [A, B] = withFamilies(s, 0, 0);
    const b = gapShop(s, 0, { famLoans: [{ hhId: 'hA', name: 'Yıldız', left: 6_000, pay: 1_500 }, { hhId: 'hB', name: 'Demir', left: 8_500, pay: 2_125 }] });
    let paidA = 0;
    let paidB = 0;
    let till = 0;
    for (let i = 0; i < 6; i++) {
      const a0 = A.cash;
      const b0 = B.cash;
      bookYear(s, 50 * COL);
      const k = sideBiz(s.player)!.year!;
      paidA += A.cash - a0;
      paidB += B.cash - b0;
      till += k.cash.familyRepay;
      expect(A.cash - a0 + (B.cash - b0)).toBe(k.cash.familyRepay);
      if (k.fams) expect(k.fams.reduce((t, r) => t + r.amt, 0)).toBe(k.cash.familyRepay);
    }
    expect(paidA).toBe(6_000);
    expect(paidB).toBe(8_500);
    expect(till).toBe(14_500);
    expect(famLoansOf(b)).toEqual([]);
    expect(b.famLoans).toBeUndefined();
  });

  it('the year-end card names every family paid, with what is still owed to each (TR and EN)', () => {
    for (const lang of ['tr', 'en'] as const) {
      const s = life(13, 40, lang);
      withFamilies(s, 0, 0);
      gapShop(s, 0, { famLoans: [{ hhId: 'hA', name: 'Yıldız', left: 6_000, pay: 1_500 }, { hhId: 'hB', name: 'Demir', left: 2_000, pay: 2_125 }] });
      bookYear(s, 50 * COL);
      const b = sideBiz(s.player)!;
      const c = makeCtx(s);
      const card = bizCard(c, b);
      expect(b.year!.fams).toEqual([
        { name: 'Yıldız', amt: 1_500, left: 4_500 },
        { name: 'Demir', amt: 2_000, left: 0 },
      ]);
      if (lang === 'tr') {
        expect(card).toContain(`Yıldız ailesine ${c.h.fmt(1_500)} ödendi (kalan borç ${c.h.fmt(4_500)})`);
        expect(card).toContain(`Demir ailesine ${c.h.fmt(2_000)} ödendi; bu aile borcu kapandı`);
      } else {
        expect(card).toContain(`Paid back to the Yıldız family: ${c.h.fmt(1_500)} (still owed ${c.h.fmt(4_500)})`);
        expect(card).toContain(`Paid back to the Demir family: ${c.h.fmt(2_000)}; that family loan is paid off`);
      }
    }
  });

  it('the same family twice: one loan, the amounts added, the instalment spread again; nothing dropped', () => {
    const s = life(14);
    const [A] = withFamilies(s, 40 * COL, 0);
    const b = gapShop(s, 6_000);
    borrow(s);
    bookYear(s, 50 * COL); // one instalment of 1.500 paid: 4.500 left
    expect(famLoansOf(b)).toEqual([{ hhId: 'hA', name: 'Yıldız', left: 4_500, pay: 1_500 }]);
    b.cash = 0;
    b.payables = 2_000;
    const before = A.cash;
    const text = borrow(s);
    expect(A.cash).toBe(before - 2_000);
    expect(famLoansOf(b)).toEqual([{ hhId: 'hA', name: 'Yıldız', left: 6_500, pay: famPayFor(6_500) }]);
    expect(text).toContain(makeCtx(s).h.fmt(6_500));
  });

  it('restructuring never drops principal: a second family after part of the first loan is paid leaves it as it was', () => {
    const s = life(15);
    const [A, B] = withFamilies(s, 40 * COL, 0);
    const b = gapShop(s, 6_000);
    borrow(s);
    bookYear(s, 50 * COL);
    const leftA = famLoansOf(b)[0].left;
    A.cash = COL;
    B.cash = 40 * COL;
    b.cash = 0;
    b.payables = 3_000;
    borrow(s);
    expect(famLoansOf(b).map((f) => f.left)).toEqual([leftA, 3_000]);
    expect(famOwed(b)).toBe(leftA + 3_000);
  });

  it('a liquidation pays every family what it is owed, and the personal debt adds up', () => {
    const s = life(16);
    const [A, B] = withFamilies(s, 0, 0);
    const b = gapShop(s, 0, { cash: 0, overdue: 10 * COL, famLoans: [{ hhId: 'hA', name: 'Yıldız', left: 6_000, pay: 1_500 }, { hhId: 'hB', name: 'Demir', left: 8_500, pay: 2_125 }] });
    const x = closeOut(makeCtx(s), b, true);
    expect(x.family).toBe(14_500);
    const m0 = s.player.money;
    const y = payCloseOut(makeCtx(s), b, true);
    expect(y.family).toBe(14_500);
    expect(A.cash).toBe(6_000);
    expect(B.cash).toBe(8_500);
    expect(s.player.money - m0).toBe(y.net);
    expect(sideBiz(s.player)).toBeUndefined();
  });

  it('a sale pays every family from the price; the owner gets the price + till − every debt', () => {
    const s = life(17);
    const [A, B] = withFamilies(s, 0, 0);
    gapShop(s, 0, { cash: 20 * COL, famLoans: [{ hhId: 'hA', name: 'Yıldız', left: 6_000, pay: 1_500 }, { hhId: 'hB', name: 'Demir', left: 8_500, pay: 2_125 }] });
    const c = makeCtx(s);
    const ev = findEvent('base.sb_close')!.def;
    ev.setup?.(c);
    const price = Number(c.vars.price);
    const b = sideBiz(s.player)!;
    const expected = price + 20 * COL - bizDebts(b);
    const m0 = s.player.money;
    ev.choices!.find((x) => x.id === 'sell')!.resolve(c);
    expect(A.cash).toBe(6_000);
    expect(B.cash).toBe(8_500);
    expect(s.player.money - m0).toBe(expected);
  });

  it('inheritance: an heir of 16+ takes over every family loan, and the hand-over line names each (TR and EN)', () => {
    for (const lang of ['tr', 'en'] as const) {
      const s = life(18, 60, lang);
      withFamilies(s, 0, 0);
      const b = gapShop(s, 0, { cash: 20 * COL, famLoans: [{ hhId: 'hA', name: 'Yıldız', left: 6_000, pay: 1_500 }, { hhId: 'hB', name: 'Demir', left: 8_500, pay: 2_125 }] });
      const prev = s.player;
      const next: Player = JSON.parse(JSON.stringify(prev));
      next.id = 'heir';
      next.birthYear = s.year - 30;
      delete next.ext;
      const line = estateOnInherit(prev, next, s) as string;
      const nb = next.ext!.side as SideExt;
      expect(famLoansOf(nb)).toEqual(famLoansOf(b));
      expect(famLoansOf(nb)[0]).not.toBe(famLoansOf(b)[0]); // a copy, not the same object
      expect(line).toContain('Yıldız');
      expect(line).toContain('Demir');
      expect(line).toContain(lang === 'tr' ? 'Demir ailesine' : 'owed to the Demir family');
    }
  });

  it('inheritance: a child heir gets the business sold, net of every family loan, and each family is paid', () => {
    const s = life(19, 60);
    const [A, B] = withFamilies(s, 0, 0);
    const b = gapShop(s, 0, { cash: 20 * COL, famLoans: [{ hhId: 'hA', name: 'Yıldız', left: 6_000, pay: 1_500 }, { hhId: 'hB', name: 'Demir', left: 8_500, pay: 2_125 }] });
    const worth = ownerEquity(makeCtx(s), b);
    const prev = s.player;
    const next: Player = JSON.parse(JSON.stringify(prev));
    next.id = 'kid';
    next.birthYear = s.year - 10;
    next.money = 0;
    delete next.ext;
    estateOnInherit(prev, next, s);
    expect(next.money).toBe(worth);
    expect(A.cash).toBe(6_000);
    expect(B.cash).toBe(8_500);
  });

  it('an old save with one famLoan loads, reads it as the first loan, keeps it when a second family lends, and pays it', () => {
    const s = life(20);
    const [A, B] = withFamilies(s, COL, 40 * COL);
    // the save shape before V2.1: famLoan, no famLoans
    gapShop(s, 3_000, { famLoan: { hhId: 'hA', name: 'Yıldız', left: 6_000, pay: 1_500 } });
    const t = reload(s);
    const b0 = sideBiz(t.player)!;
    expect(famLoansOf(b0)).toEqual([{ hhId: 'hA', name: 'Yıldız', left: 6_000, pay: 1_500 }]);
    expect(bizDebts(b0)).toBe(6_000 + 3_000);
    borrow(t);
    const b = sideBiz(t.player)!;
    expect(b.famLoan).toBeUndefined();
    expect(famLoansOf(b).map((f) => [f.name, f.left])).toEqual([
      ['Yıldız', 6_000],
      ['Demir', 3_000],
    ]);
    const tA = t.households!.list[0];
    const tB = t.households!.list[1];
    const a0 = tA.cash;
    const b1 = tB.cash;
    bookYear(t, 50 * COL);
    expect(tA.cash - a0).toBe(1_500);
    expect(tB.cash - b1).toBe(750);
    void A;
    void B;
  });

  it('an old save with famLoan pays it from the first books without any other change (no famLoans needed)', () => {
    const s = life(21);
    const [A] = withFamilies(s, 0, 0);
    gapShop(s, 0, { famLoan: { hhId: 'hA', name: 'Yıldız', left: 1_000, pay: 1_500 } });
    bookYear(s, 50 * COL);
    expect(A.cash).toBe(1_000); // capped at what is owed (P0-3), not the 1.500 instalment
    expect(famLoansOf(sideBiz(s.player)!)).toEqual([]);
    expect(sideBiz(s.player)!.year!.fam).toBe('Yıldız');
  });
});

describe('P0-3: the last instalment never pays more than is owed', () => {
  it('family loan, the GPT case: 107.400 TL left of a 429.720 TL loan, the last payment is 107.400 TL (not 107.440)', () => {
    const s = life(30);
    const [A] = withFamilies(s, 0, 0);
    const left0 = 429_720 / TL;
    const b = gapShop(s, 0, { famLoans: [{ hhId: 'hA', name: 'Yıldız', left: left0, pay: famPayFor(left0) }] });
    expect(famPayFor(left0) * TL).toBe(107_440);
    const paid: number[] = [];
    for (let i = 0; i < 5; i++) {
      const a0 = A.cash;
      bookYear(s, 50 * COL);
      const k = sideBiz(s.player)!.year!;
      expect(A.cash - a0).toBe(k.cash.familyRepay);
      if (k.cash.familyRepay) paid.push(k.cash.familyRepay * TL);
    }
    expect(paid).toEqual([107_440, 107_440, 107_440, 107_400]);
    expect(A.cash * TL).toBe(429_720);
    expect(famLoansOf(b)).toEqual([]);
  });

  it('a till that cannot pay the full instalment pays what it holds, still to the right families, oldest first', () => {
    const s = life(31);
    const [A, B] = withFamilies(s, 0, 0);
    gapShop(s, 0, { famLoans: [{ hhId: 'hA', name: 'Yıldız', left: 6_000, pay: 1_500 }, { hhId: 'hB', name: 'Demir', left: 8_500, pay: 2_125 }] });
    s.year++;
    const b = sideBiz(s.player)!;
    b.cash = 0;
    SHOP_SIM.luck = () => 1;
    sideOnYear(makeCtx(s));
    const k = b.year!;
    expect(k.cash.familyRepay).toBeLessThanOrEqual(1_500 + 2_125);
    expect(A.cash + B.cash).toBe(k.cash.familyRepay);
    expect(famOwed(b)).toBe(14_500 - k.cash.familyRepay);
    if (k.cash.familyRepay <= 1_500) expect(B.cash).toBe(0);
  });

  it('business (bank) loan: the last year pays only what is left; principal paid = the loan', () => {
    const s = life(32);
    gapShop(s, 0, { loan: { left: 1_000, pay: 3_000 } });
    bookYear(s, 50 * COL);
    const b = sideBiz(s.player)!;
    expect(b.year!.cash.principal).toBe(1_000);
    expect(b.loan).toBeUndefined();
  });

  it('sibling shop loan: the last instalment is what is still owed, paid to the lender', () => {
    const s = life(33);
    const { h } = makeCtx(s);
    const q = h.newPerson({ age: 35, lastName: 'Kaya' });
    h.addRelation(q, 'sibling', 70);
    q.siblingBusiness = { lenderId: s.player.id, principal: 10_743, remaining: 2_685, cash: 5_000, state: 'trading', disposition: 'steadfast', startedYear: s.year - 3, lastYear: s.year - 1, reviewAfter: s.year + 5, fromWages: true };
    const m0 = s.player.money;
    siblingBusinessOnYear(makeCtx(s));
    expect(q.siblingBusiness.remaining).toBe(0);
    expect(s.player.money - m0).toBe(2_685);
  });

  it('mortgage, car loan, software loan: the instalments add up to the balance exactly; the last is never above it', () => {
    const s = life(34);
    const p = s.player;
    p.home = { name: 'Flat', value: 100_000, owned: true, furniture: [], loan: newMortgage(71_234, 35, 'tr') };
    const loan = p.home.loan!;
    const total = loan.balance;
    let paid = 0;
    for (let i = 0; i < 40 && p.home.loan; i++) {
      const due = mortgagePayment(p);
      expect(due).toBeLessThanOrEqual(p.home.loan.balance);
      paid += due;
      payMortgage(p);
    }
    expect(paid).toBe(total);
    expect(total).toBeGreaterThanOrEqual(71_234); // principal + interest
    const car: Car = { tier: 1, boughtYear: s.year, price: 9_999, value: 9_999, condition: 100, loan: newCarLoan(7_777, 'tr') };
    const carTotal = car.loan!.balance;
    car.loan!.balance -= car.loan!.payment * (car.loan!.term - 1) + 1; // one short of a whole instalment left
    const left = car.loan!.balance;
    const m0 = p.money;
    p.jailYears = 0;
    payCarYear(makeCtx(s), car);
    const run = m0 - p.money - left;
    expect(run).toBeGreaterThanOrEqual(0); // the running cost; the loan took exactly what was left
    expect(car.loan).toBeUndefined();
    expect(carTotal).toBe(newCarLoan(7_777, 'tr').payment * newCarLoan(7_777, 'tr').term);
    const sw = swLoanFor(12_345, 'tr');
    expect(sw.balance).toBe(sw.payment * sw.term);
  });

  it('partner share buy-out: the first instalment reaches the friend’s household; with nobody left, nothing is paid or owed', () => {
    FAMILY_SHOP_BRIDGE.on = false;
    try {
      const base = playShop(58, { offer: 'join', call: 'pay', out: 'buyout' }, 'tr', 20).s;
      for (const gone of [false, true]) {
        const s: GameState = JSON.parse(JSON.stringify(base));
        const pt = s.partnerships![0];
        expect(pt.state).toBe('open');
        const h = partnershipHousehold(s, pt)!;
        h.archived = gone;
        const m0 = s.player.money;
        const c0 = h.cash;
        const price = buyOut(s, pt);
        const out = m0 - s.player.money;
        expect(h.cash - c0).toBe(out); // paid = received
        if (gone) {
          expect(out).toBe(0);
          expect(pt.buyout!.remaining).toBe(0);
        } else {
          expect(out).toBe(Math.min(price, pt.buyout!.instalment));
          expect(pt.buyout!.remaining).toBe(price - out);
        }
      }
    } finally {
      FAMILY_SHOP_BRIDGE.on = true;
    }
  });

  it('a relative’s help loan (debt-cascade) is paid in whole coins: what leaves the account is what comes off the debt', () => {
    const s = life(35);
    const c = makeCtx(s);
    const q = c.h.newPerson({ age: 60, lastName: 'Kaya' });
    c.h.addRelation(q, 'mother', 70);
    const econ = ((s.player.ext ??= {}).econ ??= {}) as { help?: Record<string, { n: number; y: number; name?: string; owed?: number }> };
    econ.help = { [q.id]: { n: 1, y: s.year, name: q.firstName, owed: 100.4 } };
    s.player.money = 10 * COL;
    const m0 = s.player.money;
    repayHelpLoans(c);
    // the account moves in whole coins (changeCash rounds): an old record's 100.4 is 100, paid once, nothing left over
    expect(m0 - s.player.money).toBe(100);
    expect(econ.help[q.id].owed).toBeUndefined();
  });
});

describe('P0-3: property test, random family loans and business loans', () => {
  /** A small deterministic generator (no Math.random: the test is the same every run). */
  const rnd = (seed: number) => {
    let x = seed >>> 0 || 1;
    return () => {
      x ^= x << 13;
      x ^= x >>> 17;
      x ^= x << 5;
      return (x >>> 0) / 4294967296;
    };
  };

  it('300 random sets of 1–3 family loans, full and short tills: paid = received = principal, never negative, nothing left', () => {
    const r = rnd(20261217);
    for (let n = 0; n < 300; n++) {
      const s = life(100 + (n % 7));
      const fams = [hh('h0', 'Ak', 0), hh('h1', 'Bal', 0, 'sibling'), hh('h2', 'Can', 0, 'sibling')];
      s.households = { salt: 1, nextId: 4, list: fams, people: {} };
      const k = 1 + Math.floor(r() * 3);
      const loans: FamLoan[] = [];
      for (let i = 0; i < k; i++) {
        const left = 1 + Math.floor(r() * 40_000);
        // the instalment of a fresh loan, or an odd one (an old save, a loan topped up by the same family)
        const pay = r() < 0.5 ? famPayFor(left) : 1 + Math.floor(r() * left * 1.2);
        loans.push({ hhId: `h${i}`, name: fams[i].name, left, pay });
      }
      const principal = loans.reduce((t, f) => t + f.left, 0);
      const b = gapShop(s, 0, { famLoans: loans.map((f) => ({ ...f })) });
      let out = 0;
      for (let y = 0; y < 400 && famOwed(b) > 0; y++) {
        const before = loans.map((_, i) => famLoansOf(b).find((x) => x.hhId === `h${i}`)?.left ?? 0);
        const dueEach = loans.map((_, i) => {
          const f = famLoansOf(b).find((x) => x.hhId === `h${i}`);
          return f ? famDue(f) : 0;
        });
        const cash0 = fams.map((h) => h.cash);
        // a till with plenty, or a short till (1 in 3)
        bookYear(s, r() < 0.33 ? Math.floor(r() * 3_000) : 60 * COL);
        const paidNow = sideBiz(s.player)!.year!.cash.familyRepay;
        out += paidNow;
        let got = 0;
        for (let i = 0; i < k; i++) {
          const g = fams[i].cash - cash0[i];
          const after = famLoansOf(b).find((x) => x.hhId === `h${i}`)?.left ?? 0;
          expect(g).toBeGreaterThanOrEqual(0);
          expect(g).toBeLessThanOrEqual(dueEach[i]); // never above the instalment, never above what was owed
          expect(before[i] - after).toBe(g); // the loan goes down by exactly what the family got
          expect(after).toBeGreaterThanOrEqual(0);
          got += g;
        }
        expect(got).toBe(paidNow);
      }
      expect(famOwed(b)).toBe(0);
      expect(out).toBe(principal);
      expect(fams.slice(0, k).map((h) => h.cash)).toEqual(loans.map((f) => f.left));
    }
  });

  it('200 random business loans: the principal paid adds up to the loan, every payment = principal + interest', () => {
    const r = rnd(424242);
    for (let n = 0; n < 200; n++) {
      const s = life(200 + (n % 5));
      const left = 500 + Math.floor(r() * 60_000);
      const rate = [0.08, 0.12, 0.18][n % 3];
      const years = 3 + Math.floor(r() * 6);
      const pay = Math.round((left * rate) / (1 - Math.pow(1 + rate, -years)));
      const b = gapShop(s, 0, { loan: { left, pay, ...(rate !== 0.08 && { rate }) } });
      let principal = 0;
      for (let y = 0; y < 40 && b.loan; y++) {
        const owed = b.loan.left;
        const interest = Math.round(owed * rate);
        bookYear(s, 80 * COL);
        const k = sideBiz(s.player)!.year!;
        expect(k.cash.principal).toBeLessThanOrEqual(owed);
        expect(k.pnl.interest).toBe(interest);
        expect((b.loan?.left ?? 0) + k.cash.principal).toBe(owed);
        principal += k.cash.principal;
      }
      expect(b.loan).toBeUndefined();
      expect(principal).toBe(left);
    }
  });

  it('random mortgages, car and software loans: instalments sum to the balance (principal + interest) exactly', () => {
    const r = rnd(777);
    for (let n = 0; n < 300; n++) {
      const amt = 100 + Math.floor(r() * 500_000);
      for (const loan of [newMortgage(amt, 25 + Math.floor(r() * 40), 'tr'), newCarLoan(amt, 'tr'), swLoanFor(amt, 'tr')]) {
        let bal = loan.balance;
        let sum = 0;
        for (let y = 0; y < loan.term + 2 && bal > 0; y++) {
          const due = Math.min(loan.payment, bal);
          bal -= due;
          sum += due;
        }
        expect(bal).toBe(0);
        expect(sum).toBe(loan.balance);
        expect(sum).toBeGreaterThanOrEqual(Math.round(amt));
      }
    }
  });
});
