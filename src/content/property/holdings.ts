import type { Ctx, ForSale, InheritCash } from '../types';
import type { GameState, Mortgage, Player } from '../../engine/types';
import { getCountry } from '../../engine/world';
import { HOME_GROWTH, HOME_UPKEEP, canBorrow, creditIncome, mortgagePayoff, newMortgage } from '../../engine/economy';
import { BUILDING_SHARE, MAINTENANCE_AGE, MAINTENANCE_BASE, MAINTENANCE_MAX, MAX_FALL, PRICE_ADJUST, PROPERTY_TAX as HOME_TAX, TYPICAL_AGE, TYPICAL_CONDITION, conditionCeiling, marketIndex, quality } from '../../engine/housing';
import { stableSeed } from '../../engine/rng';

/**
 * What the Property pack owns, at the same scale as the Home pack's homes (money P0, Doruk 2026-12-11). Before, a flat
 * to let cost $8,000 (₺144K) while the family's own flat was worth $120,000 (₺2.12M), rent was $500 a year, and none of
 * it counted in the family's net worth. Now every holding has a value at the home price scale (US-baseline dollars ×
 * the country's cost of living / $17,000, like tierPrice), it earns rent at the yield of the Home pack's rents, costs
 * upkeep and tax like an owned home, grows like a home, sells at its value, counts in the net worth and goes to the
 * heir as part of the heir's share, like the home. No RNG anywhere in here.
 *
 * State on p.ext.prop; the old flags (prop_flat, prop_shop, ...) stay, because events, ribbons and the family story
 * (engine/dynasty.ts) read them. A save from before has flags and no values: the values are filled in at today's
 * prices the first time they are read.
 */
export type HoldingId = 'flat' | 'flat2' | 'auction' | 'shop' | 'parking' | 'land' | 'summer' | 'stocks';

/** Purchase prices in US-baseline dollars (home scale: studio 70K, flat 120K, house 260K). */
export const PRICE_USD: Record<HoldingId, number> = {
  flat: 70_000, // a small one-bedroom by the station: the Home pack's studio
  flat2: 120_000, // a full flat in the same street: the Home pack's flat
  auction: 120_000, // a house at auction: worth a flat once the tree is out of the kitchen
  shop: 90_000,
  parking: 15_000,
  land: 25_000,
  summer: 110_000,
  stocks: 0, // set by the amount put in
};
/**
 * Gross yearly rent as a share of the value. A family renting a flat pays ~0.3 × the cost of living a year
 * (tierRent), 4.25% of the flat's price, so that is what a let flat earns; shops pay more, parking a little less.
 */
export const RENT_YIELD: Partial<Record<HoldingId, number>> = { flat: 0.0425, flat2: 0.0425, auction: 0.0425, shop: 0.06, parking: 0.04 };
/** A renovated flat lets for this much more. */
export const RENO_RENT = 1.15;
/** Yearly upkeep and property tax, as a share of the value (an owned home pays HOME_UPKEEP). Land costs little. */
export const UPKEEP: Record<HoldingId, number> = { flat: HOME_UPKEEP, flat2: HOME_UPKEEP, auction: HOME_UPKEEP, shop: HOME_UPKEEP, parking: 0.005, land: 0.002, summer: HOME_UPKEEP, stocks: 0 };
/** Kept for old callers (V2.1 task 6: holdings follow the market and their age now, see holdingsOnYear). */
export const GROWTH: Record<HoldingId, number> = { flat: HOME_GROWTH, flat2: HOME_GROWTH, auction: HOME_GROWTH, shop: HOME_GROWTH, parking: HOME_GROWTH, land: 0.015, summer: HOME_GROWTH, stocks: 0 };
/** Kept for old callers: the cap of the 1%-a-year growth before V2.1 (holdings no longer compound at all). */
export const VALUE_CAP = 2;
/**
 * A broad fund returns 4% a year after costs, paid out as cash (dividends), so it does not compound over centuries
 * (sims: a fund left to grow at 4% for ten generations was worth millions of times what went in); the cash then
 * meets the household's ordinary spending like any savings. The yearly top-up stops once the fund is this many years
 * of living costs.
 */
