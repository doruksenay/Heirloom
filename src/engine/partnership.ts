import { FAMILY_SHOP_BRIDGE, memoryRoot } from './family-memory';
import { changeCash } from './cash-ledger';
import { ageOf } from './context';
import { HOUSEHOLDS, REPAY_CUSHION, aliveIn, bandOf, decide, hhPerson, householdChild, type HhDecision, type Household } from './households';
import { stableSeed } from './rng';
import { getCountry } from './world';
import type { GameState, Person, Player } from './types';

/**
 * A shop two families own together (Doruk, 2026-12-14, roadmap item 2; design doc
 * https://claude.ai/artifact/NXJ5b7iaB1EXfY55NxphTM, "Ortak iş: iki ailenin çocukları").
 *
 * From the second generation, the child of an old family friend (a household the family has known since an earlier
 * generation) asks the player to open a shop with them. Both sides put in capital; the friend runs the shop. The
 * partnership keeps its own books, apart from both families' money:
 *  - each side's capital (`playerPut`, `partnerPut`) and from it each side's share (`playerShare`); the side with less
 *    capital who runs the shop full time gets LABOUR_SHARE points more, up to an even split (total always 100);
 *  - the shop's till and fittings; a reserve of RESERVE of the starting capital stays in the till, the rest of a good
 *    year is paid out by share: the player's part through changeCash('companyDistribution'), the friend's part into
 *    the household's till;
 *  - a loss eats the till first; when the till is empty, a capital call (`due`) asks both sides to refill it to the
 *    reserve by share. Whoever does not pay is diluted (the other side covers it and their capital grows);
 *  - a side that leaves sells its share at book value less BUYOUT_DISCOUNT to the other, paid over BUYOUT_YEARS
 *    (`buyout`); a shop nobody keeps is closed: the fittings sell for half, the till pays what the shop owes, and the
 *    rest is split by share. Liability is limited: nobody loses more than they put in (no bank loan in this version).
 * Every draw is stableSeed(save salt : partnership : year : what); the game's random stream is never used. A year is
 * turned at most once (lastYear) and a buyout instalment is paid at most once a year (lastPaidY). Older saves have no
 * `s.partnerships`, which is read as none.
 */

/** Switch for test bots whose fixed sample of lives predates the shop offer (tests/fame.test.ts). On in the game. */
export const PARTNERSHIPS = { offers: true };

/** The partner who runs the shop full time, with less capital than the other side, gets this many share points more. */
export const LABOUR_SHARE = 10;
/** The till keeps this share of the starting capital; only what is above it is paid out. */
export const RESERVE = 0.2;
/** The starting capital goes into fittings, tools and stock, all but the reserve the till starts with. */
export const FITTINGS = 1 - RESERVE;
/** A leaving side sells its share at book value less this. */
export const BUYOUT_DISCOUNT = 0.2;
/** And is paid in this many yearly instalments. */
export const BUYOUT_YEARS = 3;
/** Fittings sell for this share of their value when a shop closes. */
export const FIRE_SALE = 0.5;
/** The friend can first ask to leave after this many years. */
export const SETTLE_YEARS = 4;
/** The player's capital when joining as an equal partner, and as a small one, in years of cost of living. */
export const JOIN_COL = 1;
export const MINOR_COL = 0.5;
/** The friend's capital: half the household's till, between these (years of cost of living). */
export const PARTNER_MIN_COL = 0.4;
export const PARTNER_MAX_COL = 1;
/** Book lines kept per partnership. */
export const BOOK_YEARS = 12;
/**
 * The yearly result as a share of the starting capital: a crisis, a bad, an ordinary and a good year. The reserve
 * carries one bad year; a crisis, or a bad year before the till is full again, empties it (a capital call).
 */
export const MARGINS = { crisis: -0.45, bad: -0.18, ok: 0.1, good: 0.28 } as const;

export type Trade = 'repair' | 'bakery' | 'cafe';

