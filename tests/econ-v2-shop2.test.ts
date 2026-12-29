import { describe, expect, it } from 'vitest';
import { ageUp, choose, doActivity, newGame } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { getCountry } from '../src/engine/world';
import { BIZ_KINDS, cashBalances, cashYear, yearPnl } from '../src/engine/business';
import { INCOME_GROUPS, OWNER_JOBS, OWNER_TITLE_SALARIED, incomeGroup } from '../src/engine/income-groups';
import { BASE_JOBS, titleFor } from '../src/engine/careers';
import { cashStatements, type CashCategory } from '../src/engine/cash-ledger';
import { findEvent } from '../src/content/registry';
import { businessWorth } from '../src/content/base/estate';
import { bizCard, bizDebts, closeOut, famOwed, LUCK, luckOf, SHOP_SIM, ownerEquity, sideBiz, sideOnYear, tillOf, type SideExt } from '../src/content/base/side-business';
import { forkCost, gapEvent, helperHousehold, manageEvent, migrateCareerShop, ownerFork, shopChoice } from '../src/content/base/shop-owner';
import { checkGame } from '../src/platform/save-guard';
import type { GameState, Lang } from '../src/engine/types';

// Economy V2 · shopkeeping round 2 (Doruk 2026-12-15, "Esnaflık, değişken gelir ve işletme riski"): the brief's
// "Otomatik doğrulama" checkboxes that are this branch's. TR money: game money × 40 (currency rate), col ₺300.000.

const TL = 40;
const tl = (n: number) => Math.round(n * TL);
const COL = getCountry('tr').costOfLiving;

function life(seed = 11, age = 38, lang: Lang = 'tr'): GameState {
  const s = newGame({ firstName: 'Ali', lastName: 'Kaya', gender: 'male', countryId: 'tr', city: 'Mersin', seed }, { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language: lang } });
  s.player.birthYear = s.year - age;
  s.player.school = null;
  s.player.education = 'primary';
  s.player.stats = { ...s.player.stats, health: 95, smarts: 60, happiness: 70 };
  s.pending = null;
  return s;
}
function baker(seed = 11, level = 3, money = 50_000): GameState {
  const s = life(seed);
  makeCtx(s).h.setJob('baker');
  s.player.jobLevel = level;
  s.player.jobYears = 8;
  (s.player.ext as Record<string, unknown>).levelYear = s.year - 4;
  s.player.money = money;
  return s;
}
/** A tiny bakery (the table's shop) at rep 50, market 1, opened this year: demand = the year's luck. */
function tableShop(s: GameState, cash: number): SideExt {
  const b: SideExt = { kind: 'bakery', level: 2, since: s.year, rep: 50, last: 0, kit: 22_500, cash, market: 1 };
  (s.player.ext ??= {}).side = b;
  return b;
}
/** Forces the next yearly luck (the SHOP_SIM switch, one shot); the draw itself is 0.5, so the market does not step. */
function forceLuck(s: GameState, luck: number): ReturnType<typeof makeCtx> {
  const c = makeCtx(s);
  (c.rng as { next: () => number }).next = () => 0.5;
  SHOP_SIM.luck = () => {
    SHOP_SIM.luck = undefined;
    return luck;
  };
  return c;
}
const settle = (s: GameState, prefer: Record<string, string> = {}) => {
  for (let i = 0; i < 20 && s.pending; i++) {
    const ch = s.pending.choices.filter((x) => !x.disabled);
    const want = prefer[s.pending.eventId];
    choose(s, (ch.find((x) => x.id === want) ?? ch.find((x) => ['wait', 'stay', 'keep', 'no', 'pass'].includes(x.id)) ?? ch[0]).id);
  }
};
const reload = (s: GameState): GameState => {
  const r = checkGame(JSON.parse(JSON.stringify(s)));
  if (!r.ok) throw new Error(r.problems.join(', '));
  return r.game;
};
const ledger = (s: GameState, key: CashCategory) => cashStatements(s)[0].rows.filter((r) => r.key === key).reduce((t, r) => t + r.amount, 0);