export const STOCKS_RETURN = 0.04;
export const STOCKS_FULL = 5;
/** Selling costs (agent, notary, tax): a sale pays the value less this share. */
export const SALE_COST = 0.05;
/** Buying with a loan: the deposit, as a share of the price. */
export const DEPOSIT = 0.3;
/** The first amount put into a broad fund, and the yearly top-up while working, in years of living costs. */
export const STOCKS_START = 0.3;
export const STOCKS_TOPUP = 0.05;

export interface PropState {
  /** Current values, game money. A holding that is not owned has no entry. */
  v: Partial<Record<HoldingId, number>>;
  /** V2.1 task 6: the year each building or plot was bought (its age and the market follow from it). Optional: an
   * older save's holdings get this year the first time the yearly step runs. */
  since?: Partial<Record<HoldingId, number>>;
  /** V2.1 task 6: a holding's own premium over a typical one (a rezoning, a renovation's lift), 1 when missing. */
  pr?: Partial<Record<HoldingId, number>>;
  /** Loan on let property (one at a time), paid from the rent each year. */
  loan?: Mortgage;
  /** The family trust: set aside now, paid to the heir on top of the share. */
  trust?: number;
  /** Holdings whose value was filled in from an old save's flags (so a later sale does not bring them back). */
  migrated?: HoldingId[];
}

const FLAG: Record<HoldingId, string> = { flat: 'prop_flat', flat2: 'prop_flat2', auction: 'prop_auction', shop: 'prop_shop', parking: 'prop_parking', land: 'prop_land', summer: 'prop_summer', stocks: 'prop_stocks' };
/** A flag that says the holding was sold (it stays sold for the heir too). */
const SOLD: Partial<Record<HoldingId, string>> = { flat: 'prop_flat_sold', land: 'prop_land_sold', stocks: 'prop_stocks_sold', summer: 'prop_summer_sold' };

const colOf = (p: Pick<Player, 'countryId'>) => getCountry(p.countryId).costOfLiving;
/** The price of a holding in this player's country, game money (no RNG). */
export const priceOf = (p: Pick<Player, 'countryId'>, id: HoldingId): number =>
  id === 'stocks' ? Math.round(STOCKS_START * colOf(p)) : Math.round(PRICE_USD[id] * (colOf(p) / 17000));

const raw = (p: Player): PropState | undefined => (p.ext?.prop as PropState | undefined);

/**
 * The player's holdings. Fills in values for a save from before this change (flags but no values) at today's
 * prices: there are no players yet (Doruk, 2026-12-10), and a holding without a value would earn nothing.
 */
export function propOf(p: Player): PropState {
  const ext = (p.ext ??= {});
  const st = ((ext.prop as PropState | undefined) ??= { v: {} });
  st.v ??= {};
  for (const id of Object.keys(FLAG) as HoldingId[]) {
    if (st.v[id] !== undefined || p.flags[FLAG[id]] === undefined) continue;
    const sold = SOLD[id];
    if (sold && p.flags[sold] !== undefined) continue;
    // the second flat only counts beside the first, as before
    if (id === 'flat2' && p.flags.prop_flat === undefined) continue;
    if (st.migrated?.includes(id)) continue;
    st.v[id] = priceOf(p, id);
    (st.migrated ??= []).push(id);
  }
  return st;
}

export const owns = (p: Player, id: HoldingId) => (propOf(p).v[id] ?? 0) > 0;
/** Number of holdings, for the life tile and the review activity. */
export const holdingCount = (p: Player) => Object.values(propOf(p).v).filter((v) => (v ?? 0) > 0).length;
/** Value of everything held, less the loan, plus the trust. */
export function propertyWorth(p: Player): number {
  const st = raw(p) || Object.values(FLAG).some((f) => p.flags[f] !== undefined) ? propOf(p) : undefined;
  if (!st) return 0;
  const sum = Object.values(st.v ?? {}).reduce<number>((a, b) => a + (b ?? 0), 0);
  return Math.round(sum - mortgagePayoff(st.loan) + (st.trust ?? 0));
}

