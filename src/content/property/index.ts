import type { ActivityDef, ContentPack, Ctx } from '../types';
import type { RibbonDef } from '../../engine/ribbons';
import type { GoalDef } from '../../engine/goals';
import type { GameState, Player } from '../../engine/types';
import { say, type Pair } from '../base/lines';
import { forSaleOf, hasRent, holdingCount, holdingsOnYear, inKindOf, inheritCashOf, owns, payPropertyTax, propertyTaxOf, propertyWorth, takeTrust, trustOf, type PropState } from './holdings';
import { fmtMoneyShort as fmtShort } from '../../engine/context';
import { propertyEvents } from './events';

// "Property" expansion: a flat to let, a few shares, a plot of land and the decisions around money that sits still.
// Rent from the flat and the shop arrives every year as long as they are owned.
export const PROPERTY_ENTITLEMENT = 'pack.property';

const flag = (p: Player, name: string) => p.flags[name] !== undefined;
const holdings = (p: Player) => holdingCount(p);

/** Kept for old callers: rents used to follow the calendar (+1.2% a year from 2026); they now follow the values. */
export const rentFactor = (year: number) => 1 + 0.012 * Math.max(0, year - 2026);

/**
 * Rent, upkeep and any loan every year; values follow the market and the buildings' age (holdings.ts, V2.1). Money P0 (2026-12-11): rent was a flat $500 a
 * year for a flat that cost $8,000; it now follows the flat's value at the Home pack's scale. No RNG.
 */
function onYear(c: Ctx): void {
  const { rent, costs } = holdingsOnYear(c);
  if (!rent) return;
  // a line the first year and then every fourth year is enough to remember the income exists
  const last = c.p.flags.prop_income_shown;
  if (last === undefined || c.s.year - last >= 4) {
    c.h.flag('prop_income_shown');
    const net = rent - costs;
    c.h.log(
      c.t(
        `Rent came in: ${c.h.fmt(rent)} this year${costs ? `, ${c.h.fmt(net)} after upkeep, tax and the loan` : ''}.`,
        `Bu yıl kira geliri: ${c.h.fmt(rent)}${costs ? `; bakım, vergi ve kredi düşünce ${c.h.fmt(net)}` : ''}.`,
      ),
      net >= 0 ? 'good' : undefined,
    );
  }
}

const LISTINGS: Pair[] = [
  ['You scrolled through listings for an hour. You learned what a “cosy” flat really is.', 'Bir saat ilanlara baktın. “Sevimli” dairenin gerçekte ne demek olduğunu öğrendin.'],
  ['You compared three neighbourhoods on a map. One had a bakery, which was decisive.', 'Üç mahalleyi haritada karşılaştırdın. Birinde fırın vardı; belirleyici olan buydu.'],
  ['You viewed a flat with a crooked floor and a lovely sink. You left your number and your doubts.', 'Eğri zeminli ve güzel lavabolu bir daireyi gördün. Numaranı ve şüphelerini bıraktın.'],
];
const REVIEW: Pair[] = [
  ['You sat down with all your statements and, for once, understood every number.', 'Bütün ekstrelerinle oturdun ve bir kez olsun her rakamı anladın.'],
  ['You rebalanced a little and felt like a person with a plan.', 'Biraz yeniden dengeledin ve planı olan biri gibi hissettin.'],
  ['You opened the app, closed it, and felt wise.', 'Uygulamayı açtın, kapattın ve kendini bilge hissettin.'],
];
const VISIT: Pair[] = [
  ['You walked the boundary of the land with a flask of tea. Nothing happened. It was wonderful.', 'Arsanın sınırını termos çayla yürüdün. Hiçbir şey olmadı. Harikaydı.'],
  ['You pulled the weeds and mended a bit of fence. Land likes to be visited.', 'Otları yolup çitin bir kısmını onardın. Toprak ziyaret edilmeyi sever.'],
  ['You sat on the old well and watched the light change. It belongs to you, and you to it.', 'Eski kuyunun üstüne oturup ışığın değişmesini izledin. O senin, sen de onun.'],
];

const activities: ActivityDef[] = [
  {
    id: 'prop_listings',
    label: (c) => c.t('Browse property listings', 'Emlak ilanlarına bak'),
    description: (c) => c.t('+Smarts', '+Zekâ'),
    group: 'Money',
    minAge: 22,
    run: (c) => {
      c.h.stat('smarts', 1);
      c.h.flag('prop_browsed'); // a good listing may turn up (prop.listing_*)
      return say(c, 'prop_listings', LISTINGS);
    },
  },
  {
    id: 'prop_review',
    label: (c) => c.t('Review your investments', 'Yatırımlarını gözden geçir'),
    description: (c) => c.t('+Smarts, a calmer mind', '+Zekâ, daha sakin bir zihin'),
    group: 'Money',
    minAge: 22,
    available: (c) => holdings(c.p) > 0,
    hideWhenUnavailable: true,
    run: (c) => {
      c.h.stat('smarts', 1);
      c.h.stat('happiness', 1);
      return say(c, 'prop_review', REVIEW);
    },
  },
  {
    id: 'prop_visit',
    label: (c) => c.t('Visit your land', 'Arsanı ziyaret et'),
    description: (c) => c.t('+Happiness, +Health', '+Mutluluk, +Sağlık'),
    group: 'Mind & Body',
    minAge: 25,
    jailOk: false,
    available: (c) => owns(c.p, 'land'),
    hideWhenUnavailable: true,
    run: (c) => {
      c.h.stat('happiness', 3);
      c.h.stat('health', 1);
      return say(c, 'prop_visit', VISIT);
    },
  },
];