describe('§3 the bakery, end to end (Doruk’s table, exact)', () => {
  const tier = BIZ_KINDS.bakery.tiers[2];
  const at = (demand: number) => yearPnl({ tier, col: COL, demand, capacity: 9, hours: 1, taxRate: 0 });

  it('bad −540.000, ordinary +200.000, good +980.000 TL, line by line', () => {
    const rows = [at(0.5), at(1), at(1.5)].map((k) => [k.revenue, k.materials, k.rent, k.staff, k.energy, k.other, k.operating].map(tl));
    expect(rows).toEqual([
      [1_200_000, 600_000, 360_000, 480_000, 180_000, 120_000, -540_000],
      [2_400_000, 960_000, 360_000, 480_000, 240_000, 160_000, 200_000],
      [3_600_000, 1_260_000, 360_000, 480_000, 300_000, 220_000, 980_000],
    ]);
    // revenue = units × realised price: 200.000 loaves at ₺12 in an ordinary year
    const k = at(1);
    expect(k.units).toBe(200_000);
    expect(tl(k.price)).toBeCloseTo(12, 6);
  });

  it('opening till ₺600.000 carries a bad year and goes on with ₺60.000; ₺200.000 shows a ₺340.000 gap, never covered silently', () => {
    const bad = at(0.5);
    const rich = cashYear({ opening: 600_000 / TL, pnl: bad, reserve: COL });
    expect(tl(rich.closing)).toBe(60_000);
    expect(rich.gap).toBe(0);
    expect(rich.toOwner + rich.wage).toBe(0);
    const poor = cashYear({ opening: 200_000 / TL, pnl: bad, reserve: COL });
    expect(tl(poor.gap)).toBe(340_000);
    expect(poor.closing).toBe(0);
    expect(poor.toOwner + poor.wage).toBe(0);
    expect(cashBalances(rich) && cashBalances(poor)).toBe(true);
  });

  it('the same, through the game: a bad year without an event card, the till, the gap with a due date and the choices', () => {
    const s = life();
    const before = s.player.money;
    const b = tableShop(s, 600_000 / TL);
    sideOnYear(forceLuck(s, 0.5));
    expect(tl(b.year!.pnl.operating)).toBe(-540_000);
    expect(tl(b.cash!)).toBe(60_000);
    expect(b.payables).toBeUndefined();
    expect(s.player.money).toBe(before); // nothing from the family account

    const t = life(12);
    const m0 = t.player.money;
    const p = tableShop(t, 200_000 / TL);
    sideOnYear(forceLuck(t, 0.5));
    expect(tl(p.payables!)).toBe(340_000);
    expect(p.cash).toBe(0);
    expect(t.player.money).toBe(m0);
    expect(p.year!.state).toBe('gap');
    // the choices, with their cost on the button; a good year then a bad one, same shop, no event card
    const c = makeCtx(t);
    expect(gapEvent.when!(c)).toBe(true);
    const labels = gapEvent.choices!.filter((x) => !x.hidden?.(c)).map((x) => (typeof x.label === 'function' ? x.label(c) : x.label));
    expect(labels.join(' | ')).toMatch(/340\.000/);
    expect(gapEvent.choices!.map((x) => x.id)).toEqual(expect.arrayContaining(['savings', 'defer', 'loan', 'family_loan', 'family_gift', 'partner', 'close', 'wait']));

    const u = life(13);
    const g = tableShop(u, 600_000 / TL);
    sideOnYear(forceLuck(u, 1.5));
    expect(g.last).toBeGreaterThan(0);
    u.year++;
    sideOnYear(forceLuck(u, 0.5));
    expect(g.last).toBeLessThan(0);
  });

  it('zero sales: the fixed costs go on (rent, staff, base energy and other: ₺1.060.000)', () => {
    const k = at(0);
    expect(tl(k.revenue)).toBe(0);
    expect(tl(k.operating)).toBe(-1_060_000);
  });
});

