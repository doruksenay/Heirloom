import { describe, expect, it } from 'vitest';
import { newGame } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { findEvent } from '../src/content/registry';
import { basePack } from '../src/content/base';
import { careEvents } from '../src/content/care/events';
import { careSince, placed } from '../src/content/shared/care-parent';
import { canCompete, fightActivities, fightOnYear, fightSchedule } from '../src/content/base/fight';
import { fightOf, peekFight, PRO, RANKED, CHAMP, type Disc } from '../src/content/base/fight-state';
import { activityRow } from '../src/ui/activity-rows';
import { healthTiles, healthYear } from '../src/content/health/state';
import { healthOnYear } from '../src/content/base/adult-health';
import { athleteLines } from '../src/content/base/activities-careers';
import { CAR_TIERS, CLASSIC_TIER } from '../src/content/base/street-cars';
import { cashStatements } from '../src/engine/cash-ledger';
import type { Ctx } from '../src/content/types';
import type { GameState, Lang, Person, Profile } from '../src/engine/types';

// Playtest round 7, the body: care cards, fights and injuries, addiction, prices on buttons (#60–65, #73).

const profile = (language: Lang): Profile => ({ entitlements: ['pack.care'], settings: { themeId: 'evening', language, adultContent: false, sound: false } });
const life = (age: number, lang: Lang = 'tr', seed = 11): GameState => {
  const s = newGame({ firstName: 'Deniz', lastName: 'Kaya', gender: 'male', countryId: 'tr', city: 'Mersin', seed }, profile(lang));
  s.year = s.player.birthYear + age;
  s.player.school = null;
  s.player.stats.health = 90;
  s.player.money = 5_000_000;
  return s;
};
const txt = (c: Ctx, v: unknown) => (typeof v === 'function' ? (v as (c: Ctx) => string)(c) : String(v ?? ''));
const ev = (id: string) => findEvent(id)!.def;
const pick = (_c: Ctx, event: string, choice: string) => ev(event).choices!.find((x) => x.id === choice)!;
const log = (s: GameState) => s.player.log.map((l) => l.text).join('\n');
const parent = (s: GameState, kind: 'mother' | 'father'): Person => s.people[s.player.relations.find((r) => r.kind === kind)!.personId];
/** Both parents alive, 75 and 74. */
const withParents = (lang: Lang = 'tr') => {
  const s = life(45, lang);
  parent(s, 'mother').birthYear = s.year - 75;
  parent(s, 'father').birthYear = s.year - 74;
  delete parent(s, 'mother').deathYear;
  delete parent(s, 'father').deathYear;
  return s;
};
const open = (s: GameState, id: string) => {
  const c = makeCtx(s);
  ev(id).setup?.(c);
  return c;
};

