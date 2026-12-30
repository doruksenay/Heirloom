import type { GameState, Person, Player } from './types';
import { getCountry } from './world';
import { HANDOVER_GIFT, canBorrow, homeEquity, inheritanceTax, mortgagePayoff, newMortgage, usableOutside } from './economy';
import { allJobs, enabledPacks, packInheritCash, packInheritDebts, packInheritExtra, packInheritShift, packInheritTax, packNetWorth } from '../content/registry';
import { ageOf, heirOwnSavings } from './context';
import { heirOwnFlat } from './family-invest';
import { salaryFor } from './careers';
import { heirRung } from './npc-plans';

/**
 * Econ v2 (2026-12-15): one settlement of a family estate, used by the heir picker (preview) and by continueAsChild
 * (the real thing), so what the card shows is what the heir gets. Pure: no RNG, no writes.
 *
 * The rules, in the order they apply:
 * 1. The parent's books: cash (negative = unsecured debt), the home (value less what is owed on it) and everything the
 *    packs hold (business, things, property, shares, claims, all net of their own loans). Their sum is the parent's net
 *    worth, as the life summary shows it.
 * 2. Death: all the cash is the estate. Hand-over: HANDOVER_GIFT of the savings is given now; the parent keeps the rest
 *    and it is shared out between the same children at their death (Person.estate, estateWays). Debt never stays with a
 *    living parent: at a hand-over all of it goes to the heir.
 * 3. Tax on the cash given (allowance once per estate); the packs' own tax on their holdings (inheritTax).
 * 4. Death only: when the debts are bigger than everything, the heir takes the home and the business with the debt up
 *    to their value, and the rest dies with the parent, except money the parent gave this heir in the last
 *    CLAWBACK_YEARS years: that is clawed back for the creditors (gift-then-die).
 * 5. What is left is split equally between the children (a grandchild heir takes a part beside them). The heir takes
 *    every in-kind thing (the home, the business, the holdings, the things) and the cash beyond their part; when the
 *    in-kind things are worth more than their part, the brothers and sisters are paid the difference: from the cash of
 *    the estate, at a hand-over from the savings the parent keeps, then from the heir's own savings above a year of
 *    living costs, then with a loan on the home (only while the bank would lend it on the heir's pay), else the home
 *    is sold and the money shared. The player may also choose to sell. A child heir (under 18) keeps the home and owes
 *    the rest to the brothers and sisters as family debt. What no sale can pay (a business worth more than the heir's
 *    part, with no home) is family debt too. A family trust is not shared: the heir gets it on top of their part.
 * 6. The heir's net worth afterwards is their own savings plus their part (minus any clawed-back gifts); in an
 *    insolvent estate, their own savings minus the gifts clawed back.
 */

/** Gifts to the heir in this many years before an insolvent death are clawed back for the creditors. */
export const CLAWBACK_YEARS = 5;
/** The heir keeps this many years of living costs of their own savings before paying brothers and sisters from them. */
export const BUYOUT_CUSHION_COL = 1;

export type EstateMode = 'death' | 'handover';
export type HomeChoice = 'keep' | 'sell';

export interface SiblingShare {
  id: string;
  name: string;
  /** Their part of the estate (game dollars). */
  amount: number;
  /** What the heir still owes them of it as family debt (part of `amount`). */
  owed: number;
}

/**
 * The itemised settlement. All amounts in game dollars (display with fmtMoney). Stored on the new player
 * (Player.inheritance) and on the previous life's record (LifeRecord.settlement); `v` is the shape version.
 *
 * Identities that always hold (tests/econ-v2-estate.test.ts):
 * - parentNetWorth = cash + homeEquity + holdings
 * - death:    parentNetWorth + writtenOff + clawback = tax + packTax + propSaleCost + Σ siblings.amount + heirPart  (all shared out)
 * - handover: parentNetWorth = tax + packTax + propSaleCost + kept + Σ siblings.amount + heirPart    (kept = still the parent's)
 * - netWorth = own − clawback + heirPart − loanRounding (+ the heir's own flat when the parents rented); `actual` is
 *   what was measured after the packs' hooks ran
 */
