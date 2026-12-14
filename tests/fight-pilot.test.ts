import { describe, expect, it } from 'vitest';
import { ageUp, choose, continueAsChild, doActivity, finishLife, newGame, openEvent } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { findEvent } from '../src/content/registry';
import { cashStatements } from '../src/engine/cash-ledger';
import { bestTactic, campFee, fightOnInherit, fightSchedule, matchup, roundOdds, REASON } from '../src/content/base/fight';
import { conditioning, fightCondition, fightTraining } from '../src/content/base/fight-condition';
import { conditioning as fitnessConditioning, injuryRisk, peekFitness } from '../src/content/base/fitness-state';
import { fightLegacyOf, fightOf, peekFight, CHAMP, RANKED, type Bout, type Style } from '../src/content/base/fight-state';
import type { GameState, Lang, Profile } from '../src/engine/types';

// Boxer pilot (2026-12-14): opponent profiles, preparation, conditioning, the explanation after a fight, and the
// family's fight story. The older career tests stay in tests/fight.test.ts.

const profile = (language: Lang): Profile => ({ entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language } });
const fighter = (lang: Lang = 'en', level = 1, seed = 7, age = 26): GameState => {
  const s = newGame({ firstName: 'Deniz', lastName: 'Kaya', gender: 'male', countryId: 'tr', city: 'Mersin', seed }, profile(lang));
  s.year = s.player.birthYear + age;
  s.player.school = null;
  s.player.stats.health = 90;
  s.player.money = 2_000_000;
  makeCtx(s).h.setJob('boxer');
  s.player.jobLevel = level;
  const f = fightOf(s.player);
  f.disc = 'boxing';
  f.skill = 70;
  f.talent = 90;
  f.next = s.year;
  if (level === RANKED) f.rank = 5;
  return s;
};
const clone = (s: GameState): GameState => JSON.parse(JSON.stringify(s));
const openCard = (s: GameState, style?: Style) => {
  openEvent(s, findEvent('base.job_fx_card')!.def);
  if (style !== undefined) peekFight(s.player)!.bout!.opp.style = style;
};
/** Plays the rounds with one fixed tactic, or the corner's call. */
const playRounds = (s: GameState, t?: 'press' | 'box' | 'guard') => {
  let guard = 0;
  while (s.pending?.eventId === 'base.job_fx_round' && guard++ < 6) {
    const tip = peekFight(s.player)!.bout!.tip;
    choose(s, t ?? tip);
  }
};

