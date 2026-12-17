import { ageOf } from './context';
import { GEN_WEIGHTS, HOUSEHOLDS, MEMORY_RETURN, aliveIn, familyCooled, hhPerson, isKinHousehold, kindCooled, livingMembers, resurfaces, returnedThisLife, type DecisionKind, type HhDecision, type Household } from './households';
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
export const MEMORY_KINDS: readonly DecisionKind[] = ['terms', 'talk', 'pass', 'meet'];
/** Later decisions that mend a hard memory. */
const MENDS: readonly DecisionKind[] = ['amends', 'forgive', 'extend', 'decline', 'lend2', 'talk', 'accept'];
/** Later decisions that keep it cold. */
const COOLS: readonly DecisionKind[] = ['distance', 'refuse2', 'collect'];
/** Answers to a meeting of another kind ('meet', `opt` = kind:answer) that mend, or keep it cold. */
const WARM_OPTS = ['reminder:talk', 'social:go', 'career:yes', 'romance:yes', 'feud:amends'];
const COOL_OPTS = ['feud:firm'];
const mends = (d: HhDecision) => MENDS.includes(d.kind) || (d.kind === 'meet' && WARM_OPTS.includes(d.opt ?? ''));
const cools = (d: HhDecision) => COOLS.includes(d.kind) || (d.kind === 'meet' && COOL_OPTS.includes(d.opt ?? ''));

/**
 * What a meeting about an old story is (Doruk, 2026-12-14, decision 1: "half of the families may meet, but not every
 * meeting is a business offer"). Trial weights out of 100, one roll per story per generation (stable: a reload or an
 * album opened again gives the same answer). Not a balance setting until a simulation has been seen.
 */
export type MeetingKind = 'business' | 'reminder' | 'social' | 'career' | 'romance' | 'feud';
// Economy V2.1 task 5 (2026-12-17): whether a story comes back at all is now its weight (GEN_WEIGHTS: the parents'
// story 60%, the grandparents' 30%…, an important one always) plus the cooldowns (engine/households.ts MEMORY_RETURN),
// so 'none' is 0 here and the mix only says which kind. With MEMORY_RETURN.gate off, a 'none' share rolls as before.
export const MEETING_MIX: Record<MeetingKind | 'none', number> = { none: 0, business: 15, reminder: 10, social: 10, career: 5, romance: 5, feud: 5 };

/**
 * How much an ordinary story still weighs, by how many generations ago it happened (Doruk, decision 5): the one who
 * lived it 100%, their children 60%, grandchildren 30%, great-grandchildren 10%, after that nothing. An important story
 * (an unpaid debt, a debt written off, a shop shared) keeps its full weight: it is family history.
 */
export { GEN_WEIGHTS };

/** The first impression a family's story gives of one of its people (decision 4), before any personal tie. */
export const FIRST_IMPRESSION = { base: 40, grateful: 15, grudge: -15, unpaid: -10, neutral: 0 } as const;

/**
 * Meetings about old stories happen at all. Only tests/fame.test.ts turns it off: its fixed 300-life sample must keep
 * the rare fame.brand_disaster, which a gen-2 meeting pushes out of its slot (the shared-shop branch has the same switch).
 */
export const FAMILY_MEMORY = { meetings: true };

/**
 * The bridge from a meeting's written terms to the shop's real offer (engine/family-shop-bridge.ts, Tur 3 task 04).
 * On (Doruk, 2026-12-14, decision 2: "the written terms open; no money moves before the player agrees"). It lives here
 * because the shop's own offer (engine/partnership.ts) reads it too: with it on, a household with an old story makes
 * its offer only through a business meeting (MEETING_MIX), never as the neighbour's plain offer as well. Off: the
 * meeting stays a conversation and the neighbour's offer comes as it did on #116.
 */
