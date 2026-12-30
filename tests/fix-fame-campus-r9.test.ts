// Playtest round 9, Fame and Campus: intern offers under the hiring rules, the diploma card on time, memoir sums, a real
// comeback, a title that leaves with the fame, tuition only for those who pay it, and varied fame lines.
import { describe, expect, it } from 'vitest';
import { ageUp, careerLine, choose, doActivity, newGame, openEvent } from '../src/engine/game';
import { fmtMoney, makeCtx } from '../src/engine/context';
import { tickFamilyReferral } from '../src/engine/family-referral';
import { KPSS_JOBS } from '../src/engine/careers';
import { findEvent } from '../src/content/registry';
import { fameState, type FamePath } from '../src/content/fame/state';
import { campusState, type Major } from '../src/content/campus/state';
import type { GameState, Lang, Profile } from '../src/engine/types';

const profile = (language: Lang): Profile => ({ entitlements: ['pack.fame', 'pack.campus'], settings: { themeId: 'evening', adultContent: false, sound: true, language } });
const start = (age: number, lang: Lang = 'tr', countryId = 'tr', seed = 7): GameState => {
  const s = newGame({ firstName: 'Ada', lastName: 'Kaya', gender: 'female', countryId, city: countryId === 'tr' ? 'İzmir' : 'Austin', seed }, profile(lang));
  s.year += age;
  s.player.school = null;
  s.player.education = 'highschool';
  s.player.stats = { happiness: 70, health: 90, smarts: 95, looks: 60 };
  s.pending = null;
  return s;
};
const event = (id: string) => findEvent(id)!.def;
const open = (s: GameState, id: string) => {
  s.pending = null;
  expect(openEvent(s, event(id)), id).toBe(true);
  return s.pending!;
};
const last = (s: GameState) => s.player.log[s.player.log.length - 1].text;
const can = (s: GameState, id: string) => event(id).when!(makeCtx(s));

const STATE = ['judge', 'diplomat', 'civil_servant', 'politician', 'police', 'academic'];
describe('#112: the internship offer follows the hiring rules', () => {
  const graduate = (major: Major, countryId: string, field: 'public' | 'office', age = 30) => {
    const s = start(age, 'tr', countryId);
    s.player.education = 'university';
    s.player.major = major;
    Object.assign(campusState(s.player), { major, startYear: s.year - 4, gradYear: s.year, gpa: 3.2, internOffer: { company: 'Yarınlar Eğitim Vakfı', field } });
    return s;
  };
  it.each(['tr', 'us'])('no foundation hands out a state post (%s)', (country) => {
    for (const major of ['law', 'education', 'psychology'] as Major[])
      for (const record of [0, 1]) {
        const s = graduate(major, country, 'public');
        s.player.criminalRecord = record;
        const vars = open(s, 'campus.after_grad').vars;
        expect(STATE, major).not.toContain(vars.offerJob);
        if (country === 'tr') expect(Object.keys(KPSS_JOBS), major).not.toContain(vars.offerJob);
        if (record) expect(STATE.slice(0, 5)).not.toContain(vars.fieldJob);
      }
  });
  it('the promise is kept with a post the foundation does have', () => {
    const s = graduate('law', 'tr', 'public');
    expect(open(s, 'campus.after_grad').vars.offerJob).toBe('lawyer');
    choose(s, 'offer');
    expect(s.player.jobId).toBe('lawyer');
  });
  it('no judge under the hiring age at the career fair either', () => {
    const s = graduate('law', 'us', 'office', 22);
    s.player.jobId = null;
    const c = makeCtx(s);
    const vars: Record<string, unknown> = {};
    for (let i = 0; i < 12; i++) {
      s.player.actionsThisYear = {};
      Object.assign(campusState(s.player), { fairLast: [], fairCount: {} });
      const v = open(s, 'campus.career_fair').vars;
      for (const k of ['job0', 'job1', 'job2']) vars[String(v[k])] = true;
    }
    expect(c.age).toBe(22);
    expect(Object.keys(vars)).toContain('lawyer');
    expect(Object.keys(vars)).not.toContain('judge');
  });
});

