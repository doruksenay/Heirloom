import { describe, expect, it } from 'vitest';
import { choose, continueAsChild, estateSettlement, newGame, openEvent, passTorch } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { findActivity, findEvent, packNetWorth } from '../src/content/registry';
import { getCountry } from '../src/engine/world';
import { newMortgage, usableOutside } from '../src/engine/economy';
import { startCashYear } from '../src/engine/cash-ledger';
import { econOf, reachStage } from '../src/engine/econ-status';
import { houseState } from '../src/engine/home';
import { bankruptcySale, debtNudge, fileBankruptcy } from '../src/content/base/debt-cascade';
import { STARTUP, softwareAfterInherit, softwareLate } from '../src/content/base/software';
import { FEE_USD, swOf, type SwStartup } from '../src/content/base/software-state';
import { buy, holdingCount, owns, priceOf, propOf, type HoldingId } from '../src/content/property/holdings';
import { propertyPack } from '../src/content/property';
import { bossState, companyOf, worthOf, type Company } from '../src/content/shared/boss-state';
import type { Ctx } from '../src/content/types';
import type { GameState, Lang } from '../src/engine/types';

// Playtest round 8: big money paths (T3-01..T3-10, T1-01, T1-02, T1-05) and the share tip (S1-05).

const COL = getCountry('tr').costOfLiving;
const WF = getCountry('tr').wageFactor;
const life = (age = 45, lang: Lang = 'tr', seed = 21): GameState => {
  const s = newGame(
    { firstName: 'Ada', lastName: 'Kaya', gender: 'female', countryId: 'tr', city: 'Mersin', seed },
    { entitlements: ['pack.property', 'pack.fame', 'pack.boss', 'pack.lineage'], settings: { themeId: 'evening', adultContent: false, sound: false, language: lang } },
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
  return s;
};
const def = (id: string) => findEvent(id)!.def;
const choice = (s: GameState, id: string) => s.pending!.choices.find((x) => x.id === id)!;
const last = (s: GameState) => s.player.log[s.player.log.length - 1].text;
const fmt = (s: GameState, n: number) => makeCtx(s).h.fmt(n);
/** Gives a holding without moving the player's money. */
const hold = (s: GameState, id: HoldingId, loan = false) => {
  s.player.money += 100 * COL;
  const before = s.player.money;
  buy(makeCtx(s), id);
  s.player.money += before - s.player.money - 100 * COL;
  if (loan) propOf(s.player).loan = newMortgage(priceOf(s.player, id) * 0.7, 45, 'tr');
};
const firm = (s: GameState, over: Partial<Company> = {}): Company =>
  (bossState(s.player).company = {
    name: 'Rize Altını', industry: 'tea', founded: s.year - 10, founderName: 'Ada', revenue: 100_000, cash: 20_000, employees: 2, hype: 10, ownership: 1,
    stage: 'startup', valuation: 80_000, lastProfit: 5000, gen: 1, guarantee: 1000, ...over,
  });
/** Two insolvent years after the bank's letter. */
const insolvent = (s: GameState) => {
  reachStage(s.player, 3, s.year - 1);
  econOf(s.player).insolvent = 2;
  return s;
};

describe('T3-08: bankruptcy counts what the packs hold', () => {
  it('no bankruptcy card while a sale would pay the debt; the sell card offers it', () => {
    for (const give of [(s: GameState) => hold(s, 'flat2'), (s: GameState) => void firm(s, { valuation: 200_000 })]) {
      const s = insolvent(life());
      s.player.money = -Math.round(2 * COL);
      expect(debtNudge(makeCtx(s), false)).toBe('base.debt_bankrupt'); // nothing held: as before
      give(s);
      expect(bankruptcySale(makeCtx(s))).toBeGreaterThan(2 * COL);
      expect(debtNudge(makeCtx(s), false)).toBe('base.debt_sell');
      openEvent(s, def('base.debt_sell'));
      const before = s.player.money;
      const button = choice(s, 'hold0').label;
      choose(s, 'hold0');
      expect(button).toContain(fmt(s, s.player.money - before));
      expect(s.player.money).toBeGreaterThan(0);
      expect(holdingCount(s.player)).toBe(0);
      expect(companyOf(s.player)).toBeNull();
    }
  });

  it('holdings that do not cover it: the card says so, everything is sold and only the rest is written off', () => {
    const s = insolvent(life());
    hold(s, 'flat', true);
    hold(s, 'land');
    hold(s, 'stocks');
    firm(s, { valuation: 5000, cash: 1000, ownership: 0.5 });
    const debt = 20 * COL;
    s.player.money = -debt;
    const sale = bankruptcySale(makeCtx(s));
    expect(sale).toBeGreaterThan(COL);
    expect(debtNudge(makeCtx(s), false)).toBe('base.debt_bankrupt');
    openEvent(s, def('base.debt_bankrupt'));
    expect(s.pending!.body).not.toContain('satacak bir şey kalmadı');
    expect(s.pending!.body).toContain(fmt(s, sale));
    const { sold, written } = fileBankruptcy(makeCtx(s));
    expect(sold).toBe(sale);
    expect(written).toBe(debt - sale);
    expect(s.player.money).toBe(0);
    expect(holdingCount(s.player)).toBe(0);
    expect(propOf(s.player).loan).toBeUndefined();
    expect(companyOf(s.player)).toBeNull();
    expect(packNetWorth(s)).toBe(0);
  });

  it('a loan over two let flats is counted once', () => {
    const s = life();
    hold(s, 'flat');
    hold(s, 'flat2');
    propOf(s.player).loan = newMortgage(priceOf(s.player, 'flat') * 0.5, 45, 'tr');
    const { list, total } = propertyPack.forSale!(makeCtx(s));
    s.player.money = -100 * COL;
    let got = 0;
    for (const _ of list) got += propertyPack.forSale!(makeCtx(s)).list[0].sell(makeCtx(s));
    expect(got).toBe(total);
    expect(s.player.money).toBe(-100 * COL + got);
    expect(holdingCount(s.player)).toBe(0); // sold for good, not filled in again from the flags
  });

  it('a card opened before this fix, with enough to sell: the debt is paid, no bankruptcy on the record', () => {
    const s = insolvent(life());
    hold(s, 'stocks');
    hold(s, 'flat2');
    s.player.money = -COL;
    openEvent(s, def('base.debt_bankrupt'));
    expect(s.pending!.body).toContain('İflasa gerek yok');
    choose(s, 'file');
    expect(s.player.money).toBeGreaterThanOrEqual(0);
    expect(s.player.flags.credit_blocked).toBeUndefined();
    expect(econOf(s.player).bankrupt ?? 0).toBe(0);
  });
});

describe('T3-02: the heir of a company gets what the card promised', () => {
  for (const ownership of [0.4, 0.8, 1])
    for (const [name, cash] of [['a full till', 900_000], ['a till that cannot pay the tax', 3000], ['a till in the red', -40_000]] as const)
      it(`${ownership * 100}%, ${name}`, () => {
        const s = life(65);
        const c = makeCtx(s);
        const kid = c.h.newPerson({ age: 20, lastName: 'Kaya' });
        c.h.addRelation(kid, 'child', 80);
        s.player.money = 1000;
        const comp = firm(s, { ownership, cash, valuation: 1_500_000, guarantee: 0 });
        const others = worthOf(comp) * (1 - ownership);
        const card = estateSettlement(s, kid.id)!;
        expect(card.packTax).toBeGreaterThan(0);
        expect(passTorch(s, kid.id)).toBe(true);
        continueAsChild(s, kid.id);
        expect(s.player.inheritance!.actual).toBe(card.netWorth);
        const after = companyOf(s.player)!;
        // the others lose nothing: their part of the company plus what the till paid them
        const paidOut = worthOf(comp) - worthOf(after);
        if (after.ownership === ownership) expect(worthOf(after) * (1 - ownership) + paidOut * (1 - ownership)).toBeCloseTo(others, 0);
        else expect(after.ownership).toBeLessThan(ownership);
      });
});

describe('T1-01, T1-02: an inherited software business', () => {
  const biz = (s: GameState, over: Partial<SwStartup> = {}) =>
    (swOf(s.player).startup = { uid: 'u1', idea: 0, name: 4, founded: s.year - 6, mode: 'side', customers: 0, cash: 4000, debt: 10, next: s.year, peak: 10, family: ['Ada'], heirAsked: false, ...over });
  it('is asked about at 18, not at 16; shares still at 16', () => {
    const s = life(16);
    biz(s);
    expect(softwareAfterInherit(s)).toBeNull();
    expect(softwareLate(makeCtx(s))).toBeNull();
    s.player.birthYear -= 2;
    expect(softwareAfterInherit(s)).toBe('base.sw_heir');
    openEvent(s, def('base.sw_heir'));
    expect(choice(s, 'run').disabled).toBeFalsy();
    const t = life(16);
    biz(t);
    swOf(t.player).stake = { firm: 0, grant: 5000, mult: 1, since: t.year - 6, inherited: true, family: ['Ada'] };
    expect(softwareLate(makeCtx(t))).toBe('base.sw_heir');
    openEvent(t, def('base.sw_heir'));
    expect(t.pending!.vars!.kind).toBe('stake');
  });
  it('without a loan, selling never brings less than closing', () => {
    for (const customers of [0, 1, 12]) {
      const got = ['sell_biz', 'close_biz'].map((id) => {
        const s = life(30);
        biz(s, { customers });
        openEvent(s, def('base.sw_heir'));
        choose(s, id);
        return s.player.money;
      });
      expect(got[1]).toBe(4000);
      expect(got[0]).toBe(4000 + Math.round(customers * FEE_USD * WF * 2.5 * 0.7));
    }
  });
  it('the founder’s own offer pays the till in full too', () => {
    for (let y = 0; y < 6; y++) {
      const s = life(40);
      s.year += y;
      biz(s, { customers: 15, cash: 500_000, family: undefined, heirAsked: undefined });
      openEvent(s, def(STARTUP));
      const x = Number(s.pending!.vars!.offer) - 500_000;
      const business = 15 * FEE_USD * WF * 2.5;
      expect(x / business).toBeGreaterThan(0.84);
      expect(x / business).toBeLessThan(1.36);
    }
  });
});

describe('T3-01, T3-10: founding a company', () => {
  const cost = Math.round(6000 * WF);
  it('the button and the log name the savings and the loan', () => {
    for (const lang of ['tr', 'en'] as const) {
      const s = life(24, lang);
      const own = Math.round(cost * 0.6);
      s.player.money = own;
      openEvent(s, def('boss.found'));
      const label = choice(s, 'tea').label;
      for (const n of [own, cost - own]) expect(label).toContain(fmt(s, n));
      choose(s, 'tea');
      expect(s.player.money).toBe(own - cost);
      const line = s.player.log.find((l) => l.text.includes(fmt(s, cost - own)))!.text;
      expect(line).toContain(fmt(s, own));
      expect(line).not.toContain(fmt(s, cost));
    }
  });
  it('a bankruptcy on the record: only from savings, and the reason is written', () => {
    const s = life(30);
    s.player.flags.credit_blocked = s.year;
    s.player.money = cost;
    openEvent(s, def('boss.found'));
    expect(choice(s, 'tea').disabled).toBeFalsy();
    expect(choice(s, 'food').disabled).toBe(true);
    expect(choice(s, 'food').badge).toContain('İflas kaydın');
    choose(s, 'tea');
    expect(s.player.money).toBe(0);
    expect(last(s)).not.toContain('Banka şirkete bir kredi');
    const broke = life(30);
    broke.player.flags.credit_blocked = broke.year;
    const a = findActivity(broke.enabledPacks, 'boss_found')!;
    expect(a.available!(makeCtx(broke))).toBe(false);
    expect(a.lockReason!(makeCtx(broke))).toContain('İflas kaydın');
  });
});

describe('cards that touch the account say so', () => {
  it('T3-03: the dividend card never adds money; reinvesting moves it into the fund', () => {
    const run = (id: string) => {
      const s = life(50);
      hold(s, 'stocks');
      s.player.money = 50_000;
      const fund = propOf(s.player).v.stocks!;
      openEvent(s, def('prop.dividend'));
      choose(s, id);
      return [s.player.money - 50_000, propOf(s.player).v.stocks! - fund, Math.round(fund * 0.04)];
    };
    const [m, f, d] = run('reinvest');
    expect([m, f]).toEqual([-d, d]);
    expect(run('treat')[0]).toBeLessThan(0);
    expect(run('leave').slice(0, 2)).toEqual([0, 0]);
  });
  it('T3-05: a refinance call needs a loan', () => {
    const when = def('prop.refinance').when!;
    const s = life(50);
    s.player.home.owned = true;
    s.player.home.value = 100_000;
    hold(s, 'flat');
    expect(when(makeCtx(s))).toBe(false);
    s.player.home.loan = newMortgage(50_000, 50, 'tr');
    expect(when(makeCtx(s))).toBe(true);
    delete s.player.home.loan;
    propOf(s.player).loan = newMortgage(5000, 50, 'tr');
    expect(when(makeCtx(s))).toBe(true);
  });
  it('T3-07: time off names its price and is closed without the money', () => {
    const s = life(40);
    firm(s);
    const a = findActivity(s.enabledPacks, 'boss_vacation')!;
    const c = makeCtx(s);
    expect((a.description as (c: Ctx) => string)(c)).toContain(fmt(s, Math.round(1200 * WF)));
    expect(a.available!(c)).toBe(false);
    openEvent(s, def('boss.burnout'));
    expect(choice(s, 'vacation').disabled).toBe(true);
    expect(choice(s, 'vacation').label).toContain(fmt(s, Math.round(1500 * WF)));
    s.pending = null;
    s.player.money = Math.round(1500 * WF);
    expect(a.available!(makeCtx(s))).toBe(true);
    openEvent(s, def('boss.burnout'));
    choose(s, 'vacation');
    expect(s.player.money).toBe(0);
  });
  it('T3-06: a mansion is a home sale and a purchase, not work income', () => {
    const s = life(40);
    s.player.money = Math.round(900_000 * WF);
    s.player.home = { name: 'Ev', value: 60_000, owned: true, furniture: [], loan: newMortgage(20_000, 40, 'tr') };
    startCashYear(s);
    const c = makeCtx(s);
    const work = usableOutside(s.player, s.year).work;
    const before = s.player.money;
    openEvent(s, def('fame.mansion'));
    const price = Number(s.pending!.vars!.price);
    choose(s, 'buy');
    const year = s.player.cashLedger!.find((x) => x.year === s.year)!;
    expect(year.debits.assetPurchase).toBe(-price);
    expect(before - s.player.money).toBe(price - year.credits.assetSale!);
    expect(year.debits.creative).toBeUndefined();
    expect(usableOutside(c.p, s.year).work).toBe(work);
  });
  it('T3-04, T1-05: gifts, scholarships and fund sales carry the amount that moves', () => {
    for (const [ev, ids] of [
      ['prop.give_while_alive', ['give', 'some']], ['lin.donate', ['give', 'anon']], ['lin.scholarship', ['fund', 'small']], ['prop.crash', ['sell']], ['prop.boom', ['trim']],
    ] as const)
      for (const id of ids)
        for (const lang of ['tr', 'en'] as const) {
          const s = life(62, lang);
          hold(s, 'stocks');
          s.player.money = 500_000;
          openEvent(s, def(ev));
          const label = choice(s, id).label;
          choose(s, id);
          expect(label, `${ev} ${id}`).toContain(fmt(s, Math.abs(s.player.money - 500_000)));
        }
  });
  it('T3-09: only let property brings rent to the heir', () => {
    for (const [id, rent] of [['land', false], ['stocks', false], ['parking', true], ['flat', true]] as const)
      for (const lang of ['tr', 'en'] as const) {
        const s = life(65, lang);
        hold(s, id);
        const next = life(30, lang).player;
        next.money = 10 * COL;
        const line = propertyPack.onInherit!(s.player, next, s) as string;
        expect(owns(next, id)).toBe(true);
        expect(/kira|rent/i.test(line)).toBe(rent);
      }
  });
});

describe('S1-05: the share tip', () => {
  const invest = def('base.stock_tip').choices!.find((x) => x.id === 'invest')!;
  const bet = (next: () => number) => {
    let got = 0;
    let calls = 0;
    const c = {
      vars: { amt: 1000 }, lang: 'en', t: (en: string) => en, rng: { next: () => (calls++, next()) },
      h: { money: (n: number) => void (got += n), stat: () => undefined, fmt: String },
    } as unknown as Ctx;
    invest.resolve(c);
    expect(calls).toBe(1);
    return got / 1000;
  };
  it('is worth nothing on average, and still loses and wins big', () => {
    const N = 10_000;
    let sum = 0;
    const seen = new Set<number>();
    for (let i = 0; i < N; i++) {
      const x = bet(() => (i + 0.5) / N);
      sum += x;
      seen.add(x);
    }
    expect(Math.abs(sum / N)).toBeLessThan(0.05);
    expect([...seen].sort((a, b) => a - b)).toEqual([-1, 0.4, 3]);
  });
  it('holds over 20,000 seeds of the game’s own dice', () => {
    const s = life(40);
    let sum = 0;
    for (let seed = 1; seed <= 20_000; seed++) {
      s.rng = seed * 7919;
      const c = makeCtx(s);
      sum += bet(() => c.rng.next());
    }
    expect(Math.abs(sum / 20_000)).toBeLessThan(0.05);
  });
});
