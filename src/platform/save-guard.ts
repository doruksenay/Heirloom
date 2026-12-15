/**
 * Save safety (playtest round 4, P0): a save that is missing a part used to open a blank white screen with no way
 * out. Every save is now checked before the game reads it. Each save format has a version; an older one goes through
 * the migrations below on a copy, and a save that fails stays untouched in storage (storage.ts keeps it aside), so a
 * failed migration never overwrites the original.
 */
import type { GameState, Profile } from '../engine/types';

const RETIRED_HEIRLOOMS = ['piano'];

/** The save format the game writes now. Bump it when a required field is added, and add a migration for it. */
export const SAVE_VERSION = 1;

/** MIGRATIONS[n] turns a version n save into version n + 1. It works on a copy and may throw. */
export const MIGRATIONS: Record<number, (g: Record<string, any>) => void> = {};

export type SaveCheck = { ok: true; game: GameState; repaired: string[] } | { ok: false; problems: string[] };

const isObj = (x: unknown): x is Record<string, any> => !!x && typeof x === 'object' && !Array.isArray(x);
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const STATS = ['health', 'happiness', 'smarts', 'looks'] as const;

function isCashPeriod(value: unknown): boolean {
  if (!isObj(value) || typeof value.countryId !== 'string' || !isNum(value.year) || !isNum(value.opening) || !isNum(value.closing)) return false;
  return [value.credits, value.debits].every((totals) => isObj(totals) && Object.values(totals).every(isNum));
}

