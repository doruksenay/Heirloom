import type { GameState } from '../engine/types';
import { playerAge } from '../engine/game';
import { findEvent } from '../content/registry';
import { bump, track } from '../platform/analytics';

/**
 * Anonymous play data (sent only when the player said yes to analytics; see platform/analytics.ts).
 * What a choice, an activity or a year looks like as an event: ids of game content and numbers, never the text the game
 * wrote, nor any name of a person in the story.
 */

/** Call just BEFORE engine choose(): the open event is still on the save. */
export function trackChoice(s: GameState, choiceId: string) {
  const pend = s.pending;
  if (!pend) return;
  const shown = pend.choices.find((c) => c.id === choiceId);
  if (!shown || shown.disabled) return;
  bump('choices');
  track('choice', {
    event_id: pend.eventId,
    choice_id: choiceId,
    pick: `${pend.eventId}:${choiceId}`,
    category: pend.category,
    pack: findEvent(pend.eventId)?.pack.id ?? 'unknown',
    options: pend.choices.length,
  });
}

export function trackActivity(s: GameState, id: string) {
  if (s.pending || s.dead) return;
  bump('activities');
  track('activity', { activity_id: id });
}

/** One year aged up: counted per session, not sent one by one. */
export function countYear() {
  bump('years');
}

/** The live context added to every event: where in the game the player is. */
export function playContext(game: GameState | null, tab: string, mode: string) {
  if (!game) return { tab, mode, in_game: false };
  return {
    tab,
    mode,
    in_game: true,
    age: playerAge(game),
    gen: game.dynasty.generation,
    dead: !!game.dead,
    open_event: game.pending?.eventId ?? '',
    packs_on: game.enabledPacks.length,
  };
}

/** Wealth in round buckets, so a chart can group lives without one-off numbers. */
export function wealthBucket(n: number): string {
  if (n < 0) return 'debt';
  if (n < 10_000) return '<10k';
  if (n < 100_000) return '10k-100k';
  if (n < 1_000_000) return '100k-1M';
  if (n < 10_000_000) return '1M-10M';
  return '10M+';
}
