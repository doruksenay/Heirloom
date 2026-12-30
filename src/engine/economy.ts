import { ownsJobBusiness } from './income-groups';
import type { Home, Mortgage, Player } from './types';
import { getCountry } from './world';
import { currentTier } from './home';
import { playerUpkeep } from './housing';
import { econOf, type EconExt } from './econ-status';

/**
 * The yearly household budget. All amounts are game (US-baseline) dollars per year.
 *
 * - Take-home pay is 75% of the gross salary.
 * - Living costs: the country's cost of living, shared with a partner, plus children, plus
 *   lifestyle: households spend part of whatever they earn above the basics.
 * - Retirees get a pension by years of service and last salary (round 7, see pensionFor), never below a minimum
 *   pension. From 70, care and medicine cost more each year.
 * - Round 7: a household saves more while its savings are below a year of living costs; low pay is topped up to the
 *   basic costs; a young adult with a wage in the parents' home chips in; mortgages carry the country's real rate.
 * - Safety net: an adult without a job who is already in debt gets enough help to cover the year,
 *   so debt does not snowball.
 * - On top (round 2, so fortunes do not snowball over generations): spending grows with savings
 *   (WEALTH_SPEND), an owned home costs upkeep and property tax (HOME_UPKEEP), and debt the home
 *   does not cover pays interest (DEBT_RATE). Estates are taxed and split between children (game.ts).
 */
export const NET_PAY = 0.75;
/** Yearly upkeep and property tax of an owned home, as a share of its value. */
export const HOME_UPKEEP = 0.012;
/**
 * Upkeep relief: the value-based upkeep is capped at the larger of this share of the country's cost of living and
 * HOME_UPKEEP_INCOME of the household's income. A home that grew in value over generations (booms, renovations)
 * no longer drains an ordinary family or a pensioner into debt, while a high earner in a mansion still pays in full.
 */
export const HOME_UPKEEP_FLOOR = 0.12;
export const HOME_UPKEEP_INCOME = 0.08;

/**
 * The round-2 value-based upkeep with its relief cap. Kept for old callers; the budget uses housing.ts playerUpkeep
 * (housing V2: tax on the value, maintenance on the building, deferred maintenance wears the building).
 */
export function homeUpkeep(value: number, income: number, costOfLiving: number): number {
  return Math.min(HOME_UPKEEP * Math.max(0, value), Math.max(HOME_UPKEEP_FLOOR * costOfLiving, HOME_UPKEEP_INCOME * income));
}
/** Share of take-home pay above the basic cost of living that the household spends anyway. */
export const LIFESTYLE_SHARE = 0.85;
/**
 * The same share for a household in debt: it cuts back and pays down what it owes (review item 6: with 85% of every
 * spare coin spent, 5% interest outgrew the repayments and a working life could sink for decades).
 */
export const LIFESTYLE_SHARE_IN_DEBT = 0.45;
/**
 * The same share while savings are still below SAVINGS_CUSHION years of living costs (round 7): a household first puts
 * money aside for a rainy day. With 85% of every spare coin spent, most households lived a few hundred dollars from
 * zero, and any small bill tipped 81% of Turkish lives into a debt warning.
 */
export const LIFESTYLE_SHARE_SAVING = 0.6;
export const SAVINGS_CUSHION = 1;
/**
 * Lifestyle creep on savings: each year a household spends this share of its savings above a cushion of
 * WEALTH_CUSHION years of living costs (a bigger car, nicer holidays, helping the kids). Keeps family
 * fortunes from snowballing over generations (playtest 2).
 */
export const WEALTH_SPEND = 0.04;
export const WEALTH_CUSHION = 3;
/** The rich spend a further share of savings above RICH_CUSHION years of living costs (staff, a boat, a second home). */
export const RICH_SPEND = 0.04;
export const RICH_CUSHION = 15;
/**
 * Yearly interest on debt (Economy V2, 2026-12-15). Before, debt the home's value covered paid no interest at all, so an
 * owner could live on a negative balance for free and never hear from the bank (a web test: ₺144K owed at 21, no
 * interest, while the warning said it would grow). Now:
 * - an overdraft of up to OVERDRAFT_FREE of a year's living costs is free (everyday life);
 * - the rest, up to HOME_LTV of the home's equity, is a loan against the home at the country's mortgage rate (secured);
 * - anything above that is unsecured (cards, personal loans): the mortgage rate plus UNSECURED_SPREAD, never below
 *   DEBT_RATE;
 * - a repayment plan (flag debt_plan, the bank letter) caps both at PLAN_RATE, and freezes them while the household has
 *   no work (a hardship plan), so a jobless household in a plan cannot be buried by interest.
 */
export const DEBT_RATE = 0.05;
export const OVERDRAFT_FREE = 0.05;
export const HOME_LTV = 0.8;
export const UNSECURED_SPREAD = 0.03;
export const PLAN_RATE = 0.02;
export const securedRate = (countryId?: string) => mortgageRate(countryId);
export const unsecuredRate = (countryId?: string) => Math.max(DEBT_RATE, mortgageRate(countryId) + UNSECURED_SPREAD);

export interface DebtInterest {
  /** What is owed (0 with savings). */
  debt: number;
  /** The free overdraft part. */
  free: number;
  /** Secured by the home, and the rest. */
  secured: number;
  unsecured: number;
  securedRate: number;
  unsecuredRate: number;
  /** In a repayment plan; frozen: the plan freezes interest (no work). */
  plan: boolean;
  frozen: boolean;
  /** Living on the floor (onFloor): unsecured interest capped at PLAN_RATE even without a plan. */
  floor: boolean;
  /** This year's interest at these rates. */
  interest: number;
}

/**
 * Living on the floor: an adult (23+) with no wage and no savings left, outside the parents' home and not studying,
 * or a pensioner with no savings left. The basics are cut (HARDSHIP_BASICS) and the safety net covers them.
 */
export function onFloor(p: Pick<Player, 'money' | 'retired' | 'school' | 'home' | 'ext'>, age: number, salary: number): boolean {
  if (salary || age < 23 || p.money > 0) return false;
  if (p.retired || age >= PENSION_AGE) return true;
  const atParents = age < PARENTS_HOME_AGE && !p.home.owned && currentTier(p) === 'parents';
  return !atParents && p.school !== 'university';
}

/**
 * How a debt is split and what it costs a year, exactly as yearBudget charges it. `working`: has a wage this year;
 * `floor`: living on the floor (onFloor), where unsecured interest is capped at PLAN_RATE (collection stops at what a
 * household on benefits can pay), and frozen with a plan.
 */
