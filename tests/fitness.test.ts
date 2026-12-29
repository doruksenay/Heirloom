import { describe, expect, it } from 'vitest';
import { ageUp, choose, doActivity, newGame } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { cashStatements } from '../src/engine/cash-ledger';
import { activitiesFor, allJobs, packPanels } from '../src/content/registry';
import { hireChance } from '../src/content/base/job-board';
import { racePower } from '../src/content/base/fitness';
import { baselineKond, conditioning, fitnessYearStep, injuryRisk, memberUsd, peekFitness, sessionGain } from '../src/content/base/fitness-state';
import { wage } from '../src/content/base/util';
import type { GameState, Profile } from '../src/engine/types';

// Fitness pilot (Doruk, 2026-12-14): conditioning as a habit, a gym membership paid once a year, hard training that
// is not always best, rest, and a physical chance (the race, uniform jobs) that regular training changes.
const profile = { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language: 'en' } } as unknown as Profile;

function at(age: number, seed = 7, lang: 'en' | 'tr' = 'en', countryId = 'us'): GameState {
  const s = newGame({ firstName: 'Deniz', lastName: 'Kaya', gender: 'female', countryId, city: countryId === 'tr' ? 'İstanbul' : 'Chicago', seed }, profile);
  s.lang = lang;
  s.player.birthYear = s.year - age;
  s.player.stats.health = 70;
  s.player.money = 50_000;
  s.pending = null;
  return s;
}

/** Ages up and answers whatever opens with its first open choice, so a life moves on. */
function nextYear(s: GameState): void {
  ageUp(s);
  for (let i = 0; i < 6 && s.pending; i++) choose(s, s.pending.choices.find((c) => !c.disabled)!.id);
  s.player.money = Math.max(s.player.money, 50_000);
  s.player.jailYears = 0;
}

const physicalOdds = (s: GameState) => hireChance(makeCtx(s), allJobs(s.enabledPacks).find((j) => j.id === 'firefighter')!);

describe('fitness: two lives from the same start', () => {
  it('regular training changes conditioning, the race and a physical job, and the cost shows', () => {
    const trained = at(20);
    const idle = at(20);
    const fee = wage(makeCtx(trained), memberUsd(20));
    for (let y = 0; y < 6; y++) {
      for (const id of ['gym', 'gym', 'fit_home', 'fit_home']) {
        doActivity(trained, id);
        // a gym milestone (progress-beats.ts) may open: take the quiet answer
        if (trained.pending) choose(trained, trained.pending.choices[trained.pending.choices.length - 1].id);
      }
      nextYear(trained);
      nextYear(idle);
    }
    const a = conditioning(trained.player, trained.year);
    const b = conditioning(idle.player, idle.year);
    expect(a.value).toBeGreaterThan(b.value + 20);
    expect(a.regular).toBe(true);
    expect(b.regular).toBe(false);
    expect(racePower(makeCtx(trained))).toBeGreaterThan(racePower(makeCtx(idle)) + 20);
    expect(physicalOdds(trained)).toBeGreaterThan(physicalOdds(idle) + 0.05);
    // six memberships, one a year, and nothing for the idle life
    expect(peekFitness(trained.player)!.spent).toBe(fee * 6);
    expect(peekFitness(idle.player)).toBeUndefined();
  });
});

describe('fitness: the gym membership', () => {
  it('is paid once a year, on the first visit, and shows once on the statement', () => {
    const s = at(30);
    const fee = wage(makeCtx(s), memberUsd(30));
    const before = s.player.money;
    doActivity(s, 'gym');
    doActivity(s, 'gym');
    const statement = cashStatements(s)[0];
    const activity = statement.rows.filter((r) => r.key === 'activity');
    expect(activity).toEqual([expect.objectContaining({ amount: -fee })]);
    expect(before - s.player.money).toBe(fee);
    expect(s.player.log.filter((l) => /membership/.test(l.text)).length).toBe(1);
    nextYear(s);
    const m0 = s.player.money;
    doActivity(s, 'gym');
    expect(m0 - s.player.money).toBe(fee);
  });

  it('is free under 18 and in prison; an adult who cannot pay can still work out at home', () => {
    const teen = at(15);
    const m = teen.player.money;
    doActivity(teen, 'gym');
    expect(teen.player.money).toBe(m);
    const broke = at(30);
    broke.player.money = 10;
    doActivity(broke, 'gym');
    expect(broke.player.actionsThisYear.gym ?? 0).toBe(0);
    doActivity(broke, 'fit_home');
    expect(broke.player.actionsThisYear.fit_home).toBe(1);
    expect(broke.player.money).toBe(10);
  });
});