/** One year of the shop's own books. Both sides' parts are kept, so the statement can show them. */
export interface PtYear {
  y: number;
  /** The year's result before anything is paid out (profit or loss). */
  result: number;
  /** Paid out this year: to the player's family and to the friend's household. */
  toPlayer: number;
  toPartner: number;
  /** Put in this year (opening capital, capital calls, covering the other side). */
  inPlayer: number;
  inPartner: number;
  /** The till at the end of the year. */
  till: number;
  /** The player's share that year (percent). */
  share: number;
  /** What happened besides trading. */
  ev?: 'open' | 'call' | 'cover' | 'closed' | 'sold' | 'bought' | 'heir' | 'newPartner';
  /**
   * The till's own movements, so every line balances (05-DUKKAN): open + result + inPlayer + inPartner + disposal
   * + writeOff - invest - toPlayer - toPartner = till. Lines from saves before this have no `open` and are not checked.
   */
  open?: number;
  /** Put from the till into fittings (the opening fit-out). */
  invest?: number;
  /** Fittings sold into the till when the shop closed. */
  disposal?: number;
  /** An overdrawn till nobody pays when the shop closes (limited liability). */
  writeOff?: number;
  /** Share prices paid this year between the families, outside the till: who paid, and which holder was paid or paid. */
  deals?: PtDeal[];
}

/** A share price instalment between the two families. It never passes through the shop's till. */
export interface PtDeal {
  /** 'partner': the friend's household paid the player's family; 'player': the player's family paid the household. */
  payer: 'partner' | 'player';
  amt: number;
  /** The family member who held the family's side when it was paid (the heir after a succession). */
  holderId: string;
}

/** A share sold to the other side, paid in yearly instalments. */
export interface PtBuyout {
  /** Who pays: the friend's household buying the player's share, or the player buying the friend's. */
  payer: 'partner' | 'player';
  y: number;
  total: number;
  remaining: number;
  instalment: number;
  lastPaidY?: number;
}

export interface Partnership {
  id: string;
  hhId: string;
  trade: Trade;
  since: number;
  /** The player's family member who holds the family's share (passes to the heir). */
  holderId: string;
  holderName: string;
  /** The first holder, once the share was inherited. */
  inheritedFrom?: string;
  /** The offer this shop was opened from (ptOfferId): one offer opens at most one shop, whichever event showed it. */
  offerId?: string;
  /** The friend who runs the shop (their household's child; a successor of the same household after a death). */
  partnerId: string;
  partnerName: string;
  /**
   * Capital put in by each side over the years: history only, never changed by a sale or a buyout. Who owns the shop
   * now is playerShare(pt), which also reads `solo` and `state` (a sold or closed shop is owned by nobody here).
   */
  playerPut: number;
  partnerPut: number;
  /** The size of the shop: the starting capital (the yearly result is a share of it). */
  base: number;
  fittings: number;
  till: number;
  state: 'open' | 'closed';
  /** The player's family bought the friend out: the shop is theirs alone. */
  solo?: boolean;
  closedY?: number;
  closedHow?: 'closed' | 'sold';
  lastYear: number;
  /** A decision waiting for the player: a capital call or the friend leaving. */
  due?: { kind: 'call'; y: number; need: number } | { kind: 'out'; y: number; why: 'gone' | 'wants' | 'broke' };
  buyout?: PtBuyout;
  book: PtYear[];
}

// ---------------------------------------------------------------- reading

export const partnershipsOf = (s: GameState): Partnership[] => s.partnerships ?? [];
export const partnershipHousehold = (s: GameState, pt: Partnership): Household | undefined => s.households?.list.find((h) => h.id === pt.hhId);
const col = (s: GameState) => getCountry(s.player.countryId).costOfLiving;

/**
 * The player's family share in percent (0–100) as it stands now; the friend's is the rest. A closed shop, or one
 * whose share was sold, is owned by nobody on the player's side (0), whatever the capital history says.
 */
