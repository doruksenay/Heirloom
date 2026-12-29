// Pack lab test driver: plays lives with a seeded bot (same moves as tests/sim.test.ts playLife) and records which
// event opened. A "specialist" bot picks its pack's activities most of the time, like a player who bought that pack.
import { activitiesFor, findEvent, PACKS, resolveEnabledPacks } from '../../src/content/registry';
import { ageUp, choose, continueAsChild, doActivity, heirs, newGame } from '../../src/engine/game';
import { interact, interactionsFor } from '../../src/engine/interactions';
import { createRng } from '../../src/engine/rng';
import type { GameState, Profile } from '../../src/engine/types';

export const profileWith = (entitlements: string[], adult = false): Profile => ({
  entitlements,
  settings: { themeId: 'evening', adultContent: adult, sound: true },
});
export const FREE = profileWith([]);
export const ALL_PAID = PACKS.filter((p) => p.entitlement !== null).map((p) => p.entitlement as string);

export interface Played {
  s: GameState;
  /** Every event id that opened, in order. */
  events: string[];
}

function answer(s: GameState, bot: ReturnType<typeof createRng>, events: string[]) {
  let guard = 0;
  while (s.pending && guard++ < 6) {
    events.push(s.pending.eventId);
    const options = s.pending.choices.filter((c) => !c.disabled);
    if (!options.length) throw new Error(`event ${s.pending.eventId} has no open choice`);
    choose(s, bot.pick(options).id);
  }
}

/** Plays `years` years (or until death). `prefer`: pack id whose activities the bot picks 70% of the time. */
export function playYears(s: GameState, seed: number, years: number, events: string[] = [], prefer?: string): string[] {
  const bot = createRng(seed);
  for (let y = 0; y < years && !s.dead; y++) {
    const acts = activitiesFor(s.enabledPacks);
    const own = prefer ? PACKS.find((p) => p.id === prefer)?.activities?.map((a) => a.id) ?? [] : [];
    const mine = acts.filter((a) => own.includes(a.id));
    for (let i = 0; i < 3 && !s.dead && !s.pending; i++) {
      const a = mine.length && bot.next() < 0.7 ? bot.pick(mine) : bot.pick(acts);
      doActivity(s, a.id);
      answer(s, bot, events);
    }
    if (s.dead) break;
    const rels = s.player.relations.filter((r) => s.people[r.personId]?.deathYear === undefined);
    if (rels.length && !s.pending) {
      const r = bot.pick(rels);
      const opts = interactionsFor(s, r.personId).filter((o) => !o.disabled && o.id !== 'divorce' && o.id !== 'breakup');
      if (opts.length) interact(s, r.personId, bot.pick(opts).id);
      answer(s, bot, events);
    }
    ageUp(s);
    answer(s, bot, events);
  }
  return events;
}

/** A new family on a fixed seed, played to death; then the first heir plays `heirYears` more years. */
export function playFamily(profile: Profile, seed: number, opts: { prefer?: string; heirYears?: number; maxYears?: number } = {}): Played {
  const s = newGame({ firstName: 'Ada', lastName: 'Lab', gender: seed % 2 ? 'female' : 'male', countryId: seed % 3 ? 'tr' : 'us', city: seed % 3 ? 'İzmir' : 'Austin', seed }, profile);
  const events: string[] = [];
  playYears(s, seed * 7919 + 1, opts.maxYears ?? 120, events, opts.prefer);
  const kids = s.dead ? heirs(s) : [];
  if (kids.length && (opts.heirYears ?? 0) > 0) {
    continueAsChild(s, kids[0].id);
    answer(s, createRng(seed + 17), events);
    playYears(s, seed * 104_729 + 3, opts.heirYears ?? 0, events, opts.prefer);
  }
  return { s, events };
}

/** The pack an event id comes from ('?' when no pack has it). */
export const packOfEvent = (id: string) => findEvent(id)?.pack.id ?? '?';

export const enabledFor = (profile: Profile) => resolveEnabledPacks(profile);
