import type { ActivityDef, ChoiceDef, Ctx, EventDef } from '../types';
import type { GameState, Player } from '../../engine/types';
import { getCountry } from '../../engine/world';
import { homeEquity } from '../../engine/economy';
import { yearsAtLevel } from '../../engine/context';
import { titleFor, type JobDef } from '../../engine/careers';
import { BIZ_LOAN, DEFER_FEE, LEAN, PRICES, annuity, demandIndex, yearPnl, type Payout, type PriceLevel } from '../../engine/business';
import { OWNER_JOBS, type OwnerJob } from '../../engine/income-groups';
import { COMFORT_COL, HOUSEHOLDS, REPAY_CUSHION, activeHouseholds, bandOf, isKinHousehold, type Household } from '../../engine/households';
import {
  SHOP,
  addLoan,
  addFamLoan,
  bizDebts,
  FAM_LOAN_YEARS,
  famLoansOf,
  famOwed,
  famPayFor,
  bizKindOf,
  bizNameOf,
  canRestart,
  closeOut,
  payCloseOut,
  ownerEquity,
  ownsJobBusiness,
  openGap,
  remember,
  reserveOf,
  saleValue,
  setbackShare,
  sideBiz,
  sideOnYear,
  tierOf,
  tillOf,
  yearPnlOf,
  LICENSED_KINDS,
  type BizHistoryEntry,
  type BizKindId,
  type SideExt,
} from './side-business';
import { pctPoss } from '../../i18n/tr-grammar';
import { creditBlocked } from '../../engine/econ-status';

/**
 * Economy V2 · shopkeeping round 2 (Doruk, 2026-12-15, brief §2 and §4). What a shopkeeper decides:
 *  - the career fork (base.shop_choice): a head baker, a master butcher… may open a shop, buy one, join one as a partner
 *    or stay on the payroll. Down payment, financing, the share and the risk of a bad year are on the button before
 *    the choice. No shop comes with a promotion (context.ts promote); the owner draws no salary from the job (game.ts).
 *  - a hole in the till (base.sb_gap): savings in, a deferral, a business loan, the family (a loan or a gift), a
 *    partner, the home as collateral (only by an explicit choice), a voluntary closure, or waiting. The costs, the plan
 *    and the share given up are on the buttons. Waiting has a price: unpaid bills become overdue (penalty, suppliers
 *    deliver less), and a second year overdue with nothing found ends in a liquidation (side-business.ts liquidate).
 *  - running it (base.sb_manage): price, staff, the payout policy and the owner's own wage, each with its expected
 *    effect on an ordinary year.
 *  - the old shop (base.sb_old_shop): a later generation can stand in front of a shop the family closed, with only what
 *    really happened in this save.
 * Nothing here draws a random number: previews and labels are pure, so reopening a screen changes nothing.
 */

const colOf = (c: Pick<Ctx, 'p'>) => getCountry(c.p.countryId).costOfLiving;
const signed = (c: Ctx, n: number) => `${n < 0 ? '−' : '+'}${c.h.fmt(Math.abs(n))}`;
const cap = (c: Ctx, s: string) => s.charAt(0).toLocaleUpperCase(c.lang === 'tr' ? 'tr' : 'en') + s.slice(1);
const extOf = (p: Player) => (p.ext ??= {}) as { shopAsk?: { job: string; y: number }; sbAskedY?: number; oldShopY?: number };

// ------------------------------------------------------------------ the career fork

/** The owner job of the player's current job, when the fork is open to them (the rung below the ownership title). */
export function ownerFork(c: Ctx): { job: JobDef; own: OwnerJob; titleOnly: boolean } | undefined {
  const p = c.p;
  if (!p.jobId || p.retired || p.jailYears > 0 || ownsJobBusiness(p)) return undefined;
  const own = OWNER_JOBS[p.jobId];
  const job = c.h.job();
  if (!own || !job || c.age < 25 || c.age > 62) return undefined;
  // an older save that reached the ownership title by promotion: the payroll still pays; it may take the shop over for real
  if (own.rung !== null && p.jobLevel === own.rung) return { job, own, titleOnly: true };
  if (p.jobLevel < own.from || (own.rung !== null && p.jobLevel > own.rung)) return undefined;
  return yearsAtLevel(c.s) >= 2 || p.jobLevel > own.from ? { job, own, titleOnly: false } : undefined;
}

/** A shop of this trade at this size and street, as a fresh SideExt (not saved). */
function draftShop(c: Ctx, own: OwnerJob, jobId: string, mode: 'open' | 'buy' | 'partner'): SideExt {
  const established = mode !== 'open';
  return {
    kind: own.kind as BizKindId,
    since: c.s.year - (established ? 6 : 0),
    level: own.tier,
    // a master's name brings some regulars; an established shop has its own
    rep: established ? 60 : 50 + Math.min(10, 5 * (c.p.jobLevel - own.from + 1)),
    last: 0,
    job: jobId,
    ...(own.scale !== undefined && { scale: own.scale }),
    spot: 'street',
    payout: 'normal',
    ...(mode === 'partner' && { share: 0.5, partner: { name: partnerName(c), put: 0, works: true } }),
  };
}
const unit = (c: Ctx, b: Pick<SideExt, 'scale'>) => colOf(c) * (b.scale ?? 1);

/** What each road costs: the price, the till it needs, the down payment from savings, the loan and its instalment. */
export interface ForkCost {
  price: number;
  till: number;
  total: number;
  down: number;
  loan: number;
  pay: number;
  share: number;
  /** An ordinary year's result and a bad year's (half the customers), for this owner, before any payout. */
  ordinary: number;
  bad: number;
  ok: boolean;
}
export function forkCost(c: Ctx, own: OwnerJob, jobId: string, mode: 'open' | 'buy' | 'partner'): ForkCost {
  const b = draftShop(c, own, jobId, mode);
  const t = tierOf(b);
  const u = unit(c, b);
  const fit = t.fitOut * u;
  // an established shop: its kit at 60% of new, and the goodwill of 1.5 ordinary years at its name
  const ord = yearPnlOf(c, b, 1, SHOP.hours.full);
  const goodwill = Math.max(0, ord.result) * 1.5;
  const whole = mode === 'open' ? fit : fit * 0.6 + goodwill;
  const share = mode === 'partner' ? 0.5 : 1;
  const price = Math.round(whole * share);
  const till = Math.round(t.workingCapital * u * share);
  const total = price + till;
  // the bank lends up to 70% of the price (equipment), never the till; the rest is the down payment.
  // After a personal bankruptcy no bank lends until the ban ends: the whole price from savings.
  const banned = creditBlocked(c.p, c.s.year);
  const down = banned ? total : Math.max(Math.round(total - price * SHOP.loanShare), Math.min(total, Math.max(0, c.p.money)));
  const loan = Math.max(0, total - down);
  const bad = yearPnlOf(c, b, 0.5, SHOP.hours.full);
  return { price, till, total, down, loan, pay: annuity(loan, SHOP.loanRate, SHOP.loanYears), share, ordinary: Math.round(ord.result * share), bad: Math.round(bad.result * share), ok: c.p.money >= down };
}
function partnerName(c: Ctx): string {
  // a friend of the player if there is one (no RNG), else a fellow tradesperson
  const f = c.p.relations.find((r) => r.kind === 'friend' && c.s.people[r.personId]?.deathYear === undefined);
  const person = f ? c.s.people[f.personId] : undefined;
  return person?.firstName ?? c.t('a fellow master', 'bir usta arkadaş');
}