describe('§3 the six small businesses on the same books', () => {
  const six = ['stall', 'crafts', 'tutor', 'bakery', 'repair', 'plants'] as const;
  it('every one can lose income: a bad year sells less, no sales is a loss, the shop sizes lose money in a bad year', () => {
    for (const k of six)
      for (const [lvl, tier] of BIZ_KINDS[k].tiers.entries()) {
        const run = (d: number) => yearPnl({ tier, col: COL, demand: d, capacity: 9, hours: 1 });
        expect(run(0.5).revenue).toBeLessThan(run(1).revenue);
        expect(run(0).result).toBeLessThan(0);
        if (lvl >= 2) expect(run(0.5).result, `${k} ${lvl}`).toBeLessThan(0);
      }
  });
  it('tutoring pays no shop rent until it is a study centre; home baking turned bakery changes rent, capacity and staff together', () => {
    expect(BIZ_KINDS.tutor.tiers[0].rent + BIZ_KINDS.tutor.tiers[1].rent).toBe(0);
    expect(BIZ_KINDS.tutor.tiers[0].rent).not.toBe(BIZ_KINDS.bakery.tiers[2].rent);
    const home = BIZ_KINDS.bakery.tiers[0];
    const shop = BIZ_KINDS.bakery.tiers[2];
    expect(home.rent).toBe(0);
    expect(home.staff).toBe(0);
    expect(shop.rent).toBeGreaterThan(0);
    expect(shop.staff).toBeGreaterThan(0);
    expect(shop.sales * shop.capacity).toBeGreaterThan(home.sales * home.capacity * 4);
    // the cost structures differ (a craft shop pays a platform, a jeweller holds gold)
    expect(BIZ_KINDS.crafts.tiers[0].other.rate).toBe(0.12);
    expect(BIZ_KINDS.jeweler.tiers[2].workingCapital).toBeGreaterThan(BIZ_KINDS.bakery.tiers[2].workingCapital);
  });
});

describe('§2 employee and owner apart', () => {
  it('lists the ownership titles by job id; no ordinary or structural promotion reaches one', () => {
    for (const [id, o] of Object.entries(OWNER_JOBS)) {
      const j = BASE_JOBS.find((x) => x.id === id)!;
      expect(j, id).toBeTruthy();
      if (o.rung !== null) expect(titleFor(j, o.rung, 'tr')).toMatch(/Sahibi/);
    }
    for (const id of ['baker', 'butcher', 'florist', 'doner', 'jeweler']) expect(OWNER_JOBS[id]).toBeTruthy();
    for (const [id, rung] of Object.entries(OWNER_TITLE_SALARIED)) expect(BASE_JOBS.find((x) => x.id === id)!.titles[rung], id).toBeTruthy();
    // every base job has an income group
    for (const j of BASE_JOBS) expect(INCOME_GROUPS[j.id], j.id).toBeTruthy();
    expect(incomeGroup('baker')).toBe('shopkeeper');
    const s = baker();
    (s.player.ext as Record<string, unknown>).summit = { job: 'baker', u: 0 };
    expect(makeCtx(s).h.promote()).toBe(false);
    expect(s.player.jobLevel).toBe(3);
  });

  it('the foreman’s fork shows down payment, loan, share and risk before the choice; opening cuts the salary', () => {
    const s = baker();
    const c = makeCtx(s);
    expect(ownerFork(c)?.titleOnly).toBe(false);
    const k = forkCost(c, OWNER_JOBS.baker, 'baker', 'open');
    expect(k.total).toBe(Math.round((3 + 1) * COL)); // fit-out ₺900.000 + till ₺300.000
    const label = (id: string) => {
      const ch = shopChoice.choices!.find((x) => x.id === id)!;
      return typeof ch.label === 'function' ? ch.label(c) : ch.label;
    };
    expect(label('open')).toMatch(/peşin|birikimden/);
    expect(label('open')).toMatch(/pay %100/);
    expect(label('partner')).toMatch(/pay %50/);
    expect(label('open')).toMatch(/kötü yıl −/);
    doActivity(s, 'career_own_shop');
    expect(s.pending?.eventId).toBe('base.shop_choice');
    choose(s, 'open');
    expect(s.player.jobTitle).toBe('Fırın Sahibi');
    expect(sideBiz(s.player)?.job).toBe('baker');
    ageUp(s);
    settle(s);
    expect(ledger(s, 'pay')).toBe(0);
    expect(ledger(s, 'companyDistribution')).toBe(sideBiz(s.player)?.paid ?? 0);
  });

  it('a real second job keeps its salary beside an evening business; one job never pays twice', () => {
    const s = life(21);
    makeCtx(s).h.setJob('retail');
    s.player.money = 20_000;
    (s.player.ext ??= {}).side = { kind: 'stall', level: 0, since: s.year - 3, rep: 50, last: 0, cash: 500 } as SideExt;
    ageUp(s);
    settle(s);
    expect(ledger(s, 'pay')).toBeGreaterThan(0);
    const b = sideBiz(s.player)!;
    expect(ledger(s, 'companyDistribution')).toBe(b.paid);
    // an older save with only the title (promoted to "Fırın Sahibi" before this round): still a wage, no shop
    const t = baker(22, 4);
    expect(sideBiz(t.player)).toBeUndefined();
    ageUp(t);
    settle(t);
    expect(ledger(t, 'pay')).toBeGreaterThan(0);
    expect(ownerFork(makeCtx(t))?.titleOnly).toBe(true); // and a way to take the shop over for real
  });

  it('an older save with a career shop moves onto the books: no second shop, no start money, no debt', () => {
    const s = baker(23, 4, 10_000);
    (s.player.ext as Record<string, unknown>).careerShop = { job: 'baker', since: s.year - 5, value: 20_000, capital: 18_000 };
    const before = s.player.money;
    migrateCareerShop(makeCtx(s));
    const b = sideBiz(s.player)!;
    expect(b.job).toBe('baker');
    expect(b.cash).toBe(0);
    expect(bizDebts(b)).toBe(0);
    expect(s.player.money).toBe(before);
    expect((s.player.ext as Record<string, unknown>).careerShop).toBeUndefined();
    // a player who already runs another business keeps it; the career record stays as it was
    const t = baker(24, 4, 10_000);
    (t.player.ext ??= {}).side = { kind: 'stall', level: 0, since: t.year, rep: 40, last: 0 } as SideExt;
    (t.player.ext as Record<string, unknown>).careerShop = { job: 'baker', since: t.year - 5, value: 20_000, capital: 18_000 };
    migrateCareerShop(makeCtx(t));
    expect(sideBiz(t.player)!.kind).toBe('stall');
    expect((t.player.ext as Record<string, unknown>).careerShop).toBeTruthy();
  });
});

