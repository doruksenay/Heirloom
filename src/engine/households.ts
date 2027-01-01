import { BASE_JOBS, EDUCATION_RANK, hireableIn, salaryFor, type JobDef } from './careers';
import { allJobs } from '../content/registry';
import { ageOf } from './context';
import { inheritanceTax } from './economy';
import { annualMortality } from './game';
import { changeCash } from './cash-ledger';
import { heirRung } from './npc-plans';
import { stableSeed } from './rng';
import { getCountry } from './world';
import type { Education, GameState, Gender, Person, Player } from './types';

/**
 * Living NPC households (Doruk, 2026-12-14, roadmap item 1; design doc https://claude.ai/artifact/NXJ5b7iaB1EXfY55NxphTM).
 *
 * Up to five households close to the player live on their own every year: the parents, up to two brothers or sisters,
 * the spouse's family and one neighbour family. Their own people study, find work, marry, have children, retire and
 * die; the household has a till whose state the player sees only as a band (comfortable / getting by / struggling).
 * A household outside the current player's circle (the founder's sister seen from the grandchild) is "far": it is
 * brought up to date only every FAR_EVERY years, with the same yearly steps, so it ends in the same place.
 *
 * Rules that keep the rest of the game exactly as it was:
 *  - Every draw is stableSeed(save salt : household : year : what): the game's random stream (s.rng) is never used.
 *  - The household's own people live in `s.households.people`, never in `s.people`, so portraits, names and the
 *    family screen of the player do not move. People the player knows (parents, a sibling) stay in `s.people` and the
 *    engine keeps owning them; a household only reads them. A death the engine does not handle (a person who is in no
 *    relation of the current player) is kept in the household's `gone` list instead of on the person.
 *  - The parts the player can see (log lines, the help request, the heir's decision, money that changes hands) run
 *    only while HOUSEHOLDS.visible is on. With it off the whole save minus `s.households` is byte for byte the save
 *    of the game before this feature (tests/households.test.ts plays the base-equality families that way).
 * Money between the player and a household only moves through changeCash (familyLoanOut / familyLoanIn / family), at
 * most once a year per claim (lastPaidY).
 */
export const HOUSEHOLDS = { visible: true };

/** The most households that live every year. */
export const MAX_ACTIVE = 5;
/** A far household is brought up to date every this many years. */
export const FAR_EVERY = 5;
/** A household asks the player for help at most once in this many years. */
export const ASK_EVERY = 4;
/** And the player hears at most one request in this many years, from all households together. */
export const ASK_GAP = 3;
/** The help asked for, in years of the country's cost of living; a gift is half of it. */
export const ASK_COL = 0.8;
/** The yearly instalment of a loan to a household: a fifth of the principal. */
export const INSTALMENT_SHARE = 0.125;
/** A household pays an instalment only while this much (years of cost of living) stays in the till after it. */
export const REPAY_CUSHION = 0.5;
/** A household's band: comfortable from this many years of cost of living in the till, struggling below zero. */
export const COMFORT_COL = 3;
/** Share of the till above COMFORT_COL a household spends every year (keeps families from getting rich forever). */
export const WEALTH_SPEND = 0.08;
/** Yearly interest on a household's debt. */
export const DEBT_RATE = 0.05;
/** The share of wages a household keeps after tax. */
export const TAKE_HOME = 0.75;
/** History lines kept per household (oldest go first; decisions are kept apart and never dropped). */
export const LOG_CAP = 30;
/** History lines an emptied (archived) household keeps. */
export const ARCHIVE_LOG = 6;

export type HouseholdKind = 'parents' | 'sibling' | 'inlaws' | 'neighbour' | 'kin';
export type Band = 'comfortable' | 'getting_by' | 'struggling';

/** One thing that happened in a household. Names are stored, so the line still reads when the person is gone. */
export interface HhEntry {
  y: number;
  k: 'grad' | 'uni' | 'job' | 'jobless' | 'retire' | 'marry' | 'birth' | 'death' | 'hard' | 'windfall' | 'recover' | 'repaid' | 'paid' | 'head' | 'lost' | 'sold';
  /** The person, and their first name. */
  who?: string;
  n?: string;
  /** A second name (the spouse at a wedding, the parent at a birth). */
  n2?: string;
  /** A job id (job, jobless). */
  j?: string;
  /** An amount in game dollars (repayments). */
  amt?: number;
}

export type DecisionKind =
  // the first generation's answer to a request for help
  | 'lent' | 'gift' | 'refused'
  // the heir's answer, which always comes from an earlier decision (`from`)
  | 'collect' | 'extend' | 'forgive' | 'amends' | 'distance' | 'accept' | 'decline' | 'lend2' | 'refuse2'
  // a shop with the household's child (engine/partnership.ts): opened or turned down, a capital call paid by share or
  // covered alone, the shop closed, the family's share sold to them, theirs bought
  | 'ptJoin' | 'ptNo' | 'ptPay' | 'ptCover' | 'ptClose' | 'ptSell' | 'ptBuyout'
  // a later generation meeting the household's child about the old story (base.hh_memory, engine/family-memory.ts):
  // ask for written terms, talk the past over, or step back politely. None of them moves money.
  | 'terms' | 'talk' | 'pass'
  // a meeting of another kind (Doruk 2026-12-14: not every meeting is a business offer): `opt` says which and the
  // answer, e.g. 'social:go' (engine/family-memory.ts MEETING_MIX). None of them moves money.
  | 'meet';

/** A choice a player of the family made about this household. Never dropped: the album and the next heir read it. */
export interface HhDecision {
  y: number;
  /** The family generation of the player who decided. */
  gen: number;
  byId: string;
  byName: string;
  kind: DecisionKind;
  amt?: number;
  /** Index (in `decisions`) of the earlier decision this one came from. */
  from?: number;
  /** Who of the household it was with (the head then, the child later). */
  withId?: string;
  withName?: string;
  /** Which answer, for a meeting of another kind ('meet'): its kind and the answer, e.g. 'social:go'. */
  opt?: string;
}

/** Money the household owes the player (one shape for every loan to a household). */
export interface HhClaim {
  lenderId: string;
  y: number;
  principal: number;
  remaining: number;
  instalment: number;
  /** The year the last instalment came (an instalment comes at most once a year). */
  lastPaidY?: number;
  paidTotal: number;
  state: 'open' | 'closed' | 'forgiven';
  /** The year the lender, in debt, sold the claim to the bank: closed for the player, the family pays the bank. */
  soldY?: number;
  /** The player who lent first, when the claim was inherited. */
  inheritedFrom?: string;
}

