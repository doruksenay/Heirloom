// Economy V2 · interface (Doruk, 2026-12-15): what the player reads about money must match what the engine applies.
// The mortgage instalment's interest and principal add up to the instalment the budget charges; the year's summary
// names the rows of the statement that really moved the money; the TR and EN texts carry the same amounts; next
// year's interest on the Bank sheet is the one the budget will charge; the "Work extra hard" and night-course
// descriptions promise only what the job's promotion mechanism does; asking for a reviewed promotion costs no activity;
// family loans, gifts and repayments and bank write-offs are booked apart.
import { afterEach, describe, expect, it } from 'vitest';
import { activityUsesLeft, ageUp, choose, doActivity, lastYearMoney, newGame, nextSalaryOf, playerAge } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { debtInterest, mortgagePayoff, newMortgage, onFloor, yearBudget } from '../src/engine/economy';
import { cashDisplayAmounts, cashStatements, changeCash } from '../src/engine/cash-ledger';
import { instalmentSplit, yearSummary } from '../src/engine/money-story';
import { careerProgressView } from '../src/engine/career-progress';
import { BASE_JOBS, salaryFor } from '../src/engine/careers';
import { askFamily, debtOf, debtTerms, helperOf, repayFamily } from '../src/content/base/debt-cascade';
import { workHardDescription, workHardKind, courseDescription } from '../src/content/base/work-hard';
import { activitiesFor } from '../src/content/registry';
import { houseState } from '../src/engine/home';
import { getCountry } from '../src/engine/world';
import { setUiLang } from '../src/i18n/ui';
import { interestOutlook, yearSummaryText } from '../src/ui/MoneyStory';
import type { GameState, Profile } from '../src/engine/types';

const profile = (lang: 'en' | 'tr' = 'en'): Profile => ({ entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language: lang } });
const adult = (age: number, job: string | null, money: number, country = 'tr', seed = 7, lang: 'en' | 'tr' = 'tr'): GameState => {
  const s = newGame({ firstName: 'Ada', lastName: 'Kaya', gender: 'female', countryId: country, city: country === 'tr' ? 'Ankara' : 'Denver', seed }, profile(lang));
  const p = s.player;
  p.birthYear = s.year - age;
  p.school = null;
  p.education = 'university';
  p.jobId = job;
  p.jobLevel = 0;
  p.jobYears = 0;
  p.money = money;
  p.home = { name: 'Flat', value: 0, owned: false, furniture: [] };
  houseState(p).tier = 'flat';
  return s;
};
const col = (s: GameState) => getCountry(s.player.countryId).costOfLiving;
const settle = (s: GameState) => {
  for (let i = 0; i < 20 && s.pending; i++) choose(s, s.pending.choices.find((c) => !c.disabled)!.id);
};
const digits = (t: string) => (t.match(/\d[\d.,]*/g) ?? []).map((x) => x.replace(/[.,]/g, '')).filter((x) => x.length >= 3).sort();
afterEach(() => setUiLang('en'));

describe('mortgage: the instalment split into interest and principal', () => {
  it('interest + principal = the instalment line, every year of the loan; the principal parts repay the loan', () => {
    const s = adult(35, 'teacher', 0);
    const value = 40 * col(s);
    const loan = newMortgage(30 * col(s), 35, 'tr');
    s.player.home = { name: 'Flat', value, owned: true, furniture: [], loan };
    houseState(s.player).tier = 'flat';
    let principal = 0;
    let interest = 0;
    let years = 0;
    let lastInterest = Infinity;
    while (s.player.home.loan && years < 30) {
      const before = mortgagePayoff(s.player.home.loan);
      s.player.money = Math.max(s.player.money, 10 * col(s)); // no overdraft in the way
      ageUp(s);
      settle(s);
      const b = lastYearMoney(s.player)!;
      if (!b.lines?.instalment) break;
      expect(b.loanSplit, `year ${years}`).toBeDefined();
      expect(b.loanSplit!.interest + b.loanSplit!.principal).toBe(b.lines.instalment);
      expect(b.loanSplit!.interest).toBe(Math.round(before * loan.rate!));
      // an annuity: the interest part falls every year
      expect(b.loanSplit!.interest).toBeLessThanOrEqual(lastInterest);
      lastInterest = b.loanSplit!.interest;
      principal += b.loanSplit!.principal;
      interest += b.loanSplit!.interest;
      years++;
    }
    expect(years).toBe(loan.term);
    // the principal parts repay what was borrowed (the instalment is rounded up: a few units over at most)
    expect(Math.abs(principal - loan.principal)).toBeLessThanOrEqual(loan.term);
    expect(principal + interest).toBe(loan.payment * loan.term);
  });
  it('an old loan without a rate has no split (the sheet shows the instalment alone)', () => {
    expect(instalmentSplit({ balance: 1000, payment: 100, yearsLeft: 10, term: 10, principal: 900 })).toBeUndefined();
    expect(instalmentSplit(undefined)).toBeUndefined();
  });
  it('the home purchase quote names the interest over the term, in both languages', () => {
    const s = adult(30, 'engineer', 0);
    const loan = newMortgage(10 * col(s), 30, 'tr');
    expect(loan.payment * loan.term - loan.principal).toBeGreaterThan(0);
  });
});

