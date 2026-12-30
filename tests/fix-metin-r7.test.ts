// Playtest round 7, package "metin": cards that assumed a job, a family or a jury country (66, 67), years before the
// player's life (71), names inside a goal sentence and small wordings (73), and an ex who was a spouse.
import { describe, expect, it } from 'vitest';
import { newGame } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { checkGoals } from '../src/engine/goals';
import { eventsFor } from '../src/content/registry';
import { abroadEvents } from '../src/content/abroad/events';
import { erasPack } from '../src/content/eras';
import { lineagePack } from '../src/content/lineage';
import { homesteadPack } from '../src/content/homestead';
import type { Ctx, EventDef } from '../src/content/types';
import type { GameState, Lang, Person, Profile, RelationKind } from '../src/engine/types';

const PACKS = ['eras', 'abroad', 'boss', 'campus', 'lineage', 'homestead', 'crime', 'fame'];
const profile = (language: Lang): Profile => ({ entitlements: PACKS.map((p) => `pack.${p}`), settings: { themeId: 'evening', adultContent: true, sound: true, language } });
const COUNTRIES = ['tr', 'us', 'de'];

/** An adult with no job, partner, children or parents: whatever a card assumes has to be added. */
function bare(countryId: string, age: number, year = 2045, lang: Lang = 'tr'): GameState {
  const s = newGame({ firstName: 'Ada', lastName: 'Kaya', gender: 'female', countryId, city: 'X', seed: 5 }, profile(lang));
  s.year = year;
  s.player.birthYear = year - age;
  s.player.relations = [];
  s.player.school = null;
  s.player.jobId = null;
  s.player.money = 1e7;
  s.pending = null;
  return s;
}
const job = (s: GameState, id: string, level = 1): GameState => (makeCtx(s).h.setJob(id), (s.player.jobLevel = level), s);
function kin(s: GameState, kind: RelationKind, age: number, gender: 'male' | 'female' = 'male', married = false): Person {
  const c = makeCtx(s);
  const p = c.h.newPerson({ age, gender });
  c.h.addRelation(p, kind, 50);
  if (married) s.player.relations.find((r) => r.personId === p.id)!.married = true;
  return p;
}
const all = (): EventDef[] => eventsFor(['base', 'crime_world', ...PACKS]);
const ev = (id: string): EventDef => {
  const e = all().find((x) => x.id === id);
  if (!e) throw new Error(`no event ${id}`);
  return e;
};
const may = (s: GameState, id: string): boolean => {
  const e = ev(id);
  const c = makeCtx(s);
  return (e.when?.(c) ?? true) && (typeof e.weight !== 'function' || e.weight(c) > 0);
};
const read = (f: EventDef['title'] | undefined, c: Ctx): string => (typeof f === 'function' ? f(c) : f ?? '');
const choices = (id: string) => ev(id).choices ?? [];
const words = (s: GameState, id: string, vars: Record<string, string> = {}): string => {
  const e = ev(id);
  const c = makeCtx(s, vars);
  return [read(e.title, c), read(e.text, c), ...choices(id).map((x) => read(x.label, c))].join(' | ');
};
const answer = (s: GameState, id: string, choice: string, vars: Record<string, string> = {}) => choices(id).find((x) => x.id === choice)!.resolve(makeCtx(s, vars));