export function debtInterest(p: Pick<Player, 'money' | 'home' | 'countryId' | 'flags' | 'retired'>, working: boolean, floor = false, surplus?: number): DebtInterest {
  const col = getCountry(p.countryId).costOfLiving;
  const debt = Math.max(0, -p.money);
  const free = Math.min(debt, OVERDRAFT_FREE * col);
  const secured = Math.min(debt - free, HOME_LTV * homeEquity(p.home));
  const unsecured = debt - free - secured;
  const plan = 'debt_plan' in p.flags && debt > 0;
  let sr = securedRate(p.countryId);
  let ur = unsecuredRate(p.countryId);
  if (plan) {
    sr = Math.min(sr, PLAN_RATE);
    ur = Math.min(ur, PLAN_RATE);
  }
  if (surplus === undefined) {
    if (floor) ur = Math.min(ur, PLAN_RATE);
    const frozen = plan && !working && !p.retired;
    const interest = frozen ? 0 : secured * sr + unsecured * ur;
    return { debt, free, secured, unsecured, securedRate: sr, unsecuredRate: ur, plan, frozen, floor, interest };
  }
  // household income V2 (Doruk 12:52 item 2): collection follows what the household has above its basics, the same for
  // a worker and for someone out of work. Unsecured interest above PLAN_RATE is charged only up to COLLECT_SHARE of the
  // money left above the basics (`surplus`), and a plan's interest only up to COLLECT_SHARE of it (none without a
  // surplus: the old freeze). Before, the 2% cap and the freeze switched on with the job's loss, so an indebted worker
  // could end a year poorer than by quitting.
  const room = COLLECT_SHARE * Math.max(0, surplus);
  let interest: number;
  if (plan) interest = Math.min(secured * sr + unsecured * ur, room);
  else interest = secured * sr + Math.min(unsecured * ur, unsecured * Math.min(ur, PLAN_RATE) + room);
  const capped = interest < secured * sr + unsecured * ur - 0.5;
  const frozen = plan && interest < 0.5 && secured + unsecured > 0;
  const effUr = unsecured > 0 ? (interest - (plan ? 0 : secured * sr)) / unsecured : ur;
  return { debt, free, secured, unsecured, securedRate: sr, unsecuredRate: plan ? ur : Math.max(0, Math.min(ur, effUr)), plan, frozen, floor: !plan && capped, interest };
}
/** Unsecured interest above PLAN_RATE (and a plan's interest) is collected only up to this share of the money left above the basics. */
export const COLLECT_SHARE = 0.5;

/** The money left above the basics in this year's budget (game.ts keeps it on the year's record), for debtInterest. */
export const lastSurplus = (p: Pick<Player, 'ext'>, year: number): number | undefined => {
  const b = (p.ext?.engine as { budget?: { year: number; surplus?: number } } | undefined)?.budget;
  return b && b.year === year && typeof b.surplus === 'number' ? b.surplus : undefined;
};

/** This year's household income booked before the yearly budget runs (a business's payout and the side profit: shop-owner.ts
 * shopSchedule runs the books first); the budget reads the year's opening money without it (V2.1). */
export function preBudgetIncome(p: Pick<Player, 'cashLedger'>, year: number | undefined): number {
  if (year === undefined) return 0;
  const cr = p.cashLedger?.find((x) => x.year === year)?.credits as Record<string, number> | undefined;
  return Math.max(0, (cr?.companyDistribution ?? 0) + (cr?.side ?? 0));
}

/** Debt that nothing secures (what the bank letter and the cascade look at). */
export const unsecuredDebt = (p: Pick<Player, 'money' | 'home' | 'countryId' | 'flags' | 'retired'>) => {
  const d = debtInterest(p, true);
  return d.unsecured;
};

/**
 * Income support for an adult of working age without a job (Economy V2): a share of the household's basic costs
 * (so a partner's earnings and children count: with a partner the household's basics, and the support, are lower;
 * each child raises both), by country and by how long the spell has lasted: unemployment insurance for the first
 * `years` years, then a lower floor (social assistance). [first years, floor, years]. Before: 70% of the cost of
 * living for everyone, everywhere, forever, and a top-up to break even once in debt.
 */
export const BENEFIT: Record<string, [number, number, number]> = {
  de: [0.8, 0.6, 1], nl: [0.85, 0.6, 2], fr: [0.85, 0.6, 2], uk: [0.6, 0.55, 1], us: [0.55, 0.35, 1], ca: [0.7, 0.5, 1],
  it: [0.75, 0.45, 2], es: [0.75, 0.5, 2], jp: [0.7, 0.5, 1], tr: [0.6, 0.35, 1], br: [0.55, 0.35, 1], mx: [0.4, 0.3, 1],
};
export const DEFAULT_BENEFIT: [number, number, number] = [0.6, 0.4, 1];
/** The support share for this country after `spell` full years without work. */
export function benefitShare(countryId: string, spell: number): number {
  const [first, floor, years] = BENEFIT[countryId] ?? DEFAULT_BENEFIT;
  return spell < years ? first : floor;
}
/**
 * Hardship: a jobless household with no savings left lives on the floor. The basics are cut to this share (cheaper
 * food, no outings: the living standard drops), and last-resort assistance tops the support up to that floor, as long
 * as the household has no home equity above ASSET_TEST years of living costs to draw on first. Housing above the
 * basics (a mortgage instalment, upkeep, a bigger home's rent) and interest are not covered: that is what the bank's
 * cascade (sell, move somewhere cheaper, a plan) is for.
 */
export const HARDSHIP_BASICS = 0.8;
export const ASSET_TEST = 1;

// ---- inheritance (see continueAsChild in game.ts)
/** Inheritance tax on the cash part of an estate above the allowance; the home passes untaxed. */
export const INHERITANCE_TAX = 0.15;
/** Tax-free allowance per estate, US-baseline dollars before the country's wage factor. */
export const TAX_FREE_ALLOWANCE = 30_000;
/** On a hand-over the parent gives this share of the savings away now, split between the children. */
export const HANDOVER_GIFT = 0.5;
/** What the retired parent keeps is spent down by this share per year until they die, never below ESTATE_FLOOR. */
export const ESTATE_DRAWDOWN = 0.05;
export const ESTATE_FLOOR = 0.3;

/** Inheritance tax due on `cash` (game dollars) in a country with this wage factor. */
export function inheritanceTax(cash: number, wageFactor: number): number {
  return Math.round(Math.max(0, cash - TAX_FREE_ALLOWANCE * wageFactor) * INHERITANCE_TAX);
}
/**
 * Yearly university tuition in US-baseline dollars before the country's wage factor (review item 6: a Turkish
 * state university charged about ₺54K a year). Türkiye: state universities, no tuition. Germany: a small semester
 * fee. Brazil: the public universities are free, but most students pay a private one. UK and US: real fees.
 */
export const TUITION_USD: Record<string, number> = {
  tr: 0, de: 300, br: 1500, uk: 3500, us: 4500,
  // round 6: France and Italy have low public fees, the Netherlands a set fee, Spain and Mexico mid, Canada and Japan high
  fr: 300, it: 1500, es: 1500, nl: 2500, mx: 1000, ca: 5000, jp: 4000,
};

/** Yearly tuition in game dollars for a student in this country (0 means free). */
export function tuitionFor(countryId: string): number {
  return Math.round((TUITION_USD[countryId] ?? 3000) * getCountry(countryId).wageFactor);
}

/** Up to this age a young adult without a job can live in the parents' home without paying their way. */
export const PARENTS_HOME_AGE = 26;

