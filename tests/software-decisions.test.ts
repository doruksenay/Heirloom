import { describe, expect, it } from 'vitest';
import { ageUp, canRewind, choose, maxPerLife, newGame, openEvent, rewind } from '../src/engine/game';
import { eventsFor, findEvent } from '../src/content/registry';
import { applyCareerAction } from '../src/engine/career-progress';
import { makeCtx, performanceOf } from '../src/engine/context';
import { newDailyGame } from '../src/engine/daily';
import type { GameState, Lang, Profile } from '../src/engine/types';
import { checkGame } from '../src/platform/save-guard';

const DATA = 'base.job_engineer_customer_data';
const RELEASE = 'base.job_engineer_release';
const PRIVACY_REVIEW = 'base.job_engineer_privacy_review';
const DECISIONS = [
  { id: DATA, choices: ['raw', 'clarify', 'decline'], risky: 'raw', flag: 'work_data_raw' },
  { id: RELEASE, choices: ['ship', 'pilot', 'delay'], risky: 'ship', flag: 'work_release_ship' },
] as const;

function profile(language: Lang): Profile {
  return { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language } };
}

function prepareEmployee(s: GameState): GameState {
  s.player.birthYear = s.year - 27;
  s.player.relations = [];
  s.player.education = 'university';
  s.player.stats.health = 100;
  makeCtx(s).h.setJob('engineer');
  s.player.jobYears = 1;
  return s;
}

function engineer(seed = 11, language: Lang = 'en', countryId = 'tr'): GameState {
  return prepareEmployee(newGame({
    firstName: 'Ada', lastName: 'Kaya', gender: 'female', countryId,
    city: countryId === 'tr' ? 'İzmir' : 'Denver', seed,
  }, profile(language)));
}

function event(id: string) {
  const def = findEvent(id)?.def;
  if (!def) throw new Error(`Missing registered event ${id}`);
  return def;
}

function eligible(s: GameState, id: string): boolean {
  return event(id).when?.(makeCtx(s)) ?? false;
}

function reload(s: GameState): GameState {
  const loaded = checkGame(JSON.parse(JSON.stringify(s)));
  if (!loaded.ok) throw new Error(loaded.problems.join(', '));
  expect(loaded.repaired).toEqual([]);
  return loaded.game;
}

