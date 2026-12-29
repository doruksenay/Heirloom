// Economy V2 · play test fixes (2026-12-15, oynanis/README.md "Bulunan hatalar"): what the player reads about a shop,
// a hand-over and the household's money matches what the engine does. One block per item of the list.
import { afterEach, describe, expect, it } from 'vitest';
import { ageUp, choose, continueAsChild, finishLife, heirCards, lastYearMoney, newGame, nextSalaryOf, outsideIncome, warnBudget } from '../src/engine/game';
import { fmtMoney, fmtMoneyShort, makeCtx } from '../src/engine/context';
import { debtInterest, lastSurplus, onFloor } from '../src/engine/economy';
import { changeCash } from '../src/engine/cash-ledger';
import { twoReasons, yearPnl, BIZ_KINDS } from '../src/engine/business';
import { getCountry } from '../src/engine/world';
import { houseState } from '../src/engine/home';
import { businessWorth } from '../src/content/base/estate';
import { bizCard, liquidate, sideBiz, sideOnYear, type SideExt } from '../src/content/base/side-business';
import { ownPlaceTitle } from '../src/content/base/shop-owner';
import { debtOf } from '../src/content/base/debt-cascade';
import { trSchedule } from '../src/content/culture-tr/milestones';
import { interestOutlook } from '../src/ui/MoneyStory';
import { businessStatus, payTile, supportLabel } from '../src/ui/life-money';
import { fmtShort } from '../src/ui/money';
import { setUiLang } from '../src/i18n/ui';
import type { GameState, Lang } from '../src/engine/types';

const COL = getCountry('tr').costOfLiving;
afterEach(() => setUiLang('en'));

function life(seed = 11, age = 38, lang: Lang = 'tr', gender: 'male' | 'female' = 'male'): GameState {
  const s = newGame({ firstName: 'Ali', lastName: 'Kaya', gender, countryId: 'tr', city: 'Mersin', seed }, { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language: lang } });
  const p = s.player;
  p.birthYear = s.year - age;
  p.school = null;
  p.education = 'primary';
  p.stats = { ...p.stats, health: 95, smarts: 60, happiness: 70 };
  p.home = { name: 'Flat', value: 0, owned: false, furniture: [] };
  houseState(p).tier = 'flat';
  s.pending = null;
  return s;
}
/** A tiny bakery (level 2) with a till. */
function shop(s: GameState, extra: Partial<SideExt> = {}): SideExt {
  const b: SideExt = { kind: 'bakery', level: 2, since: s.year - 10, rep: 60, last: 0, kit: 22_500, cash: 10_000, market: 1, ...extra };
  (s.player.ext ??= {}).side = b;
  return b;
}
const settle = (s: GameState) => {
  for (let i = 0; i < 20 && s.pending; i++) {
    const ch = s.pending.choices.filter((x) => !x.disabled);
    choose(s, (ch.find((x) => ['wait', 'stay', 'keep', 'no', 'pass'].includes(x.id)) ?? ch[0]).id);
  }
};
const logText = (s: GameState) => s.player.log.map((l) => l.text).join('\n');

describe('item 1: the owner of their own trade’s shop draws no salary, and the tile says so', () => {
  it('nextSalaryOf is 0 for the owner rung; the tile shows what the business paid home', () => {
    const s = life();
    makeCtx(s).h.setJob('baker');
    s.player.jobLevel = 4; // "Fırın Sahibi" (income-groups.ts OWNER_JOBS.baker.rung)
    s.player.jobYears = 3;
    const b = shop(s, { job: 'baker', paid: 20_000, paidY: s.year });
    expect(nextSalaryOf(s)).toBe(0);
    setUiLang('tr');
    const t = payTile(s, 'tr');
    expect(t.k).toBe('İşletme / yıl');
    expect(t.v).toBe(fmtShort(b.paid!, 'tr', 'tr', true));
    // a salaried baker (not the owner rung) still sees the salary
    s.player.jobLevel = 3;
    delete (s.player.ext as Record<string, unknown>).side;
    expect(nextSalaryOf(s)).toBeGreaterThan(0);
    expect(payTile(s, 'tr').k).toBe('Maaş / yıl');
  });
  it('a year as owner books no salary: the budget record has no gross pay', () => {
    const s = life(12);
    makeCtx(s).h.setJob('baker');
    s.player.jobLevel = 4;
    s.player.money = 3 * COL;
    shop(s, { job: 'baker' });
    ageUp(s);
    settle(s);
    expect(lastYearMoney(s.player)!.gross).toBe(0);
    expect(nextSalaryOf(s)).toBe(0);
  });
});

