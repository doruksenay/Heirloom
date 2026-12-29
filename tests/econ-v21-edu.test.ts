/**
 * Economy V2.1, task 7 (education and career access). Rules:
 * - the YKS counts the school diploma (OBP: grades, 0.6 points per grade point around 75);
 * - a retake year (mezuna kalma) has its own study activity, worth up to +30 on top of the old +25;
 * - "Go to university" no longer re-sits the YKS in the very year of a retake;
 * - the YKS, the tercih and the job board name the scores a degree job needs;
 * - over paired seeds a diligent pupil reaches medicine far more often than a neglectful one.
 */
import { describe, expect, it } from 'vitest';
import { ageUp, choose, doActivity, newGame, openEvent } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { cultureTrPack } from '../src/content/culture-tr';
import { OBP_MID, OBP_WEIGHT, RETAKE_BONUS, RETAKE_PREP_MAX, RETAKE_PREP_STEP, obpPoints, yksScore, yksStakes } from '../src/content/culture-tr/milestones';
import { findActivity } from '../src/content/registry';
import { jobListing } from '../src/content/base/job-board';
import { BASE_JOBS, VAKIF_REACH } from '../src/engine/careers';
import { playEdu } from '../scripts/econ-v2/edu-paths';
import type { GameState, Lang, Profile } from '../src/engine/types';

const profile = (language: Lang): Profile => ({ entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language } });
const ageOf = (s: GameState) => s.year - s.player.birthYear;
const grow = (age: number, lang: Lang = 'tr', countryId = 'tr', seed = 4) => {
  const s = newGame({ firstName: 'Ada', lastName: 'Kaya', gender: 'female', countryId, city: countryId === 'tr' ? 'İstanbul' : 'Austin', seed }, profile(lang));
  while (ageOf(s) < age && !s.dead) {
    ageUp(s);
    let g = 0;
    while (s.pending && g++ < 6) choose(s, s.pending.choices.find((c) => !c.disabled)!.id);
  }
  s.pending = null;
  return s;
};
const tr = (s: GameState) => ((s.player.ext ??= {}).culture_tr ??= {}) as { yks?: number; yksYear?: number; tries?: number; retake?: number; prep?: number; lise?: string };
const young = (s: GameState) => ((s.player.ext ??= {}).young ??= {}) as { grades?: number };
const tercih = cultureTrPack.events.find((e) => e.id === 'tr.tercih')!;
const yksEv = cultureTrPack.events.find((e) => e.id === 'tr.yks')!;

describe('V2.1 education: the diploma (OBP) in the YKS', () => {
  it('adds 0.6 points per grade point around a typical pupil, with the same exam-day roll', () => {
    const s = grow(17);
    s.player.stats.smarts = 80;
    const score = (g: number) => {
      young(s).grades = g;
      const c = makeCtx(s);
      return yksScore(c, 35);
    };
    const state = s.rng;
    const top = score(100);
    s.rng = state;
    const mid = score(OBP_MID);
    s.rng = state;
    const low = score(40);
    expect(top - mid).toBe(Math.round(OBP_WEIGHT * (100 - OBP_MID)));
    expect(mid - low).toBe(-Math.round(OBP_WEIGHT * (40 - OBP_MID)));
    young(s).grades = 100;
    expect(obpPoints(makeCtx(s))).toBe(15);
  });

  it('an old save without school grades counts smarts as the grade (as young-kit does)', () => {
    const s = grow(17);
    delete young(s).grades;
    s.player.stats.smarts = 75;
    expect(obpPoints(makeCtx(s))).toBe(0);
  });

  it('the YKS event names the scores the well-known majors take and what the diploma adds (TR and EN)', () => {
    for (const lang of ['tr', 'en'] as Lang[]) {
      const s = grow(17, lang);
      s.player.school = 'highschool';
      young(s).grades = 95;
      expect(openEvent(s, yksEv)).toBe(true);
      const body = s.pending!.body;
      expect(body).toMatch(lang === 'tr' ? /Tıp 480, Hukuk 440/ : /Medicine 480, Law 440/);
      // play test V2.1 (item 8): the diploma score in words ("12 puan ekliyor", "add 12 points"), no signed number
      expect(body).toMatch(lang === 'tr' ? /puanına 12 puan ekliyor/ : /add 12 points/);
      expect(yksStakes(makeCtx(s))[lang === 'tr' ? 1 : 0]).toContain(String(VAKIF_REACH));
    }
  });
});

