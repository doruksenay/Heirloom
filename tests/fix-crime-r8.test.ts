import { describe, expect, it } from 'vitest';
import { ageUp, choose, newGame, openEvent } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { eventsFor, findEvent } from '../src/content/registry';
import { eligibleJobs, jobGaps } from '../src/content/base/util';
import { jobListing } from '../src/content/base/job-board';
import { canEnlist } from '../src/content/base/activities-careers';
import { convictFor, crimeState } from '../src/content/crime/state';
import { crimePack } from '../src/content/crime';
import { abroadPack } from '../src/content/abroad';
import { freeToLeave } from '../src/content/abroad/events';
import { INCOME_GROUPS } from '../src/engine/income-groups';
import type { EventDef } from '../src/content/types';
import type { Gender, GameState, Lang } from '../src/engine/types';

// Playtest round 8: crime and law (#78, #79, #89-91, #99, #104, #105, #108). Every rule in Türkiye and one other country.

const PLACES = [['tr', 'tr', 'Mersin'], ['us', 'en', 'Denver']] as [string, Lang, string][];
const start = (seed = 1, country = 'tr', lang: Lang = 'tr', age = 34, gender: Gender = 'female'): GameState => {
  const s = newGame(
    { firstName: 'Ada', lastName: 'Kaya', gender, countryId: country, city: PLACES.find((p) => p[0] === country)?.[2] ?? 'Berlin', seed },
    {
      entitlements: ['pack.crime_world', 'pack.campus', 'pack.abroad', 'pack.boss', 'pack.fame', 'pack.homestead', 'pack.care', 'pack.property'],
      settings: { themeId: 'evening', adultContent: true, sound: false, language: lang },
    },
  );
  s.pending = null;
  s.player.birthYear = s.year - age;
  s.player.school = null;
  s.player.education = 'university';
  s.player.major = 'law';
  s.player.money = 500_000;
  Object.assign(s.player.stats, { health: 90, smarts: 95, happiness: 70 });
  return s;
};
const def = (id: string): EventDef => findEvent(id)!.def;
const when = (s: GameState, id: string) => (def(id).when ? !!def(id).when!(makeCtx(s)) : true);
const play = (s: GameState, id: string, choice: string): string => {
  openEvent(s, def(id));
  const n = s.player.log.length;
  choose(s, choice);
  s.pending = null;
  return s.player.log.slice(n).map((l) => l.text).join(' ');
};
const hire = (s: GameState, job: string, yearsAgo = 0) => {
  s.year -= yearsAgo;
  makeCtx(s).h.setJob(job);
  s.year += yearsAgo;
};
/** Out of prison and clean for `years`. */
const straight = (s: GameState, years: number, record = 1) => {
  s.player.criminalRecord = record;
  Object.assign(crimeState(s.player), { releasedYear: s.year - years, lastCrimeYear: s.year - years - 2, sentenced: 2 });
};

