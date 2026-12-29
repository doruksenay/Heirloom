import type { GameState, Lang, Player } from '../engine/types';
import { nextSalaryOf } from '../engine/game';
import { PENSION_AGE } from '../engine/economy';
import { ownsJobBusiness } from '../engine/income-groups';
import { bizDebts, bizNameOf, bizPlace, sideBiz, yearPnlOf } from '../content/base/side-business';
import { makeCtx } from '../engine/context';
import { T } from '../i18n/ui';
import { fmtShort } from './money';
import { peekTr } from '../content/culture-tr/common';

// The Life screen's money words (play test 2026-12-15), kept apart from the screen so the tests can read them.

/**
 * The second tile: the salary the next year brings, or, for an owner who draws none (item 1: the owner of a bakery saw
 * "Salary / yr ₺800 bin"; item 6: an heir running the family's atelier saw "—"), what the business paid home last year.
 */
export function payTile(s: GameState, lang: Lang): { k: string; v: string } {
  const p = s.player;
  const salary = nextSalaryOf(s);
  const biz = sideBiz(p);
  if (biz && !salary && (ownsJobBusiness(p) || (!p.jobId && !p.retired && !p.school)))
    return { k: T('Business / yr'), v: biz.paidY !== undefined ? fmtShort(biz.paid ?? 0, p.countryId, lang, true) : '—' };
  // friend playtest: hired this year, a 612k salary next to 1,520 in the bank; the first salary comes with the next year
  return {
    k: salary && p.jobYears === 0 && p.jailYears === 0 ? T('Salary next year') : T('Salary / yr'),
    v: salary ? fmtShort(salary, p.countryId, lang, true) : '—',
  };
}

/** Item 6: an adult with a business and no job is running it, not out of work ("Own business · atelier"). */
export function businessStatus(p: Player, lang: Lang): string | undefined {
  const biz = sideBiz(p);
  return biz ? T('Own business · {biz}', { biz: bizPlace(biz, lang) }) : undefined;
}

/**
 * Item 16: the label of the budget's support line. A pensioner who still works gets the pension (tapered against the
 * pay, economy.ts yearBudget), not a low-pay top-up; the check for the pension age comes first.
 */
export function supportLabel(age: number, retired: boolean, gross: number): string {
  return age >= PENSION_AGE || retired ? T('Pension') : gross > 0 ? T('Low-pay top-up') : T('Benefits and odd jobs');
}

/** One line of the business card on the Bank sheet (game money; `sub` lines explain the line above). */
export interface BizRow {
  key: string;
  label: string;
  amount: number;
  sub?: string;
  tone?: 'good' | 'bad';
}

/**
 * V2.1 (P2, Doruk: "işletme cirosu/gideri/kârı/kasası/eve giren ayrışsın"): the business's last books as rows, kept apart
 * from the household's money: turnover, costs, the profit or the loss, what was paid home (wage and payout), what stayed
 * in or came out of the till, the till at the year's end, the business's debts. `estimate` is a separate list: an ordinary
 * and a bad year at today's prices (shop-owner.ts manageEvent's own numbers), never mixed with what happened. Pure.
 */
export function businessYear(s: GameState): { year: number; name: string; share: number; done: BizRow[]; estimate: BizRow[] } | undefined {
  const b = sideBiz(s.player);
  const k = b?.year;
  if (!b || !k) return undefined;
  const lang = s.lang ?? 'en';
  const pnl = k.pnl;
  const costs = pnl.revenue - pnl.result;
  const home = k.cash.wage + k.cash.toOwner;
  const done: BizRow[] = [];
  const add = (key: string, label: string, amount: number, extra: Partial<BizRow> = {}) => done.push({ key, label, amount: Math.round(amount), ...extra });
  add('sales', T('Turnover (sales)'), pnl.revenue);
  add('costs', T('Costs'), -costs, {
    tone: 'bad',
    sub: T('Materials {m}, rent {r}, staff {w}, other {o}, interest and tax {i}', {
      m: fmtShort(pnl.materials, s.player.countryId, lang),
      r: fmtShort(pnl.rent, s.player.countryId, lang),
      w: fmtShort(pnl.staff + pnl.cover, s.player.countryId, lang),
      o: fmtShort(pnl.energy + pnl.other, s.player.countryId, lang),
      i: fmtShort(pnl.interest + pnl.tax, s.player.countryId, lang),
    }),
  });
  add('result', pnl.result < 0 ? T('Loss') : T('Profit'), pnl.result, { tone: pnl.result < 0 ? 'bad' : 'good' });
  add('home', T('Paid home to the household'), home, {
    tone: home > 0 ? 'good' : undefined,
    sub: k.cash.wage > 0 && k.cash.toOwner > 0 ? T('Your wage {w}, payout {p}', { w: fmtShort(k.cash.wage, s.player.countryId, lang), p: fmtShort(k.cash.toOwner, s.player.countryId, lang) }) : undefined,
  });
  if (k.cash.toPartner > 0) add('partner', T('Paid to the partner'), k.cash.toPartner);
  if (k.cash.familyRepay > 0) add('family', T('Paid back to families who lent'), k.cash.familyRepay);
  if (k.cash.principal > 0) add('principal', T('Bank loan repaid'), k.cash.principal);
  add('till', T('Till at the end of {year}', { year: k.y }), k.cash.closing, { sub: T('The business’s own money: not in your bank account'), tone: k.cash.closing < 0 ? 'bad' : undefined });
  const debts = bizDebts(b);
  if (debts > 0) add('debts', T('Business debts now'), -debts, { tone: 'bad' });
  const c = makeCtx(s);
  const ord = yearPnlOf(c, b, 1).result;
  const bad = yearPnlOf(c, b, 0.5).result;
  const estimate: BizRow[] = [
    { key: 'ordinary', label: T('An ordinary year at today’s prices'), amount: Math.round(ord), tone: ord < 0 ? 'bad' : undefined },
    { key: 'bad', label: T('A bad year (half the customers)'), amount: Math.round(bad), tone: bad < 0 ? 'bad' : undefined },
  ];
  return { year: k.y, name: bizNameOf(lang, b), share: b.share ?? 1, done, estimate };
}

/**
 * Play test V2.1 (item 7): a graduate who stays a year to sit the YKS again (mezuna kalmak, culture-tr milestones.ts
 * inRetakeYear) was shown as "Unemployed" on the Life screen. Not at school, no degree yet, no job, a retake on file.
 */
export function preparingForExam(p: Pick<Player, 'countryId' | 'school' | 'education' | 'jobId' | 'jailYears' | 'ext'>): boolean {
  return p.countryId === 'tr' && peekTr(p as Player)?.retake !== undefined && p.school === null && p.education === 'highschool' && !p.jobId && p.jailYears === 0;
}