describe('software engineer decisions', () => {
  it.each(DECISIONS)('gates $id to working engineers with at least a year on the job', ({ id }) => {
    const s = engineer();
    expect(eventsFor(s.enabledPacks)).toContain(event(id));
    expect(maxPerLife(event(id))).toBe(1);
    expect(eligible(s, id)).toBe(true);
    expect(eligible(engineer(11, 'en', 'us'), id)).toBe(true);

    s.player.jobYears = 0;
    expect(eligible(s, id)).toBe(false);
    s.player.jobYears = 1;
    s.player.jailYears = 1;
    expect(eligible(s, id)).toBe(false);
    s.player.jailYears = 0;
    s.player.retired = true;
    expect(eligible(s, id)).toBe(false);
    s.player.retired = false;
    makeCtx(s).h.setJob('civil_engineer');
    s.player.jobYears = 10;
    expect(eligible(s, id)).toBe(false);

    const daily = prepareEmployee(newDailyGame('2026-11-03', profile('en')));
    expect(eligible(daily, id)).toBe(false);
  });

  it.each(['en', 'tr'] as const)('uses Turkish privacy law in Türkiye in %s', (language) => {
    const local = engineer(11, language);
    const abroad = engineer(11, language, 'us');
    expect(openEvent(local, event(DATA))).toBe(true);
    expect(openEvent(abroad, event(DATA))).toBe(true);
    expect(local.pending?.body).toContain('KVKK');
    expect(abroad.pending?.body).not.toContain('KVKK');
  });

  it.each(DECISIONS)('persists both seeded outcomes for $risky and cannot resolve twice', ({ id, risky, flag, choices }) => {
    const gains = new Set<number>();
    const losses = new Set<number>();
    for (let seed = 1; seed <= 32; seed++) {
      const s = engineer(seed);
      const performance = performanceOf(s.player);
      const balance = s.player.money;
      expect(openEvent(s, event(id))).toBe(true);
      expect(s.pending?.choices.map(({ id: choiceId }) => choiceId)).toEqual(choices);
      expect(performanceOf(s.player)).toBe(performance);
      expect(s.player.money).toBe(balance);
      expect(s.player.flags[flag]).toBeUndefined();

      const saved = reload(s);
      const previousLogSize = saved.player.log.length;
      choose(saved, risky);
      const change = performanceOf(saved.player) - performance;
      if (change > 0) {
        expect(change).toBeGreaterThanOrEqual(4);
        expect(change).toBeLessThanOrEqual(8);
        gains.add(change);
      } else {
        expect(change).toBeGreaterThanOrEqual(-7);
        expect(change).toBeLessThanOrEqual(-3);
        losses.add(change);
      }
      expect(saved.player.flags[flag]).toBe(saved.year);
      if (id === DATA) expect(saved.player.flags.work_data_complaint).toBe(change < 0 ? saved.year : undefined);
      expect(saved.player.log.length).toBeGreaterThan(previousLogSize);
      expect(saved.pending).toBeNull();

      const resolved = reload(saved);
      const after = structuredClone(resolved);
      choose(resolved, risky);
      expect(resolved).toEqual(after);
      expect(resolved.player.flags[flag]).toBe(saved.year);
      expect(performanceOf(resolved.player)).toBe(performanceOf(saved.player));
    }
    expect(gains.size).toBeGreaterThan(1);
    expect(losses.size).toBeGreaterThan(1);
  });

  it('rewinds a pending choice without consuming the next performance roll', () => {
    const s = engineer();
    makeCtx(s).h.stat('smarts', 2);
    expect(typeof s.player.ext?.vary).toBe('number');
    s.dynasty.heirlooms.push({ uid: 'test-clock', defId: 'clock', name: 'The Clock', sinceYear: s.year,
      generations: 1, story: [], holders: [s.player.firstName] });
    const control = reload(s);
    expect(openEvent(s, event(DATA))).toBe(true);
    expect(canRewind(s)).toBe(true);
    rewind(s);

    expect(s.pending).toBeNull();
    expect(s.player.rewinds).toBe(1);
    expect(s.player.flags.work_data_raw).toBeUndefined();
    expect(performanceOf(s.player)).toBe(performanceOf(control.player));
    expect(s.rng).toBe(control.rng);
    expect(s.player.ext?.vary).toBe(control.player.ext?.vary);

    const reopened = reload(s);
    expect(applyCareerAction(control, 'deliver')).toBe(true);
    expect(applyCareerAction(reopened, 'deliver')).toBe(true);
    expect(performanceOf(reopened.player)).toBe(performanceOf(control.player));
    expect(reopened.player.ext?.vary).toBe(control.player.ext?.vary);
  });

  it('credits a successful pilot toward a real career promotion after reload', () => {
    const outcomes = new Set<number>();
    for (let seed = 1; seed <= 24 && outcomes.size < 2; seed++) {
      const s = engineer(seed);
      const performance = performanceOf(s.player);
      openEvent(s, event(RELEASE));
      choose(s, 'pilot');
      const saved = reload(s);
      const direction = Math.sign(performanceOf(saved.player) - performance);
      expect(direction).not.toBe(0);
      expect(saved.player.careerPractice?.evidence.deliver ?? 0).toBe(direction > 0 ? 1 : 0);
      outcomes.add(direction);
    }
    expect([...outcomes].sort()).toEqual([-1, 1]);
  });

  it.each(DECISIONS)('offers $id through a normal year and keeps the choice deterministic across languages', ({ id, choices, risky, flag }) => {
    let before: GameState | undefined;
    for (let seed = 1; seed <= 256; seed++) {
      const s = engineer(seed);
      const nextYear = structuredClone(s);
      ageUp(nextYear);
      if (nextYear.pending?.eventId !== id) continue;
      before = s;
      break;
    }
    if (!before) throw new Error(`${id} did not appear through Age up`);

    const english = before;
    const turkish = reload(before);
    turkish.lang = 'tr';
    ageUp(english);
    ageUp(turkish);
    expect(turkish.pending?.title).not.toBe(english.pending?.title);
    expect(turkish.rng).toBe(english.rng);
    for (const s of [english, turkish]) {
      expect(s.pending).toMatchObject({ eventId: id, category: 'work' });
      expect(s.pending?.choices.map(({ id: choiceId, disabled }) => [choiceId, disabled]))
        .toEqual(choices.map((choiceId) => [choiceId, false]));
      expect(s.pending?.choices.every(({ label }) => label.trim().length > 0)).toBe(true);
      const other = id === DATA ? RELEASE : DATA;
      expect(eligible(s, other)).toBe(false);
      choose(s, risky);
      expect(s.pending?.eventId).not.toBe(other);
      expect(s.player.flags[flag]).toBe(s.year);
    }

    expect(turkish.rng).toBe(english.rng);
    expect(turkish.player.money).toBe(english.player.money);
    expect(performanceOf(turkish.player)).toBe(performanceOf(english.player));
    expect(turkish.player.eventCount?.[id]).toBe(1);
    expect(english.player.eventCount?.[id]).toBe(1);
  });

  it('follows an unresolved complaint to the next year and closes it once without affecting a new profession', () => {
    let complained: GameState | undefined;
    for (let seed = 1; seed <= 24; seed++) {
      const s = engineer(seed);
      openEvent(s, event(DATA));
      choose(s, 'raw');
      if (s.player.flags.work_data_complaint === s.year) {
        complained = s;
        break;
      }
    }
    if (!complained) throw new Error('No customer complaint after sharing the raw list');
    expect(complained.pending).toBeNull();
    expect(eligible(complained, PRIVACY_REVIEW)).toBe(false);

    const s = reload(complained);
    makeCtx(s).h.setJob('civil_engineer');
    ageUp(s);
    expect(s.year).toBe(complained.year + 1);
    expect(s.pending).toMatchObject({ eventId: PRIVACY_REVIEW, category: 'work' });
    expect(s.pending?.choices.map(({ id }) => id)).toEqual(['take_responsibility', 'manager_reply']);

    for (const option of ['take_responsibility', 'manager_reply']) {
      const reopened = reload(s);
      const previousPerformance = performanceOf(reopened.player);
      choose(reopened, option);
      expect(reopened.player.flags.work_data_review_closed).toBe(s.year);
      expect(reopened.player.flags[`work_data_review_${option}`]).toBe(s.year);
      expect(performanceOf(reopened.player)).toBe(previousPerformance);
      const closed = reload(reopened);
      closed.year++;
      expect(eligible(closed, PRIVACY_REVIEW)).toBe(false);
      expect(closed.player.eventCount?.[PRIVACY_REVIEW]).toBe(1);
    }
  });

  it('varies the penalty within its range when a privacy review censures a current engineer', () => {
    const penalties = new Set<number>();
    for (let seed = 1; seed <= 24; seed++) {
      const s = engineer(seed);
      s.player.flags.work_data_complaint = s.year - 1;
      const before = performanceOf(s.player);
      expect(eligible(s, PRIVACY_REVIEW)).toBe(true);
      openEvent(s, event(PRIVACY_REVIEW));
      choose(s, 'manager_reply');
      if (s.player.flags.work_data_review_censure === undefined) continue;
      const penalty = before - performanceOf(s.player);
      expect(penalty).toBeGreaterThanOrEqual(7);
      expect(penalty).toBeLessThanOrEqual(17);
      penalties.add(penalty);
    }
    expect(penalties.size).toBeGreaterThan(1);
  });
});
