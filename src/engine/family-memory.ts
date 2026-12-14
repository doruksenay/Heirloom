import { ageOf } from './context';
import { HOUSEHOLDS, aliveIn, hhPerson, isKinHousehold, livingMembers, type DecisionKind, type HhDecision, type Household } from './households';
import { stableSeed } from './rng';
import type { GameState, Person, RelationKind } from './types';

/**
 * Families remember each other (Doruk, 2026-12-14, task 04-AILELER, branch pilot/family-memory).
 *
 * A memory is never stored: it is read from what the save already holds about a household (engine/households.ts):
 * the decisions the player's family made (`decisions`, chained by `from`), the loan they made (`claim`) and the
 * household's own history (`log`). So an album opened twice, an old save or a reload all read the same memory, and
 * no relation number moves unless the player answers something.
 *
 * Two things are kept apart on purpose:
 *  - what a family carries (`inherited`): the answer an earlier generation gave, and whether a later one mended it;
 *  - what the current player and a person of that family think of each other (`personal`): only the player's own
 *    relation with that person, never derived from the parents' story (the young are not blamed for the old).
 *
 * This module moves no money and no shares. The shop team (pilot/shop-succession) reads `familyMemory` /
 * `memoryForPerson` as plain, frozen data; the money of any deal stays theirs and goes through changeCash there.
 */

/** Decisions that start a story (the founder's answer to a request). */
export const ROOT_KINDS: readonly DecisionKind[] = ['lent', 'gift', 'refused'];
/** The answers to a later meeting about an old story (base.hh_memory). Never moved as money. */
export const MEMORY_KINDS: readonly DecisionKind[] = ['terms', 'talk', 'pass'];
/** Later decisions that mend a hard memory. */
const MENDS: readonly DecisionKind[] = ['amends', 'forgive', 'extend', 'decline', 'lend2', 'talk', 'accept'];
/** Later decisions that keep it cold. */
const COOLS: readonly DecisionKind[] = ['distance', 'refuse2', 'collect'];

/**
 * Meetings about old stories happen at all. Only tests/fame.test.ts turns it off: its fixed 300-life sample must keep
 * the rare fame.brand_disaster, which a gen-2 meeting pushes out of its slot (the shared-shop branch has the same switch).
 */
export const FAMILY_MEMORY = { meetings: true };

/**
 * The bridge from a meeting's written terms to the shop's real offer (engine/family-shop-bridge.ts, Tur 3 task 04). A
 * lab switch, off by default. It lives here because the shop's own offer (engine/partnership.ts) reads it too: with it
 * on, a household with an old story makes its offer only through the meeting, never twice.
 */
export const FAMILY_SHOP_BRIDGE = { on: false };

/** An open loan with no instalment for this many years counts as a default (the family stopped paying). */
export const DEFAULT_YEARS = 6;
/** A meeting about an old story comes at least this many years after the hand-over… */
export const MEMORY_AFTER_HANDOVER = 3;
/** …and at least this many years after the family's last answer to that household or any other memory meeting. */
export const MEMORY_GAP = 5;

export type MemoryOutcome = 'refused' | 'gift' | 'repaid' | 'paying' | 'default' | 'forgiven' | 'lost' | 'unknown';
export type InheritedTone = 'grudge' | 'grateful' | 'unpaid' | 'neutral';

/** A reference to the decision a memory comes from (index into `hh.decisions`, plus what it said). */
export interface MemorySource {
  hhId: string;
  index: number;
  y: number;
  gen: number;
  kind: DecisionKind;
  byId: string;
  byName: string;
  withId?: string;
  withName?: string;
  /** The amount of that decision as the save holds it (the same number the ledger booked). */
  amt?: number;
}