function forkLabel(c: Ctx, mode: 'open' | 'buy' | 'partner'): string {
  const f = ownerFork(c);
  if (!f) return '';
  const k = forkCost(c, f.own, f.job.id, mode);
  const fin = k.loan ? c.t(`${c.h.fmt(k.down)} down, a loan of ${c.h.fmt(k.loan)} (${c.h.fmt(k.pay)} a year for ${SHOP.loanYears} years)`, `${c.h.fmt(k.down)} peşin, ${c.h.fmt(k.loan)} kredi (${SHOP.loanYears} yıl, yılda ${c.h.fmt(k.pay)})`) : c.t(`${c.h.fmt(k.total)} from savings`, `${c.h.fmt(k.total)} birikimden`);
  const risk = c.t(`ordinary year ${signed(c, k.ordinary)}, bad year ${signed(c, k.bad)}; no salary`, `olağan yıl ${signed(c, k.ordinary)}, kötü yıl ${signed(c, k.bad)}; maaş yok`);
  const what =
    mode === 'open'
      ? c.t(`Open your own ${f.own.place[0]}`, OWN_PLACE_TR[f.own.place[1]] ? `Kendi ${ownAcc(OWN_PLACE_TR[f.own.place[1]])} aç` : `Kendi işini aç: ${f.own.place[1]}`)
      : mode === 'buy'
        ? c.t(`Buy an established ${f.own.place[0]}`, `Oturmuş bir ${f.own.place[1]} satın al`)
        : c.t(`Join ${/^[aeiou]/i.test(f.own.place[0]) ? 'an' : 'a'} ${f.own.place[0]} as a half partner`, `Bir ${placeCase(f.own.place[1], 'dat')} yarı yarıya ortak ol`);
  return c.t(`${what}: ${c.h.fmt(k.total)} (${fin}; share ${Math.round(k.share * 100)}%; ${risk})`, `${what}: ${c.h.fmt(k.total)} (${fin}; pay %${Math.round(k.share * 100)}; ${risk})`);
}

/** The player's small business can become the trade shop (home baking → a bakery): one shop, never two. */
const growsInto = (b: SideExt | undefined, own: OwnerJob) => !!b && !b.job && b.kind === own.kind && b.level < own.tier;

function takeShop(c: Ctx, mode: 'open' | 'buy' | 'partner'): string {
  const f = ownerFork(c)!;
  const k = forkCost(c, f.own, f.job.id, mode);
  const old = sideBiz(c.p);
  const b = draftShop(c, f.own, f.job.id, mode);
  if (old && growsInto(old, f.own)) {
    // the home business moves into the shop: its name and regulars come along, its kit too; one business
    b.rep = Math.max(b.rep, old.rep);
    b.since = old.since;
    b.kit = (old.kit ?? 0) + k.price;
    b.cash = (old.cash ?? 0) + k.till;
    if (old.loan) b.loan = { ...old.loan };
  } else {
    // V2.1 (task 4.2): the books hold the whole shop. A half partner's kit and till are the whole shop's (the partner
    // put in the other half); before, both were halved here and halved again by the share in the owner's equity.
    b.kit = Math.round(mode === 'open' ? k.price : (k.price / k.share) * 0.7);
    b.cash = Math.round(k.till / k.share);
  }
  c.h.money(-k.down, 'companyCapital');
  if (k.loan) addLoan(b, k.loan);
  if (b.partner) b.partner.put = k.total;
  (c.p.ext ??= {}).side = b;
  if (f.own.rung !== null) {
    c.p.jobLevel = f.own.rung;
    c.p.jobYears = 0;
    c.p.jobTitle = c.h.jobTitle();
    const ext = c.p.ext as { lastJob?: { id: string; level: number }; levelYear?: number };
    ext.lastJob = { id: f.job.id, level: c.p.jobLevel };
    ext.levelYear = c.s.year;
    if (f.job.titles.length >= 4) c.h.achieve('top_job');
  }
  remember(c, b, mode === 'partner' ? 'partner' : 'opened', k.total);
  c.h.stat('happiness', 6);
  return c.t(
    `You signed. ${cap(c, bizNameOf('en', b))} is yours${mode === 'partner' ? ` with ${b.partner!.name}, half and half` : ''}. From now on there is no payslip: the till pays you what it can, and the bad years are yours too.`,
    `İmzaladın. ${cap(c, bizNameOf('tr', b))} artık senin${mode === 'partner' ? `; ${b.partner!.name} ile yarı yarıya` : ''}. Bundan sonra maaş bordrosu yok: kasa ne verebilirse onu alırsın, kötü yıllar da senin.`,
  );
}

const forkChoice = (mode: 'open' | 'buy' | 'partner'): ChoiceDef => ({
  id: mode,
  label: (c) => forkLabel(c, mode),
  hidden: (c) => {
    const f = ownerFork(c);
    if (!f) return true;
    // a title-only owner (older save) takes over the shop it already runs on paper: buying it
    if (f.titleOnly && mode !== 'buy') return true;
    // no new shop in the year one closed, nor within RESTART_YEARS of a sale (side-business.ts canRestart)
    if (!canRestart(c)) return true;
    const old = sideBiz(c.p);
    // one business at a time: another business must be sold or closed first (the home bakery grows into the shop)
    return !!old && !(mode === 'open' && growsInto(old, f.own));
  },
  requires: (c) => {
    const f = ownerFork(c);
    return !!f && forkCost(c, f.own, f.job.id, mode).ok;
  },
  // the bank's ban after a bankruptcy, not the purse, is why a loan-financed option is shut
  requiresLabel: (c) => (creditBlocked(c.p, c.s.year) ? 'No bank loans yet' : 'Not enough money'),
  resolve: (c) => takeShop(c, mode),
});

/**
 * "Your own …?" in Turkish, with the possessive the place takes (play test 2026-12-15 item 15: "Kendi fırın?"). Every
 * place of OWNER_JOBS (engine/income-groups.ts); a place missing here falls back to "Kendi işin: …".
 */
const OWN_PLACE_TR: Record<string, string> = {
  fırın: 'fırının',
  'simit fırını': 'simit fırının',
  'kasap dükkânı': 'kasap dükkânın',
  'çiçekçi dükkânı': 'çiçekçi dükkânın',
  'döner salonu': 'döner salonun',
  'kuyumcu dükkânı': 'kuyumcu dükkânın',
  'kuaför salonu': 'kuaför salonun',
  tamirhane: 'tamirhanen',
  terzihane: 'terzihanen',
  'mobilya atölyesi': 'mobilya atölyen',
  'metal atölyesi': 'metal atölyen',
  kahvehane: 'kahvehanen',
  'fotoğraf stüdyosu': 'fotoğraf stüdyon',
  muayenehane: 'muayenehanen',
  eczane: 'eczanen',
  'avukatlık bürosu': 'avukatlık büron',
  'danışmanlık merkezi': 'danışmanlık merkezin',
  'veteriner kliniği': 'veteriner kliniğin',
};
const ROUND: Record<string, string> = { a: 'ı', ı: 'ı', e: 'i', i: 'i', o: 'u', u: 'u', ö: 'ü', ü: 'ü' };
/** The last vowel of a place's name, for the harmony of its suffix (dükkân: a). */
const lastVowel = (w: string) => [...w.replace(/â/g, 'a')].reverse().find((ch) => ch in ROUND) ?? 'e';
/** "fırının" → "fırınını": the accusative after the second-person possessive. */
const ownAcc = (w: string) => w + ROUND[lastVowel(w)];
/** A place's accusative or dative: "fırını / fırına", "muayenehaneyi / muayenehaneye", "kasap dükkânını / dükkânına". */
function placeCase(place: string, to: 'acc' | 'dat'): string {
  const v = lastVowel(place);
  // the two-word places are compounds ("kasap dükkânı"): their ending takes an n
  const buffer = /[aeıioöuü]$/.test(place) ? (place.includes(' ') ? 'n' : 'y') : '';
  return place + buffer + (to === 'acc' ? ROUND[v] : 'aıou'.includes(v) ? 'a' : 'e');
}
/**
 * Who asks for a professional by name (S2-07): a doctor, a lawyer or a pharmacist does not stand at a shop counter.
 * Undefined for the trades with a counter.
 */
