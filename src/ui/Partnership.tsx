import type { AppApi } from './app-state';
import { T } from '../i18n/ui';
import { fmtMoney } from '../engine/context';
import { bookValue, partnershipHousehold, partnershipsOf, playerShare, type Partnership, type PtYear } from '../engine/partnership';
import { shopName } from '../content/base/partnership';
import { gen } from '../i18n/tr-grammar';

/**
 * The books of a shop shared with another family (engine/partnership.ts), kept apart from both families' money:
 * each side's capital and share, the till, and for a year what was paid out to and put in by each side. Shown on the
 * Bank sheet under the cash statement (that year's line) and on the household's card in the family album.
 */
export function PartnershipBooks({ app, pt, year }: { app: AppApi; pt: Partnership; year?: number }) {
  const s = app.game!;
  const lang = app.lang;
  const money = (n: number) => fmtMoney(n, s.player.countryId, lang);
  const signed = (n: number) => `${n < 0 ? '−' : '+'}${money(Math.abs(n))}`;
  const sh = playerShare(pt);
  const pct = (n: number) => (lang === 'tr' ? `%${n}` : `${n}%`);
  const other = pt.partnerName;
  // "Derya’s share" / "Derya'nın payı": the Turkish strings take the genitive
  const otherGen = lang === 'tr' ? gen(other) : other;
  const e: PtYear | undefined = year === undefined ? pt.book[pt.book.length - 1] : pt.book.find((x) => x.y === year);
  const bo = pt.buyout && pt.buyout.remaining > 0 ? pt.buyout : undefined;
  const rows: { k: string; v: string; tone?: 'good' | 'bad' }[] = [];
  if (pt.state === 'open') {
    rows.push({ k: T('Your share · {name}’s share', { name: otherGen }), v: pt.solo ? `${pct(100)} · —` : `${pct(sh)} · ${pct(100 - sh)}` });
    rows.push({ k: T('Till · book value'), v: `${money(pt.till)} · ${money(bookValue(pt))}`, tone: pt.till < 0 ? 'bad' : undefined });
  }
  // capital history: what each side put in over the years, kept apart from who owns the shop now (the share above)
  rows.push({ k: T('Capital put in over the years: you · {name}', { name: other }), v: `${money(pt.playerPut)} · ${money(pt.partnerPut)}` });
  if (e) {
    if (e.result) rows.push({ k: T('Result in {year}', { year: e.y }), v: signed(e.result), tone: e.result < 0 ? 'bad' : 'good' });
    if (e.toPlayer || e.toPartner) rows.push({ k: T('Paid out in {year}: you · {name}', { year: e.y, name: other }), v: `${money(e.toPlayer)} · ${money(e.toPartner)}`, tone: 'good' });
    if (e.inPlayer || e.inPartner) rows.push({ k: T('Put in in {year}: you · {name}', { year: e.y, name: other }), v: `${money(e.inPlayer)} · ${money(e.inPartner)}` });
    // share price instalments between the families: they never pass through the till
    const got = (e.deals ?? []).filter((d) => d.payer === 'partner').reduce((a, d) => a + d.amt, 0);
    const gave = (e.deals ?? []).filter((d) => d.payer === 'player').reduce((a, d) => a + d.amt, 0);
    const family = partnershipHousehold(s, pt)?.name ?? other;
    if (got) rows.push({ k: T('Share price the {family} family paid you in {year}', { year: e.y, family }), v: money(got), tone: 'good' });
    if (gave) rows.push({ k: T('Share price you paid the {family} family in {year}', { year: e.y, family }), v: money(gave) });
  }
  if (bo)
    rows.push({
      k: bo.payer === 'partner' ? T('{name}’s family still owes you for your share', { name: otherGen }) : T('You still owe {name}’s family for their share', { name: otherGen }),
      v: `${money(bo.remaining)} · ${T('{amount} a year', { amount: money(bo.instalment) })}`,
      tone: bo.payer === 'partner' ? 'good' : 'bad',
    });
  const status =
    pt.state === 'open'
      ? pt.due?.kind === 'call'
        ? T('Capital call waiting')
        : pt.due?.kind === 'out'
          ? T('{name} is leaving', { name: other })
          : T('Trading')
      : pt.closedHow === 'sold'
        ? T('Share sold in {year}', { year: pt.closedY ?? '' })
        : T('Closed in {year}', { year: pt.closedY ?? '' });
  return (
    <div class="card tight" style={{ display: 'flex', flexDirection: 'column', gap: '6px' }} aria-label={shopName(s, pt, lang)}>
      <div class="row between" style={{ gap: '8px' }}>
        <div class="item-title">{shopName(s, pt, lang)}</div>
        <span class={`chip${pt.due ? ' bad' : pt.state === 'open' ? ' accent' : ''}`}>{status}</span>
      </div>
      <span class="item-sub">{T('Since {year} · kept apart from both families’ money', { year: pt.since })}</span>
      <dl class="money-rows">
        {rows.map((r) => (
          <div key={r.k}>
            <dt>{r.k}</dt>
            <dd class={`num${r.tone ? ` ${r.tone}` : ''}`}>{r.v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Bank sheet: the shared shops the current player holds or is owed for, with the selected statement year's line. */
export function PartnershipStatements({ app, year }: { app: AppApi; year?: number }) {
  const s = app.game!;
  const list = partnershipsOf(s).filter((pt) => pt.holderId === s.player.id && (pt.state === 'open' || (pt.buyout?.remaining ?? 0) > 0 || pt.book.some((e) => e.y === year)));
  if (!list.length) return null;
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: '8px' }} aria-label={T('Shared shop books')}>
      <div class="eyebrow">{T('Shared shop books')}</div>
      {list.map((pt) => (
        <PartnershipBooks app={app} pt={pt} year={year} key={pt.id} />
      ))}
    </section>
  );
}