export interface FamilyMemory {
  hhId: string;
  familyName: string;
  /** Undefined for a household the family has no known story with (an older save, or nothing ever happened). */
  source?: MemorySource;
  outcome: MemoryOutcome;
  /** What the family carries: from an earlier generation only; the current player's own decisions are not a memory yet. */
  inherited: InheritedTone;
  /** A later decision of the player's family mended a hard memory (grudge or unpaid). */
  repaired: boolean;
  /** The later decision that mended (or cooled) it, latest first. */
  last?: { index: number; y: number; kind: DecisionKind; byName: string };
  /** For a loan: what came back and what is still owed, exactly as the claim holds them. */
  loan?: { paid: number; remaining: number; lastPaidY?: number };
  /** The current player's own tie to `personId` (a relation), or undefined when they have none. */
  personal?: { personId: string; closeness: number };
  /** The household's band (the only view of its money the player has). */
  band: Household['band'];
  /**
   * Two or more generations back and ordinary (not an unpaid debt): a meeting about it weighs half as much (Tur 3,
   * task 04). The album keeps the story as it was.
   */
  faded?: boolean;
  /** The latest meeting about this story (base.hh_memory), if any. */
  meeting?: { y: number; kind: DecisionKind; byName: string; withId?: string; withName?: string };
}

const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

/** A decision as a valid record (older or damaged saves: missing year, generation or kind → not a source). */
function validDecision(d: HhDecision | undefined): d is HhDecision {
  return !!d && isNum(d.y) && isNum(d.gen) && typeof d.kind === 'string' && typeof d.byName === 'string';
}

/** The root of a decision's chain (follows `from` back; stops on a loop or a broken link). */
export function rootIndex(hh: Household, i: number): number {
  const seen = new Set<number>();
  let at = i;
  while (!seen.has(at)) {
    seen.add(at);
    const d = hh.decisions[at];
    if (!d || d.from === undefined || !hh.decisions[d.from]) return at;
    at = d.from;
  }
  return at;
}

/** Every decision that came from root `r` (directly or through others), in order. */
export function chainOf(hh: Household, r: number): number[] {
  const out: number[] = [];
  hh.decisions.forEach((_, i) => {
    if (i !== r && rootIndex(hh, i) === r) out.push(i);
  });
  return out;
}

/** The story this household is remembered for: the latest root decision of an earlier generation. */
export function memoryRoot(s: GameState, hh: Household, opts: { anyGen?: boolean } = {}): number | undefined {
  const gen = s.dynasty.generation;
  for (let i = hh.decisions.length - 1; i >= 0; i--) {
    const d = hh.decisions[i];
    if (!validDecision(d) || d.from !== undefined || !ROOT_KINDS.includes(d.kind)) continue;
    if (opts.anyGen || d.gen < gen) return i;
  }
  return undefined;
}

function loanOutcome(s: GameState, hh: Household, root: HhDecision, chain: HhDecision[]): { outcome: MemoryOutcome; loan?: FamilyMemory['loan'] } {
  if (chain.some((d) => d.kind === 'forgive')) return { outcome: 'forgiven' };
  if (chain.some((d) => d.kind === 'collect')) return { outcome: 'repaid' };
  const cl = hh.claim;
  // the claim is the loan of this root only when it was opened that year (a later loan replaces the claim)
  if (!cl || cl.y !== root.y || !isNum(cl.paidTotal) || !isNum(cl.remaining)) {
    // a later loan replaced it: the heir was only asked for a new loan (lend2 / refuse2) once the old one was settled,
    // and the household's own book says when the last instalment came
    const settled = chain.some((d) => d.kind === 'lend2' || d.kind === 'refuse2') || hh.log.some((e) => e.k === 'repaid' && e.y >= root.y && (!cl || e.y <= cl.y));
    return { outcome: settled ? 'repaid' : 'unknown' };
  }
  const loan = { paid: cl.paidTotal, remaining: cl.remaining, ...(isNum(cl.lastPaidY) && { lastPaidY: cl.lastPaidY }) };
  if (cl.state === 'forgiven') return { outcome: 'forgiven', loan };
  if (cl.state === 'closed') return { outcome: cl.remaining === 0 ? 'repaid' : 'lost', loan };
  return { outcome: s.year - (cl.lastPaidY ?? cl.y) >= DEFAULT_YEARS ? 'default' : 'paying', loan };
}

const TONE: Record<MemoryOutcome, InheritedTone> = {
  refused: 'grudge',
  gift: 'grateful',
  repaid: 'grateful',
  paying: 'grateful',
  forgiven: 'grateful',
  default: 'unpaid',
  lost: 'neutral',
  unknown: 'neutral',
};

/**
 * The memory of one household, read from the save. Pure: it changes nothing, so the album can call it on every render.
 * `personId` (optional) is the person of that household the player is dealing with, for the personal tie.
 */