/**
 * Checks a save read from storage. Only bookkeeping the game rebuilds as it plays (which packs are on, this year's
 * action counts, the open question) is filled in, and named in `repaired`. A save that is missing anything the player
 * made (the person, the family, its people, heirlooms, lives, home or story) is refused with the reasons; it never
 * opens as an emptier family.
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
    if (p.cashLedger !== undefined && (!Array.isArray(p.cashLedger) || !p.cashLedger.every(isCashPeriod))) {
      problems.push('player.cashLedger damaged');
    }
  }
  const d = g.dynasty;
  if (!isObj(d)) problems.push('dynasty missing');
  else {
    if (typeof d.familyName !== 'string') problems.push('dynasty.familyName missing');
    if (!isNum(d.generation)) problems.push('dynasty.generation missing');
  }
  if (daily && !isObj(g.daily)) problems.push('daily missing');
  if (problems.length) return { ok: false, problems };
  // ---- the family's own story: people, heirlooms, lives, the home, the log. Round 5 (P0): these used to be "repaired"
  // to empty, and the empty save then replaced the good backup at the next Age up. A save that lost any of them is now
  // refused, so the player sees the rescue screen and the backup. Every one of these fields has been in the save since
  // the first release, so a save without one is damaged, not old. A field added later comes in through MIGRATIONS.
  const arr = (x: unknown) => Array.isArray(x);
  const need = (obj: Record<string, any>, key: string, label: string, ok: (x: unknown) => boolean) => {
    if (!ok(obj[key])) problems.push(`${label} missing`);
  };
  need(g, 'people', 'people', isObj);
  if (isObj(g.people))
    for (const [id, person] of Object.entries(g.people as Record<string, unknown>))
      if (!isObj(person) || !isObj(person.stats) || !isNum(person.birthYear)) problems.push(`person ${id} damaged`);
  need(p, 'log', 'player.log', arr);
  need(p, 'relations', 'player.relations', arr);
  if (arr(p.relations) && isObj(g.people))
    for (const r of p.relations as unknown[])
      if (!isObj(r) || typeof r.personId !== 'string' || !isObj(g.people[r.personId])) problems.push('player.relations damaged');
  need(p, 'flags', 'player.flags', isObj);
  need(p, 'achievements', 'player.achievements', arr);
  need(p, 'home', 'player.home', isObj);
  if (isObj(p.home)) {
    need(p.home, 'furniture', 'player.home.furniture', arr);
    need(p.home, 'owned', 'player.home.owned', (x) => typeof x === 'boolean');
    need(p.home, 'value', 'player.home.value', isNum);
  }
  for (const k of ['jobLevel', 'jobYears', 'jailYears', 'criminalRecord', 'schoolYears'] as const) need(p, k, `player.${k}`, isNum);
  need(d, 'lives', 'dynasty.lives', arr);
  need(d, 'heirlooms', 'dynasty.heirlooms', arr);
  need(d, 'legacyScore', 'dynasty.legacyScore', isNum);
  if (g.dead !== null && g.dead !== undefined && !isObj(g.dead)) problems.push('dead damaged');
  if (problems.length) return { ok: false, problems: [...new Set(problems)] };
  // ---- bookkeeping the game rebuilds as it plays: filling these in loses nothing the player made
  const fill = (obj: Record<string, any>, key: string, value: unknown, label: string, ok: (x: unknown) => boolean) => {
    if (!ok(obj[key])) {
      obj[key] = value;
      repaired.push(label);
    }
  };
  fill(g, 'enabledPacks', [], 'enabledPacks', arr); // refreshPacks() sets it from the profile on load
  if (g.pending !== null && (!isObj(g.pending) || typeof g.pending.eventId !== 'string' || !arr(g.pending.choices))) {
    g.pending = null; // the open question is asked again or another one comes
    repaired.push('pending');
  }
  if (g.dead === undefined) {
    g.dead = null;
    repaired.push('dead');
  }
  fill(p, 'eventLastAge', {}, 'player.eventLastAge', isObj);
  fill(p, 'actionsThisYear', {}, 'player.actionsThisYear', isObj);
  fill(d, 'startYear', g.year, 'dynasty.startYear', isNum);
  // living NPC households (engine/households.ts) are rebuilt from the relations at the next year's turn: a damaged
  // book is dropped (its open claims with it) rather than block the family
  if (g.households !== undefined && (!isObj(g.households) || !arr(g.households.list) || !isObj(g.households.people) || !isNum(g.households.salt))) {
    delete g.households;
    repaired.push('households');
  }
  // shops shared with another family (engine/partnership.ts): optional; a damaged entry is dropped, the others kept
  if (g.bizHistory !== undefined && !arr(g.bizHistory)) {
    delete g.bizHistory;
    repaired.push('bizHistory');
  }
  if (g.partnerships !== undefined) {
    const ok = (pt: any) => isObj(pt) && typeof pt.id === 'string' && typeof pt.hhId === 'string' && typeof pt.holderId === 'string' && isNum(pt.playerPut) && isNum(pt.partnerPut) && isNum(pt.till) && isNum(pt.fittings) && isNum(pt.base) && arr(pt.book) && (pt.state === 'open' || pt.state === 'closed');
    if (!arr(g.partnerships)) {
      delete g.partnerships;
      repaired.push('partnerships');
    } else if (!g.partnerships.every(ok)) {
      g.partnerships = g.partnerships.filter(ok);
      repaired.push('partnerships');
    }
  }
  // heirloom types that left the game (2026-12-10: the piano became the gramophone; no players had one yet): old dev saves
  // drop them instead of reaching content tables that no longer know the type
  if (d.heirlooms.some((h: any) => RETIRED_HEIRLOOMS.includes(h?.defId))) {
    d.heirlooms = d.heirlooms.filter((h: any) => !RETIRED_HEIRLOOMS.includes(h?.defId));
    repaired.push('retired heirlooms');
  }
  return { ok: true, game: g as GameState, repaired };
}

/** A profile read from storage, with anything malformed put back to its default ("ids is not iterable"). */
export function cleanProfile(raw: unknown, defaults: Profile): Profile {
  if (!isObj(raw)) return defaults;
  const settings = isObj(raw.settings) ? { ...defaults.settings, ...raw.settings } : defaults.settings;
  const entitlements = Array.isArray(raw.entitlements) ? raw.entitlements.filter((x: unknown) => typeof x === 'string') : [];
  return { ...defaults, ...raw, settings, entitlements } as Profile;
}