export interface Household {
  id: string;
  kind: HouseholdKind;
  /** The family name ("Kaya"). */
  name: string;
  /** The person of the player's family the household is about (a parent, a sibling, the spouse) or its first head. */
  anchorId: string;
  headId: string;
  memberIds: string[];
  /** Weddings the household made (both ways). */
  spouses: Record<string, string>;
  /** Children born in the household: their two parents. */
  parentsOf: Record<string, string[]>;
  /** Deaths of people the household does not own and the engine does not follow (in no relation of the player). */
  gone: Record<string, number>;
  cash: number;
  band: Band;
  since: number;
  lastYear: number;
  /** Outside the current player's circle: brought up to date every FAR_EVERY years. */
  far?: boolean;
  /** Nobody is left alive: kept for the album, no longer stepped. */
  archived?: boolean;
  /** How close this family is to the player's (0–100). Passes to the heir, a little cooler. */
  bond: number;
  /** The player's family member who first knew them, and when (the tie the album shows). */
  tie: { byId: string; byName: string; gen: number; y: number };
  /** A hard year: the household will ask for help (once, within three years). */
  need?: number;
  askedY?: number;
  /** The neighbour's planned hard year (every family has one; it is what the founder is asked about). */
  hardY?: number;
  claim?: HhClaim;
  decisions: HhDecision[];
  /** Set at a hand-over or a death: the heir will be asked about the decision at this index. */
  heirDue?: number;
  log: HhEntry[];
}

export interface HouseholdBook {
  /** Per-save salt, fixed when the first household opens. */
  salt: number;
  nextId: number;
  list: Household[];
  /** The households' own people (never in s.people). */
  people: Record<string, Person>;
  /** The last year a request for help was asked (all households together). */
  askedY?: number;
}

// ---------------------------------------------------------------- reading

export const bookOf = (s: GameState): HouseholdBook | undefined => s.households;

/** A person a household knows: one of its own or one of the game's. */
export const hhPerson = (s: GameState, id: string): Person | undefined => s.people[id] ?? s.households?.people[id];

const owned = (s: GameState, id: string) => !!s.households?.people[id] && !s.people[id];

export function aliveIn(s: GameState, hh: Household, id: string): boolean {
  const q = hhPerson(s, id);
  return !!q && q.deathYear === undefined && hh.gone[id] === undefined;
}

export const livingMembers = (s: GameState, hh: Household): Person[] =>
  hh.memberIds.filter((id) => aliveIn(s, hh, id)).map((id) => hhPerson(s, id)!);

export const activeHouseholds = (s: GameState): Household[] => (s.households?.list ?? []).filter((h) => !h.far && !h.archived);

export function bandOf(cash: number, col: number): Band {
  return cash >= COMFORT_COL * col ? 'comfortable' : cash >= 0 ? 'getting_by' : 'struggling';
}

/** The household's child the heir deals with: a grown child of the head of the decision's time, nearest the heir's age. */
export function householdChild(s: GameState, hh: Household, headId?: string): Person | undefined {
  const me = ageOf(s, s.player);
  const grown = livingMembers(s, hh).filter((q) => ageOf(s, q) >= 18 && q.id !== s.player.id);
  const byAge = (a: Person, b: Person) => Math.abs(ageOf(s, a) - me) - Math.abs(ageOf(s, b) - me) || a.birthYear - b.birthYear;
  const kids = grown.filter((q) => (headId ? hh.parentsOf[q.id]?.includes(headId) : !!hh.parentsOf[q.id]));
  if (kids.length) return [...kids].sort(byAge)[0];
  const others = grown.filter((q) => q.id !== hh.headId && q.id !== hh.spouses[hh.headId]);
  if (others.length) return [...others].sort(byAge)[0];
  return grown.find((q) => q.id === hh.headId) ?? grown[0];
}

// ---------------------------------------------------------------- seeds and people

const seed = (b: HouseholdBook, hh: Household | string, ...parts: (string | number)[]) =>
  stableSeed(`${b.salt}:${typeof hh === 'string' ? hh : hh.id}:${parts.join(':')}`);
/** A repeatable chance in [0, 1). */
const roll = (b: HouseholdBook, hh: Household | string, ...parts: (string | number)[]) => (seed(b, hh, ...parts) % 100_000) / 100_000;
const between = (b: HouseholdBook, hh: Household | string, lo: number, hi: number, ...parts: (string | number)[]) => lo + (seed(b, hh, ...parts) % (hi - lo + 1));

function takenNames(s: GameState): Set<string> {
  const out = new Set<string>([s.player.firstName]);
  for (const r of s.player.relations) {
    const q = s.people[r.personId];
    if (q) out.add(q.firstName);
  }
  for (const q of Object.values(s.households?.people ?? {})) if (q.deathYear === undefined) out.add(q.firstName);
  return out;
}

function newNpc(s: GameState, b: HouseholdBook, hh: Household | string, key: string, o: { gender?: Gender; birthYear: number; lastName?: string }): Person {
  const country = getCountry(s.player.countryId);
  const gender: Gender = o.gender ?? (roll(b, hh, key, 'g') < 0.5 ? 'female' : 'male');
  const pool = country.names[gender];
  const taken = takenNames(s);
  const free = pool.filter((n) => !taken.has(n));
  const names = free.length ? free : pool;
  const q: Person = {
    id: 'n' + b.nextId++,
    firstName: names[seed(b, hh, key, 'fn') % names.length],
    lastName: o.lastName ?? country.names.last[seed(b, hh, key, 'ln') % country.names.last.length],
    gender,
    birthYear: o.birthYear,
    stats: {
      happiness: between(b, hh, 40, 85, key, 'ha'),
      health: between(b, hh, 50, 95, key, 'he'),
      smarts: between(b, hh, 20, 90, key, 'sm'),
      looks: between(b, hh, 20, 90, key, 'lo'),
    },
  };
  b.people[q.id] = q;
  return q;
}

// ---------------------------------------------------------------- jobs and money

const jobOf = (s: GameState, q: Person): JobDef | undefined =>
  q.jobId ? BASE_JOBS.find((j) => j.id === q.jobId) ?? allJobs(s.enabledPacks).find((j) => j.id === q.jobId) : undefined;

function pickJob(s: GameState, b: HouseholdBook, hh: Household, q: Person, y: number): JobDef | undefined {
  const edu: Education = q.education ?? 'highschool';
  const pool = BASE_JOBS.filter((j) => !j.freelance && hireableIn(j, s.player.countryId, q.gender) && EDUCATION_RANK[j.education] <= EDUCATION_RANK[edu] && j.minSmarts <= q.stats.smarts);
  const matched = pool.filter((j) => EDUCATION_RANK[j.education] === EDUCATION_RANK[edu]);
  const list = matched.length ? matched : pool;
  return list.length ? list[seed(b, hh, y, 'job', q.id) % list.length] : undefined;
}

function yearIncome(s: GameState, y: number, members: Person[]): number {
  const country = getCountry(s.player.countryId);
  let pay = 0;
  for (const q of members) {
    const age = y - q.birthYear;
    if (age >= 65) pay += country.costOfLiving * 0.45;
    else if (age >= 18) {
      const job = jobOf(s, q);
      if (job) pay += salaryFor(job, heirRung(q, job, age), country.wageFactor) * TAKE_HOME;
    }
  }
  return pay;
}

function yearCost(s: GameState, y: number, members: Person[]): number {
  const col = getCountry(s.player.countryId).costOfLiving;
  const adults = members.filter((q) => y - q.birthYear >= 18).length;
  const kids = members.length - adults;
  return col * (1 + 0.6 * Math.max(0, adults - 1) + 0.3 * kids);
}

