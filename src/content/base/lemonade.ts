import type { Ctx } from '../types';
import type { Player } from '../../engine/types';

/**
 * Friend playtest (2026-12-10): a child sold lemonade every year from 7 to 13, each time under "Your first business",
 * and two random lemonade events came on top. Now one lemonade story per childhood: the activity has a few summers
 * (LEMONADE_SUMMERS), calls itself the first business only the first time, and the two random lemonade events stay
 * away once the child has had any lemonade stand (the activity or the other event).
 */
export const LEMONADE_SUMMERS = 3;
export const LEMONADE_EVENTS = ['base.ch_lemonade', 'base.lemonade_stand'];

/** Summers this life ran the lemonade activity. */
export const lemonadeSummers = (p: Player) => Number(p.ext?.lemonade ?? 0) || 0;

/** The child has already had a lemonade stand in this life, by activity or by event. */
export const hadLemonade = (c: Ctx) => lemonadeSummers(c.p) > 0 || LEMONADE_EVENTS.some((id) => c.p.eventLastAge[id] !== undefined);
