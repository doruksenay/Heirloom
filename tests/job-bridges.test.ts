import { describe, expect, it } from 'vitest';
import { newGame } from '../src/engine/game';
import { findEvent } from '../src/content/registry';
import { makeCtx } from '../src/engine/context';
import { jobBridgeEvents } from '../src/content/base/job-bridges';
import { careerEvents } from '../src/content/base/events-careers';
import type { GameState, Lang, Profile } from '../src/engine/types';

const profile = (language: Lang): Profile => ({ entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language } });

function fresh(countryId = 'tr', lang: Lang = 'en'): GameState {
  return newGame({ firstName: 'Ada', lastName: 'Yılmaz', gender: 'female', countryId, city: countryId === 'tr' ? 'Zonguldak' : 'Boston', seed: 1 }, profile(lang));
}

/** The player at an age in a job, with a degree, good health and no record. */
function withJob(s: GameState, age: number, jobId: string, level = 0, years = 0): GameState {
  s.player.birthYear = s.year - age;
  s.player.school = null;
  s.player.education = 'university';
  s.player.jobId = jobId;
  s.player.jobLevel = level;
  s.player.jobYears = years;
  s.player.stats.health = 90;
  s.player.stats.smarts = 90;
  s.player.criminalRecord = 0;
  return s;
}

const ev = (id: string) => {
  const e = jobBridgeEvents.find((x) => x.id === id);
  if (!e) throw new Error(id);
  return e;
};

function take(s: GameState, id: string): string {
  const c = makeCtx(s);
  const e = ev(id);
  expect(e.when?.(c), id).toBe(true);
  return e.choices!.find((ch) => ch.id === 'take')!.resolve(c);
}

describe('job bridges', () => {
  it('are wired into the base pack, capped once a life and titled briefly', () => {
    expect(jobBridgeEvents.length).toBeGreaterThanOrEqual(24);
    for (const e of jobBridgeEvents) {
      expect(e.id.startsWith('base.job_bridge_'), e.id).toBe(true);
      expect(e.maxPerLife).toBe(1);
      expect(e.weight).toBe(14);
      expect(findEvent(e.id)?.def, e.id).toBe(e);
      expect(careerEvents).toContain(e);
      expect(e.choices!.some((ch) => ch.id === 'take')).toBe(true);
      for (const lang of ['en', 'tr'] as Lang[]) {
        const c = makeCtx(fresh('tr', lang));
        const title = typeof e.title === 'function' ? e.title(c) : String(e.title);
        expect(title.length, `${e.id} ${lang}`).toBeLessThanOrEqual(90);
      }
    }
  });

  it('moves a head waiter into the kitchen', () => {
    const s = withJob(fresh(), 28, 'waiter', 2, 4);
    const line = take(s, 'base.job_bridge_waiter_chef');
    expect(s.player.jobId).toBe('chef');
    expect(line).toContain('Line Cook');
  });

  it('puts a lawyer on the bench', () => {
    const s = withJob(fresh(), 32, 'lawyer', 1, 5);
    s.player.major = 'law';
    const line = take(s, 'base.job_bridge_lawyer_judge');
    expect(s.player.jobId).toBe('judge');
    expect(line).toContain('Candidate Judge');
  });

  it('hires a soldier one rung up as a guard, a muhtar onto the council and an imam as muhtar', () => {
    const s1 = withJob(fresh(), 30, 'soldier', 1, 6);
    take(s1, 'base.job_bridge_soldier_security');
    expect(s1.player.jobId).toBe('security');
    expect(s1.player.jobLevel).toBe(1);

    const s2 = withJob(fresh(), 45, 'muhtar', 2, 8);
    take(s2, 'base.job_bridge_muhtar_politician');
    expect(s2.player.jobId).toBe('politician');
    expect(s2.player.jobLevel).toBe(1);

    const s3 = withJob(fresh(), 40, 'imam', 1, 10);
    s3.player.gender = 'male';
    const st = (s3.player.ext ??= {}) as Record<string, unknown>;
    st.culture_tr = { ...((st.culture_tr as object) ?? {}), asker: 'done' };
    take(s3, 'base.job_bridge_imam_muhtar');
    expect(s3.player.jobId).toBe('muhtar');
    expect(s3.player.jobLevel).toBe(1);
  });

  it('opens a nursery and a book deal with the money they cost or pay', () => {
    const s = withJob(fresh(), 38, 'teacher', 2, 10);
    s.player.money = 100000;
    take(s, 'base.job_bridge_teacher_preschool');
    expect(s.player.jobId).toBe('preschool');
    expect(s.player.money).toBeLessThan(100000);

    const s2 = withJob(fresh('us'), 35, 'journalist', 1, 6);
    const before = s2.player.money;
    take(s2, 'base.job_bridge_journalist_writer');
    expect(s2.player.jobId).toBe('writer');
    expect(s2.player.jobLevel).toBe(2);
    expect(s2.player.money).toBeGreaterThan(before);
  });

  it('does not offer the bench to a lawyer over the age limit or with a record', () => {
    const old = withJob(fresh(), 50, 'lawyer', 2, 20);
    expect(ev('base.job_bridge_lawyer_judge').when?.(makeCtx(old))).toBe(false);
    const rec = withJob(fresh(), 32, 'lawyer', 1, 5);
    rec.player.criminalRecord = 1;
    expect(ev('base.job_bridge_lawyer_judge').when?.(makeCtx(rec))).toBe(false);
    const fresher = withJob(fresh(), 27, 'lawyer', 0, 1);
    expect(ev('base.job_bridge_lawyer_judge').when?.(makeCtx(fresher))).toBe(false);
  });

  it('keeps Türkiye-only bridges in Türkiye and every bridge off without a job', () => {
    const s = withJob(fresh('us'), 45, 'muhtar', 2, 8);
    expect(ev('base.job_bridge_muhtar_politician').when?.(makeCtx(s))).toBe(false);
    const none = withJob(fresh(), 30, 'waiter', 2, 4);
    none.player.jobId = null;
    for (const e of jobBridgeEvents) expect(e.when?.(makeCtx(none)), e.id).toBe(false);
  });
});
