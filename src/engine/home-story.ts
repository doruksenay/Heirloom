// Living homes pilot (Doruk, 2026-12-14): a home the family owns keeps its story. Who bought it, who lived in it after
// them, when it was done up, and which pieces of furniture came from whom. The living room shows the state: a rented
// place keeps the landlord's walls, a first family home its own painted walls, and a renovated home the paint and oak
// floor the family chose. A sold home leaves no story behind. Everything lives in player.ext.house, so older saves
// load unchanged (their story starts at the next yearly tick). No RNG anywhere in this file.
import { currentTier, houseState, type HomeTier } from './home';

/** Wall paint a renovation can choose. Each is an existing code tint of the locked salon art (Salon.tsx WALLS). */
export type WallFinish = 'sage' | 'dustyblue' | 'cream';
/** Every paint a save can hold. Dusty blue was offered in the first pilot build only (Doruk, 2026-12-14: the wall read
 *  flat and the window's orange light harsh); a home already painted with it keeps it and still loads and draws. */
export const ALL_WALL_FINISHES: { id: WallFinish; en: string; tr: string }[] = [
  { id: 'sage', en: 'sage green walls', tr: 'adaçayı yeşili duvarlar' },
  { id: 'cream', en: 'cream walls', tr: 'krem duvarlar' },
  { id: 'dustyblue', en: 'dusty blue walls', tr: 'toz mavisi duvarlar' },
];
/** The paints a new renovation offers (Doruk, 2026-12-14): sage green and cream. */
export const WALL_FINISHES = ALL_WALL_FINISHES.filter((f) => f.id === 'sage' || f.id === 'cream');
export const finishWords = (f: WallFinish, lang: 'en' | 'tr' | undefined) => {
  const w = ALL_WALL_FINISHES.find((x) => x.id === f) ?? ALL_WALL_FINISHES[0];
  return lang === 'tr' ? w.tr : w.en;
};

export interface HomeOwner {
  id: string;
  name: string;
  /** The year they became the owner. */
  from: number;
}

export interface HomeChange {
  year: number;
  kind: 'bought' | 'inherited' | 'renovated';
  /** First name of whoever did it. */
  by: string;
  /** For an inheritance: who it came from. */
  from?: string;
  finish?: WallFinish;
  cost?: number;
}

/** The story of the home the family owns now. */
export interface HomeStory {
  /** The tier it was recorded for: a move or a downsize to another tier is another home. */
  tier: HomeTier;
  since: number;
  /** `since` is only the first year on record: the home was theirs before, and the texts name no year (T5-03). */
  yearUnknown?: true;
  owners: HomeOwner[];
  changes: HomeChange[];
  /** The first home this family ever owned. Unset for a later home, and in a save from before it was recorded. */
  first?: true;
  /** The renovation's wall paint (the living room draws it, with an oak floor). */
  finish?: WallFinish;
}

/** Who first brought a piece of furniture into the family, and when. Travels with the furniture, owned or rented. */
export interface PieceNote {
  by: string;
  byId: string;
  year: number;
}

interface StoryHolder {
  id: string;
  firstName: string;
  home: { name: string; owned: boolean; furniture: string[]; stored?: string[] };
  ext?: Record<string, unknown>;
}

type StoryState = {
  story?: HomeStory;
  pieces?: Record<string, PieceNote>;
  /** The family has owned a home, this one or an earlier one. Goes to the heir, also when the home does not. */
  owned?: true;
};
const st = (p: StoryHolder) => houseState(p) as ReturnType<typeof houseState> & StoryState;

/** The story of the home the player owns now; undefined for a rented place, or one the story does not describe. */
export function liveStory(p: StoryHolder): HomeStory | undefined {
  const s = (p.ext?.house as StoryState | undefined)?.story;
  if (!s || !p.home.owned || s.tier !== currentTier(p)) return undefined;
  return s;
}

/** The three readable states of the pilot (plus the parents' home, which is not the player's own). */
export type HomeLook = 'parents' | 'rented' | 'owned' | 'improved';
export function homeLook(p: StoryHolder): HomeLook {
  if (!p.home.owned) return currentTier(p) === 'parents' ? 'parents' : 'rented';
  return liveStory(p)?.finish ? 'improved' : 'owned';
}