describe('#60 care cards follow the parent and where they live', () => {
  it('the base card settles that parent: no more old house, night call or stairs for them', () => {
    for (const choice of ['move_in', 'care_home']) {
      const s = withParents();
      const c = open(s, 'base.parent_care');
      const id = String(c.vars.pid);
      pick(c, 'base.parent_care', choice).resolve(c);
      expect(placed(c, id), choice).toBe(true);
      const other = [parent(s, 'mother'), parent(s, 'father')].find((p) => p.id !== id)!;
      expect(placed(c, other.id), choice).toBe(false);
      other.deathYear = s.year;
      s.player.flags.care_noticed = s.year - 2;
      s.year += 2;
      const later = makeCtx(s);
      for (const e of ['care.move_in', 'care.night_call', 'care.fall', 'care.car_keys', 'care.care_home', 'care.pride']) expect(ev(e).when!(later), `${choice}: ${e}`).toBe(false);
      expect(ev('care.home_visit').when!(later)).toBe(choice === 'care_home');
      expect(ev('care.guilt').when!(later)).toBe(choice === 'care_home');
    }
  });

  it('one parent in a care home does not settle the other, before or after a death', () => {
    const s = withParents();
    const c = makeCtx(s);
    const mum = parent(s, 'mother');
    const dad = parent(s, 'father');
    s.player.flags = { care_home: s.year, [`care_home:${mum.id}`]: s.year, care_noticed: s.year, [`care_noticed:${dad.id}`]: s.year };
    expect(ev('care.night_call').when!(c)).toBe(true);
    expect(txt(open(s, 'care.night_call'), ev('care.night_call').text)).toContain('baban');
    expect(txt(open(s, 'care.fall'), ev('care.fall').title)).toBe('Baban düştü.');
    mum.deathYear = s.year;
    expect(ev('care.home_visit').when!(c)).toBe(false);
    expect(ev('care.move_in').when!(c)).toBe(true);
  });

  it('a choice touches only the parent on the card, and a move leaves the base card without them', () => {
    const s = withParents('en');
    const c = open(s, 'care.first_signs');
    const id = String(c.vars.pid);
    expect(txt(c, ev('care.first_signs').title)).toMatch(/^Your (mom|dad) repeats/);
    pick(c, 'care.first_signs', 'gently').resolve(c);
    const m = open(s, 'care.move_in');
    expect(m.vars.pid).toBe(id);
    const other = s.player.relations.find((r) => (r.kind === 'mother' || r.kind === 'father') && r.personId !== id)!;
    const before = other.closeness;
    pick(m, 'care.move_in', 'movein').resolve(m);
    expect(other.closeness).toBe(before);
    expect(open(s, 'base.parent_care').vars.pid).toBe(other.personId);
  });

  it('an older save (plain flags, nobody named) still counts for either parent', () => {
    const s = withParents();
    s.player.flags.care_home = s.year - 3;
    const c = makeCtx(s);
    expect(careSince(c, 'care_home', parent(s, 'mother').id)).toBe(3);
    expect(ev('care.home_visit').when!(c)).toBe(true);
    expect(ev('care.night_call').when!(c)).toBe(false);
  });

  it('says annen / baban, never "ebeveynin", in every card about a parent', () => {
    for (const lang of ['tr', 'en'] as Lang[]) {
      const s = withParents(lang);
      for (const e of careEvents.filter((x) => x.setup)) {
        const c = makeCtx(s);
        c.vars.pid = parent(s, 'father').id;
        const all = [txt(c, e.title), txt(c, e.text), ...e.choices!.map((x) => txt(c, x.label))].join(' ');
        expect(all, e.id).not.toMatch(/ebeveyn|your parent|undefined/i);
      }
    }
  });

  it('the goodbye fits where they lived', () => {
    const s = withParents();
    const mum = parent(s, 'mother');
    s.player.flags = { care_parent: s.year - 4, [`care_parent:${mum.id}`]: s.year - 4, care_moved: s.year - 4, [`care_moved:${mum.id}`]: s.year - 4 };
    expect(ev('care.farewell').when!(makeCtx(s))).toBe(false);
    mum.deathYear = s.year;
    expect(txt(open(s, 'care.farewell'), ev('care.farewell').title)).toBe('Annenin odası şimdi sessiz.');
  });
});

/** A fighter with a fight due this year. */
const fighter = (level = PRO, d: Disc = 'boxing', lang: Lang = 'tr', seed = 11) => {
  const s = life(26, lang, seed);
  const c = makeCtx(s);
  c.h.setJob({ boxing: 'boxer', kickboxing: 'kickboxer', mma: 'mma_fighter' }[d]);
  s.player.jobLevel = level;
  Object.assign(fightOf(s.player), { disc: d, skill: 80, talent: 98, next: s.year, w: 12, l: 1, peak: level, rank: level === RANKED ? 6 : 0 });
  return s;
};
const ill = (s: GameState, id: string, level = 2) => void ((s.player.ext ??= {}).health = { conds: [{ id, level, since: s.year }] });
const act = (id: string) => [...fightActivities, ...basePack.activities!].find((a) => a.id === id)!;

