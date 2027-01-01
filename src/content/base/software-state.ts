import type { Ctx } from '../types';
import type { GameState, Mortgage, Player } from '../../engine/types';
import { mortgagePayoff } from '../../engine/economy';

// Software engineer pilot (Doruk, 2026-12-14): the job `engineer` (engine/careers.ts) gets a state that lasts for
// years, like the boxer's p.ext.fight. Everything lives in p.ext.software as plain numbers, so a save round-trips and
// an older save (no record) simply starts one. The events, the yearly turn, the panels and the heir: software.ts.

export const SW_JOB = 'engineer';

/** Shares in the employer, taken instead of a signing bonus (base.sw_offer). Vests over VEST_YEARS. */
export interface SwStake {
  /** Index into EMPLOYERS (software.ts). */
  firm: number;
  /** What the shares were worth on the day they were granted (money units). */
  grant: number;
  /** The company's value against that day (1 = unchanged). */
  mult: number;
  since: number;
  /** The year the holder left the job: vesting stops there. */
  left?: number;
  /** Part of the grant already sold while the rest was still vesting, 0..1 (a debt, debt-cascade.ts). */
  sold?: number;
  /** Came with an inheritance (the heir has not worked there). */
  inherited?: boolean;
  /** Who held it before, oldest first. */
  family?: string[];
  /** The heir answered what to do with it (base.sw_heir). */
  heirAsked?: boolean;
}

/** A one- or two-person software business (base.sw_found). No staff, no investors, no listing: that is the Boss pack. */
export interface SwStartup {
  uid: string;
  /** Index into IDEAS (software.ts): what the product does. */
  idea: number;
  /** Index into STARTUP_NAMES. */
  name: number;
  founded: number;
  /** On evenings beside a job, or full time. */
  mode: 'side' | 'full';
  /** Paying customers. */
  customers: number;
  /** The company's own bank account (money units); a deficit is topped up by the founder at the year's turn. */
  cash: number;
  /** Shortcuts in the product, 0..100: they slow growth and break things. */
  debt: number;
  /** A small-business bank loan, paid by the founder every year (same shape as a home loan). */
  loan?: Mortgage;
  /** Next year with a decision (base.sw_startup). */
  next: number;
  /** Who ran it before, oldest first. */
  family?: string[];
  heirAsked?: boolean;
  /** The best number of customers it ever had (for the family story). */
  peak: number;
  /**
   * Last year's profit (revenue minus costs, before anything was paid out or topped up). The means test reads it
   * (engine/economy.ts companyIncome), like a Boss company's lastProfit. Older saves lack it: 0 until the next year.
   */
  last?: number;
  /** The last year a rival took customers away (the yearly card does not call that year a good one). */
  lostY?: number;
  /** Years in a row the founder had to cover a loss from their own pocket. */
  lossYears?: number;
}

/** How an earlier generation's software life is told in the family (p.ext.swLegacy, set by onInherit). */
export interface SwLegacy {
  name: string;
  /** A system they built that was still running (index into PROJECTS), when there is one. */
  built?: number;
  builtYear?: number;
  /** The startup: its name, idea and how it ended. */
  startup?: { name: number; idea: number; peak: number; end: 'sold' | 'closed' | 'running' };
  /** A night in production the family remembers (a 3 a.m. crash). */
  crash?: number;
  year: number;
}

export interface SwExt {
  /** Shortcuts in the code you look after, 0..100. Grows every year; a high number makes the 3 a.m. crash likely. */
  debt: number;
  shipped: number;
  failed: number;
  /** Year of the next big project (base.sw_project). */
  next?: number;
  /** The last project kind (index into PROJECTS), so the next one is a different one. */
  proj?: number;
  /** Projects of this life, by kind, so none comes twice. */
  done?: number[];
  /** The best project of the career: its kind and year (the system the family will mention). */
  built?: { kind: number; year: number };
  /** Year of a production crash caused by tech debt (base.sw_project). */
  crash?: number;
  /** The rung the job board offered, while the technical interview is open. */
  apply?: number;
  /** Technical interviews taken (passed or not). */
  interviews?: number;
  /** Prepared with a paid course (once per life gives the badge). */
  course?: number;
  stake?: SwStake;
  startup?: SwStartup;
  /** What the loan of a closed startup still owes (paid every year like the open one). */
  loan?: Mortgage;
  /** A startup of this life that was sold or closed. */
  ended?: { name: number; idea: number; peak: number; end: 'sold' | 'closed'; year: number };
  /** Learned to code from the family story (base.sw_family_story). */
  kidCoder?: number;
  /** The heir answered what to do with an inherited closed-business loan (false: not yet). */
  heirLoanAsked?: boolean;
}

