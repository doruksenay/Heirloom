// Economy V2, P0 (Doruk, 2026-12-15): unemployment, debt and economic collapse. Every rule of the debt area:
// interest on debt the home covers, means-tested benefits that fall with the length of a spell, the floor that keeps
// the basics, the debt cascade (each stage reachable, each with choices), family help that weakens with every ask,
// bankruptcy and the fresh start, re-entry after a long gap, the first-debt text matching what is charged, old saves.
import { describe, expect, it } from 'vitest';
import { ageUp, choose, newGame, openEvent, watchDebt } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { findEvent } from '../src/content/registry';
import { houseState } from '../src/engine/home';
import { getCountry } from '../src/engine/world';
import {
  ASSET_TEST, HARDSHIP_BASICS, HOME_LTV, OVERDRAFT_FREE, PLAN_RATE, benefitShare, debtInterest, homeEquity, mortgageRate, safetyNet, securedRate,
  unsecuredRate, yearBudget,
} from '../src/engine/economy';
import { CREDIT_BLOCK_YEARS, econOf, econStatus, reachStage, reentryOffer, reentryRisk } from '../src/engine/econ-status';
import { askFamily, debtNudge, debtOf, fileBankruptcy, helperOf, helpWillingness } from '../src/content/base/debt-cascade';
import { homePurchaseQuote } from '../src/content/base/activities-home';
import type { GameState, Profile } from '../src/engine/types';

const profile = (lang: 'en' | 'tr' = 'en'): Profile => ({ entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language: lang } });
const adult = (age: number, job: string | null, money: number, country = 'us', seed = 11, lang: 'en' | 'tr' = 'en'): GameState => {
  const s = newGame({ firstName: 'Ada', lastName: 'Stone', gender: 'female', countryId: country, city: country === 'tr' ? 'Ankara' : 'Denver', seed }, profile(lang));
  const p = s.player;
  p.birthYear = s.year - age;
  p.school = null;
  p.education = 'highschool';
  p.jobId = job;
  p.jobLevel = 0;
  p.jobYears = 0;
  p.money = money;
  p.home = { name: 'Flat', value: 0, owned: false, furniture: [] };
  houseState(p).tier = 'flat';
  return s;
};
const own = (s: GameState, value: number) => {
  s.player.home = { name: 'Flat', value, owned: true, furniture: [] };
  houseState(s.player).tier = 'flat';
};
const col = (s: GameState) => getCountry(s.player.countryId).costOfLiving;
const visible = (s: GameState) => s.pending!.choices.filter((c) => !c.disabled);

describe('interest: debt the home covers is a loan against the home', () => {
  it('charges the mortgage rate on the secured part and more on the rest; a small overdraft is free', () => {
    const s = adult(40, 'teacher', 0);
    own(s, 10 * col(s));
    const p = s.player;
    p.money = -3 * col(s);
    const d = debtInterest(p, true);
    expect(d.free).toBe(OVERDRAFT_FREE * col(s));
    expect(d.secured).toBeCloseTo(3 * col(s) - d.free);
    expect(d.unsecured).toBe(0);
    expect(d.interest).toBeCloseTo(d.secured * securedRate('us'));
    const b = yearBudget(p, 40, 50_000, false, 0);
    expect(b.lines!.interest).toBeGreaterThan(0);
    expect(b.lines!.interest).toBeCloseTo(d.interest);
    // beyond HOME_LTV of the equity it is unsecured, at a higher rate
    p.money = -9 * col(s);
    const d2 = debtInterest(p, true);
    expect(d2.secured).toBeCloseTo(HOME_LTV * homeEquity(p.home));
    expect(d2.unsecured).toBeGreaterThan(0);
    expect(unsecuredRate('us')).toBeGreaterThan(securedRate('us'));
    expect(unsecuredRate('tr')).toBeGreaterThan(mortgageRate('tr'));
    p.money = -0.04 * col(s);
    expect(debtInterest(p, true).interest).toBe(0);
  });
  it('a repayment plan caps the rate, and freezes it in a year without work', () => {
    const s = adult(40, null, -2 * col(s0()));
    s.player.flags.debt_plan = s.year;
    expect(debtInterest(s.player, true).unsecuredRate).toBe(PLAN_RATE);
    expect(debtInterest(s.player, false).interest).toBe(0);
  });
});
function s0() {
  return adult(40, null, 0);
}

