import { describe, expect, it } from 'vitest';
import { ageUp, choose, continueAsChild, doActivity, finishLife, newGame, openEvent } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { findEvent, packNetWorth } from '../src/content/registry';
import { cashStatements } from '../src/engine/cash-ledger';
import { JOB_BOARD_EVENT, applyToJob } from '../src/content/base/job-board';
import {
  FOUND,
  HEIR,
  INTERVIEW,
  OFFER,
  PROJECT,
  STARTUP,
  STORY,
  interviewOdds,
  nextProject,
  softwareLate,
  softwareOnInherit,
  softwarePanel,
  startupMoment,
  startupPanel,
  swLoanFor,
} from '../src/content/base/software';
import { DEBT_HIGH, outageFactor, peekSw, stakeValue, swLegacyOf, swOf, vested, type SwStartup } from '../src/content/base/software-state';
import type { GameState, Lang, Profile } from '../src/engine/types';

// Software engineer pilot (2026-12-14): interview + offer, the big project and tech debt, the small business, the
// heir. Every decision changes money, relationships or the career; the heir inherits the shares, the business, a
// loan and the story.

const profile = (language: Lang): Profile => ({ entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language } });
function grad(lang: Lang = 'en', seed = 7, age = 24): GameState {
  const s = newGame({ firstName: 'Elif', lastName: 'Aydın', gender: 'female', countryId: 'tr', city: 'İzmir', seed }, profile(lang));
  s.lang = lang;
  s.year = s.player.birthYear + age;
  const p = s.player;
  p.school = null;
  p.education = 'university';
  p.major = 'engineering';
  p.stats = { ...p.stats, smarts: 76, health: 80, happiness: 70 };
  p.money = 50_000;
  return s;
}
function engineer(lang: Lang = 'en', seed = 7): GameState {
  const s = grad(lang, seed, 30);
  makeCtx(s).h.setJob('engineer');
  s.player.jobLevel = 1;
  s.player.jobYears = 3;
  return s;
}
const clone = (s: GameState): GameState => JSON.parse(JSON.stringify(s));
const rows = (s: GameState, key: string) => cashStatements(s).flatMap((y) => y.rows.filter((r) => r.key === key));
const addPartner = (s: GameState) => {
  const c = makeCtx(s);
  const q = c.h.newPerson({ age: 30, gender: 'male' });
  c.h.addRelation(q, 'spouse', 70);
  return q.id;
};
const closeness = (s: GameState, id: string) => s.player.relations.find((r) => r.personId === id)!.closeness;
const applyEngineer = (s: GameState) => {
  openEvent(s, findEvent(JOB_BOARD_EVENT)!.def);
  const ch = applyToJob(s, 'engineer');
  expect(ch).toBeTruthy();
  choose(s, ch!);
};
const open = (s: GameState, id: string) => {
  expect(openEvent(s, findEvent(id)!.def)).toBe(true);
};
const biz = (s: GameState, over: Partial<SwStartup> = {}): SwStartup => {
  const st: SwStartup = { uid: 'u1', idea: 0, name: 0, founded: s.year - 4, mode: 'side', customers: 10, cash: 0, debt: 10, next: s.year, peak: 10, ...over };
  swOf(s.player).startup = st;
  return st;
};

describe('software pilot: interview and offer', () => {
  it('an engineering application opens the technical interview instead of hiring on a dice roll', () => {
    const s = grad();
    applyEngineer(s);
    expect(s.player.jobId).toBeNull();
    expect(s.pending?.eventId).toBe(INTERVIEW);
    expect(peekSw(s.player)?.apply).toBe(0);
  });

  it('how you prepare changes the odds, a referral needs a close friend, and the course is paid for', () => {
    const s = grad();
    applyEngineer(s);
    const c = makeCtx(s);
    expect(interviewOdds(c, 'referral')).toBeGreaterThan(interviewOdds(c, 'algo'));
    expect(interviewOdds(c, 'portfolio')).toBeLessThan(interviewOdds(c, 'course')); // nothing built yet
    expect(s.pending!.choices.find((x) => x.id === 'referral')!.disabled).toBe(true);
    const before = s.player.money;
    choose(s, 'course');
    expect(s.player.money).toBeLessThan(before + 1);
    expect(rows(s, 'education').some((r) => r.amount < 0)).toBe(true);
  });

  it('signing bonus pays now (work row); shares pay nothing now and vest over four years', () => {
    let got = 0;
    for (let seed = 1; seed < 40 && got < 1; seed++) {
      const s = grad('en', seed);
      applyEngineer(s);
      choose(s, 'course');
      if (s.pending?.eventId !== OFFER) continue;
      got++;
      const a = clone(s);
      const b = clone(s);
      const m = s.player.money;
      choose(a, 'bonus');
      choose(b, 'equity');
      expect(a.player.jobId).toBe('engineer');
      expect(b.player.jobId).toBe('engineer');
      expect(a.player.money).toBeGreaterThan(m);
      expect(rows(a, 'work').some((r) => r.amount > 0)).toBe(true);
      expect(b.player.money).toBe(m);
      const st = peekSw(b.player)!.stake!;
      expect(vested(st, b.year)).toBe(0);
      expect(vested(st, b.year + 2)).toBe(0.5);
      expect(vested(st, b.year + 9)).toBe(1);
    }
    expect(got).toBe(1);
  });
});

