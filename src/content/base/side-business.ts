import type { ActivityDef, Ctx, EventDef, ChoiceDef } from '../types';
import type { Player, StatKey } from '../../engine/types';
import { inYears, wage, earnOrPay } from './util';
import { getCountry } from '../../engine/world';
import { addPerformance } from '../../engine/context';
import { didBefore, markDone, pickFrom, rotate, say, type Pair } from './lines';
import { inTr } from './events-flavour';
import { LEMONADE_SUMMERS, hadLemonade, lemonadeSummers } from './lemonade';
import { lemonadeBeat } from './progress-beats';

// A small business of your own (content plan batch 8, free): a market stall, an online craft shop, tutoring, home
// baking, a repair bench or a plant nursery. One at a time, run beside a job or instead of one. It earns a profit
// every year from its size (level 0–3) and its name around town (reputation 0–100), with one roll for the year's
// luck; it can grow, have a good or a bad year, and be sold. The Boss pack is the full company (staff, investors,
// an IPO); this stays small on purpose. A child can run a lemonade stand. State: p.ext.side.

export type SideKind = 'stall' | 'crafts' | 'tutor' | 'bakery' | 'repair' | 'plants';

export interface SideExt {
  kind: SideKind;
  since: number;
  level: number;
  rep: number;
  /** Last year's profit (local money; negative in a loss year), for the lines, the means test and the sale price. */
  last: number;
  /** Extra hours put in this year (one activity a year). */
  pushed?: number;
  /**
   * Economy V2 (2026-12-15): money sunk into the fit-out (start-up and every growth step, local money). Older saves
   * have none and are read as what the old prices would have cost (kitOf).
   */
  kit?: number;
  /** An equipment loan for a growth step: what is still owed and the yearly instalment (local money). */
  loan?: { left: number; pay: number };
  /** The year's books, for the lines and the Bank sheet (local money). Older saves have none. */
  books?: SideBooks;
  /**
   * The local market around the business (1 = as when it opened): footfall, a mall that opened, a street that came up.
   * Drifts a little every year and slowly back. Older saves have none and start at 1.
   */
  market?: number;
}

/** One year of a small business's books (local money): sales, what the sales cost, the fixed bills, the profit. */
export interface SideBooks {
  y: number;
  sales: number;
  stock: number;
  fixed: number;
  /** A manager standing in for an owner who is at another job (0 for a full-time owner). */
  cover: number;
  interest: number;
  profit: number;
  /** The share of the customers who wanted to buy that the shop could serve (1 = all of them). */
  served: number;
}

interface KindDef {
  en: string;
  tr: string;
  /** Start-up cost and yearly profit at level 0 with an average name, in US dollars. */
  start: number;
  profit: number;
  /** Names of the four sizes. */
  levels: Pair[];
}

export const SIDE: Record<SideKind, KindDef> = {
  stall: { en: 'a market stall', tr: 'bir pazar tezgâhı', start: 600, profit: 3500, levels: [['a market stall', 'pazar tezgâhı'], ['two stalls', 'iki tezgâh'], ['a little shop', 'küçük bir dükkân'], ['a shop with a name', 'adı bilinen bir dükkân']] },
  crafts: { en: 'an online craft shop', tr: 'internette bir el işi dükkânı', start: 400, profit: 2800, levels: [['an online craft shop', 'internetteki el işi dükkânı'], ['a busy craft shop', 'yoğun bir el işi dükkânı'], ['a craft brand', 'bir el işi markası'], ['a craft brand with a studio', 'atölyesi olan bir el işi markası']] },
  tutor: { en: 'private tutoring', tr: 'özel ders', start: 300, profit: 3300, levels: [['private lessons', 'özel dersler'], ['a full timetable', 'dolu bir ders programı'], ['a small study centre', 'küçük bir etüt merkezi'], ['a study centre with a waiting list', 'bekleme listesi olan bir etüt merkezi']] },
  bakery: { en: 'baking from home', tr: 'evden ev yapımı yiyecek satışı', start: 500, profit: 3200, levels: [['home baking', 'ev pastacılığı'], ['a catering sideline', 'küçük bir catering işi'], ['a tiny bakery', 'minicik bir fırın'], ['the bakery everyone queues for', 'önünde kuyruk olan fırın']] },
  repair: { en: 'a repair bench', tr: 'bir tamir tezgâhı', start: 700, profit: 3800, levels: [['a repair bench in the garage', 'garajda bir tamir tezgâhı'], ['a repair corner', 'bir tamir köşesi'], ['a repair shop', 'bir tamirhane'], ['the repair shop the whole town uses', 'bütün şehrin gittiği tamirhane']] },
  plants: { en: 'a plant nursery', tr: 'bir fide ve çiçek bahçesi', start: 800, profit: 3000, levels: [['a few rows of seedlings', 'birkaç sıra fide'], ['a plant stall', 'bir çiçek tezgâhı'], ['a small nursery', 'küçük bir fidanlık'], ['a garden centre', 'bir bahçe merkezi']] },
};
export const SIDE_KINDS = Object.keys(SIDE) as SideKind[];

const peek = (p: Player) => p.ext?.side as SideExt | undefined;
export const sideBiz = peek;
const hasBiz = (c: Ctx) => !!peek(c.p);
const out = (c: Ctx) => c.p.jailYears === 0;
const bizName = (c: Ctx) => {
  const b = peek(c.p);
  if (!b) return c.t('your business', 'işin');
  const [en, tr] = SIDE[b.kind].levels[Math.min(3, b.level)];
  return c.t(en, tr);
};
const clampRep = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

/**
 * Economy V2 (2026-12-15, Doruk: "a successful shopkeeper must be able to beat a salaried worker, a failing one must
 * be able to lose capital"). Before, a business earned profit × size × name × luck with no costs: it never lost money,
 * running it beside a job cost 30% of it and nothing else, and a full-time owner had no other advantage, so the
 * biggest shop in town earned less than a median salary. Now a business has books:
 * - customers: what the town would buy, from the size, the name and the year (seasons, a slow market, a crisis);
 * - capacity: what the shop can serve, from the owner's hours (full time, evenings beside a job, retired) and the staff
 *   a bigger shop has; customers it cannot serve go elsewhere;
 * - costs: stock and materials (a share of the sales), fixed bills (rent, wages, bills; due in a slow year too), a
 *   manager for an owner who is at another job, and the interest of an equipment loan.
 * The profit or loss goes straight into the household's money (a sole trader). Growing is a real fit-out that can be
 * paid with an equipment loan; closing sells the kit second-hand, pays the rest of the lease and the loan. Every amount
 * is in years of the country's cost of living, so it works at every economic scale. One rng draw a year, as before.
 */
export const SHOP = {
  /** Yearly sales at an average name (rep 50) in an ordinary year, by size, in years of cost of living. */
  sales: [1.6, 3.5, 7.5, 16],
  /** What a shop can serve with a full-time owner, as a share of those sales. */
  capacity: 1.5,
  /** Of that capacity, the share the staff carry (the rest needs the owner's own hours). */
  staff: [0, 0.3, 0.35, 0.45],
  /** What is left of a sale after stock and materials. */
  margin: 0.35,
  /** Fixed bills a year by size (rent, wages, bills), in years of cost of living. */
  fixed: [0.08, 0.5, 1.65, 3.8],
  /** A manager for the hours an owner with a job is not there, by size (years of cost of living, at no hours). */
  cover: [0, 0.35, 0.6, 0.9],
  /** The owner's hours: full time, beside a full-time job, beside a part-time job, retired, at university; extra hours. */
  hours: { full: 1, job: 0.35, partTime: 0.7, retired: 0.6, student: 0.5, push: 0.15 },
  /** The fit-out of the next size, in years of cost of living (from 0 to 1, 1 to 2, 2 to 3). */
  grow: [0.6, 1.5, 3],
  /** The name a growth step needs (from 0 to 1, 1 to 2, 2 to 3): the shop the whole town uses is a well-known one. */
  growRep: [35, 50, 75],
  /** An equipment loan pays this share of a growth step, at this rate, over this many years. */
  loanShare: 0.7,
  loanRate: 0.08,
  loanYears: 5,
  /** Closing: the kit sells second-hand for this share of what it cost; the lease still runs this share of a year. */
  resale: 0.35,
  lease: 0.5,
  /** The name drifts toward this each year; an owner who is there full time pulls it up, one with a job lets it slip. */
  repHome: 50,
  repPull: 0.12,
  /** Event money (a big order, a fine) grows with the size of the business. */
  eventScale: [1, 1.6, 2.5, 4],
} as const;

/** A kind's scale against the reference (the old yearly profit of $3,300). */
const kindScale = (k: SideKind) => SIDE[k].profit / 3300;
const colOf = (c: Ctx) => getCountry(c.p.countryId).costOfLiving;

