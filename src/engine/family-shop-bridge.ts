import { ageOf } from './context';
import { HOUSEHOLDS, aliveIn, hhPerson, type Household } from './households';
import { FAMILY_SHOP_BRIDGE, familyMemory, ideaOf, isKinHousehold, type FamilyMemory, type Idea } from './family-memory';
import { heldPartnership, joinCapital, offerAnswered, ptOfferId, type Trade } from './partnership';
import type { GameState, Person } from './types';

/**
 * The bridge between a family's memory and a real shop offer (Tur 3, task 04, branch pilot/family-shop-bridge).
 *
 * A memory meeting (base.hh_memory) ends with "ask for the terms in writing". With the bridge on, the written terms are
 * the shop's own offer: the same numbers, the same rules, opened by the shop module (engine/partnership.ts) and only
 * when the player signs. The family module gives the context (who, which old story, which idea); the shop module moves
 * every coin and every share.
 *
 * Nothing is stored for the bridge. The pending offer is read from the household's book: the current player's latest
 * 'terms' decision of this generation, not yet answered by a join or a no about the same person (ptOfferId). So a
 * reload, a double tap or the neighbour's offer about the same person can never open a second shop.
 *
 * Off by default (an experiment, FAMILY_SHOP_BRIDGE in engine/family-memory.ts): with it off, "ask for the terms in
 * writing" stays the conversation it was. With it on, a household with an old story offers a shop only this way
 * (engine/partnership.ts partnerOffer skips it), so one person never brings two offers.
 */
export { FAMILY_SHOP_BRIDGE };

/** The written terms are on the table this many years after the meeting; then the draft lapses without a word. */
export const TERMS_YEARS = 1;

/** The event that shows the written terms (content/base/family-shop-bridge.ts). */
export const TERMS_EVENT = 'base.pt_terms';

/** The memory's idea as one of the shop's trades; a greengrocer has no shop books yet, so it stays a conversation. */
export const TRADE_OF: Record<Idea, Trade | undefined> = { bakery: 'bakery', repair: 'repair', cafe: 'cafe', grocer: undefined };

export interface BridgedOffer {
  /** ptOfferId: the same identity the neighbour's offer uses. */
  id: string;
  hh: Household;
  kid: Person;
  /** The 'terms' decision the offer comes from (index into hh.decisions): the ptJoin / ptNo chains to it. */
  termsIndex: number;
  trade: Trade;
  memory: FamilyMemory;
}

/**
 * Whether the terms asked for at this household's meeting can become a real offer: the bridge is on, the player can
 * take a shop (none held, no offer answered in this life), the household can put in its part, the person is alive and
 * of working age, and the idea is a trade the shop knows. `termsIndex` is the 'terms' decision to test.
 */
function viable(s: GameState, hh: Household, termsIndex: number): BridgedOffer | undefined {
  const d = hh.decisions[termsIndex];
  if (!d || d.kind !== 'terms' || d.byId !== s.player.id || d.gen !== s.dynasty.generation || !d.withId) return undefined;
  if (s.year - d.y > TERMS_YEARS) return undefined;
  if (hh.archived || hh.band === 'struggling' || isKinHousehold(s, hh)) return undefined;
  if (!aliveIn(s, hh, d.withId)) return undefined;
  const kid = hhPerson(s, d.withId);
  if (!kid) return undefined;
  const ka = ageOf(s, kid);
  if (ka < 20 || ka > 60) return undefined;
  if (offerAnswered(s, hh, kid.id)) return undefined;
  const memory = familyMemory(s, hh, kid.id);
  if (!memory.source) return undefined;
  const trade = TRADE_OF[ideaOf(s, hh, memory.source)];
  if (!trade) return undefined;
  return { id: ptOfferId(s, hh, kid), hh, kid, termsIndex, trade, memory };
}

/** The player can take a shop at all now (the shop's own once-per-life rule and the bank for half a share). */
function playerFree(s: GameState): boolean {
  if (!FAMILY_SHOP_BRIDGE.on || !HOUSEHOLDS.visible || s.daily || s.dead || s.player.jailYears > 0) return false;
  if (heldPartnership(s) || s.player.flags.pt_offered !== undefined) return false;
  return true;
}

/** The offer the written terms of one household's meeting would open (the meeting's answer asks this). */
export function termsOffer(s: GameState, hh: Household): BridgedOffer | undefined {
  if (!playerFree(s)) return undefined;
  for (let i = hh.decisions.length - 1; i >= 0; i--) if (hh.decisions[i].kind === 'terms') return viable(s, hh, i);
  return undefined;
}

/** The written-terms offer waiting for the player, if any (the latest one; one offer on the table at a time). */
export function bridgedOffer(s: GameState): BridgedOffer | undefined {
  if (!playerFree(s)) return undefined;
  let best: BridgedOffer | undefined;
  for (const hh of s.households?.list ?? []) {
    const o = termsOffer(s, hh);
    if (o && (!best || hh.decisions[o.termsIndex].y > best.hh.decisions[best.termsIndex].y)) best = o;
  }
  return best;
}

/** Enough money for at least the half share: the join buttons read this. */
export const canJoin = (s: GameState, minor: boolean) => s.player.money >= joinCapital(s, minor);
