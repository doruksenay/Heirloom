/**
 * Economy V2 · shopkeeping, round 2 (Doruk, 2026-12-15, "Esnaflık, değişken gelir ve işletme riski"): one set of books
 * for every business the player runs (the six small businesses of content/base/side-business.ts and the shop a
 * tradesperson opens from their career, content/base/shop-owner.ts). Pure data and arithmetic: no RNG, no Ctx, no
 * money moves here. Amounts are in years of the country's cost of living (col) in the data and in game money in the
 * results, so the same shop is the same size in every country.
 *
 * The year, in the order of the brief (§3):
 *  1. demand (a volume index, 1 = an ordinary year of this shop at list price) from the name, the street and the
 *     neighbourhood's purchasing power, the price set, the regulars (loyalty), the local market and competition, and
 *     the year's economy (ONE shock, applied to the volume only, never again to the margin); capacity from the owner's
 *     hours, the staff and the equipment; sales = min(demand, capacity);
 *  2. revenue = units × realised price; stock, materials and waste (a share of the sales that falls with volume: bulk
 *     buying, less bread thrown away), energy and other costs (a fixed part + a part that grows with sales), and the
 *     fixed bills (rent, staff) that are due in a slow year too. The operating result is never floored at zero;
 *  3. interest and tax; loan money in and principal out are cash movements, not costs;
 *  4. after the payments due and the working capital the shop needs, what is left can be kept, invested or paid out.
 *     A shop with a hole in the till pays nothing out, and never takes money from the owner's own account by itself:
 *     the hole is a financing gap with a due date (see shop-owner.ts for the choices).
 * Cash: opening + receipts − payments = closing. Every payment to the household is a line here and a line in the
 * household's statement (companyDistribution); the household's money into the shop is companyCapital.
 */

export type Pair = readonly [en: string, tr: string];
/** A rate at volume 0.5, 1 and 1.5 of an ordinary year (linear in between, flat outside). */
export type Curve = readonly [number, number, number];
export interface CostLine {
  /** Due every year, whatever the sales (years of cost of living). */
  fixed?: number;
  /** Share of the sales at list price: one number, or a curve over the volume. */
  rate?: number | Curve;
}

/** One size of a business. */
export interface Tier {
  /** An ordinary year's sales at list price (volume 1), years of cost of living. */
  sales: number;
  /** One unit's list price (years of cost of living): a loaf, a lesson, a haircut. Only for the statement. */
  unitPrice: number;
  /** Stock, materials and waste. */
  materials: CostLine;
  /** Rent of the place and the staff's wages: fixed. */
  rent: number;
  staff: number;
  energy: CostLine;
  other: CostLine;
  /** The most it can sell in a year (volume) with a full-time owner and all the staff. */
  capacity: number;
  /** Of that capacity, the share the staff carry; the rest needs the owner's own hours. */
  staffShare: number;
  /** A manager for the hours the owner is not there (years of cost of living at no hours at all). */
  cover: number;
  /** The fit-out of this size (years of cost of living). */
  fitOut: number;
  /** Cash the till should hold to trade (stock, a month of bills): the reserve the payout keeps. */
  workingCapital: number;
}

export interface BizKind {
  id: string;
  /** What one unit is called (for the statement). */
  unit: Pair;
  /** Four sizes, smallest first. A trade shop opens at `openTier` (shop-owner.ts). */
  tiers: readonly [Tier, Tier, Tier, Tier];
  /** How much the volume answers the price: volume × price^-elasticity. */
  elasticity: number;
}

// ------------------------------------------------------------------ data

/**
 * The bakery: tier 2 ("a tiny bakery", the career baker's neighbourhood bakery) is Doruk's three-year example to the
 * lira (TR, col ₺300.000): an ordinary year sells ₺2.400.000 of bread; materials and waste 50% of the sales in a bad
 * year (half the volume: more unsold bread, no bulk price), 40% in an ordinary one, 35% in a good one; rent ₺360.000
 * and staff ₺480.000 always; energy ₺120.000 for the ovens + 5% of the sales; other costs ₺100.000 + 1⅔–3⅓% of the
 * sales (packaging, card fees, wear). Bad −₺540.000, ordinary +₺200.000, good +₺980.000 (tests/econ-v2-shop2.test.ts).
 */
const BAKERY_SHOP: Tier = {
  sales: 8,
  unitPrice: 0.00004,
  materials: { rate: [0.5, 0.4, 0.35] },
  rent: 1.2,
  staff: 1.6,
  energy: { fixed: 0.4, rate: 0.05 },
  other: { fixed: 1 / 3, rate: [1 / 60, 0.025, 1 / 30] },
  capacity: 1.6,
  staffShare: 0.55,
  cover: 0.6,
  fitOut: 3,
  workingCapital: 1,
};

const T = (t: Omit<Tier, 'cover' | 'unitPrice'> & Partial<Pick<Tier, 'cover' | 'unitPrice'>>, unitPrice: number, cover = 0): Tier => ({ cover, ...t, unitPrice: t.unitPrice ?? unitPrice });