const CLIENTS: Record<string, [en: string, tr: string]> = {
  doctor: ['your patients', 'hastaların'],
  dentist: ['your patients', 'hastaların'],
  vet: ['pet owners', 'hayvan sahipleri'],
  psychologist: ['your clients', 'danışanların'],
  lawyer: ['your clients', 'müvekkillerin'],
  pharmacist: ['people', 'mahalleli'],
};
/** The fork's title: "A bakery of your own?" / "Kendi fırının?". Exported for tests. */
export function ownPlaceTitle(c: Pick<Ctx, 't'>, place: readonly [string, string]): string {
  const [en, tr] = place;
  const own = OWN_PLACE_TR[tr];
  return c.t(`${/^[aeiou]/i.test(en) ? 'An' : 'A'} ${en} of your own?`, own ? `Kendi ${own}?` : `Kendi işin: ${tr}?`);
}

export const shopChoice: EventDef = {
  id: 'base.shop_choice',
  category: 'work',
  scheduled: true,
  when: (c) => !!ownerFork(c),
  title: (c) => {
    const f = ownerFork(c);
    return f ? ownPlaceTitle(c, f.own.place) : '';
  },
  text: (c) => {
    const f = ownerFork(c)!;
    const old = sideBiz(c.p);
    const who = CLIENTS[f.job.id];
    const lines = [
      f.titleOnly
        ? c.t(
            `On paper you are ${c.h.jobTitle()}, but the payroll still pays you a wage. You can take the ${who ? 'place' : 'shop'} over for real (and its risks), or stay on the payroll.`,
            `Kâğıt üstünde ${c.h.jobTitle()} oldun ama bordro hâlâ maaşını ödüyor. ${who ? 'Burayı' : 'Dükkânı'} gerçekten devralabilir (riskleriyle birlikte) ya da maaşlı kalabilirsin.`,
          )
        : pastOwn(c)
          ? c.t(
              `${pastOwnLine(pastOwn(c)!)[0]} Since then you are back ${who ? `on a wage, and ${who[0]} ask` : 'at the counter, and people ask'} for you by name again. You could try once more (open, buy or join one as a partner), or stay on a wage.`,
              `${pastOwnLine(pastOwn(c)!)[1]} O günden beri yine ${who ? `maaşlısın, ${who[1]}` : 'tezgâhtasın, müşteriler'} seni yine adınla soruyor. Bir kez daha deneyebilir (açabilir, satın alabilir ya da ortak olabilir) ya da maaşlı kalabilirsin.`,
            )
          : who
            ? c.t(
                `Years in the profession, and ${who[0]} ask for you by name. You could open your own place, buy an established ${f.own.place[0]}, join one as a partner, or stay on a wage.`,
                `Yıllardır bu mesleğin içindesin, ${who[1]} seni adınla soruyor. Kendi yerini açabilir, oturmuş bir ${f.own.place[1]} satın alabilir, bir başkasının yerine ortak olabilir ya da maaşlı kalabilirsin.`,
              )
            : c.t(
              `Years at the counter, and people ask for you by name. You could open your own place, buy one that already has its regulars, join one as a partner, or stay on a wage.`,
              `Yıllardır tezgâhtasın, müşteriler seni adınla soruyor. Kendi yerini açabilir, müdavimi hazır bir dükkânı satın alabilir, bir dükkâna ortak olabilir ya da maaşlı kalabilirsin.`,
            ),
      c.t(
        `An owner draws no salary: the till pays what it can after rent, staff and ${who ? 'bills' : 'suppliers'}. A bad year eats the reserve; a hole in the till has to be financed.`,
        `${who ? 'Kendi yerinin' : 'Dükkân'} sahibi maaş almaz: kasa kira, personel ve ${who ? 'faturalardan' : 'tedarikçiden'} sonra ne kalırsa onu öder. Kötü yıl yedeği yer; kasadaki açığın finansmanı bulunmalı.`,
      ),
    ];
    if (old && !growsInto(old, f.own)) lines.push(c.t('You already run a business: sell or close it first.', 'Zaten bir işin var: önce onu sat ya da kapat.'));
    if (old && growsInto(old, f.own)) lines.push(c.t(`Your ${bizNameOf('en', old)} would move into the shop, regulars and all.`, `${cap(c, bizNameOf('tr', old))} müdavimleriyle birlikte dükkâna taşınır.`));
    return lines.join(' ');
  },
  // the safe answer first: a hurried tap (or an autoplay) never signs a lease
  choices: [
    {
      id: 'stay',
      label: (c) => c.t('Stay on the payroll', 'Maaşlı kal'),
      resolve: (c) => {
        const f = ownerFork(c);
        if (f) extOf(c.p).shopAsk = { job: f.job.id, y: c.s.year };
        return pastOwn(c)
          ? c.t('A wage on the first of the month. You slept well; the old books still came back to you now and then.', 'Ayın biri maaş. Rahat uyudun; eski işinin defterleri yine de arada bir aklına geldi.')
          : c.t('A wage on the first of the month. You slept well, and wondered now and then.', 'Ayın biri maaş. Rahat uyudun, arada bir de "ya açsaydım" diye düşündün.');
      },
    },
    forkChoice('open'),
    forkChoice('buy'),
    forkChoice('partner'),
  ],
};

/**
 * The player's own last business that ended (closed, liquidated or sold), from the family's history; undefined when
 * they never had one (older saves without bizHistory: undefined). No RNG.
 */
export function pastOwn(c: Ctx): BizHistoryEntry | undefined {
  return [...(c.s.bizHistory ?? [])].reverse().find((e) => e.byId === c.p.id && (e.how === 'closed' || e.how === 'liquidated' || e.how === 'sold'));
}
function pastOwnLine(e: BizHistoryEntry): [string, string] {
  if (e.how === 'liquidated') return [`You had a business of your own once; the creditors closed it in ${e.y}.`, `Bir zamanlar kendi işin vardı; ${e.y} yılında alacaklılar kapattırdı.`];
  if (e.how === 'sold') return [`You had a business of your own once and sold it in ${e.y}.`, `Bir zamanlar kendi işin vardı; ${e.y} yılında sattın.`];
  return [`You had a business of your own once and closed it in ${e.y}.`, `Bir zamanlar kendi işin vardı; ${e.y} yılında kapattın.`];
}
/**
 * The fork does not come by itself for this many years after the player's own business ended (play test V2.1 item 3:
 * "A bakery of your own?" arrived in the very year the creditors closed the player's bakery).
 */
export const FORK_COOLDOWN = 5;

/**
 * The fork comes once by itself when it opens (and again ten years after a "stay"), never within FORK_COOLDOWN years of
 * the player's own business ending; the activity is always there.
 */