describe('item 6: an heir who runs the family business is not "Unemployed"', () => {
  it('status and tile name the business', () => {
    const s = life(13, 68, 'tr', 'female');
    s.player.jobId = null;
    shop(s, { kind: 'workshop', job: 'tailor', paid: 15_000, paidY: s.year });
    setUiLang('tr');
    expect(businessStatus(s.player, 'tr')).toBe('Kendi işi · terzihane');
    expect(payTile(s, 'tr')).toEqual({ k: 'İşletme / yıl', v: fmtShort(15_000, 'tr', 'tr', true) });
    setUiLang('en');
    expect(businessStatus(s.player, 'en')).toBe('Own business · atelier');
  });
});

describe('item 16: a pensioner who still works gets a pension, not a low-pay top-up', () => {
  it('the pension age is checked before the pay', () => {
    expect(supportLabel(74, false, 838_000)).toBe('Pension');
    expect(supportLabel(60, true, 0)).toBe('Pension');
    expect(supportLabel(40, false, 20_000)).toBe('Low-pay top-up');
    expect(supportLabel(40, false, 0)).toBe('Benefits and odd jobs');
  });
});

/** A parent with a business and a working adult child; the life ends. */
function estateWithShop(seed: number, heirJob: string | undefined, heirAge = 40) {
  const s = life(seed, 70);
  s.player.money = 5 * COL;
  shop(s, { since: s.year - 12, last: 0.8 * COL, loan: { left: COL, pay: COL / 4 } });
  const c = makeCtx(s);
  const kid = c.h.newPerson({ age: heirAge, gender: 'female', lastName: 'Kaya' });
  c.h.addRelation(kid, 'child', 80);
  if (heirJob !== undefined) {
    kid.jobId = heirJob;
    kid.education = 'university';
  }
  s.player.deathCause = 'old age';
  finishLife(s);
  return { s, kid };
}

describe('items 2 and 4: the business hand-over names the heir’s own savings, and the net worth is one number', () => {
  it('"your own savings stay apart" is the settlement’s own savings, not the inherited cash', () => {
    const { s, kid } = estateWithShop(21, 'teacher');
    const card = heirCards(s).find((x) => x.person.id === kid.id)!;
    const own = card.settlement.own;
    expect(own).toBeGreaterThan(0);
    continueAsChild(s, kid.id);
    const st = s.player.inheritance!;
    const line = s.player.log.find((l) => /Devir: kasa/.test(l.text))!.text;
    const f = (n: number) => fmtMoneyShort(n, 'tr', 'tr');
    expect(line).toContain(`kendi birikimin ayrı: ${f(own)}`);
    expect(st.cashShare).not.toBe(own);
    expect(line).not.toContain(`kendi birikimin ayrı: ${f(st.cashShare)}`);
  });
  it('the summary line, the estate table and the Bank sheet agree (the name drops with the first books, not before)', () => {
    for (const seed of [22, 23, 24]) {
      const { s, kid } = estateWithShop(seed, 'nurse');
      const preview = heirCards(s).find((x) => x.person.id === kid.id)!.settlement;
      continueAsChild(s, kid.id);
      const st = s.player.inheritance!;
      // the hand-over line: part + own savings = the net worth it starts with
      expect(st.heirPart + st.own - st.clawback).toBe(st.actual);
      // the estate table ("The new character's net worth") is the preview, and it is what the Bank sheet shows
      expect(st.actual).toBe(preview.netWorth);
      expect(st.actual).toBe(st.netWorth);
      const b = sideBiz(s.player)!;
      expect(b.rep).toBe(60);
      expect(b.newBoss).toBe(8);
      const worth = businessWorth(s);
      // the first year's books take the regulars the new boss loses, once
      sideOnYear(makeCtx(s));
      expect(sideBiz(s.player)!.newBoss).toBeUndefined();
      expect(worth).toBeGreaterThan(0);
    }
  });
});

