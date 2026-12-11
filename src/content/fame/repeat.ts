import type { EventDef } from '../types';

/**
 * Repeat policies for the Fame pack (repair PR, Doruk's decision 4: once_per_dynasty only for truly historic one-time
 * events, everything else contextual or another fitting policy).
 *
 * Every Fame event is gated on a fame career (a path, a fan count, a role, an album), so it only opens in a life that
 * is famous again. The engine's default `cooldown` policy then cut it to ×0.05 for the next two generations, and a
 * famous heir saw about a quarter of what the first star saw (audit: 8.1 -> 2.0 events a life). Fame is not a
 * historic one-off, so:
 * - a `once` moment (a biography, the stage name, the lifetime award) is `once_per_character`: once a life, and a
 *   famous grandchild can have their own;
 * - the rest is `contextual`: it gets rarer slowly with each famous life that had it (never below ×0.5).
 * An event that sets its own policy keeps it. No Fame event is once_per_dynasty.
 */
export const withFameRepeat = (evs: EventDef[]): EventDef[] =>
  evs.map((e) => (e.repeat ? e : { ...e, repeat: e.once ? 'once_per_character' : 'contextual' }));