describe.each(PLACES)('crime and law in %s', (country, lang) => {
  it('#78: a fugitive or a defendant is not hired where a clean record is asked, and the board says why', () => {
    for (const [state, gap, words] of [
      [{ fugitive: true }, 'wanted', /wanted|aranıyorsun/],
      [{ charge: { crime: 'burglary', years: 2, year: 0 } }, 'charged', /court case|dava/],
    ] as const) {
      const s = start(1, country, lang);
      s.player.ext = Object.assign(s.player.ext ?? {}, { careers: { kpss: 99, kpssYear: s.year } });
      const before = eligibleJobs(makeCtx(s)).map((j) => j.id);
      expect(before).toEqual(expect.arrayContaining(['police', 'judge', 'civil_servant', 'politician']));
      Object.assign(crimeState(s.player), structuredClone(state));
      const c = makeCtx(s);
      const now = eligibleJobs(c);
      expect(now.length).toBeGreaterThan(0);
      expect(now.filter((j) => j.req?.cleanRecord)).toEqual([]);
      for (const id of ['police', 'judge', 'civil_servant', 'politician']) {
        const row = jobListing(c).find((r) => r.id === id)!;
        expect(row.qualifies, id).toBe(false);
        expect(row.gaps).toContain(gap);
        expect(row.reason).toMatch(words);
      }
      s.player.birthYear = s.year - 24;
      expect(canEnlist(makeCtx(s))).toBe(false);
      s.player.criminalRecord = 1;
      expect(jobGaps(makeCtx(s), now.concat(jobListing(c).map((r) => r.job)).find((j) => j.id === 'judge')!)).toContain('record');
    }
  });

  it('#79: "apply" seals a conviction, says what is left, and the seal cards do not follow each other', () => {
    const s = start(2, country, lang);
    straight(s, 6);
    expect(when(s, 'crime.sealed')).toBe(true);
    play(s, 'crime.sealed', 'apply');
    expect(s.player.criminalRecord).toBe(0);

    const t = start(2, country, lang);
    straight(t, 6, 3);
    const said = play(t, 'crime.sealed', 'apply');
    expect(t.player.criminalRecord).toBe(2);
    expect(said).toMatch(/2 (more|kayıt)/);
    const cards = ['crime.sealed', 'crime.a_expunge', 'crime.b_expunge'];
    for (const shown of cards) {
      const u = start(2, country, lang);
      straight(u, 6, 3);
      for (const id of cards) expect(when(u, id), id).toBe(true);
      u.player.eventLastAge[shown] = u.year - u.player.birthYear - 1;
      for (const id of cards.filter((x) => x !== shown)) expect(when(u, id), `${id} after ${shown}`).toBe(false);
    }
    crimeState(t.player).fugitive = true;
    t.player.eventLastAge = {};
    expect(when(t, 'crime.sealed')).toBe(false);
    // sealing the record does not rewrite the past
    expect(crimePack.ribbons!.find((r) => r.id === 'crime_ghost')!.test({} as never, { ...s.player, achievements: ['heist'] }, s)).toBe(false);
  });

  it('#89: the boss card promotes, or says that the post went elsewhere', () => {
    const s = start(3, country, lang);
    straight(s, 3);
    hire(s, 'chef', 2);
    expect(when(s, 'crime.second_chance')).toBe(true);
    const said = play(s, 'crime.second_chance', 'yes');
    expect(s.player.jobLevel).toBe(1);
    expect(said).toContain(s.player.jobTitle);

    const top = start(3, country, lang);
    straight(top, 3);
    hire(top, 'chef', 2);
    top.player.jobLevel = 3;
    const no = play(top, 'crime.second_chance', 'yes');
    expect(top.player.jobLevel).toBe(3);
    expect(no).toMatch(/went to someone|daha kıdemli biri/);

    const alone = start(3, country, lang);
    straight(alone, 3);
    hire(alone, 'writer', 2); // freelance: no boss
    expect(when(alone, 'crime.second_chance')).toBe(false);
  });

  it('#90: embezzlement stays with the employer it was taken from', () => {
    const skim = () => {
      const s = start(4, country, lang);
      hire(s, 'accountant', 2);
      play(s, 'crime.embezzle', 'small');
      expect(when(s, 'crime.audit')).toBe(true);
      return s;
    };
    // convicted: closed, also the unsolved case
    const a = skim();
    crimeState(a.player).coldCase = { crime: 'embezzlement', year: a.year };
    convictFor(makeCtx(a), 'embezzlement', 1);
    expect(crimeState(a.player)).toMatchObject({ embezzled: 0, coldCase: null });
    a.player.jailYears = 0;
    hire(a, 'chef');
    expect(when(a, 'crime.audit')).toBe(false);
    // left: the new employer's auditors ask nothing, the yearly check closes the file
    const b = skim();
    b.year++;
    hire(b, 'accountant');
    expect(when(b, 'crime.audit')).toBe(false);
    crimePack.onYear!(makeCtx(b));
    expect(crimeState(b.player).embezzled).toBe(0);
    // skimming again counts from zero
    const d = skim();
    d.year++;
    hire(d, 'accountant');
    crimeState(d.player).embezzled = 1e9;
    play(d, 'crime.embezzle', 'small');
    expect(crimeState(d.player).embezzled).toBeLessThan(1e9);
    expect(when(d, 'crime.audit')).toBe(true);
    // an older save has no employer on file: a desk job keeps it, any other work closes it
    const old = skim();
    delete crimeState(old.player).embezzledAt;
    expect(when(old, 'crime.audit')).toBe(true);
    crimePack.onYear!(makeCtx(old));
    expect(crimeState(old.player).embezzled).toBeGreaterThan(0);
    hire(old, 'chef');
    expect(when(old, 'crime.audit')).toBe(false);
    // still there after an ordinary year in the same job
    const e = skim();
    e.year += 3;
    crimePack.onYear!(makeCtx(e));
    expect(when(e, 'crime.audit')).toBe(true);
  });

  it('#91: the boss and the crew write only to a member', () => {
    const CREW = ['crime.a_boss_debt', 'crime.a_loyalty_test', 'crime.a_rival_crew', 'crime.a_crew_inside', 'crime.gang_job'];
    const s = start(5, country, lang);
    Object.assign(crimeState(s.player), { scores: 3, lastCrimeYear: s.year - 1 }); // alone, or out of the crew
    const inside = () => (s.player.jailYears = 2);
    const check = (id: string) => {
      s.player.jailYears = 0;
      if (id === 'crime.a_crew_inside') inside();
      return when(s, id);
    };
    for (const id of CREW) expect(check(id), id).toBe(false);
    s.player.flags.gang = s.year;
    for (const id of CREW) expect(check(id), id).toBe(true);
    s.player.jailYears = 0;
    // someone who worked alone has old acquaintances, not an old crew
    delete s.player.flags.gang;
    for (const id of ['crime.old_crew', 'crime.b_bakery_crew']) {
      openEvent(s, def(id));
      expect(s.pending!.title).not.toMatch(/crew|ekip/i);
      s.pending = null;
      s.player.flags.gang = s.year;
      openEvent(s, def(id));
      expect(s.pending!.title).toMatch(/crew|ekip/i);
      s.pending = null;
      delete s.player.flags.gang;
    }
    expect(def('crime.gang_offer').choices!.find((x) => x.id === 'join')!.badge).not.toBe('No way back');
  });

  it('#104: prison and gossip follow the player\'s gender', () => {
    for (const gender of ['female', 'male'] as Gender[]) {
      const s = start(6, country, lang, 34, gender);
      s.player.criminalRecord = 1;
      s.player.jailYears = 3;
      for (const id of ['crime.cellmate', 'crime.b_cellmate_letter', 'crime.b_talent_host', 'crime.a_jailhouse_lawyer']) {
        openEvent(s, def(id));
        expect(s.people[String(s.pending!.vars.pid)].gender, id).toBe(gender);
        s.pending = null;
      }
      s.player.jailYears = 0;
      const c = makeCtx(s);
      const text = def('crime.whispers').text as (x: typeof c) => string;
      if (lang === 'en') expect(text(c)).toContain(gender === 'female' ? 'Is that her?' : 'Is that him?');
    }
  });

  it('#108: a public servant is not offered a contract abroad', () => {
    const s = start(7, country, lang);
    for (const id of Object.keys(INCOME_GROUPS).filter((j) => INCOME_GROUPS[j] === 'public')) {
      s.player.jobId = id;
      expect(freeToLeave(makeCtx(s)), id).toBe(false);
      expect(when(s, 'ab.offer'), id).toBe(false);
    }
    for (const id of ['chef', 'accountant', 'engineer']) {
      s.player.jobId = id;
      expect(when(s, 'ab.offer'), id).toBe(true);
    }
  });
});

