import type { Ctx } from '../types';
import type { GameState, Player } from '../../engine/types';

// The Homestead pack's vegetable plot is a piece of ground in one country (playtest round 6, #35: a life in Berlin went
// to the harvest feast of a village in Türkiye). The country is kept on the dynasty, because the plot is handed down;
// while the family lives elsewhere a neighbour looks after it: no events, no harvest, nothing lost, and it all goes on
// after a move back. No rng in here.

/** Has a plot and never sold it, wherever it is. */
export const keepsPlot = (p: Player): boolean => p.flags.home_plot !== undefined && p.flags.home_sold === undefined;

/**
 * The country the plot is in. Saves from before the country was kept: read from the move abroad when that is certain
 * (the plot is older than the move), otherwise the country the player lives in now. A plot taken in the very year of
 * the move could be on either side of it, so it counts as here.
 */
export function plotCountry(s: GameState, p: Player = s.player): string {
  if (s.dynasty.plotCountry) return s.dynasty.plotCountry;
  const taken = p.flags.home_plot;
  if (taken === undefined) return p.countryId;
  const move = p.ext?.emig as { from?: string; first?: number } | undefined;
  if (move?.from && move.from !== p.countryId) return move.first !== undefined && taken < move.first ? move.from : p.countryId;
  // a parent or grandparent moved: nobody moves the family before they are grown up
  const roots = s.dynasty.roots;
  const mover = roots && roots.countryId !== p.countryId ? s.dynasty.lives.find((l) => l.generation === roots.generation) : undefined;
  return roots && mover && taken < mover.birthYear + 18 ? roots.countryId : p.countryId;
}

/** Keeps a plot in the country they live in: the garden's events, harvest and activities. */
export const plotHere = (s: GameState, p: Player = s.player): boolean => keepsPlot(p) && plotCountry(s, p) === p.countryId;

/**
 * The family is about to move from the country it lives in to `dest`: remembers where the plot is and returns the line
 * that says what becomes of it, or '' when the move changes nothing for it.
 */
export function plotOnMove(c: Ctx, dest: string): string {
  if (!keepsPlot(c.p)) return '';
  const where = (c.s.dynasty.plotCountry = plotCountry(c.s));
  if (!c.s.enabledPacks.includes('homestead')) return '';
  if (where === c.p.countryId && dest !== where) return c.t('A neighbour will look after the garden until you are back.', 'Sen dönene kadar bahçeye bir komşu bakacak.');
  if (where === dest && c.p.countryId !== where) return c.t('The garden was still there; the neighbour had looked after it well.', 'Bahçe yerinde duruyordu; komşu ona iyi bakmıştı.');
  return '';
}

/** Once, for a save that was already abroad before the plot had a country: remembers it and returns the line for the log. */
export function plotCatchUp(c: Ctx): string {
  if (!keepsPlot(c.p) || c.s.dynasty.plotCountry) return '';
  const where = (c.s.dynasty.plotCountry = plotCountry(c.s));
  return where === c.p.countryId ? '' : c.t('You live in another country now, so a neighbour looks after the garden you left behind.', 'Artık başka bir ülkede yaşıyorsun; geride bıraktığın bahçeye bir komşu bakıyor.');
}
