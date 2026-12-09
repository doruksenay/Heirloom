import { describe, expect, it } from 'vitest';
import { ageUp, choose, continueAsChild, frailtyRisk, newGame, passTorch, playerMortality } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { kidMilestonesOnYear } from '../src/content/base/kid-milestones';
import type { GameState, Profile } from '../src/engine/types';

const free: Profile = { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true } };

function withMarriedChild(seed: number, lang: 'en' | 'tr') {
  const s = newGame({ firstName: 'Sena', lastName: 'Ateş', gender: 'female', countryId: lang === 'tr' ? 'tr' : 'us', city: 'Samsun', seed }, { ...free, settings: { ...free.settings, language: lang } });
  s.player.birthYear = s.year - 66;
  const c = makeCtx(s);
  const kid = c.h.newPerson({ age: 30, gender: 'male', lastName: s.dynasty.familyName });
  kid.stats.health = 90;
  c.h.addRelation(kid, 'child', 80);
  kidMilestonesOnYear(makeCtx(s)); // the fallback wedding: "Your son X married Y."
  return { s, kid };
}

describe('playtest round 2 fixes', () => {
  it('the heir keeps the spouse the log named (P1)', () => {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      for (const lang of ['en', 'tr'] as const) {
        const { s, kid } = withMarriedChild(seed, lang);
        const named = kid.partnerName!;
        expect(named).toBeTruthy();
        const line = s.player.log.map((l) => l.text).find((t) => t.includes(named));
        expect(line).toBeTruthy();
        expect(passTorch(s, kid.id)).toBe(true);
        continueAsChild(s, kid.id);
        const rel = s.player.relations.find((r) => r.kind === 'spouse' || r.kind === 'partner');
        expect(rel).toBeTruthy();
        expect(s.people[rel!.personId].firstName).toBe(named);
      }
    }
  });

  it('an heir the family never saw marry carries on single (no stranger spouse)', () => {
    const s = newGame({ firstName: 'Sena', lastName: 'Ateş', gender: 'female', countryId: 'tr', city: 'Samsun', seed: 3 }, free);
    s.player.birthYear = s.year - 66;
    const c = makeCtx(s);
    const kid = c.h.newPerson({ age: 22, gender: 'female', lastName: s.dynasty.familyName });
    c.h.addRelation(kid, 'child', 80);
    expect(passTorch(s, kid.id)).toBe(true);
    continueAsChild(s, kid.id);
    expect(s.player.relations.some((r) => r.kind === 'spouse')).toBe(false);
  });

  it('health 0 is dangerous but not a death sentence, and good health adds nothing (P1)', () => {
    expect(frailtyRisk(50, 60)).toBe(0);
    expect(frailtyRisk(50, 0)).toBeGreaterThan(0.03);
    expect(frailtyRisk(50, 0, 10)).toBeGreaterThan(frailtyRisk(50, 0));
    expect(playerMortality(50, 0, 0, 10)).toBeLessThan(0.15);
    expect(frailtyRisk(10, 0)).toBe(0);
  });

  it('a worn-down body gets a wake-up call with a way back', () => {
    const s: GameState = newGame({ firstName: 'Max', lastName: 'Sterling', gender: 'male', countryId: 'us', city: 'Austin', seed: 11 }, free);
    s.player.birthYear = s.year - 45;
    s.player.stats.health = 8;
    let seen = false;
    for (let y = 0; y < 3 && !s.dead; y++) {
      ageUp(s);
      if (s.pending?.eventId === 'hl.wakeup') {
        seen = true;
        const before = s.player.stats.health;
        choose(s, 'habits');
        expect(s.player.stats.health).toBeGreaterThan(before + 10);
        break;
      }
      while (s.pending) choose(s, s.pending.choices.find((c) => !c.disabled)!.id);
    }
    expect(seen).toBe(true);
  });

  it('English text never carries a Turkish suffix (P1: "Hannah\'nın grandmother")', { timeout: 120_000 }, () => {
    const bad = /\p{L}'(n[ıiuü]n|[ıiuü]n|y[ıiuü]|y[ae]|[dt][ae]|[dt][ae]n|y?l[ae])\b/u;
    const hits: string[] = [];
    for (let i = 0; i < 40; i++) {
      const s = newGame({ firstName: 'Hannah', lastName: 'Kaya', gender: i % 2 ? 'female' : 'male', countryId: i % 3 ? 'tr' : 'us', city: 'Bursa', seed: 900 + i }, { ...free, settings: { ...free.settings, language: 'en' } });
      for (let y = 0; y < 90 && !s.dead; y++) {
        ageUp(s);
        let g = 0;
        while (s.pending && g++ < 6) choose(s, s.pending.choices.filter((c) => !c.disabled)[y % 2 ? 0 : s.pending.choices.filter((c) => !c.disabled).length - 1].id);
      }
      for (const l of s.player.log) if (bad.test(l.text)) hits.push(l.text);
    }
    expect(hits.slice(0, 5)).toEqual([]);
  });
});