describe('boxer pilot: opponents and tactics', () => {
  it('no tactic is best against every profile, and the puncher changes plan in the last round', () => {
    const early = ([0, 1, 2] as Style[]).map((st) => bestTactic(st, false));
    expect(new Set(early).size).toBe(3);
    expect(bestTactic(0, false)).toBe('box'); // fast: keep the distance, score
    expect(bestTactic(1, false)).toBe('press'); // durable but slow: pressure
    expect(bestTactic(2, false)).toBe('guard'); // puncher: survive early
    expect(bestTactic(2, true)).toBe('press'); // ... then walk them down
    // every tactic is wrong against at least one profile
    for (const t of ['press', 'box', 'guard'] as const) expect(([0, 1, 2] as Style[]).some((st) => matchup(st, t, false).p < 0), t).toBe(true);
  });

  it('the same fighter has different odds with the same tactic against different profiles', () => {
    const s = fighter();
    const c = makeCtx(s);
    const st = fightOf(s.player);
    const b = (style: Style): Bout => ({ kind: 'pro', opp: { nick: 0, sur: 0, style, skill: 60, w: 5, l: 1 }, usd: 5000, round: 1, rounds: 3, me: 0, them: 0, hurt: 0, dealt: 0, tip: 'box', note: -1, gas: 70 });
    expect(roundOdds(c, st, b(1), 'press')).toBeGreaterThan(roundOdds(c, st, b(0), 'press') + 0.2);
    expect(roundOdds(c, st, b(0), 'box')).toBeGreaterThan(roundOdds(c, st, b(1), 'box'));
  });

  it('following the plan beats pressing every round, over many seeded fights', () => {
    let plan = 0;
    let press = 0;
    for (let seed = 1; seed <= 60; seed++) {
      for (const mode of ['plan', 'press'] as const) {
        const s = fighter('en', 1, seed);
        openCard(s, (seed % 3) as Style);
        peekFight(s.player)!.bout!.opp.skill = 70;
        choose(s, mode === 'plan' ? 'spar' : 'fight');
        playRounds(s, mode === 'press' ? 'press' : undefined);
        const f = peekFight(s.player)!;
        if (mode === 'plan') plan += f.w;
        else press += f.w;
      }
    }
    expect(plan).toBeGreaterThan(press + 8);
  });

  it('the result says why, in both languages, with the same rolls', () => {
    const logs: Record<Lang, string> = { en: '', tr: '' };
    const recs: Record<Lang, string> = { en: '', tr: '' };
    for (const lang of ['en', 'tr'] as Lang[]) {
      const s = fighter(lang, 1, 5);
      openCard(s, 1);
      expect(s.pending!.body).toMatch(lang === 'tr' ? /Profil: (Hızlı teknisyen|Dayanıklı ama yavaş|Ağır yumruklu) \(.*kondisyonun: / : /Profile: (Fast and technical|Durable but slow|Heavy puncher) \(.*conditioning: /);
      choose(s, 'fight');
      playRounds(s, 'press');
      recs[lang] = JSON.stringify(peekFight(s.player));
      logs[lang] = s.player.log.slice(-3).map((e) => e.text).join(' ');
    }
    expect(recs.tr).toBe(recs.en);
    expect(logs.en).toMatch(/Why you (won|lost):|draw/);
    expect(logs.tr).toMatch(/Neden (kazandın|kaybettin):|Berabere/);
    expect(logs.tr).not.toMatch(/\b(the|you|and|your)\b/);
    for (const r of REASON) expect(r.t[1]).not.toMatch(/\b(the|you|and|your)\b/);
  });
});

describe('boxer pilot: preparation, money and saves', () => {
  it('a camp fee and the purse are each booked once, under work payments', () => {
    const s = fighter('en', 1, 9);
    openCard(s, 0);
    const fee = campFee(makeCtx(s));
    const before = s.player.money;
    const earned = fightOf(s.player).earned;
    choose(s, 'spar');
    expect(s.player.money).toBe(before - fee);
    playRounds(s);
    expect(s.pending).toBeFalsy();
    const f = peekFight(s.player)!;
    const purse = f.earned - earned;
    expect(purse).toBeGreaterThan(0);
    expect(s.player.money).toBe(before - fee + purse);
    const row = cashStatements(s)[0].rows.filter((r) => r.key === 'work');
    expect(row.reduce((a, r) => a + r.amount, 0)).toBe(purse - fee);
    // the fight is over: nothing pays twice
    const after = s.player.money;
    choose(s, 'press');
    expect(s.player.money).toBe(after);
  });

  it('the usual camp is free; a conditioning camp fills the tank for the late rounds', () => {
    const s = fighter('en', 1, 3);
    openCard(s);
    const before = s.player.money;
    const s2 = clone(s);
    choose(s, 'fight');
    expect(s.player.money).toBe(before);
    expect(peekFight(s.player)!.bout!.gas).toBe(fightCondition(s.player, s.year).value);
    choose(s2, 'cardio');
    const g2 = peekFight(s2.player)!.bout!.gas!;
    expect(Math.abs(g2 - fightCondition(s2.player, s2.year).value)).toBeGreaterThanOrEqual(10);
  });

  it('a save in the middle of a fight loads and ends the same way', () => {
    const s = fighter('tr', RANKED, 21);
    openCard(s);
    choose(s, 'cardio');
    choose(s, peekFight(s.player)!.bout!.tip);
    const loaded = clone(s);
    playRounds(s);
    playRounds(loaded);
    expect(JSON.stringify(loaded.player.ext)).toBe(JSON.stringify(s.player.ext));
    expect(loaded.player.money).toBe(s.player.money);
    expect(loaded.player.log.slice(-2)).toEqual(s.player.log.slice(-2));
  });

  it('an older save caught mid-fight (no prep, gas or reasons) still finishes cleanly', () => {
    const s = fighter('en', 1, 4);
    openCard(s);
    choose(s, 'fight');
    const b = peekFight(s.player)!.bout!;
    delete b.prep;
    delete b.gas;
    delete b.why;
    delete b.lastWhy;
    const old = clone(s);
    playRounds(old);
    expect(old.pending).toBeFalsy();
    expect(old.player.log[old.player.log.length - 1].text).not.toMatch(/undefined|NaN/);
    expect(Number.isFinite(old.player.money)).toBe(true);
  });
});

describe('boxer pilot: conditioning adapter (fitness schema v1)', () => {
  it('reads p.ext.fitness when it is there, and falls back to health and age when it is not', () => {
    const s = fighter();
    const p = s.player;
    makeCtx(s).h.setJob(null);
    const base = conditioning(p, s.year);
    expect(base.value).toBe(Math.round(90 * 0.55 + 10));
    expect(base.injured).toBe(false);
    p.ext = { ...(p.ext ?? {}), fitness: { kond: 80, load: 2, streak: 3, yr: s.year, n: 3, spent: 0, won: 0 } };
    const fit = conditioning(p, s.year);
    expect(fit.value).toBe(80);
    expect(fit.readiness).toBe(6);
    expect(fit.regular).toBe(true);
    (p.ext.fitness as Record<string, unknown>).injury = { kind: 'tear', until: s.year + 1 };
    (p.ext.fitness as Record<string, unknown>).load = 9;
    const hurt = conditioning(p, s.year);
    expect(hurt.injured).toBe('tear');
    expect(hurt.overloaded).toBe(true);
    expect(hurt.readiness).toBe(6 - 3 - 8);
  });

  it('a fighter without a fitness record counts the daily training', () => {
    const s = fighter();
    expect(fightCondition(s.player, s.year).value).toBe(conditioning(s.player, s.year).value + 15);
  });
});

describe('boxer pilot: the family remembers the night', () => {
  const champion = (lang: Lang) => {
    for (let seed = 1; seed < 60; seed++) {
      const s = fighter(lang, RANKED, seed);
      Object.assign(fightOf(s.player), { skill: 99, talent: 99, rank: 2 });
      openCard(s);
      choose(s, 'spar');
      playRounds(s);
      if (s.player.jobLevel === CHAMP) return s;
    }
    throw new Error('no champion in 60 seeds');
  };

  it('a title win is the night of the career, and the belt story names the opponent', () => {
    const s = champion('en');
    const n = peekFight(s.player)!.night!;
    expect(n.kind).toBe('title');
    expect(n.score).toBe(5);
    const belt = s.dynasty.heirlooms.find((h) => /belt/.test(h.name))!;
    expect(belt.story.join(' ')).toMatch(/against "/);
  });

  for (const lang of ['en', 'tr'] as Lang[]) {
    it(`the heir inherits the story and hears it as a child (${lang})`, () => {
      const s = champion(lang);
      const prev = s.player;
      const kid = newGame({ firstName: 'Ece', lastName: 'Kaya', gender: 'female', countryId: 'tr', city: 'Mersin', seed: 99 }, profile(lang));
      kid.lang = lang;
      const line = fightOnInherit(prev, kid.player, { ...s, lang } as GameState);
      expect(line).toMatch(lang === 'tr' ? /kemeri/ : /belt/);
      const legacy = fightLegacyOf(kid.player);
      expect(legacy.length).toBe(1);
      expect(legacy[0].night?.kind).toBe('title');
      // the story is plain data on the heir: a save keeps it
      const saved = clone(kid);
      expect(fightLegacyOf(saved.player)).toEqual(legacy);
      saved.year = saved.player.birthYear + 9;
      expect(fightSchedule(makeCtx(saved), null)).toBe('base.fx_family_story');
      openEvent(saved, findEvent('base.fx_family_story')!.def);
      const body = saved.pending!.body;
      expect(body).toMatch(/Deniz/);
      if (lang === 'tr') expect(body).not.toMatch(/\b(the|you|and|your)\b/);
      choose(saved, 'learn');
      expect(peekFight(saved.player)?.disc).toBe('boxing');
      // told once
      expect(fightSchedule(makeCtx(saved), null)).not.toBe('base.fx_family_story');
    });
  }

  it('through the real hand-over: the champion dies, the child heir is told the story at the right age', () => {
    const s = champion('tr');
    const c = makeCtx(s);
    const kid = c.h.newPerson({ age: 5, lastName: s.player.lastName });
    c.h.addRelation(kid, 'child', 80);
    finishLife(s);
    continueAsChild(s, kid.id);
    expect(s.player.id).toBe(kid.id);
    expect(s.player.log.some((e) => /ring hikâyesini sana bıraktı/.test(e.text))).toBe(true);
    let told = false;
    for (let y = 0; y < 12 && !told; y++) {
      ageUp(s);
      let guard = 0;
      while (s.pending && guard++ < 6) {
        if (s.pending.eventId === 'base.fx_family_story') {
          told = true;
          expect(s.pending.body).toMatch(/Deniz/);
          choose(s, 'keep');
        } else choose(s, s.pending.choices.find((x) => !x.disabled)!.id);
      }
    }
    expect(told).toBe(true);
    const age = s.year - s.player.birthYear;
    expect(age).toBeGreaterThanOrEqual(8);
    expect(age).toBeLessThanOrEqual(14);
  });

  it('a family with no fighter has no story to tell', () => {
    const kid = newGame({ firstName: 'Ece', lastName: 'Kaya', gender: 'female', countryId: 'tr', city: 'Mersin', seed: 5 }, profile('en'));
    const s = fighter();
    makeCtx(s).h.setJob(null);
    delete (s.player.ext as Record<string, unknown>).fight;
    expect(fightOnInherit(s.player, kid.player, s)).toBeUndefined();
    expect(fightLegacyOf(kid.player)).toEqual([]);
    kid.year = kid.player.birthYear + 9;
    expect(fightSchedule(makeCtx(kid), null)).toBeNull();
  });
});

describe('fitness + boxing integration: one conditioning model', () => {
  it('the fight career reads the fitness pilot\'s conditioning, not a copy', () => {
    expect(conditioning).toBe(fitnessConditioning);
  });

  it('a hard camp books its load once, in the fitness record, starting from what the fighter walked in with', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const s = fighter('en', 1, seed);
      const walkIn = fightCondition(s.player, s.year).value;
      expect(peekFitness(s.player)).toBeUndefined();
      doActivity(s, 'fx_camp');
      const fx = peekFitness(s.player)!;
      expect(fx.load).toBe(3); // the camp's load, once
      expect(fx.n).toBe(1);
      expect(fx.kond).toBeGreaterThanOrEqual(walkIn); // no drop when the record appears
      // the conditioning camp before the fight is a second camp: its own load, once more
      openCard(s);
      choose(s, 'cardio');
      expect(peekFitness(s.player)!.load).toBe(6);
      const k = fightCondition(s.player, s.year);
      expect(k.fatigue).toBe(6);
      expect(k.overloaded).toBe(true); // 26-year-old: load cap 5
    }
  });

  it('a fighter\'s year books the daily training as two gym sessions, and that becomes a habit', () => {
    const s = fighter('en', 1, 5, 22);
    s.player.money = 2_000_000;
    const until = s.year + 3;
    for (let guard = 0; s.year < until && !s.dead && guard < 200; guard++) {
      if (s.pending) choose(s, s.pending.choices.find((x) => !x.disabled)!.id);
      else ageUp(s);
    }
    expect(s.player.jobId).toBe('boxer');
    const fx = peekFitness(s.player)!;
    expect(fx).toBeDefined();
    expect(fx.yr).toBe(s.year);
    expect(fx.n).toBeGreaterThanOrEqual(2);
    expect(fx.streak).toBeGreaterThanOrEqual(1);
    expect(fightCondition(s.player, s.year).regular).toBe(fx.streak >= 2);
  });

  it('camp fatigue moves every tactic the same way; tactic and opponent profile still decide the round', () => {
    const s = fighter();
    const c = makeCtx(s);
    const st = fightOf(s.player);
    const p = s.player;
    p.ext = { ...(p.ext ?? {}), fitness: { kond: 70, load: 2, streak: 2, yr: s.year, n: 2, spent: 0, won: 0 } };
    const b = (style: Style): Bout => ({ kind: 'pro', opp: { nick: 0, sur: 0, style, skill: 66, w: 5, l: 1 }, usd: 5000, round: 1, rounds: 3, me: 0, them: 0, hurt: 0, dealt: 0, tip: 'box', note: -1, gas: 70 });
    const fresh = { fastBox: roundOdds(c, st, b(0), 'box'), fastPress: roundOdds(c, st, b(0), 'press'), tankPress: roundOdds(c, st, b(1), 'press'), tankBox: roundOdds(c, st, b(1), 'box') };
    (p.ext.fitness as Record<string, number>).load = 6; // after two camps: overloaded, readiness -3
    const tired = { fastBox: roundOdds(c, st, b(0), 'box'), fastPress: roundOdds(c, st, b(0), 'press'), tankPress: roundOdds(c, st, b(1), 'press'), tankBox: roundOdds(c, st, b(1), 'box') };
    // fatigue counted once: -3 readiness = -3/60 on every round, whatever the tactic
    for (const k of Object.keys(fresh) as (keyof typeof fresh)[]) expect(fresh[k] - tired[k]).toBeCloseTo(0.05, 5);
    // the right tactic for the profile still wins the comparison, tired or not
    for (const o of [fresh, tired]) {
      expect(o.fastBox).toBeGreaterThan(o.fastPress);
      expect(o.tankPress).toBeGreaterThan(o.tankBox);
    }
  });
});

describe('camp injury risk follows the body (Doruk, 2026-12-14)', () => {
  // a fighter after an ordinary year: the club's two sessions, as fightOnYear books them (no rng)
  const atCamp = (age: number, extraLoad = 0, strain = false) => {
    const s = fighter('tr', 1, 7, age);
    const c = makeCtx(s);
    fightTraining(c, 'gym');
    fightTraining(c, 'gym');
    const fit = peekFitness(s.player)!;
    fit.load += extraLoad;
    if (strain) fit.injury = { kind: 'strain', until: s.year + 1 };
    return injuryRisk(s.player, s.year);
  };

  it('a young, fresh boxer is hurt in a hard camp about 4% of the time (was a flat 12%)', () => {
    expect(atCamp(24)).toBeCloseTo(0.04, 5);
  });

  it('tired or injured, the same camp is clearly riskier; age adds to it', () => {
    const fresh = atCamp(24);
    expect(atCamp(24, 3)).toBeGreaterThanOrEqual(fresh * 5); // one hard session this year
    expect(atCamp(24, 0, true)).toBeGreaterThanOrEqual(fresh * 5); // a strain that has not healed
    expect(atCamp(24, 6)).toBeGreaterThan(atCamp(24, 3)); // overloaded
    expect(atCamp(24, 3, true)).toBeGreaterThan(atCamp(24, 0, true));
    expect(atCamp(38)).toBeGreaterThan(fresh);
    expect(atCamp(52)).toBeGreaterThan(atCamp(38));
  });
});