/** The owner's hours this year (1 = full time). */
export function ownerHours(c: Ctx, b: Pick<SideExt, 'pushed'>): number {
  const p = c.p;
  const H = SHOP.hours;
  let h: number = p.retired ? (c.age >= 75 ? H.job : H.retired) : p.jobId ? (c.h.job()?.partTime ? H.partTime : H.job) : p.school === 'university' ? H.student : H.full;
  if (b.pushed === c.s.year) h += H.push;
  return h;
}

/** A full-time owner: a business and no job, school or retirement (no job board nudges, no odd-jobs benefits). */
export const fullTimeOwner = (p: Player) => !!peek(p) && !p.jobId && !p.retired && !p.school;

/** What the fit-out cost so far (older saves: what the old prices would have cost). */
export function kitOf(c: Ctx, b: SideExt): number {
  if (typeof b.kit === 'number') return b.kit;
  let kit = SIDE[b.kind].start;
  for (let l = 0; l < b.level; l++) kit += Math.max(600, SIDE[b.kind].start) * 3 * (l + 1);
  return wage(c, kit);
}

/** The books of one year at this luck (1 = an ordinary year) and these hours. Exported for tests and the sims. */
export function yearBooks(c: Ctx, b: SideExt, luck: number, hours = ownerHours(c, b)): SideBooks {
  const L = Math.max(0, Math.min(3, b.level));
  const unit = colOf(c) * kindScale(b.kind);
  const demand = SHOP.sales[L] * (0.5 + b.rep / 100) * (b.market ?? 1) * luck * unit;
  const staff = SHOP.staff[L];
  // a full shop still has better and worse years (seasons, a broken oven, a busy holiday): the year moves capacity a little
  const capacity = SHOP.sales[L] * SHOP.capacity * (staff + (1 - staff) * Math.min(1, hours)) * unit * (hours > 1 ? 1 + (hours - 1) * 0.5 : 1) * (1 + 0.15 * (luck - 1));
  const sales = Math.min(demand, capacity);
  const stock = sales * (1 - SHOP.margin);
  const fixed = SHOP.fixed[L] * unit;
  const cover = SHOP.cover[L] * Math.max(0, 1 - hours) * colOf(c);
  const interest = b.loan ? b.loan.left * SHOP.loanRate : 0;
  const profit = sales - stock - fixed - cover - interest;
  return { y: c.s.year, sales: Math.round(sales), stock: Math.round(stock), fixed: Math.round(fixed), cover: Math.round(cover), interest: Math.round(interest), profit: Math.round(profit), served: demand > 0 ? Math.min(1, capacity / demand) : 1 };
}

/** This year's profit (negative in a loss year): size, name, hours, costs and one roll of luck. Exported for tests. */
export function yearProfit(c: Ctx, b: SideExt, luck: number): number {
  return yearBooks(c, b, luck).profit;
}

/** The year's luck from one draw: mostly 0.5–1.5, and one year in fourteen a slump (0.35–0.49). */
export const luckOf = (u: number) => (u < 0.07 ? 0.35 + u * 2 : 0.5 + ((u - 0.07) / 0.93) * 1);

/** One year of the local market: a step of up to ±MARKET.step, and back toward 1 by MARKET.back of the gap. */
export const MARKET = { step: 0.15, back: 0.1, min: 0.5, max: 1.5 } as const;
export const marketStep = (m: number, v: number) => Math.round(Math.max(MARKET.min, Math.min(MARKET.max, m + (1 - m) * MARKET.back + (v - 0.5) * 2 * MARKET.step)) * 1000) / 1000;

/** Years before a buyer pays the full multiple of a year's profit for the name and the customers. */
export const SALE_FULL_YEARS = 8;
/** After a sale, years before you can start another business (the buyer's contract says so). */
export const RESTART_YEARS = 3;
/**
 * What a buyer pays (playtest round 2, P1: "start, wait a year, sell for 2.5x, repeat" printed money). The goodwill is a
 * steady year's profit for a buyer who runs it full time (luck and extra hours left out, and never more than last
 * year's: a lucky last year is not paid for) times a multiple that grows with the years: 0.3x after one year, 2.5x
 * from SALE_FULL_YEARS; plus the kit at half its cost. A loss-making business sells for its kit alone. The seller
 * pays off an equipment loan from the price (businessWorth in estate.ts takes it off).
 */
export function saleValue(c: Ctx, b: SideExt): number {
  const years = Math.max(0, c.s.year - b.since);
  const steady = Math.max(0, Math.min(b.last, yearBooks(c, { ...b, pushed: undefined }, 1, SHOP.hours.full).profit));
  const multiple = years < 1 ? 0 : Math.min(2.5, 0.3 + (2.2 * (years - 1)) / (SALE_FULL_YEARS - 1));
  return Math.round(steady * multiple + kitOf(c, b) * 0.5);
}
/** What the business adds to net worth: what a buyer pays, less the loan still owed (can be negative). */
export const ownerEquity = (c: Ctx, b: SideExt) => saleValue(c, b) - (b.loan?.left ?? 0);

/** Closing for good: the kit sold second-hand, the rest of the lease, the loan. Positive = money back. */
export function closeOut(c: Ctx, b: SideExt): { resale: number; lease: number; loan: number; net: number } {
  const resale = Math.round(kitOf(c, b) * SHOP.resale);
  const lease = b.level >= 1 ? Math.round(SHOP.lease * SHOP.fixed[Math.min(3, b.level)] * colOf(c) * kindScale(b.kind)) : 0;
  const loan = Math.round(b.loan?.left ?? 0);
  return { resale, lease, loan, net: resale - lease - loan };
}
/** Books a close-out into the household's money and removes the business. */
function payCloseOut(c: Ctx, b: SideExt): ReturnType<typeof closeOut> {
  const x = closeOut(c, b);
  if (x.resale) c.h.money(x.resale, 'assetSale');
  if (x.lease) c.h.money(-x.lease, 'business');
  if (x.loan) c.h.money(-x.loan, 'loan');
  if (c.p.ext) delete c.p.ext.side;
  return x;
}
/** Selling the business as a going concern: the price in, the loan out. */
function paySale(c: Ctx, b: SideExt, price: number): void {
  c.h.money(price, 'assetSale');
  if (b.loan?.left) c.h.money(-Math.round(b.loan.left), 'loan');
  if (c.p.ext) delete c.p.ext.side;
  markSold(c);
}
/** Marks a sale: no new business for RESTART_YEARS. */
const markSold = (c: Ctx) => {
  (c.p.ext ??= {}).sideSold = c.s.year;
};
export const canRestart = (c: Ctx) => {
  const sold = c.p.ext?.sideSold as number | undefined;
  return sold === undefined || c.s.year - sold >= RESTART_YEARS;
};

/** The next growth step's fit-out (local money). */
export const growCost = (c: Ctx, b: SideExt) => Math.round(SHOP.grow[Math.min(2, b.level)] * colOf(c) * kindScale(b.kind));
/** What a growth step needs in cash now: all of it, or the deposit when an equipment loan pays the rest. */
const growCash = (c: Ctx, b: SideExt) => (b.loan ? growCost(c, b) : Math.round(growCost(c, b) * (1 - SHOP.loanShare)));
/** The yearly instalment of a loan of `amount` (annuity). */
const instalment = (amount: number) => {
  const r = SHOP.loanRate;
  const n = SHOP.loanYears;
  return Math.round((amount * r) / (1 - Math.pow(1 + r, -n)));
};

const LINE_GOOD: Pair[] = [
  ['A good year for {x}: {m} in profit, and regulars who know your name.', '{x} için iyi bir yıl: {m} kâr ve adını bilen müdavimler.'],
  ['{x} made {m} this year. You framed the first banknote of the year by the till.', '{x} bu yıl {m} kazandırdı. Yılın ilk banknotunu çerçeveletip kasanın yanına astın.'],
];
const LINE_BAD: Pair[] = [
  ['A slow year for {x}: {m}. You told yourself next year, and you mostly believed it.', '{x} için durgun bir yıl: {m}. Kendine "seneye" dedin ve çoğunlukla inandın.'],
  ['{x} barely covered its costs this year ({m}). The accounts looked at you sadly.', '{x} bu yıl masraflarını zar zor çıkardı ({m}). Hesap defteri sana üzgün üzgün baktı.'],
];
const LINE_LOSS: Pair[] = [
  ['{x} lost {m} this year. The rent and the wages came first; the money came out of the family account.', '{x} bu yıl {m} zarar etti. Kira ve maaşlar önce geldi; açığı aile hesabından kapattın.'],
  ['A losing year for {x}: {m} out of your own pocket. You started checking the till twice a day.', '{x} için zararlı bir yıl: cebinden {m} çıktı. Kasayı günde iki kez saymaya başladın.'],
];
const LINE_FULL: Pair[] = [
  ['{x} turned customers away this year: there were not enough hours in your evenings.', '{x} bu yıl müşteri geri çevirdi: akşamların yetmedi.'],
  ['Customers queued at {x} and some gave up. You can only be in two places so often.', '{x} önünde kuyruk vardı, bazıları beklemeden gitti. İnsan iki yerde birden ancak bu kadar olabiliyor.'],
];