describe('software pilot: the big project and tech debt', () => {
  it('projects rotate through kinds not yet done in this life', () => {
    const sw = { debt: 20, shipped: 0, failed: 0, proj: 2, done: [5] };
    const k = nextProject(sw);
    expect(k).not.toBe(2);
    expect(k).not.toBe(5);
  });

  it('cut, crunch and refactor leave different debt, health and home life', () => {
    const s = engineer();
    const pid = addPartner(s);
    swOf(s.player).debt = 50;
    swOf(s.player).next = s.year;
    expect(softwareLate(makeCtx(s))).toBe(PROJECT);
    open(s, PROJECT);
    const out = (['cut', 'crunch', 'refactor'] as const).map((id) => {
      const g = clone(s);
      choose(g, id);
      return { id, debt: peekSw(g.player)!.debt, health: g.player.stats.health, close: closeness(g, pid), next: peekSw(g.player)!.next };
    });
    const [cut, crunch, refactor] = out;
    expect(crunch.debt).toBeGreaterThan(cut.debt);
    expect(refactor.debt).toBeLessThan(cut.debt);
    expect(crunch.health).toBeLessThan(cut.health);
    expect(crunch.close).toBeLessThan(cut.close);
    for (const o of out) expect(o.next).toBe(s.year + 2);
  });

  it('every outcome says why', () => {
    const s = engineer();
    swOf(s.player).next = s.year;
    open(s, PROJECT);
    choose(s, 'cut');
    expect(s.player.log[s.player.log.length - 1].text).toMatch(/Why: /);
  });

  it('tech debt makes the 3 a.m. outage likelier and crashes a heavy project', () => {
    const s = engineer();
    expect(outageFactor(s.player)).toBe(1);
    swOf(s.player).debt = 100;
    expect(outageFactor(s.player)).toBe(3);
    let crashes = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const g = engineer('en', seed);
      swOf(g.player).debt = 95;
      swOf(g.player).next = g.year;
      open(g, PROJECT);
      choose(g, 'crunch');
      if (peekSw(g.player)!.crash === g.year) crashes++;
    }
    expect(crashes).toBeGreaterThan(5);
    expect(DEBT_HIGH).toBe(60);
  });

  it('tech debt grows every year in the job and the panel shows it', () => {
    const s = engineer();
    swOf(s.player).debt = 30;
    swOf(s.player).next = s.year + 5;
    ageUp(s);
    expect(peekSw(s.player)!.debt).toBeGreaterThan(30);
    const panel = softwarePanel(s)!;
    expect(panel.rows.map((r) => r.label)).toContain('Tech debt');
  });
});