describe('#61 fight injuries are told, and stop the next fight', () => {
  it('a knockout that leaves a concussion says so in the result', () => {
    let told = 0;
    for (let seed = 1; seed <= 60 && told < 3; seed++) {
      const s = fighter(PRO, 'boxing', 'tr', seed);
      fightOf(s.player).skill = 5;
      const c = open(s, 'base.job_fx_card');
      const line = pick(c, 'base.job_fx_card', 'tuneup').resolve(c);
      const conds = (s.player.ext!.health as { conds: { id: string }[] } | undefined)?.conds ?? [];
      if (!conds.length) {
        expect(line).not.toContain('sakatlıkla');
        continue;
      }
      told++;
      expect(line).toMatch(/sakatlıkla çıktın: (beyin sarsıntısı|kırık bir kol)\./);
    }
    expect(told).toBeGreaterThan(0);
  });

  it('a serious injury locks the camp and the tournament, and says why', () => {
    const s = fighter();
    ill(s, 'broken_arm');
    expect(activityRow(act('fx_camp'), makeCtx(s))).toMatchObject({ ok: false, why: 'Kırık bir kol: önce iyileşmen gerekir' });
    const h = life(20);
    Object.assign(fightOf(h.player), { disc: 'boxing', skill: 40 });
    expect(activityRow(act('fx_tournament'), makeCtx(h))?.ok).toBe(true);
    ill(h, 'broken_arm');
    expect(activityRow(act('fx_tournament'), makeCtx(h))).toMatchObject({ ok: false, why: 'Kırık bir kol: önce iyileşmen gerekir' });
  });

  it('puts off the fight that was due and logs the reason; a mild one does not', () => {
    const s = fighter();
    expect(fightSchedule(makeCtx(s), null)).toBe('base.job_fx_card');
    ill(s, 'broken_arm', 1);
    expect(fightSchedule(makeCtx(s), null)).toBe('base.job_fx_card');
    ill(s, 'broken_arm', 3);
    const before = peekFight(s.player)!.w + peekFight(s.player)!.l + peekFight(s.player)!.d;
    fightOnYear(makeCtx(s));
    const f = peekFight(s.player)!;
    expect(f.w + f.l + f.d).toBe(before);
    expect(f.next).toBe(s.year + 1);
    expect(log(s)).toContain('kırık bir kol');
    expect(fightSchedule(makeCtx(s), null)).toBeNull();
  });
});

describe('#62 skill, quitting and tune-ups', () => {
  it('training and tournaments never lower a skill above their cap', () => {
    for (const id of ['fx_gym', 'fx_tournament']) {
      const s = life(28);
      Object.assign(fightOf(s.player), { disc: 'boxing', skill: 95, talent: 98 });
      act(id).run(makeCtx(s));
      expect(fightOf(s.player).skill, id).toBeGreaterThanOrEqual(95);
    }
  });

  it('a professional who quits retires as a fighter; an amateur just leaves', () => {
    const s = fighter(CHAMP);
    act('quit').run(makeCtx(s));
    expect(s.player.jobId).toBeNull();
    expect(peekFight(s.player)).toMatchObject({ retired: s.year, why: 'top' });
    expect(canCompete(makeCtx(s))).toBe(false);
    const am = fighter(0);
    Object.assign(fightOf(am.player), { w: 0, l: 0, peak: 0 });
    act('quit').run(makeCtx(am));
    expect(peekFight(am.player)!.retired).toBeUndefined();
    expect(canCompete(makeCtx(am))).toBe(true);
  });

  it('an older save that quit as a professional gets no amateur offer', () => {
    const s = fighter(CHAMP);
    s.player.jobId = null;
    expect(canCompete(makeCtx(s))).toBe(false);
    expect(act('fx_tournament').available!(makeCtx(s))).toBe(false);
  });

  it('a tune-up win neither opens the rankings nor moves in them', () => {
    for (const level of [PRO, RANKED]) {
      let wins = 0;
      for (let seed = 1; seed <= 12; seed++) {
        const s = fighter(level, 'mma', 'en', seed);
        const c = open(s, 'base.job_fx_card');
        const line = pick(c, 'base.job_fx_card', 'tuneup').resolve(c);
        if (peekFight(s.player)!.w !== 13) continue;
        wins++;
        expect(s.player.jobLevel).toBe(level);
        expect(line).not.toMatch(/rankings|number/);
        if (level === RANKED) expect(peekFight(s.player)!.rank).toBe(6);
      }
      expect(wins).toBeGreaterThan(3);
    }
  });
});

