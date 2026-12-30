import type { EstateSettlement } from '../engine/estate';
import type { Mortgage } from '../engine/types';
import { loanAmounts } from '../engine/money-story';
import { mortgagePayoff } from '../engine/economy';
import { fmtMoney } from '../engine/context';
import { T } from '../i18n/ui';

/** One line of the settlement table. `sum` lines add up to the new net worth; the others explain. */
export interface BreakdownRow {
  key: string;
  label: string;
  amount: number;
  sum: boolean;
  /** Indented detail under the line above (sibling parts, debt sources). */
  sub?: boolean;
  total?: boolean;
  /** V2.1 (P2): a section title (no amount) and a subtotal that explains (not part of the sum). */
  head?: boolean;
  subtotal?: boolean;
}

/**
 * What is owed on the home that changes hands, in the words of the heir's log (playtest round 5, #9). Empty once the
 * loan is no longer the one the settlement counted (an instalment paid, a loan to pay the brothers and sisters).
 */
export function mortgageNote(st: EstateSettlement, loan: Mortgage | undefined, countryId: string, lang: 'en' | 'tr'): string {
  if (!loan || Math.round(mortgagePayoff(loan)) !== Math.round(st.mortgage)) return '';
  return loanAmounts(loan, (n) => fmtMoney(n, countryId, lang))[lang === 'tr' ? 1 : 0];
}

/**
 * Econ v2: the settlement as rows (pure; tests/econ-v2-estate.test.ts checks that the `sum` rows add up to the new net
 * worth). Order follows the example Doruk asked for: the parent's net worth, what the heir takes, their own savings,
 * the debt that comes with it, and the new character's net worth; then what went to others.
 */
export function breakdownRows(st: EstateSettlement, owedNote = ''): BreakdownRow[] {
  const rows: BreakdownRow[] = [];
  const add = (key: string, label: string, amount: number, sum: boolean, extra: Partial<BreakdownRow> = {}) => {
    if (Math.round(amount) !== 0 || extra.total) rows.push({ key, label, amount: Math.round(amount), sum, ...extra });
  };
  const handover = st.mode === 'handover';
  add('parent', T("{name}'s total net worth", { name: st.fromName }), st.parentNetWorth, false);
  // V2.1 (P2, Doruk): what the heir takes over and what was already theirs, apart. First what comes from the estate, with
  // its debts and what keeping the home costs, and its subtotal; then the heir's own savings; then the new net worth.
  rows.push({ key: 'inheritHead', label: T('What you take over'), amount: 0, sum: false, head: true });
  const start = rows.length;
  // what the heir takes; the home at its value and what is owed on it as a debt line below (they add up the same)
  const mortgageCarried = st.homeTo === 'heir' && st.home > 0 ? st.mortgage : 0;
  add('home', T('Inherited home'), st.home + mortgageCarried, true);
  if (st.homeTo === 'none' && st.ownFlat > 0) add('flat', T('Your own flat (a family gift)'), st.ownFlat, true);
  add('inKind', T('Business, things and holdings'), st.inKind, true);
  add('cash', handover ? T('Cash given to you now') : T('Cash share of the estate'), st.cashShare + st.debt, true);
  add('trust', T('Of it, the family trust (yours alone)'), st.extra ?? 0, false, { sub: true });
  const loan = st.buyoutLoan + (st.loanRounding ?? 0);
  const debt = st.debt + mortgageCarried + loan;
  add('debt', T('Inherited debt'), -debt, true);
  add('debtUnsecured', T('Unpaid bills and loans'), -st.debt, false, { sub: true });
  add('debtMortgage', `${T('Mortgage on the home')}${owedNote ? ` (${owedNote})` : ''}`, -mortgageCarried, false, { sub: true });
  add('debtBuyout', T('Loan on the home to pay your brothers and sisters'), -loan, false, { sub: true });
  add('buyout', T('Paid to brothers and sisters from your savings'), -st.buyoutOwn, true);
  add('familyDebt', T('Still owed to brothers and sisters'), -st.familyDebt, true);
  add('clawback', T('Gifts taken back by the creditors'), -st.clawback, true);
  const inherited = rows.slice(start).filter((r) => r.sum).reduce((a, r) => a + r.amount, 0);
  // the subtotal is there to set the inheritance apart from the heir's own money: only when there is some of that
  if (rows.length === start) rows.pop();
  else if (Math.round(st.own) !== 0) rows.push({ key: 'inherited', label: T('What you take over, after its debts'), amount: inherited, sum: false, subtotal: true });
  add('own', st.own < 0 ? T("The heir's own debts (from before)") : T("The heir's own savings (from before)"), st.own, true);
  add('net', T("The new character's net worth"), st.netWorth, true, { total: true });
  // what went elsewhere
  add('business', T('Business and partnership debt (already counted above)'), -st.businessDebt, false);
  add('tax', handover ? T('Gift tax') : T('Inheritance tax'), -(st.tax + st.packTax - (st.propTax ?? 0)), false);
  // the tax on let property and what was sold for it, apart from the tax on the cash (the cash above is after both)
  add('propTax', T('Tax paid on the property'), -(st.propTax ?? 0), false);
  add('propSold', T('Property sold to pay it'), st.propSold ?? 0, false, { sub: true });
  add('propSaleCost', T('Costs of that sale'), -(st.propSaleCost ?? 0), false, { sub: true });
  if (st.homeTo === 'sold') add('sold', T('Family home sold, after its loan'), st.homeEquity, false);
  add('writtenOff', T('Debt that died with {name}', { name: st.fromName }), -st.writtenOff, false);
  for (const sib of st.siblings) add(`sib:${sib.id}`, T("{name}'s part", { name: sib.name }), sib.amount, false, { sub: false });
  if (handover) {
    add('kept', T('{name} keeps to live on', { name: st.fromName }), st.kept, false);
    add('later', T('Your part of it later, before tax and spending', {}), st.laterShare, false, { sub: true });
  }
  return rows;
}

