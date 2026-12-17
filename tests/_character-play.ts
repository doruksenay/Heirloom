// Character System V2, workstream 4: a seeded bot that plays families the way tests/packs/_bot.ts does, with a hook
// after every step (newGame, each activity, each interaction, each event answer, each ageUp, each handover), plus
// adoption and heir handovers (continueAsChild after death, passTorch at 65+). The bot has its own RNG (createRng);
// the game's RNG is only drawn by the game itself.
import { activitiesFor } from '../src/content/registry';
import { ageUp, canPassTorch, choose, continueAsChild, doActivity, grandchildren, heirs, newGame, passTorch, torchHeirs } from '../src/engine/game';
import { interact, interactionsFor } from '../src/engine/interactions';
import { createRng, type Rng } from '../src/engine/rng';
import { ageOf } from '../src/engine/context';
import type { Gender, GameState, Person, Profile } from '../src/engine/types';

export const PROFILE: Profile = { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language: 'tr' } };

/** Six countries with one city each (cities from engine/world.ts). */
export const COUNTRIES: { id: string; city: string }[] = [
  { id: 'tr', city: 'İzmir' },
  { id: 'us', city: 'Denver' },
  { id: 'uk', city: 'London' },
  { id: 'de', city: 'Berlin' },
  { id: 'br', city: 'São Paulo' },
  { id: 'jp', city: 'Tokyo' },
];

export type Step = (s: GameState, label: string) => void;

export interface PlayOpts {
  /** Called after every step that can change who is on screen. */
  onStep?: Step;
  /** Every event id that opened, in order. */
  events?: string[];
  /** Try the adoption agency (base.adopt) once a year from 25 until a child comes home. */
  adopt?: boolean;
}

export const who = (s: GameState, id: string): Person => (id === s.player.id ? s.player : s.people[id]);

export function start(seed: number, country: { id: string; city: string }, gender: Gender, opts: PlayOpts = {}): GameState {
  const s = newGame({ firstName: 'Deniz', lastName: 'Kaya', gender, countryId: country.id, city: country.city, seed }, PROFILE);
  opts.onStep?.(s, 'newGame');
  return s;
}

function answer(s: GameState, bot: Rng, opts: PlayOpts, label: string, pick?: (ids: string[]) => string | undefined) {
  for (let guard = 0; s.pending && guard < 8; guard++) {
    opts.events?.push(s.pending.eventId);
    const open = s.pending.choices.filter((c) => !c.disabled);
    const all = open.length ? open : s.pending.choices;
    const want = pick?.(all.map((c) => c.id));
    choose(s, want ?? bot.pick(all).id);
    opts.onStep?.(s, label + ':choose');
  }
}

export const adopted = (s: GameState) => Object.keys(s.player.flags).filter((f) => f.startsWith('adopted:')).map((f) => f.slice('adopted:'.length));

/** Plays `years` years (or until death) with a bot seeded by `seed`. */
export function playYears(s: GameState, seed: number, years: number, opts: PlayOpts = {}): void {
  const bot = createRng(seed);
  for (let y = 0; y < years && !s.dead; y++) {
    const acts = activitiesFor(s.enabledPacks);
    if (opts.adopt && !adopted(s).length && ageOf(s, s.player) >= 25 && !s.pending) {
      doActivity(s, 'adopt');
      opts.onStep?.(s, 'adopt');
      answer(s, bot, opts, 'adopt', (ids) => (ids.includes('baby') ? 'baby' : ids.includes('older') ? 'older' : undefined));
    }
    for (let i = 0; i < 3 && !s.dead && !s.pending; i++) {
      doActivity(s, bot.pick(acts).id);
      opts.onStep?.(s, 'activity');
      answer(s, bot, opts, 'activity');
    }
    if (s.dead) break;
    const rels = s.player.relations.filter((r) => s.people[r.personId]?.deathYear === undefined);
    if (rels.length && !s.pending) {
      const r = bot.pick(rels);
      const choices = interactionsFor(s, r.personId).filter((o) => !o.disabled && o.id !== 'divorce' && o.id !== 'breakup');
      if (choices.length) {
        interact(s, r.personId, bot.pick(choices).id);
        opts.onStep?.(s, 'interact');
      }
      answer(s, bot, opts, 'interact');
    }
    ageUp(s);
    opts.onStep?.(s, 'ageUp');
    answer(s, bot, opts, 'ageUp');
  }
}

/** After a death: continue as the first heir. Returns false when there is none. */
export function handOver(s: GameState, seed: number, opts: PlayOpts = {}): boolean {
  if (!s.dead) return false;
  const kids = heirs(s);
  if (!kids.length) return false;
  continueAsChild(s, kids[seed % kids.length].id);
  opts.onStep?.(s, 'continueAsChild');
  answer(s, createRng(seed + 17), opts, 'continueAsChild');
  return !s.dead;
}

/** From 65: pass the torch to an heir and continue as them. Returns false when not possible. */
export function torch(s: GameState, seed: number, opts: PlayOpts = {}): boolean {
  if (!canPassTorch(s)) return false;
  const list = torchHeirs(s);
  const heir = list[seed % list.length].person.id;
  if (!passTorch(s, heir)) return false;
  opts.onStep?.(s, 'passTorch');
  continueAsChild(s, heir);
  opts.onStep?.(s, 'continueAsChild(torch)');
  answer(s, createRng(seed + 29), opts, 'passTorch');
  return !s.dead;
}

/**
 * Up to `generations` lives: each life plays until 65 and passes the torch when it can (odd generations), else
 * plays to death and continues as a child. Returns how many generations were reached.
 */
export function playDynasty(s: GameState, seed: number, generations: number, opts: PlayOpts = {}): number {
  let gen = 1;
  for (; gen <= generations; gen++) {
    const useTorch = gen % 2 === 1;
    if (useTorch) {
      for (let y = 0; y < 120 && !s.dead && !canPassTorch(s); y++) playYears(s, seed * 31 + gen * 7 + y, 1, opts);
      if (gen === generations) break;
      if (canPassTorch(s) && torch(s, seed + gen, opts)) continue;
    } else {
      playYears(s, seed * 31 + gen * 7, 120, opts);
      if (gen === generations) break;
    }
    if (!s.dead) playYears(s, seed * 37 + gen, 120, opts);
    if (!handOver(s, seed + gen, opts)) break;
  }
  return Math.min(gen, generations);
}

/** The player and every relative on record (the family screen's people). */
export function inCircle(s: GameState): string[] {
  return [...new Set<string>([s.player.id, ...s.player.relations.map((r) => r.personId)])].filter((id) => who(s, id));
}

/** People the screens show outside the records: heir cards at a death (Summary), torch heirs and grandchildren (Family). */
export function onPickers(s: GameState): string[] {
  const ids = new Set<string>();
  if (s.dead) for (const p of heirs(s)) ids.add(p.id);
  else {
    if (canPassTorch(s)) for (const o of torchHeirs(s)) ids.add(o.person.id);
    for (const g of grandchildren(s)) ids.add(g.person.id);
  }
  return [...ids].filter((id) => who(s, id));
}

/** Everyone the screens can show now. */
export const onScreen = (s: GameState): string[] => [...new Set([...inCircle(s), ...onPickers(s)])];
