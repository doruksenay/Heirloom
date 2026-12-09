import { describe, expect, it } from 'vitest';
import { challengeLiveScore, newGame, parentsCover } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { ragsFounder, recordChallenge, scoreParts, sumParts } from '../src/engine/challenge';
import { trOnInherit } from '../src/content/culture-tr/milestones';
import { peekTr } from '../src/content/culture-tr/common';
import type { GameState, Profile } from '../src/engine/types';

// Playtest round 2, #12 (Dynasty Challenge scoring) and #19 (hand-over: no second call-up).

const profile: Profile = { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language: 'en' } };
const game = (challenge: boolean, countryId = 'uk'): GameState =>
  newGame({ firstName: 'Ada', lastName: 'Stone', gender: 'female', countryId, city: countryId === 'tr' ? 'Samsun' : 'Leeds', seed: 3, challenge }, profile);

describe('Dynasty Challenge scoring (playtest round 2, #12)', () => {
  it('only a full run sets a best, but every run counts', () => {
    let p = recordChallenge(profile, 3000);
    p = recordChallenge(p, 9000, false);
    expect(p.challenge).toEqual({ best: 3000, runs: 2 });
  });

  it('breaks a life into parts that add up, with goals instead of hidden achievements', () => {
    const parts = scoreParts({ age: 70, netWorth: 300_000, children: 2, grandchildren: 3 }, 1, 2, 1);
    expect(parts).toEqual({ years: 700, money: 300, children: 160, grandchildren: 120, goals: 300, heirlooms: 50, climb: 300 });
    expect(sumParts(parts)).toBe(1930);
  });

  it('shows a live estimate and gives the founder no adult bail-out', () => {
    const s = game(true);
    expect(ragsFounder(s)).toBe(true);
    s.player.birthYear = s.year - 25;
    expect(challengeLiveScore(s)).toBeGreaterThanOrEqual(250);
    s.player.money = -100;
    expect(parentsCover(makeCtx(s))).toBe(false);
    const n = game(false);
    expect(ragsFounder(n)).toBe(false);
    expect(challengeLiveScore(n)).toBe(0);
  });
});

describe('hand-over (playtest round 2, #19)', () => {
  it('a son seen off to the army, or any man taking over at 30+, has done his askerlik', () => {
    const s = game(false, 'tr');
    const c = makeCtx(s);
    const young = c.h.newPerson({ age: 24, gender: 'male', lastName: 'Stone' });
    const old = c.h.newPerson({ age: 36, gender: 'male', lastName: 'Stone' });
    const asPlayer = (id: string) => ({ ...s.people[id], flags: {}, ext: {} }) as unknown as GameState['player'];
    const y1 = asPlayer(young.id);
    trOnInherit(s.player, y1, s);
    expect(peekTr(y1)?.asker).toBeUndefined();
    s.player.flags[`tr_son_asker:${young.id}`] = s.year - 3;
    const y2 = asPlayer(young.id);
    trOnInherit(s.player, y2, s);
    expect(peekTr(y2)?.asker).toBe('er');
    const o = asPlayer(old.id);
    trOnInherit(s.player, o, s);
    expect(peekTr(o)?.asker).toBe('er');
  });
});