/** The settlement table in the death and hand-over screens (existing row style: label left, amount right). */
export function EstateBreakdown({ st, loan, countryId, lang }: { st: EstateSettlement; loan?: Mortgage; countryId: string; lang: 'en' | 'tr' }) {
  const rows = breakdownRows(st, mortgageNote(st, loan, countryId, lang));
  const main = rows.filter((r) => r.sum || r.head || r.subtotal || r.key === 'parent' || r.sub && ['trust', 'debtUnsecured', 'debtMortgage', 'debtBuyout'].includes(r.key));
  const others = rows.filter((r) => !main.includes(r));
  const line = (r: BreakdownRow, i: number) =>
    r.head ? (
      <div key={r.key} class="eyebrow" style={{ marginTop: '8px' }}>
        {r.label}
      </div>
    ) : (
    <div
      key={r.key}
      class="row between"
      style={{ padding: r.sub ? '2px 0 2px 14px' : '8px 0', borderTop: i && !r.sub ? '1px solid var(--line)' : 'none', fontWeight: r.total || r.subtotal ? 700 : undefined }}
    >
      <span class={r.sub ? 'muted' : r.total || r.subtotal ? undefined : 'muted'} style={{ fontSize: r.sub ? 'calc(12px * var(--fs, 1))' : undefined }}>
        {r.label}
      </span>
      <span class={`num${r.amount < 0 ? ' tone-bad' : ''}`} style={{ fontWeight: r.sub ? 500 : 600, textAlign: 'right', whiteSpace: 'nowrap', paddingLeft: '10px', color: r.total ? 'var(--accent)' : undefined }}>
        {fmtMoney(r.amount, countryId, lang)}
      </span>
    </div>
    );
  return (
    <div class="card" style={{ display: 'flex', flexDirection: 'column', textAlign: 'left' }} aria-label={T('How the estate was settled')}>
      <h3 style={{ margin: "0 0 4px", fontSize: "calc(16px * var(--fs, 1))", fontWeight: 800 }}>{T('How the estate was settled')}</h3>
      {main.map(line)}
      {others.length > 0 && (
        <>
          <div class="muted" style={{ marginTop: '10px', fontSize: 'calc(12px * var(--fs, 1))', fontWeight: 700 }}>{T('Tax, the other heirs and notes')}</div>
          {others.map(line)}
        </>
      )}
    </div>
  );
}
