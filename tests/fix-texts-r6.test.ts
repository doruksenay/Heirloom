// Play test round 6, package 9 (2026-12-29): card texts and their conditions. Each block names the finding's number.
import { describe, expect, it } from 'vitest';
import { newGame } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { PACKS } from '../src/content/registry';
import type { Ctx, EventDef, Txt } from '../src/content/types';
import type { GameState, Lang, Profile } from '../src/engine/types';
import { choose } from '../src/engine/game';
import { MEETING_MIX, type MeetingKind } from '../src/engine/family-memory';
import { MEMORY_RETURN } from '../src/engine/households';
import { PARTNERSHIPS } from '../src/engine/partnership';
import { CARE_CALL } from '../src/content/care/call-lines';
import { homesteadPack } from '../src/content/homestead';
import { emig, relocate } from '../src/content/base/abroad';
import { albumMemoryLine } from '../src/content/base/family-memory';
import { playMemory } from '../scripts/family-memory-demo';

const PACK_IDS = ['pack.homestead', 'pack.care', 'pack.abroad', 'pack.lineage'];
const profile = (language: Lang, entitlements = PACK_IDS): Profile => ({ entitlements, settings: { themeId: 'evening', adultContent: false, sound: false, language } });
const CITY: Record<string, string> = { tr: 'İzmir', us: 'Denver', fr: 'Lyon', jp: 'Osaka', de: 'Berlin', uk: 'London', ca: 'Toronto' };
const life = (lang: Lang, countryId = 'tr', entitlements = PACK_IDS): GameState =>
  newGame({ firstName: 'Gül', lastName: 'Baba', gender: 'female', city: CITY[countryId], countryId, seed: 11 }, profile(lang, entitlements));
const event = (id: string): EventDef => PACKS.flatMap((p) => p.events).find((e) => e.id === id)!;
const words = (c: Ctx, t: Txt | undefined): string => (typeof t === 'function' ? t(c) : (t ?? ''));
const at = (s: GameState, age: number): Ctx => {
  s.player.birthYear = s.year - age;
  s.player.money = 1_000_000;
  return makeCtx(s);
};
/** Title, text, every label and every result of a card, each result on a copy of the life with `vars` set. */
function card(s: GameState, id: string, age: number, vars: Record<string, string | number> = {}): string {
  const def = event(id);
  const c = at(s, age);
  Object.assign(c.vars, vars);
  const out = [words(c, def.title), words(c, def.text)];
  for (const ch of def.choices ?? []) {
    if (ch.hidden?.(c)) continue;
    out.push(words(c, ch.label));
    if (ch.requires && !ch.requires(c)) continue;
    const copy: GameState = JSON.parse(JSON.stringify(s));
    const cc = makeCtx(copy);
    Object.assign(cc.vars, vars);
    out.push(ch.resolve(cc));
  }
  return out.join('\n');
}

describe('#29 the village school card', () => {
  it('the children sing out of tune, nothing else', () => {
    const tr = card(life('tr'), 'hs.school', 40);
    expect(tr).not.toContain('sapık');
    expect(tr).toContain('biraz detone şarkı söyleyen');
  });
});

describe('#40 the ill animal is one the player keeps', () => {
  const night = (lang: Lang, ...flags: string[]) => {
    const s = life(lang);
    for (const f of flags) s.player.flags[f] = s.year - 1;
    return s;
  };
  it('only hens: no cow in the words; with a cow, the cow', () => {
    expect(card(night('tr', 'home_plot', 'home_hens'), 'hs.vet_night', 40)).not.toMatch(/ine[kğ]|böğr/);
    expect(card(night('en', 'home_plot', 'home_hens'), 'hs.vet_night', 40)).not.toMatch(/cow|flank/);
    expect(card(night('tr', 'home_plot', 'home_hens', 'home_cow'), 'hs.vet_night', 40)).toContain('ineğin başını');
  });
  it('the caterpillars go to the neighbour’s hens when there are none at home', () => {
    expect(card(night('tr', 'home_plot'), 'hs.pests', 40)).toContain('komşunun tavuklarına');
    expect(card(night('tr', 'home_plot', 'home_hens'), 'hs.pests', 40)).not.toContain('komşunun');
  });
});