/** Whether this player can buy the holding: with cash, or with a loan for let property (deposit + the bank's test). */
export function canBuy(c: Ctx, id: HoldingId, withLoan = false): boolean {
  const price = priceOf(c.p, id);
  if (!withLoan) return c.p.money >= price;
  if (!RENT_YIELD[id] || propOf(c.p).loan) return false;
  const job = c.p.jobId ? c.p.lastSalary ?? 0 : 0;
  // Economy V2: no loan while a bankruptcy is on the record (flag credit_blocked, base debt-cascade.ts)
  return c.p.money >= price * DEPOSIT && !('credit_blocked' in c.p.flags) && canBorrow(c.age, job, price * (1 - DEPOSIT), c.p.countryId, creditIncome(c.p, c.s.year));
}
/** Buys the holding at today's price (cash or a loan), sets its flag. */
export function buy(c: Ctx, id: HoldingId, withLoan = false, price = priceOf(c.p, id)): void {
  const st = propOf(c.p);
  if (withLoan) {
    c.h.money(-Math.round(price * DEPOSIT), 'assetPurchase');
    st.loan = newMortgage(price * (1 - DEPOSIT), c.age, c.p.countryId);
  } else c.h.money(-price, id === 'stocks' ? 'investment' : 'assetPurchase');
  if (!(st.v[id] ?? 0)) {
    (st.since ??= {})[id] = c.s.year;
    if (st.pr) delete st.pr[id];
  }
  st.v[id] = (st.v[id] ?? 0) + priceOf(c.p, id);
  c.h.flag(FLAG[id]);
}
/**
 * What a sale brings, for the card that asks (playtest round 7) and for sell(): the value less SALE_COST, and the loan
 * that goes with the last let property. `factor`: a price above today's value (a rezoned plot).
 */
export function saleQuote(p: Player, id: HoldingId, share = 1, factor = 1): { got: number; loan: number } {
  const st = propOf(p);
  const gross = Math.round(Math.round((st.v[id] ?? 0) * factor) * share * (id === 'stocks' ? 0.99 : 1 - SALE_COST));
  const loan = share >= 1 && st.loan && !LET.some((k) => k !== id && (st.v[k] ?? 0) > 0) ? mortgagePayoff(st.loan) : 0;
  return { got: gross - loan, loan };
}
/** Sells the holding at its value less SALE_COST; a loan on let property is paid off from the sale. Returns the cash. */
export function sell(c: Ctx, id: HoldingId, share = 1): number {
  const st = propOf(c.p);
  const value = st.v[id] ?? 0;
  if (value <= 0) return 0;
  const { got } = saleQuote(c.p, id, share);
  if (share >= 1) {
    delete st.v[id];
    if (SOLD[id]) c.h.flag(SOLD[id]!);
    // the flag stays for the story: without this propOf would give a sold shop or second flat back
    if (!st.migrated?.includes(id)) (st.migrated ??= []).push(id);
    // the loan goes with the last let property
    if (!LET.some((k) => (st.v[k] ?? 0) > 0)) delete st.loan;
  } else st.v[id] = Math.round(value * (1 - share));
  c.h.money(got, 'assetSale');
  return got;
}
/** Scales a holding's value (a crash, a renovation). */
export function revalue(c: Ctx, id: HoldingId, factor: number): void {
  const st = propOf(c.p);
  if (!st.v[id]) return;
  st.v[id] = Math.round(st.v[id]! * factor);
  // V2.1: a lasting change (a rezoning, a renovation) moves the holding's premium too, or the market model would pull
  // the value back within a few years; a fund's crash is its value only
  if (id !== 'stocks') (st.pr ??= {})[id] = Math.round(Math.min(HOLDING_PREMIUM_MAX, Math.max(HOLDING_PREMIUM_MIN, (st.pr?.[id] ?? 1) * factor)) * 1000) / 1000;
}

