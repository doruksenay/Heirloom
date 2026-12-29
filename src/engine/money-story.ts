/**
 * Economy V2 · interface (Doruk, 2026-12-15: "oyuncu parasının neden azaldığını veya arttığını anlayabilmeli"): pure
 * readers that turn the engine's money records into what the Bank sheet says. Nothing here changes a save or draws
 * from the RNG; every number is read from the same records the yearly budget and the cash ledger write.
 */
import { mortgagePayoff } from './economy';
import type { CashCategory } from './cash-ledger';
import type { Mortgage } from './types';

/** One yearly mortgage instalment, split into the interest it pays and the part that pays the loan down. */
export interface InstalmentSplit {
  /** The instalment (equal to the budget's instalment line). */
  total: number;
  interest: number;
  principal: number;
}

/**
 * The split of the instalment the loan is about to pay (call it before payMortgage books the instalment). The loan is
 * an annuity at `loan.rate`: the interest of a year is the rate on what is still owed (the remaining instalments
 * discounted at the rate, economy.ts mortgagePayoff), the rest of the instalment repays the principal. Older loans
 * have no rate (a flat charge folded into the balance): no split, undefined. Whole units; interest + principal = total.
 */
export function instalmentSplit(loan: Mortgage | undefined, total = loan ? Math.min(loan.payment, loan.balance) : 0): InstalmentSplit | undefined {
  if (!loan || !loan.rate || loan.yearsLeft <= 0 || total <= 0) return undefined;
  const owed = mortgagePayoff(loan);
  const t = Math.round(total);
  const interest = Math.max(0, Math.min(t, Math.round(owed * loan.rate)));
  return { total: t, interest, principal: t - interest };
}

/**
 * What is owed on a loan, in the same words everywhere it changes hands (playtest round 5, #9: the hand-over showed one
 * amount and the heir's log another): what clearing it today takes, and what is paid if every instalment runs its
 * course. [English, Turkish]; one amount when the two are the same.
 */
export function loanAmounts(loan: Mortgage, fmt: (n: number) => string): [string, string] {
  const today = mortgagePayoff(loan);
  if (today === loan.balance) return [`${fmt(today)} still to pay`, `ödenecek ${fmt(today)}`];
  return [`${fmt(today)} to clear today, ${fmt(loan.balance)} in yearly payments`, `bugün kapatma ${fmt(today)}, taksitlerle toplam ${fmt(loan.balance)}`];
}

/** A cash-statement row as the Bank sheet shows it. */
export interface SummaryRow {
  key: CashCategory;
  label: string;
  amount: number;
}

/**
 * Money that really came in. A repayment plan's saving is booked as a credit (it is taken off costs charged in full),
 * but it is spending that did not happen: it belongs with the costs, as a discount (play test round 5, item 7).
 */
export const cameIn = (r: { key: string; amount: number }) => r.amount > 0 && r.key !== 'plan';

/** The plain-language year: what came in, what went out, the change, and the two rows that moved the money most. */
export interface YearSummary {
  totalIn: number;
  totalOut: number;
  /** closing − opening (= totalIn − totalOut). */
  change: number;
  /** The direction the money went, and the (at most) two largest rows in that direction, largest first. */
  direction: 'up' | 'down' | 'flat';
  reasons: SummaryRow[];
}

/**
 * The summary of one statement's rows (in whatever unit they are given: the sheet passes the displayed amounts, so the
 * sentence and the table always agree). When the money went down, the reasons are the two largest outgoing rows; when
 * it went up, the two largest incoming ones. Ties keep the ledger's order.
 */
export function yearSummary(rows: SummaryRow[]): YearSummary {
  const totalIn = rows.filter(cameIn).reduce((a, r) => a + r.amount, 0);
  const totalOut = rows.filter((r) => !cameIn(r)).reduce((a, r) => a - r.amount, 0);
  const change = totalIn - totalOut;
  const direction = change < 0 ? 'down' : change > 0 ? 'up' : 'flat';
  const side = direction === 'down' ? rows.filter((r) => r.amount < 0) : direction === 'up' ? rows.filter(cameIn) : [];
  const reasons = side
    .map((r, i) => ({ r, i }))
    .sort((a, b) => Math.abs(b.r.amount) - Math.abs(a.r.amount) || a.i - b.i)
    .slice(0, 2)
    .map(({ r }) => r);
  return { totalIn, totalOut, change, direction, reasons };
}