export function playerShare(pt: Pick<Partnership, 'playerPut' | 'partnerPut' | 'solo'> & Partial<Pick<Partnership, 'state'>>): number {
  if (pt.state === 'closed') return 0;
  if (pt.solo || pt.partnerPut <= 0) return 100;
  if (pt.playerPut <= 0) return 0;
  const raw = (100 * pt.playerPut) / (pt.playerPut + pt.partnerPut);
  // the friend runs the shop: with less capital, the work earns them LABOUR_SHARE points more
  // but never takes the bigger investor below an even split: covering a capital call alone once turned 50% into 47%
  const share = pt.partnerPut < pt.playerPut ? Math.max(50, raw - LABOUR_SHARE) : raw;
  return Math.max(0, Math.min(100, Math.round(share)));
}

/** What the shop is worth on its books: fittings plus a till that is not overdrawn, less what an overdrawn till owes. */
export const bookValue = (pt: Partnership) => Math.max(0, pt.fittings + pt.till);

/** A share sold to the other side: its book value, less the discount. */
export const buyoutPrice = (pt: Partnership, share: number) => Math.round((bookValue(pt) * share * (1 - BUYOUT_DISCOUNT)) / 100);

/** The partnership the current player holds a live share in (one at a time). */
export const heldPartnership = (s: GameState): Partnership | undefined => partnershipsOf(s).find((pt) => pt.state === 'open' && pt.holderId === s.player.id);

/** The player's side, as wealth: their share of the shop's books and a buyout still owed to them, less one they owe. */
export function partnershipWorth(s: GameState): number {
  let sum = 0;
  for (const pt of partnershipsOf(s)) {
    if (pt.holderId !== s.player.id) continue;
    if (pt.state === 'open') sum += (bookValue(pt) * playerShare(pt)) / 100;
    const bo = pt.buyout;
    if (bo && bo.remaining > 0) sum += bo.payer === 'partner' ? bo.remaining : -bo.remaining;
  }
  return Math.round(sum);
}

/** Econ v2 (engine/estate.ts): buy-outs the family still owes the other family; they pass to the heir. No RNG. */
export function partnershipDebts(s: GameState): number {
  let sum = 0;
  for (const pt of partnershipsOf(s)) {
    if (pt.holderId !== s.player.id) continue;
    const bo = pt.buyout;
    if (bo && bo.remaining > 0 && bo.payer !== 'partner') sum += bo.remaining;
  }
  return Math.round(sum);
}

// ---------------------------------------------------------------- seeds

const salt = (s: GameState) => s.households?.salt ?? 0;
const seed = (s: GameState, pt: Partnership | string, ...parts: (string | number)[]) =>
  stableSeed(`${salt(s)}:${typeof pt === 'string' ? pt : pt.id}:${parts.join(':')}`);
const roll = (s: GameState, pt: Partnership | string, ...parts: (string | number)[]) => (seed(s, pt, ...parts) % 100_000) / 100_000;

// ---------------------------------------------------------------- the offer

/** An old family friend: a household the family has known since an earlier generation, and still close. */
const OLD_FRIEND_BOND = 30;

/** The household whose child offers the current player a shop, and that child. No RNG. */
export function partnerOffer(s: GameState): { hh: Household; kid: Person } | undefined {
  if (!PARTNERSHIPS.offers || !HOUSEHOLDS.visible || s.daily || s.dead || s.player.jailYears > 0) return undefined;
  if (s.dynasty.generation < 2) return undefined;
  const age = ageOf(s, s.player);
  if (age < 22 || age > 50) return undefined;
  if (heldPartnership(s) || s.player.flags.pt_offered !== undefined) return undefined;
  if (s.player.money < Math.round(col(s) * MINOR_COL)) return undefined;
  for (const hh of s.households?.list ?? []) {
    // an old family friend: the neighbours (relatives are family, not partners in this version)
    if (hh.archived || hh.kind !== 'neighbour' || hh.memberIds.includes(s.player.id)) continue;
    if (hh.tie.gen >= s.dynasty.generation || hh.bond < OLD_FRIEND_BOND || hh.heirDue !== undefined || hh.band === 'struggling') continue;
    // with the family-shop bridge on (lab), a household with an old story offers only through its memory meeting's
    // written terms (base.pt_terms): the same person never brings the offer twice
    if (FAMILY_SHOP_BRIDGE.on && memoryRoot(s, hh) !== undefined) continue;
    // never in the year the heir settled an old matter with them: the offer comes a little later
    if (hh.decisions.some((d) => d.y >= s.year - 1 && d.byId === s.player.id)) continue;
    const kid = householdChild(s, hh);
    if (!kid || kid.id === s.player.id) continue;
    const ka = ageOf(s, kid);
    if (ka < 20 || ka > 50) continue;
    return { hh, kid };
  }
  return undefined;
}

