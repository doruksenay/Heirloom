import { describe, expect, it } from 'vitest';
import { choose, newGame, openEvent } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { activitiesFor, findEvent } from '../src/content/registry';
import { carsOnYear } from '../src/content/base/street-cars';
import { garagePanel, workingCar } from '../src/content/base/garage';
import { houseState } from '../src/engine/home';
import { petState } from '../src/engine/pets';
import { fameState, type FamePath } from '../src/content/fame/state';
import type { ActivityDef, Ctx, EventDef } from '../src/content/types';
import type { GameState, Lang } from '../src/engine/types';
import type { HomeTier } from '../src/engine/home';

// Playtest round 8, "life" findings: each card only comes to a life it is true for.

function start(age = 35, lang: Lang = 'tr', countryId = 'tr', seed = 7): GameState {
  const s = newGame(
    { firstName: 'Ayşe', lastName: 'Yılmaz', gender: 'female', countryId, city: countryId === 'tr' ? 'İzmir' : 'Chicago', seed },
    { entitlements: ['campus', 'fame'], settings: { themeId: 'evening', adultContent: false, sound: true, language: lang } },
  );
  s.pending = null;
  s.player.birthYear = s.year - age;
  s.player.money = 500_000;
  s.player.relations = [];
  return s;
}
const ev = (id: string): EventDef => findEvent(id)!.def;
const weightOf = (c: Ctx, d: EventDef) => (typeof d.weight === 'function' ? d.weight(c) : 1);
/** Could the yearly draw offer this event now? */
const can = (s: GameState, id: string) => {
  const d = ev(id);
  const c = makeCtx(s);
  return (d.minAge ?? 0) <= c.age && c.age <= (d.maxAge ?? 200) && (!d.when || d.when(c)) && weightOf(c, d) > 0;
};
const open = (s: GameState, id: string) => {
  s.pending = null;
  openEvent(s, ev(id));
  return s.pending!;
};
const act = (s: GameState, id: string): ActivityDef => activitiesFor(s.enabledPacks).find((a) => a.id === id)!;
const copy = (s: GameState): GameState => JSON.parse(JSON.stringify(s));
/** Everything a card can say: title, text, labels and the result of every choice, over a few seeds. */
function allText(s: GameState, id: string): string {
  const out: string[] = [];
  for (let i = 0; i < 6; i++) {
    const t = copy(s);
    t.rng = 1000 + i * 7919;
    const p = open(t, id);
    out.push(p.title, p.body, ...p.choices.map((x) => x.label));
    for (const x of p.choices.filter((y) => !y.disabled)) {
      const u = copy(t);
      const seen = u.player.log.length;
      choose(u, x.id);
      out.push(...u.player.log.slice(seen).map((l) => l.text));
    }
  }
  return out.join('\n');
}
const person = (s: GameState, kind: Parameters<Ctx['h']['addRelation']>[1], age: number, close = 60) => {
  const c = makeCtx(s);
  const p = c.h.newPerson({ age });
  c.h.addRelation(p, kind, close);
  return s.people[p.id];
};
const home = (s: GameState, tier: HomeTier, owned = false) => {
  s.player.home = { ...s.player.home, name: tier, owned };
  houseState(s.player).tier = tier;
};

describe('80: custody cards are about the child and its other parent', () => {
  const CARDS = ['base.ad_custody', 'base.ad_ex_new_partner', 'base.ad_coparent_party', 'base.ad_child_support'];
  it('no card for an ex who is not the parent, nor when the parent is unknown (adopted alone, old saves)', () => {
    const s = start(38);
    person(s, 'ex', 38);
    const kid = person(s, 'child', 8);
    for (const id of CARDS) expect(can(s, id), id).toBe(false);
    kid.coParentId = person(s, 'spouse', 39).id; // the child of the marriage
    for (const id of CARDS) expect(can(s, id), id).toBe(false);
  });
  it('picks the child of that ex, adopted together or born, and names the right ex', () => {
    const s = start(38);
    const father = person(s, 'ex', 38);
    const other = person(s, 'child', 8);
    const kid = person(s, 'child', 9);
    kid.coParentId = father.id;
    person(s, 'ex', 30); // a later ex with no children
    for (const id of CARDS)
      for (let seed = 1; seed < 9; seed++) {
        const t = copy(s);
        t.rng = seed * 7919;
        expect(can(t, id), id).toBe(true);
        open(t, id);
        expect(t.pending!.vars).toMatchObject({ kid: kid.id, ex: father.id });
        expect(t.pending!.vars!.kid).not.toBe(other.id);
      }
  });
});