describe('software pilot: the small business', () => {
  it('is offered only to someone who knows the trade and has no Boss company', () => {
    const s = grad();
    doActivity(s, 'sw_found');
    expect(s.pending?.eventId).not.toBe(FOUND);
    const e = engineer();
    doActivity(e, 'sw_found');
    expect(e.pending?.eventId).toBe(FOUND);
    const b = engineer();
    (b.player.ext ??= {}).boss = { company: { name: 'X' } };
    doActivity(b, 'sw_found');
    expect(b.pending?.eventId).not.toBe(FOUND);
  });

  it('evenings keep the job; full time quits it; the loan puts a yearly instalment on the founder', () => {
    const s = engineer();
    s.player.money = 400_000;
    doActivity(s, 'sw_found');
    const side = clone(s);
    const full = clone(s);
    const loan = clone(s);
    choose(side, 'side');
    choose(full, 'full');
    choose(loan, 'loan');
    expect(side.player.jobId).toBe('engineer');
    expect(peekSw(side.player)!.startup!.mode).toBe('side');
    expect(rows(side, 'companyCapital').some((r) => r.amount < 0)).toBe(true);
    expect(full.player.jobId).toBeNull();
    expect(peekSw(full.player)!.startup!.mode).toBe('full');
    expect(loan.player.jobId).toBeNull();
    const l = peekSw(loan.player)!.startup!.loan!;
    expect(l.payment).toBe(swLoanFor(l.principal, 'tr').payment);
    const m = loan.player.money;
    ageUp(loan);
    while (loan.pending) choose(loan, loan.pending.choices.find((x) => !x.disabled)!.id);
    expect(rows(loan, 'loan').some((r) => r.amount <= -l.payment + 1)).toBe(true);
    expect(loan.player.money).toBeLessThan(m + 1_000_000);
  });

  it('a loss is covered from the founder’s pocket; a profit above the reserve is paid out', () => {
    const s = engineer();
    s.player.money = 100_000;
    biz(s, { customers: 0, cash: 0, next: s.year + 9 });
    ageUp(s);
    expect(rows(s, 'companyCapital').some((r) => r.amount < 0)).toBe(true);
    expect(peekSw(s.player)!.startup!.lossYears).toBe(1);
    const g = engineer();
    biz(g, { customers: 15, cash: 0, next: g.year + 9 });
    ageUp(g);
    expect(rows(g, 'companyDistribution').some((r) => r.amount > 0)).toBe(true);
  });

  it('the yearly question follows the business: customers, trouble, an offer', () => {
    const s = engineer();
    const c = makeCtx(s);
    expect(startupMoment(c, biz(s, { founded: s.year - 1, customers: 2 }))).toBe('customers');
    expect(startupMoment(c, biz(s, { founded: s.year - 4, customers: 5, lossYears: 2 }))).toBe('crunch');
    expect(startupMoment(c, biz(s, { founded: s.year - 4, customers: 15 }))).toBe('offer');
    expect(startupMoment(c, biz(s, { founded: s.year - 4, customers: 10 }))).toBe('grow');
  });

  it('selling pays the price (companySale) and clears the loan first; closing leaves the loan to pay', () => {
    const s = engineer();
    s.player.money = 10_000;
    const st = biz(s, { customers: 15, loan: swLoanFor(5000, 'tr') });
    open(s, STARTUP);
    const sold = clone(s);
    choose(sold, 'sell');
    expect(rows(sold, 'companySale').some((r) => r.amount > 0)).toBe(true);
    expect(rows(sold, 'loan').some((r) => r.amount < 0)).toBe(true);
    expect(peekSw(sold.player)!.startup).toBeUndefined();
    expect(peekSw(sold.player)!.loan).toBeUndefined();
    expect(peekSw(sold.player)!.ended!.end).toBe('sold');
    const t = engineer();
    biz(t, { customers: 5, lossYears: 2, loan: swLoanFor(5000, 'tr') });
    open(t, STARTUP);
    choose(t, 'close');
    expect(peekSw(t.player)!.loan!.balance).toBeGreaterThan(0);
    expect(peekSw(t.player)!.ended!.end).toBe('closed');
    expect(st.uid).toBe('u1');
  });

  it('the Business panel shows the books and the Boss pack teaser', () => {
    const s = engineer();
    biz(s, { loan: swLoanFor(5000, 'tr') });
    const p = startupPanel(s)!;
    expect(p.group).toBe('Business');
    expect(p.rows.map((r) => r.label)).toEqual(expect.arrayContaining(['Customers', 'Company account', 'Bank loan']));
    expect(p.note).toMatch(/Boss pack/);
  });
});