/** Yearly: the books, the loan, the drift of the name, the toll of two jobs, and a line in a notable year. One rng draw. */
export function sideOnYear(c: Ctx): void {
  const b = peek(c.p);
  if (!b) return;
  if (c.p.jailYears > 0) {
    // the shop stands shut, the rent does not: half the fixed bills, and the name fades
    b.rep = clampRep(b.rep - 10);
    const shut = -Math.round(SHOP.fixed[Math.min(3, b.level)] * colOf(c) * kindScale(b.kind) * 0.5) - (b.loan ? Math.round(b.loan.left * SHOP.loanRate) : 0);
    b.last = shut;
    c.h.money(shut, 'side');
    payLoan(c, b);
    return;
  }
  const u = c.rng.next();
  const luck = luckOf(u);
  // the local market moves too (a second number from the same draw, so the game's random stream is not shifted)
  b.market = marketStep(b.market ?? 1, (u * 9973) % 1);
  const hours = ownerHours(c, b);
  const books = yearBooks(c, b, luck, hours);
  b.books = books;
  b.last = books.profit;
  c.h.money(books.profit, 'side');
  payLoan(c, b);
  if (b.kit === undefined) b.kit = kitOf(c, b);
  // the name: the market pulls it to the middle; the owner's presence pulls it up, an absent owner lets it slip
  const presence = hours >= 0.9 ? 0.5 : hours <= 0.45 ? -1 : 0;
  b.rep = clampRep(b.rep + (SHOP.repHome - b.rep) * SHOP.repPull + presence + (luck > 1.1 ? 3 : luck < 0.8 ? -4 : 0));
  // two jobs at once: the day job's performance and the body pay for a bigger business (careers.ts drifts it back)
  if (c.p.jobId && !c.p.retired && !c.h.job()?.partTime) {
    addPerformance(c.p, -(2 + b.level));
    if (b.level >= 2) c.h.stat('health', -1);
  }
  const x = bizName(c);
  const m = c.h.fmt(Math.abs(books.profit));
  const cap = (s: string) => s.charAt(0).toLocaleUpperCase(c.lang === 'tr' ? 'tr' : 'en') + s.slice(1);
  const put = (lines: Pair[], tone?: 'good' | 'bad') => {
    const [en, tr] = lines[(c.s.year + b.since) % lines.length];
    c.h.log(c.t(en, tr).replace(/^\{x\}/, cap(x)).replace('{x}', x).replace('{m}', m), tone);
  };
  if (books.profit < 0) put(LINE_LOSS, 'bad');
  else if (luck > 1.2) put(LINE_GOOD, 'good');
  else if (luck < 0.78) put(books.profit < 0.3 * colOf(c) ? [LINE_BAD[1]] : [LINE_BAD[0]]);
  else if (books.served < 0.8 && hours < 0.9 && c.s.year % 3 === 0) put(LINE_FULL);
}

/** The loan's principal for the year (the interest is in the books). */
function payLoan(c: Ctx, b: SideExt): void {
  const loan = b.loan;
  if (!loan) return;
  const interest = loan.left * SHOP.loanRate;
  let principal = Math.min(loan.left, Math.max(0, loan.pay - interest));
  // the last instalment takes the rounding left over, so no ₺40 of loan is carried for years
  if (loan.left - principal < loan.pay * 0.05) principal = loan.left;
  loan.left = Math.round(loan.left - principal);
  c.h.money(-Math.round(principal), 'loan');
  if (loan.left <= 0) delete b.loan;
}

// ------------------------------------------------------------------ events

interface Opt {
  id: string;
  label: Pair;
  stats?: Partial<Record<StatKey, number>>;
  usd?: number;
  rep?: number;
  /** Change to the business size. */
  level?: number;
  close?: boolean;
  roll?: { p: number | ((c: Ctx) => number); win: Omit<Opt, 'id' | 'label' | 'roll'> & { result: Pair }; lose: Omit<Opt, 'id' | 'label' | 'roll'> & { result: Pair } };
  result?: Pair;
}

function act(c: Ctx, o: Omit<Opt, 'id' | 'label' | 'roll'>): void {
  for (const [k, d] of Object.entries(o.stats ?? {}) as [StatKey, number][]) c.h.stat(k, d);
  const b = peek(c.p);
  if (o.usd) c.h.money(earnOrPay(c, o.usd * sizeScale(c)), 'business');
  if (b && o.rep) b.rep = clampRep(b.rep + o.rep);
  if (b && o.level) b.level = Math.max(0, Math.min(3, b.level + o.level));
  if (o.close && c.p.ext) delete c.p.ext.side;
}
/** Event money grows with the size of the business (Economy V2: a big shop's big order is bigger). */
const sizeScale = (c: Ctx) => SHOP.eventScale[Math.max(0, Math.min(3, peek(c.p)?.level ?? 0))];
const txt = (c: Ctx, [en, tr]: Pair) => {
  const x = bizName(c);
  return c.t(en, tr).replace(/\{x\}/g, x);
};

function bizEvent(e: { id: string; ages?: [number, number]; once?: boolean; cooldown?: number; kinds?: SideKind[]; when?: (c: Ctx) => boolean; title: Pair; text: Pair; options: Opt[] }): EventDef {
  return {
    id: `base.sb_${e.id}`,
    category: 'business',
    minAge: e.ages?.[0] ?? 16,
    maxAge: e.ages?.[1],
    once: e.once,
    cooldown: e.cooldown ?? 6,
    weight: (c) => {
      const b = peek(c.p);
      return b && out(c) && (!e.kinds || e.kinds.includes(b.kind)) && (!e.when || e.when(c)) ? 30 : 0;
    },
    title: (c) => txt(c, e.title),
    text: (c) => txt(c, e.text),
    choices: e.options.map((o): ChoiceDef => {
      const cost = (o.usd ?? 0) < 0;
      return {
        id: o.id,
        label: (c) => txt(c, o.label),
        requires: cost ? (c) => c.p.money >= wage(c, -(o.usd ?? 0) * sizeScale(c)) : undefined,
        requiresLabel: cost ? 'Not enough money' : undefined,
        resolve: (c) => {
          act(c, o);
          if (o.roll) {
            const p = typeof o.roll.p === 'function' ? o.roll.p(c) : o.roll.p;
            const r = c.rng.chance(p) ? o.roll.win : o.roll.lose;
            act(c, r);
            return txt(c, r.result);
          }
          return txt(c, o.result ?? ['', '']);
        },
      };
    }),
  };
}

const smartOdds = (base: number) => (c: Ctx) => Math.min(0.85, base + c.p.stats.smarts / 300);