describe('92, 93: addiction', () => {
  it('the talk comes from someone 16 or older', () => {
    const s = start(40);
    s.player.flags.ad_drink = s.year - 2;
    person(s, 'child', 4);
    expect(can(s, 'base.ad_intervention')).toBe(false);
    const grown = person(s, 'child', 17);
    for (let seed = 1; seed < 9; seed++) {
      const t = copy(s);
      t.rng = seed * 7919;
      open(t, 'base.ad_intervention');
      expect(t.pending!.vars!.pid).toBe(grown.id);
    }
  });
  it.each([['ad_pills', 'ad_drink'], ['ad_drink', 'ad_pills']])('a slip goes back to %s', (was, other) => {
    const s = start(40);
    s.player.flags[was] = s.year - 2;
    person(s, 'sibling', 40);
    open(s, 'base.ad_intervention');
    choose(s, 'help');
    expect(s.player.flags[was]).toBeUndefined();
    s.year += 1;
    expect(can(s, 'base.ad_relapse')).toBe(true);
    open(s, 'base.ad_relapse');
    choose(s, 'slip');
    expect(s.player.flags[was]).toBeDefined();
    expect(s.player.flags[other]).toBeUndefined();
    expect(can(s, 'base.ad_relapse')).toBe(false);
  });
  it('telling the doctor in time is not an addiction: no relapse and no anniversary', () => {
    for (const [id, pick] of [['base.ad_drink_notice', 'help'], ['base.ad_painkillers', 'doctor']]) {
      const s = start(40);
      open(s, id);
      choose(s, pick);
      s.year += 2;
      expect(can(s, 'base.ad_relapse'), id).toBe(false);
      expect(can(s, 'base.ad_sober_year'), id).toBe(false);
    }
  });
  it('the anniversary counts the real years, and has no family party without a family', () => {
    const s = start(40);
    s.player.flags.ad_sober = s.year - 2;
    s.player.flags.ad_was_drink = s.year - 2;
    expect(open(s, 'base.ad_sober_year').title).toBe('İki yıl oldu. Koca iki yıl.');
    expect(s.pending!.choices.map((x) => x.id)).toEqual(['sponsor', 'quiet']);
    s.player.flags.ad_sober = s.year - 3;
    expect(open(s, 'base.ad_sober_year').title).toBe('Üç yıl oldu. Koca üç yıl.');
    s.player.flags.ad_sober = s.year - 12;
    expect(can(s, 'base.ad_sober_year')).toBe(false);
  });
});

describe('94: a car without a licence', () => {
  it('is kept and can be sold, but not driven; the lock says why', () => {
    const s = start(45);
    s.player.jobId = 'teacher';
    s.player.ext = { ...s.player.ext, car: { tier: 4, boughtYear: s.year - 1, madeYear: s.year - 1, price: 40_000, value: 40_000, condition: 95 } };
    person(s, 'friend', 30);
    person(s, 'child', 17);
    delete s.player.flags.license;
    const c = makeCtx(s);
    const drive = act(s, 'car_drive');
    expect(drive.available!(c)).toBe(false);
    expect((drive.lockReason as (c: Ctx) => string)(c)).toBe('Önce ehliyet al');
    expect(act(s, 'car_sell').available!(c)).toBe(true);
    const cards = ['base.car_first', 'base.car_wont_start', 'base.car_accident', 'base.car_road_trip', 'base.car_teen_keys', 'base.car_parking'];
    for (const id of cards) expect(can(s, id), id).toBe(false);
    expect(workingCar(s.player)).toBeUndefined();
    expect(garagePanel(s)!.note).toContain('Ehliyetin yok');
    const mood = s.player.stats.happiness;
    carsOnYear(makeCtx(s));
    expect(s.player.stats.happiness).toBe(mood);
    s.player.flags.license = s.year;
    s.player.ext!.car = { ...(s.player.ext!.car as object), condition: 95 };
    expect(drive.available!(makeCtx(s))).toBe(true);
    for (const id of cards) expect(can(s, id), id).toBe(true);
    expect(workingCar(s.player)).toBeDefined();
    expect(garagePanel(s)!.note).not.toContain('Ehliyetin yok');
  });
});