export interface EstateSettlement {
  v: 1;
  year: number;
  mode: EstateMode;
  fromId: string;
  fromName: string;
  heirId: string;
  heirName: string;
  /** How many shares the estate was split into (living children, plus one for a grandchild heir). */
  ways: number;
  // ---- the parent's books
  cash: number;
  /** Market value of the owned home (0 when renting). */
  homeValue: number;
  /** What was still owed on the home (it goes with the home). */
  mortgage: number;
  homeEquity: number;
  /** Business, things, property and shares, claims: what the packs count, net of their own loans. */
  holdings: number;
  /** Business and partnership loans already netted in `holdings` (they go with the business). */
  businessDebt: number;
  parentNetWorth: number;
  // ---- the settlement
  /** Hand-over: the savings the parent keeps (after paying brothers and sisters from it, if needed). */
  kept: number;
  /** Hand-over: the heir's expected part of `kept` at the parent's death, before tax and before the parent spends it. */
  laterShare: number;
  /** Inheritance (or gift) tax on the cash. */
  tax: number;
  /** The packs' tax on their holdings (Property, a company). */
  packTax: number;
  /** Death: debt the estate could not pay, which dies with the parent. */
  writtenOff: number;
  /** Death: gifts to this heir in the last CLAWBACK_YEARS years, paid back to the creditors by the heir. */
  clawback: number;
  /** The part of writtenOff that was the parent's guarantee for a company in the red (missing = 0). */
  guaranteeOff?: number;
  /** A family trust, paid to the heir on top of their equal part (in heirPart; missing = 0). */
  extra?: number;
  /** Each child's equal part of what was shared out (0 in an insolvent estate). */
  fairShare: number;
  siblings: SiblingShare[];
  // ---- what the heir takes
  /** What happened to the family home. */
  homeTo: 'heir' | 'sold' | 'none';
  /** Equity of the home the heir takes, before any buy-out loan (0 when sold or none). */
  home: number;
  /** Holdings taken in kind, after the packs' tax and what was sold to pay it. */
  inKind: number;
  /** Cash from the estate, after paying brothers and sisters and the tax on let property from it, with a family trust
   * (packCash); negative = unsecured debt carried. */
  cashShare: number;
  /** The part of cashShare the packs' hand-over adds or takes (tax on the property, a family trust); missing = 0. */
  packCash?: number;
  /** Tax on the property holdings (part of packTax), and the holdings sold to pay it with their selling costs. */
  propTax?: number;
  propSold?: number;
  propSaleCost?: number;
  /** Unsecured debt of the parent that came to the heir (included in cashShare). */
  debt: number;
  /** Brothers and sisters paid from the heir's own savings. */
  buyoutOwn: number;
  /** Brothers and sisters paid with a new loan on the inherited home (the sum borrowed). */
  buyoutLoan: number;
  /** What clearing that loan costs above the sum borrowed (its instalments round up): a few units. */
  loanRounding?: number;
  /** Still owed to brothers and sisters as family debt (negative cash). */
  familyDebt: number;
  /** The heir's part of the estate, net: in-kind + cash − debt − buy-out. */
  heirPart: number;
  /** The heir's own savings (their working life, and the family's gifts); may be negative for a jobless heir. */
  own: number;
  /** The new character's net worth right after the settlement (preview). */
  netWorth: number;
  /** The new character's net worth as measured after the pack hooks ran (set by continueAsChild). */
  actual?: number;
  /** The home choice that applied, and which ones were open to the player. */
  choice: HomeChoice;
  canKeep: boolean;
  canSell: boolean;
  /** The heir's own flat (a family gift) became their home because the parents rented. */
  ownFlat: number;
}

/** One of the estate's heirs: a child, a grandchild (beside the children) or a niece or nephew (no children left). */
export interface EstateHeir {
  person: Person;
  kind: 'child' | 'grandchild' | 'nibling';
}

const round = Math.round;

/** The heir's yearly gross pay now (0 without a settled job): what a bank looks at for the buy-out loan. */
function heirSalary(s: GameState, q: Person): number {
  if (!q.jobId) return 0;
  const job = allJobs(s.enabledPacks).find((j) => j.id === q.jobId);
  if (!job) return 0;
  const age = ageOf(s, q);
  if (age > 65) return 0;
  return salaryFor(job, heirRung(q, job, age), getCountry(s.player.countryId).wageFactor);
}

/** Gifts of money or a flat this person had in the last CLAWBACK_YEARS years (ChildInvest.gifts). */
export function recentGifts(s: GameState, q: Person): number {
  return round((q.invest?.gifts ?? []).filter((g) => s.year - g.y < CLAWBACK_YEARS).reduce((a, g) => a + g.amt, 0));
}