/** The trade of the next shop (the offer names it before the shop opens). */
export function nextTrade(s: GameState): Trade {
  const trades: Trade[] = ['repair', 'bakery', 'cafe'];
  return trades[seed(s, `pt${(s.partnerships?.length ?? 0) + 1}`, 'trade') % trades.length];
}

/** The friend's capital: half the household's till, between PARTNER_MIN_COL and PARTNER_MAX_COL years of living costs. */
export function partnerCapital(s: GameState, hh: Household): number {
  const c = col(s);
  return Math.round(Math.max(c * PARTNER_MIN_COL, Math.min(c * PARTNER_MAX_COL, hh.cash * 0.5)) / 100) * 100;
}
export const joinCapital = (s: GameState, minor: boolean) => Math.round((col(s) * (minor ? MINOR_COL : JOIN_COL)) / 100) * 100;

/** The earlier generation's last decision about this household (the album shows the new one came from it). */
export function earlierDecision(s: GameState, hh: Household): number | undefined {
  for (let i = hh.decisions.length - 1; i >= 0; i--) if (hh.decisions[i].gen < s.dynasty.generation) return i;
  return undefined;
}

function line(pt: Partnership, y: number): PtYear {
  let e = pt.book[pt.book.length - 1];
  if (!e || e.y !== y) {
    e = { y, result: 0, toPlayer: 0, toPartner: 0, inPlayer: 0, inPartner: 0, till: pt.till, share: playerShare(pt), open: pt.till };
    pt.book.push(e);
    if (pt.book.length > BOOK_YEARS) pt.book.splice(0, pt.book.length - BOOK_YEARS);
  }
  return e;
}
const close = (pt: Partnership, e: PtYear) => {
  e.till = pt.till;
  e.share = playerShare(pt);
};

/** Opens the shop: the player's capital through changeCash (companyCapital), the friend's from their household's till. */
export function openPartnership(s: GameState, hh: Household, kid: Person, minor: boolean, offerId?: string, opts: { trade?: Trade; from?: number } = {}): Partnership {
  // the same offer shown by two events (the neighbour's offer and the written terms of a memory meeting) opens one shop
  const already = offerId ? (s.partnerships ?? []).find((p) => p.offerId === offerId) : undefined;
  if (already) return already;
  const mine = joinCapital(s, minor);
  const theirs = partnerCapital(s, hh);
  const list = (s.partnerships ??= []);
  const id = `pt${list.length + 1}`;
  const base = mine + theirs;
  const pt: Partnership = {
    id,
    hhId: hh.id,
    trade: opts.trade ?? nextTrade(s),
    since: s.year,
    holderId: s.player.id,
    holderName: s.player.firstName,
    partnerId: kid.id,
    partnerName: kid.firstName,
    playerPut: mine,
    partnerPut: theirs,
    base,
    fittings: Math.round(base * FITTINGS),
    till: base - Math.round(base * FITTINGS),
    state: 'open',
    lastYear: s.year,
    book: [],
    ...(offerId && { offerId }),
  };
  changeCash(s, -mine, 'companyCapital');
  hh.cash -= theirs;
  hh.band = bandOf(hh.cash, col(s));
  const e = line(pt, s.year);
  e.open = 0;
  e.inPlayer = mine;
  e.inPartner = theirs;
  e.invest = pt.fittings;
  e.ev = 'open';
  close(pt, e);
  list.push(pt);
  record(s, pt, 'ptJoin', mine, opts.from);
  return pt;
}