describe('the first-debt text says what is really charged (web test: Begüm Koç)', () => {
  it('an 18-year-old heir in the family flat with no income: upkeep is named, the interest is the one charged', () => {
    const s = adult(19, null, 0, 'tr', 21, 'tr');
    own(s, Math.round(120_000 * (col(s) / 17_000)));
    const p = s.player;
    // a year of upkeep with no income, as the web test showed (₺36K)
    ageUp(s);
    while (s.pending) choose(s, visible(s)[0].id);
    p.money = Math.min(p.money, -0.12 * col(s));
    const c = makeCtx(s);
    const d = debtOf(c);
    (p.ext!.engine as { debtWarned?: boolean }).debtWarned = false;
    watchDebt(c);
    const line = p.log[p.log.length - 1].text;
    expect(line).toMatch(/eksiye düştü/);
    expect(line).not.toMatch(/Borç faiziyle büyür/);
    expect(line).toContain('evine karşı');
    expect(line).toContain(c.h.fmt(Math.round(d.interest)));
    expect(d.interest).toBeGreaterThan(0);
    // next year the budget charges exactly that interest
    ageUp(s);
    const b = (p.ext!.engine as { budget: { lines: { interest: number } } }).budget;
    expect(Math.abs(b.lines.interest - Math.round(d.interest))).toBeLessThanOrEqual(1);
  });
  it('no longer says "grows with interest" when nothing is charged', () => {
    const s = adult(30, null, 0);
    s.player.flags.debt_plan = s.year;
    s.player.money = -0.5 * col(s);
    watchDebt(makeCtx(s));
    const line = s.player.log[s.player.log.length - 1].text;
    expect(line).toMatch(/in the red for the first time/);
    expect(line).not.toMatch(/grows with interest/);
    expect(line).toMatch(/freezes the interest/);
  });
});

describe('unemployment: support by country, household and spell; the floor keeps the basics', () => {
  it('benefits fall after the first years, and differ by country', () => {
    expect(benefitShare('tr', 0)).toBeGreaterThan(benefitShare('tr', 3));
    expect(benefitShare('de', 3)).toBeGreaterThan(benefitShare('us', 3));
    const s = adult(40, null, 5 * col(s0()));
    const first = yearBudget(s.player, 40, 0, false, 0).support;
    econOf(s.player).jobless = 5;
    const later = yearBudget(s.player, 40, 0, false, 0).support;
    expect(later).toBeLessThan(first);
    // a partner's earnings count: less support; children raise it
    expect(yearBudget(s.player, 40, 0, true, 0).support).toBeLessThan(later);
    expect(yearBudget(s.player, 40, 0, false, 2).support).toBeGreaterThan(later);
  });
  it('a long-term jobless renter with no savings lives on less, but the basics are covered', () => {
    const s = adult(45, null, 0);
    econOf(s.player).jobless = 10;
    const b = yearBudget(s.player, 45, 0, false, 0);
    expect(b.hardship).toBe(true);
    expect(b.cost).toBeLessThanOrEqual(HARDSHIP_BASICS * col(s) + 1);
    const net = safetyNet(s.player, 45, b);
    expect(b.pay + b.support + net - b.cost).toBeGreaterThanOrEqual(-1);
    // with savings the same household spends its savings first: no top-up
    s.player.money = 2 * col(s);
    const rich = yearBudget(s.player, 45, 0, false, 0);
    expect(rich.hardship).toBeFalsy();
    expect(safetyNet(s.player, 45, rich)).toBe(0);
    expect(rich.support + 0 - rich.cost).toBeLessThan(0);
  });
  it('an owner with real equity draws on the home first (asset test), and pays interest on it', () => {
    const s = adult(45, null, 0);
    own(s, 10 * col(s));
    const b = yearBudget(s.player, 45, 0, false, 0);
    expect(homeEquity(s.player.home)).toBeGreaterThan(ASSET_TEST * col(s));
    expect(safetyNet(s.player, 45, b)).toBe(0);
    expect(b.pay + b.support - b.cost).toBeLessThan(0);
  });
  it('living on the floor caps unsecured interest: no spiral', () => {
    const s = adult(45, null, -3 * col(s0()));
    const d = debtOf(makeCtx(s));
    expect(d.floor).toBe(true);
    expect(d.unsecuredRate).toBe(PLAN_RATE);
  });
});