/**
 * The parent's net worth as the life summary counts it (closeLife): cash + home equity + what the packs hold. Kept
 * here so the settlement and the summary read the same number.
 */
export const netWorthOf = (s: GameState, p: Player = s.player): number => p.money + homeEquity(p.home) + (p === s.player ? packNetWorth(s) : 0);

/**
 * Settles the estate of s.player (the life that just ended: s.dead is set; or, for the pass-the-torch preview, the
 * life that is about to hand over: pass mode 'handover') for one heir. `kids` are the old player's living children.
 * `choice` asks for the home to be kept or sold; a choice that is not open falls back to the default. No RNG.
 */
export function settleEstate(s: GameState, heir: EstateHeir, kids: Person[], mode: EstateMode, choice?: HomeChoice): EstateSettlement {
  const prev = s.player;
  const q = heir.person;
  const country = getCountry(prev.countryId);
  const col = country.costOfLiving;
  const handover = mode === 'handover';

  // 1. the parent's books
  const cash = round(prev.money);
  const owned = prev.home.owned;
  const homeValue = owned ? round(prev.home.value) : 0;
  const mortgage = owned ? round(mortgagePayoff(prev.home.loan)) : 0;
  const homeEq = round(homeEquity(prev.home));
  const holdings = round(packNetWorth(s));
  const businessDebt = round(packInheritDebts(s));
  const parentNetWorth = cash + homeEq + holdings;

  // 2. what is given now
  const debt = Math.max(0, -cash);
  const savings = Math.max(0, cash);
  const gift = handover ? round(savings * HANDOVER_GIFT) : savings;
  let kept = savings - gift;
  // 3. taxes
  const tax = inheritanceTax(gift, country.wageFactor);
  const packTax = round(packInheritTax(s));
  // a company in the red counts up to what its owner signed for, and the heir signs anew (boss onInherit): at a death the
  // part of the parent's guarantee above the bank's standard line ends with them, a debt written off
  const shift = round(packInheritShift(s, handover));
  const inKindAll = holdings + shift - packTax;
  // a family trust is the heir's on top of their part: brothers and sisters get nothing of it
  const extra = round(packInheritExtra(s));
  let pot = gift - tax - debt;

  // 4. an estate that cannot pay its debts (death only; a hand-over passes all of the debt)
  let writtenOff = 0;
  let clawback = 0;
  if (!handover && pot + homeEq + inKindAll < 0) {
    const short = -(pot + homeEq + inKindAll);
    // never more than the unsecured debt (a business deeper in debt than it is worth is already capped in holdings)
    const lost = Math.min(short, debt);
    clawback = Math.min(lost, recentGifts(s, q));
    writtenOff = lost - clawback;
    pot += lost;
  }

  // 5. the split
  const ways = Math.max(1, kids.length + (heir.kind === 'grandchild' ? 1 : 0));
  const shared = pot + homeEq + inKindAll - extra;
  const fairShare = shared > 0 ? shared / ways : 0;
  const others = heir.kind === 'nibling' ? [] : kids.filter((k) => k.id !== q.id);
  const payable = shared > 0 ? fairShare * (ways - 1) : 0;
  let left = payable;
  const fromPot = Math.min(left, Math.max(0, pot));
  pot -= fromPot;
  left -= fromPot;
  // a living parent pays brothers and sisters from what they keep before the heir has to
  if (handover && left > 0) {
    const fromKept = Math.min(left, kept);
    kept -= fromKept;
    left -= fromKept;
  }

  const own = round(heirOwnSavings(s, q));
  const ownFlat = round(heirOwnFlat(s, q));
  const age = ageOf(s, q);
  const minor = age < 18;
  const cushion = BUYOUT_CUSHION_COL * col;
  const ownSpare = Math.max(0, own - cushion);
  const salary = heirSalary(s, q);
  // V2.1 task 6 (P0 note): the bank also counts the income that comes with the estate to the heir: the family business's
  // payout, the rent of let property, fund dividends (economy.ts usableOutside of the parent's books; the parent's own
  // freelance work stays with the parent). Before, only the heir's salary counted, so the heir of a practice or of
  // a rented flat could not keep the family home on a loan the same income would get anyone else.
  const outside = usableOutside(prev, s.year);
  const estateIncome = Math.max(0, outside.business + outside.rent + outside.dividends);
  // what keeping the home takes: the heir's own savings first, then a loan on the home the bank would give
  const needLoan = Math.max(0, left - ownSpare);
  const loanOk = needLoan <= 0 || (!minor && canBorrow(age, salary, needLoan + mortgage, prev.countryId, estateIncome) && needLoan <= homeEq);
  const homeMatters = owned && homeEq > 0 && left > 0;
  const canKeep = !homeMatters || minor || loanOk;
  const canSell = homeMatters && !minor;
  const picked: HomeChoice = canSell && (choice === 'sell' || !canKeep) ? 'sell' : 'keep';

  let homeTo: EstateSettlement['homeTo'] = owned ? 'heir' : 'none';
  let homeTaken = homeEq;
  let buyoutOwn = 0;
  let buyoutLoan = 0;
  let familyDebt = 0;
  if (left > 0) {
    if (picked === 'sell') {
      homeTo = 'sold';
      homeTaken = 0;
      const fromSale = Math.min(left, homeEq);
      pot += homeEq - fromSale;
      left -= fromSale;
    }
    if (left > 0 && !minor) {
      buyoutOwn = round(Math.min(left, ownSpare));
      left -= buyoutOwn;
    }
    if (left > 0 && picked === 'keep' && homeTo === 'heir' && loanOk && !minor) {
      buyoutLoan = round(left);
      left = 0;
    }
    if (left > 0) {
      familyDebt = round(left);
      left = 0;
    }
  }
  // what the packs' hand-over does to that cash (playtest round 7, #54: the tax on the property leaves it, so the heir
  // card and the log named money the Bank never had). It only moves between the cash and the in-kind side.
  const pack = packInheritCash(s, round(pot));
  const cashShare = round(pot + pack.cash);
  const inKind = inKindAll - round(pack.cash) - round(pack.saleCost);
  // the loan is one new mortgage with what was owed before (continueAsChild): its instalments round up, so what it
  // takes to clear it can be a few units more than the sum borrowed; that is part of the heir's cost
  const refi = buyoutLoan > 0 ? round(mortgagePayoff(newMortgage(mortgage + buyoutLoan, age, prev.countryId))) - mortgage - buyoutLoan : 0;
  const heirPart = round(homeTaken + inKind + cashShare - buyoutOwn - buyoutLoan - familyDebt);
  const siblings: SiblingShare[] = shared > 0 ? others.map((k) => ({ id: k.id, name: k.firstName, amount: round(fairShare), owed: 0 })) : others.map((k) => ({ id: k.id, name: k.firstName, amount: 0, owed: 0 }));
  // with a grandchild heir the old player's children are all "others"; the family debt is owed to them in turn
  let owe = familyDebt;
  for (const sib of siblings) {
    const part = Math.min(owe, sib.amount);
    sib.owed = round(part);
    owe -= part;
  }
  const laterShare = handover ? round(kept / ways) : 0;
  return {
    v: 1,
    year: s.year,
    mode,
    fromId: prev.id,
    fromName: prev.firstName,
    heirId: q.id,
    heirName: q.firstName,
    ways,
    cash,
    homeValue,
    mortgage,
    homeEquity: homeEq,
    holdings,
    businessDebt,
    parentNetWorth,
    kept: round(kept),
    laterShare,
    tax,
    packTax,
    writtenOff: round(writtenOff) + Math.max(0, shift),
    clawback: round(clawback),
    ...(extra ? { extra } : {}),
    ...(shift > 0 ? { guaranteeOff: shift } : {}),
    fairShare: round(fairShare),
    siblings,
    homeTo,
    home: homeTaken,
    inKind,
    cashShare,
    ...(pack.cash ? { packCash: round(pack.cash) } : {}),
    ...(pack.tax ? { propTax: round(pack.tax) } : {}),
    ...(pack.sold ? { propSold: round(pack.sold), propSaleCost: round(pack.saleCost) } : {}),
    debt: round(debt - writtenOff - clawback),
    buyoutOwn,
    buyoutLoan,
    ...(refi ? { loanRounding: refi } : {}),
    familyDebt,
    heirPart,
    own,
    netWorth: own - round(clawback) + heirPart - refi + (owned ? 0 : ownFlat),
    choice: picked,
    canKeep,
    canSell,
    ownFlat,
  };
}

/** Packs that hold something for the heir (for the breakdown's "business and holdings" line). */
export const holdingPacks = (s: GameState) => enabledPacks(s.enabledPacks).filter((p) => !!p.netWorth && p.netWorth(s) !== 0).map((p) => p.id);
