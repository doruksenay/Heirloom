import { describe, expect, it } from 'vitest';
import { ageUp, choose, doActivity, newGame } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { getCountry } from '../src/engine/world';
import { BIZ_KINDS, LEAN, partnerSaving, yearPnl } from '../src/engine/business';
import { businessWorth } from '../src/content/base/estate';
import { SHOP_SIM, TWO_JOBS, sideEvents, hasGoodwill, kitOf, ownerEquity, saleValue, sideBiz, sideOnYear, tillOf, yearPnlOf, type SideExt } from '../src/content/base/side-business';
import { forkCost, manageEvent, ownerFork } from '../src/content/base/shop-owner';
import { OWNER_JOBS } from '../src/engine/income-groups';
import { checkGame } from '../src/platform/save-guard';
import type { GameState } from '../src/engine/types';

// Economy V2.1 · task 4 (Doruk 2026-12-17, "Esnaflık ve işletme dengesi"): what kept a well-run shop from getting
// ahead, and the shared shop's double cut. TR money: game money × 40, col ₺300.000.

const tl = (n: number) => Math.round(n * 40);
const COL = getCountry('tr').costOfLiving;

function life(seed = 21, age = 38): GameState {
  const s = newGame({ firstName: 'Ali', lastName: 'Kaya', gender: 'male', countryId: 'tr', city: 'Mersin', seed }, { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language: 'tr' } });
  s.player.birthYear = s.year - age;
  s.player.school = null;
  s.player.education = 'primary';
  s.player.stats = { ...s.player.stats, health: 95, smarts: 60, happiness: 70 };
  s.pending = null;
  return s;
}
function baker(seed = 21, money = 50_000): GameState {
  const s = life(seed);
  makeCtx(s).h.setJob('baker');
  s.player.jobLevel = 3;
  s.player.jobYears = 8;
  (s.player.ext as Record<string, unknown>).levelYear = s.year - 4;
  s.player.money = money;
  return s;
}
/** A settled tiny bakery (the table's shop size), opened `years` ago, with last year's and the year before's result. */
function settled(s: GameState, years: number, last: number, prevLast?: number, extra: Partial<SideExt> = {}): SideExt {
  const b: SideExt = { kind: 'bakery', level: 2, since: s.year - years, rep: 62, last, ...(prevLast !== undefined && { prevLast }), kit: 22_500, cash: 7_500, market: 1, ...extra };
  (s.player.ext ??= {}).side = b;
  return b;
}
/** Books one year at a forced luck (SHOP_SIM, one shot) with the draw at 0.5 (the market does not step). */
function bookYear(s: GameState, luck: number): SideExt {
  const c = makeCtx(s);
  (c.rng as { next: () => number }).next = () => 0.5;
  SHOP_SIM.luck = () => {
    SHOP_SIM.luck = undefined;
    return luck;
  };
  sideOnYear(c);
  return sideBiz(s.player)!;
}
const reload = (s: GameState): GameState => {
  const r = checkGame(JSON.parse(JSON.stringify(s)));
  if (!r.ok) throw new Error(r.problems.join(', '));
  return r.game;
};

describe('the bakery table is unchanged (a new shop: bad −540.000, ordinary +200.000, good +980.000 TL)', () => {
  it('line totals, untaxed, as in the brief', () => {
    const tier = BIZ_KINDS.bakery.tiers[2];
    const at = (demand: number) => tl(yearPnl({ tier, col: COL, demand, capacity: 9, hours: 1, taxRate: 0 }).operating);
    expect([at(0.5), at(1), at(1.5)]).toEqual([-540_000, 200_000, 980_000]);
  });
});