describe('the debt cascade: every stage is reachable and gives choices', () => {
  const open = (s: GameState, id: string) => {
    expect(openEvent(s, findEvent(id)!.def)).toBe(true);
    expect(s.pending!.eventId).toBe(id);
    return visible(s);
  };
  it('2: a year in the red brings the spending question', () => {
    const s = adult(35, 'teacher', -0.5 * col(s0()));
    econOf(s.player).debtSince = s.year - 1;
    expect(debtNudge(makeCtx(s), true)).toBe('base.debt_cut');
    const ch = open(s, 'base.debt_cut');
    expect(ch.map((c) => c.id)).toEqual(['frugal', 'belt', 'carry']);
    choose(s, 'belt');
    expect(s.player.flags.debt_belt).toBeDefined();
    expect(econStatus(s.player).stage).toBe(2);
  });
  it('3: the bank letter states the terms and offers a plan, selling, family and the drawer', () => {
    const s = adult(35, 'teacher', -2 * col(s0()));
    expect(debtNudge(makeCtx(s), true)).toBe('base.debt_letter');
    const d = debtOf(makeCtx(s));
    const ch = open(s, 'base.debt_letter');
    expect(ch.map((c) => c.id)).toContain('plan');
    expect(ch.map((c) => c.id)).toContain('ignore');
    expect(s.pending!.body).toContain(makeCtx(s).h.fmt(Math.round(d.interest)));
    choose(s, 'plan');
    expect(s.player.flags.debt_plan).toBeDefined();
    expect(econStatus(s.player).stage).toBe(3);
  });
  it('4 and 5: after the letter, family and things to sell, with a price on each', () => {
    const s = adult(35, 'teacher', -2 * col(s0()));
    reachStage(s.player, 3, s.year);
    const c = makeCtx(s);
    c.h.addRelation(c.h.newPerson({ age: 62, gender: 'female' }), 'mother', 80);
    (s.player.ext ??= {}).assets = [{ kind: 'gold', price: 2000, year: s.year - 5, seed: 3 }];
    expect(debtNudge(makeCtx(s), false)).toBe('base.debt_sell');
    const sell = open(s, 'base.debt_sell');
    expect(sell.map((x) => x.id)).toEqual(['things', 'keep']);
    expect(sell[0].label).toMatch(/about/);
    choose(s, 'things');
    expect((s.player.ext!.assets as unknown[]).length).toBe(0);
    expect(debtNudge(makeCtx(s), false)).toBe('base.debt_family');
    const fam = open(s, 'base.debt_family');
    expect(fam.map((x) => x.id)).toContain('ask0');
    expect(fam.map((x) => x.id)).toContain('none');
    expect(fam.some((x) => /mother: (comfortable|getting by|struggling)/.test(x.label))).toBe(true);
  });
  it('6: an owner whose loan against the home is too heavy is asked about the home', () => {
    const s = adult(50, null, 0);
    own(s, 4 * col(s));
    s.player.money = -3 * col(s);
    reachStage(s.player, 3, s.year - 1);
    expect(debtNudge(makeCtx(s), false)).toBe('base.debt_home');
    const ch = open(s, 'base.debt_home');
    expect(ch.map((x) => x.id)).toEqual(['sell_flat', 'sell_studio', 'stay']);
    choose(s, 'sell_studio');
    expect(s.player.home.owned).toBe(false);
    expect(s.player.money).toBeGreaterThan(-0.1 * col(s));
  });
  it('7: bankruptcy only when nothing is left, the home is gone and the debt cannot be carried', () => {
    const s = adult(45, null, -4 * col(s0()));
    const e = econOf(s.player);
    reachStage(s.player, 3, s.year - 2);
    e.insolvent = 1;
    expect(debtNudge(makeCtx(s), false)).not.toBe('base.debt_bankrupt');
    e.insolvent = 2;
    expect(debtNudge(makeCtx(s), false)).toBe('base.debt_bankrupt');
    // a home with equity: sell it first
    own(s, 10 * col(s));
    expect(debtNudge(makeCtx(s), false)).not.toBe('base.debt_bankrupt');
    s.player.home = { name: 'Flat', value: 0, owned: false, furniture: [] };
    const ch = open(s, 'base.debt_bankrupt');
    expect(ch.map((x) => x.id)).toEqual(['file', 'keep']);
    choose(s, 'file');
    expect(s.player.money).toBe(0);
    expect(econStatus(s.player).bankruptcies).toBe(1);
    expect(econStatus(s.player).creditBlockedUntil).toBe(s.year + CREDIT_BLOCK_YEARS);
  });
});