describe('fitness: hard training is not always best', () => {
  it('risk grows with age, load and an old injury; gains halve when overloaded or hurt', () => {
    const young = at(22);
    const old = at(58);
    expect(injuryRisk(old.player, old.year)).toBeGreaterThan(injuryRisk(young.player, young.year));
    const s = at(25);
    const fresh = sessionGain(s.player, s.year, 'hard');
    const risk0 = injuryRisk(s.player, s.year);
    doActivity(s, 'fit_home');
    doActivity(s, 'fit_home');
    doActivity(s, 'gym');
    doActivity(s, 'gym');
    expect(injuryRisk(s.player, s.year)).toBeGreaterThan(risk0);
    const f = peekFitness(s.player)!;
    f.load = 9;
    expect(conditioning(s.player, s.year).overloaded).toBe(true);
    expect(sessionGain(s.player, s.year, 'hard')).toBeLessThan(fresh * 0.6);
    f.load = 0;
    f.injury = { kind: 'strain', until: s.year + 1 };
    expect(injuryRisk(s.player, s.year)).toBeGreaterThan(risk0 + 0.2);
    expect(conditioning(s.player, s.year).readiness).toBeLessThan(conditioning(young.player, young.year).readiness);
  });

  it('the hard-session card offers physio only when injured, and rest heals a strain', () => {
    const s = at(30);
    doActivity(s, 'fit_hard');
    expect(s.pending?.eventId).toBe('base.fit_hard');
    expect(s.pending!.choices.map((c) => c.id)).toEqual(['push', 'steady', 'rest']);
    choose(s, 'steady');
    const f = peekFitness(s.player)!;
    f.injury = { kind: 'strain', until: s.year + 1 };
    s.player.actionsThisYear = {};
    doActivity(s, 'fit_hard');
    expect(s.pending!.choices.map((c) => c.id)).toEqual(['push', 'steady', 'physio', 'rest']);
    choose(s, 'rest');
    expect(conditioning(s.player, s.year).injured).toBe(false);
  });

  it('pushing hard can injure, and an injury heals with time', () => {
    let hurt: GameState | undefined;
    for (let seed = 1; seed < 80 && !hurt; seed++) {
      const s = at(56, seed);
      peekFitness(s.player);
      doActivity(s, 'fit_home');
      doActivity(s, 'fit_home');
      doActivity(s, 'fit_hard');
      choose(s, 'push');
      if (peekFitness(s.player)!.injury) hurt = s;
    }
    expect(hurt).toBeDefined();
    const until = peekFitness(hurt!.player)!.injury!.until;
    for (let y = hurt!.year; y < until; y++) nextYear(hurt!);
    expect(peekFitness(hurt!.player)!.injury).toBeUndefined();
  });
});

describe('fitness: the yearly step', () => {
  it('keeps a regular habit and wears down an idle one, faster with age, without the rng', () => {
    const s = at(45);
    for (const id of ['gym', 'gym']) doActivity(s, id);
    const kept = conditioning(s.player, s.year).value;
    const rng = s.rng;
    fitnessYearStep(s.player, s.year + 1);
    expect(s.rng).toBe(rng);
    expect(conditioning(s.player, s.year + 1).value).toBe(kept);
    expect(peekFitness(s.player)!.streak).toBe(1);
    fitnessYearStep(s.player, s.year + 2);
    expect(conditioning(s.player, s.year + 2).value).toBe(kept - 5);
    expect(peekFitness(s.player)!.streak).toBe(0);
  });
});