describe('software pilot: the heir', () => {
  it('the shares, the business and its loan go to the heir, who decides; the story is kept', () => {
    const s = engineer();
    const sw = swOf(s.player);
    sw.built = { kind: 1, year: s.year - 3 };
    sw.stake = { firm: 0, grant: 10_000, mult: 1.2, since: s.year - 6 };
    biz(s, { loan: swLoanFor(5000, 'tr') });
    expect(packNetWorth(s)).toBeGreaterThan(0);
    const c = makeCtx(s);
    const kid = c.h.newPerson({ age: 25, lastName: s.player.lastName });
    c.h.addRelation(kid, 'child', 80);
    finishLife(s);
    continueAsChild(s, kid.id);
    const h = peekSw(s.player)!;
    expect(h.startup?.family).toEqual(['Elif']);
    expect(h.startup?.loan).toBeTruthy();
    expect(h.stake?.inherited).toBe(true);
    expect(swLegacyOf(s.player)[0]).toMatchObject({ name: 'Elif', built: 1, startup: { end: 'running' } });
    // the heir's question opens straight away (the business first, then the shares)
    expect(s.pending?.eventId).toBe(HEIR);
    expect(s.pending!.choices.filter((x) => !x.disabled).map((x) => x.id)).toEqual(['run', 'sell_biz', 'close_biz']);
    const sold = clone(s);
    choose(sold, 'sell_biz');
    expect(rows(sold, 'companySale').some((r) => r.amount > 0)).toBe(true);
    expect(peekSw(sold.player)!.startup).toBeUndefined();
    choose(s, 'run');
    expect(peekSw(s.player)!.startup!.heirAsked).toBe(true);
    // the shares wait for their own answer
    expect(softwareLate(makeCtx(s))).toBe(HEIR);
  });

  it('a closed business’s loan reaches the heir, who answers at 16; a child hears the story between 8 and 14', () => {
    const s = engineer();
    const sw = swOf(s.player);
    sw.loan = swLoanFor(8000, 'tr');
    sw.ended = { name: 1, idea: 2, peak: 12, end: 'closed', year: s.year - 1 };
    const c = makeCtx(s);
    const kid = c.h.newPerson({ age: 9, lastName: s.player.lastName });
    c.h.addRelation(kid, 'child', 80);
    finishLife(s);
    continueAsChild(s, kid.id);
    expect(peekSw(s.player)!.loan!.balance).toBeGreaterThan(0);
    expect(s.pending?.eventId).not.toBe(HEIR); // too young
    let story = false;
    let heir = false;
    for (let y = 0; y < 8; y++) {
      ageUp(s);
      while (s.pending) {
        if (s.pending.eventId === STORY) story = true;
        if (s.pending.eventId === HEIR) {
          heir = true;
          expect(s.year - s.player.birthYear).toBeGreaterThanOrEqual(16);
          expect(s.pending.choices.map((x) => x.id)).toEqual(expect.arrayContaining(['pay_off', 'instalments']));
        }
        choose(s, s.pending.choices.find((x) => !x.disabled)!.id);
      }
    }
    expect(story).toBe(true);
    expect(heir).toBe(true);
  });

  it('nothing to hand on writes nothing; an older save without a record plays on', () => {
    const s = engineer();
    const next = clone(s).player;
    expect(softwareOnInherit(s.player, next, s)).toBeUndefined();
    expect(swLegacyOf(next)).toEqual([]);
    const old = engineer();
    delete (old.player.ext as Record<string, unknown> | undefined)?.software;
    const back = clone(old);
    for (let y = 0; y < 3; y++) {
      ageUp(back);
      while (back.pending) choose(back, back.pending.choices.find((x) => !x.disabled)!.id);
    }
    expect(back.player.ext?.software).toBeTruthy();
  });

  it('a state with shares, a business and a loan round-trips through JSON', () => {
    const s = engineer();
    swOf(s.player).stake = { firm: 2, grant: 1000, mult: 1.1, since: s.year - 2 };
    biz(s, { loan: swLoanFor(5000, 'tr') });
    const back = clone(s);
    expect(peekSw(back.player)).toEqual(peekSw(s.player));
    expect(stakeValue(peekSw(back.player)!.stake, back.year)).toBe(stakeValue(peekSw(s.player)!.stake, s.year));
  });
});

describe('software pilot: both languages', () => {
  it('every new event renders in Turkish and English', () => {
    for (const lang of ['tr', 'en'] as Lang[]) {
      const s = engineer(lang);
      s.player.money = 400_000;
      swOf(s.player).next = s.year;
      swOf(s.player).stake = { firm: 1, grant: 1000, mult: 1, since: s.year - 1, inherited: true, family: ['Ali'] };
      (s.player.ext as Record<string, unknown>).swLegacy = [{ name: 'Ali', built: 3, builtYear: 2040, year: 2050 }];
      for (const id of [INTERVIEW, PROJECT, FOUND, STORY, HEIR]) {
        swOf(s.player).apply = 0;
        expect(openEvent(s, findEvent(id)!.def), id).toBe(true);
        const p = s.pending!;
        expect(p.title.length, id).toBeGreaterThan(3);
        expect(p.body.length, id).toBeGreaterThan(20);
        if (lang === 'tr') expect(p.body, id).toMatch(/[ığüşöçİ]/);
        s.pending = null;
      }
      swOf(s.player).apply = 0;
      open(s, OFFER);
      expect(s.pending!.body).toMatch(lang === 'tr' ? /ortaklık payı/ : /share/);
    }
  });
});