// ---------------------------------------------------------------- the circle

function ensureBook(s: GameState): HouseholdBook {
  if (!s.households) {
    const p = s.player;
    // fixed when the first household opens: different families get different neighbours, a reload gets the same
    const salt = stableSeed(`${p.id}:${p.firstName}:${p.lastName}:${p.birthYear}:${p.countryId}:${JSON.stringify(p.stats)}:${s.dynasty.startYear}:${s.year}`);
    s.households = { salt, nextId: 1, list: [], people: {} };
  }
  return s.households;
}

function openHousehold(s: GameState, b: HouseholdBook, kind: HouseholdKind, anchor: Person, name: string, members: string[]): Household {
  const col = getCountry(s.player.countryId).costOfLiving;
  const id = `hh${b.list.length + 1}`;
  const hh: Household = {
    id,
    kind,
    name,
    anchorId: anchor.id,
    headId: anchor.id,
    memberIds: [...members],
    spouses: {},
    parentsOf: {},
    gone: {},
    cash: 0,
    band: 'getting_by',
    since: s.year,
    lastYear: s.year,
    bond: kind === 'neighbour' ? 55 : 70,
    tie: { byId: s.player.id, byName: s.player.firstName, gen: s.dynasty.generation, y: s.year },
    decisions: [],
    log: [],
  };
  hh.cash = Math.round(col * (0.5 + (seed(b, hh, 'cash0') % 250) / 100));
  // econ v2 (engine/estate.ts): a brother or sister starts with the part of the family estate they received
  if (kind === 'sibling' && (anchor.inherited ?? 0) > 0) hh.cash += Math.round(anchor.inherited!);
  hh.band = bandOf(hh.cash, col);
  b.list.push(hh);
  return hh;
}

/** The neighbour family: a couple about the player's age, with the children they already have. */
function openNeighbour(s: GameState, b: HouseholdBook): Household {
  const key = `nb${b.list.length + 1}`;
  const country = getCountry(s.player.countryId);
  const lastName = country.names.last[seed(b, key, 'last') % country.names.last.length];
  const headAge = Math.max(22, ageOf(s, s.player) + between(b, key, -3, 3, 'age'));
  const head = newNpc(s, b, key, 'head', { birthYear: s.year - headAge, lastName });
  head.education = head.stats.smarts > 55 ? 'university' : 'highschool';
  const hh = openHousehold(s, b, 'neighbour', head, lastName, [head.id]);
  const job = pickJob(s, b, hh, head, s.year);
  if (job) head.jobId = job.id;
  if (headAge >= 26 && roll(b, hh, 'married') < 0.85) {
    const sp = newNpc(s, b, hh, 'spouse', { gender: head.gender === 'female' ? 'male' : 'female', birthYear: head.birthYear + between(b, hh, -3, 3, 'spage') });
    sp.education = sp.stats.smarts > 55 ? 'university' : 'highschool';
    const sj = roll(b, hh, 'spjob') < 0.8 ? pickJob(s, b, hh, sp, s.year) : undefined;
    if (sj) sp.jobId = sj.id;
    sp.lastName = lastName;
    hh.memberIds.push(sp.id);
    hh.spouses[head.id] = sp.id;
    hh.spouses[sp.id] = head.id;
    // children they already have
    const n = headAge >= 28 ? seed(b, hh, 'kids0') % 3 : 0;
    for (let i = 0; i < n; i++) {
      const k = newNpc(s, b, hh, `kid0:${i}`, { birthYear: Math.min(s.year, head.birthYear + 26 + i * 3 + (seed(b, hh, 'kid0y', i) % 3)), lastName });
      hh.memberIds.push(k.id);
      hh.parentsOf[k.id] = [head.id, sp.id];
    }
  }
  // the hard year every family has: a job lost, an illness, a roof (the founder is asked about it)
  hh.hardY = Math.max(s.year + 2, head.birthYear + 38 + (seed(b, hh, 'hard') % 14));
  return hh;
}

/** The spouse's parents (and a brother or sister now and then): people the game never made. */
function openInlaws(s: GameState, b: HouseholdBook, spouse: Person): Household {
  const key = `in${b.list.length + 1}`;
  const dad = newNpc(s, b, key, 'dad', { gender: 'male', birthYear: spouse.birthYear - between(b, key, 25, 33, 'dadAge'), lastName: spouse.lastName });
  const mum = newNpc(s, b, key, 'mum', { gender: 'female', birthYear: dad.birthYear + between(b, key, -1, 5, 'mumAge'), lastName: spouse.lastName });
  const hh = openHousehold(s, b, 'inlaws', spouse, spouse.lastName, [dad.id, mum.id]);
  hh.headId = dad.id;
  hh.spouses[dad.id] = mum.id;
  hh.spouses[mum.id] = dad.id;
  hh.parentsOf[spouse.id] = [dad.id, mum.id];
  for (const q of [dad, mum]) {
    q.education = q.stats.smarts > 60 ? 'university' : 'highschool';
    if (ageOf(s, q) < 65) {
      const j = pickJob(s, b, hh, q, s.year);
      if (j && roll(b, hh, 'w', q.id) < 0.85) q.jobId = j.id;
    }
    // very old in-laws may already be gone
    if (roll(b, hh, 'dead0', q.id) < annualMortality(ageOf(s, q), q.stats.health) * 8) q.deathYear = s.year - 1 - (seed(b, hh, 'dy', q.id) % 5);
  }
  if (roll(b, hh, 'sib') < 0.5) {
    const sib = newNpc(s, b, hh, 'sib', { birthYear: spouse.birthYear + between(b, hh, -6, 6, 'sibAge'), lastName: spouse.lastName });
    sib.education = sib.stats.smarts > 55 ? 'university' : 'highschool';
    hh.memberIds.push(sib.id);
    hh.parentsOf[sib.id] = [dad.id, mum.id];
  }
  hh.headId = [dad, mum].find((q) => q.deathYear === undefined)?.id ?? dad.id;
  return hh;
}

const relPerson = (s: GameState, kinds: string[]) =>
  s.player.relations.filter((r) => kinds.includes(r.kind) && !r.step).map((r) => ({ r, q: s.people[r.personId] })).filter((x) => !!x.q);

/**
 * The person a parent of the player was with when the old player's story ended (alive or dead), read from what the
 * save already holds, so older saves know it too: a later partner is the player's step-parent; without one, the life
 * record names the partner. A founder's parents, who have no life record, are a couple.
 */