export const BIZ_KINDS: Record<string, BizKind> = {
  // ---- the six small businesses (side-business.ts), each with its own cost structure
  bakery: {
    id: 'bakery',
    unit: ['loaf', 'ekmek'],
    elasticity: 1.2,
    tiers: [
      // home baking: no rent, no staff; the kitchen's gas and the boxes
      T({ sales: 1.2, materials: { rate: [0.45, 0.4, 0.38] }, rent: 0, staff: 0, energy: { fixed: 0.04, rate: 0.03 }, other: { fixed: 0.04, rate: [0.02, 0.02, 0.025] }, capacity: 1.5, staffShare: 0, fitOut: 0, workingCapital: 0.05, unitPrice: 0.002 }, 0.002),
      // catering: a rented kitchen slot and a helper
      T({ sales: 3.2, materials: { rate: [0.45, 0.4, 0.37] }, rent: 0.15, staff: 0.45, energy: { fixed: 0.08, rate: 0.04 }, other: { fixed: 0.08, rate: [0.02, 0.025, 0.03] }, capacity: 1.5, staffShare: 0.3, fitOut: 0.6, workingCapital: 0.25, unitPrice: 0.01 }, 0.01, 0.35),
      // a real shop: rent, staff, ovens, capacity all change together (Doruk's table)
      BAKERY_SHOP,
      T({ sales: 16, materials: { rate: [0.48, 0.38, 0.33] }, rent: 2, staff: 3.6, energy: { fixed: 0.8, rate: 0.05 }, other: { fixed: 0.6, rate: [0.02, 0.025, 0.03] }, capacity: 1.6, staffShare: 0.7, fitOut: 5, workingCapital: 2 }, 0.00004, 0.9),
    ],
  },
  stall: {
    id: 'stall',
    unit: ['basket', 'file'],
    elasticity: 1.6,
    tiers: [
      T({ sales: 1.6, materials: { rate: [0.65, 0.6, 0.58] }, rent: 0.05, staff: 0, energy: { fixed: 0.01, rate: 0.005 }, other: { fixed: 0.03, rate: [0.03, 0.03, 0.035] }, capacity: 1.4, staffShare: 0, fitOut: 0, workingCapital: 0.1 }, 0.0005),
      T({ sales: 3.6, materials: { rate: [0.65, 0.6, 0.58] }, rent: 0.12, staff: 0.35, energy: { fixed: 0.02, rate: 0.005 }, other: { fixed: 0.06, rate: [0.03, 0.03, 0.035] }, capacity: 1.5, staffShare: 0.3, fitOut: 0.6, workingCapital: 0.3 }, 0.0005, 0.35),
      T({ sales: 7.5, materials: { rate: [0.65, 0.6, 0.58] }, rent: 0.6, staff: 0.9, energy: { fixed: 0.1, rate: 0.01 }, other: { fixed: 0.15, rate: [0.025, 0.03, 0.035] }, capacity: 1.5, staffShare: 0.4, fitOut: 1.5, workingCapital: 0.8 }, 0.0005, 0.6),
      T({ sales: 16, materials: { rate: [0.6, 0.55, 0.53] }, rent: 1.2, staff: 2.8, energy: { fixed: 0.25, rate: 0.01 }, other: { fixed: 0.35, rate: [0.025, 0.03, 0.035] }, capacity: 1.5, staffShare: 0.6, fitOut: 3, workingCapital: 1.6 }, 0.0005, 0.9),
    ],
  },
  crafts: {
    id: 'crafts',
    unit: ['piece', 'parça'],
    elasticity: 1.1,
    tiers: [
      // an online shop: the platform's commission instead of rent
      T({ sales: 1.0, materials: { rate: [0.35, 0.3, 0.28] }, rent: 0, staff: 0, energy: { fixed: 0.01 }, other: { fixed: 0.02, rate: 0.12 }, capacity: 1.2, staffShare: 0, fitOut: 0, workingCapital: 0.05 }, 0.0015),
      T({ sales: 2.6, materials: { rate: [0.35, 0.3, 0.28] }, rent: 0.1, staff: 0.3, energy: { fixed: 0.02 }, other: { fixed: 0.05, rate: 0.12 }, capacity: 1.3, staffShare: 0.3, fitOut: 0.6, workingCapital: 0.2 }, 0.0015, 0.35),
      T({ sales: 5, materials: { rate: [0.35, 0.3, 0.28] }, rent: 0.45, staff: 1.2, energy: { fixed: 0.06, rate: 0.01 }, other: { fixed: 0.15, rate: 0.1 }, capacity: 1.4, staffShare: 0.45, fitOut: 1.5, workingCapital: 0.6 }, 0.0015, 0.6),
      T({ sales: 11, materials: { rate: [0.35, 0.3, 0.28] }, rent: 1, staff: 3, energy: { fixed: 0.15, rate: 0.01 }, other: { fixed: 0.4, rate: 0.1 }, capacity: 1.5, staffShare: 0.6, fitOut: 3, workingCapital: 1.2 }, 0.0015, 0.9),
    ],
  },
  tutor: {
    id: 'tutor',
    unit: ['lesson', 'ders'],
    elasticity: 0.9,
    tiers: [
      // lessons at the kitchen table or the pupil's home: no rent, no ovens; the hours are the limit
      T({ sales: 0.55, materials: { rate: 0.03 }, rent: 0, staff: 0, energy: {}, other: { fixed: 0.02, rate: 0.02 }, capacity: 1.3, staffShare: 0, fitOut: 0, workingCapital: 0.02 }, 0.0033),
      T({ sales: 1.1, materials: { rate: 0.03 }, rent: 0, staff: 0, energy: {}, other: { fixed: 0.04, rate: 0.02 }, capacity: 1.3, staffShare: 0, fitOut: 0.6, workingCapital: 0.05 }, 0.0033),
      // a study centre: now there is a rent, teachers and bills
      T({ sales: 4, materials: { rate: 0.05 }, rent: 0.6, staff: 1.5, energy: { fixed: 0.08 }, other: { fixed: 0.15, rate: 0.03 }, capacity: 1.4, staffShare: 0.6, fitOut: 1.5, workingCapital: 0.5 }, 0.0033, 0.6),
      T({ sales: 9, materials: { rate: 0.05 }, rent: 1.1, staff: 4.2, energy: { fixed: 0.15 }, other: { fixed: 0.3, rate: 0.03 }, capacity: 1.4, staffShare: 0.75, fitOut: 3, workingCapital: 1.2 }, 0.0033, 0.9),
    ],
  },
  repair: {
    id: 'repair',
    unit: ['repair', 'tamir'],
    elasticity: 1.0,
    tiers: [
      T({ sales: 1.0, materials: { rate: [0.35, 0.3, 0.28] }, rent: 0, staff: 0, energy: { fixed: 0.03, rate: 0.02 }, other: { fixed: 0.03, rate: 0.02 }, capacity: 1.4, staffShare: 0, fitOut: 0, workingCapital: 0.05 }, 0.004),
      T({ sales: 2.6, materials: { rate: [0.35, 0.3, 0.28] }, rent: 0.2, staff: 0.5, energy: { fixed: 0.06, rate: 0.02 }, other: { fixed: 0.06, rate: 0.02 }, capacity: 1.4, staffShare: 0.3, fitOut: 0.6, workingCapital: 0.25 }, 0.004, 0.35),
      T({ sales: 6, materials: { rate: [0.35, 0.3, 0.28] }, rent: 0.6, staff: 1.8, energy: { fixed: 0.15, rate: 0.02 }, other: { fixed: 0.2, rate: [0.02, 0.025, 0.03] }, capacity: 1.5, staffShare: 0.5, fitOut: 1.5, workingCapital: 0.7 }, 0.004, 0.6),
      T({ sales: 13, materials: { rate: [0.35, 0.3, 0.28] }, rent: 1.2, staff: 4.6, energy: { fixed: 0.3, rate: 0.02 }, other: { fixed: 0.5, rate: 0.025 }, capacity: 1.5, staffShare: 0.7, fitOut: 3, workingCapital: 1.4 }, 0.004, 0.9),
    ],
  },
  plants: {
    id: 'plants',
    unit: ['plant', 'fide'],
    elasticity: 1.3,
    tiers: [
      T({ sales: 1.0, materials: { rate: [0.42, 0.38, 0.36] }, rent: 0, staff: 0, energy: { fixed: 0.03, rate: 0.03 }, other: { fixed: 0.03, rate: 0.02 }, capacity: 1.4, staffShare: 0, fitOut: 0, workingCapital: 0.05 }, 0.0002),
      T({ sales: 2.6, materials: { rate: [0.42, 0.38, 0.36] }, rent: 0.15, staff: 0.4, energy: { fixed: 0.06, rate: 0.03 }, other: { fixed: 0.05, rate: 0.02 }, capacity: 1.4, staffShare: 0.3, fitOut: 0.6, workingCapital: 0.25 }, 0.0002, 0.35),
      T({ sales: 5.5, materials: { rate: [0.42, 0.38, 0.36] }, rent: 0.5, staff: 1.4, energy: { fixed: 0.15, rate: 0.03 }, other: { fixed: 0.15, rate: 0.025 }, capacity: 1.5, staffShare: 0.45, fitOut: 1.5, workingCapital: 0.6 }, 0.0002, 0.6),
      T({ sales: 12, materials: { rate: [0.42, 0.38, 0.36] }, rent: 1.2, staff: 3.2, energy: { fixed: 0.3, rate: 0.03 }, other: { fixed: 0.4, rate: 0.025 }, capacity: 1.5, staffShare: 0.65, fitOut: 3, workingCapital: 1.3 }, 0.0002, 0.9),
    ],
  },
  // ---- trade shops (opened from a career, shop-owner.ts; the small sizes are the corner they can shrink back to)
  butcher: {
    id: 'butcher',
    unit: ['kilo of meat', 'kilo et'],
    elasticity: 1.4,
    tiers: [
      T({ sales: 3, materials: { rate: [0.78, 0.74, 0.72] }, rent: 0.15, staff: 0, energy: { fixed: 0.05, rate: 0.01 }, other: { fixed: 0.05, rate: 0.012 }, capacity: 1.4, staffShare: 0, fitOut: 0.3, workingCapital: 0.2 }, 0.0017),
      T({ sales: 6, materials: { rate: [0.78, 0.74, 0.72] }, rent: 0.5, staff: 0.3, energy: { fixed: 0.15, rate: 0.01 }, other: { fixed: 0.1, rate: 0.012 }, capacity: 1.4, staffShare: 0.3, fitOut: 0.8, workingCapital: 0.4 }, 0.0017, 0.35),
      T({ sales: 14, materials: { rate: [0.78, 0.74, 0.72] }, rent: 1, staff: 1.2, energy: { fixed: 0.35, rate: 0.01 }, other: { fixed: 0.25, rate: [0.01, 0.012, 0.015] }, capacity: 1.6, staffShare: 0.5, fitOut: 2.5, workingCapital: 1.2 }, 0.0017, 0.6),
      T({ sales: 26, materials: { rate: [0.76, 0.72, 0.7] }, rent: 1.6, staff: 2.4, energy: { fixed: 0.6, rate: 0.01 }, other: { fixed: 0.45, rate: 0.012 }, capacity: 1.6, staffShare: 0.65, fitOut: 4, workingCapital: 2.2 }, 0.0017, 0.9),
    ],
  },
  doner: {
    id: 'doner',
    unit: ['portion', 'porsiyon'],
    elasticity: 1.3,
    tiers: [
      T({ sales: 2, materials: { rate: [0.5, 0.45, 0.42] }, rent: 0.2, staff: 0, energy: { fixed: 0.05, rate: 0.04 }, other: { fixed: 0.05, rate: 0.025 }, capacity: 1.4, staffShare: 0, fitOut: 0.3, workingCapital: 0.1 }, 0.0005),
      T({ sales: 4, materials: { rate: [0.5, 0.45, 0.42] }, rent: 0.45, staff: 0.5, energy: { fixed: 0.12, rate: 0.04 }, other: { fixed: 0.1, rate: 0.025 }, capacity: 1.4, staffShare: 0.3, fitOut: 0.8, workingCapital: 0.3 }, 0.0005, 0.35),
      T({ sales: 9, materials: { rate: [0.5, 0.45, 0.42] }, rent: 1, staff: 1.5, energy: { fixed: 0.3, rate: 0.04 }, other: { fixed: 0.25, rate: [0.02, 0.025, 0.03] }, capacity: 1.6, staffShare: 0.5, fitOut: 2.5, workingCapital: 0.8 }, 0.0005, 0.6),
      T({ sales: 18, materials: { rate: [0.48, 0.43, 0.4] }, rent: 1.8, staff: 4.2, energy: { fixed: 0.5, rate: 0.04 }, other: { fixed: 0.5, rate: 0.025 }, capacity: 1.6, staffShare: 0.7, fitOut: 4, workingCapital: 1.6 }, 0.0005, 0.9),
    ],
  },
  jeweler: {
    id: 'jeweler',
    unit: ['piece', 'parça'],
    elasticity: 1.5,
    tiers: [
      T({ sales: 4, materials: { rate: [0.86, 0.84, 0.83] }, rent: 0.1, staff: 0, energy: { fixed: 0.01 }, other: { fixed: 0.08, rate: 0.005 }, capacity: 1.4, staffShare: 0, fitOut: 0.3, workingCapital: 0.8 }, 0.05),
      T({ sales: 8, materials: { rate: [0.86, 0.84, 0.83] }, rent: 0.5, staff: 0.3, energy: { fixed: 0.02 }, other: { fixed: 0.2, rate: 0.005 }, capacity: 1.4, staffShare: 0.3, fitOut: 0.8, workingCapital: 1.6 }, 0.05, 0.35),
      // the stock is gold: a big working capital, thin margins, a big volume
      T({ sales: 20, materials: { rate: [0.86, 0.84, 0.83] }, rent: 1.2, staff: 0.9, energy: { fixed: 0.05 }, other: { fixed: 0.4, rate: 0.005 }, capacity: 1.6, staffShare: 0.45, fitOut: 2, workingCapital: 4 }, 0.05, 0.6),
      T({ sales: 40, materials: { rate: [0.85, 0.83, 0.82] }, rent: 2, staff: 2, energy: { fixed: 0.1 }, other: { fixed: 0.8, rate: 0.005 }, capacity: 1.6, staffShare: 0.6, fitOut: 3.5, workingCapital: 8 }, 0.05, 0.9),
    ],
  },
  salon: {
    id: 'salon',
    unit: ['haircut', 'tıraş'],
    elasticity: 0.9,
    tiers: [
      T({ sales: 0.8, materials: { rate: [0.12, 0.1, 0.09] }, rent: 0, staff: 0, energy: { fixed: 0.02, rate: 0.02 }, other: { fixed: 0.03, rate: 0.02 }, capacity: 1.3, staffShare: 0, fitOut: 0.2, workingCapital: 0.03 }, 0.0013),
      T({ sales: 2.2, materials: { rate: [0.12, 0.1, 0.09] }, rent: 0.3, staff: 0.5, energy: { fixed: 0.05, rate: 0.02 }, other: { fixed: 0.06, rate: 0.02 }, capacity: 1.3, staffShare: 0.3, fitOut: 0.6, workingCapital: 0.15 }, 0.0013, 0.35),
      T({ sales: 4.5, materials: { rate: [0.12, 0.1, 0.09] }, rent: 0.6, staff: 1.6, energy: { fixed: 0.12, rate: 0.02 }, other: { fixed: 0.15, rate: 0.02 }, capacity: 1.4, staffShare: 0.55, fitOut: 1.5, workingCapital: 0.4 }, 0.0013, 0.6),
      T({ sales: 9, materials: { rate: [0.12, 0.1, 0.09] }, rent: 1.2, staff: 4.2, energy: { fixed: 0.25, rate: 0.02 }, other: { fixed: 0.3, rate: 0.02 }, capacity: 1.4, staffShare: 0.75, fitOut: 3, workingCapital: 0.9 }, 0.0013, 0.9),
    ],
  },
  cafe: {
    id: 'cafe',
    unit: ['glass of tea', 'bardak çay'],
    elasticity: 1.2,
    tiers: [
      T({ sales: 1.2, materials: { rate: [0.35, 0.3, 0.28] }, rent: 0.1, staff: 0, energy: { fixed: 0.05, rate: 0.03 }, other: { fixed: 0.03, rate: 0.02 }, capacity: 1.4, staffShare: 0, fitOut: 0.2, workingCapital: 0.05 }, 0.00005),
      T({ sales: 2, materials: { rate: [0.35, 0.3, 0.28] }, rent: 0.3, staff: 0.2, energy: { fixed: 0.1, rate: 0.03 }, other: { fixed: 0.06, rate: 0.02 }, capacity: 1.4, staffShare: 0.3, fitOut: 0.6, workingCapital: 0.15 }, 0.00005, 0.35),
      T({ sales: 4, materials: { rate: [0.35, 0.3, 0.28] }, rent: 0.7, staff: 0.9, energy: { fixed: 0.25, rate: 0.03 }, other: { fixed: 0.15, rate: 0.02 }, capacity: 1.6, staffShare: 0.5, fitOut: 1.5, workingCapital: 0.4 }, 0.00005, 0.6),
      T({ sales: 8, materials: { rate: [0.35, 0.3, 0.28] }, rent: 1.2, staff: 2, energy: { fixed: 0.4, rate: 0.03 }, other: { fixed: 0.3, rate: 0.02 }, capacity: 1.6, staffShare: 0.65, fitOut: 3, workingCapital: 0.8 }, 0.00005, 0.9),
    ],
  },
  workshop: {
    id: 'workshop',
    unit: ['order', 'sipariş'],
    elasticity: 1.0,
    tiers: [
      T({ sales: 1.1, materials: { rate: [0.4, 0.35, 0.33] }, rent: 0, staff: 0, energy: { fixed: 0.03, rate: 0.03 }, other: { fixed: 0.03, rate: 0.02 }, capacity: 1.4, staffShare: 0, fitOut: 0.2, workingCapital: 0.05 }, 0.01),
      T({ sales: 2.5, materials: { rate: [0.4, 0.35, 0.33] }, rent: 0.25, staff: 0.4, energy: { fixed: 0.06, rate: 0.03 }, other: { fixed: 0.06, rate: 0.02 }, capacity: 1.4, staffShare: 0.3, fitOut: 0.6, workingCapital: 0.2 }, 0.01, 0.35),
      T({ sales: 5.5, materials: { rate: [0.4, 0.35, 0.33] }, rent: 0.6, staff: 1.4, energy: { fixed: 0.15, rate: 0.03 }, other: { fixed: 0.15, rate: 0.02 }, capacity: 1.5, staffShare: 0.5, fitOut: 1.5, workingCapital: 0.6 }, 0.01, 0.6),
      T({ sales: 11, materials: { rate: [0.4, 0.35, 0.33] }, rent: 1.1, staff: 3.2, energy: { fixed: 0.3, rate: 0.03 }, other: { fixed: 0.35, rate: 0.02 }, capacity: 1.5, staffShare: 0.7, fitOut: 3, workingCapital: 1.1 }, 0.01, 0.9),
    ],
  },
  // a doctor's, dentist's, lawyer's or psychologist's own practice: few materials, expensive staff and insurance.
  // Denge-2 (2026-12-15): before, a practice kept 86% of every lira of sales against fixed bills of a fifth of an ordinary
  // year (break-even at 30% of the customers), so it never lost money, not even in a slump, and an ordinary year paid
  // 12–15 col after tax against a specialist's salary of about 8 col (TR sim: 99% of doctor and lawyer lives owned one,
  // 0 loss years). A clinic's costs are mostly fixed: nurses, a secretary, an assistant, the equipment lease, insurance
  // and the accountant are due whether the waiting room is full or not. Now the fixed bills are three fifths of an
  // ordinary year's sales (break-even at about 70% of the customers): a slump loses money, an ordinary year at a settled
  // name pays a little above the salary (TR doctor ≈ ₺3.0M a year on average against a specialist's ≈ ₺2.5M), a good year
  // much more, and the fit-out and the till cost twice what they did (₺2.6M for a doctor in TR).
  practice: {
    id: 'practice',
    unit: ['visit', 'muayene'],
    elasticity: 0.8,
    tiers: [
      T({ sales: 4, materials: { rate: 0.08 }, rent: 0.35, staff: 0.8, energy: { fixed: 0.06, rate: 0.01 }, other: { fixed: 0.6, rate: 0.04 }, capacity: 1.3, staffShare: 0, fitOut: 0.8, workingCapital: 0.4 }, 0.005),
      T({ sales: 11.5, materials: { rate: 0.08 }, rent: 0.8, staff: 4, energy: { fixed: 0.15, rate: 0.01 }, other: { fixed: 1.8, rate: 0.04 }, capacity: 1.4, staffShare: 0.2, fitOut: 2.5, workingCapital: 1 }, 0.005, 0.6),
      T({ sales: 31.5, materials: { rate: [0.1, 0.08, 0.08] }, rent: 1.5, staff: 13, energy: { fixed: 0.4, rate: 0.01 }, other: { fixed: 4.1, rate: 0.04 }, capacity: 1.5, staffShare: 0.35, fitOut: 6, workingCapital: 2.5 }, 0.005, 1),
      T({ sales: 63, materials: { rate: [0.1, 0.08, 0.08] }, rent: 2.8, staff: 27, energy: { fixed: 0.8, rate: 0.01 }, other: { fixed: 8.2, rate: 0.04 }, capacity: 1.5, staffShare: 0.6, fitOut: 11, workingCapital: 5 }, 0.005, 1.5),
    ],
  },
  pharmacy: {
    id: 'pharmacy',
    unit: ['prescription', 'reçete'],
    elasticity: 0.6,
    tiers: [
      T({ sales: 10, materials: { rate: 0.76 }, rent: 0.5, staff: 0.5, energy: { fixed: 0.05 }, other: { fixed: 0.2, rate: 0.01 }, capacity: 1.3, staffShare: 0.2, fitOut: 1, workingCapital: 1 }, 0.001),
      T({ sales: 25, materials: { rate: 0.76 }, rent: 1, staff: 1.5, energy: { fixed: 0.1 }, other: { fixed: 0.3, rate: 0.01 }, capacity: 1.3, staffShare: 0.3, fitOut: 2, workingCapital: 2 }, 0.001, 0.6),
      T({ sales: 45, materials: { rate: [0.77, 0.76, 0.75] }, rent: 1.2, staff: 2.4, energy: { fixed: 0.15 }, other: { fixed: 0.4, rate: 0.01 }, capacity: 1.4, staffShare: 0.5, fitOut: 3, workingCapital: 4 }, 0.001, 1),
      T({ sales: 80, materials: { rate: [0.77, 0.76, 0.75] }, rent: 2, staff: 5, energy: { fixed: 0.3 }, other: { fixed: 0.8, rate: 0.01 }, capacity: 1.4, staffShare: 0.65, fitOut: 5, workingCapital: 7 }, 0.001, 1.5),
    ],
  },
};

