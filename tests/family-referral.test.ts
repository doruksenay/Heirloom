import { describe, expect, it } from 'vitest';
import { ageUp, choose, doActivity, lastYearMoney, newGame } from '../src/engine/game';
import { jobGaps } from '../src/content/base/util';
import { trState } from '../src/content/culture-tr/common';
import { BASE_JOBS, MAJOR_INFO, salaryFor, titleFor } from '../src/engine/careers';
import { makeCtx } from '../src/engine/context';
import { actOnFamilyReferral, familyReferralView, markFamilyReferralSeen, tickFamilyReferral } from '../src/engine/family-referral';
import type { GameState, Person, Profile, RelationKind, TradeJobId } from '../src/engine/types';
import { getCountry } from '../src/engine/world';
import { checkGame } from '../src/platform/save-guard';

function addLawyerSibling(s: GameState, closeness = 85): Person {
  const { h } = makeCtx(s);
  const sibling = h.newPerson({ age: 34, gender: 'female' });
  sibling.stats.health = 100;
  sibling.education = 'university';
  sibling.major = 'law';
  sibling.jobId = 'lawyer';
  h.addRelation(sibling, 'sibling', closeness);
  return sibling;
}

function unemployedAdult(turkey = false, seed = 11): GameState {
  const profile: Profile = {
    entitlements: turkey ? ['pack.culture_tr'] : [],
    settings: { themeId: 'evening', adultContent: false, sound: false, language: turkey ? 'tr' : 'en' },
  };
  const s = newGame({
    firstName: 'Ada', lastName: 'Kaya', gender: 'female', countryId: turkey ? 'tr' : 'us', city: turkey ? 'Ankara' : 'Denver', seed,
  }, profile);
  s.player.birthYear = s.year - 29;
  s.player.relations = [];
  s.player.education = 'highschool';
  s.player.money = 200_000;
  s.player.stats.health = 100;
  s.player.stats.smarts = 90;
  // the fixture rebuilds the life after newGame: take the portrait salt after the setup, as before Character System
  // V2 kept the faces (and so fixed the salt) inside newGame; the referral key and ranged effects hash it
  delete s.portraitSalt;
  return s;
}

function beforeOffer(turkey = false, seed = 11): { s: GameState; sibling: Person } {
  const s = unemployedAdult(turkey, seed);
  return { s, sibling: addLawyerSibling(s) };
}

function settleEvents(s: GameState): void {
  for (let i = 0; s.pending && i < 8; i++) {
    const choice = s.pending.choices.find((option) => !option.disabled && option.id === 'none')
      ?? s.pending.choices.find((option) => !option.disabled);
    if (!choice) throw new Error(`No enabled choice for ${s.pending.eventId}`);
    choose(s, choice.id);
  }
  expect(s.pending).toBeNull();
}

function advanceYear(s: GameState): void {
  const year = s.year;
  s.player.stats.health = 100;
  ageUp(s);
  expect(s.year).toBe(year + 1);
  expect(s.dead).toBeNull();
}

function advanceToOffer(s: GameState): void {
  for (let i = 0; i < 3 && !s.player.familyReferral; i++) {
    advanceYear(s);
    settleEvents(s);
  }
}

function offered(turkey = false): { s: GameState; sibling: Person } {
  const { s, sibling } = beforeOffer(turkey);
  advanceToOffer(s);
  expect(familyReferralView(s)).toMatchObject({ sponsorId: sibling.id, stage: 'offered' });
  return { s, sibling };
}

function offerDueAtThirty(): { s: GameState; sibling: Person } {
  for (let seed = 11; seed < 26; seed++) {
    const fixture = beforeOffer(false, seed);
    (fixture.s.player.ext ??= {}).engine = { deferred: 'base.job_board' };
    const nextYear = structuredClone(fixture.s);
    ageUp(nextYear);
    if (familyReferralView(nextYear)?.stage === 'offered') return fixture;
  }
  throw new Error('No fixture found with a referral due at 30');
}

function reload(s: GameState): GameState {
  const loaded = checkGame(JSON.parse(JSON.stringify(s)));
  if (!loaded.ok) throw new Error(loaded.problems.join(', '));
  expect(loaded.repaired).toEqual([]);
  return loaded.game;
}

