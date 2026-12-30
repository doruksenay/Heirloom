import { describe, expect, it } from 'vitest';
import { ageUp, choose, deathCauseFor, doActivity, newGame, openEvent } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { createRng } from '../src/engine/rng';
import { findEvent } from '../src/content/registry';
import { arrest, convict, crimeState, peekCrime } from '../src/content/crime/state';
import { cashStatements } from '../src/engine/cash-ledger';
import type { GameState, Lang } from '../src/engine/types';

// Playtest round 7: the planned heist (#55), a student in prison (#56), the release line and the cause of death (#73).

const start = (seed: number, lang: Lang = 'tr', age = 30, country = 'tr'): GameState => {
  const s = newGame(
    { firstName: 'Ada', lastName: 'Kaya', gender: 'female', countryId: country, city: country === 'tr' ? 'Mersin' : 'Denver', seed },
    { entitlements: ['pack.crime_world', 'pack.campus'], settings: { themeId: 'evening', adultContent: true, sound: false, language: lang } },
  );
  s.pending = null;
  s.player.birthYear = s.year - age;
  s.player.school = null;
  s.player.education = 'highschool';
  s.player.money = 50_000;
  s.player.stats.health = 90;
  return s;
};
const plan = (s: GameState) => {
  openEvent(s, findEvent('crime.heist_plan')!.def);
  choose(s, 'casino');
  expect(peekCrime(s.player)!.heist).toBeTruthy();
};
const waiting = (s: GameState) => s.pending?.eventId;
/** Plays on, answering anything else with its last open choice, until the heist night opens. */
const waitNight = (s: GameState, years: number): number => {
  for (let y = 0; y <= years; ) {
    const id = s.pending?.eventId;
    if (id === 'crime.heist_night') return y;
    if (s.pending) choose(s, s.pending.choices.filter((x) => !x.disabled).slice(-1)[0].id);
    else {
      ageUp(s);
      y++;
      s.player.stats.health = 90;
    }
    if (s.dead) return -2;
  }
  return -1;
};

describe('a planned heist has its night', () => {
  it('comes the year after the plan, with the crew and the target of the plan', () => {
    let next = 0;
    for (let seed = 1; seed <= 25; seed++) {
      const s = start(seed);
      plan(s);
      const h = structuredClone(peekCrime(s.player)!.heist!);
      const y = waitNight(s, 3);
      if (y === -2) continue;
      expect(y, `seed ${seed}`).toBeGreaterThan(0);
      if (y === 1) next++;
      expect(s.pending!.vars).toMatchObject({ a: h.crew[0], b: h.crew[1], target: h.target });
      choose(s, 'abort');
      expect(peekCrime(s.player)!.heist).toBeNull();
    }
    expect(next).toBeGreaterThanOrEqual(20); // a death in the family or a card already waiting may take one year
  });

  it('a trial or prison only pushes it back; an old plan in a save still gets its night', () => {
    const s = start(3);
    plan(s);
    arrest(makeCtx(s), 'burglary');
    expect(peekCrime(s.player)!.heist).toBeTruthy();
    ageUp(s);
    expect(waiting(s)).toBe('crime.trial');
    s.pending = null;
    crimeState(s.player).charge = null;
    convict(makeCtx(s), 2, 'theft', 'Hırsızlık');
    ageUp(s);
    expect(s.player.jailYears).toBe(1);
    expect(waiting(s)).not.toBe('crime.heist_night');
    s.pending = null;
    expect(waitNight(s, 3)).toBeGreaterThan(0);

    const old = start(4);
    crimeState(old.player).heist = { target: 0, crew: Object.keys(old.people).slice(0, 2), year: old.year - 9 };
    expect(waitNight(old, 3)).toBeGreaterThan(0);
  });

  it('waits out the year of a loss', () => {
    const s = start(5);
    plan(s);
    s.year++;
    s.player.flags.mourning = s.year;
    expect(findEvent('crime.heist_night')!.def.when!(makeCtx(s))).toBe(false);
    s.year++;
    expect(findEvent('crime.heist_night')!.def.when!(makeCtx(s))).toBe(true);
  });
});

describe('a student in prison', () => {
  for (const [lang, country] of [['tr', 'tr'], ['en', 'us']] as [Lang, string][])
    it(`the place is frozen: no class year, no fee, no graduation (${country})`, () => {
      const s = start(11, lang, 21, country);
      s.player.school = 'university';
      s.player.schoolYears = 3;
      s.player.major = 'business';
      ageUp(s); // one free year would graduate; go inside instead from a clean copy
      const free = s.player.education;
      expect(free).toBe('university');

      const t = start(11, lang, 21, country);
      t.player.school = 'university';
      t.player.schoolYears = 3;
      t.player.major = 'business';
      convict(makeCtx(t), 3, 'theft', 'Hırsızlık');
      const gpa = () => (t.player.ext?.campus as { gpa: number } | undefined)?.gpa;
      let first: number | undefined;
      for (let i = 0; i < 3; i++) {
        ageUp(t);
        t.pending = null;
        t.player.stats.health = 90;
        expect(t.player.school).toBe('university');
        expect(t.player.schoolYears).toBe(3);
        expect(cashStatements(t)[0].rows.some((r) => r.key === 'education')).toBe(false);
        if (t.player.jailYears > 0) {
          first ??= gpa();
          expect(gpa()).toBe(first);
        }
      }
      const lines = t.player.log.filter((l) => /dondurdu|dondurul|froze/.test(l.text));
      expect(lines).toHaveLength(1);
      expect(t.player.log.some((l) => /yeniden açıldı|opened your place again/.test(l.text))).toBe(true);
      expect(t.player.jailYears).toBe(0);
      ageUp(t);
      expect(t.player.education).toBe('university');
    });

  it('released early, the place opens again and the class year counts', () => {
    const t = start(12, 'tr', 20);
    t.player.school = 'university';
    t.player.schoolYears = 1;
    convict(makeCtx(t), 5, 'theft', 'Hırsızlık');
    ageUp(t);
    t.pending = null;
    t.player.jailYears = 0;
    ageUp(t);
    expect(t.player.schoolYears).toBe(2);
    expect(t.player.log.filter((l) => /yeniden açıldı/.test(l.text))).toHaveLength(1);
  });
});

describe('prison texts', () => {
  it('nobody dies in a car accident inside, and the rng draw is one either way', () => {
    for (let i = 1; i < 300; i++) {
      const a = createRng(i);
      const b = createRng(i);
      expect(deathCauseFor(35, 60, a, true)).not.toBe('a car accident');
      deathCauseFor(35, 60, b);
      expect(a.next()).toBe(b.next());
    }
  });

  it('"nobody was waiting" is only for someone with no family left', () => {
    let alone = 0;
    for (let seed = 1; seed <= 60; seed++) {
      for (const lonely of [false, true]) {
        const s = start(seed);
        if (lonely) s.player.relations = [];
        s.player.jailYears = 1;
        ageUp(s);
        const said = s.player.log.some((l) => /Kapıda bekleyen yoktu/.test(l.text));
        if (lonely) alone += said ? 1 : 0;
        else expect(said).toBe(false);
      }
    }
    expect(alone).toBeGreaterThan(0);
  });

  it('the plan is still one every five years', () => {
    const s = start(9);
    plan(s);
    expect(doActivity(s, 'crime_heist') ?? null).toBeNull();
    expect(s.pending).toBeNull();
  });
});
