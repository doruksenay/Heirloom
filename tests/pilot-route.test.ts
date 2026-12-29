// Doruk, 2026-12-14: a flight attendant or an air traffic controller never becomes a pilot later in life.
// Becoming a pilot is its own road (degree, smarts, health, age limit) through the job board.
import { describe, expect, it } from 'vitest';
import { ageUp, newGame, openEvent, refreshPacks } from '../src/engine/game';
import { findEvent } from '../src/content/registry';
import { makeCtx } from '../src/engine/context';
import { jobBridgeEvents } from '../src/content/base/job-bridges';
import { hireChance } from '../src/content/base/job-board';
import { BASE_JOBS, sameTrack } from '../src/engine/careers';
import { checkGame } from '../src/platform/save-guard';
import type { GameState, Profile } from '../src/engine/types';

const profile: Profile = { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language: 'en' } };
const game = (seed = 3): GameState =>
  newGame({ firstName: 'Ada', lastName: 'Yılmaz', gender: 'female', countryId: 'tr', city: 'İstanbul', seed }, profile);

/** A 30-year-old graduate in `jobId`, fit and sharp enough for the cockpit, with no record. */
function inJob(jobId: string | null, level = 0, years = 4): GameState {
  const s = game();
  s.player.birthYear = s.year - 30;
  s.player.school = null;
  s.player.education = 'university';
  s.player.major = 'engineering';
  s.player.jobId = jobId;
  s.player.jobLevel = level;
  s.player.jobYears = years;
  s.player.stats.health = 90;
  s.player.stats.smarts = 90;
  s.player.criminalRecord = 0;
  return s;
}

const pilot = BASE_JOBS.find((j) => j.id === 'pilot')!;
const headhunter = findEvent('base.headhunter')!.def;

describe('the cockpit is its own road', () => {
  it('has no bridge event into the pilot job', () => {
    expect(findEvent('base.job_bridge_cabin_crew_pilot')).toBeUndefined();
    for (const e of jobBridgeEvents) expect(e.id.endsWith('_pilot'), e.id).toBe(false);
    // no other bridge moves a cabin crew member or a controller into the cockpit either
    for (const from of ['cabin_crew', 'atc']) {
      const s = inJob(from, 2, 8);
      for (const e of jobBridgeEvents) {
        if (!e.when?.(makeCtx(s))) continue;
        e.choices!.find((ch) => ch.id === 'take')!.resolve(makeCtx(s));
        expect(s.player.jobId, `${e.id} from ${from}`).not.toBe('pilot');
        s.player.jobId = from;
      }
    }
  });

  it('is not the same line of work as the cabin or the tower', () => {
    expect(sameTrack('cabin_crew', 'pilot')).toBe(false);
    expect(sameTrack('atc', 'pilot')).toBe(false);
    expect(sameTrack('cabin_crew', 'atc')).toBe(true);
  });

  it('never has a headhunter offer a controller the cockpit, or a pilot the tower', () => {
    // a controller's only same-field, same-track upgrade used to be the pilot job
    expect(headhunter.when?.(makeCtx(inJob('atc')))).toBe(false);
    expect(headhunter.when?.(makeCtx(inJob('pilot')))).toBe(false);
  });

  it('counts cabin or tower years as ordinary work experience on a pilot application, not flying experience', () => {
    const odds = (last: string) => {
      const s = inJob(null);
      (s.player.ext ??= {}) as Record<string, unknown>;
      (s.player.ext as Record<string, unknown>).lastJob = { id: last, level: 2 };
      return hireChance(makeCtx(s), pilot);
    };
    expect(odds('cabin_crew')).toBeCloseTo(odds('waiter'), 6);
    expect(odds('atc')).toBeCloseTo(odds('waiter'), 6);
    // a former pilot still has flying experience
    expect(odds('pilot')).toBeGreaterThan(odds('waiter'));
  });

  it('still lets a graduate apply for the cockpit through the job board', () => {
    const s = inJob(null);
    expect(hireChance(makeCtx(s), pilot)).toBeGreaterThan(0);
  });
});

describe('old saves', () => {
  const reload = (g: GameState): GameState => {
    const c = checkGame(JSON.parse(JSON.stringify(g)));
    if (!c.ok) throw new Error(c.problems.join(', '));
    refreshPacks(c.game, profile); // the load path heals a pending question the game no longer knows
    return c.game;
  };

  it('keep a pilot who once came from the cabin', () => {
    const s = inJob('pilot', 1, 3);
    (s.player.ext ??= {}) as Record<string, unknown>;
    (s.player.ext as Record<string, unknown>).lastJob = { id: 'cabin_crew', level: 2 };
    const back = reload(s);
    expect(back.player.jobId).toBe('pilot');
    expect(back.player.jobLevel).toBe(1);
    const year = back.year;
    ageUp(back);
    expect(back.year).toBe(year + 1);
    expect(back.player.jobId).toBe('pilot');
  });

  it('drop the removed cabin-to-cockpit question and play on', () => {
    const s = inJob('cabin_crew', 2, 8);
    // any open question, renamed to the removed bridge, stands in for a save made before this change
    expect(openEvent(s, findEvent('hl.diagnosis')!.def)).toBe(true);
    s.pending!.eventId = 'base.job_bridge_cabin_crew_pilot';
    s.pending!.choices = [
      { id: 'take', label: 'Apply for the cadet scheme', disabled: false },
      { id: 'stay', label: 'Stay in the cabin', disabled: false },
    ];
    const back = reload(s);
    expect(back.pending).toBeNull();
    expect(back.player.jobId).toBe('cabin_crew');
    const year = back.year;
    ageUp(back);
    expect(back.year).toBe(year + 1);
    expect(back.player.jobId).not.toBe('pilot');
  });
});