export function spouseOfParent(s: GameState, id: string): string | undefined {
  const rels = s.player.relations.filter((r) => (r.kind === 'mother' || r.kind === 'father') && s.people[r.personId]);
  const other = rels.find((r) => !r.step && r.personId !== id)?.personId;
  const rec = s.dynasty.lives.find((l) => rels.some((r) => !r.step && r.personId === l.personId));
  if (!rec) return other;
  const step = rels.find((r) => r.step)?.personId;
  const co = rels.find((r) => !r.step && r.personId !== rec.personId);
  const q = co && s.people[co.personId];
  // one who died before the hand-over cannot be told from an ex, and it makes no difference: nobody lives apart
  const apart = !!step || (!!q && (q.deathYear === undefined || q.deathYear >= rec.deathYear) && rec.partnerName !== q.firstName);
  if (id === rec.personId) return step ?? (apart ? undefined : other);
  return apart ? undefined : other;
}

/**
 * The parents' home, or one each when they divorced; a parent's later partner lives with them. An older save kept
 * divorced parents under one roof: that home stays with its first head and the other takes half of the till along.
 */
function parentHomes(s: GameState, b: HouseholdBook): Household[] {
  const p = s.player;
  const parents = relPerson(s, ['mother', 'father']).map((x) => x.q);
  const all = parents.map((q) => q.id);
  const split = all.length === 2 && spouseOfParent(s, all[0]) !== all[1];
  const old = b.list.filter((h) => h.kind === 'parents');
  const joint = split ? old.find((h) => all.every((id) => h.memberIds.includes(id))) : undefined;
  const lives = (id?: string) => !!id && s.people[id]?.deathYear === undefined;
  const out: Household[] = [];
  for (const group of split ? parents.map((q) => [q]) : parents.length ? [parents] : []) {
    const ids = group.map((q) => q.id);
    const partner = ids.length === 1 ? spouseOfParent(s, ids[0]) : undefined;
    let hh = old.find((h) => ids.includes(h.anchorId)) ?? (split ? undefined : old.find((h) => ids.some((id) => h.memberIds.includes(id))));
    if (!hh && split && !lives(ids[0])) continue;
    const anchor = group.find((q) => q.deathYear === undefined) ?? group[0];
    if (!hh && joint && !lives(joint.anchorId) && !lives(spouseOfParent(s, joint.anchorId))) {
      hh = joint;
      hh.anchorId = anchor.id;
    }
    if (!hh) {
      hh = openHousehold(s, b, 'parents', anchor, split ? anchor.lastName : p.lastName, ids);
      if (ids.length === 2) {
        hh.spouses[ids[0]] = ids[1];
        hh.spouses[ids[1]] = ids[0];
      }
      if (joint) {
        hh.cash = Math.round(joint.cash / 2);
        joint.cash -= hh.cash;
        for (const h of [hh, joint]) h.band = bandOf(h.cash, getCountry(p.countryId).costOfLiving);
      } else if (anchor.estate !== undefined) hh.cash = Math.round(anchor.estate);
    }
    for (const id of ids) if (!hh.memberIds.includes(id)) hh.memberIds.push(id);
    if (split)
      for (const ex of all) {
        if (ids.includes(ex) || !hh.memberIds.includes(ex)) continue;
        hh.memberIds = hh.memberIds.filter((id) => id !== ex);
        if (hh.spouses[ids[0]] === ex) delete hh.spouses[ids[0]];
        delete hh.spouses[ex];
        if (hh.headId === ex) hh.headId = ids[0];
      }
    if (partner && lives(partner) && !hh.spouses[ids[0]]) {
      if (!hh.memberIds.includes(partner)) hh.memberIds.push(partner);
      hh.spouses[ids[0]] = partner;
      hh.spouses[partner] = ids[0];
    }
    if (hh.memberIds.some((id) => aliveIn(s, hh!, id))) out.push(hh);
  }
  return out;
}

/** Rebuilds the circle around the current player: opens what is missing, moves what left it to "far". No RNG. */
export function syncCircle(s: GameState): void {
  const p = s.player;
  const age = ageOf(s, p);
  if (age < 18 || s.daily) return;
  const b = ensureBook(s);
  const wanted: Household[] = [];
  // 1. the parents (once the player is grown): the old player's household after a hand-over
  wanted.push(...parentHomes(s, b));
  // 2. the spouse's family
  const sp = relPerson(s, ['spouse'])[0];
  if (sp && sp.q.deathYear === undefined) {
    const hh = b.list.find((h) => h.kind === 'inlaws' && h.anchorId === sp.q.id) ?? openInlaws(s, b, sp.q);
    if (hh.memberIds.some((id) => aliveIn(s, hh, id))) wanted.push(hh);
  }
  // 3. the neighbour family: the one the family already knows stays; otherwise a new one from 25
  const known = b.list.find((h) => h.kind === 'neighbour' && !h.archived && livingMembers(s, h).length > 0);
  if (known) wanted.push(known);
  else if (age >= 25) wanted.push(openNeighbour(s, b));
  // 4. up to two brothers or sisters with a home of their own, the closest first
  const sibs = relPerson(s, ['sibling'])
    .filter((x) => x.q.deathYear === undefined && ageOf(s, x.q) >= 24)
    .sort((a, z) => z.r.closeness - a.r.closeness || a.q.birthYear - z.q.birthYear);
  for (const { q } of sibs.slice(0, 2)) {
    if (wanted.length >= MAX_ACTIVE) break;
    const hh = b.list.find((h) => h.kind === 'sibling' && h.anchorId === q.id) ?? openHousehold(s, b, 'sibling', q, q.lastName, [q.id]);
    for (const id of q.childIds ?? []) if (!hh.memberIds.includes(id) && s.people[id]) hh.memberIds.push(id);
    wanted.push(hh);
  }
  // a household that still owes the player money stays in the circle (design doc: never archived with an open claim)
  for (const hh of b.list) if (!hh.archived && hh.claim?.state === 'open' && hh.claim.lenderId === p.id && !wanted.includes(hh)) wanted.push(hh);
  const keep = new Set(wanted.slice(0, Math.max(MAX_ACTIVE, wanted.filter((h) => h.claim?.state === 'open').length)));
  for (const hh of b.list) {
    if (hh.archived) continue;
    const isFar = !keep.has(hh);
    if (hh.far && !isFar) catchUp(s, hh);
    // no key left holding undefined: a reloaded save must write its keys in the same order
    if (isFar) hh.far = true;
    else delete hh.far;
  }
}

// ---------------------------------------------------------------- the year

function note(hh: Household, e: HhEntry): void {
  hh.log.push(e);
  if (hh.log.length > LOG_CAP) hh.log.splice(0, hh.log.length - LOG_CAP);
}

/** People the engine follows this year: the player's relations. Anyone else a household knows, it follows itself. */
function engineFollows(s: GameState, id: string): boolean {
  return id === s.player.id || s.player.relations.some((r) => r.personId === id);
}

