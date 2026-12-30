import type { ActivityDef, Ctx, EventDef, ChoiceDef, ForSale } from '../types';
import type { Player, StatKey } from '../../engine/types';
import { inYears, wage, earnOrPay } from './util';
import { getCountry } from '../../engine/world';
import { addPerformance, lastJobOf } from '../../engine/context';
import { bookOwnerProfit } from '../../engine/econ-status';
import { didBefore, markDone, pickFrom, rotate, say, type Pair } from './lines';
import { inTr } from './events-flavour';
import { LEMONADE_SUMMERS, hadLemonade, lemonadeSummers } from './lemonade';
import { lemonadeBeat } from './progress-beats';
import { BIZ_KINDS, BIZ_TAX, LEAN, LOYALTY_MAX, LOYALTY_STEP, OVERDUE, SPOTS, TAX_FREE, annuity, capacityIndex, cashYear, demandIndex, twoReasons, yearPnl, type BizKind, type CashYear, type Payout, type Pnl, type PriceLevel, type Reason, type Spot, type Tier, type BizHistoryEntry } from '../../engine/business';
import { OWNER_JOBS, ownsJobBusiness as ownsJobBiz } from '../../engine/income-groups';
import { bandOf } from '../../engine/households';
import { because, locks, when } from '../locks';

// A small business of your own (content plan batch 8, free): a market stall, an online craft shop, tutoring, home
// baking, a repair bench or a plant nursery. One at a time, run beside a job or instead of one. It earns a profit
// every year from its size (level 0–3) and its name around town (reputation 0–100), with one roll for the year's
// luck; it can grow, have a good or a bad year, and be sold. The Boss pack is the full company (staff, investors,
// an IPO); this stays small on purpose. A child can run a lemonade stand. State: p.ext.side.

export type SideKind = 'stall' | 'crafts' | 'tutor' | 'bakery' | 'repair' | 'plants';
/** Every kind of engine/business.ts: the six small businesses and the trade shops (shop-owner.ts). */
export type BizKindId = SideKind | 'butcher' | 'doner' | 'jeweler' | 'salon' | 'cafe' | 'workshop' | 'practice' | 'pharmacy';

export interface SideExt {
  kind: BizKindId;
  since: number;
  level: number;
  rep: number;
  /** Last year's result after interest and tax (local money; negative in a loss year), for the lines and the sale price. */
  last: number;
  /** Extra hours put in this year (one activity a year). */
  pushed?: number;
  /**
   * Economy V2 (2026-12-15): money sunk into the fit-out (start-up and every growth step, local money). Older saves
   * have none and are read as what the old prices would have cost (kitOf).
   */
  kit?: number;
  /** A business loan (equipment, working capital): what is still owed, the yearly instalment, the rate (0.08 if none). */
  loan?: { left: number; pay: number; rate?: number };
  /** Round 1's books (older saves); round 2 keeps `year`. */
  books?: SideBooks;
  /**
   * The local market around the business (1 = as when it opened): footfall, a mall that opened, a street that came up.
   * Drifts a little every year and slowly back. Older saves have none and start at 1.
   */
  market?: number;
  // ---- round 2 (Doruk 2026-12-15 "esnaflık"): the business's own till. All optional; older saves start with an
  // empty till and no debts, and fill the reserve from the first good year (no money is created for them).
  /** The till (local money). */
  cash?: number;
  /** Bills the till could not pay last year: due at the next books (the financing gap). */
  payables?: number;
  /** Bills past their due date: a recorded debt, a penalty rate, suppliers deliver less. */
  overdue?: number;
  /** The first year bills were overdue. */
  overdueY?: number;
  /** The year whose books a deferral covers (one deferral per gap). */
  deferY?: number;
  /** Money put in after the books (a loan, savings, family help, a partner): a receipt of the next books. */
  inflow?: { loan?: number; capital?: number; family?: number; partner?: number };
  spot?: Spot;
  price?: PriceLevel;
  /** Staff cut to the bone: cheaper, and less capacity. */
  lean?: boolean;
  payout?: Payout;
  /** The owner's yearly wage (paid only when the till can). */
  wage?: number;
  /** The owner family's share (1 = all of it) and the partner who holds the rest. */
  share?: number;
  partner?: { name: string; put: number; works?: boolean };
  /**
   * A relative's loan to the business (saves before V2.1: one loan only; a second family's loan overwrote it). Kept
   * readable: famLoansOf reads it as the first entry of famLoans, and migrateFamLoans moves it there before any change.
   */
  famLoan?: FamLoan;
  /** V2.1 (2026-12-17, P0-2): every relative's loan to the business, one entry per lending household, oldest first. */
  famLoans?: FamLoan[];
  /** The career job this shop belongs to (shop-owner.ts); the owner draws no salary from that job. */
  job?: string;
  /** Size against the kind's data (a dentist's practice, a simit bakery). */
  scale?: number;
  /** The result of the year before `last` (two losing years in a row ask what to do). */
  prevLast?: number;
  /** Paid into the household by the last books (wage + payout), and the year. */
  paid?: number;
  paidY?: number;
  /** The last books, for the year-end card. */
  year?: BizYear;
  /** The home was pledged for a business loan (only by the player's explicit choice). */
  pledged?: boolean;
  /**
   * A new owner took over (estate.ts): the points of name the regulars take away with the first year's books. Older saves
   * have none (their drop was taken at the hand-over).
   */
  newBoss?: number;
}

/** A relative's loan to the business: the lending household, what is still owed and the yearly instalment (local money). */
export interface FamLoan {
  hhId: string;
  name: string;
  left: number;
  pay: number;
}

/** One year of round 2's books: profit and loss, cash, the two reasons, and where the till stands. */
export interface BizYear {
  y: number;
  pnl: Pnl;
  cash: CashYear;
  reasons: Reason[];
  state: 'ok' | 'gap' | 'overdue';
  /** What this year's setback cost (setbackShare; the smallest side business only). */
  setback?: number;
  /** The part of the year's interest that is the penalty on overdue bills (S2-10; older cards lack it). */
  late?: number;
  /** The family a loan instalment was paid back to this year (its name: the loan is gone once it is paid off). */
  fam?: string;
  /** V2.1: every family paid back this year: its name, the amount and what is still owed to it after the payment. */
  fams?: { name: string; amt: number; left: number }[];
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
  tax?: number;
}