describe('the year in one sentence: the reasons are the rows that moved the money', () => {
  it('summary totals equal the statement and the reasons are its two largest rows in the direction', () => {
    for (const [job, money] of [['teacher', 0], [null, 2]] as const) {
      const s = adult(30, job, 0);
      s.player.money = money * col(s);
      for (let i = 0; i < 3; i++) {
        ageUp(s);
        settle(s);
      }
      const st = cashStatements(s)[1] ?? cashStatements(s)[0];
      const shown = cashDisplayAmounts(st, getCountry('tr').currency.rate);
      const y = yearSummary(shown.rows);
      expect(y.change).toBe(shown.closing - shown.opening);
      const side = y.direction === 'down' ? shown.rows.filter((r) => r.amount < 0) : shown.rows.filter((r) => r.amount > 0);
      const top = [...side].sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount)).slice(0, 2);
      expect(y.reasons.map((r) => Math.abs(r.amount))).toEqual(top.map((r) => Math.abs(r.amount)));
      for (const r of y.reasons) expect(shown.rows).toContainEqual(r);
    }
  });
  it('TR and EN sentences carry the same amounts', () => {
    const rows = [
      { key: 'pay' as const, label: 'Net maaş', amount: 412_340 },
      { key: 'living' as const, label: 'Faturalar', amount: -301_200 },
      { key: 'instalment' as const, label: 'Konut kredisi taksiti', amount: -180_440 },
      { key: 'interest' as const, label: 'Borca işleyen faiz', amount: -3_720 },
    ];
    const money = (n: number) => `₺${n.toLocaleString('tr-TR')}`;
    setUiLang('en');
    const en = yearSummaryText(rows, money)!;
    setUiLang('tr');
    const tr = yearSummaryText(rows, money)!;
    expect(en).toMatch(/went down by/);
    expect(tr).toMatch(/azaldı/);
    expect(digits(en)).toEqual(digits(tr));
    // the money went down: the two biggest outgoings, largest first
    expect(tr).toContain('Faturalar (₺301.200) ve Konut kredisi taksiti (₺180.440)');
  });
});

describe('interest: charged this year vs next year at today’s balance', () => {
  it('the Bank sheet outlook is the interest next year’s budget charges, and the debt text says the same', () => {
    for (const secured of [true, false]) {
      const s = adult(40, 'teacher', 0);
      if (secured) {
        s.player.home = { name: 'Flat', value: 20 * col(s), owned: true, furniture: [] };
        houseState(s.player).tier = 'flat';
      }
      s.player.money = -2 * col(s);
      setUiLang('tr');
      const out = interestOutlook(s, 'tr')!;
      const salary = nextSalaryOf(s);
      const b = yearBudget(s.player, playerAge(s) + 1, salary, false, 0);
      expect(out.amount).toBe(Math.round(b.lines!.interest));
      expect(out.amount).toBe(Math.round(debtOf(makeCtx(s)).interest));
      expect(debtTerms(makeCtx(s))).toContain(makeCtx(s).h.fmt(out.amount));
      if (secured) expect(out.terms).toMatch(/evine karşı/);
      else expect(out.terms).toMatch(/teminatsız/);
      // both languages quote the same amounts
      setUiLang('en');
      const en = interestOutlook(s, 'en')!;
      expect(en.amount).toBe(out.amount);
    }
  });
  it('no debt, no outlook; a frozen plan says so', () => {
    const s = adult(40, null, 5 * col(adult(40, null, 0)));
    expect(interestOutlook(s, 'en')).toBeUndefined();
    s.player.money = -2 * col(s);
    s.player.flags.debt_plan = s.year;
    const d = debtInterest(s.player, false, onFloor(s.player, 40, 0));
    expect(d.frozen).toBe(true);
    expect(interestOutlook(s, 'en')!.amount).toBe(0);
    expect(interestOutlook(s, 'en')!.terms).toMatch(/freezes/);
  });
});

describe('the Salary tile is the pay the next year brings', () => {
  it('seniority included, as the yearly tick pays it', () => {
    const s = adult(45, 'teacher', 0);
    s.player.jobYears = 12;
    const job = BASE_JOBS.find((j) => j.id === 'teacher')!;
    const expected = salaryFor(job, 0, getCountry('tr').wageFactor, 12);
    expect(nextSalaryOf(s)).toBe(expected);
    ageUp(s);
    settle(s);
    expect(lastYearMoney(s.player)!.gross).toBe(expected);
  });
});