describe('§3 accounting: the till, the statement and the household add up', () => {
  it('for twelve years: opening + receipts − payments = closing; every payout home is in the household statement', () => {
    const s = baker(31);
    doActivity(s, 'career_own_shop');
    choose(s, 'open');
    let prevClose = sideBiz(s.player)!.cash!;
    for (let y = 0; y < 12 && sideBiz(s.player); y++) {
      const b0 = sideBiz(s.player)!;
      const inflow = (b0.inflow?.loan ?? 0) + (b0.inflow?.capital ?? 0) + (b0.inflow?.family ?? 0) + (b0.inflow?.partner ?? 0);
      ageUp(s);
      const b = sideBiz(s.player);
      if (!b) break;
      const k = b.year!.cash;
      expect(cashBalances(k)).toBe(true);
      expect(k.opening).toBe(prevClose);
      expect(k.loanIn + k.capitalIn).toBe(inflow);
      expect(ledger(s, 'companyDistribution')).toBe(k.wage + k.toOwner);
      settle(s, { 'base.sb_gap': 'savings' });
      prevClose = b.cash!;
    }
  });

  it('net worth counts the till and the business debts once (in the business), never in the family’s cash', () => {
    const s = life(32);
    const b = tableShop(s, 10_000);
    b.loan = { left: 4_000, pay: 1_000 };
    const c = makeCtx(s);
    expect(ownerEquity(c, b)).toBe(Math.round(saleOf(c, b) + 10_000 - 4_000));
    expect(businessWorth(s)).toBe(ownerEquity(c, b));
  });
});
const saleOf = (c: ReturnType<typeof makeCtx>, b: SideExt) => ownerEquity(c, b) - tillOf(b) + bizDebts(b);