/** Still living in the parents' home, without a job: the parents keep the fridge full (review item 6). */
export const livesWithParents = (p: Player, age: number, salary: number) =>
  !salary && age < PARENTS_HOME_AGE && !p.retired && !p.home.owned && currentTier(p) === 'parents';

// ---- mortgages (review 5 §3.7: a home loan was only a negative balance, and a working owner was told to find a job)
/**
 * Real yearly interest on a home loan by country (round 7: the old loan added a flat 1.25% a year, so a ₺1.2M studio
 * cost 20 × ₺37K). Money in the game has no inflation, so these are real rates: 3–6% in most of Europe and North
 * America, more where credit is dear (Türkiye, Brazil, Mexico), little in Japan.
 */
export const MORTGAGE_RATE: Record<string, number> = {
  us: 0.055, ca: 0.05, uk: 0.045, de: 0.035, fr: 0.035, nl: 0.04, es: 0.035, it: 0.035, jp: 0.015, br: 0.09, mx: 0.085, tr: 0.1,
};
export const DEFAULT_MORTGAGE_RATE = 0.05;
export const mortgageRate = (countryId?: string) => (countryId && MORTGAGE_RATE[countryId]) || DEFAULT_MORTGAGE_RATE;
/** Kept for old callers: the flat rate the loans used before round 7. */
export const MORTGAGE_INTEREST_PER_YEAR = 0.0125;
export const MORTGAGE_TERM = 20;
/** The last instalment falls before this age when the loan is taken late. */
export const MORTGAGE_END_AGE = 70;
/** A bank lends only while the yearly instalment stays within this share of take-home pay. */
export const MORTGAGE_MAX_SHARE = 0.4;

const loanTerm = (age: number) => Math.max(5, Math.min(MORTGAGE_TERM, MORTGAGE_END_AGE - age));
/** The yearly instalment that pays off `principal` over `term` years at `rate` (an annuity). */
export const annuity = (principal: number, rate: number, term: number) => (rate > 0 ? (principal * rate) / (1 - Math.pow(1 + rate, -term)) : principal / term);

/**
 * A new home loan of `principal` game dollars for a borrower of this age, at the country's real rate: equal yearly
 * instalments, and `balance` is what is still to pay, interest included (as before). No RNG.
 */
export function newMortgage(principal: number, age: number, countryId?: string): Mortgage {
  const term = loanTerm(age);
  const rate = mortgageRate(countryId);
  const payment = Math.ceil(annuity(principal, rate, term));
  return { balance: payment * term, payment, yearsLeft: term, term, principal: Math.round(principal), rate };
}

/** Whether a bank lends `amount` to this borrower: the instalment must fit in MORTGAGE_MAX_SHARE of take-home pay and other usable income. */
// V2.1 P0: `other` is the usable income beside the salary (creditIncome: a practice's or a company's payout, rent,
// dividends, freelance work); before, only a salary counted, so a doctor living on her own practice never got a loan
export function canBorrow(age: number, salary: number, amount: number, countryId?: string, other = 0): boolean {
  if (amount <= 0) return true;
  const income = salary * NET_PAY + Math.max(0, other);
  if (!income) return false;
  return annuity(amount, mortgageRate(countryId), loanTerm(age)) <= MORTGAGE_MAX_SHARE * income;
}

/** What it takes to clear the loan today: the remaining instalments discounted at its rate (old loans: the balance). */
export function mortgagePayoff(loan: Mortgage | undefined): number {
  if (!loan) return 0;
  if (!loan.rate || loan.yearsLeft <= 0) return loan.balance;
  return Math.min(loan.balance, Math.round(annuityValue(loan.payment, loan.rate, loan.yearsLeft)));
}
const annuityValue = (payment: number, rate: number, years: number) => (payment * (1 - Math.pow(1 + rate, -years))) / rate;

/** What the home is worth to its owner: its value minus what it would take to clear the loan (0 when not owned). */
export const homeEquity = (home: Home) => (home.owned ? Math.max(0, home.value - mortgagePayoff(home.loan)) : 0);

/** This year's mortgage instalment (0 without a loan); during a payment break only the interest (mortgageBreakPayment). */
export const mortgagePayment = (p: Player) =>
  p.home.owned && p.home.loan ? ((p.home.loan.breakLeft ?? 0) > 0 ? mortgageBreakPayment(p.home.loan) : Math.min(p.home.loan.payment, p.home.loan.balance)) : 0;
/** The interest-only instalment of a payment break: a year's interest on what it would take to clear the loan. */
export const mortgageBreakPayment = (loan: Mortgage) => Math.min(loan.payment, Math.round(mortgagePayoff(loan) * (loan.rate ?? 0)));
/** Years of interest-only instalments a bank grants a borrower out of work (once a loan). */
export const MORTGAGE_BREAK_YEARS = 2;

/**
 * Books one yearly instalment (the money itself leaves with the yearly budget, see yearBudget). Returns true when
 * this was the last one and the loan is gone.
 */
export function payMortgage(p: Player): boolean {
  const loan = p.home.loan;
  if (!loan || !p.home.owned) return false;
  // a payment break: the interest was paid, the principal waits (the remaining instalments move a year on)
  if ((loan.breakLeft ?? 0) > 0) {
    loan.breakLeft = (loan.breakLeft ?? 1) - 1;
    if (!loan.breakLeft) delete loan.breakLeft;
    return false;
  }
  loan.balance = Math.max(0, loan.balance - Math.min(loan.payment, loan.balance));
  loan.yearsLeft = Math.max(0, loan.yearsLeft - 1);
  if (loan.balance > 0 && loan.yearsLeft > 0) return false;
  delete p.home.loan;
  return true;
}

/** Real yearly growth of an owned home's value. */
export const HOME_GROWTH = 0.01;
/** Owning your home cuts living costs (no rent): the rent part of the basics is 1 − OWNER_DISCOUNT. */
export const OWNER_DISCOUNT = 0.7;
/** With a partner the player carries this share of the household's basic costs (the partner the rest). */
export const PARTNER_SHARE = 0.7;
/**
 * Pensions (round 7): each year of service earns PENSION_ACCRUAL of the last gross salary, up to PENSION_MAX_RATE
 * (40 years: 60% of the gross, about 80% of the take-home pay), never less than the minimum pension of PENSION_MIN of
 * the household's basic living costs. A forty-year career no longer ends in a "final warning" from the bank.
 */
export const PENSION_ACCRUAL = 0.015;
export const PENSION_MAX_RATE = 0.6;
// playtest round 2 (#21): at 70% of the basics every pensioner who had not worked long drifted into debt, and care
// from 70 deepened it; the minimum pension now covers 90%, and care rises more slowly (2% a year, up to 40%)
export const PENSION_MIN = 0.9;
/** Kept for old callers: the pension before round 7 was half the last salary. */
export const PENSION_RATE = 0.5;
/** Age from which an adult without a job lives on a pension. */
export const PENSION_AGE = 65;
/** A young adult with a wage who still lives with the parents pays this share of the household's basic costs. */
export const PARENTS_HOME_SHARE = 0.25;
/**
 * Low pay is topped up to this share of the household's basic costs (in-work benefits, round 7): a full-time job never
 * leaves a household short of the basics, while the jobless get odd jobs and benefits and, in debt, the safety net.
 * Household income V2: what the lowest wage ends with; the top-up now tapers (MEANS_TAPER, IN_WORK_TOP), so a higher
 * wage always ends higher (before, every wage below 1.05 × basics ended at exactly 1.05 × basics).
 */