/** Where the shop is: the footfall and the neighbourhood's purchasing power, and the rent that goes with them. */
export type Spot = 'corner' | 'street' | 'centre';
export const SPOTS: Record<Spot, { demand: number; rent: number; label: Pair }> = {
  corner: { demand: 0.88, rent: 0.75, label: ['a corner of a quiet neighbourhood', 'sakin bir mahallenin köşesi'] },
  street: { demand: 1, rent: 1, label: ['the high street', 'ana cadde'] },
  centre: { demand: 1.18, rent: 1.5, label: ['the busy centre', 'kalabalık çarşı'] },
};
/** The price set: the realised price against the list price. Volume answers it through the kind's elasticity. */
export type PriceLevel = 'low' | 'list' | 'high';
export const PRICES: Record<PriceLevel, number> = { low: 0.92, list: 1, high: 1.08 };

/** Loyalty: regulars come back. +LOYALTY_STEP of demand a year open, up to LOYALTY_MAX. */
export const LOYALTY_STEP = 0.015;
export const LOYALTY_MAX = 0.12;
/** Income tax on a year's positive result above the exemption (years of cost of living): small home trades pay none. */
export const BIZ_TAX = 0.2;
export const TAX_FREE = 0.5;
/**
 * Cutting staff saves this share of the staff bill and carries this share of their capacity, and the service suffers:
 * the name loses `rep` points a year while the staff stay cut (side-business.ts). V2.1 (2026-12-17, task 4.1): before,
 * cutting the staff cost nothing but capacity, and a bakery rarely sells at its capacity (1.6× an ordinary year), so the
 * "badly run" shop (staff cut, low prices) beat the well-run one: GPT setup, 50 seeds, 10 years, median net worth
 * ₺2,50 Mn against ₺2,29 Mn, 39/50 above the salaried foreman. Queues, slower service and tired staff cost regulars:
 * with 5 a year the name of a full-time owner who keeps the staff cut settles near 21 instead of 62 (a third fewer
 * customers after a few years); 3 a year still left the cut garage ahead of the full one (2,75 Mn against 2,38 Mn).
 */