const EVENTS: EventDef[] = [
  bizEvent({
    id: 'rush_order',
    title: ['A huge order, due in a week.', 'Koca bir sipariş, bir haftaya teslim.'],
    text: ['A company wants ten times what {x} usually makes in a month. The money is wonderful. The week is not.', 'Bir şirket, {x} için normalde bir ayda yapılanın on katını istiyor. Para harika. Hafta değil.'],
    options: [
      { id: 'yes', label: ['Take it and work nights', 'Kabul et, geceleri çalış'], stats: { health: -3 }, roll: { p: 0.7, win: { usd: 1500, rep: 6, stats: { happiness: 4 }, result: ['Delivered on time, barely. The company has already asked about next year.', 'Kıl payı da olsa zamanında teslim edildi. Şirket şimdiden seneyi soruyor.'] }, lose: { usd: 400, rep: -6, stats: { happiness: -3 }, result: ['Two days late and a little rough. They paid, but less, and you will not hear from them again.', 'İki gün gecikmeli ve biraz özensiz. Ödediler ama daha az; bir daha da aramayacaklar.'] } } },
      { id: 'no', label: ['Turn it down', 'Geri çevir'], result: ['You said no and slept eight hours. Somewhere, a competitor did not.', 'Hayır dedin ve sekiz saat uyudun. Bir yerlerde bir rakip uyumadı.'] },
    ],
  }),
  bizEvent({
    id: 'bad_review',
    title: ['A one-star review, and it is mean.', 'Bir yıldızlı bir yorum ve epey acımasız.'],
    text: ['Three paragraphs about {x}, mostly unfair, one sentence painfully true.', '{x} hakkında üç paragraf; çoğu haksız, bir cümlesi acı verecek kadar doğru.'],
    options: [
      { id: 'reply', label: ['Reply kindly and fix the true part', 'Nazikçe cevap ver ve doğru kısmı düzelt'], rep: 4, stats: { happiness: 1 }, result: ['Your calm reply got more likes than the review. The reviewer changed it to three stars.', 'Sakin cevabın yorumdan çok beğeni aldı. Yorumu yazan kişi puanı üç yıldıza çıkardı.'] },
      { id: 'fight', label: ['Reply with the full truth', 'Bütün gerçeği yaz'], roll: { p: 0.3, win: { rep: 3, result: ['Somehow it worked: your regulars rallied, and the review sank under twenty five-star ones.', 'Nasılsa işe yaradı: müdavimlerin seferber oldu ve yorum yirmi tane beş yıldızın altında kayboldu.'] }, lose: { rep: -8, stats: { happiness: -3 }, result: ['The argument went round the neighbourhood group. People who had never visited now had opinions.', 'Tartışma mahalle grubunda dolaştı. Hiç uğramamış insanların bile artık bir fikri vardı.'] } } },
      { id: 'ignore', label: ['Ignore it', 'Görmezden gel'], rep: -2, result: ['You ignored it. It is still the first thing people see.', 'Görmezden geldin. Hâlâ insanların ilk gördüğü şey o.'] },
    ],
  }),
  bizEvent({
    id: 'competitor',
    title: ['A competitor opened right next door.', 'Hemen yan tarafa bir rakip açıldı.'],
    text: ['Shinier, cheaper, and with a sign that is frankly too big.', 'Daha parlak, daha ucuz ve açık konuşmak gerekirse fazla büyük bir tabelası var.'],
    options: [
      { id: 'quality', label: ['Compete on quality', 'Kaliteyle rekabet et'], usd: -300, roll: { p: smartOdds(0.4), win: { rep: 8, result: ['People tried the shiny place once and came back. The big sign is now a "For rent" sign.', 'İnsanlar parlak yeri bir kere denedi ve geri döndü. O büyük tabelanın yerinde artık "Kiralık" yazıyor.'] }, lose: { rep: -5, result: ['You held on, but they took a slice of your customers. It is a smaller {x} now.', 'Dayandın ama müşterilerinin bir kısmını aldılar. Artık biraz daha küçük bir {x}.'] } } },
      { id: 'prices', label: ['Cut your prices', 'Fiyatları düşür'], rep: 2, usd: -500, result: ['A price war. You both lost money for a year, then they gave up first.', 'Bir fiyat savaşı. Bir yıl ikiniz de para kaybettiniz, sonra ilk onlar pes etti.'] },
      { id: 'friends', label: ['Go over and introduce yourself', 'Gidip kendini tanıt'], stats: { happiness: 2 }, rep: 1, result: ['They turned out to be lovely and terrified. You now send each other customers.', 'Meğer çok tatlı ve çok tedirgin insanlarmış. Artık birbirinize müşteri gönderiyorsunuz.'] },
    ],
  }),
  bizEvent({
    id: 'newspaper',
    once: true,
    title: ['The local paper wants to write about {x}.', 'Yerel gazete {x} hakkında yazmak istiyor.'],
    text: ['A photographer, a few questions, half a page on Saturday.', 'Bir fotoğrafçı, birkaç soru ve cumartesi günü yarım sayfa.'],
    options: [
      { id: 'yes', label: ['Do the interview', 'Röportajı ver'], rep: 10, stats: { happiness: 4 }, result: ['Half a page and a photo where you look surprisingly competent. Customers came in holding the article.', 'Yarım sayfa ve şaşırtıcı derecede işini bilir göründüğün bir fotoğraf. Müşteriler elinde gazeteyle geldi.'] },
      { id: 'no', label: ['Stay out of the paper', 'Gazeteye çıkma'], result: ['You said no. Word of mouth was good enough for your grandmother.', 'Hayır dedin. Kulaktan kulağa reklam büyükannene yetiyordu, sana da yeter.'] },
    ],
  }),
  bizEvent({
    id: 'big_client',
    when: (c) => (peek(c.p)?.rep ?? 0) >= 50,
    title: ['A big client wants a regular deal.', 'Büyük bir müşteri düzenli bir anlaşma istiyor.'],
    text: ['Steady money every month for {x}, if you can promise the volume.', 'Hacmi garanti edebilirsen {x} için her ay düzenli para.'],
    options: [
      { id: 'sign', label: ['Sign it', 'İmzala'], roll: { p: 0.65, win: { usd: 2500, level: 1, stats: { happiness: 4 }, result: ['The deal held, and {x} grew around it. You hired help for the first time.', 'Anlaşma tuttu ve {x} onun etrafında büyüdü. İlk kez yardımcı tuttun.'] }, lose: { rep: -6, stats: { happiness: -3 }, result: ['They cancelled after three months, and you had already bought the supplies.', 'Üç ay sonra iptal ettiler; sen malzemeleri çoktan almıştın.'] } } },
      { id: 'no', label: ['Stay small and free', 'Küçük ve özgür kal'], stats: { happiness: 2 }, result: ['You stayed small. Nobody tells you when to open, and you like that more than the money.', 'Küçük kaldın. Kimse sana ne zaman açacağını söylemiyor ve bunu paradan çok seviyorsun.'] },
    ],
  }),
  bizEvent({
    id: 'supplier',
    title: ['Your supplier doubled their prices.', 'Tedarikçin fiyatları ikiye katladı.'],
    text: ['Overnight, with a letter that says "market conditions".', 'Bir gecede, "piyasa koşulları" diyen bir mektupla.'],
    options: [
      { id: 'new', label: ['Hunt for a new supplier', 'Yeni bir tedarikçi ara'], stats: { smarts: 1 }, roll: { p: 0.6, win: { rep: 2, result: ['Three weeks of calls, and you found someone better and cheaper. Market conditions, indeed.', 'Üç hafta telefon trafiği ve daha iyi, daha ucuz birini buldun. Piyasa koşulları, değil mi?'] }, lose: { usd: -400, result: ['Nobody cheaper. You paid the new prices and raised yours a little.', 'Daha ucuzu yok. Yeni fiyatları ödedin, kendi fiyatlarını da biraz artırdın.'] } } },
      { id: 'pay', label: ['Pay it and raise your prices', 'Öde ve sen de fiyat artır'], rep: -3, result: ['You raised prices. A few regulars grumbled and stayed. One left with a speech.', 'Fiyatları artırdın. Birkaç müdavim söylendi ama kaldı. Biri nutuk atarak gitti.'] },
    ],
  }),
  bizEvent({
    id: 'viral',
    once: true,
    kinds: ['crafts', 'bakery', 'plants'],
    title: ['A video of your work went viral.', 'İşinin bir videosu viral oldu.'],
    text: ['Two million views overnight. Your inbox has four hundred orders and one marriage proposal.', 'Bir gecede iki milyon izlenme. Gelen kutunda dört yüz sipariş ve bir evlilik teklifi var.'],
    options: [
      { id: 'all', label: ['Take every order', 'Bütün siparişleri al'], stats: { health: -4 }, roll: { p: 0.55, win: { usd: 3000, rep: 10, level: 1, result: ['Three months of chaos, a friend roped in to help, every order shipped. {x} is a real business now.', 'Üç ay kaos, yardıma çağrılan bir arkadaş ve gönderilen her sipariş. {x} artık gerçek bir iş.'] }, lose: { usd: 800, rep: -10, result: ['Half the orders went out late. The comments turned. You learned what "too much, too fast" means.', 'Siparişlerin yarısı geç gitti. Yorumlar tersine döndü. "Çok fazla, çok hızlı" ne demek öğrendin.'] } } },
      { id: 'list', label: ['Open a waiting list', 'Bir bekleme listesi aç'], usd: 1200, rep: 6, stats: { happiness: 3 }, result: ['A waiting list made everyone want it more. You shipped slowly and well.', 'Bekleme listesi herkesin daha çok istemesine yol açtı. Yavaş ama özenle gönderdin.'] },
    ],
  }),
  bizEvent({
    id: 'inspector',
    kinds: ['bakery'],
    title: ['A food inspector is at the door.', 'Kapıda bir gıda denetçisi var.'],
    text: ['Clipboard, gloves and a face that has seen things.', 'Elinde not panosu, ellerinde eldiven ve çok şey görmüş bir yüz.'],
    options: [
      { id: 'show', label: ['Show everything, proudly', 'Her şeyi gururla göster'], roll: { p: smartOdds(0.5), win: { rep: 5, result: ['Top marks. The certificate is now taped to the window, slightly crooked, on purpose.', 'Tam not. Belge artık camda, biraz yamuk ve bilerek yamuk.'] }, lose: { usd: -300, rep: -4, result: ['A fridge two degrees too warm and a fine. You bought a thermometer and a better fridge.', 'İki derece fazla ılık bir buzdolabı ve bir ceza. Bir termometre ve daha iyi bir buzdolabı aldın.'] } } },
    ],
  }),
  bizEvent({
    id: 'family_job',
    when: (c) => c.h.relatives(['child', 'sibling']).some((r) => c.h.ageOf(r.person) >= 16 && c.h.ageOf(r.person) <= 30),
    title: ['Someone in the family wants a job at {x}.', 'Aileden biri {x} işinde çalışmak istiyor.'],
    text: ['They are keen, a bit young, and they will not be easy to fire.', 'Hevesli, biraz genç ve kovması hiç kolay olmayacak.'],
    options: [
      { id: 'hire', label: ['Hire them', 'İşe al'], roll: { p: 0.6, win: { rep: 4, stats: { happiness: 4 }, result: ['They turned out to be good, maybe better than you at the customers. Family business, after all.', 'Meğer iyiymiş; müşterilerle belki senden de iyi. Aile işi ne de olsa.'] }, lose: { rep: -3, stats: { happiness: -3 }, result: ['Late every day, sorry every day. Christmas dinner was tense.', 'Her gün geç, her gün özür. Bayram yemeği gergin geçti.'] } } },
      { id: 'no', label: ['Say no, kindly', 'Nazikçe hayır de'], result: ['You said no and helped them find something else. It was the right call, and it still stung.', 'Hayır dedin ve başka bir iş bulmalarına yardım ettin. Doğru karardı ama yine de acıttı.'] },
    ],
  }),
  bizEvent({
    id: 'buyout',
    when: (c) => (peek(c.p)?.level ?? 0) >= 1,
    title: ['Someone wants to buy {x}.', 'Biri {x} işini satın almak istiyor.'],
    text: ['A real offer, in writing, from someone who has clearly done the sums.', 'Hesabını belli ki yapmış birinden, yazılı ve ciddi bir teklif.'],
    options: [
      {
        id: 'sell',
        label: ['Sell', 'Sat'],
        result: ['You signed. Strange, light and a little sad. The new owner kept the sign.', 'İmzaladın. Tuhaf, hafif ve biraz hüzünlü. Yeni sahibi tabelayı değiştirmedi.'],
      },
      { id: 'keep', label: ['Keep it', 'Sende kalsın'], stats: { happiness: 2 }, result: ['You said no. It is yours, and that is worth more than the number on the paper.', 'Hayır dedin. O senin ve bu, kâğıttaki rakamdan daha değerli.'] },
    ],
  }),
  bizEvent({
    id: 'theft',
    kinds: ['stall', 'repair', 'plants'],
    title: ['Someone broke into {x} overnight.', 'Gece {x} işine hırsız girmiş.'],
    text: ['The cash box is gone, and so is a lot of stock.', 'Para kutusu yok, malların da çoğu.'],
    options: [
      { id: 'restock', label: ['Restock and add a lock', 'Malı yenile ve kilit tak'], usd: -600, rep: 2, result: ['Open again by Monday with a new lock and a hand-written sign: "Still here."', 'Pazartesiye yeni bir kilit ve el yazısıyla bir tabelayla yeniden açıktın: "Hâlâ buradayız."'] },
      { id: 'slow', label: ['Rebuild slowly', 'Yavaş yavaş toparla'], rep: -4, stats: { happiness: -2 }, result: ['Half-empty shelves for a season. The regulars brought tea and sympathy.', 'Bir sezon boyunca yarı boş raflar. Müdavimler teselli etmeye geldi.'] },
    ],
  }),
  bizEvent({
    id: 'burnout',
    when: (c) => !!c.p.jobId && !c.p.retired,
    title: ['A job and {x}: you are running on empty.', 'Hem iş hem {x}: tükenmek üzeresin.'],
    text: ['Evenings, weekends, every holiday. Your body has started sending letters.', 'Akşamlar, hafta sonları, her tatil. Vücudun mektup göndermeye başladı.'],
    options: [
      { id: 'rest', label: ['Close for a month and rest', 'Bir ay kapat ve dinlen'], usd: -300, rep: -3, stats: { health: 4, happiness: 4 }, result: ['A month off. You came back slower and happier, and so, somehow, did the business.', 'Bir ay izin. Daha yavaş ve daha mutlu döndün; iş de nasılsa öyle.'] },
      { id: 'push', label: ['Push through', 'Dişini sık'], stats: { health: -5, happiness: -3 }, result: ['You pushed through. The year ended. You do not remember much of it.', 'Dişini sıktın. Yıl bitti. Pek bir şey hatırlamıyorsun.'] },
    ],
  }),
  bizEvent({
    id: 'apprentice',
    once: true,
    ages: [35, 90],
    title: ['A teenager asks to learn the trade from you.', 'Bir genç, işi senden öğrenmek istiyor.'],
    text: ['They have been watching {x} for months from across the street.', 'Aylardır karşı kaldırımdan {x} işini izliyormuş.'],
    options: [
      { id: 'teach', label: ['Take them on', 'Yanına al'], rep: 4, stats: { happiness: 5 }, result: ['They learned fast and asked good questions. One day they will run their own, and they will say your name when they do.', 'Hızlı öğrendi, iyi sorular sordu. Bir gün kendi işini açacak ve açarken senin adını anacak.'] },
      { id: 'no', label: ['You have no time', 'Vaktin yok'], result: ['You said no. They nodded and kept watching from across the street.', 'Hayır dedin. Başını salladı ve karşı kaldırımdan izlemeye devam etti.'] },
    ],
  }),
];

