// Housing economy V2 (Doruk, 2026-12-15, P0): the owned home as a building with an age, a condition and a place in its
// city's market, instead of a number that grew 1-1.5% a year for ever.
//
// Before: game.ts multiplied the home's value by 1.01 (1.015 when cosy) every year, the heir got the same number, and
// the Turkish urban-renewal card (tr.kentsel, once per life) multiplied it by 1.4 or 1.6 for a flat fee. A test family
// renewed the same building in three generations; the last time ₺72K of cost raised the value by ~₺54.9M.
//
// Now a home's value follows the regional reference value (what a typical home of its kind sells for in that city
// this year) adjusted for the building's age and condition:
//   reference  = tier list price (country scale) × the city's market index (booms and slumps, deterministic)
//   model      = reference × premium (this home's size/location, bounded) × quality(effective age, condition)
//   value      → moves PRICE_ADJUST of the way to the model each year (never falling more than MAX_FALL a year)
// Every factor is bounded, so a home cannot compound without limit over any number of generations, and nothing here is
// a fixed amount of money: the scale is the country's cost of living, as for every other price.
//
// Upkeep (paid in the yearly budget, economy.ts) = property tax on the value + maintenance on the replacement cost
// of the building, rising with age. The tax and the essential share of the maintenance are always paid; the rest
// is paid up to a relief cap (RELIEF_COL × cost of living, RELIEF_INCOME × income) and not at all
// by a household in debt. What is not paid is deferred maintenance: the building wears, its condition falls and so
// does its value. A full maintenance budget holds a young building's condition; past ~30 years of effective
// age even full upkeep holds less and less (conditionCeiling): the building needs a renovation, or (Türkiye) an urban
// renewal.
//
// All fields are optional on Home (types.ts) and travel with the home object to the heir. A home without them (an
// older save, a freshly bought or moved-into home) gets them derived the first time they are needed. No RNG here:
// only stableSeed hashes, so every family in a city sees the same market.
import type { Home, Player } from './types';
import { getCountry } from './world';
import { currentTier, homeTier, type HomeTier } from './home';
import { stableSeed } from './rng';

// ---------------------------------------------------------------- parameters

/** Share of a typical home's price that is the land (and location); the rest is the building, which ages. */
export const LAND_SHARE = 0.45;
export const BUILDING_SHARE = 1 - LAND_SHARE;
/** The building part loses this share of its value per year of effective age, at most OBSOLESCENCE_MAX. */
export const OBSOLESCENCE_PER_YEAR = 0.01;
export const OBSOLESCENCE_MAX = 0.6;
/** A tier's list price is the price of a typical home on the market: this old and in this condition. */
export const TYPICAL_AGE = 20;
export const TYPICAL_CONDITION = 80;
/** Each year the value moves this share of the way to the model value (prices are sticky)... */
export const PRICE_ADJUST = 0.35;
/** ...but never falls by more than this share of itself in one year (an older save's inflated home comes down slowly). */
export const MAX_FALL = 0.08;
/** Bounds of a home's own premium over the typical home of its tier (size, floor, view, a bigger flat won in a renewal). */
export const PREMIUM_MIN = 0.75;
export const PREMIUM_MAX = 1.35;

/** Property tax: this share of the value a year. */
export const PROPERTY_TAX = 0.003;
/** Maintenance: this share of the building's replacement cost a year, rising with age, at most MAINTENANCE_MAX. */
export const MAINTENANCE_BASE = 0.01;
export const MAINTENANCE_AGE = 0.0002;
export const MAINTENANCE_MAX = 0.025;
/** Part of the maintenance that cannot be put off (building fees, insurance, the boiler): always paid. */
export const ESSENTIAL_SHARE = 0.3;
/**
 * Relief cap on the rest of the upkeep: a household pays at most the larger of these shares of the living costs and of
 * its income; the rest is put off (and wears the building). Round 2 capped the whole upkeep at 12% / 8% so that a value
 * inflated over generations could not drain a pensioner; values are bounded now, so the cap only decides how much
 * maintenance a modest household can keep up with (12% of living costs, 15% of income).
 */
export const RELIEF_COL = 0.12;
export const RELIEF_INCOME = 0.15;