export const LEAN = { cost: 0.6, capacity: 0.6, rep: 5 } as const;
/**
 * V2.1 (task 4.2): a partner who works in the shop takes the place of hired help worth what a stand-in for the owner
 * costs (the tier's `cover`: one master's working year), never more than the staff bill; their pay is their share of
 * the profit. Before, a working partner added no capacity next to a full-time owner (the hours were capped at a full
 * day), the full staff bill was still paid, and the partner took half the profit: the shared bakery paid the player half
 * of a one-master shop for a full-time job (GPT: 0/50 above the salaried foreman). A share of the staff bill would be
 * wrong for a practice, whose staff are nurses and a secretary, not a second doctor.
 */
export const partnerSaving = (t: Pick<Tier, 'cover' | 'staff'>) => Math.min(t.staff, t.cover);
/** Overdue bills: suppliers deliver less (capacity ×) and charge a penalty rate on what is overdue. */
export const OVERDUE = { capacity: 0.8, rate: 0.25 } as const;
/** Business loans: equipment and working capital, a fixed yearly instalment. */
export const BIZ_LOAN = { rate: 0.12, years: 4 } as const;
/** Deferring a payment once (suppliers and landlord): a fee on the amount, one more year. */
export const DEFER_FEE = 0.1;

// ------------------------------------------------------------------ arithmetic