/**
 * V2.1 task 6 (Doruk: owner-occupied and investment property apart; GPT: the investor route still among the strongest).
 * Before, a let flat grew 1% a year up to twice its price (VALUE_CAP), its rent was 4.25% of that grown value, it never
 * aged, never stood empty and paid 1.2% of the value in upkeep: at the cap a flat bought for P earned 8.5% of P a year
 * in rent, while the family's own flat (engine/housing.ts) aged, followed its city's market and saved a fixed rent.
 * Now let property follows the same building model as the family home:
 * - value → its model: the price × the city's market index × the building's quality at its age (bought as a typical
 *   TYPICAL_AGE-year-old building, kept in typical condition by the landlord, upkeep holding less after 30 years), ×
 *   its premium (a rezoning, a renovation); PRICE_ADJUST of the way each year, never falling more than MAX_FALL a year
 *   (an older save's grown values come down slowly). Land and parking follow the market only (no building).
 * - rent: the yield × what a typical unit rents for in that market (the price × the market index, not the value), and
 *   a let unit stands empty for VACANCY_MONTHS in about one year of VACANCY_ODDS (hashed per family, unit and year).
 * - upkeep: property tax on the value + maintenance on the building (housing.ts rates, rising with age); land and
 *   parking keep their small UPKEEP shares.
 * Bounded like the family home: no compounding, no fixed money cap. No RNG.
 */
export const VACANCY_ODDS = 0.12;
export const VACANCY_MONTHS = 6;
/** Holdings with a building that ages (the rest follow the market alone, the fund pays its return out). */
const BUILDINGS: HoldingId[] = ['flat', 'flat2', 'auction', 'shop', 'summer'];
const MARKET_ONLY: HoldingId[] = ['land', 'parking'];
/** Bounds of a holding's premium (a rezoning makes a field worth three times as much). */
export const HOLDING_PREMIUM_MIN = 0.5;
export const HOLDING_PREMIUM_MAX = 3;

/** The year a holding was bought (written the first time it is needed). */
function sinceOf(st: PropState, id: HoldingId, year: number): number {
  const since = (st.since ??= {});
  if (since[id] === undefined) since[id] = year;
  return since[id]!;
}
/** Age of a let building: a typical building when bought, a year older every year (a renovation lifts its premium, see revalue). */
function holdingAge(_p: Player, st: PropState, id: HoldingId, year: number): number {
  return TYPICAL_AGE + Math.max(0, year - sinceOf(st, id, year));
}
const marketOf = (p: Player, year: number) => marketIndex(p.countryId, p.city, year);

/** What the model says a holding is worth this year (undefined: the fund, which keeps its own value). */
export function holdingModel(p: Player, id: HoldingId, year: number): number | undefined {
  const st = propOf(p);
  const premium = st.pr?.[id] ?? 1;
  if (MARKET_ONLY.includes(id)) return priceOf(p, id) * premium * marketOf(p, year);
  if (!BUILDINGS.includes(id)) return undefined;
  const age = holdingAge(p, st, id, year);
  return priceOf(p, id) * premium * marketOf(p, year) * quality(age, Math.min(TYPICAL_CONDITION, conditionCeiling(age)));
}

/** Whether a let unit stands empty part of this year: share of the year's rent lost (0 or VACANCY_MONTHS / 12). */
export function vacancyOf(p: Player, id: HoldingId, year: number): number {
  const h = stableSeed(`vacancy:${p.id}:${id}:${year}`);
  return (h % 1000) / 1000 < VACANCY_ODDS ? VACANCY_MONTHS / 12 : 0;
}