/** Condition points (0-100) a building loses a year: WEAR_BASE + effective age × WEAR_AGE (a cosy, lived-in home less). */
export const WEAR_BASE = 1.2;
export const WEAR_AGE = 1 / 25;
export const COSY_WEAR = 0.4;
/** Wear never exceeds this many points a year. */
export const WEAR_MAX = 4;
/**
 * The best condition upkeep alone can hold: full until CEILING_AGE years of effective age, then CEILING_DROP points
 * lower for each further year, never below CEILING_MIN. Past that point the building needs a major renovation (which
 * halves its effective age) or, in Türkiye, an urban renewal.
 */
export const CEILING_AGE = 30;
export const CEILING_DROP = 0.8;
export const CEILING_MIN = 40;
/** A new building's condition, and the most a renovation reaches. */
export const NEW_CONDITION = 95;
/** A major renovation brings the condition to this and halves the effective age of the building. */
export const MAJOR_RENO_CONDITION = 90;

/** The city market: three cycles (national, local, long neighbourhood wave), amplitudes as shares of the reference. */
export const MARKET_NATIONAL = 0.12;
export const MARKET_LOCAL = 0.05;
export const MARKET_LONG = 0.08;

/** Gross yearly rent as a share of a home's value (property/holdings RENT_YIELD; tierRent works out the same). */
export const RENT_YIELD = 0.0425;

// urban renewal (tr.kentsel)
/** A building is a renewal candidate from this age, or from RENEWAL_RISKY_AGE when its condition is below RENEWAL_RISKY_CONDITION. */
export const RENEWAL_MIN_AGE = 40;
export const RENEWAL_RISKY_AGE = 25;
export const RENEWAL_RISKY_CONDITION = 40;
/** No renewal of the same building within this many years of the last one (the age reset keeps it ~40 years anyway). */
export const RENEWAL_COOLDOWN = 40;
/** The new flat must be worth at least this much more than the old one for a contractor to make an offer. */
export const RENEWAL_MIN_GAIN = 1.05;
/** Years in a rented place while the building goes up, and the moving costs as a share of the reference value. */
export const RENEWAL_WAIT = 2;
export const RENEWAL_MOVING = 0.015;
/** Holding out and winning: the family's share of the new building grows by this much (premium, within PREMIUM_MAX). */
export const HOLDOUT_SHARE = 1.12;
/** In a slow market (index below RENEWAL_SLUMP) the contractor offers a smaller flat: the new value × RENEWAL_SLUMP_SHARE. */
export const RENEWAL_SLUMP = 0.95;
export const RENEWAL_SLUMP_SHARE = 0.92;
/** A contractor who goes bust: the family rents this many years more and pays this share of the new value to finish it. */
export const BUST_YEARS = 3;
export const BUST_EXTRA = 0.1;
/** Tiers that can be in a building a contractor wants to rebuild. */
export const RENEWAL_TIERS: HomeTier[] = ['studio', 'flat', 'house'];

// ---------------------------------------------------------------- reference values

/** Tier list price in this country, game money (activities-home tierPrice uses the same scale, US flat = $120K). */
export function listPrice(countryId: string, tier: HomeTier): number {
  const def = homeTier(tier);
  // a tier that cannot be bought (an owned "parents" home from an old save): priced as a flat
  const usd = def?.price ?? homeTier('flat')!.price!;
  return usd * (getCountry(countryId).costOfLiving / 17000);
}

const wave = (year: number, period: number, phase: number) => Math.sin((2 * Math.PI * (year + phase)) / period);

/**
 * The city's housing market this year, around 1 (about 0.75-1.25): a national cycle of 16-24 years, a local one of
 * 7-11 and a slow neighbourhood wave of 70-130 years, phases and periods hashed from the country and city. Same year,
 * same city: the same number for every family.
 */
export function marketIndex(countryId: string, city: string, year: number): number {
  const hc = stableSeed(`market:${countryId}`);
  const hl = stableSeed(`market:${countryId}:${city}`);
  const p1 = 16 + (hc % 9);
  const p2 = 7 + (hl % 5);
  const p3 = 70 + ((hl >>> 16) % 61);
  return 1 + MARKET_NATIONAL * wave(year, p1, (hc >>> 8) % p1) + MARKET_LOCAL * wave(year, p2, (hl >>> 8) % p2) + MARKET_LONG * wave(year, p3, (hl >>> 20) % p3);
}