/** Everything a card can say before a choice; cards whose words need more setup are read through their source. */
const words = (s: GameState, d: EventDef): string => {
  const c = makeCtx(s);
  const get = (v: unknown) => {
    try {
      return String(typeof v === 'function' ? (v as (x: typeof c) => string)(c) : (v ?? ''));
    } catch {
      return '';
    }
  };
  try {
    d.setup?.(c);
  } catch {
    /* needs a state this life does not have */
  }
  return [get(d.title), get(d.text), ...(d.choices ?? []).map((x) => get(x.label))].join(' | ');
};

describe('#99: jury duty only where there are juries', () => {
  const JURY = /\bjur(y|or)|jüri|heyet/i;
  // the coffee grounds are "the jury" of a fortune, not a court
  const OTHER = new Set(['tr.kahve_fali']);
  const eligible = (s: GameState, d: EventDef) => {
    const c = makeCtx(s);
    try {
      if (d.when && !d.when(c)) return false;
      return (typeof d.weight === 'function' ? d.weight(c) : (d.weight ?? 1)) > 0;
    } catch {
      return false;
    }
  };
  const scan = (country: string, lang: Lang) => {
    const hits = new Set<string>();
    for (const record of [0, 1])
      for (const age of [25, 34, 60]) {
        const s = start(8, country, lang, age);
        s.player.criminalRecord = record;
        for (const d of eventsFor(s.enabledPacks)) if (JURY.test(words(s, d)) && eligible(s, d) && !OTHER.has(d.id)) hits.add(d.id);
      }
    return [...hits].sort();
  };
  it.each([['tr', 'tr'], ['tr', 'en'], ['de', 'tr'], ['de', 'en']] as [string, Lang][])('none in %s (%s)', (country, lang) => {
    expect(scan(country, lang)).toEqual([]);
  });
  it.each([['us', 'en'], ['us', 'tr'], ['uk', 'en'], ['ca', 'tr']] as [string, Lang][])('open in %s (%s)', (country, lang) => {
    expect(scan(country, lang)).toEqual(expect.arrayContaining(['base.mr_jury', 'crime.a_jury_day']));
  });
});

