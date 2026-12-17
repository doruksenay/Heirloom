import { describe, expect, it } from 'vitest';
import { ageUp, newGame, setLifestyle } from '../src/engine/game';
import { heirOwnSavings, makeCtx } from '../src/engine/context';
import { changeCash } from '../src/engine/cash-ledger';
import { getCountry } from '../src/engine/world';
import {
  LAVISH_STANDARD, LAVISH_WEALTH, LIFESTYLE_LAVISH, NET_PAY, SAVINGS_CUSHION, lavishExtra, lifestyleShare, lifestyleSpend, yearBudget,
} from '../src/engine/economy';
import { debtEvents, lavishCutDue } from '../src/content/base/debt-cascade';
import { ADOPT_DEBT_ODDS, ADOPT_FEE_BABY, adoptFee, adoptsOlder, adoptionEvents } from '../src/content/base/adoption';
import { eventsFor } from '../src/content/registry';
import { wage } from '../src/content/base/util';
import type { GameState } from '../src/engine/types';
import type { Lifestyle } from '../src/engine/economy';
import type { Ctx, EventDef } from '../src/content/types';

// Economy V2.1 task 8 (Doruk 2026-12-17 §8): lavish living, poverty and family formation.
// TL = game money × 40 (TR scale); 1 TR year of living costs = ₺300,000.
const TL = 40;

function fresh(seed = 5, age = 35): GameState {
  const s = newGame(
    { firstName: 'Ada', lastName: 'Deniz', gender: 'female', countryId: 'tr', city: 'Mersin', seed },
    { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language: 'tr' } },
  );
  s.year = s.player.birthYear + age;
  s.pending = null;
  const p = s.player;
  p.money = 0;
  p.jobId = null;
  p.school = null;
  p.relations = p.relations.filter((r) => r.kind !== 'partner' && r.kind !== 'spouse' && r.kind !== 'child');
  p.home = { name: 'Kiralık daire', value: 0, owned: false, furniture: [] };
  p.cashLedger = [{ year: s.year, countryId: 'tr', opening: 0, closing: 0, credits: {}, debits: {} }];
  return s;
}
const col = (s: GameState) => getCountry(s.player.countryId).costOfLiving;
const style = (s: GameState, l: Lifestyle) => setLifestyle(s, l);
/** A barista-like wage: take-home pay a little above the basics of a single renter. */
const lowSalary = (s: GameState) => (1.08 * col(s)) / NET_PAY;
const saved = (b: ReturnType<typeof yearBudget>) => b.pay + b.support + (b.net ?? 0) - b.cost;
const ev = (id: string): EventDef => [...debtEvents, ...adoptionEvents, ...eventsFor(['base'])].find((e) => e.id === id)!;
const choice = (e: EventDef, id: string) => e.choices!.find((x) => x.id === id)!;

