import type { GameState, Lang, Player } from '../engine/types';
import { nextSalaryOf, type YearMoney } from '../engine/game';
import { PENSION_AGE, RICH_CUSHION, RICH_SPEND, WEALTH_CUSHION, WEALTH_SPEND } from '../engine/economy';
import { ownsJobBusiness } from '../engine/income-groups';
import { bizDebts, bizNameOf, bizPlace, sideBiz, yearPnlOf } from '../content/base/side-business';
import { makeCtx } from '../engine/context';
import { T } from '../i18n/ui';
import { budgetMoney, fmtBudget, fmtShort } from './money';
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

/** One line of the yearly budget on the Bank sheet, as it is shown. */
export interface BudgetRow {
  k: string;
  v: string;
  tone?: 'bad' | 'good';
  sub?: string;
  head?: boolean;
  note?: boolean;
}

/** The yearly budget (engine/game.ts YearMoney) as the Bank sheet's rows, the total they add up to, and its formatter. */
export function budgetRows(b: YearMoney, p: Player, lang: Lang): { rows: BudgetRow[]; total: number; amount: (v: number) => string } {
  const f = (v: number) => fmtBudget(Math.abs(v), p.countryId, lang);
  // Doruk (2026-12-11): every amount is taken at the precision it is shown with, and the subtotals and the total are
  // sums of what is shown: a gross ₺682 bin and a net ₺511 bin show ₺171 bin of tax, not ₺170 bin
  const sh = (v: number) => budgetMoney(v, p.countryId, lang);
  const rows: BudgetRow[] = [];
  let total = 0;
  const out = (k: string, v: number, sub?: string) => {
    const n = sh(v);
    if (n <= 0) return;
    rows.push({ k, v: `−${f(n)}`, tone: 'bad', sub });
    total -= n;
  };
  const inn = (k: string, v: number) => {
    const n = sh(v);
    if (n <= 0) return;
    rows.push({ k, v: `+${f(n)}`, tone: 'good' });
    total += n;
  };
  if (b.lines) {
    const x = b.extra ?? {};
    const l = b.lines;
    // money P0 (Doruk, 2026-12-11): every kind of income and cost on its own line, the automatic ones included
    rows.push({ k: T('Income'), v: '', head: true });
    if (b.gross > 0) {
      const gross = sh(b.gross);
      const net = sh(b.pay);
      rows.push({ k: T('Salary (gross)'), v: f(gross) });
      rows.push({ k: T('Taxes and deductions'), v: `−${f(gross - net)}`, tone: 'bad' });
      rows.push({ k: T('Salary (net)'), v: f(net), note: true });
      total += net;
    }
    // play test 2026-12-15 (item 16): a pensioner who still works gets the pension (tapered), not a low-pay top-up
    inn(supportLabel(b.age, !!p.retired, b.gross), b.support);
    // econ v2 (interface): a business year can end in a loss, paid from the household's money
    inn(T('Small business profit'), x.side ?? 0);
    out(T('Small business loss'), -(x.side ?? 0));
    // play test 2026-12-15 (item 5): the wage and payout from a business's till, a company's dividends
    inn(T('Paid home by the business'), x.companyDistribution ?? 0);
    inn(T('Family loan repayments received'), x.familyLoanIn ?? 0);
    inn(T('Rent coming in'), x.rentIn ?? 0);
    inn(T('Fund returns'), x.divIn ?? 0);
    rows.push({ k: T('Spending'), v: '', head: true });
    out(T('Food, bills and getting about'), l.living);
    out(T('Children'), l.kids);
    // the tier's rent above the baseline (or a cheap room's saving) and an owned tier's upkeep come from the Home pack
    const tierHome = -(x.home ?? 0);
    const owned = b.owned ?? p.home.owned;
    const rentPaid = sh(l.rent + (owned ? 0 : tierHome));
    const instalment = sh(l.instalment);
    const upkeep = sh(l.upkeep + (owned ? tierHome : 0));
    // econ v2 (interface): the instalment's interest and principal (they add up to it; game.ts loanSplit)
    const split = b.loanSplit && instalment > 0 ? { interest: sh(b.loanSplit.interest), principal: instalment - sh(b.loanSplit.interest) } : undefined;
    const parts = [
      rentPaid > 0 ? `${T('rent')} ${f(rentPaid)}` : '',
      instalment > 0
        ? split
          ? T('loan instalment {n} ({i} interest, {p} repaying the loan)', { n: f(instalment), i: f(split.interest), p: f(split.principal) })
          : `${T('loan instalment')} ${f(instalment)}`
        : '',
      upkeep > 0 ? `${T('upkeep and tax')} ${f(upkeep)}` : '',
    ].filter(Boolean);
    const home = Math.max(0, rentPaid) + instalment + Math.max(0, upkeep);
    if (home > 0) {
      rows.push({ k: b.parentsHome ? T('Household contribution') : T('Housing'), v: `−${f(home)}`, tone: 'bad', sub: parts.length > 1 || split ? parts.join(' · ') : undefined });
      total -= home;
    }
    out(T('Care and medicine'), l.care);
    // econ v2 (interface): the interest charged this year, apart from next year's estimate (shown under the total)
    out(
      T('Interest charged this year'),
      l.interest,
      l.interest > 0 ? (l.instalment > 0 ? T('On what you owed when the yearly bills came due. The home loan instalment is under Housing.') : T('On what you owed when the yearly bills came due.')) : undefined,
    );
    out(T('Lifestyle spending'), l.lifestyle);
    // play test round 5 (item 7): a discount on the spending above, not money that came in
    const plan = sh(-l.plan);
    if (plan > 0) {
      rows.push({ k: T('Repayment plan savings'), v: `+${f(plan)}`, sub: T('Taken off your spending; not money that came in') });
      total += plan;
    }
    out(
      T('Spending that grows with savings'),
      l.wealth,
      T('A wealthier household spends more without deciding to: pricier habits, relatives you help out, insurance and fees. Each year {a}% of the savings above {n} years of living costs goes this way ({b}% above {m} years).', {
        a: Math.round(WEALTH_SPEND * 100),
        n: WEALTH_CUSHION,
        b: Math.round((WEALTH_SPEND + RICH_SPEND) * 100),
        m: RICH_CUSHION,
      }),
    );
    // play test round 5 (item 3): the car's yearly bills leave by themselves too (street-cars.ts payCarYear)
    out(T('Car running costs'), -(x.carRun ?? 0));
    out(T('Car loan instalment'), -(x.carLoan ?? 0));
    out(T('Money lent to family'), -(x.familyLoanOut ?? 0));
    out(T('Property upkeep and tax'), -(x.propCost ?? 0));
    out(T('Property loan instalment'), -(x.propLoan ?? 0));
  } else {
    // a year booked before the detailed statement (older saves): the short version
    if (b.gross > 0) {
      const gross = sh(b.gross);
      const net = sh(b.pay);
      rows.push({ k: T('Salary (gross)'), v: f(gross) });
      rows.push({ k: T('Taxes and deductions'), v: `−${f(gross - net)}`, tone: 'bad' });
      total += net;
    }
    const support = sh(b.support);
    if (support > 0) {
      rows.push({ k: T('Pension, benefits and top-ups'), v: `+${f(support)}` });
      total += support;
    }
    const style = sh(b.lifestyle ?? 0);
    const living = sh(b.cost - (b.lifestyle ?? 0));
    rows.push({ k: T('Living costs'), v: `−${f(living)}`, tone: 'bad' });
    total -= living;
    if (style > 0) {
      rows.push({ k: T('Lifestyle spending'), v: `−${f(style)}`, tone: 'bad' });
      total -= style;
    }
  }
  // T1-07: a year out of work can have nothing under "Income" or "Spending": a heading with no line under it is left out
  const shown = rows.filter((r, i) => !r.head || (!!rows[i + 1] && !rows[i + 1].head));
  return { rows: shown, total, amount: f };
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