describe('§4 distress: distinct states, no money from nowhere', () => {
  it('loss with a reserve, a liquidity gap, overdue bills, forced liquidation and household debt are different things', () => {
    // a loss the reserve carries: no gap
    const a = life(41);
    const ra = tableShop(a, 20_000);
    sideOnYear(forceLuck(a, 0.6));
    expect(ra.last).toBeLessThan(0);
    expect(ra.year!.state).toBe('ok');
    // a gap: bills due next year; a second year short: overdue; a third: the creditors liquidate
    const s = life(42);
    s.player.money = 5_000;
    const b = tableShop(s, 0);
    sideOnYear(forceLuck(s, 0.5));
    expect(b.year!.state).toBe('gap');
    // the log never says the till paid for a loss it could not pay
    expect(s.player.log.filter((l) => l.year === s.year).some((l) => /açığı kasa karşıladı|yedekten/.test(l.text))).toBe(false);
    expect(s.player.log.some((l) => /kasa bunu karşılayamadı/.test(l.text))).toBe(true);
    s.year++;
    sideOnYear(forceLuck(s, 0.6));
    expect(sideBiz(s.player)!.year!.state).toBe('overdue');
    expect(sideBiz(s.player)!.overdue).toBeGreaterThan(0);
    expect(sideBiz(s.player)!.year!.pnl.interest).toBe(0); // the penalty starts on the next books
    s.year++;
    const m = s.player.money;
    sideOnYear(forceLuck(s, 0.6));
    expect(sideBiz(s.player)).toBeUndefined();
    expect(s.bizHistory!.some((e) => e.how === 'liquidated')).toBe(true);
    // what the fire sale could not pay is now the household's own debt
    expect(s.player.money).toBeLessThan(m);
    expect(s.player.money).toBeLessThan(0);
    // one bad year alone never liquidates
    const one = life(43);
    tableShop(one, 0);
    sideOnYear(forceLuck(one, 0.5));
    one.year++;
    sideOnYear(forceLuck(one, 1.5));
    expect(sideBiz(one.player)?.year?.state).toBe('ok');
  });

  it('the bank lends for a gap only when an ordinary year can carry the instalment', () => {
    const ok = life(48);
    ok.player.money = 0;
    tableShop(ok, 5_000);
    sideOnYear(forceLuck(ok, 0.5));
    doActivity(ok, 'sb_gap');
    expect(ok.pending?.choices.map((x) => x.id)).toContain('loan');
    // the same shop on a street that has emptied: it loses money even in an ordinary year, no bank lends
    const bad = life(49);
    bad.player.money = 0;
    const b = tableShop(bad, 5_000);
    b.market = 0.6;
    sideOnYear(forceLuck(bad, 0.5));
    b.market = 0.6;
    doActivity(bad, 'sb_gap');
    expect(bad.pending?.eventId).toBe('base.sb_gap');
    expect(bad.pending?.choices.map((x) => x.id)).not.toContain('loan');
    expect(bad.pending?.choices.map((x) => x.id)).toContain('close');
  });

  it('a gap paid in full from savings leaves nothing overdue: a second bad year is a new gap, not a step to liquidation', () => {
    const s = life(45);
    s.player.money = 100_000;
    const b = tableShop(s, 5_000);
    sideOnYear(forceLuck(s, 0.5));
    expect(b.year!.state).toBe('gap');
    doActivity(s, 'sb_gap');
    expect(s.pending?.eventId).toBe('base.sb_gap');
    choose(s, 'savings');
    s.year++;
    sideOnYear(forceLuck(s, 0.5));
    const b2 = sideBiz(s.player)!;
    expect(b2.year!.state).toBe('gap');
    expect(b2.overdue ?? 0).toBe(0);
    expect(b2.payables).toBeGreaterThan(0);
    // a gap left unanswered ("wait") does become overdue
    s.player.actionsThisYear = {};
    s.year++;
    sideOnYear(forceLuck(s, 1));
    expect(sideBiz(s.player)!.year!.state).toBe('overdue');
  });

  it('a voluntary closure is not a liquidation; the old debt is not wiped by closing and reopening the same year', () => {
    const s = life(44);
    s.player.money = 100_000;
    const b = tableShop(s, 0);
    sideOnYear(forceLuck(s, 0.5));
    const x = closeOut(makeCtx(s), b);
    doActivity(s, 'sb_gap');
    expect(s.pending?.eventId).toBe('base.sb_gap');
    const m = s.player.money;
    choose(s, 'close');
    expect(s.player.money).toBe(m + x.net);
    expect(s.bizHistory![s.bizHistory!.length - 1].how).toBe('closed');
    // no new business the same year
    expect(findEvent('base.sb_start')).toBeTruthy();
    s.player.actionsThisYear = {};
    doActivity(s, 'sb_start');
    expect(s.pending).toBeNull();
  });

  it('family help: a loan is repaid before any payout, a gift is remembered; money is moved, never made', () => {
    const s = life(45);
    s.player.money = 1_000;
    const b = tableShop(s, 0);
    sideOnYear(forceLuck(s, 0.5));
    // a parents' household with savings (households.ts); the total of till + family + player money is kept
    ageUp(s); // builds the households circle
    settle(s, { 'base.sb_gap': 'wait' });
    const book = s.households;
    expect(book?.list.length ?? 0).toBeGreaterThan(0);
    if (!book?.list.length) return;
    const hh = book.list[0];
    hh.cash = 20 * COL;
    hh.kind = 'parents';
    const biz = sideBiz(s.player);
    expect(biz && (biz.payables || biz.overdue)).toBeTruthy();
    if (!biz || !(biz.payables || biz.overdue)) return;
    const total = () => hh.cash + tillOf(sideBiz(s.player)!) + s.player.money;
    expect(helperHousehold(s, (biz.payables ?? 0) + (biz.overdue ?? 0))).toBeTruthy();
    const t0 = total();
    doActivity(s, 'sb_gap');
    choose(s, 'family_loan');
    expect(total()).toBe(t0);
    expect(famOwed(sideBiz(s.player)!)).toBeGreaterThan(0); // V2.1: the loans are a list (famLoans)
    expect(s.bizHistory!.some((e) => e.how === 'familyLoan' && e.who === hh.name)).toBe(true);
    void b;
  });

  it('a partner’s money goes into the till for a share; selling pays the price and the till, less every debt', () => {
    const s = life(46);
    const b = tableShop(s, 0);
    sideOnYear(forceLuck(s, 0.5));
    const m = s.player.money;
    doActivity(s, 'sb_gap');
    choose(s, 'partner');
    expect(s.player.money).toBe(m);
    expect(b.share).toBeLessThan(1);
    expect(b.inflow!.partner).toBeGreaterThan(0);
    const c = makeCtx(s);
    expect(ownerEquity(c, b)).toBeLessThan(Math.round((ownerEquity(c, { ...b, share: 1 }) as number) + 1));
  });

  it('a hand-over: the heir gets the business with its till, share and debts; the family’s worth does not change', async () => {
    const { continueAsChild, finishLife } = await import('../src/engine/game');
    const s = life(47, 60);
    const b = tableShop(s, 10_000);
    b.since = s.year - 10;
    b.loan = { left: 5_000, pay: 1_300 };
    const c0 = makeCtx(s);
    const kid = c0.h.newPerson({ age: 34, gender: 'female', lastName: 'Kaya' });
    c0.h.addRelation(kid, 'child', 80);
    const before = businessWorth(s);
    s.player.deathCause = 'old age';
    finishLife(s);
    continueAsChild(s, kid.id);
    const nb = sideBiz(s.player);
    expect(nb?.cash).toBe(10_000);
    expect(nb?.loan?.left).toBe(5_000);
    expect(s.player.log.some((l) => /Devir: kasa/.test(l.text))).toBe(true);
    expect(Math.abs(businessWorth(s) - before)).toBeLessThan(Math.abs(before) * 0.5 + 2_000);
  });
});

