import { describe, expect, it } from 'vitest';
import { ageUp, continueAsChild, finishLife, lastYearMoney, newGame } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { cashStatements } from '../src/engine/cash-ledger';
import { currentTier, houseState } from '../src/engine/home';
import { findEvent } from '../src/content/registry';
import type { GameState, Lang } from '../src/engine/types';

// Playtest round 7, #59: the parents' home once both parents are gone, and the landlord card there; #73 (S2-12).

const start = (seed: number, lang: Lang = 'tr', age = 40): GameState => {
  const s = newGame(
    { firstName: 'Ada', lastName: 'Kaya', gender: 'female', countryId: 'tr', city: 'Mersin', seed },
    { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language: lang } },
  );
  s.pending = null;
  s.player.birthYear = s.year - age;
  s.player.school = null;
  s.player.education = 'highschool';
  s.player.jobId = 'barista';
  s.player.money = 20_000;
  s.player.stats.health = 90;
  return s;
};
const parentsGone = (s: GameState) => {
  for (const r of s.player.relations) if (r.kind === 'mother' || r.kind === 'father') s.people[r.personId].deathYear = s.year;
};
const year = (s: GameState) => {
  s.pending = null;
  s.player.stats.health = 90;
  ageUp(s);
};

describe('the family home without the parents', () => {
  for (const lang of ['tr', 'en'] as Lang[])
    it(`the lease passes to the player at the same cost, with one line (${lang})`, () => {
      const s = start(5, lang);
      for (const r of s.player.relations) if (s.people[r.personId]) s.people[r.personId].stats.health = 100;
      year(s);
      expect(currentTier(s.player)).toBe('parents');
      expect(lastYearMoney(s.player)!.parentsHome).toBe(true);
      const share = lastYearMoney(s.player)!.lines!.rent;
      parentsGone(s);
      year(s);
      expect(currentTier(s.player)).toBe('flat');
      expect(s.player.home.name).not.toMatch(/Ailenin evi|parents/);
      const b = lastYearMoney(s.player)!;
      expect(b.parentsHome).toBeUndefined();
      expect(b.lines!.rent).toBe(share);
      const rows = cashStatements(s)[0].rows.map((r) => r.key);
      expect(rows).toContain('rent');
      expect(rows).not.toContain('homeShare');
      year(s);
      expect(s.player.log.filter((l) => /sözleşme senin adına|lease is in your name/.test(l.text))).toHaveLength(1);
    });

  it('a young orphan keeps the free years, and no contribution is booked to nobody', () => {
    const s = start(6, 'tr', 22);
    parentsGone(s);
    year(s);
    expect(currentTier(s.player)).toBe('parents');
    expect(lastYearMoney(s.player)!.parentsHome).toBeUndefined();
  });

  it('the landlord does not ask someone at the family home for more rent, and asks for this year only', () => {
    const def = findEvent('tr.rent')!.def;
    const s = start(7);
    expect(def.when!(makeCtx(s))).toBe(false);
    houseState(s.player).tier = 'flat';
    const c = makeCtx(s);
    expect(def.when!(c)).toBe(true);
    def.setup!(c);
    expect((def.text as (x: typeof c) => string)(c)).toMatch(/Bu yıl için/);
  });
});

describe('a debt nobody pays', () => {
  for (const lang of ['tr', 'en'] as Lang[])
    it(`an estate that covers nothing says the debt is over, not "covers 0" (${lang})`, () => {
      const s = start(8, lang, 70);
      const c = makeCtx(s);
      const kid = c.h.newPerson({ age: 40, gender: 'male', lastName: 'Kaya' });
      c.h.addRelation(kid, 'child', 80);
      s.player.money = -60_000;
      s.player.deathCause = 'old age';
      finishLife(s);
      continueAsChild(s, kid.id);
      expect(s.player.inheritance!.writtenOff).toBe(60_000);
      const line = s.player.log.find((l) => /borçla öldü|died owing/.test(l.text))!.text;
      expect(line).toMatch(lang === 'tr' ? /borç onunla birlikte kapandı/ : /debt died with/);
      expect(line).not.toMatch(/₺0|yours to pay|ödeyeceksin/);
    });
});