/** This year's gross rent of a holding (before upkeep): a typical unit's market rent, less the months it stood empty. */
export function holdingRent(p: Player, id: HoldingId, year: number): number {
  const y = RENT_YIELD[id];
  if (!y || !(propOf(p).v[id] ?? 0)) return 0;
  const reno = (id === 'flat' || id === 'flat2') && p.flags.prop_reno !== undefined ? RENO_RENT : 1;
  return priceOf(p, id) * (propOf(p).pr?.[id] ?? 1) * marketOf(p, year) * y * reno * (1 - vacancyOf(p, id, year));
}

/** This year's upkeep of a holding: tax on the value and maintenance on the building (land and parking: UPKEEP). */
export function holdingUpkeep(p: Player, id: HoldingId, value: number, year: number): number {
  if (!BUILDINGS.includes(id)) return value * UPKEEP[id];
  const age = holdingAge(p, propOf(p), id, year);
  const maintenance = priceOf(p, id) * (propOf(p).pr?.[id] ?? 1) * BUILDING_SHARE * Math.min(MAINTENANCE_MAX, MAINTENANCE_BASE + MAINTENANCE_AGE * age);
  return HOME_TAX * value + maintenance;
}

/** This year's rent, fund dividends, upkeep and loan instalment, and the values moved toward the market by a year. Returns the income (for the log). */
export function holdingsOnYear(c: Ctx): { rent: number; costs: number } {
  // an old save has flags and no values yet: propOf fills them in; nothing is created for a player who owns nothing
  const any = raw(c.p) || Object.values(FLAG).some((f) => c.p.flags[f] !== undefined);
  if (!any || c.age < 18) return { rent: 0, costs: 0 };
  const st = propOf(c.p);
  const year = c.s.year;
  let rent = 0;
  let upkeep = 0;
  for (const [id, value] of Object.entries(st.v) as [HoldingId, number][]) {
    if (!value) continue;
    rent += holdingRent(c.p, id, year);
    upkeep += holdingUpkeep(c.p, id, value, year);
  }
  rent = Math.round(rent);
  upkeep = Math.round(upkeep);
  const dividend = Math.round((st.v.stocks ?? 0) * STOCKS_RETURN);
  const instalment = st.loan ? Math.min(st.loan.payment, st.loan.balance) : 0;
  if (rent) c.h.money(rent, 'rentIn');
  if (dividend) c.h.money(dividend, 'divIn');
  if (upkeep) c.h.money(-upkeep, 'propCost');
  if (instalment) c.h.money(-instalment, 'propLoan');
  if (st.loan) {
    st.loan.balance = Math.max(0, st.loan.balance - instalment);
    st.loan.yearsLeft = Math.max(0, st.loan.yearsLeft - 1);
    if (st.loan.balance <= 0 || st.loan.yearsLeft <= 0) delete st.loan;
  }
  // a broad fund: a small top-up every year while working and comfortable, then everything grows
  if (st.v.stocks && c.p.jobId && c.p.money > colOf(c.p) && st.v.stocks < STOCKS_FULL * colOf(c.p)) {
    const top = Math.round(STOCKS_TOPUP * colOf(c.p));
    c.h.money(-top, 'investment');
    st.v.stocks += top;
  }
  // buildings and plots move toward what the market pays for them at their age (see above)
  for (const [id, value] of Object.entries(st.v) as [HoldingId, number][]) {
    if (!value) continue;
    const model = holdingModel(c.p, id, year);
    if (model === undefined) continue;
    const gap = model - value;
    const move = gap >= 0 ? PRICE_ADJUST * gap : Math.max(PRICE_ADJUST * gap, -MAX_FALL * value);
    st.v[id] = Math.max(0, Math.round(value + move));
  }
  return { rent: rent + dividend, costs: upkeep + instalment };
}

/** The trust set aside for the heir, on top of their share of the estate (ContentPack.inheritExtra). */
export const trustOf = (s: GameState): number => raw(s.player)?.trust ?? 0;