/** A curve's rate at volume v (linear between 0.5, 1 and 1.5; flat outside). */
export function rateAt(rate: number | Curve | undefined, v: number): number {
  if (rate === undefined) return 0;
  if (typeof rate === 'number') return rate;
  const [a, b, c] = rate;
  if (v <= 0.5) return a;
  if (v <= 1) return a + (b - a) * ((v - 0.5) / 0.5);
  if (v <= 1.5) return b + (c - b) * ((v - 1) / 0.5);
  return c;
}
/** A cost line in game money: the fixed part plus the rate of the sales at list price. */
export const lineCost = (line: CostLine, listSales: number, v: number, col: number): number => (line.fixed ?? 0) * col + rateAt(line.rate, v) * listSales;

export interface DemandIn {
  /** The name around town, 0–100 (1× at 50). */
  rep: number;
  /** The local market and the competition (1 = as when it opened; 0.5–1.5). */
  market: number;
  /** The year's economy: the one demand shock (1 = ordinary). */
  luck: number;
  spot?: Spot;
  price?: PriceLevel;
  /** Years open (regulars). */
  years?: number;
}
/** The year's demand as a volume index. The shock (luck) is applied here once and nowhere else. */
export function demandIndex(k: BizKind, d: DemandIn): number {
  const name = 0.5 + d.rep / 100;
  const spot = SPOTS[d.spot ?? 'street'].demand;
  const price = Math.pow(PRICES[d.price ?? 'list'], -k.elasticity);
  const loyal = 1 + Math.min(LOYALTY_MAX, LOYALTY_STEP * Math.max(0, d.years ?? 0));
  return Math.max(0, name * spot * price * loyal * d.market * d.luck);
}