/** One year of one household. Everything is drawn from stableSeed; nothing outside the household changes. */
function stepYear(s: GameState, b: HouseholdBook, hh: Household, y: number, news: HhEntry[]): void {
  const country = getCountry(s.player.countryId);
  const col = country.costOfLiving;
  const at = (q: Person) => y - q.birthYear;
  // deaths: the household's own people and the ones nobody else follows
  for (const id of hh.memberIds) {
    const q = hhPerson(s, id);
    if (!q || q.deathYear !== undefined || hh.gone[id] !== undefined || at(q) < 0) continue;
    if (engineFollows(s, id)) continue;
    const health = q.stats.health - Math.max(0, at(q) - 55) * 0.6;
    if (roll(b, hh, y, 'die', id) < annualMortality(at(q), health, country.mortalityShift)) {
      if (owned(s, id)) q.deathYear = y;
      else hh.gone[id] = y;
      const e: HhEntry = { y, k: 'death', who: id, n: q.firstName };
      note(hh, e);
      news.push(e);
    }
  }
  const alive = (id: string) => aliveIn(s, hh, id) && (hhPerson(s, id)?.birthYear ?? Infinity) <= y;
  // growing up, work, retirement: only the household's own people (the engine runs the others)
  for (const id of [...hh.memberIds]) {
    if (!owned(s, id) || !alive(id)) continue;
    const q = hhPerson(s, id)!;
    const a = at(q);
    if (a === 18) {
      q.education = q.stats.smarts >= 25 || roll(b, hh, y, 'hs', id) < 0.7 ? 'highschool' : 'primary';
      if (q.education === 'highschool') note(hh, { y, k: 'grad', who: id, n: q.firstName });
    }
    if (a === 22 && q.education === 'highschool' && (q.stats.smarts > 58 || (q.stats.smarts > 42 && roll(b, hh, y, 'uni', id) < 0.5))) {
      q.education = 'university';
      const e: HhEntry = { y, k: 'uni', who: id, n: q.firstName };
      note(hh, e);
      news.push(e);
    }
    if (a >= 22 && a < 60 && !q.jobId && (q.jobId === undefined || roll(b, hh, y, 'rehire', id) < 0.35)) {
      const job = roll(b, hh, y, 'work', id) < 0.88 ? pickJob(s, b, hh, q, y) : undefined;
      q.jobId = job?.id ?? null;
      if (job) note(hh, { y, k: 'job', who: id, n: q.firstName, j: job.id });
    } else if (q.jobId && a < 60 && roll(b, hh, y, 'lose', id) < 0.04) {
      note(hh, { y, k: 'jobless', who: id, n: q.firstName, j: q.jobId });
      q.jobId = null;
    }
    if (a === 65 && q.jobId) note(hh, { y, k: 'retire', who: id, n: q.firstName, j: q.jobId });
  }
  // weddings: anyone grown and single, the household's own people and its brothers, sisters and neighbours alike
  for (const id of [...hh.memberIds]) {
    const q = hhPerson(s, id);
    if (!q || !alive(id) || hh.spouses[id] || at(q) < 24 || at(q) > 40 || q.id === s.player.id) continue;
    // the player's children marry in their own story (kid-milestones.ts); the old player's spouse is known
    if (s.player.relations.some((r) => r.personId === id && (r.kind === 'child' || r.kind === 'spouse' || r.kind === 'partner'))) continue;
    if (s.dynasty.lives.some((l) => l.personId === id)) continue;
    if (roll(b, hh, y, 'wed', id) >= 0.12) continue;
    const sp = newNpc(s, b, hh, `sp:${id}:${y}`, { gender: q.gender === 'female' ? 'male' : 'female', birthYear: q.birthYear + between(b, hh, -4, 4, y, 'spa', id) });
    sp.education = sp.stats.smarts > 55 ? 'university' : 'highschool';
    if (at(sp) >= 22) sp.jobId = pickJob(s, b, hh, sp, y)?.id ?? null;
    hh.memberIds.push(sp.id);
    hh.spouses[id] = sp.id;
    hh.spouses[sp.id] = id;
    const e: HhEntry = { y, k: 'marry', who: id, n: q.firstName, n2: sp.firstName };
    note(hh, e);
    news.push(e);
  }
  // children: a couple of the household's own (the engine already gives the player's brothers and sisters theirs)
  const seen = new Set<string>();
  for (const [x, z] of Object.entries(hh.spouses)) {
    if (seen.has(x) || seen.has(z)) continue;
    seen.add(x);
    seen.add(z);
    if (!alive(x) || !alive(z)) continue;
    if (!owned(s, x) && !owned(s, z)) continue;
    if (engineFollows(s, x) || engineFollows(s, z) || s.dynasty.lives.some((l) => l.personId === x || l.personId === z)) continue;
    const qx = hhPerson(s, x)!;
    const qz = hhPerson(s, z)!;
    const mum = qx.gender === 'female' ? qx : qz;
    const dad = mum === qx ? qz : qx;
    if (at(mum) < 23 || at(mum) > 41) continue;
    const kids = Object.values(hh.parentsOf).filter((ps) => ps.includes(x) && ps.includes(z)).length;
    const cap = 1 + (stableSeed(`${b.salt}:${x}:${z}:cap`) % 3);
    if (kids >= cap || roll(b, hh, y, 'baby', x, z) >= 0.18) continue;
    const kid = newNpc(s, b, hh, `kid:${x}:${y}`, { birthYear: y, lastName: dad.lastName });
    hh.memberIds.push(kid.id);
    hh.parentsOf[kid.id] = [x, z];
    const parent = owned(s, x) ? qx : qz;
    const e: HhEntry = { y, k: 'birth', who: kid.id, n: kid.firstName, n2: parent.firstName };
    note(hh, e);
    news.push(e);
  }
  // the head: the oldest living grown member of the head's line takes over
  if (!alive(hh.headId)) {
    const next = (hh.spouses[hh.headId] && alive(hh.spouses[hh.headId]) ? hhPerson(s, hh.spouses[hh.headId]) : undefined) ??
      hh.memberIds.filter((id) => alive(id) && y - (hhPerson(s, id)?.birthYear ?? y) >= 18).map((id) => hhPerson(s, id)!).sort((a, z) => a.birthYear - z.birthYear)[0];
    const lone = !next || !hh.spouses[hh.headId] || !alive(hh.spouses[hh.headId]);
    // an estate passes when nobody of the couple is left: the same tax as the player's family (design doc, decision 9)
    if (lone && hh.cash > 0) hh.cash -= inheritanceTax(hh.cash, country.wageFactor);
    if (next) {
      hh.headId = next.id;
      note(hh, { y, k: 'head', who: next.id, n: next.firstName });
    }
  }
  const living = hh.memberIds.filter(alive).map((id) => hhPerson(s, id)!);
  if (!living.length) {
    hh.archived = true;
    // a debt beyond the estate dies with the debtor (design doc: the player is told in the log)
    if (hh.claim?.state === 'open') {
      hh.claim.state = 'closed';
      const e: HhEntry = { y, k: 'lost', amt: hh.claim.remaining };
      note(hh, e);
      news.push(e);
    }
    // an empty household keeps its name, its decisions (the album) and its last lines; its own people go
    hh.log.splice(0, Math.max(0, hh.log.length - ARCHIVE_LOG));
    for (const id of hh.memberIds) if (owned(s, id) && !s.households!.list.some((o) => o !== hh && o.memberIds.includes(id))) delete s.households!.people[id];
    hh.memberIds = hh.memberIds.filter((id) => !!hhPerson(s, id));
    return;
  }
  // money: wages and pensions in, the cost of living out, a rare hard or lucky year
  const before = hh.cash;
  hh.cash += yearIncome(s, y, living) - yearCost(s, y, living);
  const fate = roll(b, hh, y, 'fate');
  if (y === hh.hardY || fate < 0.04) {
    hh.cash -= y === hh.hardY ? Math.max(0, hh.cash) + col * 0.8 : col * 1.2;
    const e: HhEntry = { y, k: 'hard', n: hhPerson(s, hh.headId)?.firstName };
    note(hh, e);
    news.push(e);
  } else if (fate > 0.96) {
    hh.cash += col * 0.8;
    note(hh, { y, k: 'windfall', n: hhPerson(s, hh.headId)?.firstName });
  }
  if (hh.cash < 0) hh.cash *= 1 + DEBT_RATE;
  else if (hh.cash > COMFORT_COL * col) hh.cash -= (hh.cash - COMFORT_COL * col) * WEALTH_SPEND;
  hh.cash = Math.round(hh.cash);
  if (before < 0 && hh.cash >= 0) note(hh, { y, k: 'recover', n: hhPerson(s, hh.headId)?.firstName });
  hh.band = bandOf(hh.cash, col);
  if (hh.band === 'struggling' && hh.need === undefined && (hh.askedY === undefined || y - hh.askedY >= ASK_EVERY)) hh.need = y;
  // the hard year is asked about within three years, also when the till has filled again by then
  if (hh.need !== undefined && y - hh.need > 3) delete hh.need;
}