/** Regional reference value: what a typical home of this tier sells for in this city this year. */
export const referenceValue = (countryId: string, city: string, tier: HomeTier, year: number) => listPrice(countryId, tier) * marketIndex(countryId, city, year);

const obsolescence = (effAge: number) => Math.min(OBSOLESCENCE_MAX, Math.max(0, effAge) * OBSOLESCENCE_PER_YEAR);
const rawQuality = (effAge: number, condition: number) => LAND_SHARE + BUILDING_SHARE * (1 - obsolescence(effAge)) * (0.4 + (0.6 * Math.max(0, Math.min(100, condition))) / 100);
/** Value of a building of this effective age and condition relative to the typical home (1 = the list price). */
export const quality = (effAge: number, condition: number) => rawQuality(effAge, condition) / rawQuality(TYPICAL_AGE, TYPICAL_CONDITION);

// ---------------------------------------------------------------- the building record

/** Where and when: what the value model needs besides the home itself. */
export interface HomePlace {
  countryId: string;
  city: string;
  tier: HomeTier;
  year: number;
}

/** The building fields of an owned home, all present (see Home in types.ts). */
export interface Building {
  builtYear: number;
  majorRenoYear?: number;
  renewedYear?: number;
  condition: number;
  premium: number;
}

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));

/** Years of wear and obsolescence: the building's age, with a major renovation halving the age it had then. */
export function effectiveAge(b: Pick<Building, 'builtYear' | 'majorRenoYear'>, year: number): number {
  const age = Math.max(0, year - b.builtYear);
  if (b.majorRenoYear === undefined || b.majorRenoYear < b.builtYear) return age;
  return Math.max(0, year - b.majorRenoYear) + 0.5 * (b.majorRenoYear - b.builtYear);
}

/**
 * The building of a home that has no record yet (an older save, a home just bought or moved into). The building was
 * 5-35 years old when the family got it (hashed), its condition follows its age, and its premium is whatever explains
 * today's value, within PREMIUM_MIN..PREMIUM_MAX (an old save's inflated value then comes down through MAX_FALL).
 */
export function deriveBuilding(home: Pick<Home, 'value'>, at: HomePlace, since: number): Building {
  const h = stableSeed(`building:${at.countryId}:${at.city}:${at.tier}:${since}`);
  const builtYear = Math.min(at.year, since) - (5 + (h % 31));
  const age = at.year - builtYear;
  const condition = Math.round(clamp(88 - (h >>> 8) % 12 - Math.max(0, age - 30) * 1.1, 30, 92));
  // V2.1 task 6: homes are bought at the market price (list × the city's index the year the family got it,
  // activities-home marketPrice), so the premium divides that index out: a flat bought in a slump for less is the same
  // flat as one bought in a boom, and its value rises with the market again (before, buying cost the list price in
  // every year and the premium left the market out)
  const model = listPrice(at.countryId, at.tier) * marketIndex(at.countryId, at.city, Math.min(at.year, since)) * quality(age, condition);
  const premium = home.value > 0 ? clamp(home.value / model, PREMIUM_MIN, PREMIUM_MAX) : 1;
  return { builtYear, condition, premium: Math.round(premium * 1000) / 1000 };
}

/** The home's building record, derived when missing or when it describes another tier (a downsize, an old save). */
export function buildingOf(home: Home, at: HomePlace, since = at.year): Building {
  if (home.bTier === at.tier && home.builtYear !== undefined && home.condition !== undefined)
    return { builtYear: home.builtYear, majorRenoYear: home.majorRenoYear, renewedYear: home.renewedYear, condition: home.condition, premium: home.premium ?? 1 };
  return deriveBuilding(home, at, since);
}

/** Writes the building record onto the home (no-op when it is already there). */
export function ensureBuilding(home: Home, at: HomePlace, since = at.year): Building {
  const b = buildingOf(home, at, since);
  if (home.bTier !== at.tier || home.builtYear === undefined || home.condition === undefined) writeBuilding(home, at.tier, b);
  return b;
}