export interface CapacityIn {
  /** The owner's hours (1 = full time; 0.35 beside a full-time job). */
  hours: number;
  /** Staff cut to the bone (shop-owner.ts "cut staff"). */
  lean?: boolean;
  /** Overdue bills: the suppliers deliver less. */
  overdue?: boolean;
  /** A partner who works in the shop adds hours. */
  partnerHours?: number;
}
export function capacityIndex(t: Tier, c: CapacityIn): number {
  const staff = t.staffShare * (c.lean ? LEAN.capacity : 1);
  const hours = Math.min(1, Math.max(0, c.hours + (c.partnerHours ?? 0)));
  const extra = c.hours > 1 ? 1 + (c.hours - 1) * 0.5 : 1;
  return t.capacity * (staff + (1 - t.staffShare) * hours) * extra * (c.overdue ? OVERDUE.capacity : 1);
}

/** One year's profit and loss (game money, rounded per line, so the lines add up to the lira). */
export interface Pnl {
  demand: number;
  capacity: number;
  /** Volume sold (index). */
  v: number;
  units: number;
  price: number;
  revenue: number;
  materials: number;
  rent: number;
  staff: number;
  energy: number;
  other: number;
  /** A manager for the owner's missing hours. */
  cover: number;
  /** Revenue less every operating cost: can be negative. */
  operating: number;
  interest: number;
  tax: number;
  /** After interest and tax. */
  result: number;
}