describe('#41 lines that read wrong', () => {
  it('the talk at school and the first winter', () => {
    const tr = card(life('tr'), 'ab.heritage_talk', 40);
    expect(tr).not.toContain('Susan');
    expect(tr).toContain('Bütün sınıf sessizce dinledi');
    expect(card(life('tr'), 'ab.first_winter', 40)).toContain('Her hafta mutlaka dışarı çık');
  });

  /** The heir answers a meeting of this kind about the story the founder left with a refusal. */
  function answered(kind: MeetingKind, choice: string, lang: Lang) {
    const mix = { ...MEETING_MIX };
    Object.assign(MEETING_MIX, { none: 0, business: 0, reminder: 0, social: 0, career: 0, romance: 0, feud: 0, [kind]: 100 });
    PARTNERSHIPS.offers = false;
    MEMORY_RETURN.gate = false;
    try {
      // the first seed whose life reaches the meeting: any change to the event pool moves which one that is
      let seed = 54;
      let s = playMemory(seed, 'refuse', 'refuse', 'talk', lang, { stopAt: 'base.hh_meet' }).s;
      while (!s.pending && seed < 74) s = playMemory(++seed, 'refuse', 'refuse', 'talk', lang, { stopAt: 'base.hh_meet' }).s;
      const hh = s.households!.list.find((h) => h.id === s.pending!.vars.hh)!;
      choose(s, choice);
      return { s, line: albumMemoryLine(s, hh, lang)! };
    } finally {
      Object.assign(MEETING_MIX, mix);
      PARTNERSHIPS.offers = true;
      MEMORY_RETURN.gate = true;
    }
  }
  it('a meeting that mended the story is told once in the album', { timeout: 120_000 }, () => {
    for (const lang of ['tr', 'en'] as const)
      for (const [kind, choice] of [['reminder', 'talk'], ['feud', 'amends']] as [MeetingKind, string][]) {
        const { s, line } = answered(kind, choice, lang);
        expect(line.split(String(s.year)), line).toHaveLength(2);
        expect(line).not.toMatch(/onardı|mended by/);
        if (kind === 'reminder') expect(line).toMatch(lang === 'tr' ? /konuşup arayı düzeltti\.$/ : /and put things right\.$/);
      }
  });
});