export const VEST_YEARS = 4;
/** A small-business loan: five equal yearly instalments at the country's home-loan rate plus this margin. */
export const SW_LOAN_TERM = 5;
export const SW_LOAN_MARGIN = 0.05;
/** Tech debt that makes the 3 a.m. crash likely. */
export const DEBT_HIGH = 60;

export const peekSw = (p: Player): SwExt | undefined => (p.ext as Record<string, unknown> | undefined)?.software as SwExt | undefined;
export function swOf(p: Player): SwExt {
  const ext = (p.ext ??= {}) as Record<string, unknown>;
  return (ext.software ??= { debt: 20, shipped: 0, failed: 0 }) as SwExt;
}
export const swLegacyOf = (p: Player): SwLegacy[] => ((p.ext as Record<string, unknown> | undefined)?.swLegacy as SwLegacy[] | undefined) ?? [];

/** Holds the software job now (not retired, not inside). */
export const isEngineer = (c: Ctx) => c.p.jobId === SW_JOB && !c.p.retired && c.p.jailYears === 0;

/** Part of the grant earned so far, whether or not some of it was sold since (all of it when inherited). */
export function earned(st: SwStake, year: number): number {
  if (st.inherited) return 1;
  const end = st.left ?? year;
  return Math.max(0, Math.min(1, (end - st.since) / VEST_YEARS));
}
/** Part of the grant that belongs to the holder: what is earned, less what was sold already. */
export const vested = (st: SwStake, year: number): number => Math.max(0, earned(st, year) - (st.sold ?? 0));
/** What the vested shares would fetch today. */
export const stakeValue = (st: SwStake | undefined, year: number) => (st ? Math.round(st.grant * st.mult * vested(st, year)) : 0);

/** The yearly fee one customer pays, in US dollars before the wage factor. */
export const FEE_USD = 2400;
/** Servers, tools, an accountant: what the company costs a year before any customer. */
export const BASE_COST_USD = 5000;
/** Full time, a second person works on it half time (a friend paid a modest wage), US dollars a year. */
export const PARTNER_USD = 30000;
/** Revenue share that goes on support, payment fees and servers that grow with the customers. */
export const VARIABLE_SHARE = 0.25;
/** What the company costs this year, in money units. No RNG. */
export const startupCosts = (st: SwStartup, wageFactor: number) =>
  Math.round((BASE_COST_USD + (st.mode === 'full' ? PARTNER_USD : 0)) * wageFactor) + Math.round(st.customers * FEE_USD * wageFactor * VARIABLE_SHARE);
/** A town's worth of small shops: a one- or two-person business does not grow past this. */
export const MAX_CUSTOMERS = 80;
/** On evenings and weekends one person can look after this many customers. */
export const SIDE_MAX = 15;
export const maxCustomers = (st: SwStartup) => (st.mode === 'full' ? MAX_CUSTOMERS : SIDE_MAX);
/** Cash the company keeps for a bad year (as a share of its yearly costs); the rest is paid out to the founder. */
export const RESERVE_SHARE = 1;
/** A buyer pays this many years of revenue (a small software business, no growth story). */
export const SALE_MULTIPLE = 2.5;

/** What a buyer would pay for the company today (revenue × multiple, plus the cash in it). */
export const startupValue = (st: SwStartup | undefined, wageFactor: number): number => startupPrice(st, wageFactor, 1);
/** A buyer's price: `factor` (a discount or a premium) is on the business; the cash in its account changes hands in full. */
export function startupPrice(st: SwStartup | undefined, wageFactor: number, factor: number): number {
  if (!st) return 0;
  const revenue = st.customers * FEE_USD * wageFactor;
  return Math.max(0, Math.round(revenue * SALE_MULTIPLE * factor + Math.max(0, st.cash)));
}
export const loanPayoff = (loan: Mortgage | undefined) => mortgagePayoff(loan);

/**
 * Software wealth for the net worth: vested shares, plus the startup's value, minus what its loans still need. A
 * startup worth less than its loan counts below zero. No RNG.
 */
export function swNetWorth(s: GameState, wageFactor: number): number {
  const sw = peekSw(s.player);
  if (!sw) return 0;
  return stakeValue(sw.stake, s.year) + startupValue(sw.startup, wageFactor) - loanPayoff(sw.startup?.loan) - loanPayoff(sw.loan);
}

/** Weight factor for the 3 a.m. outage (events-careers.ts): 1 with no record (debt 20), 0.5 clean, 3 with all debt. No RNG. */
export const outageFactor = (p: Player) => 0.5 + (peekSw(p)?.debt ?? 20) / 40;

/**
 * A child heir's business is put on hold until this age (playtest round 7, S2-03): no revenue, no bills, no growth. Only
 * an heir can own one this young (founding starts at 21). No RNG.
 */
export const SW_AWAKE_AGE = 18;

/** Runs their own small software business full time (so the engine does not push the job board at them). No RNG. */
export const fullTimeFounder = (p: Player) => peekSw(p)?.startup?.mode === 'full';