describe('item 3: the heir card shows the job the heir will have', () => {
  it('a 40-year-old whose job was never settled gets it when the life closes; card and takeover agree', () => {
    let withJob = 0;
    for (const seed of [31, 32, 33, 34, 35, 36]) {
      const { s, kid } = estateWithShop(seed, undefined);
      const card = heirCards(s).find((x) => x.person.id === kid.id)!;
      expect(kid.jobId).not.toBeUndefined();
      continueAsChild(s, kid.id);
      expect(s.player.jobTitle).toBe(card.job);
      if (card.job) {
        withJob++;
        expect(card.settlement.own).toBeGreaterThan(0);
      }
      expect(s.player.inheritance!.own).toBe(card.settlement.own);
    }
    expect(withJob).toBeGreaterThan(0);
  });
});

describe('item 5: the budget and its warning see what the business pays home', () => {
  const pensioner = (seed: number) => {
    const s = life(seed, 68, 'tr', 'female');
    s.player.jobId = null;
    s.player.retired = true;
    s.player.money = Math.round(1.2 * COL);
    return s;
  };
  it('the "savings shrink" warning counts what the business pays home', () => {
    const plain = pensioner(41);
    const paid = pensioner(41);
    changeCash(paid, 3 * COL, 'companyDistribution');
    paid.player.money = plain.player.money;
    expect(outsideIncome(paid.player, paid.year)).toBe(3 * COL);
    // next year, before that year's books: last year's payout stands for it
    expect(outsideIncome(paid.player, paid.year + 1)).toBe(3 * COL);
    const warn = /Birikimin yılda yaklaşık/;
    warnBudget(makeCtx(plain), -0.5 * COL, false);
    warnBudget(makeCtx(paid), -0.5 * COL, false);
    expect(logText(plain)).toMatch(warn);
    expect(logText(paid)).not.toMatch(warn);
  });
  it('the year’s budget record carries the business payout, so the yearly result includes it', () => {
    const s = pensioner(42);
    shop(s, { cash: 5 * COL, payout: 'all' as SideExt['payout'] });
    ageUp(s);
    settle(s);
    const b = lastYearMoney(s.player)!;
    const paid = sideBiz(s.player)?.paid ?? 0;
    expect(paid).toBeGreaterThan(0);
    expect(b.extra?.companyDistribution).toBe(paid);
  });
});

describe('item 7: no "₺0 a year in benefits"', () => {
  it('a jobless owner on the floor reads about the business, not about zero benefits', () => {
    const s = life(51, 45);
    s.player.jobId = null;
    s.player.money = 0;
    shop(s, { cash: 0, last: 0 });
    ageUp(s);
    settle(s);
    const t = logText(s);
    expect(t).not.toMatch(/₺0 sosyal destek/);
    // V2.1 (P2): the line says what the business paid home this year
    expect(t).toMatch(/Birikim bitti, maaş yok\. İşletme bu yıl eve ₺[\d.]+ verdi ama hanenin giderine yetmedi: hane asgariye indi/);
  });
});

describe('item 10: next year’s interest on the Bank sheet applies the same collection cap as the budget', () => {
  it('the outlook is debtInterest with this year’s surplus, as the debt texts', () => {
    const s = life(61, 40);
    makeCtx(s).h.setJob('barista');
    ageUp(s);
    settle(s);
    expect(lastSurplus(s.player, s.year)).toBeDefined();
    s.player.money = -6 * COL;
    const working = !!s.player.jobId;
    const d = debtInterest(s.player, working, onFloor(s.player, s.year - s.player.birthYear, working ? 1 : 0), lastSurplus(s.player, s.year));
    const out = interestOutlook(s, 'tr')!;
    expect(out.amount).toBe(Math.round(d.interest));
    expect(out.amount).toBe(Math.round(debtOf(makeCtx(s)).interest));
    // the cap bites: a small surplus against a big unsecured debt
    expect(out.amount).toBeLessThan(Math.round(d.unsecured * 0.13));
  });
  it('when this year’s surplus does not cap it, the outlook says it is an upper bound (a smaller surplus next year charges less)', () => {
    const s = life(61, 40);
    makeCtx(s).h.setJob('barista');
    ageUp(s);
    settle(s);
    s.player.money = -6 * COL;
    (s.player.ext!.engine as { budget: { surplus: number } }).budget.surplus = 1000 * COL;
    const out = interestOutlook(s, 'tr')!;
    expect(out.terms).toMatch(/at most|en fazla/);
  });
});