function writeBuilding(home: Home, tier: HomeTier, b: Building): void {
  home.bTier = tier;
  home.builtYear = b.builtYear;
  home.condition = Math.round(b.condition * 10) / 10;
  home.premium = b.premium;
  if (b.majorRenoYear !== undefined) home.majorRenoYear = b.majorRenoYear;
  else delete home.majorRenoYear;
  if (b.renewedYear !== undefined) home.renewedYear = b.renewedYear;
  else delete home.renewedYear;
}

/** The home is another home now (a downsize in place): its building is derived again. */
export function forgetBuilding(home: Home): void {
  for (const k of ['bTier', 'builtYear', 'majorRenoYear', 'renewedYear', 'condition', 'premium', 'kept', 'neglect'] as const) delete home[k];
}

/** What the model says the home is worth this year. */
export function modelValue(b: Building, at: HomePlace): number {
  return referenceValue(at.countryId, at.city, at.tier, at.year) * b.premium * quality(effectiveAge(b, at.year), b.condition);
}

/** What the same home would be worth newly built this year (the urban-renewal anchor). */
export function newBuildValue(premium: number, at: HomePlace): number {
  return referenceValue(at.countryId, at.city, at.tier, at.year) * premium * quality(0, NEW_CONDITION);
}

// ---------------------------------------------------------------- upkeep

export interface UpkeepBill {
  /** Property tax, always paid. */
  tax: number;
  /** Full maintenance the building needs this year. */
  maintenance: number;
  /** What cannot be put off: the tax and the essential share of maintenance. */
  essential: number;
  /** What the household pays this year. */
  paid: number;
}

/** Maintenance the building needs this year: its replacement cost × a rate rising with age. */
export function maintenanceDue(b: Building, at: HomePlace): number {
  const replacement = listPrice(at.countryId, at.tier) * b.premium * BUILDING_SHARE;
  return replacement * Math.min(MAINTENANCE_MAX, MAINTENANCE_BASE + MAINTENANCE_AGE * effectiveAge(b, at.year));
}

/**
 * The year's upkeep of an owned home. `income` is the household's pay plus pension or benefits; `inDebt` households
 * pay only the essentials and put the rest off.
 */
export function upkeepBill(value: number, b: Building, at: HomePlace, income: number, inDebt: boolean | number): UpkeepBill {
  const col = getCountry(at.countryId).costOfLiving;
  const tax = PROPERTY_TAX * Math.max(0, value);
  const maintenance = maintenanceDue(b, at);
  const essential = tax + ESSENTIAL_SHARE * maintenance;
  // household income V2 (hook): `inDebt` may be the debt itself; the deferrable part shrinks coin for coin with the
  // debt instead of vanishing at the first coin of it (₺40 more savings cost ₺29,000 of upkeep before)
  const debt = typeof inDebt === 'number' ? Math.max(0, inDebt) : inDebt ? Infinity : 0;
  const relief = Math.max(RELIEF_COL * col, RELIEF_INCOME * Math.max(0, income)) - debt;
  const paid = Math.min(tax + maintenance, Math.max(essential, relief));
  return { tax, maintenance, essential, paid };
}

// ---------------------------------------------------------------- the yearly step (pure core)

/** The best condition maintenance alone holds at this effective age (see CEILING_AGE). */
export const conditionCeiling = (effAge: number) => clamp(NEW_CONDITION - CEILING_DROP * Math.max(0, effAge - CEILING_AGE), CEILING_MIN, NEW_CONDITION);

export interface HousingYear {
  /** Share of the year's maintenance that was paid, 0-1. */
  kept: number;
  /** Condition points lost (negative) or held this year. */
  wear: number;
  value: number;
  model: number;
}

/**
 * One year of the building: wear, the maintenance paid (from the budget's upkeep line), the market. Mutates the home's
 * building fields and value. `paid` is what the household paid in upkeep this year.
 */