describe('95: dorm cards', () => {
  const DORM = ['campus.a_dish_war', 'campus.a_flood', 'campus.a_noise', 'campus.a_move_off', 'campus.a_homesick', 'campus.roommate', 'campus.dorm_cooking'];
  const student = (age: number, tier: HomeTier = 'room', owned = false) => {
    const s = start(age);
    s.player.school = 'university';
    s.player.schoolYears = 1;
    s.enabledPacks = [...new Set([...s.enabledPacks, 'campus'])];
    home(s, tier, owned);
    return s;
  };
  // the game keeps the address at the family home during term, so 'parents' is a dorm student too
  it('come to a young student on their own, the family home as the address or not', () => {
    for (const s of [student(20), student(20, 'parents')]) for (const id of DORM) expect(can(s, id), id).toBe(true);
  });
  it('not at 41, married, with a child, in an own or rented home, or for one who chose a flat or relatives (tr.yurt)', () => {
    const married = student(22);
    person(married, 'spouse', 23);
    const parent = student(22);
    person(parent, 'child', 1);
    const noDorm = student(20, 'parents');
    noDorm.player.flags.uni_no_dorm = noDorm.year;
    for (const s of [student(41), married, parent, student(22, 'flat', true), student(22, 'flat'), noDorm])
      for (const id of DORM) expect(can(s, id), id).toBe(false);
  });
  it('the other student cards do not mention a dorm to someone not in one', () => {
    const s = student(20, 'parents');
    s.player.flags.uni_no_dorm = s.year;
    for (const id of ['campus.first_flat', 'campus.a_laundry', 'campus.b_last_night']) expect(allText(s, id), id).not.toMatch(/yur[td]/i);
  });
});

describe('96: the parent three hours away', () => {
  it('is never one the player still lives with; a grandparent can be', () => {
    const s = start(41);
    person(s, 'mother', 70);
    home(s, 'parents');
    expect(can(s, 'base.garage_family_visit')).toBe(false);
    const gran = person(s, 'grandparent', 90);
    open(s, 'base.garage_family_visit');
    expect(s.pending!.vars!.pid).toBe(gran.id);
    const t = start(41);
    person(t, 'mother', 70);
    home(t, 'flat');
    expect(can(t, 'base.garage_family_visit')).toBe(true);
  });
  it('nor one who moved in, or who is in a care home', () => {
    for (const flag of ['care_moved', 'care_home']) {
      const s = start(41);
      const mum = person(s, 'mother', 80);
      home(s, 'flat');
      s.player.flags[flag] = s.year;
      s.player.flags[`${flag}:${mum.id}`] = s.year;
      expect(can(s, 'base.garage_family_visit'), flag).toBe(false);
    }
  });
});

describe('97: fame cards follow the road to fame', () => {
  const star = (path: FamePath, lang: Lang, fans = 400_000, retired = false) => {
    const s = start(60, lang);
    s.enabledPacks = [...new Set([...s.enabledPacks, 'fame'])];
    Object.assign(fameState(s.player), { path: retired ? null : path, lastPath: path, fans, peakFame: 80, skill: 60 });
    person(s, 'child', 12);
    person(s, 'child', 20);
    return s;
  };
  const CARDS = [
    'fame.comeback', 'fame.x_show_cancelled', 'fame.x_copycat', 'fame.x_fan_friend', 'fame.x_child_spotlight', 'fame.x_farewell_show',
    'fame.x_documentary', 'fame.x_hall_of_fame', 'fame.pass_torch', 'fame.late_royalties', 'fame.late_masterclass', 'fame.late_fan_letter',
    'fame.late_museum', 'fame.late_old_audience', 'fame.late_health_scare',
  ];
  const MUSIC = /konser|şarkı|\bbis\b|\bturne|gitar|plakları|setlist|kulis|kıta|düet|grup arkadaş|radyo|asansör|çaldı|\bgig\b|concert|\bsongs?\b|encore|\btour\b|guitar|every record|label plans|bandmate|verse|wireless|\bsings\b/i;
  it.each(['tr', 'en'] as Lang[])('no gig, song or encore for a creator or an actor (%s)', (lang) => {
    for (const path of ['social', 'acting'] as FamePath[])
      for (const retired of [false, true])
        for (const id of CARDS) expect(allText(star(path, lang, 400_000, retired), id), `${id} ${path}`).not.toMatch(MUSIC);
    expect(allText(star('music', lang), 'fame.x_child_spotlight')).toMatch(MUSIC);
    expect(allText(star('music', lang), 'fame.comeback')).toMatch(/konser|sold out/);
  });
  it('a creator has no stage', () => {
    for (const id of CARDS) expect(allText(star('social', 'tr'), id), id).not.toMatch(/sahne/i);
  });
  it('cards that are all about music come to a musician only, retired or not', () => {
    for (const id of ['fame.late_tribute', 'fame.late_one_more', 'fame.late_copyists', 'fame.late_garden_gig', 'fame.late_anniversary_release'])
      for (const retired of [false, true]) {
        expect(can(star('music', 'tr', 400_000, retired), id), id).toBe(true);
        for (const path of ['social', 'acting'] as FamePath[]) expect(can(star(path, 'tr', 400_000, retired), id), id).toBe(false);
      }
  });
});

