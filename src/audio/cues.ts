import type { GameState, Tone } from '../engine/types';
import { SFX_PRIORITY, type MusicId, type SfxId } from './catalog';

/**
 * Which one sound an action makes. Every game action goes through app.act (ui/app-state.ts), so the sound is chosen
 * once per action from what changed, never from what is on screen: re-renders, tab changes, loading a save or going
 * back to a screen cannot play it again. One action = at most one cue (brief §3: no click + card + result at once).
 */

/** What kind of action changed the game. */
export type ActKind = 'age' | 'choice' | 'other';

export interface Snap {
  player: string;
  year: number;
  dead: boolean;
  money: number;
  kids: number;
  spouses: number;
  heirlooms: number;
  achievements: number;
  furniture: number;
  log: number;
  pending: string | null;
}

export function snap(g: GameState): Snap {
  const p = g.player;
  const count = (kind: string) => p.relations.filter((r) => r.kind === kind).length;
  return {
    player: p.id,
    year: g.year,
    dead: !!g.dead,
    money: p.money,
    kids: count('child'),
    spouses: count('spouse'),
    heirlooms: g.dynasty.heirlooms.length,
    achievements: p.achievements.length,
    furniture: p.home?.furniture?.length ?? 0,
    log: p.log.length,
    pending: g.pending?.eventId ?? null,
  };
}

/** The first tone of the lines the action wrote that is not neutral, or 'neutral'. */
function firstTone(g: GameState, from: number): Tone {
  for (const e of g.player.log.slice(from)) if (e.tone && e.tone !== 'neutral') return e.tone;
  return 'neutral';
}

/** The cue for one action, or null for none. `tick` names the age-up variation to use. */
export function pickCue(a: Snap, b: Snap, g: GameState, kind: ActKind, tick: SfxId = 'age_tick_01'): SfxId | null {
  const found: SfxId[] = [];
  if (!a.dead && b.dead) found.push('life_death');
  else if (a.player !== b.player) found.push('life_legacy');
  else {
    if (b.kids > a.kids) found.push('life_birth');
    if (b.spouses > a.spouses) found.push('life_marriage');
    if (b.heirlooms > a.heirlooms) found.push('heirloom_award');
    if (b.achievements > a.achievements) found.push('ribbon_award');
    if (a.money >= 0 && b.money < 0) found.push('debt_warning');
    const tone = firstTone(g, a.log);
    if (kind === 'age') {
      if (g.player.log.slice(a.log).some((e) => e.tone === 'big')) found.push('event_big');
      found.push(tick);
    } else if (kind === 'choice') {
      if (tone === 'big') found.push('event_big');
      else if (tone === 'good') found.push('event_good');
      else if (tone === 'bad') found.push('event_bad');
      else found.push('ui_choice');
    } else {
      if (b.furniture > a.furniture) found.push('furniture_place');
      if (b.pending && b.pending !== a.pending) found.push('event_card');
      if (tone === 'big') found.push('event_big');
      if (b.money > a.money) found.push('money_in');
      else if (b.money < a.money) found.push('money_out');
      found.push('ui_tap');
    }
  }
  return strongest(found);
}

export function strongest(ids: SfxId[]): SfxId | null {
  let best: SfxId | null = null;
  for (const id of ids) if (!best || SFX_PRIORITY[id] > SFX_PRIORITY[best]) best = id;
  return best;
}

/** What kind of action happened, from the before/after snapshots: a new year, an answered event, or anything else. */
export function actKind(a: Snap, b: Snap): ActKind {
  if (b.player === a.player && b.year > a.year) return 'age';
  if (a.pending && b.pending !== a.pending) return 'choice';
  return 'other';
}

/** The music for what is on screen: the opening theme with no family, the memorial after a death, else everyday. */
export function musicFor(game: GameState | null, rescue: boolean): MusicId {
  if (rescue || !game) return 'home';
  return game.dead ? 'memorial' : 'days';
}

/** Round-robin over the four age-up ticks, never the same twice in a row (brief §3). */
export function nextTick(last: number, rand: () => number = Math.random): number {
  const step = 1 + Math.floor(rand() * 3); // 1..3, so never 0
  return (last + step) % 4;
}
export const TICKS: SfxId[] = ['age_tick_01', 'age_tick_02', 'age_tick_03', 'age_tick_04'];