describe('#35 the garden stays in its own country', () => {
  const GARDEN = homesteadPack.events.map((e) => e.id).filter((id) => id !== 'hs.plot');
  const FLAGS = ['home_plot', 'home_hens', 'home_cow', 'home_bees', 'home_orchard', 'home_market'];
  const open = (s: GameState) => GARDEN.filter((id) => event(id).when!(makeCtx(s)));
  const shown = (s: GameState) => homesteadPack.activities!.filter((a) => a.available!(makeCtx(s))).map((a) => a.id);
  /** A Turkish life with a garden that is `years` old. */
  function gardener(lang: Lang = 'tr', years = 6): GameState {
    const s = life(lang);
    at(s, 40);
    for (const f of FLAGS) s.player.flags[f] = s.year - years;
    return s;
  }
  const harvest = (s: GameState) => {
    const before = s.player.money;
    const n = s.player.log.length;
    homesteadPack.onYear!(makeCtx(s));
    return { paid: s.player.money - before, lines: s.player.log.slice(n).map((l) => l.text) };
  };

  it('a move abroad stops the events, the harvest and the activities, says so once, and a move back resumes them', () => {
    for (const lang of ['tr', 'en'] as const) {
      const s = gardener(lang);
      expect(open(s).length).toBeGreaterThan(20);
      expect(harvest(s).paid).toBeGreaterThan(0);
      const flags = { ...s.player.flags };

      const line = relocate(makeCtx(s), 'de', 'Berlin', 0);
      expect(line).toMatch(lang === 'tr' ? /Sen dönene kadar bahçeye bir komşu bakacak\./ : /A neighbou?r will look after the garden until you are back\./);
      s.year += 1;
      expect(open(s)).toEqual([]);
      expect(shown(s)).toEqual([]);
      expect(event('hs.plot').when!(makeCtx(s))).toBe(false); // it is still theirs: no second plot
      expect(harvest(s)).toEqual({ paid: 0, lines: [] });
      expect(s.player.flags).toMatchObject(flags); // nothing sold, nothing lost
      // on to a third country: the garden has already been spoken for
      expect(relocate(makeCtx(s), 'nl', 'Amsterdam', 0)).not.toMatch(/bahçe|garden/);
      expect(open(s)).toEqual([]);

      expect(relocate(makeCtx(s), 'tr', 'İzmir', 0)).toContain(lang === 'tr' ? 'Bahçe yerinde duruyordu' : 'The garden was still there');
      expect(open(s).length).toBeGreaterThan(20);
      expect(shown(s)).toHaveLength(3);
      expect(harvest(s).paid).toBeGreaterThan(0);
    }
  });

  it('a garden taken on abroad belongs to that country', () => {
    const s = life('tr');
    at(s, 40);
    relocate(makeCtx(s), 'de', 'Berlin', 0);
    event('hs.plot').choices!.find((x) => x.id === 'take')!.resolve(makeCtx(s));
    expect(harvest(s).paid).toBeGreaterThan(0);
    expect(relocate(makeCtx(s), 'tr', 'İzmir', 0)).toContain('Sen dönene kadar bahçeye bir komşu bakacak.');
    expect(harvest(s).paid).toBe(0);
  });

  it('an older save knows the country from the move: a garden older than the move is back home, any other is here', () => {
    const moved = (years: number) => {
      const s = gardener('tr', years);
      relocate(makeCtx(s), 'de', 'Berlin', 0);
      emig(makeCtx(s))!.first = s.year - 2;
      emig(makeCtx(s))!.year = s.year - 2;
      delete s.dynasty.plotCountry;
      return s;
    };
    const old = moved(3);
    expect(open(old)).toEqual([]);
    expect(harvest(old)).toEqual({ paid: 0, lines: ['Artık başka bir ülkede yaşıyorsun; geride bıraktığın bahçeye bir komşu bakıyor.'] });
    expect(harvest(old)).toEqual({ paid: 0, lines: [] });
    for (const years of [2, 1]) {
      const s = moved(years);
      expect(open(s).length).toBeGreaterThan(20);
      expect(harvest(s).paid).toBeGreaterThan(0);
      expect(s.dynasty.plotCountry).toBe('de');
    }
    // no move at all
    const home = gardener();
    expect(harvest(home).paid).toBeGreaterThan(0);
    expect(home.dynasty.plotCountry).toBe('tr');
  });

  it('an heir abroad is told where the garden is, also from an older save', () => {
    const s = gardener('tr', 9);
    relocate(makeCtx(s), 'de', 'Berlin', 0);
    emig(makeCtx(s))!.first = s.year - 2;
    delete s.dynasty.plotCountry;
    const next = JSON.parse(JSON.stringify(s.player)) as GameState['player'];
    delete next.ext;
    expect(homesteadPack.onInherit!(s.player, next, s)).toContain('uzaktaki bahçe artık senin');
    expect(s.dynasty.plotCountry).toBe('tr');
  });
});