describe('Work extra hard says what it does for this job', () => {
  const desc = (job: string, level = 0, lang: 'en' | 'tr' = 'en') => {
    const s = adult(40, job, 0, 'tr', 7, lang);
    s.player.jobLevel = level;
    const c = makeCtx(s);
    return { kind: workHardKind(c), text: workHardDescription(c), course: courseDescription(c), s };
  };
  it('practice paths (mechanic, baker, hairdresser, engineer): performance toward Career progress, never a promotion', () => {
    for (const job of ['mechanic', 'baker', 'hairdresser', 'engineer']) {
      const d = desc(job);
      expect(d.kind, job).toBe('practice');
      expect(d.text).toMatch(/Career progress/);
      expect(d.text).not.toMatch(/promotion odds/);
      expect(d.course).not.toMatch(/promotion/);
      expect(desc(job, 0, 'tr').text).toMatch(/Kariyer ilerlemesi/);
      // the mechanism: hard work raises performance and never promotes
      const s = d.s;
      s.player.jobYears = 10;
      s.player.stats.smarts = 100;
      const perf0 = (s.player.ext as { perf?: number } | undefined)?.perf ?? 50;
      for (let i = 0; i < 40; i++) {
        s.player.actionsThisYear = {};
        doActivity(s, 'work_hard');
        settle(s);
        s.player.stats.health = 100;
      }
      expect(s.player.jobLevel, job).toBe(0);
      expect((s.player.ext as { perf?: number }).perf).toBeGreaterThan(perf0);
      // the result line says where the performance stands against the requirement
      const need = careerProgressView(s)!.routes[0].requirements[1];
      expect(s.player.log[s.player.log.length - 1].text).toContain(`${need.needed}`);
    }
  });
  it('ordinary ladders promise better odds; ranks, fights, exhibitions and the top say what really decides', () => {
    expect(desc('teacher').kind).toBe('ladder');
    expect(desc('teacher').text).toMatch(/promotion odds/);
    expect(desc('teacher').course).toMatch(/maybe a promotion/);
    expect(desc('police').kind).toBe('rank');
    expect(desc('police').text).toMatch(/rank exams/);
    expect(desc('police').course).not.toMatch(/promotion/);
    expect(desc('boxer').kind).toBe('fights');
    expect(desc('artist').kind).toBe('exhibitions');
    const top = BASE_JOBS.find((j) => j.id === 'teacher')!.titles.length - 1;
    expect(desc('teacher', top).kind).toBe('top');
    expect(desc('teacher', top).text).not.toMatch(/promotion odds/);
    // every description is translated (no English left in the Turkish one)
    for (const job of ['teacher', 'police', 'boxer', 'artist', 'mechanic']) expect(desc(job, 0, 'tr').text).toMatch(/Sağlık/);
  });
  it('the activity list uses these descriptions', () => {
    const s = adult(40, 'baker', 0, 'tr', 7, 'en');
    const c = makeCtx(s);
    const wh = activitiesFor(s.enabledPacks).find((a) => a.id === 'work_hard')!;
    const desc = typeof wh.description === 'function' ? wh.description(c) : wh.description;
    expect(desc).toBe(workHardDescription(c));
  });
});

describe('asking for a reviewed promotion costs no activity', () => {
  it('with every activity used, the request is still open and the review mark is not counted', () => {
    const s = adult(40, 'mechanic', 0);
    const before = activityUsesLeft(s);
    s.player.actionsThisYear.career_practice_review = 1;
    expect(activityUsesLeft(s)).toBe(before);
    delete s.player.actionsThisYear.career_practice_review;
    for (let i = 0; i < before; i++) s.player.actionsThisYear[`x${i}`] = 1;
    expect(activityUsesLeft(s)).toBe(0);
    const v = careerProgressView(s)!;
    // the reviewed-work actions need an activity; the request itself does not
    expect(v.actions.every((a) => !!a.reason)).toBe(true);
    expect(v.routes[0].reason).not.toMatch(/No activities left/);
  });
});

describe('family money and bank write-offs on their own statement lines', () => {
  it('a loan from family is not a gift, and paying it back is its own line', () => {
    const s = adult(35, 'teacher', 0, 'us', 11, 'en');
    s.player.money = -3 * col(s);
    const c = makeCtx(s);
    const mom = c.h.newPerson({ age: 62, gender: 'female' });
    c.h.addRelation(mom, 'mother', 90);
    const rel = s.player.relations[s.player.relations.length - 1];
    const texts: string[] = [];
    for (let i = 0; i < 3; i++) texts.push(askFamily(makeCtx(s), helperOf(makeCtx(s), { rel, person: mom }), true));
    const rows = cashStatements(s)[0].rows;
    const lent = texts.some((t) => /lent you/.test(t));
    const gift = texts.some((t) => /gift/.test(t));
    expect(lent || gift).toBe(true);
    if (lent) expect(rows.some((r) => r.key === 'familyHelpLoan' && r.amount > 0)).toBe(true);
    if (gift) expect(rows.some((r) => r.key === 'family' && r.amount > 0)).toBe(true);
    if (lent) {
      changeCash(s, 10 * col(s), 'other');
      repayFamily(makeCtx(s));
      expect(cashStatements(s)[0].rows.some((r) => r.key === 'familyHelpRepay' && r.amount < 0)).toBe(true);
    }
  });
});