export function familyMemory(s: GameState, hh: Household, personId?: string, opts: { anyGen?: boolean } = {}): FamilyMemory {
  const r = memoryRoot(s, hh, opts);
  const base: FamilyMemory = { hhId: hh.id, familyName: hh.name, outcome: 'unknown', inherited: 'neutral', repaired: false, band: hh.band };
  const rel = personId ? s.player.relations.find((x) => x.personId === personId) : undefined;
  if (rel && isNum(rel.closeness)) base.personal = { personId: rel.personId, closeness: rel.closeness };
  if (r === undefined) return Object.freeze(base);
  const root = hh.decisions[r];
  const chainIdx = chainOf(hh, r).filter((i) => validDecision(hh.decisions[i]));
  const chain = chainIdx.map((i) => hh.decisions[i]);
  const source: MemorySource = {
    hhId: hh.id,
    index: r,
    y: root.y,
    gen: root.gen,
    kind: root.kind,
    byId: root.byId,
    byName: root.byName,
    ...(root.withId !== undefined && { withId: root.withId }),
    ...(root.withName !== undefined && { withName: root.withName }),
    ...(isNum(root.amt) && { amt: root.amt }),
  };
  let outcome: MemoryOutcome = root.kind === 'refused' ? 'refused' : root.kind === 'gift' ? 'gift' : 'unknown';
  let loan: FamilyMemory['loan'];
  if (root.kind === 'lent') ({ outcome, loan } = loanOutcome(s, hh, root, chain));
  const inherited = TONE[outcome];
  // the latest later answer that mends or cools it decides whether the old hurt is mended
  const turn = [...chainIdx].reverse().find((i) => MENDS.includes(hh.decisions[i].kind) || COOLS.includes(hh.decisions[i].kind));
  const repaired = turn !== undefined && (inherited === 'grudge' || inherited === 'unpaid') && MENDS.includes(hh.decisions[turn].kind);
  const meetIdx = [...chainIdx].reverse().find((i) => MEMORY_KINDS.includes(hh.decisions[i].kind));
  const faded = root.gen <= s.dynasty.generation - 2 && inherited !== 'unpaid';
  const out: FamilyMemory = {
    ...base,
    source,
    outcome,
    inherited,
    repaired,
    ...(faded && { faded }),
    ...(turn !== undefined && { last: { index: turn, y: hh.decisions[turn].y, kind: hh.decisions[turn].kind, byName: hh.decisions[turn].byName } }),
    ...(loan && { loan }),
    ...(meetIdx !== undefined && {
      meeting: { y: hh.decisions[meetIdx].y, kind: hh.decisions[meetIdx].kind, byName: hh.decisions[meetIdx].byName, withId: hh.decisions[meetIdx].withId, withName: hh.decisions[meetIdx].withName },
    }),
  };
  if (out.loan) Object.freeze(out.loan);
  if (out.last) Object.freeze(out.last);
  if (out.meeting) Object.freeze(out.meeting);
  if (out.personal) Object.freeze(out.personal);
  Object.freeze(source);
  return Object.freeze(out);
}

/**
 * Read-only context for the shop team: the memory of the household a person belongs to, found by the person's id
 * (never by surname: two families can share one). Undefined when the person is in no household.
 */
export function memoryForPerson(s: GameState, personId: string): FamilyMemory | undefined {
  const hh = (s.households?.list ?? []).find((h) => h.memberIds.includes(personId));
  return hh ? familyMemory(s, hh, personId) : undefined;
}

// ---------------------------------------------------------------- kinship and the meeting

const KIN: readonly RelationKind[] = ['mother', 'father', 'sibling', 'grandparent', 'aunt', 'child', 'spouse', 'partner'];

/** The year the current player took over (the end of the previous life), or undefined for the founder. */
export function handoverYear(s: GameState): number | undefined {
  const last = s.dynasty.lives[s.dynasty.lives.length - 1];
  return last && isNum(last.birthYear) && isNum(last.age) ? last.birthYear + last.age : undefined;
}