export function stepHome(home: Home, at: HomePlace, paid: number, cosy: boolean, since = at.year): HousingYear {
  const b = ensureBuilding(home, at, since);
  const effAge = effectiveAge(b, at.year);
  const maintenance = maintenanceDue(b, at);
  const tax = PROPERTY_TAX * Math.max(0, home.value);
  const kept = maintenance > 0 ? clamp((paid - tax) / maintenance, 0, 1) : 1;
  const wear = clamp(WEAR_BASE + effAge * WEAR_AGE - (cosy ? COSY_WEAR : 0), 0.2, WEAR_MAX);
  // what is not paid for wears the building; what is paid holds it, up to what upkeep can hold at this age
  let next = b.condition - wear * (1 - kept);
  const ceiling = conditionCeiling(effAge);
  if (next > ceiling) next = Math.max(ceiling, b.condition - wear);
  const delta = next - b.condition;
  home.condition = Math.round(clamp(next, 0, 100) * 10) / 10;
  // compact maintenance history: a running share of the maintenance paid (about the last ten years) and the years in a
  // row it fell short
  home.kept = Math.round(((home.kept ?? 1) * 0.9 + kept * 0.1) * 1000) / 1000;
  if (kept < 0.999) home.neglect = (home.neglect ?? 0) + 1;
  else delete home.neglect;
  const model = modelValue({ ...b, condition: home.condition }, at);
  const gap = model - home.value;
  const move = gap >= 0 ? PRICE_ADJUST * gap : Math.max(PRICE_ADJUST * gap, -MAX_FALL * home.value);
  home.value = Math.max(0, Math.round(home.value + move));
  return { kept, wear: delta, value: home.value, model };
}

/**
 * Applies a change to the building (a repair, a renovation, damage) and moves the value by what the change is worth
 * in the model today. Returns the change in value.
 */
export function improveHome(home: Home, at: HomePlace, change: { condition?: number; major?: boolean }, since = at.year): number {
  const b = ensureBuilding(home, at, since);
  const before = modelValue(b, at);
  const next: Building = { ...b };
  if (change.major) {
    next.majorRenoYear = at.year;
    next.condition = Math.max(b.condition, MAJOR_RENO_CONDITION);
  }
  if (change.condition) next.condition = clamp(next.condition + change.condition, 0, change.condition > 0 ? Math.max(next.condition, NEW_CONDITION) : 100);
  writeBuilding(home, at.tier, next);
  const gain = Math.round(modelValue(next, at) - before);
  home.value = Math.max(0, home.value + gain);
  return gain;
}

// ---------------------------------------------------------------- urban renewal (pure core)

/** Why this building gets no renewal offer now ('' when it can). */
export function renewalBlock(home: Home, at: HomePlace, since = at.year): '' | 'tier' | 'young' | 'recent' | 'no-gain' {
  if (!home.owned || !RENEWAL_TIERS.includes(at.tier)) return 'tier';
  const b = buildingOf(home, at, since);
  if (b.renewedYear !== undefined && at.year - b.renewedYear < RENEWAL_COOLDOWN) return 'recent';
  const age = at.year - b.builtYear;
  if (!(age >= RENEWAL_MIN_AGE || (age >= RENEWAL_RISKY_AGE && b.condition < RENEWAL_RISKY_CONDITION))) return 'young';
  if (renewalTerms(home, at, since).after < home.value * RENEWAL_MIN_GAIN) return 'no-gain';
  return '';
}

export interface RenewalTerms {
  /** The home's value now. */
  now: number;
  /** The new flat's value on the standard terms. */
  after: number;
  /** Rent for the years away, a year. */
  rent: number;
  /** Moving out and back. */
  moving: number;
  /** A slow market: the contractor offers a smaller flat. */
  slump: boolean;
}

export function renewalTerms(home: Home, at: HomePlace, since = at.year): RenewalTerms {
  const b = buildingOf(home, at, since);
  const ref = referenceValue(at.countryId, at.city, at.tier, at.year) * b.premium;
  const slump = marketIndex(at.countryId, at.city, at.year) < RENEWAL_SLUMP;
  const after = Math.round(newBuildValue(b.premium, at) * (slump ? RENEWAL_SLUMP_SHARE : 1));
  return { now: home.value, after, rent: Math.round(ref * RENT_YIELD), moving: Math.round(ref * RENEWAL_MOVING), slump };
}

export type RenewalOutcome = 'on_time' | 'late' | 'bust' | 'holdout_win' | 'holdout_late' | 'collapse';

