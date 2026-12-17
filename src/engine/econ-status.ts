import type { Player } from './types';
import type { MeansTest } from './economy';
import { stableSeed } from './rng';

/**
 * Economy V2, P0 (unemployment, debt and economic collapse; Doruk, 2026-12-15). The money story of one life, kept on
 * the player as p.ext.econ next to the years of service (economy.ts). Every field is optional, so old saves load:
 * a save without them reads as "nothing happened yet" and the counters start from the next birthday.
 *
 * What is tracked, and why apart (Doruk: negative cash, negative net worth, payment difficulty and bankruptcy are
 * different states):
 * - jobless: the current spell without work (an adult of 23–64, not a student, not retired, not in prison), in years;
 *   joblessTotal and joblessMax over the life. The benefit falls after the first years of a spell (economy.ts) and a
 *   long spell can cost a rung and some pay at the next hire (reentryOffer).
 * - negCash: years that ended with cash below zero. negWorth: years that ended with net worth (cash + home equity +
 *   holdings) below zero. A home owner can have the first without the second.
 * - insolvent: consecutive years in which the household could not meet its debts (see isInsolvent); insolventTotal.
 * - stage: the highest step of the debt cascade reached in the current debt episode (0 none, 1 first warning,
 *   2 spending cut, 3 bank letter / restructuring, 4 family asked, 5 assets sold, 6 cheaper home, 7 bankruptcy,
 *   8 fresh start), with debtSince the year the episode began. Back above zero: the episode closes.
 * - bankrupt (count), bankruptY (last), creditUntil (no new loans before this year), recoverY / recoverYears (the year
 *   net worth was back above RECOVERY_COL of a year's living costs after the last bankruptcy, and how long it took).
 * - help: family help per helper (person id): times asked, last year asked, gifts, and what is still owed back.
 * - scar: a lower starting pay after a long gap, until a year (reentryOffer).
 */
export interface FamilyHelp {
  /** Times asked (or helped unasked). */
  n: number;
  /** Last year asked. */
  y: number;
  /** Times the answer was a gift. */
  gifts?: number;
  /** Times the answer was no. */
  refused?: number;
  /** Money still owed back to this helper (a loan). */
  owed?: number;
  /** The helper's first name, for the repayment line after a death. */
  name?: string;
}

export interface EconExt {
  /** Years in a full-time job (economy.ts serviceYears). */
  service?: number;
  jobless?: number;
  joblessTotal?: number;
  joblessMax?: number;
  negCash?: number;
  negWorth?: number;
  insolvent?: number;
  insolventTotal?: number;
  stage?: number;
  debtSince?: number;
  /** Year each cascade event was last opened, by stage (2..7), so a stage does not come back every year. */
  stageY?: Record<string, number>;
  bankrupt?: number;
  bankruptY?: number;
  creditUntil?: number;
  recoverY?: number;
  recoverYears?: number;
  /** The first year in hardship of the current spell (living on the floor), for the one-time log line. */
  hardshipY?: number;
  /** V2.1 (P2): the year and the kind (biz, support, none) and the benefits named (a) of the last "bare minimum" log line, so it does not come every year. */
  hardshipNote?: { y: number; k: string; a?: number };
  help?: Record<string, FamilyHelp>;
  scar?: { f: number; until: number };
  /** Last year the tracker ran (one count per year, even when the tick runs twice in a test). */
  y?: number;
  /** Household income V2: this year's means test, waiting for the year-end true-up (economy.ts MeansTest). */
  mt?: MeansTest;
  /** Last realized means-test income (business, rent, dividends), the next budget's estimate. */
  mi?: { y: number; v: number };
  /** The owners' share of this year's business profit, booked by business packs (bookOwnerProfit). */
  biz?: { y: number; v: number };
}

/**
 * Household income contract (hane-geliri/SOZLESME.md): a business pack reports the household's share of this year's
 * business result, paid out or kept in the business, once per business per year. The means test counts the larger of
 * this and the business cash the household drew, so profit kept inside a business does not unlock support.
 */
export function bookOwnerProfit(p: Pick<Player, 'ext'>, year: number, amount: number): void {
  const e = econOf(p);
  if (!e.biz || e.biz.y !== year) e.biz = { y: year, v: 0 };
  e.biz.v += Math.round(amount);
}

