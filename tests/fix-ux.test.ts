import { describe, expect, it } from 'vitest';
import { activityUsesLeft, buyFurniture, deadEndKey, doActivity, newGame } from '../src/engine/game';
import { assignGoals } from '../src/engine/goals';
import { interactionsFor } from '../src/engine/interactions';
import { makeCtx } from '../src/engine/context';
import { createRng } from '../src/engine/rng';
import { FURNITURE } from '../src/engine/home';
import { HEIRLOOMS } from '../src/engine/heirlooms';
import type { GameState, Lang, Profile } from '../src/engine/types';

// Playtest round 2: #8 muhtar goal, #9 lock reasons and dead ends, #13 heirlooms, #26 furniture.

const profile = (language: Lang = 'en'): Profile => ({ entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language } });
const game = (countryId = 'us', seed = 3, lang: Lang = 'en'): GameState =>
  newGame({ firstName: 'Ada', lastName: 'Stone', gender: 'female', countryId, city: countryId === 'tr' ? 'Mersin' : 'Denver', seed }, profile(lang));

describe('UX fixes (playtest round 2)', () => {
  it('a free Türkiye life is not handed "Become muhtar" as its third goal every time', () => {
    let muhtar = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const s = game('tr', seed, 'tr');
      s.player.birthYear = s.year - 42;
      assignGoals(s, createRng(seed));
      if (s.player.goals!.some((g) => g.id === 'tr_muhtar')) muhtar++;
    }
    expect(muhtar).toBeLessThan(30);
  });

  it('an activity whose every option is locked does not use up the year', () => {
    const s = game('us', 5);
    s.player.birthYear = s.year - 30;
    s.player.money = 0;
    const before = activityUsesLeft(s);
    doActivity(s, 'lz_holiday');
    expect(s.pending?.choices.filter((x) => !x.disabled).length).toBe(1);
    expect(activityUsesLeft(s)).toBe(before);
    expect(s.player.actionsThisYear[deadEndKey('lz_holiday')]).toBe(1);
    expect(s.pending!.body).toMatch(/did not use up an activity/);
  });

  it('says why a family interaction is greyed out', () => {
    const s = game('us', 7);
    s.player.birthYear = s.year - 30;
    s.player.money = 0;
    const mum = s.player.relations.find((r) => r.kind === 'mother')!;
    const opts = interactionsFor(s, mum.personId);
    expect(opts.find((o) => o.id === 'gift')?.reason).toBe('Not enough money');
    expect(opts.find((o) => o.id === 'introduce')?.reason).toBe('You are not seeing anyone');
  });

  it('a new heirloom says what it does', () => {
    const s = game('us', 9);
    makeCtx(s).h.addHeirloom('quilt', 'A quilt', 'Sewn by hand.');
    expect(s.player.log[s.player.log.length - 1]!.text).toMatch(/New heirloom: A quilt\. Its power: .*in old age/);
    expect(HEIRLOOMS.quilt).toBeDefined();
  });

  // friend playtest 2026-12-11: the first piece now goes into storage (kept, no refund) instead of being sold
  it('a second piece for the same spot puts the first into storage', () => {
    const s = game('us', 11);
    s.player.birthYear = s.year - 30;
    s.player.money = 1_000_000;
    const [a, b] = FURNITURE.filter((f) => f.slot === FURNITURE[0].slot);
    expect(buyFurniture(s, a.id)).toBe(true);
    const mid = s.player.money;
    expect(buyFurniture(s, b.id)).toBe(true);
    expect(s.player.money).toBe(mid - b.price);
    expect(s.player.home.stored).toEqual([a.id]);
    expect(s.player.log[s.player.log.length - 1]!.text).toMatch(/into storage/);
  });
});
