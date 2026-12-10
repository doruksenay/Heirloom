import { describe, expect, it } from 'vitest';
import { ageUp, choose, continueAsChild, finishLife, heirOptions, newGame, openEvent } from '../src/engine/game';
import { findEvent } from '../src/content/registry';
import { makeCtx } from '../src/engine/context';
import {
  CONTEXTUAL_FLOOR,
  DYNASTY_REPEAT_FACTOR,
  NOVELTY_BOOST,
  SAME_LIFE_FACTOR,
  livesWith,
  rememberEvent,
  repeatBlocked,
  repeatFactor,
  repeatPolicy,
} from '../src/engine/event-repeat';
import { rotateIndex, rotateWith } from '../src/content/base/lines';
import { ANNIVERSARY, IGNORED_GREW, NOT_HOME_YET, PROMOTED, RELATIVE_DIED, REMEDY_NOTHING, STAY_PUT } from '../src/content/base/repeat-lines';
import type { EventDef } from '../src/content/types';
import type { GameState, Profile } from '../src/engine/types';

const free: Profile = { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true } };
const game = (seed = 7) => newGame({ firstName: 'Ada', lastName: 'Deniz', gender: 'female', countryId: 'tr', city: 'İzmir', seed }, free);
const ev = (id: string, extra: Partial<EventDef> = {}): EventDef => ({ id, category: 'random', text: '', ...extra });

/** Pretends that `n` earlier lives were played, without playing them. */
const pastLives = (s: GameState, n: number) => {
  for (let i = 0; i < n; i++) s.dynasty.lives.push({ ...(s.dynasty.lives[0] ?? {}) } as GameState['dynasty']['lives'][number]);
};

describe('repeat policy (round 4, dynasty repetition)', () => {
  it('derives a policy for every kind of event', () => {
    expect(repeatPolicy(ev('base.anniversary'))).toBe('repeatable');
    expect(repeatPolicy(ev('base.grief_parent_adult'))).toBe('contextual');
    expect(repeatPolicy(ev('hl.diagnosis'))).toBe('contextual');
    expect(repeatPolicy(ev('base.something', { once: true }))).toBe('once_per_generation');
    expect(repeatPolicy(ev('base.sb_year', { cooldown: 1 }))).toBe('repeatable');
    expect(repeatPolicy(ev('base.something'))).toBe('cooldown');
    expect(repeatPolicy(ev('base.something', { repeat: 'once_per_dynasty' }))).toBe('once_per_dynasty');
    // the real hl.diagnosis is contextual: an illness is never pushed aside because a grandparent had one too
    expect(repeatPolicy(findEvent('hl.diagnosis')!.def)).toBe('contextual');
  });

  it('weighs the family history by policy', () => {
    const s = game();
    const story = ev('base.test_story');
    // first generation: no boost, nothing seen
    expect(repeatFactor(s, s.player, story)).toBe(1);
    pastLives(s, 1);
    // second generation, never seen by the family: new material first
    expect(repeatFactor(s, s.player, story)).toBe(NOVELTY_BOOST);
    // the last life had it: almost no weight for two generations
    s.dynasty.eventMemory = { [story.id]: 0 };
    s.dynasty.eventLives = { [story.id]: 1 };
    expect(repeatFactor(s, s.player, story)).toBe(DYNASTY_REPEAT_FACTOR);
    pastLives(s, 2); // now four lives back: it comes back slowly, the more lives had it the slower
    expect(repeatFactor(s, s.player, story)).toBeCloseTo(1 / 3);
    s.dynasty.eventLives[story.id] = 3;
    expect(repeatFactor(s, s.player, story)).toBeCloseTo(1 / 7);
    // a ritual and a milestone keep their weight; a contextual event loses a little and never below the floor
    expect(repeatFactor(s, s.player, ev('base.anniversary'))).toBe(1);
    expect(repeatFactor(s, s.player, ev('base.x', { repeat: 'once_per_character' }))).toBe(1);
    s.dynasty.eventLives['base.grief_x'] = 40;
    expect(repeatFactor(s, s.player, ev('base.grief_x'))).toBe(CONTEXTUAL_FLOOR);
  });

  it('makes a second time in the same life rare', () => {
    const s = game();
    const story = ev('base.test_story');
    pastLives(s, 1);
    rememberEvent(s, story);
    s.player.eventCount = { [story.id]: 1 };
    expect(repeatFactor(s, s.player, story)).toBe(SAME_LIFE_FACTOR);
  });

  it('blocks a once-per-dynasty story after any generation had it, except in a Daily Challenge', () => {
    const s = game();
    const tale = ev('base.test_tale', { repeat: 'once_per_dynasty' });
    expect(repeatBlocked(s, tale)).toBe(false);
    rememberEvent(s, tale);
    expect(repeatBlocked(s, tale)).toBe(false); // this life: once/maxPerLife already keep it to one
    pastLives(s, 1);
    expect(repeatBlocked(s, tale)).toBe(true);
  });

  it('counts each life once in the history, and reads an older save that only had the last life', () => {
    const s = game();
    const story = ev('base.test_story');
    rememberEvent(s, story);
    rememberEvent(s, story);
    expect(s.dynasty.eventLives?.[story.id]).toBe(1);
    expect(livesWith(s, story.id)).toBe(0); // the current life is not an earlier one
    pastLives(s, 1);
    rememberEvent(s, story);
    expect(s.dynasty.eventLives?.[story.id]).toBe(2);
    expect(livesWith(s, story.id)).toBe(1);
    // older save: eventMemory only
    const old = game();
    pastLives(old, 3);
    old.dynasty.eventMemory = { 'base.old': 1 };
    delete old.dynasty.eventLives;
    expect(livesWith(old, 'base.old')).toBe(1);
    rememberEvent(old, ev('base.old'));
    expect(old.dynasty.eventLives?.['base.old']).toBe(2);
    // scheduled beats are not history
    rememberEvent(old, ev('base.sched', { scheduled: true }));
    expect(old.dynasty.eventLives?.['base.sched']).toBeUndefined();
  });

  // a function boundary keeps TS from narrowing s.pending to null after the first drain
  const drain = (g: GameState) => {
    while (g.pending) choose(g, g.pending.choices.find((c) => !c.disabled)!.id);
  };

  it('keeps the history through a save and through an heir', () => {
    const s = game(11);
    const def = findEvent('base.anniversary')!.def;
    openEvent(s, findEvent('hl.diagnosis')!.def);
    drain(s);
    void def;
    const saved = JSON.parse(JSON.stringify(s)) as GameState;
    expect(saved.dynasty.eventLives?.['hl.diagnosis']).toBe(1);
    // play on to a death and continue as an heir: the family's history goes with the family
    let guard = 0;
    while (!s.dead && guard++ < 140) {
      ageUp(s);
      drain(s);
    }
    if (!s.dead) finishLife(s);
    const heir = heirOptions(s)[0];
    if (heir) {
      const before = { ...s.dynasty.eventLives };
      continueAsChild(s, heir.person.id);
      expect(s.dynasty.eventLives).toEqual(before);
    }
  });

  it('draws fewer old story events in the next generations (seeded families)', () => {
    let draws = 0;
    let old = 0;
    for (let seed = 300; seed < 306; seed++) {
      const s = game(seed);
      const seen = new Set<string>();
      for (let gen = 0; gen < 3 && s; gen++) {
        const mine = new Set<string>();
        let guard = 0;
        while (!s.dead && guard++ < 140) {
          const before = { ...(s.player.eventCount ?? {}) };
          ageUp(s);
          while (s.pending) choose(s, s.pending.choices.find((c) => !c.disabled)!.id);
          for (const [id, n] of Object.entries(s.player.eventCount ?? {})) {
            const def = findEvent(id)?.def;
            if (n === (before[id] ?? 0) || !def || def.scheduled || repeatPolicy(def) !== 'cooldown') continue;
            if (gen > 0) {
              draws++;
              if (seen.has(id)) old++;
            }
            mine.add(id);
          }
        }
        for (const id of mine) seen.add(id);
        const heir = s.dead ? heirOptions(s)[0] : undefined;
        if (!heir) break;
        continueAsChild(s, heir.person.id);
      }
    }
    expect(draws).toBeGreaterThan(50);
    // the bound leaves room for seeds (dynasty-repeat-sim: 3% of draws old in generations 2–3, 6% by the fifth)
    expect(old / draws).toBeLessThan(0.1);
  });
});

