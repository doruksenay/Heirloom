import { describe, expect, it } from 'vitest';
import { activitiesFor, eventsFor, findEvent, packPanels } from '../src/content/registry';
import { crimePack } from '../src/content/crime';
import { CREW_GAP, CREW_LAST_AGE, CREW_SKIPS, crewSchedule } from '../src/content/crime/crew';
import { crimeState } from '../src/content/crime/state';
import { ageUp, choose, doActivity, newGame, openEvent } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { checkGame } from '../src/platform/save-guard';
import type { GameState, Lang } from '../src/engine/types';

// The crew as a membership (Doruk, 2026-12-30): it shows on the Life and After dark screens, jobs come regularly, and
// there is always a way out.

const JOBS = ['crime.gang_front', 'crime.gang_delivery', 'crime.gang_lookout', 'crime.gang_job'];
const start = (seed = 1, lang: Lang = 'tr', age = 30): GameState => {
  const s = newGame(
    { firstName: 'Ada', lastName: 'Kaya', gender: 'female', countryId: lang === 'tr' ? 'tr' : 'us', city: lang === 'tr' ? 'Mersin' : 'Denver', seed },
    { entitlements: ['pack.crime_world'], settings: { themeId: 'evening', adultContent: true, sound: false, language: lang } },
  );
  s.pending = null;
  s.player.birthYear = s.year - age;
  s.player.school = null;
  s.player.education = 'highschool';
  s.player.money = 100_000;
  return s;
};
const join = (s: GameState) => {
  openEvent(s, findEvent('crime.gang_offer')!.def);
  choose(s, 'join');
  s.pending = null;
};
const year = (s: GameState, n = 1) => {
  s.year += n;
  crimePack.onYear!(makeCtx(s));
};
const tiles = (s: GameState) => crimePack.lifeTiles!(s).map((t) => `${t.label}: ${t.value}`);
const panel = (s: GameState) => packPanels(s).find((p) => /Çete|crew/i.test(p.title));

