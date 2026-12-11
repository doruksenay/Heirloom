import type { ActivityDef, ContentPack, Ctx } from '../types';
import type { RibbonDef } from '../../engine/ribbons';
import type { GoalDef } from '../../engine/goals';
import type { GameState, Player } from '../../engine/types';
import { say, type Pair } from '../base/lines';
import { wage } from '../base/util';
import { getCountry } from '../../engine/world';
import { bookYearLine } from '../../engine/economy';
import { propertyEvents } from './events';

// "Property" expansion: a flat to let, a few shares, a plot of land and the decisions around money that sits still.
// Rent from the flat and the shop arrives every year as long as they are owned.
export const PROPERTY_ENTITLEMENT = 'pack.property';

const flag = (p: Player, name: string) => p.flags[name] !== undefined;
const letsFlat = (p: Player) => flag(p, 'prop_flat') && !flag(p, 'prop_flat_sold');
const letsShop = (p: Player) => flag(p, 'prop_shop');
const holdings = (p: Player) => [letsFlat(p), letsShop(p), flag(p, 'prop_land'), flag(p, 'prop_summer'), flag(p, 'prop_stocks')].filter(Boolean).length;

/** Yearly rent. No rng, so a pack that is switched on never reshuffles anybody's life. */
/** Rents follow the calendar: +1.2% a year from 2026, plain arithmetic (no rng). */
export const rentFactor = (year: number) => 1 + 0.012 * Math.max(0, year - 2026);

function onYear(c: Ctx): void {
  const k = rentFactor(c.s.year);
  const reno = flag(c.p, 'prop_reno') ? 1.15 : 1;
  const flats = (letsFlat(c.p) ? 1 : 0) + (flag(c.p, 'prop_flat2') && flag(c.p, 'prop_flat') ? 1 : 0);
  const flat = Math.round(wage(c, 500) * flats * k * reno);
  const shop = letsShop(c.p) ? Math.round(wage(c, 700) * k) : 0;
  if (!flat && !shop) return;
  c.h.money(flat + shop);
  bookYearLine(c.p, c.s.year, 'rentIn', flat + shop);
  // a line the first year and then every fourth year is enough to remember the income exists
  const last = c.p.flags.prop_income_shown;
  if (last === undefined || c.s.year - last >= 4) {
    c.h.flag('prop_income_shown');
    c.h.log(c.t(`Rent came in: ${c.h.fmt(flat + shop)} this year.`, `Bu yıl kira geliri: ${c.h.fmt(flat + shop)}.`), 'good');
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
    available: (c) => flag(c.p, 'prop_land'),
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
    test: (r, p) => (letsFlat(p) || letsShop(p)) && r.age >= 65,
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

/** The flat, the shop and the land go to the heir together with the home (the engine carries the flags, see engine/dynasty.ts). */
function onInherit(prev: Player, next: Player, s: GameState): string | void {
  // a family trust gives the heir a small head start
  if (flag(prev, 'prop_trust')) next.money += Math.round(6000 * getCountry(next.countryId).wageFactor);
  const n = holdings(prev);
  if (!n) return;
  return s.lang === 'tr'
    ? `Aileden kalan mülk de sana geçti (${n} kalem): kira her yıl gelmeye devam edecek.`
    : `The family's property comes to you too (${n} ${n === 1 ? 'holding' : 'holdings'}). The rent keeps arriving.`;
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
  ribbons,
  goals,
  lifeTiles: (s) => {
    const n = holdings(s.player);
    return n ? [{ label: s.lang === 'tr' ? 'Mülk ve yatırım' : 'Holdings', value: String(n) }] : [];
  },
};