describe('fitness: older saves and both languages', () => {
  it('a save without the field reads a baseline from health and age, and the card shows it', () => {
    const s = at(40);
    delete (s.player.ext as Record<string, unknown> | undefined)?.fitness;
    expect(conditioning(s.player, s.year).value).toBe(baselineKond(s.player, 40));
    const restored = JSON.parse(JSON.stringify(s)) as GameState;
    doActivity(restored, 'fit_home');
    expect(peekFitness(restored.player)!.kond).toBeGreaterThan(baselineKond(s.player, 40));
    for (const lang of ['en', 'tr'] as const) {
      restored.lang = lang;
      const card = packPanels(restored).find((p) => p.group === 'Mind & Body');
      expect(card).toBeDefined();
      expect(JSON.stringify(card)).not.toMatch(/undefined|NaN/);
    }
  });

  it('every fitness card and race reads cleanly in Turkish and English', () => {
    for (const lang of ['en', 'tr'] as const) {
      for (const pace of ['even', 'fast', 'easy']) {
        const s = at(28, 3, lang, lang === 'tr' ? 'tr' : 'us');
        doActivity(s, 'fit_race');
        expect(s.pending?.eventId).toBe('base.fit_race');
        expect(s.pending!.body).not.toMatch(/undefined|NaN/);
        choose(s, pace);
        const line = s.player.log[s.player.log.length - 1].text;
        expect(line).not.toMatch(/undefined|NaN/);
        expect(line).toMatch(lang === 'tr' ? /Belirleyen/ : /What decided it/);
      }
    }
  });

  it('a fit runner reaches the podium where an unfit one does not, and the prize is booked once', () => {
    const fit = at(26, 11);
    const unfit = at(26, 11);
    doActivity(fit, 'fit_home'); // creates the record
    doActivity(unfit, 'fit_home');
    peekFitness(fit.player)!.kond = 92;
    peekFitness(unfit.player)!.kond = 30;
    for (const s of [fit, unfit]) {
      doActivity(s, 'fit_race');
      choose(s, 'even');
    }
    expect(fit.player.flags.fit_podium).toBeDefined();
    expect(unfit.player.flags.fit_podium).toBeUndefined();
    expect(peekFitness(fit.player)!.won).toBe(wage(makeCtx(fit), 400));
    const rows = cashStatements(fit)[0].rows.filter((r) => r.key === 'activity');
    expect(rows.reduce((a, r) => a + r.amount, 0)).toBe(wage(makeCtx(fit), 400) - wage(makeCtx(fit), 30));
  });
});

describe('fitness: serious illness (playtest round 5, #12)', () => {
  const act = (s: GameState, id: string) => activitiesFor(s.enabledPacks).find((a) => a.id === id)!;
  const ill = (id: string, level: number): GameState => {
    const s = at(60, 7, 'tr', 'tr');
    s.player.ext = { ...s.player.ext, health: { conds: [{ id, level, since: s.year }] } };
    return s;
  };

  it('pneumonia at level 2 closes the hard session and the race, and says why', () => {
    const s = ill('pneumonia', 2);
    for (const id of ['fit_hard', 'fit_race']) {
      const a = act(s, id);
      expect(a.available?.(makeCtx(s)), id).toBe(false);
      expect(a.lockReason?.(makeCtx(s)), id).toBe('Zatürre: önce iyileşmen gerekir');
      doActivity(s, id);
      expect(s.pending, id).toBeNull();
    }
    doActivity(s, 'fit_home');
    expect(act(s, 'fit_rest').available!(makeCtx(s))).toBe(true); // resting is what an ill body needs
  });

  it('a mild illness and a chronic condition close nothing', () => {
    for (const [id, level] of [['pneumonia', 1], ['hypertension', 3]] as const) {
      const s = ill(id, level);
      expect(act(s, 'fit_hard').available?.(makeCtx(s)) ?? true, id).toBe(true);
      expect(act(s, 'fit_race').available?.(makeCtx(s)) ?? true, id).toBe(true);
    }
  });
});
