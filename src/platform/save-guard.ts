/**
 * Save safety (playtest round 4, P0): a save that is missing a part used to open a blank white screen with no way
 * out. Every save is now checked before the game reads it. Each save format has a version; an older one goes through
 * the migrations below on a copy, and a save that fails stays untouched in storage (storage.ts keeps it aside), so a
 * failed migration never overwrites the original.
 */
import type { GameState, Profile } from '../engine/types';

/** The save format the game writes now. Bump it when a required field is added, and add a migration for it. */
export const SAVE_VERSION = 1;

/** MIGRATIONS[n] turns a version n save into version n + 1. It works on a copy and may throw. */
export const MIGRATIONS: Record<number, (g: Record<string, any>) => void> = {};

export type SaveCheck = { ok: true; game: GameState; repaired: string[] } | { ok: false; problems: string[] };

const isObj = (x: unknown): x is Record<string, any> => !!x && typeof x === 'object' && !Array.isArray(x);
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const STATS = ['health', 'happiness', 'smarts', 'looks'] as const;

/**
 * Checks a save read from storage. Parts that can safely start empty (a missing log, list or table) are filled in
 * and named in `repaired`; a save without its person, family or clock is refused with the reasons.
 */
export function checkGame(raw: unknown, { daily = false } = {}): SaveCheck {
  if (!isObj(raw)) return { ok: false, problems: ['not a save'] };
  let g: Record<string, any>;
  try {
    g = structuredClone(raw);
  } catch {
    return { ok: false, problems: ['not a save'] };
  }
  const problems: string[] = [];
  const repaired: string[] = [];
  // ---- version and migrations
  if (!isNum(g.version)) return { ok: false, problems: ['no version'] };
  if (g.version > SAVE_VERSION) return { ok: false, problems: [`made by a newer version (${g.version})`] };
  try {
    while (g.version < SAVE_VERSION) {
      const step = MIGRATIONS[g.version];
      if (!step) return { ok: false, problems: [`no migration from version ${g.version}`] };
      step(g);
      g.version += 1;
    }
  } catch (err) {
    return { ok: false, problems: [`migration failed: ${String(err)}`] };
  }
  // ---- the parts a game cannot run without
  for (const k of ['rng', 'year', 'nextId'] as const) if (!isNum(g[k])) problems.push(`${k} missing`);
  const p = g.player;
  if (!isObj(p)) problems.push('player missing');
  else {
    if (typeof p.id !== 'string') problems.push('player.id missing');
    if (!isNum(p.birthYear)) problems.push('player.birthYear missing');
    if (!isNum(p.money)) problems.push('player.money missing');
    if (!isObj(p.stats) || STATS.some((k) => !isNum(p.stats[k]))) problems.push('player.stats missing');
    if (typeof p.countryId !== 'string') problems.push('player.countryId missing');
  }
  const d = g.dynasty;
  if (!isObj(d)) problems.push('dynasty missing');
  else {
    if (typeof d.familyName !== 'string') problems.push('dynasty.familyName missing');
    if (!isNum(d.generation)) problems.push('dynasty.generation missing');
  }
  if (daily && !isObj(g.daily)) problems.push('daily missing');
  if (problems.length) return { ok: false, problems };
  // ---- the parts that can start empty
  const fill = (obj: Record<string, any>, key: string, value: unknown, label: string, ok: (x: unknown) => boolean) => {
    if (!ok(obj[key])) {
      obj[key] = value;
      repaired.push(label);
    }
  };
  const arr = (x: unknown) => Array.isArray(x);
  fill(g, 'people', {}, 'people', isObj);
  for (const [id, person] of Object.entries(g.people as Record<string, unknown>)) {
    if (!isObj(person) || !isObj(person.stats) || !isNum(person.birthYear)) {
      delete g.people[id];
      repaired.push(`person ${id}`);
    }
  }
  fill(g, 'enabledPacks', [], 'enabledPacks', arr);
  if (g.pending !== null && !isObj(g.pending)) {
    g.pending = null;
    repaired.push('pending');
  }
  if (g.dead !== null && !isObj(g.dead)) {
    g.dead = null;
    repaired.push('dead');
  }
  fill(p, 'log', [], 'player.log', arr);
  fill(p, 'relations', [], 'player.relations', arr);
  p.relations = p.relations.filter((r: unknown) => isObj(r) && typeof r.personId === 'string' && isObj(g.people[r.personId]));
  fill(p, 'flags', {}, 'player.flags', isObj);
  fill(p, 'eventLastAge', {}, 'player.eventLastAge', isObj);
  fill(p, 'actionsThisYear', {}, 'player.actionsThisYear', isObj);
  fill(p, 'achievements', [], 'player.achievements', arr);
  fill(p, 'home', { name: 'Home', value: 0, owned: false, furniture: [] }, 'player.home', isObj);
  fill(p.home, 'furniture', [], 'player.home.furniture', arr);
  fill(p.home, 'owned', false, 'player.home.owned', (x) => typeof x === 'boolean');
  fill(p.home, 'value', 0, 'player.home.value', isNum);
  for (const k of ['jobLevel', 'jobYears', 'jailYears', 'criminalRecord', 'schoolYears'] as const) fill(p, k, 0, `player.${k}`, isNum);
  fill(d, 'lives', [], 'dynasty.lives', arr);
  fill(d, 'heirlooms', [], 'dynasty.heirlooms', arr);
  fill(d, 'legacyScore', 0, 'dynasty.legacyScore', isNum);
  fill(d, 'startYear', g.year, 'dynasty.startYear', isNum);
  return { ok: true, game: g as GameState, repaired };
}

/** A profile read from storage, with anything malformed put back to its default ("ids is not iterable"). */
export function cleanProfile(raw: unknown, defaults: Profile): Profile {
  if (!isObj(raw)) return defaults;
  const settings = isObj(raw.settings) ? { ...defaults.settings, ...raw.settings } : defaults.settings;
  const entitlements = Array.isArray(raw.entitlements) ? raw.entitlements.filter((x: unknown) => typeof x === 'string') : [];
  return { ...defaults, ...raw, settings, entitlements } as Profile;
}