export function shopChoiceDue(c: Ctx): boolean {
  const f = ownerFork(c);
  if (!f) return false;
  const shut = c.p.ext?.sideShut as number | undefined;
  if (shut !== undefined && c.s.year - shut < FORK_COOLDOWN) return false;
  const ask = extOf(c.p).shopAsk;
  return !ask || ask.job !== f.job.id || c.s.year - ask.y >= 10;
}

// ------------------------------------------------------------------ the gap

/** A kin household that could help with `amount`: the richest that keeps its cushion. No RNG. */
export function helperHousehold(s: GameState, amount: number): Household | undefined {
  // with the households' visible parts off they change nothing in the game (engine/households.ts contract,
  // tests/households.test.ts), as debt-cascade.ts householdOf does
  if (!HOUSEHOLDS.visible) return undefined;
  const col = getCountry(s.player.countryId).costOfLiving;
  const kin = activeHouseholds(s).filter((h) => isKinHousehold(s, h) && h.cash - amount >= REPAY_CUSHION * col);
  return kin.sort((a, b) => b.cash - a.cash)[0];
}
const canGift = (s: GameState, hh: Household, amount: number) => hh.cash - amount >= COMFORT_COL * getCountry(s.player.countryId).costOfLiving;

/** The share a partner gets for putting in `amount`: their money over the business's value after it. */
export function partnerShareFor(c: Ctx, b: SideExt, amount: number): number {
  const value = Math.max(Math.round(tierOf(b).fitOut * unit(c, b) * 0.5), saleValue(c, b) + tillOf(b) - bizDebts(b));
  return Math.min(0.49, amount / Math.max(1, value + amount));
}
const gapOf = (c: Ctx) => {
  const b = sideBiz(c.p);
  return b ? openGap(b) : 0;
};
/**
 * The bank lends for a gap only to a business that could carry it: nothing overdue, a household not deep in the red,
 * total business debt under three fit-outs, and an ordinary year (this name, this street, these prices) that pays the
 * instalments it already has plus the new one. A shop that loses money even in an ordinary year finds no bank: its
 * choices are the family, a partner, the home as collateral, or closing. (Before: no ordinary-year test; the paired
 * test showed a structurally losing bakery refinanced by the bank every year for ten years.)
 */
const bankable = (c: Ctx, b: SideExt) => {
  if ((b.overdue ?? 0) > 0 || c.p.money <= -colOf(c) || (b.loan?.left ?? 0) >= 3 * tierOf(b).fitOut * unit(c, b)) return false;
  const ordinary = yearPnlOf(c, b, 1).result;
  return ordinary - (b.loan?.pay ?? 0) >= annuity(gapOf(c), BIZ_LOAN.rate, BIZ_LOAN.years);
};
/**
 * V2.1 (P2): why the bank offers no business loan for the gap (bankable's tests, in the same order), in plain words with
 * the bank's numbers ("an ordinary year cannot carry the instalment"). Undefined when the loan is offered. No RNG.
 */
export function bankRefusal(c: Ctx, b: SideExt): [string, string] | undefined {
  if (bankable(c, b)) return undefined;
  const f = c.h.fmt;
  if ((b.overdue ?? 0) > 0) return ['No bank lends to a business with overdue bills.', 'Vadesi geçmiş borcu olan işletmeye banka kredi vermiyor.'];
  if (c.p.money <= -colOf(c)) return [`No bank lends to the business while your own account is ${f(-c.p.money)} in the red.`, `Kendi hesabın ${f(-c.p.money)} eksideyken banka işletmeye kredi vermiyor.`];
  if ((b.loan?.left ?? 0) >= 3 * tierOf(b).fitOut * unit(c, b)) return [`No bank adds to a business loan of ${f(b.loan?.left ?? 0)} already.`, `İşletmenin zaten ${f(b.loan?.left ?? 0)} kredi borcu var; banka üstüne kredi vermiyor.`];
  const ordinary = yearPnlOf(c, b, 1).result;
  const pay = annuity(gapOf(c), BIZ_LOAN.rate, BIZ_LOAN.years);
  const old = b.loan?.pay ?? 0;
  return [
    `No bank loan: an ordinary year (${signed(c, ordinary)}${old ? `, less the ${f(old)} instalment it already pays` : ''}) cannot carry a new instalment of ${f(pay)} a year.`,
    `Banka kredisi yok: olağan bir yıl (${signed(c, ordinary)}${old ? `, ödenen ${f(old)} taksit düşülünce` : ''}) yılda ${f(pay)} yeni taksiti kaldıramıyor.`,
  ];
}
const putIn = (b: SideExt, key: keyof NonNullable<SideExt['inflow']>, amount: number) => {
  const f = (b.inflow ??= {});
  f[key] = Math.round((f[key] ?? 0) + amount);
};