/**
 * A home was just bought (or a family flat moved into): its story starts with this owner. `hadHome`: the caller knows of
 * an earlier home the state does not record (older saves).
 */
export function startStory(p: StoryHolder, year: number, kind: 'bought' | 'inherited' = 'bought', hadHome = false): HomeStory {
  const h = st(p);
  const first = !hadHome && !h.owned && !h.story;
  const story: HomeStory = { tier: currentTier(p), since: year, owners: [{ id: p.id, name: p.firstName, from: year }], changes: [{ year, kind, by: p.firstName }] };
  if (first) story.first = true;
  h.story = story;
  h.owned = true;
  return story;
}

/** The home is no longer the family's (sold, or swapped for a rented place): its story goes with it. */
export function clearStory(p: StoryHolder): void {
  const h = p.ext?.house as StoryState | undefined;
  if (!h?.story) return;
  h.owned = true;
  delete h.story;
}

/**
 * Keeps the story in step with the home, once a year and on a hand-over. An owned home without a story (an older save,
 * or a downsize by an event) starts one now; a story that no longer describes the home is dropped.
 */
export function syncStory(p: StoryHolder, year: number): void {
  const h = p.ext?.house as StoryState | undefined;
  const stale = !!h?.story && !liveStory(p);
  if (stale) clearStory(p);
  if (p.home.owned && !liveStory(p)) {
    // an older save: the home has been theirs since the last move; a home that changed under the story: from now
    const moved = (p.ext?.house as { movedYear?: number } | undefined)?.movedYear;
    const story = startStory(p, stale ? year : moved ?? year);
    if (!stale && moved === undefined) story.yearUnknown = true;
  }
}

/** Notes who brought each unrecorded piece (placed or stored) into the family. */
export function notePieces(p: StoryHolder, year: number): void {
  const all = [...p.home.furniture, ...(p.home.stored ?? [])];
  if (!all.length) return;
  const s = st(p);
  const pieces = (s.pieces ??= {});
  for (const id of all) if (!pieces[id]) pieces[id] = { by: p.firstName, byId: p.id, year };
  // pieces sold or thrown away leave the record too
  for (const id of Object.keys(pieces)) if (!all.includes(id)) delete pieces[id];
}

/** A renovation: the paint the living room will show, written into the home's story. */
export function noteRenovation(p: StoryHolder, year: number, finish: WallFinish, cost: number): void {
  const story = liveStory(p) ?? startStory(p, year);
  story.finish = finish;
  story.changes.push({ year, kind: 'renovated', by: p.firstName, finish, cost });
}

/**
 * The heir takes over. An owned home keeps its story, with the heir as the next owner; the furniture notes go with the
 * furniture either way. Call after next.home has been set from prev.home.
 */
export function inheritStory(prev: StoryHolder, next: StoryHolder, year: number): void {
  notePieces(prev, year);
  const prevSt = prev.ext?.house as StoryState | undefined;
  const story = liveStory(prev);
  const nextSt = st(next);
  if (prevSt?.owned || prevSt?.story) nextSt.owned = true;
  if (prevSt?.pieces) {
    const keep = new Set([...next.home.furniture, ...(next.home.stored ?? [])]);
    nextSt.pieces = Object.fromEntries(Object.entries(prevSt.pieces).filter(([id]) => keep.has(id)).map(([id, n]) => [id, { ...n }]));
  }
  if (story && next.home.owned && currentTier(next) === story.tier) {
    nextSt.story = {
      ...story,
      owners: [...story.owners.map((o) => ({ ...o })), { id: next.id, name: next.firstName, from: year }],
      changes: [...story.changes.map((c) => ({ ...c })), { year, kind: 'inherited', by: next.firstName, from: prev.firstName }],
    };
  } else delete nextSt.story;
}

/** Pieces in the home that an earlier family member brought in (not the player). */
export function familyPieces(p: StoryHolder): { id: string; note: PieceNote }[] {
  const pieces = (p.ext?.house as StoryState | undefined)?.pieces ?? {};
  return p.home.furniture.filter((id) => pieces[id] && pieces[id].byId !== p.id).map((id) => ({ id, note: pieces[id] }));
}