describe('#32 a player whose whole family has died', () => {
  const FAMILY = /\b(aile(?! tarihi| fotoğraf)\p{L}*|torun\p{L}*|kuzen\p{L}*|akraba\p{L}*|hala(n|nın)|amca\p{L}*|çocukların|family(?! history)|grandchild\p{L}*|cousin\p{L}*|relatives?|aunt|uncle|your children)(?!\p{L})/iu;
  /** Relatives who speak or act in the stories about the ancestors (the family name and the family's past may stay). */
  const KIN = /kuzen|amca|halan|aile (buluşma|önünden)|ailenin hafızasında|cousin|uncle|aunt|family (reunion|walks|still)/i;
  /** Everybody in the family has died; one old friend may be left. */
  function alone(lang: Lang, friend: boolean, age = 90): GameState {
    const s = life(lang);
    const c = at(s, age);
    if (friend) c.h.addRelation(c.h.newPerson({ age: age - 1 }), 'friend', 70);
    for (const r of s.player.relations) if (r.kind !== 'friend') s.people[r.personId].deathYear = s.year - 1;
    if (!friend) s.player.relations = s.player.relations.filter((r) => r.kind !== 'friend');
    s.player.stats.health = 45;
    return s;
  }
  const files = PACKS.flatMap((p) => p.events).filter((e) => /^(base\.ad_old_|care\.)/.test(e.id) && e.id !== 'base.ad_old_friend_funeral'); // the friend's own family

  it('no card for the old speaks of a family that is gone, in either language', () => {
    for (const lang of ['tr', 'en'] as const)
      for (const friend of [true, false])
        for (const age of [66, 82, 90]) {
          const seen: string[] = [];
          for (const def of files) {
            const s = alone(lang, friend, age);
            const c = at(s, age);
            if (age < (def.minAge ?? 0) || age > (def.maxAge ?? 200) || (def.when && !def.when(c))) continue;
            def.setup?.(c);
            seen.push(def.id);
            expect(card(s, def.id, age, c.vars as Record<string, string | number>).match(FAMILY)?.[0], `${lang} ${def.id} ${age}`).toBeUndefined();
          }
          if (age === 90) expect(seen).toEqual(expect.arrayContaining(['base.ad_old_90', 'care.hearing', 'care.tech', 'base.ad_old_one_more_day', 'base.ad_old_last_trip']));
        }
  });

  it('friends if there are any, else the neighbours; with family the family', () => {
    expect(card(alone('tr', true), 'base.ad_old_90', 90)).toMatch(/Arkadaşların sürpriz bir parti planladı.*eski bir arkadaşın sevinçten/s);
    expect(card(alone('tr', false), 'base.ad_old_90', 90)).toMatch(/Komşuların sürpriz bir parti planladı.*komşunun küçük kızı sevinçten/s);
    const s = life('tr'); // the parents are alive
    const kept = card(s, 'base.ad_old_90', 90);
    expect(kept).toContain('Aile sürpriz bir parti planladı');
    expect(kept).toContain('aileden biri sevinçten');
    expect(kept).not.toContain('torun');
    expect(card(s, 'care.hearing', 90)).toContain('aile bağırmaya başladı');
  });

  it('a grandchild is named only when there is one, even after the child in between has died', () => {
    const s = life('tr');
    const c = at(s, 90);
    const child = c.h.newPerson({ age: 60 });
    c.h.addRelation(child, 'child', 70);
    const grandchild = c.h.newPerson({ age: 30 });
    child.childIds = [grandchild.id];
    child.kids = 1;
    for (const r of s.player.relations) s.people[r.personId].deathYear = s.year - 1;
    expect(card(s, 'care.hearing', 90)).toContain('aile bağırmaya başladı');
    s.player.ext = { ...s.player.ext, base_elder: { gk: [{ n: grandchild.firstName, g: 'female', by: s.year - 30, p: child.id, id: grandchild.id }], memoir: 0 } };
    expect(card(s, 'base.ad_old_90', 90)).toContain('bir torunun sevinçten');
    grandchild.deathYear = s.year - 1;
    expect(card(s, 'base.ad_old_90', 90)).not.toMatch(FAMILY);
  });

  it('the founder’s story is told by the player when nobody else is left', () => {
    for (const lang of ['tr', 'en'] as const)
      for (const friend of [true, false])
        for (const id of ['base.anc_founder', 'base.anc_grave', 'base.anc_saying', 'base.anc_rich_name']) {
          const s = alone(lang, friend, 70);
          s.dynasty.generation = 2;
          s.dynasty.lives = [
            { personId: 'x1', name: 'Ali Baba', gender: 'male', birthYear: s.year - 160, deathYear: s.year - 90, age: 70, city: 'İzmir', career: 'Teacher', cause: 'old age', generation: 1, children: 1, grandchildren: 1, netWorth: 9_000_000, legacy: 0, finalWords: 'Keep the kettle on.' },
          ];
          for (const v of [0, 1])
            for (let n = 0; n < 6; n++) {
              s.rng = 1000 * n + 7; // both sides of the risky choice
              expect(card(s, id, 70, { ai: 0, fv: v, nt: v, sy: n % 3, pv: 2 }).match(KIN)?.[0], `${lang} ${id} ${v}`).toBeUndefined();
            }
        }
  });
});