describe.each(['tr', 'en'] as Lang[])('the crew (%s)', (lang) => {
  it('membership shows while it lasts, in prison too, and nowhere else', () => {
    const s = start(1, lang);
    expect(tiles(s)).toEqual([]);
    expect(panel(s)).toBeUndefined();
    join(s);
    expect(tiles(s).join()).toMatch(/Yeni üye|New member/);
    expect(panel(s)!.rows).toHaveLength(4);
    year(s, 3);
    s.player.jailYears = 2;
    expect(tiles(s).join()).toMatch(/3 yıllık üye|Member, 3 years/);
    expect(panel(s)!.rows[3].value).toMatch(/beklemede|hold/);
  });

  it('jobs come in turn, every other year, with the amount on the button and in the log', () => {
    const s = start(2, lang);
    join(s);
    expect(crewSchedule(makeCtx(s))).toBeNull();
    year(s);
    for (const id of [...JOBS, JOBS[0]]) {
      expect(crewSchedule(makeCtx(s))).toBe(id);
      openEvent(s, findEvent(id)!.def);
      expect(s.pending!.choices[0].label).toMatch(/\d/);
      const [money, n] = [s.player.money, s.player.log.length];
      s.rng = 12345;
      crimeState(s.player).heat = 0;
      choose(s, 'drive');
      s.pending = null;
      if (s.player.money > money) expect(s.player.log.slice(n).map((l) => l.text).join()).toMatch(/\d/);
      Object.assign(crimeState(s.player), { charge: null });
      s.player.jailYears = 0;
      expect(crewSchedule(makeCtx(s))).toBeNull();
      year(s, CREW_GAP);
    }
    const saved = checkGame(JSON.parse(JSON.stringify(s)));
    expect(saved.ok && crimeState(saved.game.player).crew).toEqual(crimeState(s.player).crew);
  });

  it('three refusals in a row end it, the button ends it with or without money, another card ends it too', () => {
    const s = start(3, lang);
    join(s);
    for (let i = 0; i < CREW_SKIPS; i++) {
      year(s, CREW_GAP);
      openEvent(s, findEvent(crewSchedule(makeCtx(s))!)!.def);
      choose(s, 'skip');
      s.pending = null;
    }
    expect(s.player.flags.gang).toBeUndefined();
    expect(crimeState(s.player).crew).toBeUndefined();

    const act = activitiesFor(s.enabledPacks).find((a) => a.id === 'crime_crew_leave')!;
    expect(act.available!(makeCtx(s))).toBe(false);
    for (const [money, choice] of [[100_000, 'pay'], [0, 'walk']] as const) {
      join(s);
      year(s);
      s.player.money = money;
      s.player.actionsThisYear = {}; // once a year in play
      doActivity(s, act.id);
      expect(s.pending!.eventId).toBe('crime.crew_leave');
      expect(!!s.pending!.choices.find((c) => c.id === 'pay')!.disabled).toBe(money === 0);
      choose(s, choice);
      s.pending = null;
      expect(tiles(s).join()).not.toMatch(/Çete|Crew/);
    }

    join(s);
    year(s);
    expect(crimeState(s.player).crew).toBeDefined();
    delete s.player.flags.gang; // as the other cards do
    year(s);
    expect(crimeState(s.player).crew).toBeUndefined();
  });

  it('nothing during a trial, on the run, in prison or past seventy; then the crew stops calling', () => {
    const s = start(4, lang);
    join(s);
    year(s, 5);
    const st = crimeState(s.player);
    expect(crewSchedule(makeCtx(s))).not.toBeNull();
    st.fugitive = true;
    expect(crewSchedule(makeCtx(s))).toBeNull();
    st.fugitive = false;
    st.charge = { crime: 'burglary', years: 1, year: s.year };
    expect(crewSchedule(makeCtx(s))).toBeNull();
    st.charge = null;
    s.player.jailYears = 1;
    expect(crewSchedule(makeCtx(s))).toBeNull();
    s.player.jailYears = 0;
    s.player.birthYear = s.year - CREW_LAST_AGE - 1;
    expect(crewSchedule(makeCtx(s))).toBeNull();
    crimePack.onYear!(makeCtx(s));
    expect(s.player.flags.gang).toBeUndefined();
  });
});

it('an older save: a member without a book gets one, with the year they joined', () => {
  const s = start(5);
  s.player.flags.gang = s.year - 6;
  expect(tiles(s).join()).toContain('6 yıllık üye');
  expect(crewSchedule(makeCtx(s))).toBe(JOBS[0]);
  crimePack.onYear!(makeCtx(s));
  expect(crimeState(s.player).crew!.since).toBe(s.year - 6);
});

it('the jobs are never drawn at random, only scheduled', () => {
  for (const id of [...JOBS, 'crime.crew_leave']) expect(eventsFor(['crime_world']).find((e) => e.id === id)!.scheduled, id).toBe(true);
});

it('in played lives a member hears from the crew regularly (it was 8 jobs in 200 lives of 15 years)', { timeout: 120_000 }, () => {
  let jobs = 0;
  let memberYears = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const s = start(seed);
    join(s);
    for (let y = 0; y < 15 && !s.dead; y++) {
      s.player.stats.health = 90;
      const member = 'gang' in s.player.flags && !s.player.jailYears;
      ageUp(s);
      if (member) memberYears++;
      for (let g = 0; s.pending && g < 8; g++) {
        if (JOBS.includes(s.pending.eventId)) jobs++;
        const open = s.pending.choices.filter((x) => !x.disabled);
        choose(s, (open.find((x) => x.id === 'drive') ?? open[open.length - 1]).id);
      }
    }
  }
  expect(memberYears).toBeGreaterThan(60);
  expect(jobs / memberYears).toBeGreaterThan(0.25);
  expect(jobs / memberYears).toBeLessThanOrEqual(0.55);
});