export const gapEvent: EventDef = {
  id: 'base.sb_gap',
  category: 'business',
  scheduled: true,
  noRewind: true,
  when: (c) => gapOf(c) > 0,
  setup: (c) => {
    extOf(c.p).sbAskedY = c.s.year;
  },
  title: (c) => {
    const b = sideBiz(c.p);
    return b ? c.t(`${cap(c, bizNameOf('en', b))}: the till is short.`, `${cap(c, bizNameOf('tr', b))}: kasa açık veriyor.`) : '';
  },
  text: (c) => {
    const b = sideBiz(c.p)!;
    const gap = openGap(b);
    const overdue = (b.overdue ?? 0) > 0;
    // V2.1 (P2): when the bank says no, the card says why
    const noLoan = (c: Ctx, b: SideExt) => {
      const why = bankRefusal(c, b);
      return why ? ` ${c.t(why[0], why[1])}` : '';
    };
    return overdue
      ? c.t(
          `${c.h.fmt(gap)} of bills are overdue. The penalty runs at ${Math.round(100 * 0.25)}% a year and the suppliers deliver less. If next year's books cannot pay them either, the creditors will close the business and whatever it cannot pay becomes your own debt.`,
          `${c.h.fmt(gap)} borcun vadesi geçti. Gecikme faizi yıllık %${Math.round(100 * 0.25)} işliyor, tedarikçiler malı kısıyor. Gelecek yılın hesabı da bunu ödeyemezse alacaklılar işletmeyi kapattırır; işletmenin ödeyemediği kısım senin kendi borcun olur.`,
        ) + noLoan(c, b)
      : c.t(
          `The year's books left ${c.h.fmt(gap)} of bills unpaid. They are due at next year's books. The till holds ${c.h.fmt(tillOf(b))}. Nothing will be taken from your own account unless you choose it.`,
          `Bu yılın hesabı ${c.h.fmt(gap)} tutarında ödenmemiş fatura bıraktı. Vadesi gelecek yılın hesabında. Kasada ${c.h.fmt(tillOf(b))} var. Sen seçmedikçe kendi hesabından para çekilmez.`,
        ) + noLoan(c, b);
  },
  choices: [
    {
      id: 'savings',
      label: (c) => c.t(`Put in ${c.h.fmt(gapOf(c))} from your savings`, `Birikiminden ${c.h.fmt(gapOf(c))} koy`),
      requires: (c) => c.p.money >= gapOf(c),
      requiresLabel: 'Not enough money',
      resolve: (c) => {
        const b = sideBiz(c.p)!;
        const g = openGap(b);
        c.h.money(-g, 'companyCapital');
        putIn(b, 'capital', g);
        return c.t(`You moved ${c.h.fmt(g)} from the family account into the till. The bills are covered.`, `Aile hesabından kasaya ${c.h.fmt(g)} aktardın. Faturalar karşılandı.`);
      },
    },
    {
      id: 'defer',
      label: (c) => c.t(`Ask the suppliers and the landlord for a year (fee ${c.h.fmt(Math.round(gapOf(c) * DEFER_FEE))})`, `Tedarikçi ve ev sahibinden bir yıl vade iste (bedeli ${c.h.fmt(Math.round(gapOf(c) * DEFER_FEE))})`),
      hidden: (c) => {
        const b = sideBiz(c.p);
        return !b || (b.overdue ?? 0) > 0 || b.deferY !== undefined;
      },
      resolve: (c) => {
        const b = sideBiz(c.p)!;
        const fee = Math.round(openGap(b) * DEFER_FEE);
        b.payables = Math.round((b.payables ?? 0) + fee);
        b.deferY = c.s.year + 1;
        return c.t(`They agreed, once, for ${c.h.fmt(fee)}. Next year's books must pay it all.`, `Bir kereliğine ${c.h.fmt(fee)} karşılığında kabul ettiler. Gelecek yılın hesabı hepsini ödemeli.`);
      },
    },
    {
      id: 'loan',
      label: (c) => {
        const g = gapOf(c);
        return c.t(`A business loan of ${c.h.fmt(g)} (${Math.round(BIZ_LOAN.rate * 100)}%, ${c.h.fmt(annuity(g, BIZ_LOAN.rate, BIZ_LOAN.years))} a year for ${BIZ_LOAN.years} years; you sign as guarantor)`, `${c.h.fmt(g)} işletme kredisi (%${Math.round(BIZ_LOAN.rate * 100)}, ${BIZ_LOAN.years} yıl, yılda ${c.h.fmt(annuity(g, BIZ_LOAN.rate, BIZ_LOAN.years))}; şahsi kefil sensin)`);
      },
      hidden: (c) => {
        const b = sideBiz(c.p);
        return !b || !bankable(c, b);
      },
      resolve: (c) => {
        const b = sideBiz(c.p)!;
        const g = openGap(b);
        addLoan(b, g, BIZ_LOAN.rate, BIZ_LOAN.years);
        putIn(b, 'loan', g);
        return c.t(`The bank lent ${c.h.fmt(g)}. The instalment is now ${c.h.fmt(b.loan!.pay)} a year, and your signature is on it.`, `Banka ${c.h.fmt(g)} kredi verdi. Taksit artık yılda ${c.h.fmt(b.loan!.pay)} ve altında senin imzan var.`);
      },
    },
    {
      id: 'home',
      label: (c) => {
        const g = gapOf(c);
        return c.t(`Pledge your home for a loan of ${c.h.fmt(g)} (8%, ${c.h.fmt(annuity(g, 0.08, 6))} a year for 6 years; the home is at stake)`, `Evini ipotek ettirip ${c.h.fmt(g)} kredi al (%8, 6 yıl, yılda ${c.h.fmt(annuity(g, 0.08, 6))}; ev teminatta)`);
      },
      hidden: (c) => {
        const b = sideBiz(c.p);
        return !b || !c.p.home.owned || homeEquity(c.p.home) < gapOf(c) * 1.5;
      },
      resolve: (c) => {
        const b = sideBiz(c.p)!;
        const g = openGap(b);
        addLoan(b, g, 0.08, 6);
        b.pledged = true;
        putIn(b, 'loan', g);
        return c.t(`You signed the home over as collateral. ${c.h.fmt(g)} went into the till.`, `Evi teminat olarak gösterdin. Kasaya ${c.h.fmt(g)} girdi.`);
      },
    },
    {
      id: 'family_loan',
      label: (c) => {
        const hh = helperHousehold(c.s, gapOf(c));
        const g = gapOf(c);
        if (!hh) return '';
        // V2.1 P0-2: the same family again adds to its loan (the instalment is spread over the years again); another
        // family's loan is a loan of its own and the earlier ones stay
        const b = sideBiz(c.p);
        const had = b ? famLoansOf(b).find((f) => f.hhId === hh.id)?.left ?? 0 : 0;
        if (had > 0)
          return c.t(
            `Ask the ${hh.name} family for another ${c.h.fmt(g)} (added to the ${c.h.fmt(had)} you already owe them: ${c.h.fmt(had + g)} back over ${FAM_LOAN_YEARS} years, ${c.h.fmt(famPayFor(had + g))} a year, before any payout)`,
            `${hh.name} ailesinden ${c.h.fmt(g)} daha borç iste (onlara zaten borçlu olduğun ${c.h.fmt(had)} ile birlikte ${c.h.fmt(had + g)}; ${FAM_LOAN_YEARS} yılda, yılda ${c.h.fmt(famPayFor(had + g))}, her ödemeden önce)`,
          );
        return c.t(`Ask the ${hh.name} family for a loan of ${c.h.fmt(g)} (back over ${FAM_LOAN_YEARS} years, ${c.h.fmt(famPayFor(g))} a year, before any payout)`, `${hh.name} ailesinden ${c.h.fmt(g)} borç iste (${FAM_LOAN_YEARS} yılda, yılda ${c.h.fmt(famPayFor(g))}, her ödemeden önce)`);
      },
      hidden: (c) => !helperHousehold(c.s, gapOf(c)),
      resolve: (c) => {
        const b = sideBiz(c.p)!;
        const g = openGap(b);
        const hh = helperHousehold(c.s, g)!;
        hh.cash = Math.round(hh.cash - g);
        hh.band = bandOf(hh.cash, getCountry(c.p.countryId).costOfLiving);
        putIn(b, 'family', g);
        const f = addFamLoan(b, hh, g);
        remember(c, b, 'familyLoan', g, hh.name);
        const all = famLoansOf(b);
        const others = all.filter((x) => x !== f);
        const also = others.length
          ? c.t(
              ` Still owed to other families: ${others.map((x) => `${x.name} ${c.h.fmt(x.left)}`).join(', ')}; all family loans together ${c.h.fmt(famOwed(b))}.`,
              ` Diğer ailelere borç sürüyor: ${others.map((x) => `${x.name} ${c.h.fmt(x.left)}`).join(', ')}; aile borçlarının toplamı ${c.h.fmt(famOwed(b))}.`,
            )
          : '';
        return f.left > g
          ? c.t(`The ${hh.name} family lent another ${c.h.fmt(g)}: you now owe them ${c.h.fmt(f.left)}. It is written down: ${c.h.fmt(f.pay)} a year, before you take anything out.${also}`, `${hh.name} ailesi ${c.h.fmt(g)} daha borç verdi: onlara borcun artık ${c.h.fmt(f.left)}. Yazıya döküldü: her yıl, sen bir şey almadan önce ${c.h.fmt(f.pay)}.${also}`)
          : c.t(`The ${hh.name} family lent ${c.h.fmt(g)}. It is written down: ${c.h.fmt(f.pay)} a year, before you take anything out.${also}`, `${hh.name} ailesi ${c.h.fmt(g)} borç verdi. Yazıya döküldü: her yıl, sen bir şey almadan önce ${c.h.fmt(f.pay)}.${also}`);
      },
    },
    {
      id: 'family_gift',
      label: (c) => {
        const hh = helperHousehold(c.s, gapOf(c));
        return hh ? c.t(`Accept the ${hh.name} family's help as a gift (${c.h.fmt(gapOf(c))})`, `${hh.name} ailesinin yardımını hediye olarak kabul et (${c.h.fmt(gapOf(c))})`) : '';
      },
      hidden: (c) => {
        const hh = helperHousehold(c.s, gapOf(c));
        return !hh || !canGift(c.s, hh, gapOf(c));
      },
      resolve: (c) => {
        const b = sideBiz(c.p)!;
        const g = openGap(b);
        const hh = helperHousehold(c.s, g)!;
        hh.cash = Math.round(hh.cash - g);
        putIn(b, 'family', g);
        remember(c, b, 'familyGift', g, hh.name);
        c.h.stat('happiness', 2);
        return c.t(`The ${hh.name} family would not hear of a loan. ${c.h.fmt(g)} went into the till, and into the family's memory.`, `${hh.name} ailesi borç lafını duymak istemedi. ${c.h.fmt(g)} kasaya girdi, ailenin hafızasına da.`);
      },
    },
    {
      id: 'partner',
      label: (c) => {
        const b = sideBiz(c.p);
        if (!b) return '';
        const amt = gapOf(c) + reserveOf(c, b);
        const pct = partnerShareFor(c, b, amt);
        return c.t(`Take in a partner: ${c.h.fmt(amt)} for ${Math.round(pct * 100 * (b.share ?? 1))}% of the business (your share ${Math.round((b.share ?? 1) * 100)}% → ${Math.round((b.share ?? 1) * (1 - pct) * 100)}%)`, `Ortak al: ${c.h.fmt(amt)} karşılığında işletmenin ${pctPoss(Math.round(pct * 100 * (b.share ?? 1)))} (payın %${Math.round((b.share ?? 1) * 100)} → %${Math.round((b.share ?? 1) * (1 - pct) * 100)})`);
      },
      hidden: (c) => {
        const b = sideBiz(c.p);
        return !b || (b.share ?? 1) < 0.6 || b.level < 1;
      },
      resolve: (c) => {
        const b = sideBiz(c.p)!;
        const amt = openGap(b) + reserveOf(c, b);
        const pct = partnerShareFor(c, b, amt);
        b.share = Math.round((b.share ?? 1) * (1 - pct) * 1000) / 1000;
        b.partner = { name: b.partner?.name ?? partnerName(c), put: Math.round((b.partner?.put ?? 0) + amt), works: b.partner?.works };
        putIn(b, 'partner', amt);
        remember(c, b, 'partner', amt, b.partner.name);
        return c.t(`${b.partner.name} put ${c.h.fmt(amt)} into the till. Your share is now ${Math.round(b.share * 100)}%.`, `${b.partner.name} kasaya ${c.h.fmt(amt)} koydu. Payın artık %${Math.round(b.share * 100)}.`);
      },
    },
    {
      id: 'close',
      label: (c) => {
        const b = sideBiz(c.p);
        const x = b ? closeOut(c, b) : undefined;
        return x ? c.t(`Close it now, before it gets worse (${signed(c, x.net)} for you)`, `Daha kötüye gitmeden şimdi kapat (sana ${signed(c, x.net)})`) : '';
      },
      resolve: (c) => closeVoluntary(c),
    },
    {
      id: 'wait',
      label: (c) => c.t('Wait for next year (unpaid bills become overdue)', 'Gelecek yılı bekle (ödenmeyen faturaların vadesi geçer)'),
      resolve: (c) => c.t('You put the letters in a drawer. The drawer did not pay them.', 'Mektupları bir çekmeceye koydun. Çekmece onları ödemedi.'),
    },
  ],
};