describe('#63–65 doctor, addiction, prices', () => {
  it('medication through the public GP is open without money', () => {
    const s = life(20);
    s.player.money = 0;
    ill(s, 'anxiety', 1);
    const c = open(s, 'hl.treat');
    expect(pick(c, 'hl.treat', 'meds').requires!(c)).toBe(true);
    expect(pick(c, 'hl.treat', 'therapy').requires!(c)).toBe(false);
  });

  it('an addiction shows in Details, in the log now and then without repeating, and in the bank by name', () => {
    for (const [flag, word] of [['ad_drink', 'Alkol'], ['ad_pills', 'Ağrı kesici']] as const) {
      const s = life(40);
      const from = s.year;
      s.player.flags[flag] = from;
      expect(healthTiles(s)).toContainEqual({ label: 'Bağımlılık', value: word });
      const n = s.player.log.length;
      for (let y = 1; y <= 25; y++) {
        s.year = from + y;
        const was = s.player.money;
        healthOnYear(makeCtx(s));
        expect(was - s.player.money).toBeGreaterThan(0);
        if (y === 1) expect(s.player.log.length).toBe(n + 1);
      }
      const lines = s.player.log.slice(n).map((l) => l.text);
      expect(lines.length).toBeGreaterThan(3);
      expect(lines.length).toBeLessThan(10);
      expect(new Set(lines).size).toBe(lines.length);
      expect(cashStatements(s)[0].rows.map((r) => r.label)).toContain('Bağımlılık gideri');
    }
    expect(healthTiles(life(40))).toEqual([]);
  });

  it('the big payments carry their amount on the button', () => {
    const s = withParents();
    const c = open(s, 'base.parent_care');
    expect(txt(c, pick(c, 'base.parent_care', 'move_in').label)).toContain('72.000');
    expect(txt(c, pick(c, 'base.parent_care', 'care_home').label)).toContain('324.000');
    expect(txt(c, pick(c, 'base.fx_after', 'gym').label)).toContain('540.000');
  });
});

describe('#73 small texts and limits', () => {
  it('the classic coupé names no decade', () => {
    expect(CAR_TIERS[CLASSIC_TIER].en + CAR_TIERS[CLASSIC_TIER].tr).not.toMatch(/\d/);
  });

  it('a footballer reads several lines before a season or an injury line comes back', () => {
    for (const list of Object.values(athleteLines)) expect(list.length).toBeGreaterThanOrEqual(4);
  });

  it('no news of a high blood pressure or cholesterol already on record', () => {
    for (const [id, e] of [['hypertension', 'base.ad_blood_pressure'], ['cholesterol', 'base.ad_cholesterol']]) {
      const s = life(60);
      expect(ev(e).when!(makeCtx(s)), e).toBe(true);
      ill(s, id, 1);
      expect(ev(e).when!(makeCtx(s)), e).toBe(false);
    }
  });

  it('skiing and the trek ask for a body that can do them; the shirt with the palm tree stays off the slopes', () => {
    const at = (age: number, health: number) => {
      const s = life(age);
      s.player.stats.health = health;
      const c = makeCtx(s);
      return (id: string) => !pick(c, 'base.lz_holiday', id).hidden!(c);
    };
    expect(at(92, 28)('ski')).toBe(false);
    expect(at(92, 80)('trek')).toBe(false);
    expect(at(50, 20)('ski')).toBe(false);
    expect(at(50, 80)('ski')).toBe(true);
    expect(at(92, 28)('beach')).toBe(true);
    for (let seed = 1; seed <= 120; seed++) {
      const c = makeCtx(life(40, 'tr', seed));
      expect(pick(c, 'base.lz_holiday', 'ski').resolve(c)).not.toMatch(/palmiye|güneşte uyuyakaldın|karides/);
    }
  });

  it('kickboxing and MMA do not explain a fight in boxing words', () => {
    for (const d of ['kickboxing', 'mma'] as Disc[]) {
      const s = fighter(PRO, d);
      const f = fightOf(s.player);
      for (const lastWhy of [0, 4, 10]) {
        f.bout = { kind: 'pro', opp: { nick: 0, sur: 0, style: 0, skill: 50, w: 1, l: 1 }, usd: 1000, round: 2, rounds: 3, me: 1, them: 0, hurt: 0, dealt: 0, tip: 'box', note: 0, lastWhy };
        expect(txt(makeCtx(s), ev('base.job_fx_round').text)).not.toMatch(/cebin|Ceplerin|boks yaptın/);
      }
    }
  });

  it('burnout outside work needs a job', () => {
    const onset = 'iş yerinin önünde';
    let withJob = 0;
    for (const job of [null, 'accountant']) {
      for (let seed = 1; seed <= 900; seed++) {
        const s = life(45, 'tr', seed);
        s.player.stats.health = 20;
        s.player.jobId = job;
        healthYear(makeCtx(s));
        if (!log(s).includes(onset)) continue;
        expect(job, `seed ${seed}`).not.toBeNull();
        withJob++;
      }
    }
    expect(withJob).toBeGreaterThan(0);
  });
});