// the buyout's "sell" needs the sale price and closing the business: written out
const BUY = EVENTS.find((e) => e.id === 'base.sb_buyout')!;
BUY.setup = (c) => {
  const b = peek(c.p);
  c.vars.price = b ? Math.round(saleValue(c, b) * 1.2) : 0;
};
BUY.text = (c) => {
  const x = bizName(c);
  return c.t(`A real offer for ${x}, in writing: ${c.h.fmt(Number(c.vars.price))}.`, `${x} için yazılı ve ciddi bir teklif: ${c.h.fmt(Number(c.vars.price))}.`);
};
BUY.choices![0] = {
  ...BUY.choices![0],
  label: (c) => c.t(`Sell for ${c.h.fmt(Number(c.vars.price))}`, `${c.h.fmt(Number(c.vars.price))} karşılığında sat`),
  resolve: (c) => {
    const b = peek(c.p);
    if (b) paySale(c, b, Number(c.vars.price));
    c.h.stat('happiness', 3);
    return c.t('You signed. Strange, light and a little sad. The new owner kept the sign.', 'İmzaladın. Tuhaf, hafif ve biraz hüzünlü. Yeni sahibi tabelayı değiştirmedi.');
  },
};

// ------------------------------------------------------------------ starting, growing, selling

const START: EventDef = {
  id: 'base.sb_start',
  category: 'business',
  scheduled: true,
  title: (c) => c.t('Start a small business', 'Küçük bir iş kur'),
  text: (c) => c.t('Something of your own, on the side. What will it be?', 'Kendine ait, yan bir iş. Ne olsun?'),
  choices: [
    ...SIDE_KINDS.map(
      (k): ChoiceDef => ({
        id: k,
        label: (c) => {
          const d = SIDE[k];
          const name = k === 'stall' && inTr(c) ? 'Pazarda bir tezgâh' : d.tr.charAt(0).toLocaleUpperCase('tr') + d.tr.slice(1);
          return c.t(`${d.en.charAt(0).toUpperCase()}${d.en.slice(1)} (${c.h.fmt(wage(c, d.start))})`, `${name} (${c.h.fmt(wage(c, d.start))})`);
        },
        hidden: k === 'tutor' ? (c) => c.p.stats.smarts < 50 : undefined,
        requires: (c) => c.p.money >= wage(c, SIDE[k].start),
        requiresLabel: 'Not enough money',
        resolve: (c) => {
          c.h.money(-wage(c, SIDE[k].start), 'investment');
          (c.p.ext ??= {}).side = { kind: k, since: c.s.year, level: 0, rep: 40, last: 0, kit: wage(c, SIDE[k].start) } satisfies SideExt;
          c.h.stat('happiness', 5);
          // a second business of the same kind in one life is not "your first order" again (Doruk, 2026-12-10)
          // one rng call either way, as before
          const again = didBefore(c, `sb.start.${k}`);
          markDone(c, `sb.start.${k}`);
          return again ? say(c, `sb.restart.${k}`, [RESTART_LINES[k]]) : say(c, `sb.start.${k}`, START_LINES[k]);
        },
      }),
    ),
    { id: 'no', label: (c) => c.t('Not yet', 'Şimdilik değil'), resolve: (c) => c.t('Not yet. You wrote the idea down and kept it in your wallet.', 'Şimdilik değil. Fikri bir kâğıda yazıp cüzdanına koydun.') },
  ],
};