/** Brings a far household up to the current year, one year at a time (the same steps as an active one). */
function catchUp(s: GameState, hh: Household, news: HhEntry[] = []): void {
  const b = s.households!;
  while (hh.lastYear < s.year && !hh.archived) {
    hh.lastYear++;
    stepYear(s, b, hh, hh.lastYear, news);
  }
}

/** What a household's news line is about, for the player's log (the content side writes the words). */
export interface HouseholdNews {
  hh: Household;
  e: HhEntry;
}

/**
 * The yearly turn of every household (game.ts yearlyTick, after the relatives): the circle is rebuilt, active
 * households live their year, far ones catch up every FAR_EVERY years, and loans to the player are repaid. Returns
 * the news of active households (weddings, births, deaths, hard years) for the player's log.
 */
export function householdsOnYear(s: GameState): HouseholdNews[] {
  if (s.daily || s.dead) return [];
  syncCircle(s);
  const b = s.households;
  if (!b) return [];
  const out: HouseholdNews[] = [];
  for (const hh of b.list) {
    if (hh.archived) continue;
    if (hh.far && s.year - hh.lastYear < FAR_EVERY) continue;
    const news: HhEntry[] = [];
    catchUp(s, hh, news);
    for (const e of news) if (!hh.far || e.k === 'lost') out.push({ hh, e });
    if (HOUSEHOLDS.visible) repay(s, hh);
  }
  pruneHouseholds(s);
  return out;
}

/** Above this many people of the households' own, the forgotten dead are dropped. An ordinary family never gets there. */
export const PRUNE = { over: 300 };

/**
 * Playtest round 7 (S5-07): a very long dynasty carried thousands of dead relatives of its neighbours in the save (31
 * generations: 5,246 people, over 1 MB of a browser's 5). Drops the record of a dead person nothing else in the save
 * names (the player's people, decisions, claims, shops, a waiting card…), and the wedding and parent links that no
 * living person is part of. To every reader a missing person reads as a dead one (aliveIn), and `memberIds` stays whole
 * because a household's size is read from it, so the years to come are the same with or without this. No RNG.
 */
export function pruneHouseholds(s: GameState): void {
  const b = s.households;
  if (!b || Object.keys(b.people).length <= PRUNE.over) return;
  const { households: _, ...game } = s;
  // the log keeps names, not people: its ids are never looked up
  const books = b.list.map(({ memberIds: _m, spouses: _s, parentsOf: _p, gone: _g, log: _l, ...rest }) => rest);
  const named = new Set(JSON.stringify([game, books]).match(/\bn\d+\b/g));
  for (const hh of b.list) {
    const alive = (id: string) => aliveIn(s, hh, id);
    const parentOfLiving = new Set(Object.entries(hh.parentsOf).flatMap(([kid, ps]) => (alive(kid) ? ps : [])));
    // a dead child still counts among the children of a living couple; a dead parent links a grandchild
    for (const [kid, ps] of Object.entries(hh.parentsOf)) if (!alive(kid) && !ps.some(alive) && !parentOfLiving.has(kid)) delete hh.parentsOf[kid];
    for (const [x, z] of Object.entries(hh.spouses)) if (!alive(x) && !alive(z)) delete hh.spouses[x];
  }
  for (const [id, q] of Object.entries(b.people)) if (q.deathYear !== undefined && !named.has(id)) delete b.people[id];
}

/** The yearly instalment of a loan the household owes the player, when the till allows. Once a year at most. */
function repay(s: GameState, hh: Household): void {
  const cl = hh.claim;
  if (!cl || cl.state !== 'open' || cl.lenderId !== s.player.id || cl.lastPaidY === s.year || hh.archived) return;
  const amt = Math.min(cl.remaining, cl.instalment);
  if (amt <= 0 || hh.cash - amt < REPAY_CUSHION * getCountry(s.player.countryId).costOfLiving) return;
  hh.cash -= amt;
  cl.remaining -= amt;
  cl.paidTotal += amt;
  cl.lastPaidY = s.year;
  changeCash(s, amt, 'familyLoanIn');
  note(hh, { y: s.year, k: cl.remaining === 0 ? 'repaid' : 'paid', amt, n: hhPerson(s, hh.headId)?.firstName });
  if (cl.remaining === 0) cl.state = 'closed';
  hh.band = bandOf(hh.cash, getCountry(s.player.countryId).costOfLiving);
}


// ---------------------------------------------------------------- requests, decisions, inheritance

/** The household that will ask the player for help this year, if any. */
export function askingHousehold(s: GameState): Household | undefined {
  const b = s.households;
  if (!b || !HOUSEHOLDS.visible || s.daily || s.dead) return undefined;
  if (b.askedY !== undefined && s.year - b.askedY < ASK_GAP) return undefined;
  return activeHouseholds(s).find((hh) => hh.need !== undefined && livingMembers(s, hh).length > 0 && hh.claim?.state !== 'open');
}

/**
 * What a household asks for (Economy V2.1 task 5; before: a flat ASK_COL × cost of living, ₺240,000 in Türkiye for every
 * family, every time). Read from the household's own book and the player's:
 *  - the need: the debt in its till (cash below zero) plus a quarter of its own year's living costs as a cushion
 *    (the country's cost of living × the household's size: two pensioners need less than a family of five);
 *  - what it can carry: never more than it could pay back in the usual instalments (1/INSTALMENT_SHARE years) out of a
 *    fifth of its take-home income;
 *  - closeness: a family close to the player's asks for more of the gap, a distant one for part of it (ASK_BOND_MIN at
 *    bond 0 up to the whole gap at bond 100);
 *  - history: a household that left an earlier loan to the player's family unpaid (written off, or lost) asks for half;
 *  - the player: nobody asks for more than ASK_CASH_SHARE of what the player visibly has in the bank (a small floor,
 *    ASK_FLOOR_COL, when the player has little).
 * Without a household (older callers) it is the old flat amount. Rounded to 1% of the cost of living (₺3,000 in TR).
 */