export const econOf = (p: Pick<Player, 'ext'>): EconExt => ((p.ext ??= {}).econ ??= {}) as EconExt;
const peek = (p: Pick<Player, 'ext'>): EconExt => (p.ext?.econ ?? {}) as EconExt;

/** What the sims and the UI read (no writes, no RNG). Field names are stable: scripts/econ-v2 reads them. */
export interface EconStatus {
  joblessYears: number;
  joblessTotal: number;
  joblessMax: number;
  negCashYears: number;
  negWorthYears: number;
  insolventYears: number;
  insolventTotal: number;
  insolvent: boolean;
  stage: number;
  debtSince?: number;
  bankruptcies: number;
  lastBankruptcy?: number;
  creditBlockedUntil?: number;
  recoveryYear?: number;
  recoveryYears?: number;
  familyOwed: number;
  familyAsks: number;
}

export function econStatus(p: Pick<Player, 'ext'>): EconStatus {
  const e = peek(p);
  const help = Object.values(e.help ?? {});
  return {
    joblessYears: e.jobless ?? 0,
    joblessTotal: e.joblessTotal ?? 0,
    joblessMax: e.joblessMax ?? 0,
    negCashYears: e.negCash ?? 0,
    negWorthYears: e.negWorth ?? 0,
    insolventYears: e.insolvent ?? 0,
    insolventTotal: e.insolventTotal ?? 0,
    insolvent: (e.insolvent ?? 0) > 0,
    stage: e.stage ?? 0,
    debtSince: e.debtSince,
    bankruptcies: e.bankrupt ?? 0,
    lastBankruptcy: e.bankruptY,
    creditBlockedUntil: e.creditUntil,
    recoveryYear: e.recoverY,
    recoveryYears: e.recoverYears,
    familyOwed: help.reduce((a, h) => a + (h.owed ?? 0), 0),
    familyAsks: help.reduce((a, h) => a + h.n, 0),
  };
}

/** No new loans (mortgage, car, property) while a bankruptcy is on the record. */
export const CREDIT_BLOCK_YEARS = 7;
export const creditBlocked = (p: Pick<Player, 'ext'>, year: number) => (peek(p).creditUntil ?? -Infinity) > year;

/** Raises the cascade stage of the current episode (never lowers it). */
export function reachStage(p: Pick<Player, 'ext'>, stage: number, year: number): void {
  const e = econOf(p);
  e.stage = Math.max(e.stage ?? 0, stage);
  (e.stageY ??= {})[String(stage)] = year;
}
export const stageYear = (p: Pick<Player, 'ext'>, stage: number): number | undefined => peek(p).stageY?.[String(stage)];

/**
 * Insolvency (cannot meet its obligations): debt beyond what the home can secure that is larger than a year of living
 * costs and two years of the household's income, or interest due that eats more than half of the income.
 */
export const INSOLVENT_INCOME_YEARS = 2;
export function isInsolvent(unsecured: number, interestDue: number, income: number, col: number): boolean {
  if (unsecured > Math.max(col, INSOLVENT_INCOME_YEARS * income)) return true;
  return interestDue > 0 && interestDue > 0.5 * Math.max(income, 0.1 * col);
}

export interface YearFacts {
  year: number;
  age: number;
  /** In work this year (any job, part-time included). */
  working: boolean;
  /** Counts as jobless: 23–64, no job, not a student, not retired, not in prison, not a full-time founder. */
  jobless: boolean;
  money: number;
  worth: number;
  insolvent: boolean;
  /** The country's cost of living (for the recovery threshold). */
  col: number;
}

/**
 * The fresh start counts once net worth is back above this share of a year's living costs (a bankruptcy leaves the
 * account at zero, so "above zero" would come with the first saved coin).
 */
export const RECOVERY_COL = 0.5;