/** Closing by choice: the kit second-hand, the till back, every debt paid; an owner on the ownership rung goes back to a wage. */
export function closeVoluntary(c: Ctx): string {
  const b = sideBiz(c.p);
  if (!b) return '';
  const name = bizNameOf(c.lang, b);
  const x = payCloseOut(c, b);
  c.h.stat('happiness', -4);
  return c.t(
    `You closed ${name}. The kit sold for ${c.h.fmt(x.resale)}${x.till ? `, the till held ${c.h.fmt(x.till)}` : ''}${x.lease ? `, the lease cost ${c.h.fmt(x.lease)}` : ''}${x.loan + x.bills ? `, debts of ${c.h.fmt(x.loan + x.bills)} were paid` : ''}${x.family ? `, the family got back ${c.h.fmt(x.family)}` : ''}. ${x.net >= 0 ? `${c.h.fmt(x.net)} came home.` : `The rest, ${c.h.fmt(-x.net)}, came out of your own pocket.`}`,
    `${cap(c, name)} işini kapattın. Demirbaş ${c.h.fmt(x.resale)} etti${x.till ? `, kasada ${c.h.fmt(x.till)} vardı` : ''}${x.lease ? `, kira sözleşmesi ${c.h.fmt(x.lease)} tuttu` : ''}${x.loan + x.bills ? `, ${c.h.fmt(x.loan + x.bills)} borç ödendi` : ''}${x.family ? `, aileye ${c.h.fmt(x.family)} geri döndü` : ''}. ${x.net >= 0 ? `Eve ${c.h.fmt(x.net)} kaldı.` : `Kalan ${c.h.fmt(-x.net)} kendi cebinden çıktı.`}`,
  );
}

// ------------------------------------------------------------------ running it

const pnlAt = (c: Ctx, b: SideExt, patch: Partial<SideExt>) => yearPnlOf(c, { ...b, ...patch }, 1).result;
const effect = (c: Ctx, b: SideExt, patch: Partial<SideExt>) => {
  const d = pnlAt(c, b, patch) - pnlAt(c, b, {});
  return c.t(`ordinary year ${signed(c, d)}`, `olağan yılda ${signed(c, d)}`);
};
const priceChoice = (lvl: PriceLevel, en: string, tr: string): ChoiceDef => ({
  id: `price_${lvl}`,
  label: (c) => {
    const b = sideBiz(c.p)!;
    return c.t(`${en} (${effect(c, b, { price: lvl })})`, `${tr} (${effect(c, b, { price: lvl })})`);
  },
  hidden: (c) => (sideBiz(c.p)?.price ?? 'list') === lvl,
  resolve: (c) => {
    sideBiz(c.p)!.price = lvl;
    return c.t(`New prices on the board: ${Math.round(PRICES[lvl] * 100)}% of the list.`, `Tabelada yeni fiyatlar: listenin ${pctPoss(Math.round(PRICES[lvl] * 100))}.`);
  },
});
const payoutChoice = (pol: Payout, en: string, tr: string): ChoiceDef => ({
  id: `pay_${pol}`,
  label: (c) => c.t(en, tr),
  hidden: (c) => (sideBiz(c.p)?.payout ?? 'normal') === pol,
  resolve: (c) => {
    sideBiz(c.p)!.payout = pol;
    return c.t('Noted in the book: that is how the till will pay out from now on.', 'Deftere yazıldı: kasa bundan sonra böyle ödeyecek.');
  },
});