export const IN_WORK_FLOOR = 1.05;

export interface Budget {
  /** Take-home pay this year. */
  pay: number;
  /** Living costs this year. */
  cost: number;
  /** Pension, benefits or odd jobs this year, or the top-up of a low wage. */
  support: number;
  /** The part of `cost` that is lifestyle spending of the money left above the basics (shown in the Bank breakdown). */
  lifestyle?: number;
  /** Economy V2: living on the floor this year (jobless, no savings): the basics this costs, which the safety net covers. */
  hardship?: boolean;
  floor?: number;
  /** Household income V2: the last-resort floor top-up of this budget (safetyNet), and the means test for the true-up. */
  net?: number;
  means?: MeansTest;
  /** The money left above the basics, care and the instalment (before lifestyle and interest) out of all usable income
   * (V2.1 P0: usableOutside included): what debt collection sees. */
  surplus?: number;
  /** `cost` split by what it pays for (money P0, 2026-12-11): the lines add up to `cost`. */
  lines?: BudgetLines;
  /** Living in the parents' home: `lines.rent` is a household contribution, not a rent (play test round 5, item 2). */
  parentsHome?: boolean;
}

/**
 * Where the year's living costs went, for the Bank sheet (Doruk, 2026-12-11: the yearly statement must show housing,
 * children, debt, lifestyle and the automatic wealth spending apart). Bookkeeping only: yearBudget computes `cost`
 * exactly as before and splits the same arithmetic into these lines, which add up to it.
 */
export interface BudgetLines {
  /** Food, bills and getting about for the adults (the basic living costs without the rent part). */
  living: number;
  /** The extra basic costs of children under 18 at home. */
  kids: number;
  /** The rent part of the basic costs (renters), the mortgage instalment and the upkeep of an owned home. */
  rent: number;
  instalment: number;
  upkeep: number;
  /** Care and medicine from 70. */
  care: number;
  /** Lifestyle spending of the money left above the basics. */
  lifestyle: number;
  /** Spending that grows with savings (WEALTH_SPEND above WEALTH_CUSHION, RICH_SPEND above RICH_CUSHION). */
  wealth: number;
  /** Interest on debt the home does not cover. */
  interest: number;
  /** A repayment plan's savings (negative). */
  plan: number;
}

/**
 * Yearly money that is paid outside the budget but every year all the same (rent of a bigger home, a small business's
 * profit, rent from a let flat): the pack that pays it books it here, so the Bank sheet can show it on its own line.
 * It goes on last year's record (p.ext.engine.budget), which the yearly tick writes just before the packs' onYear.
 */
export type YearLineKey = 'home' | 'side' | 'rentIn' | 'divIn' | 'propCost' | 'propLoan' | 'familyLoanIn' | 'familyLoanOut' | 'companyDistribution' | 'carRun' | 'carLoan';
export function bookYearLine(p: Pick<Player, 'ext'>, year: number, key: YearLineKey, amount: number): void {
  const b = (p.ext?.engine as { budget?: { year: number; extra?: Partial<Record<YearLineKey, number>> } } | undefined)?.budget;
  if (!b || b.year !== year || !amount) return;
  const extra = (b.extra ??= {});
  extra[key] = (extra[key] ?? 0) + Math.round(amount);
}

/** Economy bookkeeping on the player (p.ext.econ; optional, so old saves load). See econ-status.ts. */
const econ = econOf;

/** Years of service so far. Older saves and heirs who take over mid-career get an estimate from their age. */
export function serviceYears(p: Pick<Player, 'ext' | 'jobId' | 'retired' | 'lastSalary' | 'birthYear'>, age: number): number {
  const e = p.ext?.econ as EconExt | undefined;
  if (e?.service !== undefined) return e.service;
  return p.jobId || p.retired || p.lastSalary ? Math.round(Math.max(0, Math.min(40, age - 22)) * 0.85) : 0;
}

/** Books one more year of full-time work (game.ts yearlyTick). */
export function addServiceYear(p: Player, age: number): void {
  const e = econ(p);
  e.service = (e.service ?? serviceYears(p, age)) + 1;
}

/** The yearly pension of a player of this age whose basic living costs are `basic`. */
export function pensionFor(p: Pick<Player, 'ext' | 'jobId' | 'retired' | 'lastSalary' | 'birthYear'>, basic: number, age: number): number {
  const earned = Math.min(PENSION_MAX_RATE, PENSION_ACCRUAL * serviceYears(p, age)) * (p.lastSalary ?? 0);
  return Math.max(PENSION_MIN * basic, earned);
}

/**
 * The household budget for one year at `age`. `salary` is the gross salary of the current job
 * (0 without a job), `partner` whether costs are shared, `kidsAtHome` children under 18.
 */
/** Last year's small-business profit (content/base/side-business.ts keeps it on p.ext.side.last); 0 without one. */
export const sideIncome = (p: Player): number => {
  const side = (p.ext as Record<string, { last?: unknown; paid?: unknown } | undefined> | undefined)?.side;
  // shopkeeping round 2: a business with its own till pays the household only what it pays out (wage + payout), booked
  // the same year before the budget; that, not the profit kept in the till, is the household's income
  if (typeof side?.paid === 'number') return side.paid;
  return typeof side?.last === 'number' ? side.last : 0;
};

/**
 * Economy V2 (shopkeeping, 2026-12-15): a jobless adult who runs a small business of their own (p.ext.side) is
 * self-employed, not out of work: no "odd jobs and benefits" top-up. Before, the top-up filled every full-time
 * shopkeeper up to 70% of the living costs, so the first 70% of the shop's profit was worth nothing, and in a loss year
 * the benefits paid most of the loss. The safety net for a household already in debt still applies.
 */
export const selfEmployed = (p: Player): boolean => {
  const side = (p.ext as Record<string, unknown> | undefined)?.side;
  // shopkeeping round 2: the owner of their own trade's shop (no salary from the job) is self-employed too
  return !!side && typeof side === 'object' && !p.retired && (!p.jobId || ownsJobBusiness(p));
};

/**
 * The owner's share of last year's profit of a Boss company (content/boss keeps it on p.ext.boss.company); 0 without
 * one. Playtest round 4: a founder with a profitable company and no job drew unemployment benefits on top. The profit
 * stays in the company (only dividends reach the account), so it counts for the means test, not for spending.
 */
export const companyIncome = (p: Player): number => {
  const ext = p.ext as Record<string, { company?: { lastProfit?: unknown; ownership?: unknown } | null; startup?: { last?: unknown } } | undefined> | undefined;
  const comp = ext?.boss?.company;
  const boss = comp && typeof comp.lastProfit === 'number' && typeof comp.ownership === 'number' ? Math.max(0, comp.lastProfit) * comp.ownership : 0;
  // 2026-12-14 (dynasty-economy analysis): the software pilot's small business (content/base/software.ts) pays its
  // profit to its one owner every year, but the means test did not see it, so a full-time founder drew "odd jobs and
  // benefits" on top of the payouts (≈2 salaries over 15 years in scripts/software-arms.ts). Its last profit counts now.
  const sw = ext?.software?.startup;
  const software = sw && typeof sw.last === 'number' ? Math.max(0, sw.last) : 0;
  return boss + software;
};