export const FAMILY_SHOP_BRIDGE = { on: true };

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
  /** An important story (unpaid debt, a debt written off, a shop shared): it never fades. */
  important?: boolean;
  /** How much the story weighs now (GEN_WEIGHTS by generations since; 1 for an important one). */
  weight: number;
  /** Weight 30% or less: an old story few still talk about. The album keeps it whole. */
  faded?: boolean;
  /** The latest meeting about this story (base.hh_memory), if any. */
  meeting?: { y: number; kind: DecisionKind; opt?: string; byName: string; withId?: string; withName?: string };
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
  const base: FamilyMemory = { hhId: hh.id, familyName: hh.name, outcome: 'unknown', inherited: 'neutral', repaired: false, band: hh.band, weight: 1 };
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
  const turn = [...chainIdx].reverse().find((i) => mends(hh.decisions[i]) || cools(hh.decisions[i]));
  const repaired = turn !== undefined && (inherited === 'grudge' || inherited === 'unpaid') && mends(hh.decisions[turn]);
  const meetIdx = [...chainIdx].reverse().find((i) => MEMORY_KINDS.includes(hh.decisions[i].kind));
  const important = outcome === 'default' || outcome === 'forgiven' || (s.partnerships ?? []).some((p) => p.hhId === hh.id);
  const ago = Math.max(0, s.dynasty.generation - root.gen);
  const weight = important ? 1 : GEN_WEIGHTS[Math.min(ago, GEN_WEIGHTS.length - 1)];
  const faded = weight <= 0.3;
  const out: FamilyMemory = {
    ...base,
    source,
    outcome,
    inherited,
    repaired,
    weight,
    ...(important && { important }),
    ...(faded && { faded }),
    ...(turn !== undefined && { last: { index: turn, y: hh.decisions[turn].y, kind: hh.decisions[turn].kind, byName: hh.decisions[turn].byName } }),
    ...(loan && { loan }),
    ...(meetIdx !== undefined && {
      meeting: { y: hh.decisions[meetIdx].y, kind: hh.decisions[meetIdx].kind, ...(hh.decisions[meetIdx].opt !== undefined && { opt: hh.decisions[meetIdx].opt }), byName: hh.decisions[meetIdx].byName, withId: hh.decisions[meetIdx].withId, withName: hh.decisions[meetIdx].withName },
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

/**
 * The oldest a child of the story's person can be to bring it back (Economy V2.1: was 55; the children of someone
 * helped a generation ago are mostly 50–70 when the heir is grown, so the story could almost never come back).
 */
export const CHILD_MAX_AGE = 70;
/** The oldest the person of an old story can be and still come in person. */
export const SELF_MAX_AGE = 75;

/** The oldest grandchild who brings a story back (the child's age window, CHILD_MAX_AGE, is for children). */
export const GRANDCHILD_MAX_AGE = 60;

/** The meeting's person is the one the old story was about, not their child. */
export const isSelf = (m: FamilyMemory, kidId: string) => !!m.source?.withId && m.source.withId === kidId;

/** How the meeting's person is tied to the one the story was about: in person, their child or their grandchild. */
export function counterpartTie(_s: GameState, hh: Household, m: FamilyMemory, kidId: string): 'self' | 'child' | 'grandchild' {
  const w = m.source?.withId;
  if (!w || w === kidId) return w ? 'self' : 'child';
  if (hh.parentsOf[kidId]?.includes(w)) return 'child';
  return (hh.parentsOf[kidId] ?? []).some((pp) => hh.parentsOf[pp]?.includes(w)) ? 'grandchild' : 'child';
}

/**
 * The child of the person the old decision was about: verified through the household's own parent records; with no
 * grown child, the person themself (Economy V2.1).
 */
export function memoryCounterpart(s: GameState, hh: Household, src: MemorySource): Person | undefined {
  if (!src.withId) return undefined;
  const kin = new Set(s.player.relations.filter((r) => KIN.includes(r.kind)).map((r) => r.personId));
  const kids = livingMembers(s, hh).filter((q) => hh.parentsOf[q.id]?.includes(src.withId!) && q.id !== s.player.id && !kin.has(q.id) && ageOf(s, q) >= 22 && ageOf(s, q) <= CHILD_MAX_AGE);
  if (!kids.length) {
    // Economy V2.1 task 5: a grown grandchild carries the story when no child of the right age is left
    const grand = livingMembers(s, hh).filter(
      (q) => (hh.parentsOf[q.id] ?? []).some((pp) => hh.parentsOf[pp]?.includes(src.withId!)) && q.id !== s.player.id && !kin.has(q.id) && ageOf(s, q) >= 22 && ageOf(s, q) <= GRANDCHILD_MAX_AGE,
    );
    if (grand.length) {
      const me = ageOf(s, s.player);
      return [...grand].sort((a, z) => Math.abs(ageOf(s, a) - me) - Math.abs(ageOf(s, z) - me) || a.birthYear - z.birthYear || (a.id < z.id ? -1 : 1))[0];
    }
    // Economy V2.1 task 5: no grown child of theirs, but the one the story was about is still there: they come
    // themselves (the one who was helped thanks you, the one who was turned down remembers). Verified by id, nobody new.
    const self = src.withId !== s.player.id && !kin.has(src.withId) && hh.memberIds.includes(src.withId) && aliveIn(s, hh, src.withId) ? hhPerson(s, src.withId) : undefined;
    return self && ageOf(s, self) >= 25 && ageOf(s, self) <= SELF_MAX_AGE ? self : undefined;
  }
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
  /** What kind of meeting it is (MEETING_MIX), fitted to what the save allows. */
  kind: MeetingKind;
}

/**
 * The roll for one story in one generation: 'none' (no meeting this generation) or a kind, then fitted: a feud needs a
 * hard memory (else a reminder), a career chance needs a player with a job (else a social invitation), a romantic
 * meeting needs both of them single and of an age (else a social invitation). Stable per save, story and generation.
 */
export function meetingKind(s: GameState, hh: Household, m: FamilyMemory, kid: Person): MeetingKind | 'none' {
  const src = m.source!;
  const total = Object.values(MEETING_MIX).reduce((a, x) => a + Math.max(0, x), 0);
  if (total <= 0) return 'none';
  let r = stableSeed(`${s.households?.salt ?? 0}:${hh.id}:${src.y}:g${s.dynasty.generation}:mix`) % total;
  let kind: MeetingKind | 'none' = 'none';
  for (const [k, w] of Object.entries(MEETING_MIX) as [MeetingKind | 'none', number][]) {
    if (r < Math.max(0, w)) {
      kind = k;
      break;
    }
    r -= Math.max(0, w);
  }
  if (kind === 'feud' && m.inherited !== 'grudge' && m.inherited !== 'unpaid') kind = 'reminder';
  if (kind === 'career' && !s.player.jobId) kind = 'social';
  if (kind === 'romance' && !romanceFits(s, hh, kid)) kind = 'social';
  return kind;
}

/** Both single, ten years apart at most, the other not a parent in their household, the player 20 to 50. */
export function romanceFits(s: GameState, hh: Household, kid: Person): boolean {
  const me = s.player;
  const age = ageOf(s, me);
  if (age < 20 || age > 50 || Math.abs(age - ageOf(s, kid)) > 10 || kid.gender === me.gender) return false;
  if (me.relations.some((r) => (r.kind === 'spouse' || r.kind === 'partner') && s.people[r.personId]?.deathYear === undefined)) return false;
  return !Object.values(hh.parentsOf).some((ps) => ps.includes(kid.id));
}

/** The first impression the family's story gives of the person (decision 4); the personal tie grows from there. */
export function firstImpression(m: FamilyMemory): number {
  return Math.round(FIRST_IMPRESSION.base + FIRST_IMPRESSION[m.inherited] * m.weight);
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
  const gate = MEMORY_RETURN.gate;
  const gen = s.dynasty.generation;
  // one optional old story a life (a hand-over card about one counts)
  if (gate && returnedThisLife(s)) return undefined;
  for (const hh of b.list) {
    if (hh.archived || hh.far || hh.heirDue !== undefined || isKinHousehold(s, hh)) continue;
    if (gate && familyCooled(s, hh.id, gen)) continue;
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
    // an ordinary story four generations back weighs nothing any more
    if (memory.weight <= 0) continue;
    // once per story per generation
    if (chainOf(hh, r).some((i) => MEMORY_KINDS.includes(hh.decisions[i].kind) && hh.decisions[i].gen === s.dynasty.generation)) continue;
    if (!livingMembers(s, hh).length) continue;
    const kid = memoryCounterpart(s, hh, memory.source);
    if (!kid || !aliveIn(s, hh, kid.id)) continue;
    const m = familyMemory(s, hh, kid.id);
    // a story comes back as strongly as the family still carries it (one stable roll per story and generation)
    if (gate && !resurfaces(s, hh.id, memory.source.y, gen, 'meet', m.weight)) continue;
    const kind = meetingKind(s, hh, m, kid);
    if (kind === 'none') continue;
    if (gate && (kindCooled(s, kind, gen) || familyCooled(s, hh.id, gen, kind))) continue;
    return { hh, memory: m, kid, kind };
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