describe('4.1 the value of a settled shop does not vanish in one slump year', () => {
  it('one bad year keeps the goodwill (the better of the last two years); two bad years in a row take it', () => {
    const s = baker();
    const c = makeCtx(s);
    const good = settled(s, 10, 15_000, 15_000);
    const v0 = saleValue(c, good);
    const steady = Math.min(15_000, yearPnlOf(c, { ...good, pushed: undefined, overdue: 0 }, 1, 1).result);
    expect(v0).toBe(Math.round(steady * 2.5 + kitOf(c, good) * 0.5));
    // a slump: last year lost money, the year before was a steady one
    const oneBad = settled(s, 10, -8_000, 15_000);
    expect(saleValue(c, oneBad)).toBe(v0);
    // two bad years in a row: the kit alone
    const twoBad = settled(s, 10, -8_000, -2_000);
    expect(saleValue(c, twoBad)).toBe(Math.round(kitOf(c, twoBad) * 0.5));
    // never above what a steady year at this name pays (a lucky year is not capitalised)
    const lucky = settled(s, 10, 60_000, 60_000);
    expect(saleValue(c, lucky)).toBe(Math.round(Math.max(0, yearPnlOf(c, { ...lucky, pushed: undefined, overdue: 0 }, 1, 1).result) * 2.5 + kitOf(c, lucky) * 0.5));
  });

  it('through the books: a settled shop’s hand-over value after one slump year stays near its value before', () => {
    const s = baker();
    s.player.jobId = null; // a full-time owner
    const b = settled(s, 10, 15_000, 15_000, { job: 'baker' });
    s.player.jobId = 'baker';
    s.player.jobLevel = OWNER_JOBS.baker.rung!;
    const before = businessWorth(s);
    bookYear(s, 0.5);
    expect(sideBiz(s.player)!.last).toBeLessThan(0);
    const after = businessWorth(s);
    // the till took the loss (a real loss of money), the goodwill stayed
    expect(after).toBeGreaterThan(before * 0.6);
    expect(saleValue(makeCtx(s), sideBiz(s.player)!)).toBeGreaterThan(kitOf(makeCtx(s), b) * 0.5 + 10_000);
  });

  it('an older save without prevLast reads last year alone (no new money for it)', () => {
    const s = baker();
    const b = settled(s, 10, -8_000);
    const r = reload(s);
    const c = makeCtx(r);
    expect(saleValue(c, sideBiz(r.player)!)).toBe(Math.round(kitOf(c, b) * 0.5));
  });
});

describe('4.1 a staff cut is a saving now and a smaller name later', () => {
  it('the name loses LEAN.rep a year more while the staff stay cut', () => {
    const run = (lean: boolean) => {
      const s = baker();
      s.player.jobId = 'baker';
      s.player.jobLevel = OWNER_JOBS.baker.rung!;
      settled(s, 3, 6_000, 6_000, { job: 'baker', lean, rep: 60 });
      return bookYear(s, 1).rep;
    };
    expect(LEAN.rep).toBeGreaterThan(0);
    expect(run(false) - run(true)).toBe(LEAN.rep);
  });

  it('the staff choice says what it costs in name (TR and EN)', () => {
    const s = baker();
    settled(s, 3, 6_000, 6_000, { job: 'baker' });
    const lean = manageEvent.choices!.find((x) => x.id === 'lean')!;
    const c = makeCtx(s);
    const tr = (lean.label as (c: unknown) => string)(c);
    expect(tr).toContain(`${LEAN.rep} puan itibar`);
    s.lang = 'en';
    const en = (lean.label as (c: unknown) => string)(makeCtx(s));
    expect(en).toContain(`${LEAN.rep} points of name`);
  });
});