/**
 * Lifestyle, the player's choice (Doruk, 2026-12-10, friend playtest: "a cabin crew earns 612k and my money does not
 * grow"; the spending of what is left above the basics must be the player's call, not silent). Normal is the old
 * behaviour, so the economy targets hold; frugal saves most of it for a little unhappiness each year; lavish spends
 * nearly all of it for happiness and looks. A household in debt cuts back whatever it chose. Wealth creep
 * (WEALTH_SPEND, RICH_SPEND) applies to every level, so fortunes still do not snowball over generations.
 */
export type Lifestyle = 'frugal' | 'normal' | 'lavish';
export const LIFESTYLES: Lifestyle[] = ['frugal', 'normal', 'lavish'];
export const LIFESTYLE_FRUGAL = 0.4;
export const LIFESTYLE_LAVISH = 0.95;
/**
 * V2.1 task 8 (Doruk 2026-12-17 §8: "lavish + low income ended in net debt ~3% of lives"). Before, every lifestyle was
 * only a share of the money left above the basics, so a lavish household could never spend more than it earned, and in
 * debt it silently cut back to 45% of it. A lavish life now costs what it costs whatever comes in:
 * - LAVISH_STANDARD of the year's basic living costs on top (the car, the clothes, eating out, the phone: a standard that
 *   does not shrink with the pay); a settled adult only (23+, outside the parents' home, not a student);
 * - LAVISH_WEALTH of the savings above SAVINGS_CUSHION years of living costs (a spendthrift heir spends the fortune too;
 *   on top of the creep every lifestyle has, WEALTH_SPEND / RICH_SPEND);
 * - nearly all of the money left above the basics out of every usable income (rent, dividends, fund income too);
 * - no silent cut in debt or below the cushion: cutting back is the player's decision (base.lavish_cut, the bank's plan).
 * Normal and frugal keep their automatic saving and debt cuts (the household's own prudence).
 */
export const LAVISH_STANDARD = 0.2;
export const LAVISH_WEALTH = 0.04;
/** The lavish extras (LAVISH_STANDARD, LAVISH_WEALTH) of a settled household; 0 for any other lifestyle. */
export function lavishExtra(p: Pick<Player, 'money' | 'ext'>, basic: number, col: number): number {
  if (lifestyleOf(p as Player) !== 'lavish') return 0;
  return LAVISH_STANDARD * basic + LAVISH_WEALTH * Math.max(0, p.money - SAVINGS_CUSHION * col);
}
export const lifestyleOf = (p: Player): Lifestyle => {
  const v = (p.ext?.engine as { lifestyle?: unknown } | undefined)?.lifestyle;
  return v === 'frugal' || v === 'lavish' ? v : 'normal';
};
/**
 * Economy V2 · household income (2026-12-15, Doruk 12:52 item 3): what the household spends of the money left above the
 * basics (`surplus`), continuous in its savings. Before, the share jumped at two balances: 85% → 60% of the surplus
 * when the savings fell 1 coin below SAVINGS_CUSHION years of living costs, 60% → 45% at 1 coin of debt (a teacher with
 * ₺299,960 spent ₺75,000 less that year than with ₺300,000). Now a household below its cushion saves the extra
 * (normal share − saving share) of the surplus only until the cushion is reached, and one in debt cuts back the extra
 * only as far as the debt goes: the same shares far from the edges, no jump at them.
 */
export function lifestyleSpend(p: Pick<Player, 'money' | 'ext'>, surplus: number, col: number): number {
  const x = Math.max(0, surplus);
  if (!x) return 0;
  const level = lifestyleOf(p as Player);
  const full = level === 'frugal' ? LIFESTYLE_FRUGAL : level === 'lavish' ? LIFESTYLE_LAVISH : LIFESTYLE_SHARE;
  const save = level === 'normal' ? LIFESTYLE_SHARE_SAVING : full;
  // V2.1 task 8: a lavish household does not cut back by itself in debt (the player decides: base.lavish_cut)
  const debt = level === 'lavish' ? full : Math.min(LIFESTYLE_SHARE_IN_DEBT, full);
  const m = p.money;
  return full * x - Math.min((full - save) * x, Math.max(0, SAVINGS_CUSHION * col - m)) - Math.min((save - debt) * x, Math.max(0, -m));
}
/** Share of the money left above the basics that the household spends this year (lifestyleSpend of 1 coin). */
export function lifestyleShare(p: Player, col: number): number {
  const level = lifestyleOf(p);
  if (level === 'lavish') return LIFESTYLE_LAVISH;
  if (p.money < 0) return Math.min(LIFESTYLE_SHARE_IN_DEBT, level === 'frugal' ? LIFESTYLE_FRUGAL : LIFESTYLE_SHARE_IN_DEBT);
  if (level === 'frugal') return LIFESTYLE_FRUGAL;
  return p.money < SAVINGS_CUSHION * col ? LIFESTYLE_SHARE_SAVING : LIFESTYLE_SHARE;
}

/**
 * Economy V2 · household income (Doruk 12:52 items 2–4, shop brief §3.5–3.6). One means test for every income support:
 * support = max(0, guarantee − MEANS_TAPER × income). Each coin of wage or business income takes 75 kuruş of support
 * away, never more, so more income always leaves the household with more money (before: a coin of business profit took a
 * whole coin of benefit, and every wage below the in-work floor ended at the same 1.05 × basics).
 * - Out of work (23–64, outside the parents' home, not a full-time owner): guarantee = benefitShare × basics.
 * - In work: guarantee = MEANS_TAPER × IN_WORK_TOP × (basics + care), basics without the rent part for an owner (support
 *   never pays a home loan: Doruk 12:52 item 1). The lowest wage in the game (0.45 × basics, part time) ends at 1.05 ×
 *   basics as before; a barista (1.08) at 1.21, a wage of 1.25 × basics or more gets nothing. A worker also keeps what
 *   the out-of-work guarantee would leave at that income, so working is never worse than quitting.
 * - The last-resort floor (jobless or pensioner, no savings): see floorNet.
 */
export const MEANS_TAPER = 0.75;
export const IN_WORK_TOP = 1.25;

/**
 * The year's means test, kept on p.ext.econ.mt for the year-end true-up (game.ts settleSupport): the support as a
 * function of the household's realized income this year, and what was paid on the estimate at the budget.
 */
export interface MeansTest {
  /** Year. */
  y: number;
  /** support(I) = max(0, g − t × I); a pension: g = the pension, t = 0. */
  g: number;
  t: number;
  /** The floor (0 = not eligible: working, a student, at the parents'). need: the normal basics and care; cut: how far
   * the basics can be cut (HARDSHIP_BASICS); m: the savings at the budget (0 in debt); a: assets above the asset test. */
  floor?: { need: number; cut: number; m: number; a: number };
  /** The income the budget estimated (last year's realized), and the support + floor paid on it. */
  est: number;
  paid: number;
}