export const manageEvent: EventDef = {
  id: 'base.sb_manage',
  category: 'business',
  scheduled: true,
  title: (c) => {
    const b = sideBiz(c.p);
    return b ? c.t(`Running ${bizNameOf('en', b)}`, `${cap(c, bizNameOf('tr', b))} nasıl yürüsün?`) : '';
  },
  text: (c) => {
    const b = sideBiz(c.p)!;
    const ord = yearPnlOf(c, b, 1);
    const bad = yearPnlOf(c, b, 0.5);
    const mishap = setbackShare(b, 0.5, false) > 0;
    return c.t(
      `An ordinary year now: ${signed(c, ord.result)}; a bad year (${mishap ? 'something goes badly wrong' : 'half the customers'}): ${signed(c, bad.result)}. Till ${c.h.fmt(tillOf(b))}, reserve it keeps ${c.h.fmt(reserveOf(c, b))}, debts ${c.h.fmt(bizDebts(b))}. Payout: ${b.payout ?? 'normal'}, your wage ${c.h.fmt(b.wage ?? 0)} a year.`,
      `Şu hâliyle olağan yıl: ${signed(c, ord.result)}; kötü yıl (${mishap ? 'büyük bir aksilik' : 'müşterinin yarısı'}): ${signed(c, bad.result)}. Kasa ${c.h.fmt(tillOf(b))}, tutulan yedek ${c.h.fmt(reserveOf(c, b))}, borç ${c.h.fmt(bizDebts(b))}. Dağıtım: ${{ keep: 'kasada tut', normal: 'yedeğin üstü', max: 'hepsi' }[b.payout ?? 'normal']}, ücretin yılda ${c.h.fmt(b.wage ?? 0)}.`,
    );
  },
  choices: [
    priceChoice('low', 'Lower the prices', 'Fiyatları indir'),
    priceChoice('list', 'Back to list prices', 'Liste fiyatına dön'),
    priceChoice('high', 'Raise the prices', 'Fiyatları artır'),
    {
      id: 'lean',
      label: (c) => {
        const b = sideBiz(c.p)!;
        return b.lean ? c.t(`Hire the staff back (${effect(c, b, { lean: false })})`, `Personeli geri al (${effect(c, b, { lean: false })})`) : c.t(`Cut the staff (${effect(c, b, { lean: true })}; less capacity in a good year, and slower service costs ${LEAN.rep} points of name a year)`, `Personeli azalt (${effect(c, b, { lean: true })}; iyi yılda kapasite düşer, yavaşlayan hizmet her yıl ${LEAN.rep} puan itibar kaybettirir)`);
      },
      hidden: (c) => (tierOf(sideBiz(c.p) ?? { kind: 'stall', level: 0 }).staff ?? 0) <= 0,
      resolve: (c) => {
        const b = sideBiz(c.p)!;
        b.lean = !b.lean;
        return b.lean ? c.t('Two people went home with a handshake and a reference.', 'İki kişi bir el sıkışma ve bir referans mektubuyla evine gitti.') : c.t('The old faces came back to work.', 'Eski yüzler işe döndü.');
      },
    },
    payoutChoice('keep', 'Keep the profit in the till (build a reserve, invest later)', 'Kârı kasada tut (yedek biriktir, sonra yatırım yap)'),
    payoutChoice('normal', 'Pay out what is above the reserve', 'Yedeğin üstünü eve al'),
    payoutChoice('max', 'Pay out nearly everything (thin reserve)', 'Neredeyse hepsini eve al (ince yedek)'),
    {
      id: 'wage',
      label: (c) => {
        const b = sideBiz(c.p)!;
        const w = Math.round(0.6 * colOf(c));
        return b.wage ? c.t('Stop your own wage (only payouts from now on)', 'Kendi ücretini kes (bundan sonra yalnız dağıtım)') : c.t(`Pay yourself a wage of ${c.h.fmt(w)} a year (only when the till can; it comes off the payout)`, `Kendine yılda ${c.h.fmt(w)} ücret bağla (kasa ödeyebildiği sürece; dağıtımdan düşer)`);
      },
      resolve: (c) => {
        const b = sideBiz(c.p)!;
        if (b.wage) delete b.wage;
        else b.wage = Math.round(0.6 * colOf(c));
        return c.t('The book has a new line.', 'Defterde yeni bir satır var.');
      },
    },
  ],
};

// ------------------------------------------------------------------ the old shop (a later generation)

/** The last closing of a shop of the family by an earlier player (only what really happened in this save). */
export function oldShop(s: GameState): BizHistoryEntry | undefined {
  const list = (s as { bizHistory?: BizHistoryEntry[] }).bizHistory ?? [];
  const closed = [...list].reverse().find((e) => (e.how === 'closed' || e.how === 'liquidated') && e.byId !== s.player.id && e.level >= 1);
  return closed;
}
/** The help the family got for that shop (a gift or a loan), if any. */
const helpFor = (s: GameState, e: BizHistoryEntry) => ((s as { bizHistory?: BizHistoryEntry[] }).bizHistory ?? []).find((x) => x.byId === e.byId && (x.how === 'familyGift' || x.how === 'familyLoan') && x.y <= e.y && x.y >= e.y - (e.years ?? 0));

export function oldShopDue(c: Ctx): boolean {
  const e = oldShop(c.s);
  if (!e || sideBiz(c.p) || c.age < 25 || c.age > 55 || c.p.retired) return false;
  if (extOf(c.p).oldShopY !== undefined) return false;
  return c.s.year - e.y >= 8 && c.p.money >= oldShopCost(c, e) * 0.3;
}
const oldShopKit = (e: BizHistoryEntry): SideExt => ({ kind: e.kind, level: e.level, since: 0, rep: 45, last: 0, job: e.job });
const oldShopCost = (c: Ctx, e: BizHistoryEntry) => {
  const t = tierOf(oldShopKit(e));
  return Math.round((t.fitOut * 0.5 + t.workingCapital) * colOf(c));
};

/** A practice or a pharmacy: no counter, no shop. */
const isOffice = (e: BizHistoryEntry | undefined) => !!e && LICENSED_KINDS.has(e.kind);

export const oldShopEvent: EventDef = {
  id: 'base.sb_old_shop',
  category: 'business',
  scheduled: true,
  when: (c) => !!oldShop(c.s) && !sideBiz(c.p),
  setup: (c) => {
    extOf(c.p).oldShopY = c.s.year;
  },
  title: (c) => (isOffice(oldShop(c.s)) ? c.t('The old place is for rent again.', 'Eski yer yeniden kiralık.') : c.t('The old shop is for rent again.', 'Eski dükkân yeniden kiralık.')),
  text: (c) => {
    const e = oldShop(c.s)!;
    const help = helpFor(c.s, e);
    const name = bizNameOf(c.lang, oldShopKit(e));
    const en = [`${e.by} closed ${name} in ${e.y}${e.how === 'liquidated' ? ', when the creditors came' : ''}, after ${e.years ?? 0} years.`];
    const tr = [`${e.by}, ${name} işini ${e.y} yılında ${e.years ?? 0} yıl sonra kapatmıştı${e.how === 'liquidated' ? '; alacaklılar gelmişti' : ''}.`];
    if (help) {
      en.push(help.how === 'familyGift' ? `The ${help.who} family had put in ${c.h.fmt(help.amt ?? 0)} to keep it open, as a gift.` : `The ${help.who} family had lent it ${c.h.fmt(help.amt ?? 0)}.`);
      tr.push(help.how === 'familyGift' ? `${help.who} ailesi onu açık tutmak için ${c.h.fmt(help.amt ?? 0)} vermişti, karşılıksız.` : `${help.who} ailesi ona ${c.h.fmt(help.amt ?? 0)} borç vermişti.`);
    }
    if ((e.amt ?? 0) < 0) {
      en.push(`The closing left ${c.h.fmt(-(e.amt ?? 0))} of debt to the family.`);
      tr.push(`Kapanış aileye ${c.h.fmt(-(e.amt ?? 0))} borç bırakmıştı.`);
    }
    en.push(`Now the same place is for rent in ${e.city ?? 'town'}. Reopening it costs ${c.h.fmt(oldShopCost(c, e))} (fit-out and a till), and the old name still means something to some.`);
    tr.push(`Şimdi aynı yer ${e.city ?? 'şehirde'} yeniden kiralık. Yeniden açmak ${c.h.fmt(oldShopCost(c, e))} tutar (tadilat ve kasa); eski isim hâlâ bazılarına bir şey ifade ediyor.`);
    return c.t(en.join(' '), tr.join(' '));
  },
  choices: [
    {
      id: 'reopen',
      label: (c) => c.t(`Reopen it (${c.h.fmt(oldShopCost(c, oldShop(c.s)!))})`, `Yeniden aç (${c.h.fmt(oldShopCost(c, oldShop(c.s)!))})`),
      requires: (c) => c.p.money >= oldShopCost(c, oldShop(c.s)!),
      requiresLabel: 'Not enough money',
      resolve: (c) => {
        const e = oldShop(c.s)!;
        const cost = oldShopCost(c, e);
        const t = tierOf(oldShopKit(e));
        // the old debts stay where they are: a new owner, a new till, no money from the old one
        const b: SideExt = { kind: e.kind, level: e.level, since: c.s.year, rep: 45, last: 0, kit: Math.round(t.fitOut * 0.5 * colOf(c)), cash: Math.round(t.workingCapital * colOf(c)), payout: 'normal', ...(e.job && c.p.jobId !== e.job && { job: e.job }) };
        if (b.job && b.job !== c.p.jobId) delete b.job;
        c.h.money(-cost, 'companyCapital');
        (c.p.ext ??= {}).side = b;
        remember(c, b, 'opened', cost);
        c.h.stat('happiness', 6);
        return isOffice(e)
          ? c.t('You hung a new sign. The old desk was still there, under a dust sheet.', 'Yeni bir tabela astın. Eski masa hâlâ oradaydı, bir örtünün altında.')
          : c.t('You hung a new sign. The old counter was still there, under a dust sheet.', 'Yeni bir tabela astın. Eski tezgâh hâlâ oradaydı, bir örtünün altında.');
      },
    },
    { id: 'pass', label: (c) => c.t('Let it go', 'Bırak, geçsin'), resolve: (c) => c.t('You walked past it slowly, once, and then took another street to work.', 'Önünden bir kez yavaşça geçtin; sonra işe başka sokaktan gitmeye başladın.') },
  ],
};