describe('bankruptcy and the fresh start', () => {
  it('blocks credit, and a bankrupt adult with a job is worth something again within a few years', () => {
    const s = adult(35, 'electrician', -5 * col(s0()));
    fileBankruptcy(makeCtx(s));
    expect(s.player.flags.credit_blocked).toBeDefined();
    s.player.money = 0.5 * col(s);
    expect(homePurchaseQuote(makeCtx(s), 'studio')).toBeUndefined();
    s.player.money = 0;
    let recovered: number | undefined;
    for (let i = 0; i < 12 && !s.dead; i++) {
      ageUp(s);
      while (s.pending) choose(s, visible(s)[visible(s).length - 1].id);
      if (!s.player.jobId && !s.dead) makeCtx(s).h.setJob('electrician');
      recovered = econStatus(s.player).recoveryYears;
      if (recovered !== undefined) break;
    }
    expect(recovered).toBeDefined();
    expect(recovered!).toBeLessThanOrEqual(8);
    expect(s.player.log.some((l) => /fresh start/.test(l.text))).toBe(true);
  });
});

describe('family help weakens with every ask', () => {
  it('willingness falls with each ask and with an unpaid loan; a struggling household says no', () => {
    const s = adult(35, 'teacher', -2 * col(s0()));
    const c = makeCtx(s);
    const mom = c.h.newPerson({ age: 62, gender: 'female' });
    c.h.addRelation(mom, 'mother', 80);
    const r = { rel: s.player.relations[s.player.relations.length - 1], person: mom };
    const h0 = helperOf(c, r);
    const w0 = helpWillingness(h0, 0);
    econOf(s.player).help = { [mom.id]: { n: 2, y: s.year - 1 } };
    const w2 = helpWillingness(helperOf(c, r), 2);
    expect(w2).toBeLessThan(w0);
    econOf(s.player).help = { [mom.id]: { n: 2, y: s.year - 1, owed: 1000 } };
    expect(helpWillingness(helperOf(c, r), 2)).toBeLessThan(w2);
    expect(helpWillingness({ ...h0, band: 'struggling' }, 0)).toBeLessThan(w0);
  });
  it('asking again and again costs closeness and is remembered', () => {
    const s = adult(35, 'teacher', -3 * col(s0()));
    const c = makeCtx(s);
    const mom = c.h.newPerson({ age: 62, gender: 'female' });
    c.h.addRelation(mom, 'mother', 90);
    const rel = s.player.relations[s.player.relations.length - 1];
    const before = rel.closeness;
    for (let i = 0; i < 4; i++) askFamily(makeCtx(s), helperOf(makeCtx(s), { rel, person: mom }));
    expect(econOf(s.player).help![mom.id].n).toBe(4);
    expect(rel.closeness).toBeLessThan(before);
  });
});

describe('re-entry after a long gap', () => {
  it('the risk grows with the gap and falls with experience and a degree', () => {
    expect(reentryRisk(1, 0, false, false)).toBe(0);
    expect(reentryRisk(4, 0, false, false)).toBeGreaterThan(reentryRisk(2, 0, false, false));
    expect(reentryRisk(4, 15, true, false)).toBeLessThan(reentryRisk(4, 15, false, false));
    expect(reentryRisk(4, 0, false, true)).toBeLessThan(reentryRisk(4, 0, false, false));
  });
  it('the offer is fixed for the year and the job, and about as often lower as the risk says', () => {
    const s = adult(40, null, 0);
    econOf(s.player).jobless = 4;
    const a = reentryOffer(s.player, s.year, 'teacher', 1, 0, false, false);
    expect(reentryOffer(s.player, s.year, 'teacher', 1, 0, false, false)).toEqual(a);
    let low = 0;
    for (let y = 0; y < 400; y++) if (reentryOffer(s.player, s.year + y, 'teacher', 1, 0, false, false).cut > 0) low++;
    expect(low / 400).toBeGreaterThan(reentryRisk(4, 0, false, false) - 0.08);
    expect(low / 400).toBeLessThan(reentryRisk(4, 0, false, false) + 0.08);
  });
});

describe('old saves', () => {
  it('a save without the new fields loads and plays a year', () => {
    const s = adult(40, 'teacher', -0.3 * col(s0()));
    (s.player.ext ??= {}).econ = { service: 12 };
    const json = JSON.parse(JSON.stringify(s)) as GameState;
    expect(econStatus(json.player)).toMatchObject({ bankruptcies: 0, stage: 0, joblessYears: 0, negCashYears: 0 });
    ageUp(json);
    expect(econStatus(json.player).negCashYears).toBeGreaterThanOrEqual(0);
    expect((json.player.ext!.econ as { service: number }).service).toBe(13);
  });
});
