import { describe, expect, it } from 'vitest';
import { BASE_JOBS, EDUCATION_RANK, KPSS_JOBS, TR_ONLY_JOB_IDS, levelMultiplier, salaryFor } from '../src/engine/careers';
import { getCountry } from '../src/engine/world';

// Career audit (2026-12-10): requirement text that could not be met, and Türkiye pay below the minimum wage.
const job = (id: string) => BASE_JOBS.find((j) => j.id === id)!;

describe('career audit fixes', () => {
  it('asks a high school diploma for every KPSS post, since the KPSS activity needs one', () => {
    for (const id of Object.keys(KPSS_JOBS)) expect(EDUCATION_RANK[job(id).education], id).toBeGreaterThanOrEqual(EDUCATION_RANK.highschool);
    expect(job('bekci').education).toBe('highschool');
    expect(job('postal').education).toBe('highschool');
  });

  it('pays every full-time Türkiye-only job at least the 2026 net minimum wage at entry (₺28,075 a month)', () => {
    const tr = getCountry('tr');
    for (const id of TR_ONLY_JOB_IDS) {
      const j = job(id);
      if (j.partTime) continue;
      const monthlyTry = (salaryFor(j, 0, tr.wageFactor) * tr.currency.rate) / 12;
      expect(monthlyTry, id).toBeGreaterThanOrEqual(28_075);
    }
  });

  it('pays a minister more than a junior doctor earns in the same country', () => {
    const p = job('politician');
    expect(p.baseSalary * levelMultiplier(p.titles.length - 1)).toBeGreaterThan(job('doctor').baseSalary);
    expect(p.baseSalary * levelMultiplier(p.titles.length - 1)).toBeGreaterThan(job('police').baseSalary * levelMultiplier(3) * 0.9);
  });
});