// ---------------------------------------------------------------- the year

export interface PartnershipNews {
  pt: Partnership;
  k: 'year' | 'call' | 'out' | 'successor' | 'boIn' | 'boOut' | 'boLate';
  amt?: number;
  /** The result and both sides' parts (k 'year'). */
  e?: PtYear;
  /** The new partner's name (k 'successor'). */
  n?: string;
}

const partnerAlive = (s: GameState, hh: Household | undefined, pt: Partnership) => !!hh && !hh.archived && aliveIn(s, hh, pt.partnerId);

/** The skill that moves the odds: the smarts of whoever runs the shop (the friend; the player once alone). */
function skillShift(s: GameState, pt: Partnership): number {
  const q = pt.solo ? s.player : hhPerson(s, pt.partnerId);
  const smarts = q?.stats.smarts ?? 50;
  return Math.max(-8, Math.min(8, Math.round((smarts - 50) / 4)));
}

/** The yearly result as a share of the starting capital (stableSeed only). */
export function yearMargin(s: GameState, pt: Partnership, y: number): number {
  const d = seed(s, pt, y, 'demand') % 100;
  const shift = skillShift(s, pt);
  return d < 6 - Math.round(shift / 4) ? MARGINS.crisis : d < 25 - shift ? MARGINS.bad : d < 65 - shift ? MARGINS.ok : MARGINS.good;
}

/** A share price instalment, written on the year's line of the shop's book (it never touches the till). */
function deal(pt: Partnership, y: number, payer: PtDeal['payer'], amt: number): void {
  const e = line(pt, y);
  (e.deals ??= []).push({ payer, amt, holderId: pt.holderId });
}

/** A buyout instalment, at most once a year. The friend's household pays only while its till allows. */
function payBuyout(s: GameState, pt: Partnership, hh: Household | undefined, out: PartnershipNews[]): void {
  const bo = pt.buyout;
  if (!bo || bo.remaining <= 0 || bo.lastPaidY === s.year || bo.y === s.year || pt.holderId !== s.player.id) return;
  const amt = Math.min(bo.remaining, bo.instalment);
  if (bo.payer === 'partner') {
    if (!hh || hh.archived) {
      // nobody is left to pay: the rest dies with the household, like a family loan
      out.push({ pt, k: 'boLate', amt: bo.remaining });
      bo.remaining = 0;
      return;
    }
    if (hh.cash - amt < REPAY_CUSHION * col(s)) {
      out.push({ pt, k: 'boLate', amt });
      return;
    }
    hh.cash -= amt;
    changeCash(s, amt, 'companySale');
    deal(pt, s.year, 'partner', amt);
    out.push({ pt, k: 'boIn', amt });
  } else {
    if (!hh || hh.archived) {
      // nobody is left to be paid: the rest is not owed to anyone
      bo.remaining = 0;
      return;
    }
    changeCash(s, -amt, 'companyCapital');
    hh.cash += amt;
    deal(pt, s.year, 'player', amt);
    out.push({ pt, k: 'boOut', amt });
  }
  bo.remaining -= amt;
  bo.lastPaidY = s.year;
  if (hh) hh.band = bandOf(hh.cash, col(s));
}

/**
 * The yearly turn of every partnership (content/base/households.ts householdsYear, after the households' own year):
 * buyout instalments, a new runner after the friend's death, the year's trade, the payout by share or a capital
 * call, and the friend asking to leave. At most once a year per partnership.
 */