export interface RenewalResult {
  outcome: RenewalOutcome;
  /** Years in a rented place. */
  years: number;
  /** Cash paid: rent while away, moving, and money to finish a bust project. */
  cost: number;
  /** Value change of the home. */
  gain: number;
}

/**
 * Carries out a renewal with the outcome already drawn (the event draws it). The new building is the home's tier newly
 * built at this year's reference value: age 0, condition NEW_CONDITION, the renewal year noted. `collapse` changes
 * nothing about the building.
 */
export function renew(home: Home, at: HomePlace, outcome: RenewalOutcome, since = at.year): RenewalResult {
  const b = ensureBuilding(home, at, since);
  const t = renewalTerms(home, at, since);
  if (outcome === 'collapse') return { outcome, years: 0, cost: 0, gain: 0 };
  const premium = outcome === 'holdout_win' ? Math.min(PREMIUM_MAX, Math.max(b.premium, b.premium * HOLDOUT_SHARE)) : b.premium;
  const years = RENEWAL_WAIT + (outcome === 'late' ? 1 : outcome === 'holdout_win' || outcome === 'holdout_late' ? 1 : outcome === 'bust' ? BUST_YEARS : 0);
  const after = Math.round(newBuildValue(premium, at) * (t.slump ? RENEWAL_SLUMP_SHARE : 1));
  const extra = outcome === 'bust' ? Math.round(after * BUST_EXTRA) : 0;
  const cost = t.rent * years + t.moving + extra;
  const gain = after - home.value;
  writeBuilding(home, at.tier, { builtYear: at.year, renewedYear: at.year, condition: NEW_CONDITION, premium: Math.round(premium * 1000) / 1000 });
  home.value = after;
  delete home.neglect;
  return { outcome, years, cost, gain };
}

// ---------------------------------------------------------------- player wrappers

/** The year the family got this home: the living-homes story, else the last move, else now. */
export function homeSince(p: Player, year: number): number {
  const st = p.ext?.house as { movedYear?: number; story?: { since?: number; tier?: string } } | undefined;
  if (st?.story?.since !== undefined && st.story.tier === currentTier(p)) return st.story.since;
  return st?.movedYear ?? year;
}

export const placeOf = (p: Player, year: number): HomePlace => ({ countryId: p.countryId, city: p.city, tier: currentTier(p), year });

/** The player's building record (derived and written when missing). Undefined for a home that is not owned. */
export function playerBuilding(p: Player, year: number): Building | undefined {
  if (!p.home.owned) return undefined;
  return ensureBuilding(p.home, placeOf(p, year), homeSince(p, year));
}

/** This year's upkeep for the budget (no change to the player). */
export function playerUpkeep(p: Player, income: number, year: number): number {
  if (!p.home.owned) return 0;
  const at = placeOf(p, year);
  const b = buildingOf(p.home, at, homeSince(p, year));
  return upkeepBill(p.home.value, b, at, income, Math.max(0, -p.money)).paid;
}

/** The yearly housing step for the player (game.ts yearlyTick, after the budget). */
export function playerHousingYear(p: Player, year: number, paid: number, cosy: boolean): HousingYear | undefined {
  if (!p.home.owned) return undefined;
  return stepHome(p.home, placeOf(p, year), paid, cosy, homeSince(p, year));
}

/** A repair or renovation by the player: see improveHome. */
export function playerImprove(p: Player, year: number, change: { condition?: number; major?: boolean }): number {
  if (!p.home.owned) return 0;
  return improveHome(p.home, placeOf(p, year), change, homeSince(p, year));
}

/** Replacement cost of the player's building (renovation prices scale with it, not with a market value). */
export function replacementCost(p: Player, year: number): number {
  const b = playerBuilding(p, year);
  return listPrice(p.countryId, currentTier(p)) * (b?.premium ?? 1) * BUILDING_SHARE;
}

/** What a change to the building would add to the value today, without making it. */
export function previewImprove(p: Player, year: number, change: { condition?: number; major?: boolean }): number {
  if (!p.home.owned) return 0;
  const home: Home = structuredClone(p.home);
  return improveHome(home, placeOf(p, year), change, homeSince(p, year));
}