export function askAmount(s: GameState, hh?: Household): number {
  const col = getCountry(s.player.countryId).costOfLiving;
  const unit = Math.max(1, Math.round(col / 100));
  if (!hh) return Math.round((col * ASK_COL) / 100) * 100;
  const living = livingMembers(s, hh);
  const need = Math.max(0, -hh.cash) + 0.25 * yearCost(s, s.year, living);
  const income = yearIncome(s, s.year, living);
  const carry = Math.max(ASK_FLOOR_COL * col, (income * ASK_INCOME_SHARE) / INSTALMENT_SHARE);
  const bond = Math.max(0, Math.min(100, hh.bond ?? 50));
  let amt = Math.min(need, carry) * (ASK_BOND_MIN + ((1 - ASK_BOND_MIN) * bond) / 100);
  if (hh.decisions.some((d) => d.kind === 'forgive') || hh.log.some((e) => e.k === 'lost')) amt *= 0.5;
  amt = Math.min(amt, Math.max(ASK_FLOOR_COL * col, Math.max(0, s.player.money) * ASK_CASH_SHARE));
  return Math.max(unit, Math.round(Math.max(ASK_FLOOR_COL * col, amt) / unit) * unit);
}
/** A household asks for no more than it can pay back from this share of its take-home income. */
export const ASK_INCOME_SHARE = 0.2;
/** A household with a bond of 0 asks for this share of its gap; at 100, for all of it. */
export const ASK_BOND_MIN = 0.6;
/** Nobody asks for more than this share of the cash the player has. */
export const ASK_CASH_SHARE = 0.6;
/** The smallest request, in years of the cost of living (Türkiye ₺15,000). */
export const ASK_FLOOR_COL = 0.05;

export function decide(s: GameState, hh: Household, d: Omit<HhDecision, 'y' | 'gen' | 'byId' | 'byName'>): HhDecision {
  const full: HhDecision = { y: s.year, gen: s.dynasty.generation, byId: s.player.id, byName: s.player.firstName, ...d };
  hh.decisions.push(full);
  return full;
}

export function openClaim(s: GameState, hh: Household, amt: number): void {
  hh.claim = { lenderId: s.player.id, y: s.year, principal: amt, remaining: amt, instalment: Math.ceil(amt * INSTALMENT_SHARE), paidTotal: 0, state: 'open' };
}

/** The lender sells the claim to the bank: it closes with what is still owed on it, and nothing more comes in. */
export function sellClaim(s: GameState, hh: Household): void {
  const cl = hh.claim;
  if (cl?.state !== 'open') return;
  cl.state = 'closed';
  cl.soldY = s.year;
  note(hh, { y: s.year, k: 'sold', amt: cl.remaining });
}

/** What the player is owed by households (open claims): counts as wealth, in kind, and passes to the heir. */
export function householdClaims(s: GameState): number {
  let sum = 0;
  for (const hh of s.households?.list ?? []) if (hh.claim?.state === 'open' && hh.claim.lenderId === s.player.id && !hh.archived) sum += hh.claim.remaining;
  return sum;
}

/**
 * How an old story comes back (Economy V2.1 task 5, Doruk 2026-12-17: "optional family-history events must not come at
 * every hand-over"). Real play before (GPT, 5 families × 9 hand-overs): an "old matter" card at 40 of 45 hand-overs, 34
 * of them the same ₺240,000 loan request. The cause: every answer to the card was itself a decision of the old player, so
 * the next heir was asked about it again, and a loan paid back in full always ended in a new request.
 *
 * Now, with nothing stored (all read from the households' decisions, so old saves need no migration):
 *  - a real open loan the heir inherits is always the hand-over question (never gated, never dropped; the rest stay in
 *    the album with what they owe);
 *  - an optional story at the hand-over is only an unfinished one the old player started in their own life (a request
 *    they turned down, a gift); an answer to an earlier card or meeting closes a story, it does not start a new one, and
 *    a loan paid back in full is a finished story (it may come back later as a meeting: thanks, an offer, a dinner);
 *  - it comes back only as strongly as the family still carries it (GEN_WEIGHTS: the old player's own story 60% for
 *    the heir, 30% a generation later…; an important one always), one stable roll per story and generation;
 *  - cooldowns: one optional return a life; the same family once a generation (FAMILY_GAP_GENS), the same family with
 *    the same kind of return once in FAMILY_KIND_GAP_GENS; the same kind (a favour returned, a refusal remembered, a
 *    dinner, a feud…) from any family once in KIND_GAP_GENS generations.
 * The rate this gives is measured, not set (scripts/econ-v2/memory-freq.ts).
 */
export const MEMORY_RETURN = { gate: true };
/** How much an ordinary story still weighs, by generations since it happened (Doruk 2026-12-14, decision 5). */
export const GEN_WEIGHTS: readonly number[] = [1, 0.6, 0.3, 0.1, 0];
/**
 * The same household brings an optional old story back at most once a generation (FAMILY_GAP_GENS), and the same
 * kind of story from the same household (Doruk: "aynı aile + aynı olay türü") at most once in FAMILY_KIND_GAP_GENS.
 * Measured (memory-freq.ts, 2026-12-17): a 2-generation gap for any kind put the rate at 22–33%, below the brief's
 * band for lending players, because a dynasty usually has a single story family (the neighbours it keeps).
 */
export const FAMILY_GAP_GENS = 1;
export const FAMILY_KIND_GAP_GENS = 3;
/** The same kind of return comes at most once in this many generations (any family). */
export const KIND_GAP_GENS = 2;

/** The kind of return an answer belongs to (undefined: not an optional return, e.g. an open loan settled). */
export function returnKindOf(d: HhDecision | undefined): string | undefined {
  if (!d || typeof d.kind !== 'string') return undefined;
  switch (d.kind) {
    case 'accept':
    case 'decline':
      return 'favour';
    case 'amends':
    case 'distance':
      return 'refused';
    case 'lend2':
    case 'refuse2':
      return 'loan';
    case 'terms':
    case 'talk':
    case 'pass':
      return 'business';
    case 'meet': {
      const k = (d.opt ?? '').split(':')[0];
      return k ? k : 'meet';
    }
    default:
      return undefined;
  }
}

/** Every optional return the family has had: generation, household and kind, read from the decisions. */
export function returnHistory(s: GameState): { gen: number; hhId: string; kind: string; byId: string }[] {
  const out: { gen: number; hhId: string; kind: string; byId: string }[] = [];
  for (const hh of s.households?.list ?? [])
    for (const d of hh.decisions) {
      const kind = returnKindOf(d);
      if (kind && typeof d.gen === 'number') out.push({ gen: d.gen, hhId: hh.id, kind, byId: d.byId });
    }
  return out;
}