describe('#46 bayram and the spelling bee stay where they belong', () => {
  const HOLIDAY: [string, number, Record<string, string | number>?][] = [
    ['base.job_nurse_holiday_shift', 30],
    ['base.job_vet_old_cat_bill', 40],
    ['base.job_factory_holiday_order', 40],
    ['base.job_retail_cuts', 40],
    ['base.job_postal_parcel_mountain', 40],
    ['base.job_call_center_aunt', 30],
    ['lin.recipe_war', 40],
    ['lin.family_loan', 40],
  ];
  it('no bayram for a family that does not keep it; the same cards keep it in Türkiye', () => {
    for (const [id, age] of HOLIDAY) {
      expect(card(life('tr', 'tr'), id, age), id).toMatch(/bayram/i);
      for (const country of ['fr', 'jp', 'us']) expect(card(life('tr', country), id, age), `${id} ${country}`).not.toMatch(/bayram/i);
      expect(card(life('en', 'fr'), id, age), id).not.toMatch(/bayram/i);
    }
  });

  it('a Turkish family abroad keeps bayram at home; the workplace follows the country', () => {
    const s = life('tr', 'de');
    s.dynasty.roots = { countryId: 'tr', city: 'İzmir', generation: 0 };
    expect(card(s, 'lin.recipe_war', 40)).toContain('bayram');
    expect(card(s, 'base.job_nurse_holiday_shift', 30)).toContain('resmî tatildeki nöbetini');
  });

  it('the hire car, the heirloom’s evening and the family table', () => {
    const s = life('tr', 'fr');
    expect(card(s, 'base.hlm_holiday_out', 40, { hid: s.dynasty.heirlooms[0].uid })).toMatch(/yılbaşı geleneği.*Her yılbaşı bir akşamlığına/s);
    const visit = PACKS.flatMap((p) => p.events).find((e) => e.choices?.some((x) => x.id === 'hire' && words(at(life('tr', 'tr'), 40), x.label) === 'Bayramda araba kirala'))!;
    expect(words(at(s, 40), visit.choices!.find((x) => x.id === 'hire')!.label)).toBe('Tatilde araba kirala');
  });

  it('a spelling bee where English is spoken, a school quiz elsewhere', () => {
    for (const country of ['us', 'uk', 'ca']) {
      expect(card(life('en', country), 'base.kd_spelling_bee', 10)).toContain('spelling bee');
      expect(card(life('tr', country), 'base.kd_spelling_bee', 10)).toContain('Heceleme yarışması');
    }
    for (const country of ['tr', 'jp', 'fr', 'de']) {
      expect(card(life('en', country), 'base.kd_spelling_bee', 10)).not.toMatch(/spell|letter|sentence/i);
      expect(card(life('tr', country), 'base.kd_spelling_bee', 10)).not.toMatch(/yazım|hecele|harf/i);
    }
  });
});

describe('#47 one call to the parents', () => {
  const calls = (s: GameState) => {
    const c = makeCtx(s);
    return PACKS.filter((p) => s.enabledPacks.includes(p.id))
      .flatMap((p) => p.activities ?? [])
      .filter((a) => /ara$/.test(words(c, a.label)) && /anne|baba|ebeveyn/i.test(words(c, a.label)) && (!a.available || a.available(c)));
  };
  /** Gains of one call: closeness to each parent and happiness. */
  function gain(s: GameState) {
    s.player.stats.happiness = 50;
    const ps = s.player.relations.filter((r) => r.kind === 'mother' || r.kind === 'father');
    for (const r of ps) r.closeness = 40;
    const line = calls(s)[0].run(makeCtx(s)) as string;
    return { line, closer: ps.map((r) => r.closeness - 40), happier: s.player.stats.happiness - 50 };
  }
  it('is listed once with the Care pack on, and does what the two calls did', () => {
    const care = life('tr', 'tr', ['pack.care']);
    at(care, 40);
    const base: GameState = JSON.parse(JSON.stringify(care)); // the same family, without the pack
    base.enabledPacks = base.enabledPacks.filter((p) => p !== 'care');
    expect(calls(base).map((a) => a.id)).toEqual(['call_parents']);
    expect(calls(care).map((a) => a.id)).toEqual(['call_parents']);
    // the written numbers land in a small range (engine/vary.ts), so the two are compared over forty years
    const mean = (s: GameState) => {
      const total = { closer: 0, happier: 0 };
      for (let i = 0; i < 40; i++) {
        s.year += 1;
        at(s, 40);
        const g = gain(s);
        total.closer += g.closer[0] / 40;
        total.happier += g.happier / 40;
      }
      return total;
    };
    const b = mean(base);
    const k = mean(care);
    expect(b.happier).toBe(0);
    expect(k.happier).toBeGreaterThan(1.4);
    expect(k.happier).toBeLessThan(2.6);
    expect(k.closer - b.closer).toBeGreaterThan(1.4);
    expect(k.closer - b.closer).toBeLessThan(2.6);
  });
  it('keeps both sets of lines in turn', () => {
    const s = life('tr', 'tr', ['pack.care']);
    const own = new Set(CARE_CALL.map(([, tr]) => tr));
    const seen = Array.from({ length: 8 }, () => {
      s.year += 1;
      at(s, 40);
      return own.has(gain(s).line);
    });
    expect(seen.filter(Boolean)).toHaveLength(4);
  });
});