describe('4.2 the shared shop: no double cut', () => {
  it('the books hold the whole shop: kit and till are the whole shop’s, the player’s worth is half of it', () => {
    const own = baker(31, 80_000);
    const part = baker(31, 80_000);
    const f = ownerFork(makeCtx(part))!;
    const k = forkCost(makeCtx(part), f.own, f.job.id, 'partner');
    const kb = forkCost(makeCtx(own), f.own, f.job.id, 'buy');
    doActivity(part, 'career_own_shop');
    choose(part, 'partner');
    const b = sideBiz(part.player)!;
    expect(b.share).toBe(0.5);
    expect(b.partner?.works).toBe(true);
    // the till holds both partners' working capital; the kit is the whole shop's (as for a bought shop of the same price)
    expect(b.cash).toBe(Math.round(k.till / 0.5));
    expect(b.kit).toBe(Math.round((k.price / 0.5) * 0.7));
    expect(Math.abs(b.kit! - kb.price * 0.7)).toBeLessThan(kb.price * 0.7 * 0.5 + 1);
    const c = makeCtx(part);
    const whole = saleValue(c, b) + tillOf(b);
    expect(ownerEquity(c, b)).toBe(Math.round(whole * 0.5));
    // the player paid half of the price and half of the till
    expect(tl(80_000 - part.player.money)).toBe(tl(k.total));
  });

  it('a partner who works in the shop takes the place of hired help worth one master’s year (the stand-in cost), never more than the staff bill', () => {
    const s = baker();
    const c = makeCtx(s);
    const solo = settled(s, 3, 6_000, 6_000, { job: 'baker' });
    const pnlSolo = yearPnlOf(c, solo, 1, 1);
    const shared = { ...solo, share: 0.5, partner: { name: 'Can', put: 30_000, works: true } };
    const pnlShared = yearPnlOf(c, shared, 1, 1);
    const t = BIZ_KINDS.bakery.tiers[2];
    expect(pnlShared.staff).toBe(Math.round((t.staff - t.cover) * COL));
    expect(tl(pnlSolo.staff - pnlShared.staff)).toBe(180_000);
    // a practice's staff are nurses and a secretary: a partner doctor replaces one stand-in, not half of them
    const pr = BIZ_KINDS.practice.tiers[2];
    expect(partnerSaving(pr)).toBe(pr.cover);
    expect(partnerSaving(pr)).toBeLessThan(pr.staff * 0.1);
    // a home business has no hired help to replace
    expect(partnerSaving(BIZ_KINDS.bakery.tiers[0])).toBe(0);
    // the same customers and capacity; the saving is the staff line (and the tax on it)
    expect(pnlShared.revenue).toBe(pnlSolo.revenue);
    expect(pnlShared.operating - pnlSolo.operating).toBe(pnlSolo.staff - pnlShared.staff);
    // a partner who only put money in (no work) changes no cost
    const investor = { ...solo, share: 0.7, partner: { name: 'Can', put: 30_000 } };
    expect(yearPnlOf(c, investor, 1, 1).staff).toBe(pnlSolo.staff);
  });

  it('lower capital, lower risk, lower return: a new shared shop pays the player more than half of a solo shop and loses less in a bad year', () => {
    const s = baker();
    const c = makeCtx(s);
    const solo = settled(s, 0, 0, 0, { job: 'baker', rep: 50 });
    const shared = { ...solo, share: 0.5, partner: { name: 'Can', put: 30_000, works: true } };
    const ord = (b: SideExt) => yearPnlOf(c, b, 1, 1).result * (b.share ?? 1);
    const bad = (b: SideExt) => yearPnlOf(c, b, 0.5, 1).result * (b.share ?? 1);
    expect(ord(shared)).toBeGreaterThan(ord(solo) * 0.5);
    expect(bad(shared)).toBeGreaterThan(bad(solo));
    // a settled, busy shop: the solo owner earns more (the upside is shared)
    const busy = settled(s, 10, 20_000, 20_000, { job: 'baker', rep: 72 });
    expect(yearPnlOf(c, busy, 1.3, 1).result).toBeGreaterThan(yearPnlOf(c, { ...busy, share: 0.5, partner: { name: 'Can', put: 1, works: true } }, 1.3, 1).result * 0.5);
  });
});