interface KindDef {
  en: string;
  tr: string;
  /** Start-up cost (US dollars) and the old reference profit (round 1; only the event money still reads it). */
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
const isSmall = (k: string): k is SideKind => k in SIDE;

const peek = (p: Player) => p.ext?.side as SideExt | undefined;
export const sideBiz = peek;
const hasBiz = (c: Ctx) => !!peek(c.p);
const needBiz = when((c) => !hasBiz(c), 'Start your own business first', 'Önce kendi işini kur');
/** Runs a business or can still start one (sb_start's last age): later the rows about it are about nothing. */
const canHaveBiz = (c: Ctx) => hasBiz(c) || c.age <= START_MAX_AGE;
const START_MAX_AGE = 80;
const out = (c: Ctx) => c.p.jailYears === 0;
/** The business's name at its size: a small business by its kind, a trade shop by its trade (lower case). */
export function bizNameOf(lang: 'en' | 'tr' | string, b: Pick<SideExt, 'kind' | 'level' | 'job'>): string {
  const tr = lang === 'tr';
  const own = b.job ? OWNER_JOBS[b.job] : undefined;
  if (own) {
    const big = b.level >= 3;
    const [en, t] = own.place;
    return tr ? (big ? `büyük ${t}` : t) : big ? `your big ${en}` : `your ${en}`;
  }
  if (isSmall(b.kind)) {
    const [en, t] = SIDE[b.kind].levels[Math.max(0, Math.min(3, b.level))];
    return tr ? t : en;
  }
  return tr ? 'işin' : 'your business';
}
/**
 * The kind of place, for the owner's status line on the Life screen ("Own business · atelier", "Kendi işi · terzihane"):
 * the trade's place, or the small business at its size, without an article. No RNG.
 */
export function bizPlace(b: Pick<SideExt, 'kind' | 'level' | 'job'>, lang: 'en' | 'tr' | string): string {
  const own = b.job ? OWNER_JOBS[b.job] : undefined;
  const tr = lang === 'tr';
  if (own) return tr ? own.place[1] : own.place[0];
  if (isSmall(b.kind)) {
    const [en, t] = SIDE[b.kind].levels[Math.max(0, Math.min(3, b.level))];
    return tr ? t : en.replace(/^(a|an|the) /, '');
  }
  return tr ? 'işletme' : 'business';
}
const bizName = (c: Ctx) => {
  const b = peek(c.p);
  return b ? bizNameOf(c.lang, b) : c.t('your business', 'işin');
};
const clampRep = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

/**
 * Economy V2 (2026-12-15). Round 1 gave every business books (customers, capacity, stock, fixed bills, a manager for an
 * absent owner, loan interest) and took the losses out of the family's money. Round 2 (Doruk, "esnaflık, değişken gelir
 * ve işletme riski") moves the arithmetic to engine/business.ts, with a cost structure of its own for every kind (the
 * tutor pays no rent; home baking turned into a real bakery changes rent, capacity and staff together), and gives the
 * business its own till: the household gets only what the till really pays out (a wage it can afford, a payout by the
 * policy), a loss eats the reserve, and a hole in the till is a financing gap with a due date and choices
 * (shop-owner.ts), never a silent withdrawal from the family account. Every amount is in years of the country's cost of
 * living. One rng draw a year, as before.
 */
export const SHOP = {
  /** The owner's hours: full time, beside a full-time job, beside a part-time job, retired, at university; extra hours. */
  hours: { full: 1, job: 0.35, partTime: 0.7, retired: 0.6, student: 0.5, push: 0.15 },
  /**
   * The name a growth step needs (from 0 to 1, 1 to 2, 2 to 3): the shop the whole town uses is a well-known one.
   * Round 2: 75 → 65 for the last step; with the name pulled back to 50 every year, 75 was out of reach for a shop that
   * did everything right (the paired test: no bakery grew in 10 years).
   */
  growRep: [35, 50, 65],
  /** An equipment loan pays this share of a growth step, at this rate, over this many years. */
  loanShare: 0.7,
  loanRate: 0.08,
  loanYears: 5,
  /** Closing: the kit sells second-hand for this share of what it cost (a forced sale: FIRE_SALE); the lease still runs this share of a year. */
  resale: 0.35,
  lease: 0.5,
  /** The name drifts toward this each year; an owner who is there full time pulls it up, one with a job lets it slip. */
  repHome: 50,
  repPull: 0.12,
  presence: 1.5,
  /** Event money (a big order, a fine) grows with the size of the business. */
  eventScale: [1, 1.6, 2.5, 4],
} as const;
/** V2.1 (task 4.4): what a full-time job and a business of each size beside it cost in mood a year (evenings, weekends, family time). */
export const TWO_JOBS = { happiness: [1, 1, 2, 2] } as const;
/** The kit's price in a forced liquidation. */
export const FIRE_SALE = 0.25;

const colOf = (c: Ctx) => getCountry(c.p.countryId).costOfLiving;
export const bizKindOf = (b: Pick<SideExt, 'kind'>): BizKind => BIZ_KINDS[b.kind] ?? BIZ_KINDS.stall;
export const tierOf = (b: Pick<SideExt, 'kind' | 'level'>): Tier => bizKindOf(b).tiers[Math.max(0, Math.min(3, b.level))];
/** The local money of one year of cost of living at this shop's scale. */
const unitOf = (c: Ctx, b: SideExt) => colOf(c) * (b.scale ?? 1);

/** Whether the player owns the business of their own job (engine/income-groups.ts). */
export const ownsJobBusiness = (p: Player) => ownsJobBiz(p);

/**
 * Businesses whose work needs the trade's licence (a doctor's or lawyer's practice, a pharmacy). Denge-2 (2026-12-15):
 * an owner without it (an heir who is not a doctor, a doctor who changed jobs) can keep the books and hire, but cannot
 * see the patients: their own hours count at most as a manager's evenings (SHOP.hours.job), so the practice sells less
 * and pays a cover for the rest. Before, a jobless heir of 18 ran a medical practice full time for sixty years.
 */
export const LICENSED_KINDS: ReadonlySet<string> = new Set(['practice', 'pharmacy']);
/** Whether the owner may practise in this business: it needs no licence, or they hold (or retired from) its job. */
export function licensedOwner(p: Player, b: Pick<SideExt, 'kind' | 'job'>): boolean {
  if (!LICENSED_KINDS.has(b.kind) || !b.job) return true;
  if (p.jobId === b.job) return true;
  return !!p.retired && lastJobOf(p)?.id === b.job;
}

/** The owner's hours this year (1 = full time). */
export function ownerHours(c: Ctx, b: Pick<SideExt, 'pushed'> & Partial<Pick<SideExt, 'kind' | 'job'>>): number {
  const p = c.p;
  const H = SHOP.hours;
  let h: number = ownsJobBusiness(p) ? H.full : p.retired ? (c.age >= 75 ? H.job : H.retired) : p.jobId ? (c.h.job()?.partTime ? H.partTime : H.job) : p.school === 'university' ? H.student : H.full;
  if (b.kind && !licensedOwner(p, { kind: b.kind, job: b.job })) h = Math.min(h, H.job);
  if (b.pushed === c.s.year) h += H.push;
  return h;
}

/**
 * The name extra hours win (sb_push). Denge-2 (2026-12-15): before, +3 every year whatever the name, so an owner who
 * pushed every year settled at a name of 88–97 (the drift back to 50 is 12% of the gap a year): the customers then
 * outnumbered what the shop could serve by 40–60%, a slump only shortened the queue, and the small-business route lost
 * money in 0.8% of its years (mechanic 7.7%). Extra hours still add the hours (capacity) every year, but the name they
 * win shrinks as it grows: +3 up to a name of 50, nothing from PUSH_REP_TOP. A name above that comes from the events.
 */
export const PUSH_REP_TOP = 75;
export const pushRep = (rep: number) => Math.round(3 * Math.max(0, Math.min(1, (PUSH_REP_TOP - rep) / (PUSH_REP_TOP - 50))) * 10) / 10;

/** A full-time owner: a business and no job, school or retirement, or the owner of their own trade's shop. */
export const fullTimeOwner = (p: Player) => (!!peek(p) && !p.jobId && !p.retired && !p.school) || ownsJobBusiness(p);

/** What the fit-out cost so far (older saves: what the old prices would have cost). */
export function kitOf(c: Ctx, b: SideExt): number {
  if (typeof b.kit === 'number') return b.kit;
  const start = isSmall(b.kind) ? SIDE[b.kind].start : 600;
  let kit = start;
  for (let l = 0; l < b.level; l++) kit += Math.max(600, start) * 3 * (l + 1);
  return wage(c, kit);
}

/** The demand and the capacity of this year at this luck and these hours (volume indices). No RNG. */
export function bizIndices(c: Ctx, b: SideExt, luck: number, hours = ownerHours(c, b)): { demand: number; capacity: number } {
  const kind = bizKindOf(b);
  const demand = demandIndex(kind, { rep: b.rep, market: b.market ?? 1, luck, spot: b.spot, price: b.price, years: c.s.year - b.since });
  const capacity = capacityIndex(tierOf(b), { hours, lean: b.lean, overdue: (b.overdue ?? 0) > 0, partnerHours: b.partner?.works ? 0.35 : 0 });
  return { demand, capacity };
}
/** The year's interest: the loan's and the penalty on overdue bills. */
export const interestOf = (b: SideExt) => Math.round((b.loan ? b.loan.left * (b.loan.rate ?? SHOP.loanRate) : 0) + (b.overdue ?? 0) * OVERDUE.rate);

/**
 * Playtest round 7 (S1-01, Doruk): the smallest size of the six side businesses had no risk at all. It has no rent and no
 * staff, and beside a job the owner's hours cap the sales, so a slump only shortened the queue: 0 loss years in 6 × 60 × 15,
 * the same profit to the lira every year. Now a slump year (the year's own luck, LUCK.slump: about one year in eight, no
 * new draw) brings a setback with a name (SETBACKS): it costs `base` to `base + deep` of the year's operating profit, so
 * about one year in twenty ends in a loss. Extra hours before the books (sb_push) halve the odds. Bigger sizes, trade
 * shops and practices already carry their risk in rent and staff and are left alone.
 */
export const SETBACK = { base: 0.7, deep: 0.7, worst: 0.5, mild: 0.65 } as const;
/** The share of the year's operating profit a setback takes at this luck (0 = no setback). No RNG. */
export function setbackShare(b: Pick<SideExt, 'kind' | 'level' | 'job'>, luck: number, tended: boolean): number {
  if (!isSmall(b.kind) || b.job || b.level > 0 || luck <= 0 || luck >= SETBACK.mild) return 0;
  const depth = Math.min(1, (SETBACK.mild - luck) / (SETBACK.mild - SETBACK.worst));
  const t = tended ? 2 * depth - 1 : depth;
  return t > 0 ? SETBACK.base + SETBACK.deep * t : 0;
}

/**
 * The profit and loss of one year at this luck (1 = an ordinary year) and these hours; `tended`: extra hours were put in
 * for this year. Exported for tests and sims.
 */
export function yearPnlOf(c: Ctx, b: SideExt, luck: number, hours = ownerHours(c, b), tended = b.pushed === c.s.year): Pnl {
  const k = plainPnl(c, b, luck, hours);
  const bill = Math.round(setbackShare(b, luck, tended) * Math.max(0, k.operating));
  if (!bill) return k;
  const operating = k.operating - bill;
  const tax = Math.round(BIZ_TAX * Math.max(0, operating - k.interest - TAX_FREE * colOf(c)));
  return { ...k, other: k.other + bill, operating, tax, result: operating - k.interest - tax };
}
function plainPnl(c: Ctx, b: SideExt, luck: number, hours: number): Pnl {
  const { demand, capacity } = bizIndices(c, b, luck, hours);
  return yearPnl({ tier: tierOf(b), col: colOf(c), scale: b.scale, demand, capacity, hours, price: b.price, spot: b.spot, lean: b.lean, interest: interestOf(b), partnerWorks: !!b.partner?.works && (b.share ?? 1) < 1 });
}

/** Round 1's view of the same year (kept for the sims and older callers). */
export function yearBooks(c: Ctx, b: SideExt, luck: number, hours = ownerHours(c, b)): SideBooks {
  const k = yearPnlOf(c, b, luck, hours);
  return { y: c.s.year, sales: k.revenue, stock: k.materials, fixed: k.rent + k.staff + k.energy + k.other, cover: k.cover, interest: k.interest, profit: k.result, served: k.demand > 0 ? Math.min(1, k.capacity / k.demand) : 1, tax: k.tax };
}

/** This year's result (negative in a loss year): size, name, hours, costs and one roll of luck. Exported for tests. */
export function yearProfit(c: Ctx, b: SideExt, luck: number): number {
  return yearPnlOf(c, b, luck).result;
}

/**
 * Every relative's loan to the business, oldest first (no change to the save: an old save's single famLoan is read as
 * the first entry). V2.1 P0-2: before, a loan from a second family overwrote the first family's loan.
 */
export const famLoansOf = (b: Pick<SideExt, 'famLoan' | 'famLoans'>): FamLoan[] => [...(b.famLoan ? [b.famLoan] : []), ...(b.famLoans ?? [])].filter((f) => f.left > 0);
/** Moves an old save's single famLoan into the list (before any change to the family loans) and drops paid-off entries. */
export function migrateFamLoans(b: SideExt): FamLoan[] {
  const list = famLoansOf(b);
  delete b.famLoan;
  if (list.length) b.famLoans = list;
  else delete b.famLoans;
  return list;
}
/** What all family loans still owe (local money). */
export const famOwed = (b: Pick<SideExt, 'famLoan' | 'famLoans'>) => famLoansOf(b).reduce((a, f) => a + Math.round(f.left), 0);
/** This year's instalment of one family loan: the agreed instalment, never more than what is still owed (V2.1 P0-3). */
export const famDue = (f: FamLoan) => Math.max(0, Math.min(Math.round(f.pay), Math.round(f.left)));
/** This year's instalments of all family loans together. */
export const famDueAll = (b: Pick<SideExt, 'famLoan' | 'famLoans'>) => famLoansOf(b).reduce((a, f) => a + famDue(f), 0);
/** The yearly instalment of a family loan of `left`: back over FAM_LOAN_YEARS years. */
export const FAM_LOAN_YEARS = 4;
export const famPayFor = (left: number) => Math.ceil(Math.max(0, left) / FAM_LOAN_YEARS);
/**
 * A loan of `amount` from household `hh`: the same family again adds to its loan (the instalment spread over
 * FAM_LOAN_YEARS again, nothing owed is dropped); another family gets an entry of its own, the earlier loans stay.
 */
export function addFamLoan(b: SideExt, hh: { id: string; name: string }, amount: number): FamLoan {
  const list = migrateFamLoans(b);
  const g = Math.round(amount);
  let f = list.find((x) => x.hhId === hh.id);
  if (f) {
    f.left = Math.round(f.left + g);
    f.pay = famPayFor(f.left);
  } else {
    f = { hhId: hh.id, name: hh.name, left: g, pay: famPayFor(g) };
    list.push(f);
  }
  b.famLoans = list;
  return f;
}

/** The till's reserve: the working capital of the size, and the instalments due next year. */
export const reserveOf = (c: Ctx, b: SideExt) => Math.round(tierOf(b).workingCapital * unitOf(c, b) + (b.loan?.pay ?? 0) + famDueAll(b));
/** Everything the business owes (local money). */
export const bizDebts = (b: SideExt) => Math.round((b.loan?.left ?? 0) + (b.payables ?? 0) + (b.overdue ?? 0) + famOwed(b));
/** The till including money put in since the books. */
export const tillOf = (b: SideExt) => Math.round((b.cash ?? 0) + (b.inflow?.loan ?? 0) + (b.inflow?.capital ?? 0) + (b.inflow?.family ?? 0) + (b.inflow?.partner ?? 0));
/** The gap still open: bills due (or overdue) that the till cannot pay (0 when there is none). */
export const openGap = (b: SideExt) => Math.max(0, Math.round((b.payables ?? 0) + (b.overdue ?? 0) - tillOf(b)));

/**
 * The year's luck from one draw; it multiplies the customers (demand), not the profit. Round 2: with rent and staff
 * fixed, a ±50% swing of customers every year made a third of all shop years a loss; a street's ordinary year moves
 * the customers by up to ±20% (0.8–1.2), one year in about seventeen is a slump with half to two thirds of them
 * (0.5–0.65, the brief's "bad year") and one in twenty-five a boom (1.25–1.45). Before: 0.5–1.5 even, 0.35–0.49 one in fourteen.
 * Denge-2 (2026-12-15): a settled shop sells 25–40% above the data's ordinary year (its name and its regulars), so with
 * slumps one year in seventeen and ordinary years never below 0.8 a well-run small business lost money in under 1% of
 * its years (TR sim). Slumps now come about one year in eight (a crisis, an earthquake, a road dug up for a year) and
 * an ordinary year ranges 0.72–1.33 (a boom up to 1.53); the mean stays near 1 and the brief's bad year is still half the
 * customers. More variance rather than more competition (COMPETITION): the loss years come back with less of the
 * settled shop's income gone (sim, smallbiz: κ 0.5 with slumps 1 in 10 gave 8.2% loss years at 1.64 col a year, κ 0.25
 * with these draws 7.3% at 2.13 col).
 */
export const LUCK = { slump: 0.12, boom: 0.04, lo: 0.72, hi: 1.33 } as const;
export const luckOf = (u: number) =>
  u < LUCK.slump
    ? 0.5 + (u / LUCK.slump) * 0.15
    : u >= 1 - LUCK.boom
      ? LUCK.hi + ((u - (1 - LUCK.boom)) / LUCK.boom) * 0.2
      : LUCK.lo + ((u - LUCK.slump) / (1 - LUCK.slump - LUCK.boom)) * (LUCK.hi - LUCK.lo);

/** One year of the local market: a step of up to ±MARKET.step, and back toward 1 by MARKET.back of the gap. */
// round 2: a smaller yearly step that drifts back faster (before: step 0.15, back 0.1); the street still has good and bad decades
export const MARKET = { step: 0.08, back: 0.15, min: 0.5, max: 1.5 } as const;
/**
 * Denge-2 (2026-12-15): competition answers success. A shop whose name and regulars draw more customers than an
 * ordinary shop of its size (the data's volume 1) draws competitors too: the local market drifts back toward
 * 1 − COMPETITION × that excess instead of toward 1 (a new bakery two streets away, a second clinic in the building).
 * Before, a settled shop's name (≈70 with extra hours) and regulars (+12%) put it 30–40% above the data's ordinary year
 * for good, so a slump only shortened the queue and the bakery table's ordinary and bad years were never what a
 * settled shop saw. The pull is slow (MARKET.back a year): a new name is rewarded for years before the street fills up.
 */
export const COMPETITION = 0.25;
/** How far this shop's name and regulars put it above an ordinary shop (0 when not above). No RNG. */
export const crowding = (rep: number, yearsOpen: number) => Math.max(0, (0.5 + rep / 100) * (1 + Math.min(LOYALTY_MAX, LOYALTY_STEP * Math.max(0, yearsOpen))) - 1);
export const marketStep = (m: number, v: number, crowd = 0) => {
  const target = 1 - COMPETITION * crowd;
  return Math.round(Math.max(MARKET.min, Math.min(MARKET.max, m + (target - m) * MARKET.back + (v - 0.5) * 2 * MARKET.step)) * 1000) / 1000;
};

/** Years before a buyer pays the full multiple of a year's profit for the name and the customers. */
export const SALE_FULL_YEARS = 8;
/** After a sale, years before you can start another business (the buyer's contract says so). */
export const RESTART_YEARS = 3;
/**
 * What a buyer pays for the going concern (playtest round 2, P1: "start, wait a year, sell for 2.5x, repeat" printed
 * money): the goodwill is a steady year's result for a buyer who runs it full time (luck and extra hours left out, and
 * never more than last year's) times a multiple that grows with the years (0.3x after one year, 2.5x from
 * SALE_FULL_YEARS), plus the kit at half its cost. A loss-making business sells for its kit alone. The till and the
 * debts are not in this price: they are settled at the sale (ownerEquity, paySale).
 */
export function saleValue(c: Ctx, b: SideExt): number {
  const years = Math.max(0, c.s.year - b.since);
  // V2.1 (task 4.1): the buyer looks at the better of the last two years, never above a steady year. Before, last year
  // alone: one slump year (one year in eight) wiped the goodwill of a shop that had paid well for a decade (a settled
  // bakery ₺1,43 Mn → ₺0,45 Mn in a single year, the heir's hand-over value with it); two bad years in a row still do.
  const seen = Math.max(b.last, b.prevLast ?? b.last);
  const steady = Math.max(0, Math.min(seen, yearPnlOf(c, { ...b, pushed: undefined, overdue: 0 }, 1, SHOP.hours.full).result));
  const multiple = years < 1 ? 0 : Math.min(2.5, 0.3 + (2.2 * (years - 1)) / (SALE_FULL_YEARS - 1));
  return Math.round((hasGoodwill(b) ? steady * multiple : 0) + kitOf(c, b) * 0.5);
}
/**
 * V2.1 (task 4.4): a business that is only the owner's own hands (no premises, no staff: baking at home, lessons at the
 * kitchen table, repairs in the evening) has no goodwill a buyer pays for: the customers come for the person. It sells
 * for its kit. Before, an evening home bakery beside a full-time job was worth 2.5 years of its profit (≈ ₺190.000 after
 * ten years), most of the salary + side business route's lead over the salaried foreman (GPT: 46/50).
 */
export const hasGoodwill = (b: Pick<SideExt, 'kind' | 'level'>) => tierOf(b).rent + tierOf(b).staff > 0;
/**
 * What the business adds to the family's net worth: the sale price, plus the till, less every debt of the business
 * (loan, bills due or overdue, a relative's loan), times the family's share. The till and the debts are counted here and
 * nowhere else. A business in the red is the owner's alone (a sole trader answers with everything): no share is taken
 * off a negative value.
 */
export function ownerEquity(c: Ctx, b: SideExt): number {
  const whole = saleValue(c, b) + tillOf(b) - bizDebts(b);
  return whole > 0 ? Math.round(whole * (b.share ?? 1)) : whole;
}

/** Closing for good: the kit sold second-hand, the till back, the rest of the lease and every debt paid. */
export function closeOut(c: Ctx, b: SideExt, forced = false): { resale: number; lease: number; loan: number; till: number; bills: number; family: number; partner: number; net: number } {
  const resale = Math.round(kitOf(c, b) * (forced ? FIRE_SALE : SHOP.resale));
  const t = tierOf(b);
  const lease = b.level >= 1 ? Math.round(SHOP.lease * (t.rent * SPOTS[b.spot ?? 'street'].rent + t.staff * 0.5) * unitOf(c, b)) : 0;
  const loan = Math.round(b.loan?.left ?? 0);
  const till = tillOf(b);
  const bills = Math.round((b.payables ?? 0) + (b.overdue ?? 0));
  const family = famOwed(b);
  const whole = resale + till - lease - loan - bills - family;
  const partner = whole > 0 ? Math.round(whole * (1 - (b.share ?? 1))) : 0;
  return { resale, lease, loan, till, bills, family, partner, net: whole - partner };
}
/**
 * Pays the relatives back `amount` (V2.1 P0-2/P0-3): oldest loan first, each family only up to this year's instalment
 * (`whole`: up to all it is owed, at a sale or a close-out) and never more than it is still owed. Every coin paid goes
 * to the lending household's till and comes off that family's loan, so paid = received = principal repaid. Returns
 * what each family got; a part of `amount` no loan was owed stays unpaid (the caller pays no more than famDueAll or
 * famOwed, so there is none).
 */
function repayFamily(c: Ctx, b: SideExt, amount: number, whole = false): { name: string; amt: number; left: number }[] {
  const list = migrateFamLoans(b);
  const paid: { name: string; amt: number; left: number }[] = [];
  let rest = Math.max(0, Math.round(amount));
  for (const f of list) {
    if (rest <= 0) break;
    const amt = Math.min(rest, whole ? Math.round(f.left) : famDue(f));
    if (amt <= 0) continue;
    payHousehold(c.s, f.hhId, amt);
    f.left = Math.round(f.left - amt);
    rest -= amt;
    paid.push({ name: f.name, amt, left: f.left });
  }
  migrateFamLoans(b);
  return paid;
}
/** Money into a lending household's till (its band follows). A household is never removed from the list. */
function payHousehold(s: Ctx['s'], hhId: string, amt: number): void {
  const hh = (s.households?.list ?? []).find((h) => h.id === hhId);
  if (!hh) return;
  hh.cash = Math.round(hh.cash + amt);
  hh.band = bandOf(hh.cash, getCountry(s.player.countryId).costOfLiving);
}
/**
 * A business sold for a child heir (estate.ts): the price was already net of every family loan (ownerEquity), so
 * each lending family is paid what it is owed here. Returns the total paid. The old owner's record is not changed.
 */
export function settleFamLoansFor(s: Ctx['s'], b: SideExt): number {
  let sum = 0;
  for (const f of famLoansOf(b)) {
    const amt = Math.round(f.left);
    if (amt <= 0) continue;
    payHousehold(s, f.hhId, amt);
    sum += amt;
  }
  return sum;
}
/** Books a close-out into the household's money and removes the business (voluntary, or a forced liquidation). */
export function payCloseOut(c: Ctx, b: SideExt, forced = false): ReturnType<typeof closeOut> {
  const wasOwner = ownsJobBusiness(c.p);
  const x = closeOut(c, b, forced);
  repayFamily(c, b, x.family, true);
  if (x.net > 0) c.h.money(x.net, 'companySale');
  else if (x.net < 0) c.h.money(x.net, 'business'); // a sole trader answers for the rest with everything
  remember(c, b, forced ? 'liquidated' : 'closed', x.net);
  if (c.p.ext) delete c.p.ext.side;
  backToWage(c, wasOwner);
  return x;
}

/** After the shop: the owner of their trade's shop goes back to working for someone else, one rung down (a wage again). */
export function backToWage(c: Ctx, wasOwner: boolean): void {
  const own = c.p.jobId ? OWNER_JOBS[c.p.jobId] : undefined;
  if (!wasOwner || !own || own.rung === null || c.p.jobLevel !== own.rung) return;
  c.p.jobLevel = own.from;
  c.p.jobYears = 0;
  c.p.jobTitle = c.h.jobTitle();
}
/** Selling the business as a going concern: the price and the till in, every debt out, the partner's part to them. */
function paySale(c: Ctx, b: SideExt, price: number): number {
  const wasOwner = ownsJobBusiness(c.p);
  const whole = price + tillOf(b) - bizDebts(b);
  repayFamily(c, b, famOwed(b), true);
  const mine = whole > 0 ? Math.round(whole * (b.share ?? 1)) : whole;
  if (mine > 0) c.h.money(mine, 'companySale');
  else if (mine < 0) c.h.money(mine, 'business');
  remember(c, b, 'sold', mine);
  if (c.p.ext) delete c.p.ext.side;
  backToWage(c, wasOwner);
  markSold(c);
  return mine;
}
/**
 * What the business brings if it goes to pay the owner's debts (debt-cascade.ts), by the player's own ways out of it: a
 * sale at saleValue, or a close-out when nobody buys it (hasGoodwill). Undefined when nothing is left of it. No RNG.
 */
export function bizForSale(c: Ctx): ForSale | undefined {
  const b = peek(c.p);
  if (!b) return undefined;
  const price = saleValue(c, b);
  const whole = price + tillOf(b) - bizDebts(b);
  const sale = hasGoodwill(b);
  const value = sale ? (whole > 0 ? Math.round(whole * (b.share ?? 1)) : whole) : closeOut(c, b).net;
  if (value <= 0) return undefined;
  return {
    what: [`your business (${bizNameOf('en', b).replace(/^your /, '')})`, `işletmeni (${bizNameOf('tr', b)})`],
    value,
    sell: (x) => (sale ? paySale(x, peek(x.p)!, price) : payCloseOut(x, peek(x.p)!).net),
  };
}
/** Marks a sale: no new business for RESTART_YEARS. */
const markSold = (c: Ctx) => {
  (c.p.ext ??= {}).sideSold = c.s.year;
};
/** No new business before RESTART_YEARS after a sale, and none in the year one closed (no same-year reopening). */
export const canRestart = (c: Ctx) => {
  const sold = c.p.ext?.sideSold as number | undefined;
  const shut = (c.p.ext?.sideShut as number | undefined) ?? -Infinity;
  return (sold === undefined || c.s.year - sold >= RESTART_YEARS) && shut < c.s.year;
};

/**
 * The family's business history (s.bizHistory, optional; older saves have none): only what really happened in the save,
 * for the next generation's decision (shop-owner.ts "the old shop is for rent again") and the reports.
 */
export type { BizHistoryEntry };
export function remember(c: Ctx, b: Pick<SideExt, 'kind' | 'level' | 'job' | 'since'>, how: BizHistoryEntry['how'], amt?: number, who?: string): void {
  const list = (c.s.bizHistory ??= []);
  list.push({ y: c.s.year, by: c.p.firstName, byId: c.p.id, kind: b.kind, level: b.level, ...(b.job && { job: b.job }), how, ...(amt !== undefined && { amt: Math.round(amt) }), ...(who && { who }), city: c.p.city, years: c.s.year - b.since });
  if (list.length > 40) list.splice(0, list.length - 40);
  if (how === 'closed' || how === 'liquidated' || how === 'sold') (c.p.ext ??= {}).sideShut = c.s.year;
}

/** The next growth step's fit-out (local money). */
export const growCost = (c: Ctx, b: SideExt) => Math.round(tierOf({ kind: b.kind, level: Math.min(3, b.level + 1) }).fitOut * unitOf(c, b));
/** What a growth step needs in cash now: all of it, or the deposit when an equipment loan pays the rest. */
const growCash = (c: Ctx, b: SideExt) => (b.loan ? growCost(c, b) : Math.round(growCost(c, b) * (1 - SHOP.loanShare)));
/** The yearly instalment of a loan of `amount` (annuity). */
const instalment = (amount: number, rate: number = SHOP.loanRate, years: number = SHOP.loanYears) => annuity(amount, rate, years);
/** Adds to the business loan (one loan: the rate of the dearer part, the instalment over its years again). */
export function addLoan(b: SideExt, amount: number, rate: number = SHOP.loanRate, years: number = SHOP.loanYears): void {
  const left = Math.round((b.loan?.left ?? 0) + amount);
  const r = Math.max(rate, b.loan?.rate ?? SHOP.loanRate);
  b.loan = { left, pay: instalment(left, r, years), ...(r !== SHOP.loanRate && { rate: r }) };
}

const LINE_GOOD: Pair[] = [
  ['A good year for {x}: {m} in profit, and people who ask for you by name.', '{x} için iyi bir yıl: {m} kâr ve seni adınla soran insanlar.'],
  ['{x} made {m} this year. You framed the first banknote of the year and hung it on the wall.', '{x} bu yıl {m} kazandırdı. Yılın ilk banknotunu çerçeveletip duvara astın.'],
];
const LINE_BAD: Pair[] = [
  ['A slow year for {x}: {m}. You told yourself next year, and you mostly believed it.', '{x} için durgun bir yıl: {m}. Kendine "seneye" dedin ve çoğunlukla inandın.'],
  ['{x} barely covered its costs this year ({m}). The accounts looked at you sadly.', '{x} bu yıl masraflarını zar zor çıkardı ({m}). Hesap defteri sana üzgün üzgün baktı.'],
];
const LINE_LOSS: Pair[] = [
  ['{x} lost {m} this year. The rent and the wages came first; the till paid for it.', '{x} bu yıl {m} zarar etti. Kira ve maaşlar önce geldi; açığı kasa karşıladı.'],
  ['A losing year for {x}: {m} out of the reserve. You started checking the till twice a day.', '{x} için zararlı bir yıl: yedekten {m} gitti. Kasayı günde iki kez saymaya başladın.'],
];
/** A loss the till could not carry (the gap or overdue card follows): never "the till paid for it". */
const LINE_LOSS_GAP: Pair[] = [
  ['{x} lost {m} this year, and the till could not cover it: bills are left unpaid.', '{x} bu yıl {m} zarar etti ve kasa bunu karşılayamadı: ödenmemiş faturalar kaldı.'],
];
/** What went wrong in a setback year, for the log and (in short) for the card's reasons. Two a kind, by the year. */
const SETBACKS: Record<SideKind, [log: Pair, why: Pair][]> = {
  stall: [
    [['A storm took the awning and soaked everything on the stall', 'Bir fırtına tenteyi uçurdu, tezgâhtaki her şey ıslandı'], ['the storm that hit the stall', 'tezgâhı vuran fırtına']],
    [['A whole delivery from the wholesaler turned out to be spoiled', 'Toptancıdan aldığın malın hepsi bozuk çıktı'], ['the spoiled delivery', 'bozuk çıkan mal']],
  ],
  crafts: [
    [['A big order arrived in pieces and you paid every customer back', 'Büyük bir sipariş kargoda kırıldı, parasını müşterilere geri ödedin'], ['the order broken in the post', 'kargoda kırılan sipariş']],
    [['The platform suspended your shop for months and the finished pieces stayed on your hands', 'Platform dükkânını aylarca askıya aldı, hazır parçalar elinde kaldı'], ['the months the platform suspended you', 'platformun dükkânı askıya aldığı aylar']],
  ],
  tutor: [
    [['Two families moved away without paying for the term', 'İki aile dönem parasını ödemeden taşındı'], ['the families that left without paying', 'ödemeden giden aileler']],
    [['Half your students left for a course in mid-term and you gave their fees back', 'Öğrencilerin yarısı dönem ortasında kursa geçti, ücretlerini geri verdin'], ['the students who left in mid-term', 'dönem ortasında ayrılan öğrenciler']],
  ],
  bakery: [
    [['The oven broke down and you had to buy a new one', 'Fırın bozuldu, yenisini almak zorunda kaldın'], ['the broken oven', 'bozulan fırın']],
    [['The fridge broke down; you replaced it and everything in it', 'Buzdolabı bozuldu, onu da içindeki malzemeyi de yeniledin'], ['the fridge that broke down', 'bozulan buzdolabı']],
  ],
  repair: [
    [['A machine you had repaired burned out and you replaced it with a new one', 'Tamir ettiğin bir makine yandı, yenisini sen aldın'], ['the machine you had to replace', 'yenisini aldığın makine']],
    [['Your tools were stolen from the garage in one night', 'Bir gecede garajdaki aletlerin çalındı'], ['the stolen tools', 'çalınan aletler']],
  ],
  plants: [
    [['A late frost burned the seedlings in one night', 'Geç gelen don fideleri bir gecede yaktı'], ['the late frost', 'geç gelen don']],
    [['Aphids spread through every row and you threw half the seedlings away', 'Yaprak biti bütün sıralara yayıldı, fidelerin yarısını attın'], ['the aphids', 'yaprak biti']],
  ],
};
const setbackOf = (b: SideExt, year: number) => (isSmall(b.kind) ? SETBACKS[b.kind][Math.abs(year + b.since) % 2] : undefined);

const LINE_FULL: Pair[] = [
  ['{x} turned customers away this year: there were not enough hours in your evenings.', '{x} bu yıl müşteri geri çevirdi: akşamların yetmedi.'],
  ['Customers queued at {x} and some gave up. You can only be in two places so often.', '{x} önünde kuyruk vardı, bazıları beklemeden gitti. İnsan iki yerde birden ancak bu kadar olabiliyor.'],
];

const REASONS: Record<Reason, Pair> = {
  demandUp: ['more customers came (the year, the name, the regulars)', 'müşteri arttı (yılın havası, isim, müdavimler)'],
  demandDown: ['fewer customers came (a slow year, a weaker street)', 'müşteri azaldı (durgun yıl, sönen sokak)'],
  capacity: ['not enough hands: customers were turned away', 'el yetmedi: müşteri geri çevrildi'],
  fixed: ['rent and wages ran whatever the sales', 'kira ve maaşlar satıştan bağımsız sürdü'],
  interest: ['interest on the loans', 'kredi faizi'],
  price: ['the prices you set', 'koyduğun fiyatlar'],
  margin: ['materials cost more of each sale', 'malzeme satışın daha büyük kısmını yedi'],
  steady: ['the same customers and the same bills as last year', 'müşteri de gider de geçen yılki gibi'],
};

/** The interest's reason names what it was paid on: the loan, the overdue bills, or both (S2-10). */
const interestReason = (k: BizYear): Pair =>
  !k.late ? REASONS.interest : k.pnl.interest > k.late ? ['interest on the loan and the late bills', 'kredi ve geciken borç faizi'] : ['interest on the late bills', 'geciken borç faizi'];

/**
 * The year-end card (brief §4): revenue, costs, result, the till, the debts, the money that went home, and the two main
 * reasons in plain words. No RNG; reading it again changes nothing.
 */
export function bizCard(c: Pick<Ctx, 't' | 'h' | 'lang'>, b: SideExt): string {
  const k = b.year;
  if (!k) return '';
  const f = (n: number) => c.h.fmt(Math.abs(n));
  const sign = (n: number) => (n < 0 ? '−' : '+');
  const name = bizNameOf(c.lang, b);
  const nm = name.charAt(0).toLocaleUpperCase(c.lang === 'tr' ? 'tr' : 'en') + name.slice(1);
  const costs = k.pnl.revenue - k.pnl.result;
  const home = k.cash.wage + k.cash.toOwner;
  const debt = bizDebts(b);
  const setback = k.setback ? setbackOf(b, k.y) : undefined;
  const pairs = [...(setback ? [setback[1]] : []), ...k.reasons.filter((r) => !setback || (r !== 'steady' && r !== 'capacity')).map((r) => (r === 'interest' ? interestReason(k) : REASONS[r]))].slice(0, 2);
  const why = pairs.map((r) => c.t(r[0], r[1])).join('; ');
  const state =
    k.state === 'overdue'
      ? c.t(` Bills are overdue: ${f(b.overdue ?? 0)}. Suppliers deliver less and charge a penalty.`, ` Vadesi geçmiş borç: ${f(b.overdue ?? 0)}. Tedarikçi malı kısıyor, gecikme faizi işliyor.`)
      : k.state === 'gap'
        ? c.t(` The till is short by ${f(b.payables ?? 0)}, due next year.`, ` Kasada ${f(b.payables ?? 0)} açık var; vadesi gelecek yıl.`)
        : '';
  // play test 2026-12-15 (item 8): a relative's loan paid back by the till this year, on its own line; V2.1: one
  // line per family (older cards have only `fam`, the one family, and read what is still owed from the loans)
  const famRows = k.fams ?? (k.fam && k.cash.familyRepay > 0 ? [{ name: k.fam, amt: k.cash.familyRepay, left: famLoansOf(b).find((x) => x.name === k.fam)?.left ?? 0 }] : []);
  const fam = famRows
    .map((r) =>
      r.left > 0
        ? c.t(` Paid back to the ${r.name} family: ${f(r.amt)} (still owed ${f(r.left)}).`, ` ${r.name} ailesine ${f(r.amt)} ödendi (kalan borç ${f(r.left)}).`)
        : c.t(` Paid back to the ${r.name} family: ${f(r.amt)}; that family loan is paid off.`, ` ${r.name} ailesine ${f(r.amt)} ödendi; bu aile borcu kapandı.`),
    )
    .join('');
  // V2.1 (P2, Doruk): the five numbers apart and named for what they are: turnover, costs, the profit or the loss, the
  // till at the year's end with the business's debts, and what was paid home (the owner's wage and the payout apart)
  const res = k.pnl.result;
  const [resEn, resTr] = res < 0 ? [`loss ${sign(res)}${f(res)}`, `zarar ${sign(res)}${f(res)}`] : [`profit ${f(res)}`, `kâr ${f(res)}`];
  const split = k.cash.wage > 0 && k.cash.toOwner > 0;
  const [homeEn, homeTr] = split
    ? [`${f(home)} (your wage ${f(k.cash.wage)}, payout ${f(k.cash.toOwner)})`, `${f(home)} (ücretin ${f(k.cash.wage)}, dağıtım ${f(k.cash.toOwner)})`]
    : [f(home), f(home)];
  return c.t(
    `${nm} ${k.y}: sales ${f(k.pnl.revenue)} · costs ${f(costs)} · ${resEn}. Till at year end ${f(k.cash.closing)}, business debts ${f(debt)}. Paid home: ${homeEn}.${fam} Why: ${why}.${state}`,
    `${nm} ${k.y}: ciro ${f(k.pnl.revenue)} · gider ${f(costs)} · ${resTr}. Yıl sonu kasa ${f(k.cash.closing)}, işletme borcu ${f(debt)}. Eve giren: ${homeTr}.${fam} Neden: ${why}.${state}`,
  );
}

/** Older saves: round 1's yearly profit went straight home; the till starts empty and nothing is paid in for it. */
function migrate(b: SideExt): void {
  if (b.cash === undefined) b.cash = 0;
}

/**
 * Yearly: the books (one rng draw: the year's luck, and the local market from the same number), the loans, the till,
 * the payout home, the state of the bills, the drift of the name, the toll of two jobs and the year-end card. A year is
 * booked once (b.year.y), so loading a save again books nothing twice.
 */
/**
 * Simulation switch (scripts/econ-v2/shop2-paired.ts only, never set by the game): forces a year's sales luck, e.g. two
 * bad years in a row, while the random draw still happens so the rest of the life keeps its stream.
 */
export const SHOP_SIM: { luck?: (year: number) => number | undefined; /** Diagnostics: the booked year (scripts/econ-v2/fixbal-diag.ts). */ onYear?: (c: Ctx, b: SideExt, luck: number) => void } = {};

export function sideOnYear(c: Ctx): void {
  const b = peek(c.p);
  if (!b) return;
  if (b.year?.y === c.s.year) return;
  migrate(b);
  // a new boss loses a few regulars in the first year (estate.ts HEIR_REP_DROP), before this year's customers are counted
  if (b.newBoss) {
    b.rep = Math.max(0, b.rep - b.newBoss);
    delete b.newBoss;
  }
  const jailed = c.p.jailYears > 0;
  let luck = 0;
  let hours = 0;
  let marketU: number | undefined;
  if (jailed) {
    // the shop stands shut, the rent does not; the staff are let go (lean) and the name fades
    b.rep = clampRep(b.rep - 10);
    b.lean = true;
  } else {
    const u = c.rng.next();
    luck = SHOP_SIM.luck?.(c.s.year) ?? luckOf(u);
    marketU = (u * 9973) % 1;
    hours = ownerHours(c, b);
  }
  const prev = b.year?.pnl;
  // the extra hours (sb_push) were put in before the year turned: last year's mark is this year's care
  const tended = b.pushed !== undefined && b.pushed >= c.s.year - 1;
  const pnl = yearPnlOf(c, b, luck, hours, tended);
  const setback = pnl.other - plainPnl(c, b, luck, hours).other;
  const ordinary = yearPnlOf(c, b, 1, hours).result;
  const late = Math.min(pnl.interest, Math.round((b.overdue ?? 0) * OVERDUE.rate));
  const loanInterest = b.loan ? Math.round(b.loan.left * (b.loan.rate ?? SHOP.loanRate)) : 0;
  let principal = 0;
  if (b.loan) {
    principal = Math.min(b.loan.left, Math.max(0, b.loan.pay - loanInterest));
    // the last instalment takes the rounding left over, so no ₺40 of loan is carried for years
    if (b.loan.left - principal < b.loan.pay * 0.05) principal = b.loan.left;
  }
  const inflow = b.inflow ?? {};
  const arrears = Math.round((b.payables ?? 0) + (b.overdue ?? 0));
  const wasOverdue = (b.overdue ?? 0) > 0;
  const cash = cashYear({
    opening: b.cash ?? 0,
    pnl,
    loanIn: inflow.loan,
    capitalIn: (inflow.capital ?? 0) + (inflow.family ?? 0) + (inflow.partner ?? 0),
    principal,
    arrears,
    wage: b.wage,
    payout: b.payout,
    reserve: reserveOf(c, b),
    share: b.share,
    familyDue: famDueAll(b),
  });
  delete b.inflow;
  if (b.loan) {
    b.loan.left = Math.round(b.loan.left - principal);
    if (b.loan.left <= 0) delete b.loan;
  }
  const famPaid = repayFamily(c, b, cash.familyRepay);
  const home = cash.wage + cash.toOwner;
  if (home > 0) c.h.money(home, 'companyDistribution');
  b.cash = cash.closing;
  b.paid = home;
  b.paidY = c.s.year;
  b.prevLast = b.last;
  b.last = pnl.result;
  // household income V2 contract (hane-geliri/SOZLESME.md): the owner family's share of this year's profit counts for the
  // means test whether it was paid out or kept in the till; a loss counts as no income (it is not topped up)
  if (pnl.result > 0) bookOwnerProfit(c.p, c.s.year, pnl.result * (b.share ?? 1));
  // the bills: paid, due next year (a gap), or overdue (last year's bills still unpaid, no deferral)
  // Last year's bills are paid from what the till held at the start of the year plus the money put in for them (the
  // gap decision); this year's sales pay this year's costs. Only the part of the old bills that this could not cover is
  // overdue. (Before the fix any gap following a gap was overdue, even when the savings had paid the old bills in full.)
  const startTill = Math.max(0, (b.cash ?? 0) + (inflow.loan ?? 0) + (inflow.capital ?? 0) + (inflow.family ?? 0) + (inflow.partner ?? 0));
  const oldUnpaid = Math.max(0, arrears - startTill);
  let state: BizYear['state'] = 'ok';
  if (cash.gap > 0) {
    const deferred = b.deferY === c.s.year;
    const od = deferred ? 0 : Math.min(cash.gap, oldUnpaid);
    if (od > 0) {
      b.overdue = od;
      b.payables = cash.gap - od;
      b.overdueY ??= c.s.year;
      state = 'overdue';
    } else {
      b.payables = cash.gap;
      b.overdue = 0;
      delete b.overdueY;
      state = 'gap';
    }
  } else {
    b.payables = 0;
    b.overdue = 0;
    delete b.overdueY;
  }
  if (!b.payables) delete b.payables;
  if (!b.overdue) delete b.overdue;
  b.year = { y: c.s.year, pnl, cash, reasons: twoReasons(pnl, prev, tierOf(b).sales * unitOf(c, b)), state, ...(setback > 0 && { setback }), ...(late > 0 && { late }), ...(famPaid.length && { fam: famPaid[0].name, fams: famPaid }) };
  SHOP_SIM.onYear?.(c, b, luck);
  delete b.books;
  if (b.kit === undefined) b.kit = kitOf(c, b);
  // the local market moves for next year (a second number from the same draw, so the game's random stream is not shifted)
  if (marketU !== undefined) b.market = marketStep(b.market ?? 1, marketU, crowding(b.rep, c.s.year - b.since));
  if (state !== 'ok' && !prev) remember(c, b, 'gap', cash.gap);
  if (jailed) {
    c.h.log(bizCard(c, b), 'bad');
    // bills overdue a second year with nothing to pay them: the creditors close it (insolvency, not a choice)
    if (wasOverdue && state === 'overdue') liquidate(c, b);
    return;
  }
  // the name: the market pulls it to the middle; the owner's presence pulls it up, an absent owner lets it slip
  // round 2: a full-time owner +1.5 a year (before +0.5): the name settles near 62 instead of 54
  const presence = hours >= 0.9 ? SHOP.presence : hours <= 0.45 ? -1 : 0;
  // V2.1: staff cut to the bone serve worse (LEAN.rep a year), so a cut is a saving now and a smaller name later
  const understaffed = b.lean && tierOf(b).staff > 0 ? LEAN.rep : 0;
  b.rep = clampRep(b.rep + (SHOP.repHome - b.rep) * SHOP.repPull + presence + (luck > 1.1 ? 3 : luck < 0.8 ? -4 : 0) - (state === 'overdue' ? 3 : 0) - understaffed);
  // two jobs at once: the day job's performance and the body pay for a bigger business (careers.ts drifts it back).
  // V2.1 (task 4.4): the evenings and weekends cost at every size (mood, family time): before, a home business beside a
  // full-time job cost only day-job performance, which changes nothing at the top salaried rung.
  if (c.p.jobId && !c.p.retired && !c.h.job()?.partTime && !ownsJobBusiness(c.p)) {
    addPerformance(c.p, -(2 + b.level));
    c.h.stat('happiness', -TWO_JOBS.happiness[Math.min(3, b.level)]);
    if (b.level >= 2) c.h.stat('health', -1);
  }
  const x = bizName(c);
  const m = c.h.fmt(Math.abs(pnl.result));
  const cap = (s: string) => s.charAt(0).toLocaleUpperCase(c.lang === 'tr' ? 'tr' : 'en') + s.slice(1);
  const put = (lines: Pair[], tone?: 'good' | 'bad') => {
    const [en, tr] = lines[(c.s.year + b.since) % lines.length];
    c.h.log(c.t(en, tr).replace(/^\{x\}/, cap(x)).replace('{x}', x).replace('{m}', m), tone);
  };
  const what = setback > 0 ? setbackOf(b, c.s.year) : undefined;
  if (what) {
    const cost = c.h.fmt(setback);
    const [en, tr] = what[0];
    const end =
      pnl.result < 0
        ? state === 'ok'
          ? c.t(`the year closed ${m} in the red, out of the till.`, `yıl ${m} zararla kapandı, açığı kasa karşıladı.`)
          : c.t(`the year closed ${m} in the red, more than the till held: bills are left unpaid.`, `yıl ${m} zararla kapandı. Kasa yetmedi, ödenmemiş faturalar kaldı.`)
        : c.t(`${m} was left of the year.`, `yıldan geriye ${m} kaldı.`);
    c.h.log(c.t(`${en}. It cost ${cost}; ${end}`, `${tr}. Bedeli ${cost} oldu; ${end}`), 'bad');
  }
  // a business with neither rent nor wages does not blame them
  else if (pnl.result < 0) put(state !== 'ok' ? LINE_LOSS_GAP : tierOf(b).rent && tierOf(b).staff ? LINE_LOSS : [LINE_LOSS[1]], 'bad');
  // the tone follows the result, not the luck alone (S2-06): sales capped by the owner's hours earn the same in both
  else if (luck > 1.2 && pnl.result > ordinary * 1.1 && pnl.result > 0.1 * pnl.revenue) put(LINE_GOOD, 'good');
  else if (luck < 0.78 && pnl.result < ordinary * 0.9) put(pnl.result < Math.min(0.3 * colOf(c), 0.1 * pnl.revenue) ? [LINE_BAD[1]] : [LINE_BAD[0]]);
  else if (pnl.demand > pnl.capacity * 1.25 && hours < 0.9 && c.s.year % 3 === 0) put(LINE_FULL);
  // the card: every year for a shop with rent or staff, or when something happened to the till
  if (tierOf(b).rent + tierOf(b).staff > 0 || state !== 'ok' || pnl.result < 0) c.h.log(bizCard(c, b), state === 'ok' ? undefined : 'bad');
  if (wasOverdue && state === 'overdue') liquidate(c, b);
}

/** Insolvency: bills overdue for a second year and nothing found to pay them. The kit at a fire sale, every debt settled. */
export function liquidate(c: Ctx, b: SideExt): ReturnType<typeof closeOut> {
  const name = bizName(c);
  const x = payCloseOut(c, b, true);
  c.h.stat('happiness', -8);
  c.h.log(
    c.t(
      // play test 2026-12-15 (item 9): the debts and the rest of the lease are named, so the sum can be followed
      // (debts ₺1,585,440 − kit ₺225,000 + lease ₺300,000 = ₺1,660,440 of personal debt)
      `The creditors closed ${name}: the bills had been overdue for two years. The kit went at a fire sale for ${c.h.fmt(x.resale)}${x.till ? ` and the till held ${c.h.fmt(x.till)}` : ''}; against that stood ${c.h.fmt(x.loan + x.bills + x.family)} of debts${x.lease ? ` and ${c.h.fmt(x.lease)} for the rest of the lease` : ''}. The bank, the suppliers${x.lease ? ', the landlord' : ''}${x.family ? ' and the family' : ''} were paid what there was. ${x.net < 0 ? `You signed for the rest personally: ${c.h.fmt(-x.net)} is now your own debt.` : x.net > 0 ? `${c.h.fmt(x.net)} was left for you.` : ''}`,
      `Alacaklılar ${name} işini kapattırdı: borçlar iki yıldır vadesini geçmişti. Demirbaş yok pahasına ${c.h.fmt(x.resale)} etti${x.till ? `, kasada ${c.h.fmt(x.till)} vardı` : ''}; karşısında ${c.h.fmt(x.loan + x.bills + x.family)} borç${x.lease ? ` ve kira sözleşmesinin kalanı için ${c.h.fmt(x.lease)}` : ''} vardı. Banka, tedarikçiler${x.lease ? ', ev sahibi' : ''}${x.family ? ' ve aile' : ''} eldekiyle ödendi. ${x.net < 0 ? `Kalanına şahsen kefildin: ${c.h.fmt(-x.net)} artık senin kendi borcun.` : x.net > 0 ? `Sana ${c.h.fmt(x.net)} kaldı.` : ''}`,
    ),
    'bad',
  );
  return x;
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
      return b && out(c) && (!e.kinds || (e.kinds as string[]).includes(b.kind)) && (!e.when || e.when(c)) ? 30 : 0;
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
      { id: 'hire', label: ['Hire them', 'İşe al'], roll: { p: 0.6, win: { rep: 4, stats: { happiness: 4 }, result: ['They turned out to be good, maybe better than you at the customers. Family business, after all.', 'Meğer iyiymiş; müşterilerle belki senden de iyi. Aile işi ne de olsa.'] }, lose: { rep: -3, stats: { happiness: -3 }, result: ['Late every day, sorry every day. The next family dinner was tense.', 'Her gün geç, her gün özür. İlk aile yemeği gergin geçti.'] } } },
      { id: 'no', label: ['Say no, kindly', 'Nazikçe hayır de'], result: ['You said no and helped them find something else. It was the right call, and it still stung.', 'Hayır dedin ve başka bir iş bulmalarına yardım ettin. Doğru karardı ama yine de acıttı.'] },
    ],
  }),
  bizEvent({
    id: 'buyout',
    // V2.1: nobody buys a business that is only the owner's own hands (hasGoodwill): they would be buying the kit
    when: (c) => {
      const b = peek(c.p);
      return !!b && b.level >= 1 && hasGoodwill(b);
    },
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

/** A small business's float: the working capital of its first size (the till's money from day one). */
const startFloat = (c: Ctx, k: SideKind) => Math.round(BIZ_KINDS[k].tiers[0].workingCapital * colOf(c));
const startCost = (c: Ctx, k: SideKind) => wage(c, SIDE[k].start) + startFloat(c, k);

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
          return c.t(`${d.en.charAt(0).toUpperCase()}${d.en.slice(1)} (${c.h.fmt(startCost(c, k))})`, `${name} (${c.h.fmt(startCost(c, k))})`);
        },
        hidden: k === 'tutor' ? (c) => c.p.stats.smarts < 50 : undefined,
        requires: (c) => c.p.money >= startCost(c, k),
        requiresLabel: 'Not enough money',
        resolve: (c) => {
          // round 2: the kit and a small float for the till (the business's own money from day one)
          const float = startFloat(c, k);
          c.h.money(-(wage(c, SIDE[k].start) + float), 'companyCapital');
          const nb: SideExt = { kind: k, since: c.s.year, level: 0, rep: 40, last: 0, kit: wage(c, SIDE[k].start), cash: float };
          (c.p.ext ??= {}).side = nb;
          remember(c, nb, 'opened', wage(c, SIDE[k].start) + float);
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

/**
 * Scaling back one size: the top size's fit-out sold second-hand, half a year of the bigger place's rent and part of
 * the staff's notice. Business money: it goes through the till (a till that cannot pay it has a gap), not the family.
 */
export function scaleBack(c: Ctx, b: SideExt): { resale: number; lease: number; net: number } {
  if (b.level < 1) return { resale: 0, lease: 0, net: 0 };
  const L = Math.min(3, b.level);
  const top = tierOf(b);
  const low = tierOf({ kind: b.kind, level: L - 1 });
  const unit = unitOf(c, b);
  const resale = Math.round(Math.min(kitOf(c, b), top.fitOut * unit) * SHOP.resale);
  const spot = SPOTS[b.spot ?? 'street'].rent;
  const lease = Math.round(SHOP.lease * Math.max(0, (top.rent - low.rent) * spot + (top.staff - low.staff) * 0.5) * unit);
  return { resale, lease, net: resale - lease };
}
function payScaleBack(c: Ctx, b: SideExt): ReturnType<typeof scaleBack> {
  const x = scaleBack(c, b);
  b.kit = Math.max(0, Math.round(kitOf(c, b) - tierOf(b).fitOut * unitOf(c, b)));
  b.level = Math.max(0, b.level - 1);
  tillMove(b, x.net);
  return x;
}
/** Business money in or out of the till between two books; what the till cannot pay joins the bills due. */
export function tillMove(b: SideExt, amount: number): void {
  const cash = Math.round((b.cash ?? 0) + amount);
  if (cash >= 0) b.cash = cash;
  else {
    b.cash = 0;
    b.payables = Math.round((b.payables ?? 0) - cash);
  }
}

/** "+₺12.000" / "−₺12.000" for a sum that can go either way. */
const signed = (c: Ctx, n: number) => `${n < 0 ? '−' : '+'}${c.h.fmt(Math.abs(n))}`;
const closeLabel = (c: Ctx) => {
  const b = peek(c.p);
  if (!b) return c.t('Close it for good', 'Tamamen kapat');
  const x = closeOut(c, b);
  return c.t(`Close it for good (kit sold, till emptied, lease and debts paid: ${signed(c, x.net)})`, `Tamamen kapat (demirbaş satılır, kasa boşalır, kira ve borçlar kapanır: ${signed(c, x.net)})`);
};
const closeText = (c: Ctx, x: ReturnType<typeof closeOut>) =>
  c.t(
    ` The kit sold second-hand for ${c.h.fmt(x.resale)}${x.till ? `, the till held ${c.h.fmt(x.till)}` : ''}${x.lease ? `, the rest of the lease cost ${c.h.fmt(x.lease)}` : ''}${x.loan ? `, the loan took ${c.h.fmt(x.loan)}` : ''}${x.bills ? `, unpaid bills ${c.h.fmt(x.bills)}` : ''}${x.family ? `, the family was paid back ${c.h.fmt(x.family)}` : ''}${x.partner ? `, the partner's part was ${c.h.fmt(x.partner)}` : ''}.${x.net < 0 ? ` The rest, ${c.h.fmt(-x.net)}, came out of your own pocket.` : ''}`,
    ` Demirbaş ikinci ele ${c.h.fmt(x.resale)} etti${x.till ? `, kasada ${c.h.fmt(x.till)} vardı` : ''}${x.lease ? `, kalan kira ${c.h.fmt(x.lease)} tuttu` : ''}${x.loan ? `, krediye ${c.h.fmt(x.loan)} gitti` : ''}${x.bills ? `, ödenmemiş faturalar ${c.h.fmt(x.bills)}` : ''}${x.family ? `, aileye ${c.h.fmt(x.family)} geri ödendi` : ''}${x.partner ? `, ortağın payı ${c.h.fmt(x.partner)} oldu` : ''}.${x.net < 0 ? ` Kalan ${c.h.fmt(-x.net)} kendi cebinden çıktı.` : ''}`,
  );
const saleLabel = (c: Ctx, price: number) => {
  const b = peek(c.p);
  const debts = b ? bizDebts(b) : 0;
  const till = b ? tillOf(b) : 0;
  const mine = b ? (price + till - debts > 0 ? Math.round((price + till - debts) * (b.share ?? 1)) : price + till - debts) : price;
  return debts || till || (b?.share ?? 1) < 1
    ? c.t(`Sell it (${c.h.fmt(price)}${till ? ` + till ${c.h.fmt(till)}` : ''}${debts ? `, debts ${c.h.fmt(debts)} paid from it` : ''}: ${signed(c, mine)} for you)`, `Sat (${c.h.fmt(price)}${till ? ` + kasa ${c.h.fmt(till)}` : ''}${debts ? `; ${c.h.fmt(debts)} borç bundan kapanır` : ''}: sana ${signed(c, mine)})`)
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
      // V2.1: a business that is only the owner's own hands has no buyer (hasGoodwill); it can be closed
      hidden: (c) => {
        const b = peek(c.p);
        return !b || !hasGoodwill(b);
      },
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
  // round 2: the books of this year are done before the scheduled slot (sideSchedule), so "two losing years" is this
  // year and the one before
  if (!b || !out(c) || b.last >= 0 || (b.prevLast ?? 0) >= 0 || (b.year?.y ?? 0) !== c.s.year) return null;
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
  noRewind: true,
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
    const k = b.year?.pnl;
    const loss = c.h.fmt(Math.abs(b.last));
    if (!k) return c.t(`This year it lost ${loss}.`, `Bu yıl ${loss} zarar etti.`);
    const fixed = k.rent + k.staff + k.energy + k.other + k.cover;
    return c.t(
      `Two losing years. This year: sales ${c.h.fmt(k.revenue)}, materials ${c.h.fmt(k.materials)}, rent, staff and bills ${c.h.fmt(fixed)}${k.interest ? `, interest ${c.h.fmt(k.interest)}` : ''}. A loss of ${loss}. The till holds ${c.h.fmt(tillOf(b))}${bizDebts(b) ? `, the business owes ${c.h.fmt(bizDebts(b))}` : ''}.`,
      `Üst üste iki zarar yılı. Bu yıl: satış ${c.h.fmt(k.revenue)}, malzeme ${c.h.fmt(k.materials)}, kira, personel ve faturalar ${c.h.fmt(fixed)}${k.interest ? `, faiz ${c.h.fmt(k.interest)}` : ''}. ${loss} zarar. Kasada ${c.h.fmt(tillOf(b))} var${bizDebts(b) ? `, işletmenin borcu ${c.h.fmt(bizDebts(b))}` : ''}.`,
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
    // playtest round 3 (Y7): say why, instead of "Not right now". Shut this year without a sale: again next year
    lockReason: locks(
      when((c) => hasBiz(c), 'You already run one', 'Zaten bir işin var'),
      (c) => !canRestart(c) && inYears(c, RESTART_YEARS - (c.s.year - ((c.p.ext?.sideSold as number | undefined) ?? -Infinity))),
    ),
    run: () => ({ event: 'base.sb_start' }),
  },
  {
    id: 'sb_push',
    label: (c) => c.t('Put extra hours into your business', 'İşine fazladan mesai ver'),
    // the smallest size: the care halves the odds of a setback (setbackShare)
    description: (c) => {
      const b = peek(c.p);
      return b && isSmall(b.kind) && !b.job && b.level === 0 ? c.t('Fewer things go wrong, less sleep', 'Daha az aksilik, daha az uyku') : c.t('More profit, less sleep', 'Daha çok kâr, daha az uyku');
    },
    group: 'Business',
    minAge: 16,
    jailOk: false,
    available: (c) => hasBiz(c) && peek(c.p)!.pushed !== c.s.year,
    onlyWhere: canHaveBiz,
    lockReason: locks(needBiz, because('Done for this year', 'Bu yıl yapıldı')),
    run: (c) => {
      const b = peek(c.p)!;
      b.pushed = c.s.year;
      b.rep = clampRep(b.rep + pushRep(b.rep));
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
      const next = { kind: b.kind, job: b.job, level: Math.min(3, b.level + 1) };
      const [en, tr] = [bizNameOf('en', next), bizNameOf('tr', next)];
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
      if (!b || b.level >= 3 || b.rep < SHOP.growRep[Math.min(2, b.level)] || openGap(b) > 0 || (b.overdue ?? 0) > 0) return false;
      const till = Math.max(0, (b.cash ?? 0) - reserveOf(c, b));
      return c.p.money + till >= Math.min(growCost(c, b), growCash(c, b));
    },
    onlyWhere: canHaveBiz,
    lockReason: locks(
      needBiz,
      when((c) => peek(c.p)!.level >= 3, 'As big as it gets', 'Olabileceği kadar büyük'),
      when((c) => openGap(peek(c.p)!) > 0 || (peek(c.p)!.overdue ?? 0) > 0, 'Pay the unpaid bills first', 'Önce ödenmemiş faturaları kapat'),
      (c) => {
        const b = peek(c.p)!;
        const need = SHOP.growRep[Math.min(2, b.level)];
        return b.rep < need && c.t(`Needs Reputation ${need} (now ${Math.round(b.rep)})`, `İtibar ${need} gerekir (şu an ${Math.round(b.rep)})`);
      },
    ),
    run: (c) => {
      const b = peek(c.p)!;
      const cost = growCost(c, b);
      // round 2: the till pays first (what is above its reserve), then the family's savings, then the bank
      const fromTill = Math.max(0, Math.min(cost, (b.cash ?? 0) - reserveOf(c, b)));
      if (fromTill) b.cash = Math.round((b.cash ?? 0) - fromTill);
      const rest = cost - fromTill;
      let borrowed = 0;
      if (c.p.money >= rest) {
        if (rest) c.h.money(-rest, 'companyCapital');
      } else {
        // the deposit from savings, the rest from the bank (paid back from the business's years)
        const down = Math.min(rest, Math.max(0, Math.round(cost * (1 - SHOP.loanShare)) - fromTill));
        borrowed = rest - down;
        if (down) c.h.money(-down, 'companyCapital');
        addLoan(b, borrowed);
      }
      const loanNote = borrowed ? c.t(` The bank lent ${c.h.fmt(borrowed)}: ${c.h.fmt(b.loan!.pay)} a year for ${SHOP.loanYears} years.`, ` Banka ${c.h.fmt(borrowed)} kredi verdi: ${SHOP.loanYears} yıl boyunca yılda ${c.h.fmt(b.loan!.pay)}.`) : '';
      const tillNote = fromTill ? c.t(` ${c.h.fmt(fromTill)} came from the till.`, ` ${c.h.fmt(fromTill)} kasadan karşılandı.`) : '';
      if (c.rng.chance(Math.min(0.9, 0.55 + b.rep / 250))) {
        b.level++;
        b.kit = kitOf(c, b) + cost;
        c.h.stat('happiness', 5);
        const x = bizName(c);
        return c.t(`It worked: you now run ${x}. Bigger rent, bigger dreams.`, `İşe yaradı: artık ${x} senin. Kira da büyük, hayaller de.`) + tillNote + loanNote;
      }
      // the fit-out did not pay: it is sold second-hand into the till, the loan stays
      const back = Math.round(cost * SHOP.resale);
      tillMove(b, back);
      b.rep = clampRep(b.rep - 5);
      c.h.stat('happiness', -4);
      return (
        c.t(
          `The bigger place never quite filled up. You moved back to the old size and sold the new fittings for ${c.h.fmt(back)}, a little poorer and a lot wiser.`,
          `Büyük yer bir türlü dolmadı. Eski boyuta döndün ve yeni demirbaşı ${c.h.fmt(back)} karşılığında sattın; biraz daha fakir ama çok daha akıllı.`,
        ) + tillNote + loanNote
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
    onlyWhere: canHaveBiz,
    lockReason: locks(needBiz),
    run: () => ({ event: 'base.sb_close' }),
  },
];

export const sideEvents: EventDef[] = [START, CLOSE, LOSING, ...EVENTS];