export interface PnlIn {
  tier: Tier;
  col: number;
  demand: number;
  capacity: number;
  hours: number;
  price?: PriceLevel;
  spot?: Spot;
  lean?: boolean;
  /** Interest on the loans and on overdue bills (game money). */
  interest?: number;
  /** Override the tax rate (Doruk's examples are untaxed). */
  taxRate?: number;
  /** Scale of the whole shop (a practice for a better-paid profession). */
  scale?: number;
  /** A partner works in the shop: they take the place of hired help (partnerSaving). */
  partnerWorks?: boolean;
}
export function yearPnl(i: PnlIn): Pnl {
  const t = i.tier;
  const scale = i.scale ?? 1;
  const unit = i.col * scale;
  const v = Math.max(0, Math.min(i.demand, i.capacity));
  const list = t.sales * v * unit; // sales at list price: the volume's cost base
  const realised = PRICES[i.price ?? 'list'];
  const revenue = Math.round(list * realised);
  const materials = Math.round(lineCost(t.materials, list, v, unit));
  const rent = Math.round(t.rent * SPOTS[i.spot ?? 'street'].rent * unit);
  const staff = Math.round(Math.max(0, t.staff * (i.lean ? LEAN.cost : 1) - (i.partnerWorks ? partnerSaving(t) : 0)) * unit);
  const energy = Math.round(lineCost(t.energy, list, v, unit));
  const other = Math.round(lineCost(t.other, list, v, unit));
  const cover = Math.round(t.cover * Math.max(0, 1 - i.hours) * i.col);
  const operating = revenue - materials - rent - staff - energy - other - cover;
  const interest = Math.round(i.interest ?? 0);
  const rate = i.taxRate ?? BIZ_TAX;
  const tax = Math.round(rate * Math.max(0, operating - interest - TAX_FREE * i.col));
  const unitPrice = t.unitPrice * unit * realised;
  return {
    demand: i.demand,
    capacity: i.capacity,
    v,
    units: unitPrice > 0 ? Math.round(list / (t.unitPrice * unit)) : 0,
    price: unitPrice,
    revenue,
    materials,
    rent,
    staff,
    energy,
    other,
    cover,
    operating,
    interest,
    tax,
    result: operating - interest - tax,
  };
}

/** The year's cash (game money). opening + receipts − payments = closing; an unpaid rest is the financing gap. */
export interface CashYear {
  opening: number;
  /** Receipts: the sales, a loan paid out to the shop, capital from the owner's household, family help, a partner. */
  revenue: number;
  loanIn: number;
  capitalIn: number;
  /** Payments: every operating cost, interest and tax (the P&L), loan principal, bills overdue from last year. */
  costs: number;
  principal: number;
  arrears: number;
  /** The owner's own wage (only what the till could pay), the payout to the owner and to the partner. */
  wage: number;
  toOwner: number;
  toPartner: number;
  /** Repaid to a relative who lent to the shop. */
  familyRepay: number;
  closing: number;
  /** What the till could not pay: bills now due next year (the financing gap). */
  gap: number;
}

export type Payout = 'keep' | 'normal' | 'max';
export interface CashIn {
  opening: number;
  pnl: Pnl;
  loanIn?: number;
  capitalIn?: number;
  principal?: number;
  /** Bills left unpaid last year, due now. */
  arrears?: number;
  /** The owner's wage asked (yearly, game money); paid only from what is left after the payments due. */
  wage?: number;
  payout?: Payout;
  /** The till's reserve: working capital + next year's instalment (game money). */
  reserve: number;
  /** The owner family's share of the payout (1 = all of it). */
  share?: number;
  /** A relative's loan to the shop: this year's instalment (paid before any payout). */
  familyDue?: number;
}