/** One yearly update of the counters (game.ts yearlyTick, after the budget). Returns what changed, for log lines. */
export function trackEconYear(p: Player, f: YearFacts): { recovered?: number; creditBack?: boolean } {
  const e = econOf(p);
  if (e.y === f.year) return {};
  e.y = f.year;
  const out: { recovered?: number; creditBack?: boolean } = {};
  if (f.jobless) {
    e.jobless = (e.jobless ?? 0) + 1;
    e.joblessTotal = (e.joblessTotal ?? 0) + 1;
    e.joblessMax = Math.max(e.joblessMax ?? 0, e.jobless);
  } else if (f.working) {
    delete e.jobless;
    delete e.hardshipY;
  }
  if (f.money < 0) {
    e.negCash = (e.negCash ?? 0) + 1;
    e.debtSince ??= f.year;
  } else {
    delete e.debtSince;
    delete e.stage;
    delete e.stageY;
    delete e.hardshipY;
  }
  if (f.worth < 0) e.negWorth = (e.negWorth ?? 0) + 1;
  if (f.insolvent) {
    e.insolvent = (e.insolvent ?? 0) + 1;
    e.insolventTotal = (e.insolventTotal ?? 0) + 1;
  } else delete e.insolvent;
  // fresh start: the first year after a bankruptcy that ends with half a year of living costs of one's own
  if (e.bankruptY !== undefined && (e.recoverY === undefined || e.recoverY < e.bankruptY) && f.year > e.bankruptY && f.worth >= RECOVERY_COL * f.col) {
    e.recoverY = f.year;
    e.recoverYears = f.year - e.bankruptY;
    out.recovered = e.recoverYears;
  }
  if (e.creditUntil !== undefined && f.year === e.creditUntil) out.creditBack = true;
  return out;
}

// ---------------------------------------------------------------- re-entry after a long gap

/** A gap of this many years or less never costs anything at the next hire. */
export const REENTRY_FREE_YEARS = 1;
/** Chance of a lower start per year of gap above the free year, before experience and education. */
export const REENTRY_PER_YEAR = 0.15;
export const REENTRY_MAX = 0.75;
/** Experience in the same line of work (years of service, capped) and a degree soften it. */
export const REENTRY_EXPERIENCE = 0.02;
export const REENTRY_EXPERIENCE_CAP = 0.3;
export const REENTRY_DEGREE = 0.1;
/** The lower start: one rung down when there is one, and this much less pay for REENTRY_SCAR_YEARS years. */
export const REENTRY_PAY_CUT = 0.12;
export const REENTRY_SCAR_YEARS = 3;

/** The chance that a hire after a gap of `gap` years starts lower. No RNG. */
export function reentryRisk(gap: number, serviceYears: number, sameTrack: boolean, degree: boolean): number {
  if (gap <= REENTRY_FREE_YEARS) return 0;
  let x = Math.min(REENTRY_MAX, REENTRY_PER_YEAR * (gap - REENTRY_FREE_YEARS));
  if (sameTrack) x -= Math.min(REENTRY_EXPERIENCE_CAP, REENTRY_EXPERIENCE * serviceYears);
  if (degree) x -= REENTRY_DEGREE;
  return Math.max(0, x);
}

export interface ReentryOffer {
  level: number;
  /** Share of the pay cut for the first years (0: none). */
  cut: number;
  risk: number;
}

/**
 * The offer an employer makes after a gap: the same for the whole year and the same job (stableSeed, s.rng untouched),
 * so the board shows what the hire gives. `level` is the usual hire rung for the age.
 */
export function reentryOffer(p: Pick<Player, 'id' | 'ext'>, year: number, jobId: string, level: number, serviceYears: number, sameTrack: boolean, degree: boolean): ReentryOffer {
  const gap = peek(p).jobless ?? 0;
  const risk = reentryRisk(gap, serviceYears, sameTrack, degree);
  if (risk <= 0) return { level, cut: 0, risk };
  const roll = stableSeed(`${p.id}:${year}:${jobId}:reentry`) / 2 ** 32;
  if (roll >= risk) return { level, cut: 0, risk };
  return { level: Math.max(0, level - 1), cut: REENTRY_PAY_CUT, risk };
}

/** The pay factor of a hire after a gap this year (1 without one). */
export function payScar(p: Pick<Player, 'ext'>, year: number): number {
  const sc = peek(p).scar;
  return sc && year < sc.until ? sc.f : 1;
}