/** The child of the person the old decision was about: verified through the household's own parent records. */
export function memoryCounterpart(s: GameState, hh: Household, src: MemorySource): Person | undefined {
  if (!src.withId) return undefined;
  const kin = new Set(s.player.relations.filter((r) => KIN.includes(r.kind)).map((r) => r.personId));
  const kids = livingMembers(s, hh).filter((q) => hh.parentsOf[q.id]?.includes(src.withId!) && q.id !== s.player.id && !kin.has(q.id) && ageOf(s, q) >= 22 && ageOf(s, q) <= 55);
  if (!kids.length) return undefined;
  const me = ageOf(s, s.player);
  return [...kids].sort((a, z) => Math.abs(ageOf(s, a) - me) - Math.abs(ageOf(s, z) - me) || a.birthYear - z.birthYear || (a.id < z.id ? -1 : 1))[0];
}

/** The last year the player's family answered anything about any household in this life. */
function lastAnswerY(s: GameState): number | undefined {
  let y: number | undefined = s.households?.askedY;
  for (const hh of s.households?.list ?? []) for (const d of hh.decisions) if (validDecision(d) && d.byId === s.player.id && (y === undefined || d.y > y)) y = d.y;
  return y;
}

export interface MemoryMeeting {
  hh: Household;
  memory: FamilyMemory;
  kid: Person;
}

/**
 * The household whose old story comes back this year, with the person who brings it. Never for kin, never for a
 * story already talked over in this life, never in the first years after the hand-over or right after another answer.
 */
export function memoryMeeting(s: GameState): MemoryMeeting | undefined {
  const b = s.households;
  if (!FAMILY_MEMORY.meetings || !HOUSEHOLDS.visible || !b || s.daily || s.dead || s.dynasty.generation < 2) return undefined;
  const age = ageOf(s, s.player);
  if (age < 25 || age > 70) return undefined;
  const ho = handoverYear(s);
  if (ho === undefined || s.year - ho < MEMORY_AFTER_HANDOVER) return undefined;
  const lastY = lastAnswerY(s);
  if (lastY !== undefined && s.year - lastY < MEMORY_GAP) return undefined;
  for (const hh of b.list) {
    if (hh.archived || hh.far || hh.heirDue !== undefined || isKinHousehold(s, hh)) continue;
    // a shop with this household (open, sold or closed, or an offer answered) is the story now: no meeting about the
    // older one (integration Tur 3: the neighbour's offer and then a meeting came from the same person)
    if ((s.partnerships ?? []).some((p) => p.hhId === hh.id) || hh.decisions.some((d) => typeof d.kind === 'string' && d.kind.startsWith('pt'))) continue;
    // a loan the current player made in this life is their own business with the household, not an old story
    const cl = hh.claim;
    if (cl?.state === 'open' && cl.lenderId === s.player.id && !cl.inheritedFrom && cl.y >= ho) continue;
    const r = memoryRoot(s, hh);
    if (r === undefined) continue;
    const memory = familyMemory(s, hh);
    if (!memory.source || memory.outcome === 'unknown' || memory.outcome === 'lost') continue;
    // once per story per generation
    if (chainOf(hh, r).some((i) => MEMORY_KINDS.includes(hh.decisions[i].kind) && hh.decisions[i].gen === s.dynasty.generation)) continue;
    if (!livingMembers(s, hh).length) continue;
    const kid = memoryCounterpart(s, hh, memory.source);
    if (!kid || !aliveIn(s, hh, kid.id)) continue;
    return { hh, memory: familyMemory(s, hh, kid.id), kid };
  }
  return undefined;
}

/** The trade the counterpart wants to start (words only; the shop team owns any real deal). Fixed per story. */
export const IDEAS = ['bakery', 'repair', 'cafe', 'grocer'] as const;
export type Idea = (typeof IDEAS)[number];
/** With the shop bridge on, the idea is one the shop has books for (the greengrocer is words only). */
const SHOP_IDEAS: readonly Idea[] = ['bakery', 'repair', 'cafe'];
export const ideaOf = (s: GameState, hh: Household, src: MemorySource): Idea => {
  const pool = FAMILY_SHOP_BRIDGE.on ? SHOP_IDEAS : IDEAS;
  return pool[stableSeed(`${s.households?.salt ?? 0}:${hh.id}:${src.y}:idea`) % pool.length];
};

/** The household a person of the heir's meeting lives in (by id), or undefined. */
export const householdOf = (s: GameState, id: string): Household | undefined => (s.households?.list ?? []).find((h) => h.memberIds.includes(id));

export { hhPerson, isKinHousehold };
