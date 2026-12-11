import { describe, expect, it } from 'vitest';
import { allJobs } from '../src/content/registry';
import { makeCtx } from '../src/engine/context';
import { newDailyGame } from '../src/engine/daily';
import { ageUp, choose, continueAsChild, newGame, passTorch } from '../src/engine/game';
import { interact, INTERACTIONS_PER_PERSON, usesWith } from '../src/engine/interactions';
import { canHelpNpcPlan, helpNpcPlan } from '../src/engine/npc-plans';
import type { GameState, Lang, Person, Profile, RelationKind } from '../src/engine/types';
import { checkGame } from '../src/platform/save-guard';

function profile(language: Lang = 'en'): Profile {
  return { entitlements: [], settings: { themeId: 'evening', language, adultContent: false, sound: false } };
}

function prepareAdult(s: GameState, age: number): GameState {
  s.player.birthYear = s.year - age;
  s.player.education = 'highschool';
  s.player.school = null;
  s.player.relations = [];
  s.player.money = 100_000;
  return s;
}

function adult(language: Lang = 'en', age = 33, seed = 11): GameState {
  return prepareAdult(newGame(
    { firstName: 'Ada', lastName: 'Kaya', gender: 'female', countryId: 'tr', city: 'İzmir', seed },
    profile(language),
  ), age);
}

function addPerson(s: GameState, kind: RelationKind, age = 26): Person {
  const { h } = makeCtx(s);
  const person = h.newPerson({ age });
  person.stats.health = 100;
  person.stats.smarts = 60;
  h.addRelation(person, kind, 75);
  return person;
}

function advanceYear(s: GameState): void {
  s.player.stats.health = 100;
  const year = s.year;
  ageUp(s);
  expect(s.year).toBe(year + 1);
  for (let i = 0; s.pending && i < 8; i++) {
    const choice = s.pending.choices.find((option) => !option.disabled);
    if (!choice) throw new Error(`No enabled choice for ${s.pending.eventId}`);
    choose(s, choice.id);
  }
  expect(s.pending).toBeNull();
  expect(s.dead).toBeNull();
}

function waitForPlan(s: GameState, person: Person): NonNullable<Person['npcPlan']> {
  for (let i = 0; !person.npcPlan && i < 3; i++) advanceYear(s);
  if (!person.npcPlan) throw new Error(`No plan for ${person.firstName}`);
  return person.npcPlan;
}

function reload(s: GameState): GameState {
  const loaded = checkGame(JSON.parse(JSON.stringify(s)));
  if (!loaded.ok) throw new Error(loaded.problems.join(', '));
  expect(loaded.repaired).toEqual([]);
  return loaded.game;
}

