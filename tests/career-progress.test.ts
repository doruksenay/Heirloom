import { describe, expect, it } from 'vitest';
import { activityUsesLeft, ageUp, choose, doActivity, lastYearMoney, newGame, openEvent } from '../src/engine/game';
import { findEvent } from '../src/content/registry';
import { applyCareerAction, careerProgressView, requestCareerPromotion } from '../src/engine/career-progress';
import { BASE_JOBS, salaryFor, titleFor } from '../src/engine/careers';
import { makeCtx, performanceOf } from '../src/engine/context';
import { newDailyGame } from '../src/engine/daily';
import type { GameState, Lang, Profile } from '../src/engine/types';
import { getCountry } from '../src/engine/world';
import { checkGame } from '../src/platform/save-guard';

type ActionId = Parameters<typeof applyCareerAction>[1];
type RouteId = Parameters<typeof requestCareerPromotion>[1];

function profile(language: Lang): Profile {
  return { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language } };
}

function adultEmployee(s: GameState, id: string): GameState {
  s.player.birthYear = s.year - 27;
  s.player.relations = [];
  s.player.education = 'university';
  s.player.money = 250_000;
  s.player.stats.health = 100;
  s.player.stats.happiness = 80;
  s.player.stats.smarts = 92;
  makeCtx(s).h.setJob(id);
  return s;
}

function employee(id: string, language: Lang = 'tr', seed = 11): GameState {
  return adultEmployee(newGame({
    firstName: 'Ada', lastName: 'Kaya', gender: 'female', countryId: 'tr', city: 'İzmir', seed,
  }, profile(language)), id);
}

function reload(s: GameState): GameState {
  const loaded = checkGame(JSON.parse(JSON.stringify(s)), { daily: !!s.daily });
  if (!loaded.ok) throw new Error(loaded.problems.join(', '));
  expect(loaded.repaired).toEqual([]);
  return loaded.game;
}

function settleEvents(s: GameState): void {
  for (let i = 0; s.pending && i < 8; i++) {
    const options = s.pending.choices.filter((choice) => !choice.disabled);
    const choice = options.find((option) => ['none', 'later', 'stay', 'skip', 'leave'].includes(option.id)) ?? options[0];
    if (!choice) throw new Error(`No enabled choice for ${s.pending.eventId}`);
    choose(s, choice.id);
  }
  expect(s.pending).toBeNull();
}

/** Checks the actual payroll before resolving the year’s story decisions. */
function workYear(s: GameState): number {
  s.player.stats.health = 100;
  const year = s.year;
  const job = BASE_JOBS.find((entry) => entry.id === s.player.jobId)!;
  const wageFactor = getCountry(s.player.countryId).wageFactor;
  const expectedSalary = salaryFor(job, s.player.jobLevel, wageFactor, s.player.jobYears);
  ageUp(s);
  expect(s.year).toBe(year + 1);
  expect(s.dead).toBeNull();
  expect(lastYearMoney(s.player)?.gross).toBe(expectedSalary);
  expect(lastYearMoney(s.player)?.pay).toBeGreaterThan(0);
  settleEvents(s);
  expect(s.player.jobId).toBe(job.id);
  return expectedSalary;
}

function route(s: GameState, id: RouteId) {
  const found = careerProgressView(s)?.routes.find((option) => option.id === id);
  if (!found) throw new Error(`No ${id} route for ${s.player.jobTitle}`);
  return found;
}

function meetRequirements(s: GameState, id: RouteId, actionIds: ActionId[]): void {
  for (let elapsed = 0; elapsed < 10; elapsed++) {
    if (!route(s, id).reason) return;
    for (const actionId of actionIds) {
      const available = careerProgressView(s)?.actions.find((action) => action.id === actionId);
      if (available && !available.reason) expect(applyCareerAction(s, actionId)).toBe(true);
    }
    if (!route(s, id).reason) return;
    workYear(s);
  }
  throw new Error(`Promotion ${id} never became available to ${s.player.jobTitle}`);
}

function earnPromotion(s: GameState, id: RouteId, actionIds: ActionId[]): void {
  meetRequirements(s, id, actionIds);
  expect(requestCareerPromotion(s, id)).toBe(true);
}