/** Every line of the crime and abroad cards a life can meet: titles, texts, labels and results over many seeds. */
const allLines = (country: string, lang: Lang, gender: Gender, packs = [crimePack, abroadPack]): [string, string][] => {
  const out: [string, string][] = [];
  for (const d of packs.flatMap((p) => p.events)) {
    for (let seed = 1; seed <= 24; seed++) {
      const s = start(seed, country, lang, 40, gender);
      straight(s, 6);
      if (d.inJail === 'only') s.player.jailYears = 4;
      const st = crimeState(s.player);
      st.coldCase = { crime: 'burglary', year: s.year - 3 };
      st.charge = d.id === 'crime.trial' ? { crime: 'burglary', years: 2, year: s.year - 1 } : null;
      hire(s, 'accountant', 4);
      s.player.flags.gang = s.year;
      s.player.flags.recruit_a = s.year - 1;
      try {
        openEvent(s, d);
        if (!s.pending) continue;
        out.push([d.id, s.pending.title], [d.id, s.pending.body]);
        const list = s.pending.choices.filter((x) => !x.disabled);
        out.push(...list.map((x) => [d.id, x.label] as [string, string]));
        const n = s.player.log.length;
        choose(s, list[seed % list.length].id);
        out.push(...s.player.log.slice(n).map((l) => [d.id, l.text] as [string, string]));
      } catch {
        /* a card about a child, a company or a heist this life does not have */
      }
    }
  }
  return out;
};

describe('#105 and #104: words for the country and the player', () => {
  it.each([['us', 'en'], ['us', 'tr'], ['de', 'en'], ['de', 'tr']] as [string, Lang][])('no lira, börek or lokum in %s (%s)', (country, lang) => {
    const lines = allLines(country, lang, 'female');
    expect(new Set(lines.map((l) => l[0])).size).toBeGreaterThan(60);
    expect(lines.filter(([, t]) => /\blira|bör(ek|eğ)|lokum|simit|Mrs\.? (Kaya|Aydın)|(Kaya|Aydın) Hanım/i.test(t))).toEqual([]);
  });
  it('a life in Türkiye keeps them', () => {
    const lines = allLines('tr', 'tr', 'female').map((l) => l[1]);
    for (const w of ['börek', 'simit', 'lokum']) expect(lines.some((x) => x.includes(w)), w).toBe(true);
  });
  it.each(PLACES)('a woman does not read about herself or her block as men (%s)', (country, lang) => {
    const bad = lang === 'en' ? /\bmen\b|Is that him|kindest man|like a man|a man behind you|from him\b/ : /bir sıra adam|arkandaki bir adam|konuşmayan adam/;
    const lines = allLines(country, lang, 'female', [crimePack]);
    expect(lines.filter(([, t]) => bad.test(t))).toEqual([]);
    const block = lines.filter(([id]) => id === 'crime.prison_fight');
    expect(block.length).toBeGreaterThan(0);
    if (lang === 'en') expect(block.filter(([, t]) => /\b(he|him|his)\b/i.test(t))).toEqual([]);
  });
});

it('a year still turns with the new checks on an older save', () => {
  const s = start(9);
  hire(s, 'accountant', 3);
  Object.assign(crimeState(s.player), { embezzled: 500 });
  ageUp(s);
  expect(s.dead).toBeFalsy();
});
