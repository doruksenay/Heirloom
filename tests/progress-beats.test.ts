import { describe, expect, it } from 'vitest';
import { ageUp, choose, doActivity, newGame } from '../src/engine/game';
import { findEvent } from '../src/content/registry';
import { progressBeatEvents } from '../src/content/base/progress-beats';
import type { GameState, Profile } from '../src/engine/types';

// Progress beats (2026-12-11, "deneyim tekrarı"): an activity done often enough opens a new decision, once a life.
const profile = { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language: 'en' } } as unknown as Profile;

function at(age: number, seed = 4, lang: 'en' | 'tr' = 'en'): GameState {
  const s = newGame({ firstName: 'Ada', lastName: 'Yılmaz', gender: 'female', countryId: 'tr', city: 'İstanbul', seed }, profile);
  s.lang = lang;
  s.player.birthYear = s.year - age;
  s.pending = null;
  s.player.money = 1e7; // fitness pilot: an adult's gym asks for a yearly membership
  return s;
}

describe('lemonade summers', () => {
  it('asks about price in the second summer and about a partner or a rival in the third, then ends', () => {
    for (const lang of ['en', 'tr'] as const) {
      const s = at(8, 4, lang);
      const opened: string[] = [];
      for (let y = 0; y < 5; y++) {
        s.player.actionsThisYear = {};
        doActivity(s, 'sb_lemonade');
        if (s.pending) {
          opened.push(s.pending.eventId);
          expect(s.pending.choices.filter((c) => !c.disabled).length).toBe(3);
          expect(s.pending.body).not.toMatch(/undefined|\?/);
          choose(s, s.pending.choices[1].id);
        }
      }
      expect(opened[0]).toBe('base.pg_lemonade_price');
      expect(opened[1]).toMatch(/^base\.pg_lemonade_(partner|rival)$/);
      expect(opened.length).toBe(2);
      expect(s.player.ext?.lemonade).toBe(3);
    }
  });
});

describe('gym milestones', () => {
  it('opens each milestone once a life, at most one a year, and none in prison', () => {
    const s = at(20);
    const opened: string[] = [];
    for (let y = 0; y < 40 && !s.dead; y++) {
      for (let v = 0; v < 2; v++) {
        doActivity(s, 'gym');
        if (s.pending) {
          opened.push(s.pending.eventId);
          expect(v).toBe(0);
          choose(s, s.pending.choices[0].id);
        }
      }
      s.player.actionsThisYear = {};
      s.player.birthYear--; // a year older without the rest of the year
    }
    expect(new Set(opened).size).toBe(opened.length);
    expect(opened).toContain('base.pg_gym_buddy');
    expect(opened).toContain('base.pg_gym_mentor');
    const jailed = at(30);
    jailed.player.jailYears = 3;
    jailed.player.ext = { gym: 30 };
    doActivity(jailed, 'gym');
    expect(jailed.pending).toBeNull();
  });

  it('prefers a milestone the family has not had yet', () => {
    const s = at(30);
    s.player.ext = { gym: 20 };
    s.dynasty.eventLives = { 'base.pg_gym_mentor': 2, 'base.pg_gym_contest': 1 };
    s.player.stats.health = 80;
    doActivity(s, 'gym');
    expect(s.pending?.eventId).toBe('base.pg_gym_buddy');
  });
});

describe('progress beats are never drawn at random', () => {
  it('has weight 0 and opens only from its activity', () => {
    for (const e of progressBeatEvents) {
      expect(e.weight).toBe(0);
      expect(findEvent(e.id)).toBeTruthy();
    }
    const s = at(9);
    for (let y = 0; y < 40 && !s.dead; y++) {
      ageUp(s);
      expect(s.pending?.eventId ?? '').not.toMatch(/^base\.pg_/);
      while (s.pending) choose(s, s.pending.choices.find((c) => !c.disabled)!.id);
    }
  });
});