describe('save, reload, determinism', () => {
  it('reloading with a pending gap decision repeats no payment, and a year is booked once', () => {
    const s = life(51);
    s.player.money = 50_000;
    const b = tableShop(s, 0);
    sideOnYear(forceLuck(s, 0.5));
    const snap = JSON.stringify(b);
    sideOnYear(makeCtx(s)); // the same year again: nothing
    expect(JSON.stringify(sideBiz(s.player))).toBe(snap);
    doActivity(s, 'sb_gap');
    const saved = reload(s);
    expect(saved.pending?.eventId).toBe('base.sb_gap');
    const again = reload(saved);
    const m = again.player.money;
    choose(again, 'savings');
    expect(again.player.money).toBe(m - Math.round(b.payables!));
    const twice = reload(again);
    expect(twice.pending).toBeNull();
    expect(twice.player.money).toBe(again.player.money);
  });

  it('an older save (a round-1 business: no till, no state) loads and plays on without new money', () => {
    const s = life(52);
    (s.player.ext ??= {}).side = { kind: 'bakery', level: 1, since: s.year - 8, rep: 60, last: 2000, books: { y: s.year - 1, sales: 1, stock: 1, fixed: 0, cover: 0, interest: 0, profit: 2000, served: 1 } } as SideExt;
    const r = reload(s);
    const m = r.player.money;
    sideOnYear(forceLuck(r, 1));
    const b = sideBiz(r.player)!;
    expect(b.books).toBeUndefined();
    expect(cashBalances(b.year!.cash)).toBe(true);
    expect(b.year!.cash.opening).toBe(0);
    expect(r.player.money).toBe(m + b.year!.cash.toOwner + b.year!.cash.wage);
  });

  it('same seed and same decisions give the same life; previews and reopened screens draw no random number', () => {
    const run = () => {
      const s = baker(61);
      doActivity(s, 'career_own_shop');
      choose(s, 'open');
      for (let y = 0; y < 8; y++) {
        ageUp(s);
        settle(s, { 'base.sb_gap': 'loan' });
      }
      return JSON.stringify({ m: s.player.money, b: sideBiz(s.player), h: s.bizHistory });
    };
    expect(run()).toBe(run());
    const s = baker(62);
    doActivity(s, 'career_own_shop');
    choose(s, 'open');
    ageUp(s);
    settle(s);
    const c = makeCtx(s);
    const state = JSON.stringify(s.rng);
    for (const ev of [shopChoice, gapEvent, manageEvent]) {
      ev.when?.(c);
      for (const ch of ev.choices ?? []) {
        try {
          if (!ch.hidden?.(c) && typeof ch.label === 'function') ch.label(c);
        } catch {
          /* a choice for another state */
        }
      }
      try {
        if (typeof ev.text === 'function') ev.text(c);
      } catch {
        /* text of another state */
      }
    }
    bizCard(c, sideBiz(s.player)!);
    expect(JSON.stringify(s.rng)).toBe(state);
  });
});