describe('item 14: no call-up for a man past the deferment age', () => {
  it('39 never gets the celp; 22 does; a graduate up to 33', () => {
    const at = (age: number, education: 'primary' | 'university') => {
      const s = life(71, age);
      s.player.education = education;
      return trSchedule(makeCtx(s), null);
    };
    expect(at(22, 'primary')).toBe('tr.askerlik');
    expect(at(29, 'primary')).toBe('tr.askerlik');
    expect(at(31, 'primary')).not.toBe('tr.askerlik');
    expect(at(33, 'university')).toBe('tr.askerlik');
    expect(at(39, 'primary')).not.toBe('tr.askerlik');
    expect(at(39, 'university')).not.toBe('tr.askerlik');
  });
});

describe('items 8, 9, 11, 13, 15: the shop’s texts', () => {
  it('item 8: a family loan paid back by the till has its own line on the year-end card', () => {
    const s = life(81, 44);
    const b = shop(s, { cash: 4 * COL, famLoan: { hhId: 'x', name: 'Yıldız', left: COL, pay: COL / 4 } });
    sideOnYear(makeCtx(s));
    const k = sideBiz(s.player)!.year!;
    expect(k.cash.familyRepay).toBeGreaterThan(0);
    {
      expect(k.fam).toBe('Yıldız');
      expect(bizCard(makeCtx(s), b)).toContain(`Yıldız ailesine ${makeCtx(s).h.fmt(k.cash.familyRepay)} ödendi`);
    }
  });
  it('item 9: the liquidation names the debts and the lease, so the personal debt adds up', () => {
    const s = life(82, 40);
    const b = shop(s, { cash: 0, overdue: 10 * COL });
    const before = s.player.money;
    const x = liquidate(makeCtx(s), b);
    const t = s.player.log[s.player.log.length - 1].text;
    const f = (n: number) => makeCtx(s).h.fmt(n);
    expect(x.lease).toBeGreaterThan(0);
    expect(t).toContain(`${f(x.loan + x.bills + x.family)} borç`);
    expect(t).toContain(f(x.lease));
    expect(x.resale + x.till - x.lease - x.loan - x.bills - x.family).toBe(x.net);
    expect(s.player.money - before).toBe(x.net);
  });
  it('item 11: a shop at its capacity two years running does not say the customers rose or fell', () => {
    const tier = BIZ_KINDS.bakery.tiers[2];
    const at = (demand: number, capacity: number) => yearPnl({ tier, col: COL, demand, capacity, hours: 1 });
    const prev = at(1.6, 1.1);
    const cur = at(1.3, 1.1);
    expect(cur.revenue).toBe(prev.revenue);
    const r = twoReasons(cur, prev, tier.sales * COL);
    expect(r).not.toContain('demandUp');
    expect(r).not.toContain('demandDown');
    expect(r).toContain('capacity');
    // nothing changed at all: "steady", never an empty reason
    const flat = at(0.9, 2);
    expect(twoReasons(flat, flat, tier.sales * COL).length).toBeGreaterThan(0);
    expect(twoReasons(at(0.8, 2), at(1, 2), tier.sales * COL)).toContain('demandDown');
  });
  it('item 13: a negative amount carries the minus sign (U+2212) in every money format', () => {
    for (const lang of ['tr', 'en'] as const) {
      expect(fmtMoney(-39_000 / 40, 'tr', lang).startsWith('−')).toBe(true);
      expect(fmtMoneyShort(-1_600_000 / 40, 'tr', lang).startsWith('−')).toBe(true);
      expect(fmtShort(-1_600_000 / 40, 'tr', lang).startsWith('−')).toBe(true);
      expect(fmtShort(-5 / 40, 'tr', lang).startsWith('−')).toBe(true);
    }
    expect(fmtShort(-1_600_000 / 40, 'tr', 'tr', true)).toBe('−₺1,6 mn');
  });
  it('item 15: "Kendi fırının?" and "A bakery of your own?"', () => {
    const s = life(83, 40, 'tr');
    expect(ownPlaceTitle(makeCtx(s), ['bakery', 'fırın'])).toBe('Kendi fırının?');
    expect(ownPlaceTitle(makeCtx(s), ['atelier', 'terzihane'])).toBe('Kendi terzihanen?');
    const e = life(83, 40, 'en');
    expect(ownPlaceTitle(makeCtx(e), ['bakery', 'fırın'])).toBe('A bakery of your own?');
    expect(ownPlaceTitle(makeCtx(e), ['atelier', 'terzihane'])).toBe('An atelier of your own?');
  });
});