// ------------------------------------------------------------------ the year

/**
 * The base pack's schedule hook (runs every year before the household budget): the business's books for the year
 * (side-business.ts sideOnYear: booked once a year, so the payout home is this year's income, never last year's paid
 * again), an older save's career shop moved onto the books, then one question if the slot is free: the gap, the fork,
 * the old shop.
 */
/**
 * Switch for test bots whose fixed sample of lives predates the fork (tests/fame.test.ts, like PARTNERSHIPS.offers):
 * off, the fork and the old-shop memory do not open by themselves (the activity still does). On in the game.
 */
export const SHOP_PROMPTS = { on: true };

export function shopSchedule(c: Ctx, current: string | null): string | null {
  migrateCareerShop(c);
  if (c.age >= 16) sideOnYear(c);
  if (current || c.p.jailYears > 0) return current;
  const b = sideBiz(c.p);
  if (b && openGap(b) > 0 && extOf(c.p).sbAskedY !== c.s.year) return gapEvent.id;
  if (!SHOP_PROMPTS.on) return null;
  if (shopChoiceDue(c)) {
    const f = ownerFork(c)!;
    extOf(c.p).shopAsk = { job: f.job.id, y: c.s.year };
    return shopChoice.id;
  }
  if (oldShopDue(c)) return oldShopEvent.id;
  return null;
}

/**
 * Older saves of the Economy V2 integration branch: a career shop (p.ext.careerShop: value, capital, no books) becomes a
 * business with books: its value is the kit, the till starts empty, no money is paid in or out and no debt is created.
 * When the player already runs another business, the career shop stays as it was (frozen value, sold at retirement by
 * career-profiles.ts) so that no second business appears.
 */
export function migrateCareerShop(c: Ctx): void {
  const ext = c.p.ext as { careerShop?: { job: string; since: number; value: number; capital: number } } | undefined;
  const cs = ext?.careerShop;
  if (!cs || sideBiz(c.p)) return;
  const own = OWNER_JOBS[cs.job];
  if (!own) return;
  (c.p.ext ??= {}).side = { kind: own.kind as BizKindId, level: own.tier, since: cs.since, rep: 55, last: 0, kit: Math.round(cs.value), cash: 0, job: cs.job, payout: 'normal', ...(own.scale !== undefined && { scale: own.scale }) } satisfies SideExt;
  delete ext!.careerShop;
}

export const shopOwnerEvents: EventDef[] = [shopChoice, gapEvent, manageEvent, oldShopEvent];

export const shopOwnerActivities: ActivityDef[] = [
  {
    id: 'sb_manage',
    label: (c) => c.t('Run your business: prices, staff, payout', 'İşini yönet: fiyat, personel, dağıtım'),
    description: (c) => {
      const b = sideBiz(c.p);
      return b ? c.t(`Till ${c.h.fmt(tillOf(b))}, debts ${c.h.fmt(bizDebts(b))}`, `Kasa ${c.h.fmt(tillOf(b))}, borç ${c.h.fmt(bizDebts(b))}`) : '';
    },
    group: 'Business',
    minAge: 16,
    jailOk: false,
    hideWhenUnavailable: true,
    available: (c) => !!sideBiz(c.p),
    run: () => ({ event: manageEvent.id }),
  },
  {
    id: 'sb_gap',
    label: (c) => c.t('Cover the gap in the till', 'Kasadaki açığı kapat'),
    description: (c) => c.t(`${c.h.fmt(gapOf(c))} due`, `${c.h.fmt(gapOf(c))} vadeli`),
    group: 'Business',
    minAge: 16,
    jailOk: false,
    hideWhenUnavailable: true,
    available: (c) => gapOf(c) > 0,
    run: () => ({ event: gapEvent.id }),
  },
];

/** The career activity (replaces the careers round's "open your own" that kept the salary): opens the fork. */
export const shopForkActivity: ActivityDef = {
  id: 'career_own_shop',
  label: (c) => {
    const f = ownerFork(c);
    return f ? (f.titleOnly ? c.t(`Take over the ${f.own.place[0]} for real`, `${cap(c, placeCase(f.own.place[1], 'acc'))} gerçekten devral`) : c.t(`Your own place: ${f.own.place[0]}`, `Kendi işin: ${f.own.place[1]}`)) : '';
  },
  description: (c) => c.t('Open, buy, partner or stay on a wage: down payment, loan, share and risk shown first', 'Aç, satın al, ortak ol ya da maaşlı kal: peşinat, kredi, pay ve risk önce görünür'),
  group: 'Career',
  minAge: 25,
  maxAge: 62,
  hideWhenUnavailable: true,
  available: (c) => !!ownerFork(c),
  run: () => ({ event: shopChoice.id }),
};

/** The job title of an ownership rung, for the lists (TR/EN). */
export const ownerTitle = (j: JobDef, lang: 'en' | 'tr') => {
  const o = OWNER_JOBS[j.id];
  return o?.rung !== null && o?.rung !== undefined ? titleFor(j, o.rung, lang) : undefined;
};
/** Used by the tests: the demand of an ordinary year for a draft shop. */
export const draftDemand = (c: Ctx, jobId: string) => {
  const o = OWNER_JOBS[jobId];
  const b = draftShop(c, o, jobId, 'open');
  return demandIndex(bizKindOf(b), { rep: b.rep, market: 1, luck: 1 });
};
export { yearPnl, ownerEquity };
