/**
 * Economy V2 · interface (Doruk, 2026-12-15): the parts of the Bank sheet that tell the player why the money moved.
 * - NetWorthCard: cash in the bank and net worth apart (a home or a business is wealth, not cash);
 * - YearSummaryLine: "this year X came in, Y went out; the two biggest reasons…", from the statement's own rows;
 * - interestOutlook: the interest next year's budget will charge at today's balance (economy.ts debtInterest, the
 *   same function the budget and the first-debt warning use), apart from the interest charged this year.
 * Reads only; the amounts come from the engine records and are formatted the way the sheet formats its rows.
 */
import { useState } from 'preact/hooks';
import type { AppApi } from './app-state';
import { T } from '../i18n/ui';
import { fmtMoney } from '../engine/context';
import { PLAN_RATE, debtInterest, homeEquity, lastSurplus, mortgagePayoff, onFloor } from '../engine/economy';
import { packNetWorth } from '../content/registry';
import { playerAge } from '../engine/game';
import { yearSummary, type SummaryRow } from '../engine/money-story';
import type { GameState } from '../engine/types';
import { EstateBreakdown } from './EstateBreakdown';
import { businessYear } from './life-money';
import { glueMoney } from './money';

const pctOf = (r: number, lang: string) =>
  lang === 'tr' ? `%${(r * 100).toLocaleString('tr-TR', { maximumFractionDigits: 1 })}` : `${(r * 100).toLocaleString('en-US', { maximumFractionDigits: 1 })}%`;

/** Cash and net worth, apart, with what makes the difference (the home after its loan, businesses and holdings). */
export function NetWorthCard({ app }: { app: AppApi }) {
  const s = app.game!;
  const p = s.player;
  const fmt = (n: number) => fmtMoney(n, p.countryId, app.lang);
  const home = homeEquity(p.home);
  const other = Math.round(packNetWorth(s));
  const worth = p.money + home + other;
  return (
    <section class="card tight" aria-label={T('Cash and net worth')}>
      <dl class="money-rows">
        <div>
          <dt>
            {T('Cash in the bank')}
            <span class="money-sub">{T('What you can spend. Below zero it is a debt.')}</span>
          </dt>
          <dd class={`num${p.money < 0 ? ' bad' : ''}`}>{fmt(p.money)}</dd>
        </div>
        {p.home.owned && (
          <div>
            <dt>
              {T('Your home, after its loan')}
              {p.home.loan && <span class="money-sub">{T('Value {v}; clearing the loan today takes {o}', { v: fmt(p.home.value), o: fmt(mortgagePayoff(p.home.loan)) })}</span>}
            </dt>
            <dd class="num">{fmt(home)}</dd>
          </div>
        )}
        {other !== 0 && (
          <div>
            <dt>{T('Businesses, car, things and holdings')}</dt>
            <dd class={`num${other < 0 ? ' bad' : ''}`}>{fmt(other)}</dd>
          </div>
        )}
        <div class="money-total">
          <dt>
            {T('Net worth')}
            {worth !== p.money && <span class="money-sub">{T('Everything you own minus everything you owe. Only the cash pays the bills.')}</span>}
          </dt>
          <dd class={`num ${worth < 0 ? 'bad' : 'good'}`}>{fmt(worth)}</dd>
        </div>
      </dl>
    </section>
  );
}

/** One plain sentence on the year, from the rows the statement shows (displayed units). */
export function yearSummaryText(rows: SummaryRow[], money: (n: number) => string): string | undefined {
  if (!rows.length) return undefined;
  const y = yearSummary(rows);
  const head = !y.totalIn
    ? T('This year nothing came in and {out} went out.', { out: money(y.totalOut) })
    : !y.totalOut
      ? T('This year {in} came in and nothing went out.', { in: money(y.totalIn) })
      : T('This year {in} came in and {out} went out.', { in: money(y.totalIn), out: money(y.totalOut) });
  if (y.direction === 'flat') return `${head} ${T('Your cash ended where it started.')}`;
  const moved = y.direction === 'down' ? T('Your cash went down by {n}.', { n: money(-y.change) }) : T('Your cash went up by {n}.', { n: money(y.change) });
  const parts = y.reasons.map((r) => `${r.label} (${money(Math.abs(r.amount))})`);
  const why =
    parts.length === 2
      ? y.direction === 'down'
        ? T('Biggest costs: {a} and {b}.', { a: parts[0], b: parts[1] })
        : T('Biggest sources: {a} and {b}.', { a: parts[0], b: parts[1] })
      : y.direction === 'down'
        ? T('Biggest cost: {a}.', { a: parts[0] })
        : T('Biggest source: {a}.', { a: parts[0] });
  return `${head} ${moved} ${why}`;
}

/**
 * Next year's interest at today's balance, exactly as the yearly budget will charge it (economy.ts debtInterest with
 * the same working and floor test as yearBudget and debt-cascade.ts debtOf). Undefined without a debt.
 */
