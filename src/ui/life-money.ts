import type { GameState, Lang, Player } from '../engine/types';
import { nextSalaryOf } from '../engine/game';
import { PENSION_AGE } from '../engine/economy';
import { ownsJobBusiness } from '../engine/income-groups';
import { bizPlace, sideBiz } from '../content/base/side-business';
import { T } from '../i18n/ui';
import { fmtShort } from './money';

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
    k: salary && p.jobYears === 0 && p.jailYears === 0 ? T('Salary · from next year') : T('Salary / yr'),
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