/** Support + last-resort floor of this means test at a realized income `income` (business, rent, dividends). */
export function supportAt(mt: Pick<MeansTest, 'g' | 't' | 'floor'>, income: number): { support: number; net: number; short: number } {
  const i = Math.max(0, income);
  const support = Math.max(0, mt.g - mt.t * i);
  if (!mt.floor) return { support, net: 0, short: 0 };
  // savings first: the shortfall of the normal basics after support, the income (tapered) and the savings
  const short = Math.max(0, mt.floor.need - support - MEANS_TAPER * i - mt.floor.m);
  // the household cuts the basics first (cheaper food, no outings), then the floor covers the rest unless the home (or a
  // business's cash) can carry it: assets above ASSET_TEST years of living costs count coin for coin
  const net = Math.max(0, short - mt.floor.cut - mt.floor.a);
  return { support, net, short };
}

/**
 * Last year's realized means-test income (the budget's estimate this year). Older saves and the first year: last year's
 * small-business profit and the company profit share, as before.
 */
export function estimatedIncome(p: Player, year: number): number {
  const e = p.ext?.econ as EconExt | undefined;
  if (e?.mi && e.mi.y === year - 1) return e.mi.v;
  return Math.max(0, sideIncome(p)) + companyIncome(p);
}

/** The household's business, rent and dividend cash of `year` from the cash ledger (credits only). */
export const MEANS_CASH_KEYS = ['side', 'companyDistribution', 'rentIn', 'divIn'] as const;
export interface RealizedIncome {
  /** Cash that reached the household this year, by kind. */
  side: number;
  companyDistribution: number;
  rentIn: number;
  divIn: number;
  /** The owners' share of this year's business profit (kept in the business or not). */
  ownerProfit: number;
  /** For the means test: rent + dividends + the larger of the business cash drawn and the owner's profit share. */
  total: number;
}
export function realizedHouseholdIncome(p: Player, year: number): RealizedIncome {
  const period = p.cashLedger?.find((x) => x.year === year);
  const cr = (k: (typeof MEANS_CASH_KEYS)[number]) => Math.max(0, period?.credits[k] ?? 0);
  const r = { side: cr('side'), companyDistribution: cr('companyDistribution'), rentIn: cr('rentIn'), divIn: cr('divIn') };
  const e = p.ext?.econ as EconExt | undefined;
  const ownerProfit = e?.biz && e.biz.y === year ? Math.max(0, e.biz.v) : Math.max(0, sideIncome(p)) + companyIncome(p);
  // V2.1 P0: the same usable income as payment capacity (usableOutside, this year's books), plus the anti-gaming rule
  // of the means test: profit kept inside the business counts here (it does not unlock support), never for payment
  const u = usableOutside(p, year, 'year');
  return { ...r, ownerProfit, total: u.rent + u.dividends + u.work + Math.max(u.business, ownerProfit) };
}

// ---------------------------------------------------------------- V2.1 P0: usable household income (one definition)

/**
 * Economy V2.1 P0 (Doruk 2026-12-17, GPT audit): ONE definition of the household's usable, sustainable income, used by
 * payment capacity (insolvency, the bank letter, bankruptcy), interest collection (debtInterest's surplus), the means test
 * (realizedHouseholdIncome), credit (home, investment-property and car loans) and the budget warning. Before, the debt
 * cascade counted only the wage and the support: a doctor whose own practice paid ₺600,000 home a year (ledger
 * companyDistribution) had "income 0" and was driven to insolvency and personal bankruptcy, while a salaried doctor with
 * the same ₺600,000 and the same debt was fine.
 *
 * Counted (cash that reaches the household and comes back every year):
 *   pay        take-home salary (the budget's pay)
 *   support    pension, benefits, in-work top-up, last-resort floor (the budget's support; not for credit)
 *   business   what a business paid home: a shop's / practice's wage and payout, a partnership's share, a company's
 *              dividends (companyDistribution credits), the old round-1 side profit (side, net of a side loss)
 *   rent       rent received less the let property's own upkeep (rentIn − propCost); its loan instalment is a debt
 *              payment, like a home loan's, not a cut in income
 *   dividends  fund and share dividends (divIn)
 *   work       freelance, tips, commission, harvests, royalties, creative sales (work + creative, net; may be negative:
 *              a dry year, a poor harvest, a fight camp's fee lower what the wage brought in)
 * Not counted: turnover (it never reaches the household), profit kept in the business (except for the means test, see
 * realizedHouseholdIncome), loans in (loan, familyHelpLoan), money put into a company (companyCapital, a negative
 * companyDistribution), asset and company sales (assetSale, companySale), inheritance, hand-overs, gifts (family),
 * family loans coming back (familyLoanIn), debt written off (debtRelief), anything unlabelled (other).
 * No double counting: a shop's payout is booked once (companyDistribution) and side.paid is the same money (used only
 * when there is no statement at all); the owner's profit share (bookOwnerProfit) is never added to it.
 *
 * Timing ('current', used during the year's tick and between ticks): this year's books for each kind when they are
 * already in, else last year's. A shop, a practice and a partnership close their books before the budget
 * (shop-owner.ts shopSchedule, partnership.ts), so their payout is this year's, even when it is 0. A Boss company, the
 * software pilot and the Property pack pay after the budget (onYear, activities), so until they do, last year's stands
 * for this year's, exactly like the means test's estimate. 'year' (the year-end true-up): this year's books only.
 */
export interface UsableOutside {
  /** ≥ 0. */
  business: number;
  /** ≥ 0. */
  rent: number;
  /** ≥ 0. */
  dividends: number;
  /** Signed (see above). */
  work: number;
  /** business + rent + dividends + work. */
  outside: number;
}
export interface UsableIncome extends UsableOutside {
  pay: number;
  support: number;
  total: number;
}
type LedgerPeriod = { credits: Partial<Record<string, number>>; debits: Partial<Record<string, number>> };
const USABLE_GROUPS: Record<Exclude<keyof UsableOutside, 'outside'>, { credits: string[]; debits: string[] }> = {
  business: { credits: ['companyDistribution', 'side'], debits: ['side'] },
  rent: { credits: ['rentIn'], debits: ['propCost'] },
  dividends: { credits: ['divIn'], debits: [] },
  work: { credits: ['work', 'creative'], debits: ['work', 'creative'] },
};
const groupNet = (per: LedgerPeriod | undefined, g: keyof typeof USABLE_GROUPS): number => {
  if (!per) return 0;
  const k = USABLE_GROUPS[g];
  return k.credits.reduce((a, x) => a + Math.max(0, per.credits[x] ?? 0), 0) + k.debits.reduce((a, x) => a + Math.min(0, per.debits[x] ?? 0), 0);
};
/** A business that pays the household after the budget (a Boss company, the software pilot's startup). */
const latePayer = (p: Pick<Player, 'ext'>): boolean => {
  const ext = p.ext as Record<string, { company?: unknown; startup?: unknown } | undefined> | undefined;
  return !!ext?.boss?.company || !!ext?.software?.startup;
};