describe('V2.1 task 8 · lavish living can cost more than comes in', () => {
  it('a lavish low earner spends more than it earns; normal and frugal do not', () => {
    const s = fresh();
    const out: Record<string, number> = {};
    for (const l of ['frugal', 'normal', 'lavish'] as const) {
      style(s, l);
      out[l] = saved(yearBudget(s.player, 35, lowSalary(s), false, 0, { year: s.year }));
    }
    expect(out.frugal).toBeGreaterThan(0);
    expect(out.normal).toBeGreaterThanOrEqual(0);
    // before (24139c5) lavish spent 95% of what was left and still saved a little; now the lavish standard comes on top
    expect(out.lavish).toBeLessThan(0);
    expect(Math.round(-out.lavish * TL)).toBeGreaterThan(0.1 * 300_000);
  });

  it('the lavish standard is LAVISH_STANDARD of the basics, on top of 95% of what is left', () => {
    const s = fresh();
    style(s, 'lavish');
    const b = yearBudget(s.player, 35, lowSalary(s), false, 0, { year: s.year });
    const left = lowSalary(s) * NET_PAY + b.support + (b.net ?? 0) - col(s);
    expect(b.lifestyle!).toBeCloseTo(LIFESTYLE_LAVISH * Math.max(0, left) + LAVISH_STANDARD * col(s), 0);
  });

  it('no silent cut in debt for lavish (the player decides); normal still cuts back by itself', () => {
    const s = fresh();
    const c = col(s);
    for (const l of ['normal', 'lavish'] as const) {
      style(s, l);
      s.player.money = 2 * c;
      const rich = lifestyleSpend(s.player, 0.5 * c, c);
      s.player.money = -2 * c;
      const poor = lifestyleSpend(s.player, 0.5 * c, c);
      if (l === 'lavish') expect(poor).toBeCloseTo(rich, 6);
      else expect(poor).toBeLessThan(rich);
    }
    style(s, 'lavish');
    expect(lifestyleShare(s.player, c)).toBe(LIFESTYLE_LAVISH);
  });

  it('extras only for a settled adult: not at 20 in the parents’ home, not a student', () => {
    const s = fresh(5, 20);
    style(s, 'lavish');
    s.player.home = { ...s.player.home, name: 'Ailenin evi' };
    (s.player.ext ??= {}).house = { tier: 'parents' };
    const b = yearBudget(s.player, 20, 0, false, 0, { year: s.year });
    expect(b.lifestyle ?? 0).toBe(0);
    const t = fresh(5, 24);
    style(t, 'lavish');
    t.player.school = 'university';
    // a student keeps the lavish share of what is left, without the standard on top
    const tb = yearBudget(t.player, 24, 0, false, 0, { year: t.year });
    expect(tb.lifestyle ?? 0).toBeCloseTo(LIFESTYLE_LAVISH * Math.max(0, tb.surplus ?? 0), 6);
  });

  it('a spendthrift spends a share of the savings above a year of living costs', () => {
    const s = fresh();
    const c = col(s);
    style(s, 'lavish');
    s.player.money = 20 * c;
    expect(lavishExtra(s.player, c, c)).toBeCloseTo(LAVISH_STANDARD * c + LAVISH_WEALTH * (20 - SAVINGS_CUSHION) * c, 6);
    style(s, 'normal');
    expect(lavishExtra(s.player, c, c)).toBe(0);
  });

  it('lavish spends out of every usable income (a practice’s payout too); normal keeps the old base', () => {
    const base = (l: Lifestyle, payout: boolean) => {
      const s = fresh();
      style(s, l);
      if (payout) changeCash(s, 600_000 / TL, 'companyDistribution');
      // the payout is booked before the budget; the year opened at 0 either way (economy.ts preBudgetIncome)
      s.player.money = payout ? 600_000 / TL : 0;
      return yearBudget(s.player, 35, lowSalary(s), false, 0, { year: s.year }).lifestyle ?? 0;
    };
    expect(base('lavish', true) - base('lavish', false)).toBeCloseTo((LIFESTYLE_LAVISH * 600_000) / TL, -1);
    expect(base('normal', true)).toBeCloseTo(base('normal', false), 6);
  });

  it('a lavish heir has saved less of their own than a normal one (heirOwnSavings uses the same rule)', () => {
    const s = fresh(5, 60);
    const kid = s.people[s.player.relations.find((r) => r.kind === 'sibling')?.personId ?? ''] ?? Object.values(s.people).find((q) => q.id !== s.player.id)!;
    kid.birthYear = s.year - 35;
    kid.jobId = 'teacher';
    style(s, 'normal');
    const normal = heirOwnSavings(s, kid);
    style(s, 'lavish');
    const lavish = heirOwnSavings(s, kid);
    expect(lavish).toBeLessThan(normal);
  });
});