describe('career progress through work actions', () => {
  it.each(['mechanic', 'baker', 'hairdresser'])('earns the %s journeyman and master titles and their pay', (id) => {
    const s = employee(id);
    expect(s.player.jobLevel).toBe(0);
    expect(careerProgressView(s)?.currentTitle).toMatch(/çıra[ğk]/i);
    expect(requestCareerPromotion(s, 'advance')).toBe(false);
    const apprenticePay = workYear(s);

    earnPromotion(s, 'advance', ['deliver', 'mentor']);
    expect(s.player.jobLevel).toBe(1);
    expect(careerProgressView(s)?.currentTitle).toMatch(/kalfa/i);
    expect(requestCareerPromotion(s, 'advance')).toBe(false);
    const journeymanPay = workYear(s);
    expect(journeymanPay).toBeGreaterThan(apprenticePay);

    earnPromotion(s, 'advance', ['deliver', 'mentor']);
    const master = reload(s);
    expect(master.player.jobLevel).toBe(2);
    expect(careerProgressView(master)?.currentTitle).toMatch(/usta/i);
    expect(workYear(master)).toBeGreaterThan(journeymanPay);
  });

  it('cannot skip a trade rung through waiting, generic work hard or an older promotion event', () => {
    const s = employee('mechanic');
    for (let i = 0; i < 8; i++) {
      expect(s.player.jobLevel).toBe(0);
      workYear(s);
    }
    expect(s.player.jobLevel).toBe(0);
    expect(makeCtx(s).h.promote()).toBe(false);
    doActivity(s, 'work_hard');
    expect(requestCareerPromotion(s, 'advance')).toBe(false);

    const envelope = findEvent('base.job_mechanic_envelope')!.def;
    expect(openEvent(s, envelope)).toBe(true);
    choose(s, 'call');
    expect(s.player.jobLevel).toBe(0);
    expect(route(s, 'advance').reason).toBeTruthy();
  });

  it('accounts for one real career action and prevents another copy in the same calendar year after reload', () => {
    const s = employee('baker');
    const before = activityUsesLeft(s);
    expect(applyCareerAction(s, 'deliver')).toBe(true);
    expect(activityUsesLeft(s)).toBe(before - 1);

    const reopened = reload(s);
    expect(reopened.player.careerPractice).toMatchObject({ jobId: 'baker', level: 0, evidence: { deliver: 1 } });
    const afterWork = structuredClone(reopened);
    expect(applyCareerAction(reopened, 'deliver')).toBe(false);
    expect(reopened).toEqual(afterWork);
    expect(requestCareerPromotion(reopened, 'advance')).toBe(false);

    workYear(reopened);
    expect(applyCareerAction(reopened, 'deliver')).toBe(true);
    expect(activityUsesLeft(reopened)).toBe(before - 1);
    expect(requestCareerPromotion(reopened, 'advance')).toBe(false);

    makeCtx(reopened).h.setJob('mechanic');
    expect(reopened.player.careerPractice).toBeUndefined();
    expect(applyCareerAction(reopened, 'deliver')).toBe(false);
  });

  it('varies the performance from completed work without varying evidence, money or the event stream', () => {
    const gains = new Set<number>();
    for (let seed = 11; seed < 27; seed++) {
      const english = employee('baker', 'en', seed);
      const turkish = reload(employee('baker', 'tr', seed));
      const before = performanceOf(english.player);
      const balance = english.player.money;
      const rng = english.rng;
      expect(turkish.rng).toBe(rng);

      for (const s of [english, turkish]) {
        expect(applyCareerAction(s, 'deliver')).toBe(true);
        expect(s.player.careerPractice?.evidence.deliver).toBe(1);
        expect(s.player.money).toBe(balance);
        expect(s.rng).toBe(rng);
      }

      const gain = performanceOf(english.player) - before;
      expect(gain).toBeGreaterThanOrEqual(4);
      expect(gain).toBeLessThanOrEqual(8);
      expect(performanceOf(turkish.player)).toBe(performanceOf(english.player));
      gains.add(gain);
    }
    expect(gains.size).toBeGreaterThan(1);
  });

  it('splits the engineer’s promotion into architecture and people management through their actual work', () => {
    const senior = employee('engineer', 'en');
    earnPromotion(senior, 'advance', ['deliver']);
    earnPromotion(senior, 'advance', ['deliver', 'mentor']);
    expect(senior.player).toMatchObject({ jobLevel: 2, jobTitle: 'Senior Engineer' });

    const technical = reload(senior);
    meetRequirements(technical, 'architect', ['design', 'deliver']);
    expect(route(technical, 'lead').reason).toBeTruthy();
    expect(requestCareerPromotion(technical, 'lead')).toBe(false);
    expect(requestCareerPromotion(technical, 'architect')).toBe(true);
    expect(technical.player.jobLevel).toBe(3);
    expect(technical.player.jobTitle).toMatch(/architect/i);

    const principalPath = reload(technical);
    expect(careerProgressView(principalPath)?.routes.map((option) => option.id)).toEqual(['principal']);
    expect(requestCareerPromotion(principalPath, 'cto')).toBe(false);
    // economy v2: the top post must have an opening (careers.ts summit ticket); this life holds an open one
    (principalPath.player.ext as Record<string, unknown>).summit = { job: 'engineer', u: 0 };
    earnPromotion(principalPath, 'principal', ['design', 'mentor']);
    expect(principalPath.player.jobLevel).toBe(4);
    expect(principalPath.player.jobTitle).toMatch(/principal/i);
    workYear(principalPath);

    const management = reload(senior);
    meetRequirements(management, 'lead', ['leadership', 'mentor']);
    expect(route(management, 'architect').reason).toBeTruthy();
    expect(requestCareerPromotion(management, 'architect')).toBe(false);
    expect(requestCareerPromotion(management, 'lead')).toBe(true);
    expect(management.player.jobLevel).toBe(3);
    expect(management.player.jobTitle).toMatch(/lead|manager/i);

    const executivePath = reload(management);
    expect(careerProgressView(executivePath)?.routes.map((option) => option.id)).toEqual(['cto']);
    expect(requestCareerPromotion(executivePath, 'principal')).toBe(false);
    (executivePath.player.ext as Record<string, unknown>).summit = { job: 'engineer', u: 0 };
    earnPromotion(executivePath, 'cto', ['leadership', 'mentor', 'deliver']);
    expect(executivePath.player.jobLevel).toBe(4);
    expect(executivePath.player.jobTitle).toMatch(/cto|chief technology/i);
    workYear(executivePath);
  });

  it('keeps pre-existing trade careers, and leaves other careers and daily promotion on their established ladders', () => {
    const owner = employee('baker', 'en');
    const bakery = BASE_JOBS.find((entry) => entry.id === 'baker')!;
    owner.player.jobLevel = 4;
    owner.player.jobYears = 20;
    owner.player.jobTitle = titleFor(bakery, 4, owner.lang);
    const savedOwner = reload(owner);
    expect(savedOwner.player).toMatchObject({ jobId: 'baker', jobLevel: 4, jobTitle: 'Bakery Owner' });
    workYear(savedOwner);
    expect(savedOwner.player.jobLevel).toBe(4);

    const staff = employee('engineer', 'en');
    staff.player.jobLevel = 3;
    staff.player.jobTitle = 'Staff Engineer';
    const savedStaff = reload(staff);
    expect(careerProgressView(savedStaff)?.currentTitle).toBe('Staff Engineer');
    expect(careerProgressView(savedStaff)?.routes.map((option) => option.id)).toEqual(['principal', 'cto']);

    const surgeon = employee('surgeon');
    expect(careerProgressView(surgeon)).toBeUndefined();
    expect(applyCareerAction(surgeon, 'deliver')).toBe(false);
    expect(makeCtx(surgeon).h.promote()).toBe(true);
    expect(surgeon.player.jobLevel).toBe(1);

    const daily = adultEmployee(newDailyGame('2026-11-03', profile('tr')), 'mechanic');
    expect(careerProgressView(daily)).toBeUndefined();
    expect(applyCareerAction(daily, 'deliver')).toBe(false);
    expect(makeCtx(daily).h.promote()).toBe(true);
    expect(daily.player.jobLevel).toBe(1);
  });
});