/** The usable income from outside the budget (business, rent, dividends, work), see the contract above. No RNG. */
export function usableOutside(p: Player, year: number, timing: 'current' | 'year' = 'current'): UsableOutside {
  const now = p.cashLedger?.find((x) => x.year === year) as LedgerPeriod | undefined;
  const last = timing === 'current' ? (p.cashLedger?.find((x) => x.year === year - 1) as LedgerPeriod | undefined) : undefined;
  const pick = (g: keyof typeof USABLE_GROUPS): number => {
    const a = groupNet(now, g);
    if (timing === 'year') return a;
    // the shop's books are in for the year: its payout is this year's, a lean year's 0 included
    if (g === 'business' && now && !latePayer(p)) return a;
    return a !== 0 ? a : groupNet(last, g);
  };
  let business = Math.max(0, pick('business'));
  // no statement at all (a test player, a save from before the cash ledger): the shop's last payout
  if (!now && !last && timing === 'current') business = Math.max(business, Math.max(0, sideIncome(p)));
  const rent = Math.max(0, pick('rent'));
  const dividends = Math.max(0, pick('dividends'));
  // work is signed: a dry commission year, a poor harvest or a fight camp's fee lower what the wage brought in
  const work = pick('work');
  return { business, rent, dividends, work, outside: business + rent + dividends + work };
}

/**
 * The household's usable income this year: the budget's pay and support (this year's record, or `pay` / `support`
 * when given) plus usableOutside. `support: 0` for credit (a bank does not lend on benefits). No RNG.
 */
export function usableIncome(p: Player, year: number, opts: { pay?: number; support?: number } = {}): UsableIncome {
  const b = (p.ext?.engine as { budget?: { year: number; pay?: number; support?: number } } | undefined)?.budget;
  const rec = b && b.year === year ? b : undefined;
  const pay = Math.max(0, opts.pay ?? rec?.pay ?? 0);
  const support = Math.max(0, opts.support ?? rec?.support ?? 0);
  const o = usableOutside(p, year, 'current');
  return { pay, support, ...o, total: Math.max(0, pay + support + o.outside) };
}

/** What a bank counts beside the salary (home, property and car loans): the usable income from outside the budget. */
export const creditIncome = (p: Player, year: number): number => Math.max(0, usableOutside(p, year, 'current').outside);

/**
 * Year-end true-up (game.ts, just before the year's cash statement closes): the support of `year` recomputed on the
 * income the household actually had this year. Returns the difference to pay (positive) or claw back (negative), and
 * keeps the realized income as next year's estimate. 0 without a means test for this year (older saves, under 18).
 */
export function trueUpSupport(p: Player, year: number): number {
  const e = econOf(p);
  const mt = e.mt;
  if (!mt || mt.y !== year) return 0;
  const d = pendingTrueUp(p, year);
  e.mi = { y: year, v: Math.round(realizedHouseholdIncome(p, year).total) };
  delete e.mt;
  return d;
}
/** What trueUpSupport would pay or claw back if the year closed now (the hand-over preview). No writes, no RNG. */
export function pendingTrueUp(p: Player, year: number): number {
  const mt = (p.ext?.econ as EconExt | undefined)?.mt;
  if (!mt || mt.y !== year) return 0;
  const now = supportAt(mt, realizedHouseholdIncome(p, year).total);
  return Math.round(now.support + now.net - mt.paid);
}