describe('V2.1 task 8 · cutting back is the player’s decision', () => {
  const due = (l: Lifestyle, money: number, savedThisYear: number) => {
    const s = fresh();
    style(s, l);
    s.player.money = money * col(s);
    (s.player.ext!.engine as Record<string, unknown>).budget = { year: s.year, saved: savedThisYear * col(s), lifestyle: 0.3 * col(s) };
    return { s, due: lavishCutDue(makeCtx(s)) };
  };
  it('asked when a lavish year cost more than came in and the savings are under a year of living costs', () => {
    expect(due('lavish', 0.5, -0.1).due).toBe(true);
    expect(due('lavish', -1, -0.1).due).toBe(true);
    expect(due('lavish', 3, -0.1).due).toBe(false);
    expect(due('lavish', 0.5, 0.1).due).toBe(false);
    expect(due('normal', 0.5, -0.1).due).toBe(false);
  });

  it('the answers: back to normal, frugal, or keep (nothing changes, no forced cut)', () => {
    const e = ev('base.lavish_cut');
    for (const [id, want] of [['normal', 'normal'], ['frugal', 'frugal'], ['keep', 'lavish']] as const) {
      const { s } = due('lavish', -1, -0.2);
      const c = makeCtx(s);
      const text = choice(e, id).resolve!(c as Ctx);
      expect(typeof text).toBe('string');
      expect((s.player.ext!.engine as { lifestyle?: string }).lifestyle).toBe(want);
    }
    // the text carries the real numbers: what was overspent and what the lifestyle cost (TR)
    const { s } = due('lavish', -1, -0.2);
    const c = makeCtx(s);
    const txt = typeof e.text === 'function' ? e.text(c as Ctx) : e.text;
    expect(txt).toContain(c.h.fmt(Math.round(0.2 * col(s))));
    expect(txt).toContain('Gösterişli yaşam gelirle birlikte küçülmez');
  });

  it('the year-in-the-red question offers "give up the lavish lifestyle" only to a lavish household', () => {
    const e = ev('base.debt_cut');
    const s = fresh();
    s.player.money = -col(s);
    style(s, 'normal');
    expect(choice(e, 'normal').hidden!(makeCtx(s) as Ctx)).toBe(true);
    style(s, 'lavish');
    expect(choice(e, 'normal').hidden!(makeCtx(s) as Ctx)).toBe(false);
  });

  it('in play: a lavish low earner is asked within a few years, at most every 4 years', () => {
    const s = fresh(11, 30);
    style(s, 'lavish');
    s.player.jobId = 'barista';
    s.player.money = 0.3 * col(s);
    const asked: number[] = [];
    for (let i = 0; i < 16 && !s.dead; i++) {
      ageUp(s);
      if (s.pending?.eventId === 'base.lavish_cut') {
        asked.push(s.year - s.player.birthYear);
        s.pending = null;
      } else s.pending = null;
      s.player.jobId = 'barista';
    }
    expect(asked.length).toBeGreaterThan(0);
    expect(asked.length).toBeLessThanOrEqual(3);
    for (let i = 1; i < asked.length; i++) expect(asked[i] - asked[i - 1]).toBeGreaterThanOrEqual(4);
  });
});

describe('V2.1 task 8 · adoption without a cash test for an older child', () => {
  it('an older child: the fee as far as the savings go, never into debt; a baby still needs the whole fee', () => {
    const s = fresh();
    const c = makeCtx(s);
    s.player.money = -col(s);
    expect(adoptFee(c, true)).toBe(0);
    expect(adoptsOlder(c)).toBe(true);
    s.player.money = 1000;
    expect(adoptFee(c, true)).toBe(1000);
    s.player.money = 10 * col(s);
    expect(adoptFee(c, true)).toBe(wage(c, 2500));
    expect(adoptFee(c, false)).toBe(wage(c, ADOPT_FEE_BABY));
    const baby = choice(ev('base.adopt'), 'baby');
    s.player.money = wage(c, ADOPT_FEE_BABY) - 1;
    expect(baby.requires!(c as Ctx)).toBe(false);
    expect(choice(ev('base.adopt'), 'older').requires).toBeUndefined();
  });

  it('the family questions (kids, no heir, family name) offer adoption to a household in debt', () => {
    const s = fresh(5, 40);
    s.player.money = -2 * col(s);
    const c = makeCtx(s);
    for (const id of ['base.nudge_kids', 'base.no_heir', 'base.family_name']) expect(choice(ev(id), 'adopt').requires!(c as Ctx)).toBe(true);
  });

  it('adopting in debt: the money never goes further down, the agency is a little stricter', () => {
    let yes = 0;
    let n = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const s = fresh(seed, 40);
      s.player.money = -col(s);
      const before = s.player.money;
      const c = makeCtx(s);
      choice(ev('base.adopt'), 'older').resolve!(c as Ctx);
      expect(s.player.money).toBe(before);
      n++;
      if (s.player.relations.some((r) => r.kind === 'child')) yes++;
    }
    // 0.85 − ADOPT_DEBT_ODDS = 0.70 for a single adopter with a clean record
    expect(yes / n).toBeGreaterThan(0.85 - ADOPT_DEBT_ODDS - 0.2);
    expect(yes / n).toBeLessThan(0.85 + 0.05);
  });
});

describe('V2.1 task 8 · save compatibility', () => {
  it('an old save without a lifestyle is normal, and gets no lavish extras', () => {
    const s = fresh();
    delete ((s.player.ext?.engine ?? {}) as Record<string, unknown>).lifestyle;
    expect(lavishExtra(s.player, col(s), col(s))).toBe(0);
    expect(saved(yearBudget(s.player, 35, lowSalary(s), false, 0, { year: s.year }))).toBeGreaterThanOrEqual(0);
  });
});