describe('§4 the year-end card', () => {
  it('shows sales, costs, result, till, debts, money home and two reasons, in Turkish and English', () => {
    for (const lang of ['tr', 'en'] as const) {
      const s = life(71, 38, lang);
      const b = tableShop(s, 10_000);
      sideOnYear(forceLuck(s, 0.5));
      const card = bizCard(makeCtx(s), b);
      // V2.1 (P2): the result is named a profit or a loss; the till, the business's debts and the money home apart
      expect(card).toMatch(lang === 'tr' ? /ciro .*gider .*(kâr|zarar) .*kasa .*işletme borcu .*Eve giren: .*Neden: .*;/ : /sales .*costs .*(profit|loss) .*Till .*business debts .*Paid home: .*Why: .*;/);
    }
  });
});

describe('§3 the year\'s luck moves the customers within a street\'s range', () => {
  // denge-2 (2026-12-15): slumps one year in eight (was seventeen), ordinary years 0.72–1.33 (was 0.8–1.2), boom to 1.53
  it('ordinary years about ±25%, a slump (half to two thirds) about one year in eight, a rare boom; mean near 1', () => {
    const xs = Array.from({ length: 10_000 }, (_, i) => luckOf((i + 0.5) / 10_000));
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(0.5);
    expect(Math.max(...xs)).toBeLessThanOrEqual(LUCK.hi + 0.2 + 1e-9);
    expect(xs.filter((x) => x <= 0.65).length / xs.length).toBeCloseTo(LUCK.slump, 2);
    expect(xs.filter((x) => x >= LUCK.lo && x <= LUCK.hi).length / xs.length).toBeCloseTo(1 - LUCK.slump - LUCK.boom, 2);
    const mean = xs.reduce((a, x) => a + x, 0) / xs.length;
    expect(mean).toBeGreaterThan(0.97);
    expect(mean).toBeLessThan(1.01);
  });
});