/** The current player has had an optional return in this life already. */
export const returnedThisLife = (s: GameState, playerId: string = s.player.id) => returnHistory(s).some((r) => r.byId === playerId);
/** The household brought a story back too recently for generation `gen`. */
export const familyCooled = (s: GameState, hhId: string, gen: number, kind?: string) =>
  returnHistory(s).some((r) => r.hhId === hhId && (gen - r.gen < FAMILY_GAP_GENS || (kind !== undefined && r.kind === kind && gen - r.gen < FAMILY_KIND_GAP_GENS)));
/** That kind of return came too recently for generation `gen`. */
export const kindCooled = (s: GameState, kind: string, gen: number) => returnHistory(s).some((r) => r.kind === kind && gen - r.gen < KIND_GAP_GENS);

/** One stable roll per story, generation and slot: whether a story of weight `w` comes back. */
export function resurfaces(s: GameState, hhId: string, storyY: number, gen: number, slot: string, w: number): boolean {
  if (w >= 1) return true;
  if (w <= 0) return false;
  return (stableSeed(`${s.households?.salt ?? 0}:${hhId}:${storyY}:g${gen}:${slot}`) % 10_000) / 10_000 < w;
}

/**
 * Base pack onInherit: an open claim passes to the heir (in kind, like the family-loan claim), the bond cools a
 * little but stays, and at most one household waits for the heir's own decision: an open loan first (always), else an
 * unfinished story of the old player's own life that still comes back (MEMORY_RETURN above).
 */
export function householdsOnInherit(prev: Player, next: Player, s: GameState): void {
  const b = s.households;
  if (!b || !HOUSEHOLDS.visible) return;
  const nextGen = s.dynasty.generation + 1;
  const due: { hh: Household; i: number; rank: number }[] = [];
  for (const hh of b.list) {
    if (hh.archived) continue;
    const wasOpen = hh.claim?.state === 'open' && hh.claim.lenderId === prev.id;
    if (wasOpen) {
      hh.claim!.inheritedFrom = hh.claim!.inheritedFrom ?? prev.id;
      hh.claim!.lenderId = next.id;
    }
    hh.bond = Math.round(hh.bond * 0.85);
    delete hh.heirDue;
    const last = hh.decisions.length - 1;
    const d = hh.decisions[last];
    // the household of the old player, the heir's own parents, grandparents or aunts is family, not a matter to take
    // over (sample seed 21: the founder's in-laws are the heir's grandparents; the grandmother came as a stranger)
    if (!d || isKinHousehold(s, hh, next)) continue;
    if (wasOpen) {
      // a real debt the heir now holds: always asked, whoever decided last (the decision that opened the loan)
      let i = last;
      for (let k = last; k >= 0; k--) {
        const x = hh.decisions[k];
        if ((x.kind === 'lent' || x.kind === 'lend2') && x.y === hh.claim!.y) {
          i = k;
          break;
        }
      }
      due.push({ hh, i, rank: 0 });
      continue;
    }
    if (!MEMORY_RETURN.gate) {
      if (d.byId !== prev.id) continue;
      // a meeting about an older story (terms, talk, pass) is no question for the next heir
      if (d.kind === 'terms' || d.kind === 'talk' || d.kind === 'pass') continue;
      // a shared shop is not an old matter: the share itself passes to the heir (engine/partnership.ts)
      if (d.kind.startsWith('pt')) continue;
      due.push({ hh, i: last, rank: d.kind === 'refused' || d.kind === 'refuse2' ? 1 : d.kind === 'gift' ? 2 : 3 });
      continue;
    }
    // an optional story: the latest story the old player started in their own life, still unfinished
    const i = hh.decisions.map((x, k) => ({ x, k })).reverse().find(({ x }) => x.from === undefined && (x.kind === 'refused' || x.kind === 'gift' || x.kind === 'lent'))?.k;
    if (i === undefined) continue;
    const root = hh.decisions[i];
    if (root.byId !== prev.id || (root.kind !== 'refused' && root.kind !== 'gift')) continue;
    // already answered (a later card or meeting about it), or a shop with them is the story now
    if (hh.decisions.some((x, k) => k > i && (x.from === i || x.kind.startsWith('pt')))) continue;
    if ((s.partnerships ?? []).some((p) => p.hhId === hh.id)) continue;
    const rk = root.kind === 'gift' ? 'favour' : 'refused';
    if (familyCooled(s, hh.id, nextGen, rk) || kindCooled(s, rk, nextGen)) continue;
    if (!resurfaces(s, hh.id, root.y, nextGen, 'handover', GEN_WEIGHTS[1])) continue;
    due.push({ hh, i, rank: root.kind === 'refused' ? 1 : 2 });
  }
  // one meaningful decision on the heir's screen (task 04-AILELER): an open loan first, then a refusal, then a gift;
  // the latest of equals. The other stories stay in the album and can come back later as a memory (family-memory.ts).
  due.sort((a, z) => a.rank - z.rank || z.hh.decisions[z.i].y - a.hh.decisions[a.i].y || (a.hh.id < z.hh.id ? -1 : 1));
  if (due[0]) due[0].hh.heirDue = due[0].i;
}

const KIN_KINDS = ['mother', 'father', 'sibling', 'grandparent', 'aunt', 'child', 'spouse', 'partner'];

/**
 * A household that is the player's own family (their parents, grandparents, aunts and uncles, their spouse's family):
 * its old decisions are family matters, not a story between two families.
 */
export function isKinHousehold(s: GameState, hh: Household, p: Player = s.player): boolean {
  if (hh.kind === 'parents' || hh.kind === 'sibling') return true;
  if (hh.memberIds.includes(p.id) || hh.anchorId === p.id) return true;
  const kin = new Set(p.relations.filter((r) => KIN_KINDS.includes(r.kind)).map((r) => r.personId));
  return kin.has(hh.anchorId) || hh.memberIds.some((id) => kin.has(id));
}

/** The household whose old decision the heir is now asked about, when its child (or head) is there to ask. */
export function heirDueHousehold(s: GameState): Household | undefined {
  if (!HOUSEHOLDS.visible || s.daily || s.dead || ageOf(s, s.player) < 18) return undefined;
  return (s.households?.list ?? []).find((hh) => hh.heirDue !== undefined && !hh.archived && !settledLoanDue(hh) && livingMembers(s, hh).some((q) => ageOf(s, q) >= 18));
}

/**
 * Economy V2.1: the hand-over question was about a loan that is no longer open (paid off before the household's child
 * could come, or an older save waiting with a paid-off loan): nothing is left to decide, and asking for a new loan
 * instead was the repeated story. With MEMORY_RETURN.gate off it is asked as before.
 */
function settledLoanDue(hh: Household): boolean {
  if (!MEMORY_RETURN.gate) return false;
  const d = hh.decisions[hh.heirDue ?? -1];
  return !!d && (d.kind === 'lent' || d.kind === 'lend2') && hh.claim?.state !== 'open';
}