describe('rotating lines (no RNG call)', () => {
  it('reads every variant before the first one comes back, and leaves the RNG alone', () => {
    const s = game();
    const c = makeCtx(s);
    const rng = s.rng;
    const got = Array.from({ length: 8 }, () => rotateIndex(c, 'k', 8, 3));
    expect(s.rng).toBe(rng);
    expect(new Set(got).size).toBe(8);
    expect(got[0]).toBe(3);
    // the ninth is the one the family has gone longest without
    expect(rotateIndex(c, 'k', 8, 3)).toBe(got[0]);
  });

  it('has well-formed pairs for every new line', () => {
    const lists: string[][] = [
      ANNIVERSARY.flatMap((f) => [...f({ N: 'Ece', y: 1 }), ...f({ N: 'Ece', y: 25 })]),
      RELATIVE_DIED.flatMap((f) => [...f({ L: 'Annen', l: 'annen', label: 'mother', N: 'Ayla', a: 81, He: 'She' })]),
      PROMOTED.flatMap((f) => [...f({ T: 'Kıdemli Mühendis', p: 12 })]),
      [...STAY_PUT, ...NOT_HOME_YET, ...IGNORED_GREW].flatMap((f) => [...f()]),
      REMEDY_NOTHING.flatMap((f) => [...f({ C: ['Asthma', 'Astım'] })]),
    ];
    for (const l of lists.flat()) {
      expect(l).not.toMatch(/undefined|NaN|\{|\}|1 years/);
      expect(l.trim()).toBe(l);
    }
    const s = game();
    s.lang = 'tr';
    const line = rotateWith(makeCtx(s), 'x', RELATIVE_DIED, { L: 'Annen', l: 'annen', label: 'mother', N: 'Ayla', a: 81, He: 'She' });
    expect(line).toContain('Ayla');
  });
});