describe('98: pet cards fit the pet, the child and the home', () => {
  const pet = (s: GameState, kind: string, age: number, id = `${kind}${age}`) => {
    petState(s.player).pets.push({ id, kind, name: 'Boncuk', num: 1, birthYear: s.year - age, closeness: 60, lifespan: 14, alive: true } as never);
    return id;
  };
  it('the old pet is the one that is old', () => {
    const s = start(35);
    pet(s, 'fish', 0);
    pet(s, 'dog', 1);
    expect(can(s, 'base.petm_senior')).toBe(false);
    const old = pet(s, 'dog', 12);
    for (let seed = 1; seed < 12; seed++) {
      const t = copy(s);
      t.rng = seed * 7919;
      open(t, 'base.petm_senior');
      expect(t.pending!.vars!.pet).toBe(old);
    }
  });
  it('a fish is not taken along on a trip and has no fur to keep from the candle', () => {
    const s = start(35);
    pet(s, 'fish', 1);
    for (const id of ['base.petm_sitter', 'base.petm_birthday', 'base.petm_senior']) expect(can(s, id), id).toBe(false);
  });
  it('the child who promised to walk the dog is 5 to 17', () => {
    for (const [age, ok] of [[1, false], [25, false], [9, true]] as const) {
      const s = start(50);
      pet(s, 'dog', 3);
      person(s, 'child', age);
      expect(can(s, 'base.petm_kid_walk'), String(age)).toBe(ok);
    }
  });
  it('a vegetable patch and a garden gate need a garden', () => {
    const s = start(35);
    pet(s, 'rabbit', 2);
    home(s, 'flat');
    expect(can(s, 'base.petm_rabbit_garden')).toBe(false);
    expect(open(s, 'base.pet_runaway').body).not.toContain('bahçe');
    home(s, 'house', true);
    expect(can(s, 'base.petm_rabbit_garden')).toBe(true);
    expect(open(s, 'base.pet_runaway').body).toContain('bahçe');
  });
});

describe('small texts', () => {
  it('T5-08: the dog in the next bed is Paşa only in Türkiye', () => {
    expect(allText(start(40), 'base.ad_hospital_roommate')).toContain('Paşa');
    expect(allText(start(40, 'tr', 'us'), 'base.ad_hospital_roommate')).not.toContain('Paşa');
  });
  it('T4-11: someone single is told there is no partner, a couple that it is not possible', () => {
    const s = start(47);
    const badge = () => open(s, 'base.no_heir').choices.find((x) => x.id === 'try')!;
    expect(badge()).toMatchObject({ disabled: true, badge: 'No partner' });
    person(s, 'spouse', 50);
    expect(badge()).toMatchObject({ disabled: true, badge: 'Not possible for you two' });
  });
  it('T4-12: a single parent has nobody to take turns with', () => {
    const s = start(35);
    person(s, 'child', 0);
    expect(open(s, 'base.ad_newborn_nights').choices.map((x) => x.id)).not.toContain('shifts');
    person(s, 'spouse', 35);
    expect(open(s, 'base.ad_newborn_nights').choices.map((x) => x.id)).toContain('shifts');
  });
});
