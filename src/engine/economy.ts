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
export function debtInterest(p: Pick<Player, 'money' | 'home' | 'countryId' | 'flags' | 'retired'>, working: boolean, floor = false): DebtInterest {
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
  if (floor) ur = Math.min(ur, PLAN_RATE);
  const frozen = plan && !working && !p.retired;
  const interest = frozen ? 0 : secured * sr + unsecured * ur;
  return { debt, free, secured, unsecured, securedRate: sr, unsecuredRate: ur, plan, frozen, floor, interest };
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

/** Whether a bank lends `amount` to this borrower: the instalment must fit in MORTGAGE_MAX_SHARE of take-home pay. */
export function canBorrow(age: number, salary: number, amount: number, countryId?: string): boolean {
  if (amount <= 0) return true;
  if (!salary) return false;
  return annuity(amount, mortgageRate(countryId), loanTerm(age)) <= MORTGAGE_MAX_SHARE * salary * NET_PAY;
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

/** This year's mortgage instalment (0 without a loan). */
export const mortgagePayment = (p: Player) => (p.home.owned && p.home.loan ? Math.min(p.home.loan.payment, p.home.loan.balance) : 0);

/**
 * Books one yearly instalment (the money itself leaves with the yearly budget, see yearBudget). Returns true when
 * this was the last one and the loan is gone.
 */
export function payMortgage(p: Player): boolean {
  const loan = p.home.loan;
  if (!loan || !p.home.owned) return false;
  loan.balance = Math.max(0, loan.balance - Math.min(loan.payment, loan.balance));
  loan.yearsLeft = Math.max(0, loan.yearsLeft - 1);
  if (loan.balance > 0 && loan.yearsLeft > 0) return false;
  delete p.home.loan;
  return true;
}

/** Real yearly growth of an owned home's value. */
export const HOME_GROWTH = 0.01;
/** Owning your home cuts living costs (no rent). */
export const OWNER_DISCOUNT = 0.7;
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
  /** `cost` split by what it pays for (money P0, 2026-12-11): the lines add up to `cost`. */
  lines?: BudgetLines;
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
export type YearLineKey = 'home' | 'side' | 'rentIn' | 'divIn' | 'propCost' | 'propLoan' | 'familyLoanIn' | 'familyLoanOut';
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
export const lifestyleOf = (p: Player): Lifestyle => {
  const v = (p.ext?.engine as { lifestyle?: unknown } | undefined)?.lifestyle;
  return v === 'frugal' || v === 'lavish' ? v : 'normal';
};
/** Share of the money left above the basics that the household spends this year. */
export function lifestyleShare(p: Player, col: number): number {
  const level = lifestyleOf(p);
  if (p.money < 0) return Math.min(LIFESTYLE_SHARE_IN_DEBT, level === 'frugal' ? LIFESTYLE_FRUGAL : LIFESTYLE_SHARE_IN_DEBT);
  if (level === 'frugal') return LIFESTYLE_FRUGAL;
  if (level === 'lavish') return LIFESTYLE_LAVISH;
  return p.money < SAVINGS_CUSHION * col ? LIFESTYLE_SHARE_SAVING : LIFESTYLE_SHARE;
}

export function yearBudget(p: Player, age: number, salary: number, partner: boolean, kidsAtHome: number): Budget {
  const country = getCountry(p.countryId);
  const col = country.costOfLiving;
  const pay = salary * NET_PAY;
  if (age < 18) return { pay, cost: 0, support: 0 };
  if (p.jailYears > 0) return { pay: 0, cost: 0, support: 0 };
  const adults = col * (partner ? 0.7 : 1);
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
  // playtest round 3 (Y3): last year's profit from a small business (p.ext.side, paid straight into the account) is
  // income like a wage: benefits are means-tested against it, and the household spends from it as from pay. Before,
  // "run a business, stay unemployed" beat every career by four times.
  const other = Math.max(0, sideIncome(p));
  // care and medicine from 70 (added to the costs below)
  const care = age >= 70 ? col * Math.min(0.4, 0.02 * (age - 69)) : 0;
  let support = 0;
  let hardship = false;
  if (!salary) {
    if (p.retired || age >= PENSION_AGE) support = pensionFor(p, basic, age);
    else if (age >= 23 && !atParents && !selfEmployed(p)) {
      // (shop V2: a full-time small-business owner is self-employed: no odd-jobs benefits; the floor below still applies)
      // Economy V2: benefits by country, household and the length of the spell (odd jobs included)
      const spell = (p.ext?.econ as EconExt | undefined)?.jobless ?? 0;
      support = Math.max(0, benefitShare(p.countryId, spell) * basic - other - companyIncome(p));
    }
    // no savings left: the household lives on the floor (a pensioner too: pension credit)
    hardship = onFloor(p, age, salary);
  } else if (!atParents && p.school !== 'university') support = Math.max(0, IN_WORK_FLOOR * cost + care - pay - other - companyIncome(p));
  // career debt check (2026-12-09): the top-up of a low wage now covers the care costs from 70 too. Before, a modest
  // earner who kept working past 70 got poorer every year than one who retired (whom the safety net covers).
  // the mortgage instalment comes first: the household spends from what is left after it
  const instalment = mortgagePayment(p);
  if (hardship) {
    cost *= HARDSHIP_BASICS;
    living *= HARDSHIP_BASICS;
    kids *= HARDSHIP_BASICS;
  }
  const share = hardship ? 0 : lifestyleShare(p, col);
  let lifestyle = share * Math.max(0, pay + support + other - cost - care - instalment);
  cost += lifestyle;
  // the rent part of the basics: what an owner no longer pays (OWNER_DISCOUNT); a renter's lifestyle carries no rent
  let rent = 0;
  if (p.home.owned) {
    cost *= OWNER_DISCOUNT;
    living *= OWNER_DISCOUNT;
    kids *= OWNER_DISCOUNT;
    lifestyle *= OWNER_DISCOUNT;
  } else {
    rent = (living + kids) * (1 - OWNER_DISCOUNT);
    living -= rent * (living / Math.max(1e-9, living + kids));
    kids = cost - lifestyle - rent - living;
  }
  // the floor the safety net covers: the (cut) basics and care, not housing above them, not interest
  const floor = hardship ? cost - lifestyle + care : 0;
  cost += instalment;
  cost += care;
  let plan = 0;
  // a repayment plan (the bank letter) or a tightened belt (the spending question, debt-cascade.ts)
  if (('debt_plan' in p.flags || 'debt_belt' in p.flags) && p.money < 0) {
    plan = -0.1 * cost;
    cost *= 0.9; // a repayment plan: fewer takeaways, no holidays
  }
  // on top: spending that grows with savings, and interest
  let wealth = 0;
  if (age >= 23) {
    const creep = WEALTH_SPEND * Math.max(0, p.money - WEALTH_CUSHION * col);
    const rich = RICH_SPEND * Math.max(0, p.money - RICH_CUSHION * col);
    cost += creep;
    cost += rich;
    wealth = creep + rich;
  }
  // housing V2 (engine/housing.ts): property tax + maintenance by the building's age; the relief cap defers maintenance
  const upkeep = p.home.owned ? playerUpkeep(p, pay + support, p.birthYear + age) : 0;
  cost += upkeep;
  const interest = debtInterest(p, salary > 0, hardship).interest;
  cost += interest;
  return { pay, cost, support, lifestyle, hardship: hardship || undefined, floor: hardship ? floor : undefined, lines: { living, kids, rent, instalment, upkeep, care, lifestyle, wealth, interest, plan } };
}

/**
 * Safety net (Economy V2): last-resort assistance tops a jobless household with no savings up to the floor (the cut
 * basics and care), when it has no home equity above ASSET_TEST years of living costs to draw on first. Before, every
 * jobless adult in debt was topped up to break even every year, whatever the home or the debt, so unemployment never
 * deepened a debt and never cost a home.
 */
export function safetyNet(p: Player, age: number, b: Budget): number {
  if (b.pay > 0 || age < 23 || p.jailYears > 0 || !b.hardship || !b.floor) return 0;
  if (homeEquity(p.home) > ASSET_TEST * getCountry(p.countryId).costOfLiving) return 0;
  return Math.max(0, Math.round(b.floor - b.support - Math.max(0, sideIncome(p))));
}

/** Rough yearly income for affordability checks (mortgages): take-home pay, or the pension once retired. */
export function yearlyIncome(p: Player, salary: number): number {
  if (salary) return salary * NET_PAY;
  const country = getCountry(p.countryId);
  return p.retired ? pensionFor(p, country.costOfLiving, PENSION_AGE) : 0;
}