const START_LINES: Record<SideKind, Pair[]> = {
  stall: [['A folding table, a striped awning and a cash box. You sold four things on the first morning and felt like a tycoon.', 'Katlanır bir masa, çizgili bir tente ve bir para kutusu. İlk sabah dört şey sattın ve kendini iş insanı gibi hissettin.']],
  crafts: [['You photographed your first ten pieces on the kitchen table. Two sold before dinner.', 'İlk on parçanı mutfak masasında fotoğrafladın. İkisi akşam yemeğinden önce satıldı.']],
  tutor: [['A notice in the corner shop window, and the next day your first student and their very hopeful parent.', 'Bakkalın camına bir ilan; ertesi gün de ilk öğrencin ve çok umutlu velisi.']],
  bakery: [['The first order was for a birthday. You stayed up till two decorating it. They cried when they saw it.', 'İlk sipariş bir doğum günü içindi. Süslemek için gece ikiye kadar uyumadın. Görünce ağladılar.']],
  repair: [['A workbench in the garage, a box of tools and a sign: "If it is broken, bring it." They brought everything.', 'Garajda bir tezgâh, bir kutu alet ve bir tabela: "Bozuksa getir." Her şeyi getirdiler.']],
  plants: [['A hundred seedlings in yoghurt pots along every windowsill. Your home is a jungle, and it is open for business.', 'Bütün pencere önlerinde yoğurt kaplarında yüz fide. Evin bir orman ve artık müşteri kabul ediyor.']],
};

/** Opening the same kind of business again later in the same life. */
const RESTART_LINES: Record<SideKind, Pair> = {
  stall: ['The folding table came out of the cellar, still sticky in one corner. By noon the regulars had found you again.', 'Katlanır masa bodrumdan çıktı; bir köşesi hâlâ yapış yapış. Öğlene kadar eski müdavimler seni yeniden buldu.'],
  crafts: ['You cleared the kitchen table again and laid out a new batch. Your hands were slower, and the pieces were better.', 'Mutfak masasını yine boşalttın ve yeni bir parti dizdin. Ellerin biraz yavaşlamıştı; parçalar daha güzeldi.'],
  tutor: ['You put the old notice back in the shop window. A parent called within the hour: their older child had been your student.', 'Eski ilanı yine bakkalın camına astın. Bir saat içinde bir veli aradı: büyük çocuğu bir zamanlar senin öğrencinmiş.'],
  bakery: ['You fired up the oven again. The smell went down the street before the sign did, and the orders followed.', 'Fırını yeniden yaktın. Koku tabeladan önce sokağa yayıldı, siparişler de arkasından geldi.'],
  repair: ['You dusted off the workbench and hung the sign back up. The first thing someone brought was the radio you had fixed years ago.', 'Tezgâhın tozunu aldın ve tabelayı yeniden astın. Biri hemen yıllar önce tamir ettiğin radyoyu getirdi.'],
  plants: ['The windowsills filled up again, pot by pot. The old customers came back with their own cuttings to swap.', 'Pencere önleri saksı saksı yeniden doldu. Eski müşteriler takas için kendi çeliklerini getirdi.'],
};

const CLOSE_SELL: Pair[] = [
  ['You handed over the keys and a notebook of everything you know. It felt like sending a child to school.', 'Anahtarları ve bildiğin her şeyin yazılı olduğu bir defteri teslim ettin. Çocuğu okula gönderir gibiydi.'],
  ['The new owner asked a hundred questions and wrote down every answer. You left feeling it was in good hands.', 'Yeni sahibi yüz soru sordu ve her cevabı not etti. Emin ellerde olduğunu hissederek ayrıldın.'],
  ['You shook hands on the sale and walked around the block twice before you could go home.', 'Satış için el sıkıştınız ve eve gidebilmek için mahalleyi iki kere dolaştın.'],
  ['A young couple bought it with all their savings and enormous hope. You gave them your best customers\' names for free.', 'Genç bir çift bütün birikimleri ve kocaman bir umutla satın aldı. En iyi müşterilerinin isimlerini onlara bedavaya verdin.'],
  ['You sold it to a regular customer who had always said they would love to run it. Now they do.', 'Hep işletmeyi çok isteyeceğini söyleyen müdavim bir müşterine sattın. Artık o işletiyor.'],
  ['The money was good and the goodbye was hard. You kept one thing from the shelf as a souvenir.', 'Para iyiydi, veda zordu. Raftan bir şeyi hatıra olarak sakladın.'],
];
const CLOSE_SHUT: Pair[] = [
  ['You closed up for the last time and took the sign home. It is in the hall now.', 'Son kez kapattın ve tabelayı eve götürdün. Şimdi koridorda duruyor.'],
  ['You put a thank-you note in the window and turned the key for the last time.', 'Cama bir teşekkür notu astın ve anahtarı son kez çevirdin.'],
  ['You gave the last of the stock away to neighbours. It felt better than selling it.', 'Kalan malları komşulara dağıttın. Satmaktan daha iyi hissettirdi.'],
  ['You closed it quietly, on a Tuesday. A few regulars noticed and sent kind messages.', 'Bir salı günü sessizce kapattın. Birkaç müdavim fark etti ve güzel mesajlar yolladı.'],
  ['You kept the order book, every page of it. Someday you will read it and smile.', 'Sipariş defterini, her sayfasıyla sakladın. Bir gün okuyup gülümseyeceksin.'],
];
const CLOSE_KEEP: Pair[] = [
  ['Not today. You opened up as usual.', 'Bugün değil. Her zamanki gibi açtın.'],
  ['You thought about it over coffee and then put the sign out anyway.', 'Kahve içerken düşündün, sonra yine de tabelayı dışarı çıkardın.'],
  ['A regular came in while you were deciding. You decided.', 'Sen karar verirken bir müdavim içeri girdi. Kararını verdin.'],
  ['One more season, you said. You have said that before. You meant it then, too.', 'Bir sezon daha, dedin. Bunu daha önce de demiştin. O zaman da ciddiydin.'],
  ['You looked at the books, looked at the shop and kept going. Some things are not about numbers.', 'Defterlere baktın, dükkâna baktın ve devam ettin. Bazı şeyler rakamlarla ilgili değil.'],
];

/** Scaling back one size: the top step's kit sold second-hand, the lease of the bigger place paid off. */
export function scaleBack(c: Ctx, b: SideExt): { resale: number; lease: number; net: number } {
  if (b.level < 1) return { resale: 0, lease: 0, net: 0 };
  const L = Math.min(3, b.level);
  const steps = SHOP.grow.slice(0, L).reduce((x, y) => x + y, 0);
  const part = kitOf(c, b) * (SHOP.grow[L - 1] / steps);
  const resale = Math.round(part * SHOP.resale);
  const lease = Math.round(SHOP.lease * (SHOP.fixed[L] - SHOP.fixed[L - 1]) * colOf(c) * kindScale(b.kind));
  return { resale, lease, net: resale - lease };
}
function payScaleBack(c: Ctx, b: SideExt): ReturnType<typeof scaleBack> {
  const x = scaleBack(c, b);
  const steps = SHOP.grow.slice(0, Math.min(3, b.level)).reduce((p, q) => p + q, 0);
  b.kit = Math.round(kitOf(c, b) * (1 - SHOP.grow[Math.min(3, b.level) - 1] / steps));
  b.level = Math.max(0, b.level - 1);
  if (x.resale) c.h.money(x.resale, 'assetSale');
  if (x.lease) c.h.money(-x.lease, 'business');
  return x;
}

/** "+₺12.000" / "−₺12.000" for a sum that can go either way. */
const signed = (c: Ctx, n: number) => `${n < 0 ? '−' : '+'}${c.h.fmt(Math.abs(n))}`;
const closeLabel = (c: Ctx) => {
  const b = peek(c.p);
  if (!b) return c.t('Close it for good', 'Tamamen kapat');
  const x = closeOut(c, b);
  return c.t(`Close it for good (kit sold, lease and loan paid: ${signed(c, x.net)})`, `Tamamen kapat (demirbaş satılır, kira ve kredi kapanır: ${signed(c, x.net)})`);
};
const closeText = (c: Ctx, x: ReturnType<typeof closeOut>) =>
  c.t(
    ` The kit sold second-hand for ${c.h.fmt(x.resale)}${x.lease ? `, the rest of the lease cost ${c.h.fmt(x.lease)}` : ''}${x.loan ? `, the equipment loan took ${c.h.fmt(x.loan)}` : ''}.`,
    ` Demirbaş ikinci ele ${c.h.fmt(x.resale)} etti${x.lease ? `, kalan kira ${c.h.fmt(x.lease)} tuttu` : ''}${x.loan ? `, ekipman kredisine ${c.h.fmt(x.loan)} gitti` : ''}.`,
  );