describe('4.4 a business beside a full-time job', () => {
  it('a home business (no premises, no staff) has no goodwill: it sells for its kit; a real shop has goodwill', () => {
    const s = baker();
    const c = makeCtx(s);
    const home: SideExt = { kind: 'bakery', level: 0, since: s.year - 10, rep: 60, last: 2_000, prevLast: 2_000, kit: 0, cash: 400, market: 1 };
    expect(hasGoodwill(home)).toBe(false);
    expect(saleValue(c, home)).toBe(0);
    expect(hasGoodwill({ kind: 'bakery', level: 2 })).toBe(true);
    expect(hasGoodwill({ kind: 'tutor', level: 1 })).toBe(false);
    expect(hasGoodwill({ kind: 'stall', level: 0 })).toBe(true); // a pitch at the market is a place
  });

  it('nobody offers to buy a business that is only the owner’s hands', () => {
    const s = baker();
    (s.player.ext ??= {}).side = { kind: 'tutor', level: 1, since: s.year - 6, rep: 60, last: 2_000, kit: 1_000, cash: 300, market: 1 } as SideExt;
    const ev = sideEvents.find((e) => e.id === 'base.sb_buyout')!;
    const w = ev.weight as (c: unknown) => number;
    expect(w(makeCtx(s))).toBe(0);
    // the same size of a shop with premises and staff can be offered for
    (s.player.ext ??= {}).side = { kind: 'bakery', level: 2, since: s.year - 6, rep: 60, last: 6_000, kit: 22_500, cash: 7_500, market: 1 } as SideExt;
    expect(w(makeCtx(s))).toBeGreaterThan(0);
  });

  it('closing a home business offers no sale (nobody buys the owner’s evenings); a shop can still be sold', () => {
    const s = baker();
    const ev = sideEvents.find((e) => e.id === 'base.sb_close')!;
    const sell = ev.choices!.find((x) => x.id === 'sell')!;
    const hidden = sell.hidden as (c: unknown) => boolean;
    (s.player.ext ??= {}).side = { kind: 'bakery', level: 0, since: s.year - 6, rep: 60, last: 2_000, kit: 0, cash: 400, market: 1 } as SideExt;
    expect(hidden(makeCtx(s))).toBe(true);
    (s.player.ext ??= {}).side = { kind: 'bakery', level: 2, since: s.year - 6, rep: 60, last: 6_000, kit: 22_500, cash: 7_500, market: 1 } as SideExt;
    expect(hidden(makeCtx(s))).toBe(false);
  });

  it('evenings and weekends cost mood at every size; the day job’s performance as before', () => {
    const run = (side: boolean) => {
      const s = baker();
      if (side) (s.player.ext ??= {}).side = { kind: 'bakery', level: 0, since: s.year - 2, rep: 50, last: 0, kit: 0, cash: 400, market: 1 } as SideExt;
      const h0 = s.player.stats.happiness;
      if (side) bookYear(s, 1);
      return s.player.stats.happiness - h0;
    };
    expect(run(true) - run(false)).toBe(-TWO_JOBS.happiness[0]);
    expect(TWO_JOBS.happiness[2]).toBeGreaterThanOrEqual(TWO_JOBS.happiness[0]);
  });
});

describe('save and determinism', () => {
  it('an older shared shop (halved kit and till) loads and plays on: nothing is topped up', () => {
    const s = baker();
    s.player.jobLevel = OWNER_JOBS.baker.rung!;
    settled(s, 4, 6_000, 6_000, { job: 'baker', share: 0.5, partner: { name: 'Can', put: 20_000, works: true }, kit: 10_350, cash: 3_750 });
    const r = reload(s);
    const b = sideBiz(r.player)!;
    expect(b.kit).toBe(10_350);
    expect(b.cash).toBe(3_750);
    for (let i = 0; i < 2; i++) ageUp(r);
    expect(sideBiz(r.player) ?? null).not.toBeNull();
  });

  it('the same seed and the same choices give the same shop', () => {
    const play = () => {
      const s = baker(41, 80_000);
      doActivity(s, 'career_own_shop');
      choose(s, 'partner');
      for (let i = 0; i < 4; i++) {
        ageUp(s);
        for (let j = 0; j < 10 && s.pending; j++) choose(s, s.pending.choices.filter((x) => !x.disabled)[0].id);
      }
      const b = sideBiz(s.player);
      return JSON.stringify({ money: s.player.money, b: b && { rep: b.rep, cash: b.cash, last: b.last, kit: b.kit } });
    };
    expect(play()).toBe(play());
  });
});