describe('#113: the diploma card comes with the diploma', () => {
  it('comes within two years, and never later', () => {
    const s = start(26);
    s.player.education = 'university';
    const st = Object.assign(campusState(s.player), { major: 'law', startYear: s.year - 6, gradYear: s.year - 2, gpa: 3 });
    expect(can(s, 'campus.after_grad')).toBe(true);
    st.gradYear = s.year - 3;
    expect(can(s, 'campus.after_grad')).toBe(false);
  });
  it('opens around graduation in every played life', () => {
    let seen = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const s = start(21, 'en', 'us', seed);
      Object.assign(s.player, { school: 'university', schoolYears: 1, major: 'law' });
      const before = seen;
      for (let y = 0; y < 8 && !s.dead && seen === before; y++) {
        for (let k = 0; k < 8 && s.pending; k++) {
          if (s.pending.eventId === 'campus.after_grad') {
            expect(s.year - campusState(s.player).gradYear).toBeLessThanOrEqual(2);
            seen++;
          }
          choose(s, s.pending.choices.filter((x) => !x.disabled).pop()!.id);
        }
        ageUp(s);
      }
    }
    expect(seen).toBe(12);
  });
  it('someone who works is not asked where they work', () => {
    const s = start(30, 'tr');
    s.player.education = 'university';
    Object.assign(campusState(s.player), { major: 'business', startYear: s.year - 4, gradYear: s.year, gpa: 3 });
    makeCtx(s).h.setJob('accountant');
    const p = open(s, 'campus.after_grad');
    expect(p.body).toContain('İşin zaten var');
    expect(p.choices.find((x) => x.id === 'break')!.label).toBe('Çerçevelet, işine bak');
  });
});

const star = (path: FamePath | null, fans: number, lang: Lang = 'tr', country = 'tr', age = 52) => {
  const s = start(age, lang, country);
  Object.assign(fameState(s.player), { path, lastPath: path ?? undefined, fans, peakFame: 80, skill: 60, lastActiveYear: s.year });
  return s;
};

describe('#117: the memoir pays what its button says', () => {
  it.each(['tell_all', 'gentle'])('%s', (id) => {
    const s = star('music', 3_000_000);
    const p = open(s, 'fame.memoir_deal');
    const label = p.choices.find((x) => x.id === id)!.label;
    expect(p.body).not.toMatch(/₺|\d/);
    const before = s.player.money;
    choose(s, id);
    const sum = fmtMoney(s.player.money - before, 'tr', 'tr');
    expect(label).toContain(sum);
    expect(last(s)).toContain(sum);
  });
});

describe('#121: a comeback opens the road again', () => {
  const retired = () => {
    const s = star('acting', 2_000);
    doActivity(s, 'fame_quit');
    expect(fameState(s.player).path).toBeNull();
    s.player.actionsThisYear = {};
    return s;
  };
  it('the card', () => {
    const s = retired();
    expect(can(s, 'fame.comeback')).toBe(true);
    open(s, 'fame.comeback');
    choose(s, 'comeback');
    expect(fameState(s.player).path).toBe('acting');
    expect('fame_quit' in s.player.flags).toBe(false);
  });
  it('the activity, when it works', () => {
    let hits = 0;
    for (let i = 0; i < 12; i++) {
      const s = retired();
      s.rng += i * 7919;
      s.player.money = 1e6;
      doActivity(s, 'fame_comeback');
      const hit = s.player.achievements.includes('comeback50');
      if (hit) hits++;
      expect(fameState(s.player).path).toBe(hit ? 'acting' : null);
    }
    expect(hits).toBeGreaterThan(0);
  });
  it('not for someone who never had a road', () => {
    expect(can(star(null, 2_000), 'fame.comeback')).toBe(false);
  });
});

describe('#122: the title leaves with the fame', () => {
  it('goes at the farewell, and a relative can offer work again', () => {
    const s = star('social', 5_000_000, 'tr', 'tr', 30);
    s.player.jobTitle = 'İkon';
    doActivity(s, 'fame_quit');
    expect(s.player.jobTitle).toBeUndefined();
    expect(careerLine(s)).toBe('Eski İkon');
    const c = makeCtx(s);
    const kin = c.h.newPerson({ age: 40 });
    kin.jobId = 'baker';
    c.h.addRelation(kin, 'sibling', 70);
    for (let y = 0; y < 3; y++, s.year++) tickFamilyReferral(s);
    expect(s.player.familyReferral?.sponsorId).toBe(kin.id);
  });
  it('an older save loses the stale title in its first year, in either language', () => {
    for (const [title, path, fans] of [['İkon', null, 0], ['Icon', null, 20_000], ['İkon', 'social', 0]] as [string, FamePath | null, number][]) {
      const s = star(path, fans, 'tr', 'tr', 35);
      s.player.jobTitle = title;
      ageUp(s);
      expect(s.player.jobTitle, `${title} ${path}`).toBeUndefined();
    }
  });
  it('a working star keeps it; a pensioner keeps the job they retired from', () => {
    const s = star('social', 5_000_000, 'tr', 'tr', 35);
    ageUp(s);
    expect(s.player.jobTitle).toBeTruthy();
    const old = star('social', 5_000_000, 'tr', 'tr', 66);
    makeCtx(old).h.setJob('teacher');
    Object.assign(old.player, { jobId: null, retired: true, jobTitle: 'İkon' });
    ageUp(old);
    expect(old.player.jobTitle).toBe('Öğretmen');
  });
});

