import { describe, expect, it } from 'vitest';
import { ageUp, choose, newGame, openEvent } from '../src/engine/game';
import { allJobs, findEvent } from '../src/content/registry';
import { makeCtx } from '../src/engine/context';
import { repeatPolicy } from '../src/engine/event-repeat';
import { AWARD_GAP, fameLateSchedule, famePack, TOUR_GAP } from '../src/content/fame';
import { REDISCOVERED_BONUS } from '../src/content/fame/later';
import { fameState, peekFame } from '../src/content/fame/state';
import type { GameState, Profile } from '../src/engine/types';

// Fame repair PR (2026-12-11, after the 10-pack audit): bugs fixed before any new mechanic. Doruk's decisions:
// milestones go through the schedule system (the chance is guaranteed, success is not, clashing moments are not
// lost); once_per_dynasty only for truly historic events.

const profile: Profile = { entitlements: ['pack.fame'], settings: { themeId: 'evening', adultContent: false, sound: true } };

function fresh(seed = 4242): GameState {
  const s = newGame({ firstName: 'Ada', lastName: 'Kaya', gender: 'female', countryId: 'us', city: 'Denver', seed }, profile);
  while (s.pending) choose(s, s.pending.choices.find((c) => !c.disabled)!.id);
  return s;
}

/** Makes the player `age` this year (birth year moved, nothing else touched). */
const setAge = (s: GameState, age: number) => {
  s.player.birthYear = s.year - age;
};

function musician(s: GameState, fans: number) {
  const f = fameState(s.player);
  f.path = 'music';
  f.fans = fans;
  f.lastActiveYear = s.year;
  return f;
}

describe('Fame repair: fans of an active star', () => {
  it('a year of work costs no fans; idle years still do', () => {
    const s = fresh();
    setAge(s, 30);
    const f = musician(s, 50_000);
    // the engine turns the year before the packs' yearly hook runs
    s.year++;
    famePack.onYear!(makeCtx(s));
    expect(f.fans).toBeGreaterThanOrEqual(50_000);
    // two years without work: the drift starts
    s.year += 2;
    const before = f.fans;
    famePack.onYear!(makeCtx(s));
    expect(f.fans).toBeLessThan(before);
  });
});

describe('Fame repair: milestones are scheduled', () => {
  it('offers the next tour once the fan base is big enough, then waits TOUR_GAP years', () => {
    const s = fresh();
    setAge(s, 25);
    musician(s, 9_000);
    expect(fameLateSchedule(makeCtx(s))).toBeNull();
    fameState(s.player).fans = 10_000;
    expect(fameLateSchedule(makeCtx(s))).toBe('fame.tour');
    s.player.eventLastAge['fame.tour'] = 25;
    expect(fameLateSchedule(makeCtx(s))).toBeNull();
    setAge(s, 25 + TOUR_GAP);
    expect(fameLateSchedule(makeCtx(s))).toBe('fame.tour');
  });

  it('tour and award are no longer left to the random draw', () => {
    expect(findEvent('fame.tour')!.def.scheduled).toBe(true);
    expect(findEvent('fame.award')!.def.scheduled).toBe(true);
  });

  it('a nomination needs new work and AWARD_GAP years', () => {
    const s = fresh();
    setAge(s, 30);
    const f = fameState(s.player);
    f.path = 'acting';
    f.fans = 200_000; // Fame 66
    f.roles = 3;
    expect(fameLateSchedule(makeCtx(s))).toBe('fame.award');
    s.player.eventLastAge['fame.award'] = 30;
    s.player.eventCount = { ...(s.player.eventCount ?? {}), 'fame.award': 1 };
    setAge(s, 30 + AWARD_GAP);
    expect(fameLateSchedule(makeCtx(s))).toBeNull(); // no new roles since the last nomination
    f.roles = 6;
    expect(fameLateSchedule(makeCtx(s))).toBe('fame.award');
  });

  it('a clash moves the tour to the next year instead of losing it or the other moment', () => {
    const s = fresh(77);
    setAge(s, 64);
    // shopkeeping round 2: the first job (barista) now draws its tips each year; a job with no yearly draw keeps this seed's stream
    const job = allJobs(s.enabledPacks).find((j) => j.id === 'retail') ?? allJobs(s.enabledPacks)[0];
    s.player.jobId = job.id;
    s.player.retired = false;
    musician(s, 20_000);
    ageUp(s); // 65: the retirement question keeps its year
    expect(s.pending?.eventId).toBe('base.retirement');
    while (s.pending) choose(s, s.pending.choices.find((c) => !c.disabled)!.id);
    fameState(s.player).lastActiveYear = s.year;
    ageUp(s); // 66: the tour that waited
    expect((s as GameState).pending?.eventId).toBe('fame.tour');
  });
});

describe('Fame repair: the stage name and the late flags', () => {
  function starWithGrownChild(s: GameState) {
    setAge(s, 60);
    const f = fameState(s.player);
    f.path = 'music';
    f.fans = 60_000;
    f.peakFame = 55;
    const kid = s.player.relations.find((r) => r.kind === 'child');
    return { f, kid };
  }

  it('"Give your blessing" on the late stage-name request names the heir of the stage name', () => {
    const def = findEvent('fame.late_stage_name')!.def;
    // build a grown child through the engine's own family: reuse a sibling record as a child stand-in
    const s = fresh(91);
    const { f } = starWithGrownChild(s);
    const sib = s.player.relations.find((r) => r.kind === 'sibling') ?? s.player.relations[0];
    const person = s.people[sib.personId];
    person.birthYear = s.year - 30;
    delete person.deathYear;
    s.player.relations.push({ ...sib, kind: 'child', closeness: 90 });
    expect(def.when!(makeCtx(s))).toBe(true);
    openEvent(s, def);
    choose(s, 'bless');
    expect(f.torch).toBe(person.id);
    // once blessed, the request does not come back as a second, empty blessing
    expect(def.when!(makeCtx(s))).toBe(false);
  });

  it('every fame_late_* flag has a reader', () => {
    expect(REDISCOVERED_BONUS).toBeGreaterThan(0);
    // a biography keeps a smaller star known to the heir (onInherit sets legacyOf)
    const s = fresh(5);
    setAge(s, 70);
    const f = fameState(s.player);
    f.path = 'music';
    f.fans = 25_000;
    f.peakFame = 46;
    s.player.flags.fame_late_bio = s.year;
    const prev = s.player;
    const next = structuredClone(prev);
    next.id = 'heir';
    next.ext = {};
    next.flags = {};
    famePack.onInherit!(prev, next, s);
    expect(peekFame(next)?.legacyOf).toBe(prev.firstName);
    // without the flag, the same star is not famous enough to be remembered
    delete prev.flags.fame_late_bio;
    const next2 = { ...structuredClone(prev), id: 'heir2', ext: {}, flags: {} };
    famePack.onInherit!(prev, next2, s);
    expect(peekFame(next2)?.legacyOf).toBeUndefined();
  });
});

describe('Fame repair: repeat policies', () => {
  it('no Fame event is once_per_dynasty; once moments are per character, the rest contextual', () => {
    for (const e of famePack.events) {
      const pol = repeatPolicy(e);
      expect(pol, e.id).not.toBe('once_per_dynasty');
      if (e.once) expect(pol, e.id).toBe('once_per_character');
      else expect(pol, e.id).toBe('contextual');
    }
  });
});
