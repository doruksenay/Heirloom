// Pack lab: every paid pack owned at once (staging, lab, bundle.all): families play three generations without error,
// events of several packs open, and each generation's save passes the save checks and reloads.
import { describe, expect, it } from 'vitest';
import { checkGame } from '../../src/platform/save-guard';
import { continueAsChild, heirs } from '../../src/engine/game';
import { ALL_PAID, packOfEvent, playFamily, playYears, profileWith } from './_bot';
import type { GameState } from '../../src/engine/types';

const reload = (s: GameState): GameState => {
  const c = checkGame(JSON.parse(JSON.stringify(s)));
  if (!c.ok) throw new Error(`save check failed: ${c.problems.join(', ')}`);
  return c.game;
};

describe('pack lab: all packs together', () => {
  it('three generations with every pack, a reload each generation', { timeout: 300_000 }, () => {
    const profile = profileWith(ALL_PAID, true);
    const seen = new Set<string>();
    for (const seed of [5, 19, 31]) {
      let { s, events } = playFamily(profile, seed);
      for (const id of events) seen.add(packOfEvent(id));
      for (let gen = 2; gen <= 3; gen++) {
        s = reload(s);
        const kids = heirs(s);
        if (!kids.length) break;
        continueAsChild(s, kids[0].id);
        const more = playYears(s, seed * 31 + gen, 120);
        for (const id of more) seen.add(packOfEvent(id));
      }
      reload(s);
    }
    expect(seen.has('?')).toBe(false);
    const paidSeen = [...seen].filter((id) => !['base', 'culture_tr', 'culture_en', 'culture_world', 'health'].includes(id));
    expect(paidSeen.length, `paid packs seen: ${paidSeen.join(', ')}`).toBeGreaterThanOrEqual(5);
  });
});