/**
 * The cash year. Payments due come first (costs, interest, tax, principal, last year's arrears); then a relative's
 * instalment, then the owner's wage, then the payout by the policy, each only from what is really in the till.
 * Nothing is paid out of a till below its reserve (keep), or of a till in the red.
 */
export function cashYear(i: CashIn): CashYear {
  const costs = i.pnl.revenue - i.pnl.result; // every P&L line except the revenue
  const loanIn = Math.round(i.loanIn ?? 0);
  const capitalIn = Math.round(i.capitalIn ?? 0);
  const principal = Math.round(i.principal ?? 0);
  const arrears = Math.round(i.arrears ?? 0);
  let till = i.opening + i.pnl.revenue + loanIn + capitalIn - costs - principal - arrears;
  const out: CashYear = { opening: i.opening, revenue: i.pnl.revenue, loanIn, capitalIn, costs, principal, arrears, wage: 0, toOwner: 0, toPartner: 0, familyRepay: 0, closing: 0, gap: 0 };
  if (till < 0) {
    out.gap = -till;
    out.closing = 0;
    return out;
  }
  const fam = Math.min(till, Math.round(i.familyDue ?? 0));
  out.familyRepay = fam;
  till -= fam;
  // the owner's wage: only from what is above a minimal float (a tenth of the reserve), never into the red
  const float = Math.round(i.reserve * 0.1);
  const wage = Math.max(0, Math.min(Math.round(i.wage ?? 0), till - float));
  out.wage = wage;
  till -= wage;
  const policy = i.payout ?? 'normal';
  const keep = policy === 'keep' ? Infinity : policy === 'max' ? float : i.reserve;
  const free = Math.max(0, till - keep);
  if (free > 0) {
    const share = Math.max(0, Math.min(1, i.share ?? 1));
    out.toOwner = Math.round(free * share);
    out.toPartner = Math.round(free) - out.toOwner;
    till -= out.toOwner + out.toPartner;
  }
  out.closing = Math.round(till);
  return out;
}

/** Checks the identity: opening + receipts − payments = closing (− the gap, which is a payment not made). */
export const cashBalances = (k: CashYear): boolean =>
  k.opening + k.revenue + k.loanIn + k.capitalIn - k.costs - k.principal - k.arrears - k.familyRepay - k.wage - k.toOwner - k.toPartner + k.gap === k.closing;

/** The yearly instalment of a loan (annuity). */
export const annuity = (amount: number, rate: number, years: number) => (amount <= 0 ? 0 : Math.round((amount * rate) / (1 - Math.pow(1 + rate, -years))));

/** The two biggest reasons the result moved from `prev` to `cur` (keys only; the content writes them out). */
export type Reason = 'demandUp' | 'demandDown' | 'capacity' | 'fixed' | 'interest' | 'price' | 'margin' | 'steady';
export function twoReasons(cur: Pnl, prev: Pnl | undefined, listNormal: number): Reason[] {
  const r: [Reason, number][] = [];
  const base = prev ?? { ...cur, v: 1, demand: 1, revenue: listNormal, materials: 0, rent: cur.rent, staff: cur.staff, interest: cur.interest, price: cur.price };
  const dv = cur.v - base.v;
  // Play test 2026-12-15 (item 11): at the shop's capacity the sales stayed the same to the lira for years while the
  // card said "more customers" one year and "fewer" the next. The volume sold says something about the customers only
  // when the shop could serve them all; a capped year is about the hands, and an unchanged volume names no change.
  const capped = cur.demand > cur.capacity * 1.02;
  // the volume's effect at the year's margin (about half the sales stay after the variable costs)
  if (!capped && Math.abs(dv) > 0.005) r.push([dv > 0 ? 'demandUp' : 'demandDown', Math.abs(dv) * listNormal * 0.5]);
  if (capped) r.push(['capacity', Math.max(cur.demand - cur.capacity, Math.abs(dv)) * listNormal * 0.5]);
  const fixedNow = cur.rent + cur.staff;
  r.push(['fixed', cur.revenue < fixedNow * 2 ? fixedNow * 0.6 : Math.abs(fixedNow - (base.rent + base.staff))]);
  r.push(['interest', Math.abs(cur.interest - (prev?.interest ?? 0))]);
  r.sort((a, b) => b[1] - a[1]);
  const named = r.filter((x) => x[1] > 0.5).slice(0, 2).map((x) => x[0]);
  return named.length ? named : ['steady'];
}

/** A business kind id (content/base/side-business.ts BizKindId). */
export type BizKindIdLike = 'stall' | 'crafts' | 'tutor' | 'bakery' | 'repair' | 'plants' | 'butcher' | 'doner' | 'jeweler' | 'salon' | 'cafe' | 'workshop' | 'practice' | 'pharmacy';

/**
 * The family's business history (GameState.bizHistory, optional; older saves have none): only what really happened in the
 * save, for the next generation's decision (shop-owner.ts "the old shop is for rent again") and the reports.
 */
export interface BizHistoryEntry {
  y: number;
  by: string;
  byId: string;
  kind: BizKindIdLike;
  level: number;
  job?: string;
  how: 'opened' | 'sold' | 'closed' | 'liquidated' | 'familyLoan' | 'familyGift' | 'partner' | 'gap' | 'inherited';
  /** Money: what the family got (+) or still owed (−) at a closing, or the help given. */
  amt?: number;
  /** A relative who helped (name). */
  who?: string;
  city?: string;
  /** Years it ran. */
  years?: number;
}