/** The trust set aside for the heir, paid out (and emptied) at the hand-over. */
export function takeTrust(p: Player): number {
  const st = raw(p);
  const t = st?.trust ?? 0;
  if (st) delete st.trust;
  return t;
}

/** The holdings less their loan: what passes to the heir before the inheritance tax. */
function netHeld(p: Player): number {
  const st = raw(p) || Object.values(FLAG).some((f) => p.flags[f] !== undefined) ? propOf(p) : undefined;
  if (!st) return 0;
  const sum = Object.values(st.v ?? {}).reduce<number>((a, b) => a + (b ?? 0), 0);
  return Math.max(0, Math.round(sum - mortgagePayoff(st.loan)));
}

/**
 * Inheritance tax on the holdings (Doruk, 2026-12-14: the Property pack's inheritance is taxed, not split between
 * brothers and sisters). Holdings escaped the yearly spending from savings (WEALTH_SPEND reads cash only), so a
 * property family compounded from one generation to the next: ten-generation sims put its median wealth at 5.5× a
 * career family's. The holdings less their loan pay PROPERTY_TAX above an allowance of about one small flat to let
 * (PROPERTY_ALLOWANCE_USD at the property price scale): a single flat passes almost untaxed, a portfolio pays.
 * Rate and allowance chosen with scripts/econ-sim.ts (PR description). The trust is cash and is not counted here.
 */
export const PROPERTY_TAX = 0.4;
export const PROPERTY_ALLOWANCE_USD = 70_000;
/** The order in which holdings are sold when the heir's cash cannot pay the tax: the most liquid first. */
const SELL_ORDER: HoldingId[] = ['stocks', 'parking', 'land', 'shop', 'summer', 'auction', 'flat2', 'flat'];
const LET: HoldingId[] = ['flat', 'flat2', 'auction', 'shop', 'parking'];

/** Whether anything held earns rent (land, a fund and a summer house do not). */
export const hasRent = (p: Player) => LET.some((id) => owns(p, id));

const WHAT: Record<HoldingId, [string, string]> = {
  flat: ['the flat you let', 'kiradaki daireyi'],
  flat2: ['the second flat', 'ikinci daireyi'],
  auction: ['the house from the auction', 'müzayededen alınan evi'],
  shop: ['the shop you let', 'kiradaki dükkânı'],
  parking: ['the parking space', 'otopark yerini'],
  land: ['the land', 'arsayı'],
  summer: ['the summer house', 'yazlığı'],
  stocks: ['your fund', 'fonunu'],
};
/** The holdings a debt could be paid from (ContentPack.forSale), the most liquid first. The trust
 * is set aside for the heir, but it is still the player's money: it goes last, when nothing else covers the debt. No RNG. */
export function forSaleOf(c: Ctx): { list: ForSale[]; total: number } {
  if (!raw(c.p) && !Object.values(FLAG).some((f) => c.p.flags[f] !== undefined)) return { list: [], total: 0 };
  const held = SELL_ORDER.filter((id) => owns(c.p, id));
  const lastLet = held.filter((id) => LET.includes(id)).pop();
  const loan = mortgagePayoff(propOf(c.p).loan);
  let run = 0;
  let total = 0;
  for (const id of held) {
    const q = saleQuote(c.p, id);
    run += q.got + q.loan - (id === lastLet ? loan : 0);
    total = Math.max(total, run);
  }
  const list: ForSale[] = held.map((id) => ({ what: WHAT[id], value: saleQuote(c.p, id).got, sell: (x) => sell(x, id) }));
  const trust = raw(c.p)?.trust ?? 0;
  if (trust > 0)
    list.push({
      what: ['the family trust', 'aile vakfını'],
      value: trust,
      last: true,
      closes: true,
      note: ['The family trust was closed and its money went to the bank.', 'Aile vakfı kapatıldı, içindeki para bankaya gitti.'],
      sell: (x) => {
        const t = takeTrust(x.p);
        x.h.money(t, 'assetSale');
        return t;
      },
    });
  return { list, total: total + trust };
}