function recordYks(s: GameState, score: number): void {
  const exam = trState(s.player);
  exam.yks = score;
  exam.yksYear = s.year;
}

const LAWYER = BASE_JOBS.find((job) => job.id === 'lawyer')!;

describe('a lawyer sibling’s referral', () => {
  it('arrives at age 30 without replacing the open year’s event or changing its draws', () => {
    const { s, sibling } = offerDueAtThirty();
    const ordinary = reload(s);
    ordinary.people[sibling.id].jobId = 'teacher';
    const before = structuredClone(ordinary);
    tickFamilyReferral(ordinary);
    expect(ordinary).toEqual(before);

    advanceYear(s);
    advanceYear(ordinary);
    expect(s.year - s.player.birthYear).toBe(30);
    expect(familyReferralView(s)).toMatchObject({ sponsorId: sibling.id, stage: 'offered' });
    expect(ordinary.player.familyReferral).toBeUndefined();
    expect(s.pending?.eventId).toBe('base.job_board');
    expect(s.pending).toEqual(ordinary.pending);
    expect(s.rng).toBe(ordinary.rng);
    expect(s.player.money).toBe(ordinary.player.money);

    const event = structuredClone(s.pending);
    expect(familyReferralView(s)?.prompt).toBeUndefined();
    expect(familyReferralView(s)?.actions.find((action) => action.id === 'study')?.reason).toBeTruthy();
    markFamilyReferralSeen(s);
    expect(actOnFamilyReferral(s, 'study')).toBe(false);
    expect(s.pending).toEqual(event);
    expect(s.player.school).toBeNull();
    expect(s.player.jobId).toBeNull();
    settleEvents(s);
    expect(familyReferralView(s)?.prompt).toBe('offer');
  });

  it('varies the year between lives and keeps it deterministic across languages and reloads', () => {
    const birthdays = new Set<number>();
    for (let seed = 11; seed < 20; seed++) {
      const { s: english } = beforeOffer(false, seed);
      const turkish = reload(english);
      turkish.lang = 'tr';

      for (let i = 0; i < 3 && !english.player.familyReferral; i++) {
        advanceYear(english);
        advanceYear(turkish);
        expect(turkish.player.familyReferral).toEqual(english.player.familyReferral);
        expect(turkish.pending?.eventId).toBe(english.pending?.eventId);
        expect(turkish.rng).toBe(english.rng);
        settleEvents(english);
        settleEvents(turkish);
      }
      expect(familyReferralView(english)?.stage).toBe('offered');
      birthdays.add(english.year - english.player.birthYear);
    }
    expect(birthdays.size).toBeGreaterThan(1);
  });

  it('gives a real paid office job and credits the same sibling after reload', () => {
    const { s: started, sibling } = offered();
    expect(familyReferralView(started)?.prompt).toBe('offer');
    markFamilyReferralSeen(started);
    const s = reload(started);
    expect(familyReferralView(s)).toMatchObject({ sponsorId: sibling.id, stage: 'offered' });
    expect(familyReferralView(s)?.prompt).toBeUndefined();

    expect(actOnFamilyReferral(s, 'office')).toBe(true);
    expect(s.player.jobId).toBe('secretary');
    expect(s.player.jobLevel).toBe(0);
    expect(familyReferralView(reload(s))).toMatchObject({ sponsorId: sibling.id, stage: 'office' });
    expect(s.player.log[s.player.log.length - 1].text).toContain(sibling.firstName);
    expect(actOnFamilyReferral(s, 'office')).toBe(false);

    const officeJob = BASE_JOBS.find((job) => job.id === 'secretary')!;
    const expectedPay = salaryFor(officeJob, 0, getCountry(s.player.countryId).wageFactor);
    advanceYear(s);
    expect(s.player.jobYears).toBe(1);
    expect(s.player.lastSalary).toBe(expectedPay);
    expect(lastYearMoney(s.player)?.pay).toBeGreaterThan(0);
  });

  it.each([false, true])('requires an actual four-year law degree before hiring (Türkiye: %s)', (turkey) => {
    const { s, sibling } = offered(turkey);
    expect(jobGaps(makeCtx(s), LAWYER)).toContain('education');
    expect(actOnFamilyReferral(s, 'join')).toBe(false);

    if (turkey) recordYks(s, MAJOR_INFO.law.minScore);
    expect(actOnFamilyReferral(s, 'study')).toBe(true);
    if (turkey) {
      expect(s.pending).toMatchObject({ eventId: 'tr.tercih', vars: { score: MAJOR_INFO.law.minScore } });
      expect(s.player.school).toBeNull();
      expect(s.pending?.choices.find((choice) => choice.id === 'm_law')?.disabled).toBe(false);
      choose(s, 'm_law');
    }
    expect(s.player).toMatchObject({ education: 'highschool', school: 'university', schoolYears: 0, major: 'law', jobId: null });
    expect(familyReferralView(s)).toMatchObject({ sponsorId: sibling.id, stage: 'studying' });

    for (let year = 1; year <= 4; year++) {
      expect(actOnFamilyReferral(s, 'join')).toBe(false);
      advanceYear(s);
      if (year < 4) expect(s.player).toMatchObject({ education: 'highschool', school: 'university', schoolYears: year, jobId: null });
      settleEvents(s);
    }
    expect(familyReferralView(s)?.prompt).toBe('qualified');
    markFamilyReferralSeen(s);
    const graduate = reload(s);
    expect(graduate.player).toMatchObject({ education: 'university', school: null, major: 'law', jobId: null });
    expect(jobGaps(makeCtx(graduate), LAWYER)).toEqual([]);
    expect(familyReferralView(graduate)?.prompt).toBeUndefined();

    const withoutSponsor = reload(s);
    withoutSponsor.people[sibling.id].deathYear = withoutSponsor.year;
    expect(familyReferralView(withoutSponsor)).toBeUndefined();
    expect(actOnFamilyReferral(withoutSponsor, 'join')).toBe(false);
    expect(withoutSponsor.player).toMatchObject({ education: 'university', school: null, major: 'law', jobId: null });

    expect(actOnFamilyReferral(graduate, 'join')).toBe(true);
    expect(graduate.player).toMatchObject({ jobId: 'lawyer', jobLevel: 0 });
    expect(familyReferralView(graduate)).toMatchObject({ sponsorId: sibling.id, stage: 'lawyer' });
    expect(graduate.player.log[graduate.player.log.length - 1].text).toContain(sibling.firstName);
    expect(actOnFamilyReferral(graduate, 'join')).toBe(false);
  });

  it('leaves the law program closed when the Turkish exam score is too low', () => {
    const { s } = offered(true);
    recordYks(s, 220);

    expect(actOnFamilyReferral(s, 'study')).toBe(true);
    expect(s.pending?.eventId).toBe('tr.tercih');
    expect(s.pending?.choices.map((choice) => choice.id)).not.toContain('m_law');
    expect(s.pending?.choices.map((choice) => choice.id)).not.toContain('v_law');
    choose(s, 'work');
    expect(s.player).toMatchObject({ school: null, education: 'highschool', jobId: null });
    expect(actOnFamilyReferral(s, 'join')).toBe(false);
    expect(actOnFamilyReferral(s, 'office')).toBe(true);
    expect(s.player.jobId).toBe('secretary');
  });

  it('recognizes a law placement chosen through the regular Turkish admissions activity', () => {
    const { s, sibling } = offered(true);
    recordYks(s, MAJOR_INFO.law.minScore);
    doActivity(s, 'university');
    const reopened = reload(s);
    expect(reopened.pending?.eventId).toBe('tr.tercih');

    choose(reopened, 'm_law');
    expect(reopened.player).toMatchObject({ education: 'highschool', school: 'university', major: 'law', jobId: null });
    expect(familyReferralView(reopened)).toMatchObject({ sponsorId: sibling.id, stage: 'studying' });
    expect(actOnFamilyReferral(reopened, 'join')).toBe(false);
  });

  it('keeps the referral while a law student is working and waits for the graduate to leave that job', () => {
    const { s, sibling } = offered();
    expect(actOnFamilyReferral(s, 'study')).toBe(true);
    makeCtx(s).h.setJob('barista');
    for (let i = 0; i < 4; i++) {
      advanceYear(s);
      settleEvents(s);
      expect(familyReferralView(s)).toMatchObject({ sponsorId: sibling.id, stage: 'studying' });
    }

    expect(s.player).toMatchObject({ education: 'university', major: 'law', jobId: 'barista' });
    expect(familyReferralView(s)?.actions.find((action) => action.id === 'join')?.reason).toBeTruthy();
    expect(actOnFamilyReferral(s, 'join')).toBe(false);
    expect(s.player.jobId).toBe('barista');

    doActivity(s, 'quit');
    expect(familyReferralView(s)?.prompt).toBe('qualified');
    expect(actOnFamilyReferral(s, 'join')).toBe(true);
    expect(s.player.jobId).toBe('lawyer');
  });

  it('remembers a decline through annual ticks and a save round trip', () => {
    const { s } = offered();
    expect(actOnFamilyReferral(s, 'decline')).toBe(true);
    expect(actOnFamilyReferral(s, 'decline')).toBe(false);

    const reopened = reload(s);
    for (let i = 0; i < 3; i++) {
      advanceYear(reopened);
      settleEvents(reopened);
      expect(familyReferralView(reopened)).toBeUndefined();
      expect(actOnFamilyReferral(reopened, 'office')).toBe(false);
    }
    expect(reopened.player.jobId).toBeNull();
  });

  it.each(['died', 'changed careers'] as const)('keeps a saved offer tied to its original sibling after that sibling %s', (change) => {
    const { s, sibling } = offered();
    const otherSibling = addLawyerSibling(s);
    const reopened = reload(s);
    expect(familyReferralView(reopened)?.sponsorId).toBe(sibling.id);
    const original = reopened.people[sibling.id];
    if (change === 'died') original.deathYear = reopened.year;
    else original.jobId = 'teacher';

    expect(actOnFamilyReferral(reopened, 'office')).toBe(false);
    expect(actOnFamilyReferral(reopened, 'join')).toBe(false);
    advanceYear(reopened);
    settleEvents(reopened);
    expect(familyReferralView(reopened)?.sponsorId).not.toBe(otherSibling.id);
    expect(reopened.player.jobId).toBeNull();
  });

  it('respects a job the player got before or after receiving the offer', () => {
    const { s: working } = offerDueAtThirty();
    makeCtx(working).h.setJob('barista');
    advanceYear(working);
    expect(familyReferralView(working)).toBeUndefined();
    expect(working.player.jobId).toBe('barista');

    const { s } = offered();
    makeCtx(s).h.setJob('barista');
    expect(actOnFamilyReferral(s, 'office')).toBe(false);
    expect(actOnFamilyReferral(s, 'study')).toBe(false);
    expect(s.player.jobId).toBe('barista');
    expect(s.player.school).toBeNull();
  });
});