export function interestOutlook(s: GameState, lang: string): { amount: number; terms: string } | undefined {
  const p = s.player;
  if (p.money >= 0) return undefined;
  const working = !!p.jobId && p.jailYears === 0;
  // play test 2026-12-15 (item 10): the same call as the debt texts (debt-cascade.ts debtOf) and the budget: interest
  // above the plan rate is collected only up to a share (COLLECT_SHARE) of what is left after the basics (this year's budget
  // record). Before, the outlook left that cap out: "≈ −₺208,720 next year", then −₺128,320 was charged.
  const surplus = lastSurplus(p, s.year);
  const d = debtInterest(p, working, onFloor(p, playerAge(s), working ? 1 : 0), surplus);
  const fmt = (n: number) => fmtMoney(Math.round(n), p.countryId, lang as 'en');
  const parts: string[] = [];
  if (d.free > 0) parts.push(T('{n} interest-free overdraft', { n: fmt(d.free) }));
  if (d.secured > 0) parts.push(T('{n} against your home at {r}', { n: fmt(d.secured), r: pctOf(d.securedRate, lang) }));
  if (d.unsecured > 0) parts.push(T('{n} unsecured at {r}', { n: fmt(d.unsecured), r: pctOf(d.unsecuredRate, lang) }));
  let terms = parts.join(' · ');
  if (d.frozen) terms = surplus === undefined ? T('Your repayment plan freezes the interest while you have no work.') : T('Your repayment plan freezes the interest while nothing is left after the basics.');
  else if (d.plan) terms += ` · ${T('capped by your repayment plan')}`;
  else if (d.floor && d.unsecured > 0)
    terms += ` · ${surplus === undefined ? T('capped while you live on benefits') : T('capped by what you can pay after the basics')}`;
  // playtest after the fixes (2026-12-15): in a liquidation year this year's surplus still held the business's money, so
  // the estimate showed the full rate and next year's smaller surplus charged less. The cap can only lower it: say so.
  else if (surplus !== undefined && d.unsecured > 0 && d.unsecuredRate > PLAN_RATE) terms += ` · ${T('at most: less if less is left after the basics next year')}`;
  return { amount: Math.round(d.interest), terms };
}

/** The heir's first statement: the home and the business came in kind, so they are not cash; the hand-over table is. */
export function HeirFirstYear({ app }: { app: AppApi }) {
  const s = app.game!;
  const st = s.player.inheritance;
  const [open, setOpen] = useState(false);
  if (!st) return null;
  return (
    <div class="card tight" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      <div class="item-sub">
        {T('Only cash is on this statement. What you took over in kind (the home, a business, things) is in your net worth above, and in the hand-over table.')}
      </div>
      <button type="button" class="btn small ghost" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? T('Hide what you inherited') : T('Show what you inherited')}
      </button>
      {open && <EstateBreakdown st={st} loan={s.player.home.loan} countryId={s.player.countryId} lang={app.lang} />}
    </div>
  );
}

/**
 * V2.1 (P2): the business's last books on the Bank sheet, apart from the household's cash: turnover, costs, profit or
 * loss, what was paid home, the till and the debts (what happened), then an ordinary and a bad year (an estimate).
 */
export function BusinessYearCard({ app }: { app: AppApi }) {
  const s = app.game!;
  const y = businessYear(s);
  if (!y) return null;
  const fmt = (n: number) => fmtMoney(n, s.player.countryId, app.lang);
  const signed = (n: number) => (n < 0 ? fmt(n) : `+${fmt(n)}`);
  const pct = (n: number) => (app.lang === 'tr' ? `%${n}` : `${n}%`);
  const name = y.name.charAt(0).toLocaleUpperCase(app.lang === 'tr' ? 'tr' : 'en') + y.name.slice(1);
  return (
    <section class="card tight" aria-label={T('Your business in {year}', { year: y.year })} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
      <div class="eyebrow">{T('{name} · books of {year}', { name, year: y.year })}</div>
      {y.share < 1 && <div class="item-sub">{T('The whole business; your family owns {p}.', { p: pct(Math.round(y.share * 100)) })}</div>}
      <dl class="money-rows">
        {y.done.map((r) => (
          <div key={r.key} class={r.key === 'result' || r.key === 'home' ? 'money-total' : undefined}>
            <dt>
              {r.label}
              {r.sub && <span class="money-sub">{glueMoney(r.sub)}</span>}
            </dt>
            <dd class={`num${r.tone ? ` ${r.tone}` : ''}`}>{r.key === 'result' ? signed(r.amount) : fmt(r.amount)}</dd>
          </div>
        ))}
        <div class="money-head">
          <dt class="eyebrow">{T('Estimate, not booked')}</dt>
        </div>
        {y.estimate.map((r) => (
          <div key={r.key}>
            <dt>{r.label}</dt>
            <dd class={`num${r.tone ? ` ${r.tone}` : ''}`}>≈ {signed(r.amount)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