describe('living relatives and friends', () => {
  it.each([
    { kind: 'sibling', startingJob: 'barista', outcome: 'promoted', level: 1 },
    { kind: 'friend', startingJob: null, outcome: 'hired', level: 0 },
  ] as const)('finishes a $kind’s training through age up alone', ({ kind, startingJob, outcome, level }) => {
    const s = adult();
    const person = addPerson(s, kind, 22);
    person.education = 'highschool';
    person.jobId = startingJob;
    const smartsBefore = person.stats.smarts;
    const started = { ...waitForPlan(s, person) };
    expect(started).toMatchObject({ startedYear: s.year, progress: 0 });

    advanceYear(s);
    expect(person.npcPlan?.progress).toBeGreaterThan(started.progress);
    for (let i = 1; i < started.required; i++) advanceYear(s);

    expect(person.npcPlan).toMatchObject({
      completedYear: s.year,
      progress: started.required,
      outcome,
      jobId: person.jobId,
      level,
    });
    expect(person.jobId).toBeTruthy();
    if (startingJob) expect(person.jobId).toBe(startingJob);
    expect(allJobs(s.enabledPacks).some((job) => job.id === person.jobId)).toBe(true);
    expect(person.stats.smarts).toBeGreaterThan(smartsBefore);
    const completed = { ...person.npcPlan };
    const smartsAfter = person.stats.smarts;

    advanceYear(s);
    expect(person.npcPlan).toEqual(completed);
    expect(person.stats.smarts).toBe(smartsAfter);
    expect(canHelpNpcPlan(s, person.id)).toBe(false);
  });

  it('applies help once and counts it against the person’s annual interaction limit', () => {
    const s = adult();
    const friend = addPerson(s, 'friend');
    friend.stats.smarts = 35;
    const progress = waitForPlan(s, friend).progress;

    for (let i = 0; i < INTERACTIONS_PER_PERSON; i++) expect(interact(s, friend.id, 'time')).toBeTruthy();
    expect(canHelpNpcPlan(s, friend.id)).toBe(false);
    expect(helpNpcPlan(s, friend.id)).toBe(false);
    expect(friend.npcPlan?.progress).toBe(progress);

    advanceYear(s);
    expect(usesWith(s, friend.id)).toBe(0);
    const nextProgress = friend.npcPlan!.progress;
    expect(canHelpNpcPlan(s, friend.id)).toBe(true);
    expect(helpNpcPlan(s, friend.id)).toBe(true);
    expect(friend.npcPlan).toMatchObject({ helped: true, progress: nextProgress + 1 });
    expect(usesWith(s, friend.id)).toBe(1);
    expect(canHelpNpcPlan(s, friend.id)).toBe(false);
    expect(helpNpcPlan(s, friend.id)).toBe(false);
    expect(friend.npcPlan?.progress).toBe(nextProgress + 1);
    expect(usesWith(s, friend.id)).toBe(1);

    advanceYear(s);
    expect(usesWith(s, friend.id)).toBe(0);
    expect(friend.npcPlan?.completedYear).toBeUndefined();
    expect(canHelpNpcPlan(s, friend.id)).toBe(false);
    expect(helpNpcPlan(s, friend.id)).toBe(false);
  });

  it('keeps at most four plans active even with many eligible people', () => {
    const s = adult();
    const friends = Array.from({ length: 10 }, () => addPerson(s, 'friend'));
    let maxActive = 0;
    for (let i = 0; i < 7; i++) {
      advanceYear(s);
      const active = friends.filter(({ npcPlan }) => npcPlan && npcPlan.completedYear === undefined);
      maxActive = Math.max(maxActive, active.length);
      expect(active.length).toBeLessThanOrEqual(4);
    }
    expect(maxActive).toBe(4);
  });

  it('skips dead people, exes, and missing relation targets', () => {
    const s = adult();
    const deceased = addPerson(s, 'friend');
    const ex = addPerson(s, 'ex');
    const missing = addPerson(s, 'friend');
    deceased.deathYear = s.year;
    delete s.people[missing.id];
    const friend = addPerson(s, 'friend');

    for (let i = 0; i < 3; i++) advanceYear(s);
    expect(friend.npcPlan).toBeDefined();
    for (const person of [deceased, ex, missing]) {
      expect(person.npcPlan).toBeUndefined();
      person.npcPlan = { startedYear: s.year, progress: 0, required: 3 };
      expect(canHelpNpcPlan(s, person.id)).toBe(false);
      expect(helpNpcPlan(s, person.id)).toBe(false);
      expect(usesWith(s, person.id)).toBe(0);
    }

    advanceYear(s);
    for (const person of [deceased, ex, missing]) expect(person.npcPlan?.progress ?? 0).toBe(0);
  });

  it('leaves plans and help out of daily challenges', () => {
    const s = prepareAdult(newDailyGame('2026-11-03', profile()), 33);
    const friend = addPerson(s, 'friend');
    for (let i = 0; i < 4; i++) advanceYear(s);
    expect(friend.npcPlan).toBeUndefined();

    const ordinary = adult();
    const otherFriend = addPerson(ordinary, 'friend');
    friend.npcPlan = { ...waitForPlan(ordinary, otherFriend), startedYear: s.year };
    expect(canHelpNpcPlan(s, friend.id)).toBe(false);
    expect(helpNpcPlan(s, friend.id)).toBe(false);
    const before = { ...friend.npcPlan };
    advanceYear(s);
    expect(friend.npcPlan).toEqual(before);
  });

  it('continues old saves and gives the same training outcomes in Turkish and English across reloads', () => {
    const en = adult();
    const initialFriend = addPerson(en, 'friend');
    const tr = reload(en);
    tr.lang = 'tr';
    const id = initialFriend.id;
    expect(tr.people[id].npcPlan).toBeUndefined();

    waitForPlan(en, en.people[id]);
    waitForPlan(tr, tr.people[id]);
    expect(tr.people[id].npcPlan).toEqual(en.people[id].npcPlan);
    for (const s of [en, tr]) expect(helpNpcPlan(s, id)).toBe(true);
    const reopened = reload(tr);
    expect(reopened.people[id].npcPlan).toEqual(en.people[id].npcPlan);
    expect(canHelpNpcPlan(reopened, id)).toBe(false);

    for (let i = 0; i < 4; i++) {
      advanceYear(en);
      advanceYear(reopened);
      const actual = reopened.people[id];
      const expected = en.people[id];
      expect(actual.npcPlan).toEqual(expected.npcPlan);
      expect(actual.jobId).toBe(expected.jobId);
      expect(actual.stats.smarts).toBe(expected.stats.smarts);
      expect(reopened.rng).toBe(en.rng);
    }
    expect(reopened.people[id].npcPlan?.completedYear).toBeDefined();
  });

  it('varies the skill earned on completion without consuming the player’s random streams', () => {
    const gains = new Set<number>();
    for (let seed = 11; seed < 27; seed++) {
      const s = adult('en', 33, seed);
      const friend = addPerson(s, 'friend');
      friend.npcPlan = { startedYear: s.year - 2, progress: 2, required: 3 };
      const saved = reload(s);
      saved.lang = 'tr';
      const smarts = friend.stats.smarts;
      const rng = s.rng;
      const variationCounter = s.player.ext?.vary;

      for (const replay of [s, saved]) {
        expect(helpNpcPlan(replay, friend.id)).toBe(true);
        expect(replay.people[friend.id].npcPlan).toMatchObject({ completedYear: s.year, progress: 3, helped: true });
        expect(replay.rng).toBe(rng);
        expect(replay.player.ext?.vary).toBe(variationCounter);
      }
      expect(saved.people[friend.id].stats.smarts).toBe(friend.stats.smarts);
      const gain = friend.stats.smarts - smarts;
      expect(gain).toBeGreaterThanOrEqual(2);
      expect(gain).toBeLessThanOrEqual(4);
      gains.add(gain);

      const completed = reload(s);
      expect(helpNpcPlan(completed, friend.id)).toBe(false);
      expect(completed.people[friend.id].stats.smarts).toBe(friend.stats.smarts);
    }
    expect(gains.size).toBeGreaterThan(1);
  });

  it('continues a sibling’s training after handover and ends the selected heir’s unfinished plan', () => {
    const s = adult('en', 65);
    const heir = addPerson(s, 'child', 38);
    const otherChild = addPerson(s, 'child', 32);
    waitForPlan(s, heir);
    const plan = { ...waitForPlan(s, otherChild) };
    expect(heir.npcPlan?.completedYear).toBeUndefined();

    expect(passTorch(s, heir.id)).toBe(true);
    continueAsChild(s, heir.id);
    expect(s.player.id).toBe(heir.id);
    expect(s.player.npcPlan).toBeUndefined();
    expect(s.people[heir.id].npcPlan).toBeUndefined();
    expect(s.player.relations).toContainEqual(expect.objectContaining({ personId: otherChild.id, kind: 'sibling' }));
    expect(s.people[otherChild.id].npcPlan).toEqual(plan);

    advanceYear(s);
    expect(s.people[otherChild.id].npcPlan?.progress).toBeGreaterThan(plan.progress);
  });

  it('starts the heir at the career level earned through training', () => {
    const s = adult('en', 65);
    const heir = addPerson(s, 'child', 28);
    heir.education = 'highschool';
    heir.jobId = 'barista';
    const started = waitForPlan(s, heir);
    for (let i = 0; i < started.required; i++) advanceYear(s);
    expect(heir.npcPlan).toMatchObject({ outcome: 'promoted', jobId: 'barista', level: 2 });

    expect(passTorch(s, heir.id)).toBe(true);
    continueAsChild(s, heir.id);
    expect(s.player.id).toBe(heir.id);
    expect(s.player.jobId).toBe('barista');
    expect(s.player.jobLevel).toBe(2);
    expect(s.player.npcPlan).toEqual(heir.npcPlan);
  });
});