describe('66: cards wait for the life they describe', () => {
  it.each(COUNTRIES)('the four-day week and the new tool at work need a payroll (%s)', (co) => {
    for (const [id, year] of [['era.four_day_week', 2045], ['era.skills_course', 2032]] as const) {
      expect(may(bare(co, 38, year), id)).toBe(false);
      for (const j of ['athlete', 'boxer', 'farmer', 'taxi', 'writer']) expect(may(job(bare(co, 38, year), j), id), j).toBe(false);
      expect(may(job(bare(co, 38, year), 'accountant'), id)).toBe(true);
      expect(may(job(bare(co, 38, year), 'factory'), id)).toBe(true);
      const retired = job(bare(co, 60, year), 'accountant');
      retired.player.retired = true;
      expect(may(retired, id)).toBe(false);
      const boss = job(bare(co, 38, year), 'accountant');
      boss.player.ext = { boss: { company: { name: 'K' } } };
      expect(may(boss, id)).toBe(false);
      const shop = job(bare(co, 38, year), 'baker', 4);
      shop.player.ext = { ...shop.player.ext, side: { kind: 'bakery', level: 2, job: 'baker' } };
      expect(may(shop, id)).toBe(false);
    }
  });

  it.each(COUNTRIES)('working from anywhere is for a desk job (%s)', (co) => {
    expect(may(bare(co, 30, 2030), 'era.remote_week')).toBe(false);
    expect(may(job(bare(co, 30, 2030), 'factory'), 'era.remote_week')).toBe(false);
    expect(may(job(bare(co, 30, 2030), 'accountant'), 'era.remote_week')).toBe(true);
  });

  it.each(COUNTRIES)('a contract abroad skips soldiers, owners, athletes and students (%s)', (co) => {
    for (const j of ['soldier', 'officer', 'athlete', 'boxer', 'politician']) expect(may(job(bare(co, 30), j), 'ab.offer'), j).toBe(false);
    expect(may(job(bare(co, 40), 'accountant'), 'ab.offer')).toBe(true);
    expect(may(bare(co, 25), 'ab.offer')).toBe(true);
    expect(may(bare(co, 40), 'ab.offer')).toBe(false);
    const student = bare(co, 22);
    student.player.school = 'university';
    expect(may(student, 'ab.offer')).toBe(false);
    expect(may(student, 'ab.exchange')).toBe(true);
    expect(may(bare(co, 25), 'ab.exchange')).toBe(false);
    const boss = job(bare(co, 30), 'accountant');
    boss.player.ext = { boss: { company: { name: 'K' } } };
    expect(may(boss, 'ab.offer')).toBe(false);
    const cafe = job(bare(co, 30), 'accountant');
    cafe.player.ext = { ...cafe.player.ext, side: { kind: 'cafe', level: 1 } };
    expect(may(cafe, 'ab.offer')).toBe(false);
  });

  it('the family cards need the relatives they talk about', () => {
    const s = bare('tr', 50);
    expect(may(s, 'lin.succession')).toBe(false);
    kin(s, 'child', 20);
    kin(s, 'child', 17);
    expect(may(s, 'lin.succession')).toBe(true);
    const single = bare('us', 30);
    expect(may(single, 'lin.alliance')).toBe(true);
    kin(single, 'spouse', 30);
    expect(may(single, 'lin.alliance')).toBe(false);
    // nobody's grandmother or grandchild is made up
    expect(answer(bare('tr', 38), 'lin.alliance', 'refuse')).toContain('Yaşlı bir teyze');
    expect(answer(bare('tr', 70), 'lin.letter_heir', 'write')).toContain('Genç bir akrabana');
    expect(answer(bare('us', 70, 2045, 'en'), 'lin.letter_heir', 'write')).toContain('a younger relative');
  });

  it('S3-09: the bedtime stories need a small child in the family', () => {
    for (const co of COUNTRIES) {
      const s = bare(co, 76);
      const kid = kin(s, 'child', 44);
      expect(may(s, 'lin.storytelling')).toBe(false);
      const baby = makeCtx(s).h.newPerson({ age: 6 });
      kid.childIds = [baby.id];
      expect(may(s, 'lin.storytelling')).toBe(true);
      expect(words(s, 'lin.storytelling')).toContain('Ailenin en küçüğü');
      kid.childIds.push(makeCtx(s).h.newPerson({ age: 4 }).id);
      expect(words(s, 'lin.storytelling')).toContain('En küçükler');
      s.people[kid.childIds[0]].deathYear = s.year;
      s.people[kid.childIds[1]].birthYear = s.year - 30;
      expect(may(s, 'lin.storytelling')).toBe(false);
    }
  });

  it('two partners who are not married are not called spouses', () => {
    const s = bare('tr', 30);
    s.player.flags.abroad_roots = s.year - 1;
    kin(s, 'partner', 30);
    expect(words(s, 'ab.mixed_families')).toContain('Sevgilinin ailesi');
    s.player.relations[0].kind = 'spouse';
    expect(words(s, 'ab.mixed_families')).toContain('Eşinin ailesi');
  });
});

describe('67: jury duty only where ordinary people sit on juries', () => {
  it.each([['tr', false], ['de', false], ['nl', false], ['us', true], ['uk', true], ['ca', true]] as const)('%s: %s', (co, yes) => {
    const s = bare(co, 41);
    s.player.criminalRecord = 1;
    expect(may(s, 'lg.jury')).toBe(yes);
    expect(may(s, 'crime.a_jury_day')).toBe(yes);
  });
});