function addTradesperson(s: GameState, jobId: TradeJobId, kind: RelationKind, age = 34): Person {
  const { h } = makeCtx(s);
  const worker = h.newPerson({ age });
  worker.stats.health = 100;
  worker.education = 'highschool';
  worker.jobId = jobId;
  h.addRelation(worker, kind, 85);
  return worker;
}

describe('a family trade referral', () => {
  it.each([
    { jobId: 'mechanic', kind: 'mother', age: 53, turkey: true, playerAge: 29, level: 0 },
    { jobId: 'baker', kind: 'sibling', age: 34, turkey: false, playerAge: 29, level: 0 },
    { jobId: 'hairdresser', kind: 'spouse', age: 34, turkey: true, playerAge: 29, level: 0 },
    { jobId: 'mechanic', kind: 'spouse', age: 54, turkey: false, playerAge: 50, level: 1 },
  ] as const)('offers paid work as a $jobId through a $kind from age $playerAge', ({ jobId, kind, age, turkey, playerAge, level }) => {
    const original = unemployedAdult(turkey);
    original.player.birthYear = original.year - playerAge;
    const worker = addTradesperson(original, jobId, kind, age);
    const job = BASE_JOBS.find((entry) => entry.id === jobId)!;
    const entryTitle = titleFor(job, level, original.lang);
    advanceToOffer(original);

    expect(familyReferralView(original)).toMatchObject({
      sponsorId: worker.id, stage: 'offered', prompt: 'offer', tradeJobId: jobId, jobTitle: entryTitle,
    });
    markFamilyReferralSeen(original);
    const s = reload(original);
    const restored = familyReferralView(s);
    expect(restored).toMatchObject({ sponsorId: worker.id, stage: 'offered', tradeJobId: jobId });
    expect(restored?.prompt).toBeUndefined();
    expect(restored?.actions.map((action) => action.id)).toEqual(['apprentice', 'decline']);
    expect(jobGaps(makeCtx(s), job)).toEqual([]);

    expect(actOnFamilyReferral(s, 'apprentice')).toBe(true);
    expect(s.player).toMatchObject({ jobId, jobTitle: entryTitle, jobLevel: level, school: null });
    expect(s.player.log[s.player.log.length - 1].text).toContain(worker.firstName);
    expect(actOnFamilyReferral(s, 'apprentice')).toBe(false);

    const employed = reload(s);
    expect(familyReferralView(employed)).toMatchObject({ sponsorId: worker.id, stage: 'apprentice', tradeJobId: jobId });
    advanceYear(employed);
    const expectedSalary = salaryFor(job, level, getCountry(s.player.countryId).wageFactor);
    expect(employed.player).toMatchObject({ jobId, jobYears: 1, lastSalary: expectedSalary });
    expect(lastYearMoney(employed.player)).toMatchObject({ gross: expectedSalary });
    expect(lastYearMoney(employed.player)?.pay).toBeGreaterThan(0);
  });

  it('uses the existing training requirements for the mechanic job', () => {
    const s = unemployedAdult(true);
    const worker = addTradesperson(s, 'mechanic', 'sibling');
    s.player.education = 'none';
    advanceToOffer(s);

    const mechanic = BASE_JOBS.find((entry) => entry.id === 'mechanic')!;
    expect(jobGaps(makeCtx(s), mechanic)).toContain('education');
    const view = familyReferralView(s);
    expect(view).toMatchObject({ sponsorId: worker.id, stage: 'offered', tradeJobId: 'mechanic' });
    expect(view?.prompt).toBeUndefined();
    expect(view?.actions.find((action) => action.id === 'apprentice')?.reason).toBeTruthy();
    expect(actOnFamilyReferral(s, 'apprentice')).toBe(false);
    expect(s.player.jobId).toBeNull();

    s.player.education = 'primary';
    expect(jobGaps(makeCtx(s), mechanic)).toEqual([]);
    expect(actOnFamilyReferral(s, 'apprentice')).toBe(true);
    expect(s.player.jobId).toBe('mechanic');
  });

  it.each(['changed trade', 'died', 'retired'] as const)('withdraws a saved apprenticeship when the sponsor has %s', (change) => {
    const s = unemployedAdult();
    const worker = addTradesperson(s, 'mechanic', 'sibling');
    advanceToOffer(s);
    const reopened = reload(s);
    expect(familyReferralView(reopened)).toMatchObject({ sponsorId: worker.id, tradeJobId: 'mechanic' });

    const sponsor = reopened.people[worker.id];
    if (change === 'changed trade') sponsor.jobId = 'baker';
    if (change === 'died') sponsor.deathYear = reopened.year;
    if (change === 'retired') sponsor.birthYear = reopened.year - 66;
    expect(familyReferralView(reopened)).toBeUndefined();
    expect(actOnFamilyReferral(reopened, 'apprentice')).toBe(false);
    expect(reopened.player.jobId).toBeNull();

    advanceYear(reopened);
    expect(familyReferralView(reopened)).toBeUndefined();
  });

  it('keeps the existing lawyer offer in a family that also has an artisan', () => {
    const { s, sibling } = beforeOffer();
    addTradesperson(s, 'baker', 'spouse');
    advanceToOffer(s);

    const reopened = reload(s);
    const offer = familyReferralView(reopened);
    expect(offer).toMatchObject({ sponsorId: sibling.id, stage: 'offered' });
    expect(offer?.tradeJobId).toBeUndefined();
    expect(offer?.actions.map((action) => action.id)).toEqual(['office', 'study', 'decline']);
    expect(actOnFamilyReferral(reopened, 'apprentice')).toBe(false);
    expect(actOnFamilyReferral(reopened, 'office')).toBe(true);
    expect(reopened.player.jobId).toBe('secretary');
  });
});