export function partnershipsOnYear(s: GameState): PartnershipNews[] {
  const out: PartnershipNews[] = [];
  if (!HOUSEHOLDS.visible || s.daily || s.dead) return out;
  for (const pt of partnershipsOf(s)) {
    const hh = partnershipHousehold(s, pt);
    payBuyout(s, pt, hh, out);
    if (pt.state !== 'open' || pt.lastYear >= s.year || pt.holderId !== s.player.id) continue;
    pt.lastYear = s.year;
    // a decision is waiting: the shop waits for it
    if (pt.due) continue;
    if (!pt.solo && !partnerAlive(s, hh, pt)) {
      // the friend died: their household's grown child takes their place; with nobody, the friend's side leaves
      const next = hh && !hh.archived ? householdChild(s, hh) : undefined;
      if (next && next.id !== s.player.id && ageOf(s, next) >= 18) {
        pt.partnerId = next.id;
        pt.partnerName = next.firstName;
        line(pt, s.year).ev = 'newPartner';
        out.push({ pt, k: 'successor', n: next.firstName });
      } else {
        pt.due = { kind: 'out', y: s.year, why: 'gone' };
        out.push({ pt, k: 'out' });
        continue;
      }
    }
    const e = line(pt, s.year);
    e.result = Math.round(pt.base * yearMargin(s, pt, s.year));
    pt.till += e.result;
    const reserve = Math.round(pt.base * RESERVE);
    if (pt.till < 0) {
      pt.due = { kind: 'call', y: s.year, need: reserve - pt.till };
      e.ev = 'call';
      close(pt, e);
      out.push({ pt, k: 'call', amt: reserve - pt.till, e });
      continue;
    }
    const paid = Math.max(0, pt.till - reserve);
    if (paid > 0) {
      const sh = playerShare(pt);
      e.toPlayer = Math.round((paid * sh) / 100);
      e.toPartner = paid - e.toPlayer;
      pt.till -= paid;
      if (e.toPlayer) changeCash(s, e.toPlayer, 'companyDistribution');
      if (hh && e.toPartner) {
        hh.cash += e.toPartner;
        hh.band = bandOf(hh.cash, col(s));
      }
    }
    close(pt, e);
    out.push({ pt, k: 'year', e });
    // the friend may want out after a few years: more often when their household struggles or the families drifted
    if (!pt.solo && hh && s.year - pt.since >= SETTLE_YEARS) {
      const chance = hh.band === 'struggling' ? 0.25 : hh.bond < 35 ? 0.08 : 0.03;
      if (roll(s, pt, s.year, 'leave') < chance) {
        pt.due = { kind: 'out', y: s.year, why: hh.band === 'struggling' ? 'broke' : 'wants' };
        out.push({ pt, k: 'out' });
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------- the decisions

/** The parts of a capital call: the player's (by share) and the friend's. */
export function callParts(pt: Partnership): { mine: number; theirs: number; need: number } {
  const need = pt.due?.kind === 'call' ? pt.due.need : 0;
  const mine = Math.round((need * playerShare(pt)) / 100);
  return { need, mine, theirs: need - mine };
}

/** The friend's household can pay its part of a call and stay out of debt. */
export function partnerCanPay(s: GameState, pt: Partnership): boolean {
  const hh = partnershipHousehold(s, pt);
  return !pt.solo && !!hh && !hh.archived && partnerAlive(s, hh, pt) && hh.cash >= callParts(pt).theirs;
}

/** The friend's household could buy the player's share: alive, not struggling, and able to refill the till alone. */
export function partnerCanBuy(s: GameState, pt: Partnership): boolean {
  const hh = partnershipHousehold(s, pt);
  if (pt.solo || !hh || hh.archived || !partnerAlive(s, hh, pt) || hh.band === 'struggling') return false;
  return hh.cash >= callParts(pt).need + col(s) * REPAY_CUSHION;
}

function record(s: GameState, pt: Partnership, kind: HhDecision['kind'], amt?: number, fromIdx?: number): void {
  const hh = partnershipHousehold(s, pt);
  if (!hh) return;
  const from = fromIdx ?? earlierDecision(s, hh);
  decide(s, hh, { kind, amt, withId: pt.partnerId, withName: pt.partnerName, ...(from !== undefined && kind === 'ptJoin' ? { from } : {}) });
}

/** A capital call answered by both sides, each by share. */
export function payCall(s: GameState, pt: Partnership): void {
  const { need, mine, theirs } = callParts(pt);
  const hh = partnershipHousehold(s, pt)!;
  // the year's line first, so it opens with the till as it stood before the money came in
  const e = line(pt, s.year);
  changeCash(s, -mine, 'companyCapital');
  hh.cash -= theirs;
  hh.band = bandOf(hh.cash, col(s));
  pt.playerPut += mine;
  pt.partnerPut += theirs;
  pt.till += need;
  e.inPlayer += mine;
  e.inPartner += theirs;
  delete pt.due;
  close(pt, e);
  record(s, pt, 'ptPay', mine);
}

/** The player refills the till alone: the friend's share shrinks (dilution). */
export function coverCall(s: GameState, pt: Partnership): void {
  const { need } = callParts(pt);
  const e = line(pt, s.year);
  changeCash(s, -need, 'companyCapital');
  pt.playerPut += need;
  pt.till += need;
  e.inPlayer += need;
  e.ev = 'cover';
  delete pt.due;
  close(pt, e);
  record(s, pt, 'ptCover', need);
}

/** Closes the shop: the fittings sell for half, the till pays what the shop owes, the rest is split by share. */
export function closeShop(s: GameState, pt: Partnership): { mine: number; theirs: number } {
  const hh = partnershipHousehold(s, pt);
  const disposal = Math.round(pt.fittings * FIRE_SALE);
  const left = Math.max(0, disposal + pt.till);
  const sh = playerShare(pt);
  const mine = Math.round((left * sh) / 100);
  const theirs = left - mine;
  if (mine) changeCash(s, mine, 'companySale');
  if (hh && theirs) {
    hh.cash += theirs;
    hh.band = bandOf(hh.cash, col(s));
  }
  const e = line(pt, s.year);
  e.disposal = (e.disposal ?? 0) + disposal;
  if (disposal + pt.till < 0) e.writeOff = (e.writeOff ?? 0) - (disposal + pt.till);
  e.toPlayer += mine;
  e.toPartner += theirs;
  e.ev = 'closed';
  pt.till = 0;
  pt.fittings = 0;
  pt.state = 'closed';
  pt.closedY = s.year;
  pt.closedHow = 'closed';
  delete pt.due;
  close(pt, e);
  // the closing line keeps the share the last money was split by; the shop itself is owned by nobody now
  e.share = sh;
  record(s, pt, 'ptClose', mine);
  return { mine, theirs };
}

/** The player sells the family's share to the friend; their household refills the till and pays in instalments. */
export function sellShare(s: GameState, pt: Partnership): number {
  const hh = partnershipHousehold(s, pt)!;
  const { need } = callParts(pt);
  // priced as the shop stands, overdrawn till and all: the friend's refill afterwards is theirs alone
  const price = buyoutPrice(pt, playerShare(pt));
  const e = line(pt, s.year);
  if (need) {
    hh.cash -= need;
    pt.partnerPut += need;
    pt.till += need;
  }
  pt.buyout = { payer: 'partner', y: s.year, total: price, remaining: price, instalment: Math.ceil(price / BUYOUT_YEARS) };
  e.inPartner += need;
  e.ev = 'sold';
  pt.state = 'closed';
  pt.closedY = s.year;
  pt.closedHow = 'sold';
  delete pt.due;
  close(pt, e);
  hh.band = bandOf(hh.cash, col(s));
  record(s, pt, 'ptSell', price);
  return price;
}

/** The player buys the friend's share (they are leaving or gone): paid in instalments, the shop is the family's alone. */
export function buyOut(s: GameState, pt: Partnership): number {
  const price = buyoutPrice(pt, 100 - playerShare(pt));
  pt.buyout = { payer: 'player', y: s.year, total: price, remaining: price, instalment: Math.ceil(price / BUYOUT_YEARS) };
  // the first instalment is paid on the day, from the player's own decision; it goes to the friend's household, not
  // into the till, so it is a deal on the book and not capital put in (both sides' capital history stays as it was)
  const first = Math.min(price, pt.buyout.instalment);
  const hh = partnershipHousehold(s, pt);
  if (!hh || hh.archived) {
    // V2.1 P0-3: nobody is left to be paid (as payBuyout): nothing leaves the player's account and nothing is owed.
    // Before, the first instalment left the account and reached no one.
    pt.buyout.remaining = 0;
  } else if (first) {
    changeCash(s, -first, 'companyCapital');
    hh.cash += first;
    hh.band = bandOf(hh.cash, col(s));
    pt.buyout.remaining -= first;
    pt.buyout.lastPaidY = s.year;
    deal(pt, s.year, 'player', first);
  }
  const e = line(pt, s.year);
  e.ev = 'bought';
  pt.solo = true;
  delete pt.due;
  close(pt, e);
  record(s, pt, 'ptBuyout', price);
  return price;
}

/** The friend's answer to the offer, recorded in the album (the player said no). */
/**
 * The identity of one shop offer: one household's child, to one generation of the player's family. The neighbour's
 * offer (base.pt_offer) and the written terms of a memory meeting (base.pt_terms) about the same person are the same
 * offer, and it is answered once.
 */
export const ptOfferId = (s: GameState, hh: Household, kid: Person | string): string => `${hh.id}:${typeof kid === 'string' ? kid : kid.id}:g${s.dynasty.generation}`;

/** The offer was answered already (a shop opened from it, or a join or a no in the household's book this generation). */
export function offerAnswered(s: GameState, hh: Household, kidId: string): boolean {
  const id = ptOfferId(s, hh, kidId);
  if ((s.partnerships ?? []).some((p) => p.offerId === id)) return true;
  return hh.decisions.some((d) => (d.kind === 'ptJoin' || d.kind === 'ptNo') && d.withId === kidId && d.gen === s.dynasty.generation);
}

/**
 * What an offer would be, before anything is signed: the same numbers openPartnership uses. Moves nothing.
 * (Shape agreed with pilot/shop-v2, which owns this function; this branch carries a copy until the two meet.)
 */
export interface OfferPreview {
  offerId: string;
  trade: Trade;
  /** The friend's capital. */
  theirs: number;
  /** The player's capital and share: in full, or half. */
  join: { mine: number; share: number };
  minor: { mine: number; share: number };
  /** The reserve the till keeps when the player joins in full (a fifth of the starting capital). */
  reserve: number;
}
export function offerPreview(s: GameState, hh: Household, kid: Person, trade?: Trade): OfferPreview {
  const theirs = partnerCapital(s, hh);
  const part = (minor: boolean) => {
    const mine = joinCapital(s, minor);
    return { mine, share: playerShare({ playerPut: mine, partnerPut: theirs }) };
  };
  const join = part(false);
  const base = join.mine + theirs;
  return { offerId: ptOfferId(s, hh, kid), trade: trade ?? nextTrade(s), theirs, join, minor: part(true), reserve: base - Math.round(base * FITTINGS) };
}

export function declineOffer(s: GameState, hh: Household, kid: Person, offerId?: string, fromIdx?: number): void {
  if (offerId && offerAnswered(s, hh, kid.id)) return;
  const from = fromIdx ?? earlierDecision(s, hh);
  decide(s, hh, { kind: 'ptNo', withId: kid.id, withName: kid.firstName, ...(from !== undefined ? { from } : {}) });
}

/** Base pack onInherit: the family's share (and a buyout owed either way) passes to the heir. */
export function partnershipsOnInherit(prev: Player, next: Player, s: GameState): void {
  for (const pt of partnershipsOf(s)) {
    if (pt.holderId !== prev.id) continue;
    const live = pt.state === 'open' || (pt.buyout?.remaining ?? 0) > 0;
    if (!live) continue;
    pt.inheritedFrom = pt.inheritedFrom ?? prev.id;
    pt.holderId = next.id;
    pt.holderName = next.firstName;
    if (pt.state === 'open') line(pt, s.year).ev ??= 'heir';
  }
}

/** The partnership with a decision waiting for the current player. */
export const duePartnership = (s: GameState): Partnership | undefined =>
  HOUSEHOLDS.visible && !s.daily && !s.dead ? partnershipsOf(s).find((pt) => pt.state === 'open' && pt.due && pt.holderId === s.player.id) : undefined;