const saleLabel = (c: Ctx, price: number) => {
  const loan = Math.round(peek(c.p)?.loan?.left ?? 0);
  return loan
    ? c.t(`Sell it (${c.h.fmt(price)}, ${c.h.fmt(loan)} of it pays off the loan)`, `Sat (${c.h.fmt(price)}; ${c.h.fmt(loan)} krediyi kapatır)`)
    : c.t(`Sell it (${c.h.fmt(price)})`, `Sat (${c.h.fmt(price)})`);
};
const smallerChoice: ChoiceDef = {
  id: 'smaller',
  label: (c) => {
    const b = peek(c.p);
    const x = b ? scaleBack(c, b) : { net: 0 };
    return c.t(`Scale back one size (${signed(c, x.net)})`, `Bir boy küçül (${signed(c, x.net)})`);
  },
  hidden: (c) => (peek(c.p)?.level ?? 0) < 1,
  resolve: (c) => {
    const b = peek(c.p)!;
    const x = payScaleBack(c, b);
    const name = bizName(c);
    return c.t(
      `You gave up the bigger place and went back to ${name}. The fittings sold for ${c.h.fmt(x.resale)}; the landlord kept ${c.h.fmt(x.lease)} for the lease.`,
      `Büyük yeri bırakıp ${name} boyutuna döndün. Demirbaş ${c.h.fmt(x.resale)} etti; ev sahibi kira sözleşmesi için ${c.h.fmt(x.lease)} aldı.`,
    );
  },
};

const CLOSE: EventDef = {
  id: 'base.sb_close',
  category: 'business',
  scheduled: true,
  setup: (c) => {
    const b = peek(c.p);
    c.vars.price = b ? saleValue(c, b) : 0;
  },
  title: (c) => c.t(`What to do with ${bizName(c)}?`, `${bizName(c).charAt(0).toLocaleUpperCase('tr')}${bizName(c).slice(1)} ne olacak?`),
  text: (c) =>
    c.t(
      `Every business ends one way or another. Buyers pay for the years behind a name, and a sale means no new business for ${RESTART_YEARS} years. Closing sells the kit second-hand and still pays the lease.`,
      `Her iş bir şekilde biter. Alıcılar bir ismin arkasındaki yıllara para öder; satarsan ${RESTART_YEARS} yıl yeni iş kuramazsın. Kapatırsan demirbaş ikinci ele gider, kira sözleşmesi yine ödenir.`,
    ),
  choices: [
    {
      id: 'sell',
      label: (c) => saleLabel(c, Number(c.vars.price)),
      resolve: (c) => {
        const b = peek(c.p);
        if (b) paySale(c, b, Number(c.vars.price));
        return rotate(c, 'sb.close.sell', CLOSE_SELL, c.s.year);
      },
    },
    {
      id: 'close',
      label: closeLabel,
      resolve: (c) => {
        const b = peek(c.p);
        const x = b ? payCloseOut(c, b) : undefined;
        c.h.stat('happiness', -1);
        return rotate(c, 'sb.close.shut', CLOSE_SHUT, c.s.year) + (x ? closeText(c, x) : '');
      },
    },
    smallerChoice,
    { id: 'keep', label: (c) => c.t('Keep going', 'Devam et'), resolve: (c) => rotate(c, 'sb.close.keep', CLOSE_KEEP, c.s.year) },
  ],
};

/** Years between two "losing money" questions. */
export const LOSING_EVERY = 3;
/**
 * The yearly check (base pack lateSchedule, before this year's books): last year's books closed with a loss and the
 * question has not come in LOSING_EVERY years. No RNG.
 */
export function sideLosingDue(c: Ctx): string | null {
  const b = peek(c.p);
  if (!b || !out(c) || b.last >= 0 || (b.books?.y ?? 0) < c.s.year - 1) return null;
  const last = c.p.eventLastAge['base.sb_losing'];
  return last === undefined || c.age - last >= LOSING_EVERY ? 'base.sb_losing' : null;
}

/**
 * Economy V2: a business that lost money last year asks what to do (no forced closure; keeping a losing shop open is
 * the player's call, and the losses keep coming out of the family's money).
 */
const LOSING: EventDef = {
  id: 'base.sb_losing',
  category: 'business',
  scheduled: true,
  // asked before the year's books (lateSchedule) and opened after them: only when this year lost money too, so one bad
  // year alone does not ask, and a year that turned round does not ask about a loss that is no longer there
  when: (c) => (peek(c.p)?.last ?? 0) < 0,
  setup: (c) => {
    const b = peek(c.p);
    c.vars.price = b ? saleValue(c, b) : 0;
  },
  title: (c) => c.t(`${bizName(c).charAt(0).toUpperCase()}${bizName(c).slice(1)} is losing money.`, `${bizName(c).charAt(0).toLocaleUpperCase('tr')}${bizName(c).slice(1)} zarar ediyor.`),
  text: (c) => {
    const b = peek(c.p)!;
    const k = b.books;
    const loss = c.h.fmt(Math.abs(b.last));
    if (!k) return c.t(`Last year it lost ${loss}.`, `Geçen yıl ${loss} zarar etti.`);
    return c.t(
      `Last year: sales ${c.h.fmt(k.sales)}, stock ${c.h.fmt(k.stock)}, rent, wages and bills ${c.h.fmt(k.fixed + k.cover)}${k.interest ? `, loan interest ${c.h.fmt(k.interest)}` : ''}. A loss of ${loss}, paid from the family's money.`,
      `Geçen yıl: satış ${c.h.fmt(k.sales)}, mal ${c.h.fmt(k.stock)}, kira, maaş ve faturalar ${c.h.fmt(k.fixed + k.cover)}${k.interest ? `, kredi faizi ${c.h.fmt(k.interest)}` : ''}. ${loss} zarar, aile parasından ödendi.`,
    );
  },
  choices: [
    {
      id: 'keep',
      label: (c) => c.t('Hold on: next year will be better', 'Dayan: seneye düzelir'),
      resolve: (c) => {
        c.h.stat('happiness', -2);
        return c.t('You kept the doors open and cut the lights in the back room. The rent did not care.', 'Kapıyı açık tuttun, arka odanın ışığını kapattın. Kira bunu umursamadı.');
      },
    },
    { ...smallerChoice },
    {
      id: 'sell',
      label: (c) => saleLabel(c, Number(c.vars.price)),
      resolve: (c) => {
        const b = peek(c.p);
        if (b) paySale(c, b, Number(c.vars.price));
        c.h.stat('happiness', -2);
        return c.t('A buyer paid for the fittings and not much for the name. You handed over the keys and felt lighter.', 'Alıcı demirbaşa para verdi, isme pek vermedi. Anahtarları teslim ettin ve hafifledin.');
      },
    },
    {
      id: 'close',
      label: closeLabel,
      resolve: (c) => {
        const b = peek(c.p);
        const x = b ? payCloseOut(c, b) : undefined;
        c.h.stat('happiness', -4);
        return c.t('You closed it. The sign came down on a grey morning.', 'Kapattın. Tabela gri bir sabah indi.') + (x ? closeText(c, x) : '');
      },
    },
  ],
};

// ------------------------------------------------------------------ activities