const ribbons: RibbonDef[] = [
  {
    id: 'landlord',
    name: 'Landlord',
    desc: 'Owned a flat to let, and lived to tell the tale.',
    nameTr: 'Ev Sahibi',
    descTr: 'Kiraya verilecek bir daireye sahip oldu ve anlatacak hikâyesi var.',
    test: (r, p) => (owns(p, 'flat') || owns(p, 'flat2') || owns(p, 'auction') || owns(p, 'shop')) && r.age >= 65,
  },
  {
    id: 'patient_investor',
    name: 'Patient Investor',
    desc: 'Held on through a crash.',
    nameTr: 'Sabırlı Yatırımcı',
    descTr: 'Bir çöküşte pozisyonunu korudu.',
    test: (_r, p) => flag(p, 'prop_held'),
  },
];

const goals: GoalDef[] = [
  { id: 'prop_flat', label: 'Buy a flat to rent out', labelTr: 'Kiraya vermek için bir daire al', check: (s) => flag(s.player, 'prop_flat') },
  { id: 'prop_hold', label: 'Hold your shares through a crash', labelTr: 'Hisselerini bir çöküş boyunca elinde tut', check: (s) => flag(s.player, 'prop_held') },
];

/**
 * The holdings go to the heir together with the home (the flags through engine/dynasty.ts, the values here); they count
 * towards the heir's part of the estate (inKind, net of the tax). A family trust is paid to the heir on top. The heir
 * pays inheritance tax on the holdings (holdings.ts PROPERTY_TAX): from the inherited cash first, then by selling the
 * part of the holdings the tax needs. Called once per hand-over or death, on the holdings as the old player left them.
 */
function onInherit(prev: Player, next: Player, s: GameState): string | void {
  const trust = takeTrust(prev);
  if (trust > 0) next.money += trust;
  const st = prev.ext?.prop as PropState | undefined;
  const due = st ? propertyTaxOf(prev) : 0;
  if (st) next.ext = { ...(next.ext ?? {}), prop: structuredClone({ v: st.v, loan: st.loan, migrated: st.migrated, since: st.since, pr: st.pr }) };
  const paid = payPropertyTax(next, due, s.year);
  const n = holdings(next);
  const tr = s.lang === 'tr';
  const fmt = (v: number) => fmtShort(v, next.countryId, s.lang);
  const trustLine = trust > 0 ? (tr ? ` Aile vakfı sana ${fmt(trust)} bıraktı.` : ` The family trust paid you ${fmt(trust)}.`) : '';
  const taxLine =
    paid.tax <= 0
      ? ''
      : paid.sold.length
        ? tr
          ? ` Mülkün ${fmt(paid.tax)} veraset vergisi için bir kısmı satıldı.`
          : ` Part of it was sold to pay ${fmt(paid.tax)} in inheritance tax.`
        : tr
          ? ` Mülk için ${fmt(paid.tax)} veraset vergisi ödendi.`
          : ` You paid ${fmt(paid.tax)} in inheritance tax on it.`;
  if (!n) {
    const soldAll = paid.tax > 0 ? (tr ? `Aileden kalan mülk ${fmt(paid.tax)} veraset vergisi için satıldı.` : `The family's property was sold to pay ${fmt(paid.tax)} in inheritance tax.`) : '';
    return [soldAll, trustLine.trim()].filter(Boolean).join(' ') || undefined;
  }
  const worth = propertyWorth(next);
  return tr
    ? `Aileden kalan mülk de sana geçti (${n} kalem, değeri ${fmt(worth)})${hasRent(next) ? ': kira her yıl gelmeye devam edecek' : ''}.${taxLine}${trustLine}`
    : `The family's property comes to you too (${n} ${n === 1 ? 'holding' : 'holdings'}, worth ${fmt(worth)}).${hasRent(next) ? ' The rent keeps arriving.' : ''}${taxLine}${trustLine}`;
}

export const propertyPack: ContentPack = {
  id: 'property',
  title: 'Property',
  description: 'A flat to let, a few shares, a plot of land and the decisions around money that sits still. Rent arrives every year.',
  rating: 'all',
  entitlement: PROPERTY_ENTITLEMENT,
  events: propertyEvents,
  activities,
  onYear,
  onInherit,
  netWorth: (s) => propertyWorth(s.player),
  inKind: inKindOf,
  inheritTax: (s) => propertyTaxOf(s.player),
  inheritCash: inheritCashOf,
  inheritExtra: trustOf,
  forSale: forSaleOf,
  ribbons,
  goals,
  lifeTiles: (s) => {
    const n = holdings(s.player);
    return n ? [{ label: s.lang === 'tr' ? 'Mülk ve yatırım' : 'Holdings', value: String(n) }] : [];
  },
};