export function yearBudget(p: Player, age: number, salary: number, partner: boolean, kidsAtHome: number, opts: { income?: number; year?: number } = {}): Budget {
  const country = getCountry(p.countryId);
  const col = country.costOfLiving;
  const pay = salary * NET_PAY;
  if (age < 18) return { pay, cost: 0, support: 0 };
  if (p.jailYears > 0) return { pay: 0, cost: 0, support: 0 };
  const year = opts.year ?? p.birthYear + age;
  const adults = col * (partner ? PARTNER_SHARE : 1);
  const basic = adults * (1 + kidsAtHome * 0.22);
  let cost = basic;
  // a young adult still in the parents' home: no rent; with a wage (a part-time job too) they chip in
  const atParents = age < PARENTS_HOME_AGE && !p.retired && !p.home.owned && currentTier(p) === 'parents';
  if (atParents) cost = salary ? basic * PARENTS_HOME_SHARE : 0;
  else if (p.school === 'university') cost *= 0.2; // student life
  else if (!salary && age < 23 && !p.retired) cost = 0; // between homes, still looked after
  // the Bank sheet's lines: the same arithmetic, split (basic = adults + children)
  const scale = cost / basic;
  let living = adults * scale;
  let kids = cost - living;
  // the rent part of the basics: what an owner no longer pays (OWNER_DISCOUNT). Economy V2 (Doruk 12:52 item 5): only
  // the basics; before, the discount was applied to the lifestyle spending too, so owning a home cut every optional
  // and lavish expense by 30% as well (see rentSaved below).
  let rent = 0;
  // V2.1 task 6: the rent an owner no longer pays is the whole home's rent, not only the player's share of it. With a
  // partner the player carries PARTNER_SHARE of the household's basics; a renting partner pays the other part of the rent,
  // and in a home the player owns (and pays the price, the loan and the upkeep of) the partner's part of the housing
  // costs goes to the household budget instead of to a landlord. Before, a couple's owner saved only 0.3 × 0.7 = 21% of
  // the cost of living a year on a flat a single owner saved 30% on (₺63K vs ₺90K in Türkiye), a 3% yield on the price.
  const homeShare = partner ? 1 / PARTNER_SHARE : 1;
  const rentEquivalent = Math.min(cost, cost * (1 - OWNER_DISCOUNT) * homeShare);
  if (p.home.owned) {
    const k = cost > 0 ? (cost - rentEquivalent) / cost : 0;
    cost *= k;
    living *= k;
    kids *= k;
  } else {
    rent = cost * (1 - OWNER_DISCOUNT);
    living -= rent * (living / Math.max(1e-9, cost));
    kids = cost - rent - living;
  }
  // care and medicine from 70
  const care = age >= 70 ? col * Math.min(0.4, 0.02 * (age - 69)) : 0;
  // last year's small-business profit is spent like pay (playtest round 3, Y3); the means test uses the estimate of
  // this year's income (last year's realized) and is trued up at the end of the year (trueUpSupport)
  const other = Math.max(0, sideIncome(p));
  const estimate = opts.income ?? estimatedIncome(p, year);
  // ---- the means test (see MEANS_TAPER)
  const pensioner = !salary && (p.retired || age >= PENSION_AGE);
  const benefitOk = !pensioner && age >= 23 && age < PENSION_AGE && !p.retired && !atParents && !selfEmployed(p);
  const spell = (p.ext?.econ as EconExt | undefined)?.jobless ?? 0;
  let g = 0;
  let t = MEANS_TAPER;
  if (pensioner) {
    g = pensionFor(p, basic, age);
    t = 0;
  } else {
    // shop V2: a full-time small-business owner is self-employed: no odd-jobs benefits (the floor below still applies)
    // (a worker of pension age keeps at least what the pension would pay, tapered: working past 65 is never worse)
    const out = benefitOk ? benefitShare(p.countryId, spell) * basic : salary && age >= PENSION_AGE ? pensionFor(p, basic, age) : 0;
    // in-work support: never for a student or at the parents' (career debt check 2026-12-09: care from 70 counts)
    const inWork = salary && !atParents && p.school !== 'university' ? MEANS_TAPER * IN_WORK_TOP * (cost + care) : 0;
    g = Math.max(out, inWork) - MEANS_TAPER * pay;
  }
  const floorOk = !salary && age >= 23 && (pensioner || (!atParents && p.school !== 'university'));
  const assets = homeEquity(p.home) + businessCash(p) - ASSET_TEST * col;
  const mt: MeansTest = { y: year, g: Math.max(0, g), t, est: Math.round(estimate), paid: 0 };
  if (floorOk) mt.floor = { need: cost + care, cut: (1 - HARDSHIP_BASICS) * cost, m: Math.max(0, p.money), a: Math.max(0, assets) };
  const at = supportAt(mt, estimate);
  const support = at.support;
  const net = at.net;
  mt.paid = support + net;
  // no savings left for the year: the basics are cut as far as the shortfall needs (HARDSHIP_BASICS at most)
  const cut = Math.min(mt.floor?.cut ?? 0, at.short);
  const hardship = cut > 0;
  if (hardship) {
    const k = 1 - cut / cost;
    living *= k;
    kids *= k;
    rent *= k;
    cost -= cut;
  }
  // the mortgage instalment comes first: the household spends from what is left after it; so does interest (household
  // income V2: interest is collected from the money above the basics, see debtInterest)
  const instalment = mortgagePayment(p);
  const surplus = pay + support + net + other - cost - care - instalment;
  // V2.1 P0: interest is collected from the money left above the basics out of ALL usable income (usableOutside: a
  // company's dividends, rent, fund income, freelance work), not only the wage and the shop's payout: with the same
  // usable income and the same debt, a salaried and a self-employed household pay the same interest. The lifestyle
  // spending below keeps its old base (the wage, support and the shop's payout), so this changes collection only.
  const outside = usableOutside(p, year, 'current').outside;
  const collect = surplus + Math.max(0, outside - other);
  // V2.1 play test (scenario 6): a business books its payout before the budget (shop-owner.ts shopSchedule), the wage
  // comes after it. Interest, the lifestyle's debt and savings shares and the wealth creep read the money as it stood
  // before this year's income, whatever its source, so an indebted owner pays interest on the year's opening debt like
  // an indebted employee does (before, the payout had already cleared the debt: no interest, a full lifestyle share)
  const opening = { ...p, money: p.money - preBudgetIncome(p, year) };
  const interest = debtInterest(opening, salary > 0 || outside > 0, hardship, collect).interest;
  // Doruk 12:52 item 5: owning the home no longer changes the optional spending. An owner spends on lifestyle what a
  // renter with the same income would: the rent it no longer pays (or the instalment, when that is more) counts as its
  // housing here, so the rent saved is saved, not spent, and not cut from the lifestyle either.
  const rentSaved = p.home.owned ? Math.max(0, rentEquivalent - instalment) : 0;
  // V2.1 task 8: a lavish household spends out of every usable income (a company's dividends, rent, fund income, freelance
  // work: `collect`), and carries the lavish extras whatever comes in (lavishExtra); normal and frugal keep the old base
  // (the wage, support and the shop's payout: P0 note, left to the property and business balance)
  const lavish = lifestyleOf(p) === 'lavish';
  const settled = age >= 23 && !atParents && p.school !== 'university';
  const lifestyle = lifestyleSpend(opening, (lavish ? collect : surplus) - interest - rentSaved, col) + (settled ? lavishExtra(opening, basic, col) : 0);
  // the floor the safety net covers: the (cut) basics and care, not housing above them, not interest
  const floor = mt.floor ? cost + care : 0;
  cost += lifestyle;
  cost += instalment;
  cost += care;
  let plan = 0;
  // a repayment plan (the bank letter) or a tightened belt (the spending question, debt-cascade.ts): 10% less, but no
  // more than the debt (Economy V2: before, the cut fell away all at once at the first coin of savings)
  if (('debt_plan' in p.flags || 'debt_belt' in p.flags) && opening.money < 0) {
    plan = -Math.min(0.1 * cost, -opening.money);
    cost += plan;
  }
  // on top: spending that grows with savings, and interest
  let wealth = 0;
  if (age >= 23) {
    const creep = WEALTH_SPEND * Math.max(0, opening.money - WEALTH_CUSHION * col);
    const rich = RICH_SPEND * Math.max(0, opening.money - RICH_CUSHION * col);
    cost += creep;
    cost += rich;
    wealth = creep + rich;
  }
  // housing V2 (engine/housing.ts): property tax + maintenance by the building's age; the relief cap defers maintenance
  const upkeep = p.home.owned ? playerUpkeep(p, pay + support, year) : 0;
  cost += upkeep;
  cost += interest;
  return {
    pay, cost, support, net, lifestyle, surplus: collect, hardship: hardship || undefined, floor: mt.floor ? floor : undefined, means: mt,
    lines: { living, kids, rent, instalment, upkeep, care, lifestyle, wealth, interest, plan },
    ...(!p.home.owned && currentTier(p) === 'parents' && { parentsHome: true }),
  };
}

/** The household's share of a business's own cash (the floor's asset test): a Boss company's till, a shop's `cash`. */
export function businessCash(p: Player): number {
  const ext = p.ext as Record<string, { company?: { cash?: unknown; ownership?: unknown } | null; cash?: unknown } | undefined> | undefined;
  const comp = ext?.boss?.company;
  const boss = comp && typeof comp.cash === 'number' && typeof comp.ownership === 'number' ? Math.max(0, comp.cash) * comp.ownership : 0;
  const side = typeof ext?.side?.cash === 'number' ? Math.max(0, ext.side.cash as number) : 0;
  return boss + side;
}

/**
 * Safety net (Economy V2): last-resort assistance tops a jobless household (or a pensioner) up to the floor (the cut
 * basics and care). Household income V2: computed in the budget (supportAt): savings and income count first, home equity
 * and business cash above ASSET_TEST years of living costs count coin for coin, all continuous (before: 1 coin of savings
 * or of equity above the test switched the whole floor off, ₺225,000 for ₺40 more in the bank).
 */
export function safetyNet(p: Player, age: number, b: Budget): number {
  if (b.pay > 0 || age < 23 || p.jailYears > 0) return 0;
  return Math.max(0, Math.round(b.net ?? 0));
}
/** Rough yearly income for affordability checks (mortgages): take-home pay, or the pension once retired. */
// V2.1 P0: plus the usable income from outside the budget (`other`, creditIncome)
export function yearlyIncome(p: Player, salary: number, other = 0): number {
  if (salary) return salary * NET_PAY + Math.max(0, other);
  const country = getCountry(p.countryId);
  return (p.retired ? pensionFor(p, country.costOfLiving, PENSION_AGE) : 0) + Math.max(0, other);
}