describe('V2.1 education: the retake year (mezuna kalma)', () => {
  const retakeYear = (lang: Lang = 'tr') => {
    const s = grow(18, lang);
    s.player.school = null;
    s.player.education = 'highschool';
    s.player.jobId = null;
    Object.assign(tr(s), { yks: 380, yksYear: s.year, tries: 1 });
    expect(openEvent(s, tercih)).toBe(true);
    choose(s, 'retake');
    return s;
  };

  it('says how the year can be used, and offers "Study for the YKS" twice in that year only', () => {
    const s = retakeYear();
    expect(s.player.log[s.player.log.length - 1].text).toMatch(/YKS'ye çalış/);
    const act = findActivity(s.enabledPacks, 'tr_yks_study')!;
    expect(act).toBeDefined();
    expect(act.available!(makeCtx(s))).toBe(true);
    doActivity(s, 'tr_yks_study');
    doActivity(s, 'tr_yks_study');
    doActivity(s, 'tr_yks_study'); // perYear 2
    expect(tr(s).prep).toBe(RETAKE_PREP_MAX);
    expect(RETAKE_PREP_STEP * 2).toBe(RETAKE_PREP_MAX);
    // not for a pupil, not for a graduate
    const kid = grow(16);
    expect(act.available!(makeCtx(kid))).toBe(false);
  });

  it('"Go to university" waits for the retake YKS instead of re-drawing the score in the same year', () => {
    const s = retakeYear('en');
    const uni = findActivity(s.enabledPacks, 'university')!;
    const c = makeCtx(s);
    expect(uni.available!(c)).toBe(false);
    expect(uni.lockReason!(c)).toMatch(/next year/);
    const n = tr(s).tries;
    doActivity(s, 'university');
    expect(s.pending).toBeNull();
    expect(tr(s).tries).toBe(n);
  });

  it('the retake score takes the prep on top of the old bonus, and clears it', () => {
    const sit = (prep: number | undefined) => {
      const s = retakeYear();
      if (prep !== undefined) tr(s).prep = prep;
      const st = s.player.stats;
      st.smarts = 80;
      young(s).grades = 80;
      tr(s).lise = 'mahalle';
      ageUp(s);
      expect(s.pending?.eventId).toBe('tr.tercih');
      return { score: Number(s.pending!.vars.score), prep: tr(s).prep, s };
    };
    const none = sit(undefined);
    const full = sit(RETAKE_PREP_MAX);
    // the same seed and path: only the prep differs (smarts may differ by the year's drift, which is the same draw)
    expect(full.score - none.score).toBe(RETAKE_PREP_MAX);
    expect(full.prep).toBeUndefined();
    expect(RETAKE_BONUS).toBe(25); // an old save mid-retake (no prep field) scores exactly as before
  });
});

describe('V2.1 education: the job board names the missing degree and its score', () => {
  it('Türkiye: the doctor post says medicine and the YKS scores (state and vakıf)', () => {
    const s = grow(20);
    s.player.school = null;
    s.player.education = 'highschool';
    const doc = jobListing(makeCtx(s)).find((r) => r.id === 'doctor')!;
    expect(doc.gaps[0]).toBe('education');
    expect(doc.reason).toBe("Tıp diploması gerekir: devlet üniversitesi için YKS'den 480, vakıf üniversitesi için 420 puan.");
    const law = jobListing(makeCtx(s)).find((r) => r.id === 'lawyer')!;
    expect(law.reason).toContain('440');
  });

  it('elsewhere: the degree alone, no YKS', () => {
    const s = grow(20, 'en', 'us');
    s.player.school = null;
    s.player.education = 'highschool';
    const doc = jobListing(makeCtx(s)).find((r) => r.id === 'doctor')!;
    expect(doc.reason).toBe('Needs a medicine degree.');
  });

  it('the tercih lists what every major out of reach takes', () => {
    const s = grow(18);
    s.player.school = null;
    s.player.education = 'highschool';
    Object.assign(tr(s), { yks: 300, yksYear: s.year, tries: 1 });
    expect(openEvent(s, tercih)).toBe(true);
    expect(s.pending!.body).toMatch(/Tıp 480 \(vakıf 420\)/);
    expect(s.pending!.body).toMatch(/Diğer bölümlerin taban puanları/);
  });
});

describe('V2.1 education: rare culture events stay reachable', () => {
  it('tr.gorucu comes to a single 24–38-year-old with a mother (dropped out of the 200-life sweep by seed luck)', () => {
    const def = cultureTrPack.events.find((e) => e.id === 'tr.gorucu')!;
    const s = grow(26);
    s.player.relations = s.player.relations.filter((r) => r.kind !== 'spouse' && r.kind !== 'partner');
    const mom = s.player.relations.find((r) => r.kind === 'mother')!;
    delete s.people[mom.personId].deathYear;
    expect(def.when!(makeCtx(s))).toBe(true);
  });
});

describe('V2.1 education: effort decides (paired seeds, Türkiye, controlled policies)', () => {
  it('a diligent pupil reaches medicine far more often than a neglectful one; a smart diligent one nearly always', { timeout: 300_000 }, () => {
    const N = 30;
    const dil = Array.from({ length: N }, (_, i) => playEdu('doctor', 'diligent', i));
    const neg = Array.from({ length: N }, (_, i) => playEdu('doctor', 'neglect', i));
    const got = (rs: typeof dil) => rs.filter((r) => r.major === 'medicine').length;
    expect(got(dil)).toBeGreaterThanOrEqual(got(neg) + 8);
    const smart = dil.filter((r) => r.smarts0 >= 60 && r.died === null);
    expect(smart.length).toBeGreaterThan(5);
    expect(got(smart) / smart.length).toBeGreaterThanOrEqual(0.8);
    expect(BASE_JOBS.find((j) => j.id === 'doctor')).toBeDefined();
  });
});