describe('#124: tuition only troubles those who pay it', () => {
  const student = (country: string) => {
    const s = start(20, 'tr', country);
    s.player.school = 'university';
    Object.assign(campusState(s.player), { startYear: s.year - 1, major: 'law', gpa: 0 });
    return s;
  };
  it('the letter', () => {
    expect(can(student('tr'), 'campus.tuition')).toBe(false);
    expect(can(student('us'), 'campus.tuition')).toBe(true);
    const funded = student('us');
    makeCtx(funded).h.flag('scholarship');
    expect(can(funded, 'campus.tuition')).toBe(false);
    const vakif = student('tr');
    (vakif.player.ext ??= {}).culture_tr = { vakif: true };
    expect(can(vakif, 'campus.tuition')).toBe(false); // the parents pay
    for (const r of vakif.player.relations) vakif.people[r.personId].deathYear = vakif.year;
    expect(can(vakif, 'campus.tuition')).toBe(true);
  });
  it('a lost scholarship brings back only a fee that exists', () => {
    for (const country of ['tr', 'us']) {
      let lost = 0;
      for (let i = 0; i < 20; i++) {
        const s = student(country);
        s.rng += i * 7919;
        makeCtx(s).h.flag('scholarship');
        open(s, 'campus.a_scholarship_renewal');
        choose(s, 'submit');
        if ('scholarship' in s.player.flags) continue;
        lost++;
        if (country === 'tr') expect(last(s)).not.toContain('geri döndü');
        else expect(last(s)).toContain('Harç');
      }
      expect(lost, country).toBeGreaterThan(0);
    }
  });
});

describe('#125: fame results do not repeat word for word', () => {
  const bare = (t: string) => t.replace(/[\d.,₺$KMB]+( bin| milyon)?/g, '#').replace(/"[^"]*"/g, '"T"');
  it.each(['tr', 'en'] as Lang[])('two in a row always differ (%s)', (lang) => {
    for (const [path, act] of [['social', 'fame_collab'], ['acting', 'fame_audition'], ['music', 'fame_video'], ['music', 'fame_influencer'], ['acting', 'fame_influencer']] as [FamePath, string][]) {
      const s = star(path, 200_000, lang);
      Object.assign(fameState(s.player), { roles: 8, skill: 100, songs: [{ title: 'Mavi', quality: 60, year: s.year, released: true }] });
      const seen: string[] = [];
      for (let i = 0; i < 24; i++) {
        s.player.actionsThisYear = {};
        s.player.bonusActions = 9;
        doActivity(s, act);
        seen.push(bare(last(s)));
        s.year++;
      }
      for (let i = 1; i < seen.length; i++) expect(seen[i], act).not.toBe(seen[i - 1]);
      expect(new Set(seen).size, act).toBeGreaterThanOrEqual(7);
    }
  });
});

describe('#130b and #133: words that match', () => {
  it('a won haggle keeps the cut and names the money', () => {
    let won = 0;
    for (let i = 0; i < 12; i++) {
      const s = star('music', 800_000);
      s.rng += i * 7919;
      open(s, 'fame.x_agent_cut');
      const before = s.player.money;
      choose(s, 'bargain');
      if (s.player.money === before) continue;
      won++;
      expect(last(s)).toContain(fmtMoney(s.player.money - before, 'tr', 'tr'));
      expect(last(s)).not.toContain('fazlaya');
    }
    expect(won).toBeGreaterThan(0);
  });
  it('the stage name is asked for by the child, and allowed', () => {
    const s = star('music', 800_000, 'tr', 'tr', 60);
    const c = makeCtx(s);
    const kid = c.h.newPerson({ age: 25, gender: 'female' });
    c.h.addRelation(kid, 'child', 80);
    const p = open(s, 'fame.late_stage_name');
    expect(p.title).toBe(`Kızın ${kid.firstName} sahne adını istiyor.`);
    expect(p.choices[0].label).toBe('İzin ver');
  });
  it('no dizi or dolmuş abroad', () => {
    for (const [lang, words] of [['en', /\bdizi\b|dolmuş/], ['tr', /dolmuş/]] as [Lang, RegExp][])
      for (const id of ['fame.x_lucky_audition', 'fame.x_show_cancelled', 'fame.x_hall_of_fame']) {
        const abroad = open(star('acting', 800_000, lang, 'us', 60), id);
        expect(`${abroad.title} ${abroad.body}`, id).not.toMatch(words);
        const home = open(star('acting', 800_000, lang, 'tr', 60), id);
        if (id === 'fame.x_hall_of_fame') expect(home.body).toContain('dolmuş');
      }
  });
});