/** The tax due on this player's holdings if they passed to an heir now, game money. No RNG. */
export function propertyTaxOf(p: Player): number {
  const allowance = PROPERTY_ALLOWANCE_USD * (colOf(p) / 17000);
  return Math.round(Math.max(0, netHeld(p) - allowance) * PROPERTY_TAX);
}

/**
 * What goes to the heir in kind (the holdings less their loan and the tax on them), counted in the heir's share like
 * the home, so brothers and sisters are not paid for value the tax office takes.
 */
export const inKindOf = (s: GameState): number => Math.max(0, netHeld(s.player) - propertyTaxOf(s.player));

/**
 * Pays the inheritance tax on holdings that have just passed to `next` (their values are already on next.ext.prop):
 * from the heir's inherited cash first, then by selling holdings in SELL_ORDER (the part needed, at the sale cost; a
 * loan goes with the last let property, as in sell()). Money moves only inside the inheritance settlement, so the
 * Bank statement shows it in the existing inheritance line. Returns what was paid and what was sold. No RNG.
 */
export function payPropertyTax(next: Player, tax: number, year: number): { tax: number; fromCash: number; sold: HoldingId[] } {
  const st = raw(next);
  if (!st || tax <= 0) return { tax: 0, fromCash: 0, sold: [] };
  const fromCash = Math.min(tax, Math.max(0, next.money));
  next.money -= fromCash;
  let need = tax - fromCash;
  const sold: HoldingId[] = [];
  for (const id of SELL_ORDER) {
    const value = st.v[id] ?? 0;
    if (need <= 0) break;
    if (value <= 0) continue;
    const rate = id === 'stocks' ? 0.99 : 1 - SALE_COST;
    const whole = Math.round(value * rate);
    const lastLet = LET.includes(id) && !!st.loan && !LET.some((k) => k !== id && (st.v[k] ?? 0) > 0);
    const proceeds = lastLet ? whole - mortgagePayoff(st.loan) : whole;
    sold.push(id);
    if (!lastLet && proceeds > need) {
      // sell only the part the tax needs
      st.v[id] = Math.round(value - need / rate);
      need = 0;
      break;
    }
    delete st.v[id];
    if (lastLet) delete st.loan;
    need -= proceeds;
  }
  // a holding sold in part stays the family's; one sold whole is gone for the heir too (as with sell())
  // (its flag stays for the family story, so it must not be filled in again from the flag: propOf skips `migrated`)
  for (const id of sold)
    if (!st.v[id]) {
      if (SOLD[id]) next.flags[SOLD[id]!] = year;
      if (!st.migrated?.includes(id)) (st.migrated ??= []).push(id);
    }
  // what the holdings could not cover (a crash left less than the loan) is written off with the estate
  if (need < 0) next.money += -need;
  return { tax: tax - Math.max(0, need), fromCash, sold };
}

/**
 * What onInherit (index.ts) will do to an heir who gets this much cash from the estate: the trust paid in, the tax paid
 * from the cash, holdings sold for the rest. Runs payPropertyTax on a copy, so the heir card and the hand-over agree.
 */
export function inheritCashOf(s: GameState, cash: number): InheritCash | undefined {
  const due = propertyTaxOf(s.player);
  const st = raw(s.player);
  if (!st) return undefined;
  const trust = st.trust ?? 0;
  if (!due && !trust) return undefined;
  const { trust: _paid, ...held } = structuredClone(st);
  const next = { countryId: s.player.countryId, money: cash + trust, flags: {}, ext: { prop: held } } as unknown as Player;
  const sum = () => Object.values((next.ext!.prop as PropState).v).reduce<number>((a, b) => a + (b ?? 0), 0);
  const gross = sum();
  const worth = propertyWorth(next);
  payPropertyTax(next, due, s.year);
  const moved = next.money - cash;
  return { cash: moved, tax: due, sold: gross - sum(), saleCost: worth + trust - due - moved - propertyWorth(next) };
}