const PUSH: Pair[] = [
  ['A whole weekend on {x}: new stock, a fresh coat of paint, a sign that people can actually read.', 'Koca bir hafta sonu {x} için: yeni mal, taze bir kat boya ve sonunda okunabilen bir tabela.'],
  ['You stayed late every night this week. The numbers noticed. So did your back.', 'Bu hafta her gece geç saate kadar kaldın. Rakamlar fark etti. Belin de.'],
  ['You handed out flyers in the rain and gave away samples until your arm hurt. Worth it.', 'Yağmurda el ilanı dağıttın ve kolun ağrıyana kadar numune verdin. Değdi.'],
  ['You asked every happy customer for a review. Twelve said yes. Three actually wrote one, and one of them was a poem.', 'Memnun kalan her müşteriden yorum istedin. On ikisi tamam dedi. Üçü gerçekten yazdı; biri şiirdi.'],
  ['You rearranged everything so the best things are seen first. Sales went up, and you could not stop rearranging.', 'En iyi şeyler önce görünsün diye her şeyi yeniden düzenledin. Satışlar arttı; sen de düzenlemeyi bırakamadın.'],
  ['You did a deal with the shop next door: they send you customers, you send them customers. Everybody wins.', 'Yan dükkânla anlaştınız: onlar sana müşteri yollayacak, sen onlara. Herkes kazanıyor.'],
  ['You opened on Sundays for a month. Tired, yes. But the regulars started to bring their friends.', 'Bir ay boyunca pazar günleri de açtın. Yorgundun, evet. Ama müdavimler arkadaşlarını getirmeye başladı.'],
  ['You took a hundred photos of {x} and posted the best ten. Someone you went to school with shared them all.', '{x} için yüz fotoğraf çekip en iyi onunu paylaştın. Okuldan bir tanıdık hepsini paylaştı.'],
  ['A stall at the weekend fair: long hours, cold tea and forty new people who now know your name.', 'Hafta sonu panayırında bir tezgâh: uzun saatler, soğuk çay ve artık adını bilen kırk yeni insan.'],
];
const LEMONADE: Pair[] = [
  ['A lemonade stand on the corner: you made a small fortune in coins and drank half the stock.', 'Köşede bir limonata tezgâhı: bozuk para olarak küçük bir servet kazandın, malın yarısını da kendin içtin.'],
  ['You sold lemonade all afternoon. A neighbour paid double "for the business plan".', 'Bütün öğleden sonra limonata sattın. Bir komşu "iş planı için" iki katını ödedi.'],
  ['It rained. You sold three cups, all to your own family, at a discount.', 'Yağmur yağdı. Üç bardak sattın, hepsini indirimle kendi ailene.'],
  // the price choice and the rival are decisions of the second and third summer now (progress-beats.ts)
  ['You painted the sign yourself. "LEMONADE" had two Ms, and people stopped to point it out, and then they bought a cup.', 'Tabelayı kendin boyadın. "LİMONATA"da bir harf eksikti; insanlar bunu söylemek için durdu, sonra da bir bardak aldı.'],
  ['Your first customer was the postman. He drank it in one go and told you to charge more.', 'İlk müşterin postacıydı. Bir dikişte içti ve daha pahalıya satmanı söyledi.'],
];

export const sideActivities: ActivityDef[] = [
  {
    id: 'sb_lemonade',
    label: (c) => (inTr(c) ? c.t('Sell lemonade on the street', 'Sokakta limonata sat') : c.t('Run a lemonade stand', 'Limonata tezgâhı aç')),
    // "your first business" only the first time (friend playtest, 2026-12-10)
    description: (c) => (hadLemonade(c) ? c.t('A few coins for the summer', 'Yaz harçlığı') : c.t('Your first business', 'İlk işin')),
    group: 'Business',
    minAge: 7,
    maxAge: 13,
    jailOk: false,
    available: (c) => lemonadeSummers(c.p) < LEMONADE_SUMMERS,
    hideWhenUnavailable: true,
    run: (c) => {
      const summer = ((c.p.ext ??= {}).lemonade = lemonadeSummers(c.p) + 1);
      // the second and third summers ask something new (progress-beats.ts); the first is a plain line
      const next = lemonadeBeat(c, summer);
      if (next) return { event: next };
      c.h.money(wage(c, c.rng.int(3, 20)), 'lemonade');
      c.h.stat('happiness', 3);
      c.h.stat('smarts', 1);
      return say(c, 'sb_lemonade', LEMONADE);
    },
  },
  {
    id: 'sb_start',
    label: (c) => c.t('Start a small business', 'Küçük bir iş kur'),
    description: (c) => c.t('A stall, a shop online, lessons, baking...', 'Tezgâh, internet dükkânı, ders, ev yemekleri...'),
    group: 'Business',
    minAge: 16,
    maxAge: 80,
    jailOk: false,
    available: (c) => !hasBiz(c) && canRestart(c) && c.p.money >= wage(c, 300),
    // playtest round 3 (Y7): say why, instead of "Not right now"
    lockReason: (c) => (hasBiz(c) ? c.t('You already run one', 'Zaten bir işin var') : !canRestart(c) ? inYears(c, RESTART_YEARS - (c.s.year - (c.p.ext?.sideSold as number))) : c.t('Not enough money', 'Para yetmiyor')),
    run: () => ({ event: 'base.sb_start' }),
  },
  {
    id: 'sb_push',
    label: (c) => c.t('Put extra hours into your business', 'İşine fazladan mesai ver'),
    description: (c) => c.t('More profit, less sleep', 'Daha çok kâr, daha az uyku'),
    group: 'Business',
    minAge: 16,
    jailOk: false,
    available: (c) => hasBiz(c) && peek(c.p)!.pushed !== c.s.year,
    run: (c) => {
      const b = peek(c.p)!;
      b.pushed = c.s.year;
      b.rep = clampRep(b.rep + 3);
      c.h.stat('health', -1);
      c.h.stat('happiness', 1);
      const [en, tr] = pickFrom(c, 'sb_push', PUSH);
      const x = bizName(c);
      return c.t(en, tr).replace(/^\{x\}/, x.charAt(0).toLocaleUpperCase(c.lang === 'tr' ? 'tr' : 'en') + x.slice(1)).replace(/\{x\}/g, x);
    },
  },
  {
    id: 'sb_grow',
    label: (c) => c.t('Grow your business', 'İşini büyüt'),
    description: (c) => {
      const b = peek(c.p);
      if (!b) return c.t('A bigger business', 'Daha büyük bir iş');
      const cost = growCost(c, b);
      const [en, tr] = SIDE[b.kind].levels[Math.min(3, b.level + 1)];
      // Economy V2: a step the savings cannot pay is offered with an equipment loan for most of it
      if (c.p.money < cost && !b.loan)
        return c.t(`Next step: ${en} (${c.h.fmt(cost)}: ${c.h.fmt(growCash(c, b))} down, the rest an equipment loan over ${SHOP.loanYears} years)`, `Sonraki adım: ${tr} (${c.h.fmt(cost)}: ${c.h.fmt(growCash(c, b))} peşin, kalanı ${SHOP.loanYears} yıllık ekipman kredisi)`);
      return c.t(`Next step: ${en} (${c.h.fmt(cost)})`, `Sonraki adım: ${tr} (${c.h.fmt(cost)})`);
    },
    group: 'Business',
    minAge: 18,
    jailOk: false,
    available: (c) => {
      const b = peek(c.p);
      return !!b && b.level < 3 && b.rep >= SHOP.growRep[Math.min(2, b.level)] && c.p.money >= Math.min(growCost(c, b), growCash(c, b));
    },
    run: (c) => {
      const b = peek(c.p)!;
      const cost = growCost(c, b);
      let borrowed = 0;
      if (c.p.money >= cost) c.h.money(-cost, 'investment');
      else {
        // the deposit from savings, the rest from the bank (paid back from the business's years, or from the family)
        const down = growCash(c, b);
        borrowed = cost - down;
        c.h.money(-down, 'investment');
        b.loan = { left: borrowed, pay: instalment(borrowed) };
      }
      const loanNote = borrowed ? c.t(` The bank lent ${c.h.fmt(borrowed)}: ${c.h.fmt(b.loan!.pay)} a year for ${SHOP.loanYears} years.`, ` Banka ${c.h.fmt(borrowed)} kredi verdi: ${SHOP.loanYears} yıl boyunca yılda ${c.h.fmt(b.loan!.pay)}.`) : '';
      if (c.rng.chance(Math.min(0.9, 0.55 + b.rep / 250))) {
        b.level++;
        b.kit = kitOf(c, b) + cost;
        c.h.stat('happiness', 5);
        const x = bizName(c);
        return c.t(`It worked: you now run ${x}. Bigger rent, bigger dreams.`, `İşe yaradı: artık ${x} senin. Kira da büyük, hayaller de.`) + loanNote;
      }
      // the fit-out did not pay: it is sold second-hand, the loan stays
      const back = Math.round(cost * SHOP.resale);
      c.h.money(back, 'assetSale');
      b.rep = clampRep(b.rep - 5);
      c.h.stat('happiness', -4);
      return (
        c.t(
          `The bigger place never quite filled up. You moved back to the old size and sold the new fittings for ${c.h.fmt(back)}, a little poorer and a lot wiser.`,
          `Büyük yer bir türlü dolmadı. Eski boyuta döndün ve yeni demirbaşı ${c.h.fmt(back)} karşılığında sattın; biraz daha fakir ama çok daha akıllı.`,
        ) + loanNote
      );
    },
  },
  {
    id: 'sb_close',
    label: (c) => c.t('Sell or close your business', 'İşini sat ya da kapat'),
    description: (c) => c.t('Every business ends one way or another', 'Her iş bir şekilde biter'),
    group: 'Business',
    minAge: 16,
    jailOk: false,
    available: hasBiz,
    run: () => ({ event: 'base.sb_close' }),
  },
];

export const sideEvents: EventDef[] = [START, CLOSE, LOSING, ...EVENTS];