describe('71: no year from before the player was born', () => {
  it.each(COUNTRIES)('old fame looks back on the player\'s own years (%s)', (co) => {
    for (const lang of ['en', 'tr'] as const) {
      const s = bare(co, 60, 2090, lang);
      const said = [words(s, 'fame.late_documentary'), answer(s, 'fame.late_rival_funeral', 'quiet'), answer(s, 'fame.late_old_audience', 'chat')];
      for (const t of said) {
        const years = (t.match(/\b\d{4}\b/g) ?? []).map(Number);
        expect(years.length, t).toBeGreaterThan(0);
        for (const y of years) expect(y, t).toBeGreaterThan(s.player.birthYear + 15);
      }
    }
  });
  it('the owned packs write no fixed year of the last century or the 2000s', () => {
    // what stays on purpose: an address from 1931 (family history), the museum of the 2020s
    const keep = new Set(['lin.homeland_trip', 'era.museum_of_the_twenties']);
    for (const e of [...abroadEvents, ...lineagePack.events, ...homesteadPack.events]) {
      if (keep.has(e.id)) continue;
      const s = bare('us', 60, 2150, 'en');
      for (const x of [words(s, e.id), ...choices(e.id).map((o) => { try { return answer(s, e.id, o.id); } catch { return ''; } })]) expect(x, e.id).not.toMatch(/\b(19\d\d|200\d|201\d)\b/);
    }
  });
  it('only people who lived in the 2020s are the story of that museum', () => {
    expect(may(bare('tr', 60, 2085), 'era.museum_of_the_twenties')).toBe(true);
    expect(may(bare('us', 55, 2089), 'era.museum_of_the_twenties')).toBe(false);
  });
});

describe('73: wording', () => {
  it('S3-08: an era keeps its capital inside a goal sentence', () => {
    const s = bare('tr', 20, 2045);
    s.player.goals = [{ id: 'era_warm', done: false }, { id: 'marry', done: false }];
    checkGoals(s);
    const log = s.player.log.map((l) => l.text).join('\n');
    expect(log).toContain('Hedef tamam: Sıcak On Yıllar’ı gör.');
    expect(erasPack.goals!.every((g) => g.properTr)).toBe(true);
  });
  it('S4-14: the job on the button is the job you get', () => {
    for (const co of ['tr', 'us']) for (const lang of ['en', 'tr'] as const) for (const [choice, id] of [['academia', 'academic'], ['lab', 'research']]) {
      const s = bare(co, 32, 2058, lang);
      s.player.education = 'university';
      const label = read(choices('campus.academic_offer').find((x) => x.id === choice)!.label, makeCtx(s));
      const said = answer(s, 'campus.academic_offer', choice);
      expect(s.player.jobId).toBe(id);
      expect(label).toContain(s.player.jobTitle!);
      expect(said).toContain(s.player.jobTitle!);
    }
  });
});

describe('an ex is named by their own past', () => {
  const CARDS = ['base.ad_ex_message', 'base.ad_ex_wedding'];
  const late = () => all().find((e) => e.minAge === 19 && /texts at midnight/.test(read(e.title, makeCtx(bare('us', 25, 2045, 'en')))))!.id;
  it.each(['tr', 'us'])('ex-husband and ex-wife for a marriage, ex for a relationship (%s)', (co) => {
    for (const id of [...CARDS, late()]) {
      const tr = bare(co, 40);
      const en = bare(co, 40, 2045, 'en');
      const at = (s: GameState, g: 'male' | 'female', married: boolean) => words(s, id, { ex: kin(s, 'ex', 40, g, married).id });
      expect(at(tr, 'male', true), id).toContain('Eski eşin');
      expect(at(tr, 'male', false), id).toContain('Eski sevgilin');
      expect(at(en, 'male', true), id).toContain('ex-husband');
      expect(at(en, 'female', true), id).toContain('ex-wife');
      expect(at(en, 'female', false), id).not.toMatch(/ex-/);
    }
  });
  it('the party of two homes speaks of a divorce only after one', () => {
    const s = bare('tr', 40);
    const vars = { kid: kin(s, 'child', 8).id };
    const wed = words(s, 'base.ad_coparent_party', { ...vars, ex: kin(s, 'ex', 40, 'male', true).id });
    const not = words(s, 'base.ad_coparent_party', { ...vars, ex: kin(s, 'ex', 40).id });
    expect(wed).toContain('Boşandığınızdan');
    expect(wed).toContain('Eski eşin düzenlesin');
    expect(not).toContain('Ayrıldığınızdan');
    expect(not).toContain('Eski sevgilin düzenlesin');
  });
  it('the rebound card remembers a divorce', () => {
    const s = bare('tr', 40);
    kin(s, 'ex', 40, 'male', true);
    expect(words(s, 'base.lv_rebound', { pid: makeCtx(s).h.newPerson({ age: 40 }).id })).toContain('Eski eşinin fotoğrafı');
  });
});
