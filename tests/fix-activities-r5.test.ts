import { describe, expect, it } from 'vitest';
import { ageUp, choose, doActivity, newGame } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { PACKS, activitiesFor, findEvent } from '../src/content/registry';
import { createRng } from '../src/engine/rng';
import { activityRow } from '../src/ui/activity-rows';
import { uniYearLabel } from '../src/engine/degree';
import { wage } from '../src/content/base/util';
import { GYM_TEEN } from '../src/content/base/activities';
import { breathe } from './_breathe';
import type { GameState, Lang, Profile } from '../src/engine/types';

// Playtest round 5, package 4: the activity list.
const profile = (language: Lang): Profile => ({ entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language } });
function at(age: number, lang: Lang = 'tr', entitlements: string[] = []): GameState {
  const s = newGame({ firstName: 'Deniz', lastName: 'Kaya', gender: 'female', countryId: 'tr', city: 'İzmir', seed: 7 }, { ...profile(lang), entitlements });
  s.year = s.player.birthYear + age;
  s.pending = null;
  return s;
}
const act = (s: GameState, id: string) => activitiesFor(s.enabledPacks).find((a) => a.id === id)!;

describe('a trip needs the price of the nearest one (#17)', () => {
  it('is locked with a money reason below it, open from it', () => {
    const s = at(30);
    const near = wage(makeCtx(s), 250);
    s.player.money = near - 1;
    const a = act(s, 'ad_travel');
    expect(a.available?.(makeCtx(s))).toBe(false);
    expect(a.lockReason?.(makeCtx(s))).toBe('Para yetmiyor');
    s.player.money = near;
    expect(a.available?.(makeCtx(s))).toBe(true);
    doActivity(s, 'ad_travel');
    expect(s.pending!.choices.find((x) => x.id === 'near')!.disabled).toBeFalsy();
  });

  it('staying home costs nothing, and no line says it did (#23)', () => {
    for (const lang of ['tr', 'en'] as const) {
      const seen = new Set<string>();
      for (let y = 30; y < 50; y++) {
        const s = at(y, lang);
        s.player.money = 1_000_000;
        doActivity(s, 'ad_travel');
        choose(s, 'home');
        expect(s.player.money).toBe(1_000_000);
        seen.add(s.player.log[s.player.log.length - 1].text);
      }
      expect(seen.size).toBeGreaterThan(5);
      expect([...seen].filter((x) => /harcadın|You spent the trip money/.test(x))).toEqual([]);
    }
  });
});

describe('a teenager at the gym (#18)', () => {
  it('reads lines about the gym, not about other sports', () => {
    expect(GYM_TEEN).toHaveLength(18);
    for (const [en, tr] of GYM_TEEN) {
      expect(en).not.toMatch(/basketball|skateboard|dance|swam|football|cross-country|stadium|schoolyard|streetlights|bedroom|a run\b|morning run|every night|videos/i);
      expect(tr).not.toMatch(/basket|kaykay|dans|yüzme|futbol|kros|stadyum|bahçe|sokak|odanda|koşuya|koşusuna|her gece|videosu/i);
    }
  });
});

describe('orientation week (#19)', () => {
  it('comes in the first class year only, also after a prep year', () => {
    const s = at(19, 'tr', ['pack.campus']);
    const def = findEvent('campus.a_orientation')!.def;
    const open = (schoolYears: number, prepYear?: true) => {
      Object.assign(s.player, { school: 'university', major: 'law', schoolYears, prepYear });
      return { open: def.when!(makeCtx(s)), label: uniYearLabel(s.player, 'tr') };
    };
    expect(open(0)).toEqual({ open: true, label: '1/4' });
    expect(open(1)).toEqual({ open: false, label: '2/4' });
    expect(open(1, true)).toEqual({ open: true, label: '1/4' });
    expect(open(2, true)).toEqual({ open: false, label: '2/4' });
  });
});

describe('a locked activity says why (#13)', () => {
  const ALL = PACKS.flatMap((p) => p.entitlement ?? []);
  const GENERIC = ['Not right now', 'Şu an olmaz'];
  const rows = (s: GameState) => {
    const c = makeCtx(s);
    return activitiesFor(s.enabledPacks).flatMap((a) => activityRow(a, c) ?? []);
  };
  /** Rows locked without a reason of their own, and open activities the list leaves out. */
  const faults = (s: GameState): string[] => {
    const c = makeCtx(s);
    const shown = rows(s);
    const silent = shown.filter((r) => !r.ok && (!r.why || GENERIC.includes(r.why) || /undefined|NaN/.test(r.why))).map((r) => `no reason: ${r.a.id} (${r.why})`);
    const lost = activitiesFor(s.enabledPacks)
      .filter((a) => c.age >= a.minAge && c.age <= (a.maxAge ?? 999) && (!a.available || a.available(c)) && !shown.some((r) => r.a.id === a.id))
      .map((a) => `open but hidden: ${a.id}`)
      .filter((x) => !/ tr_/.test(x) || s.player.countryId === 'tr');
    return [...silent, ...lost];
  };

  it('at 10, 17, 25, 45 and 70, poor and rich, in both languages', () => {
    for (const lang of ['tr', 'en'] as const)
      for (const age of [10, 17, 25, 45, 70])
        for (const money of [0, 10_000_000]) {
          const s = at(age, lang, ALL);
          s.player.money = money;
          expect(faults(s), `${lang} ${age} ${money}`).toEqual([]);
        }
  });

  it('in every year of played lives, with every pack on', { timeout: 120_000 }, async () => {
    const found = new Set<string>();
    for (let i = 0; i < 24; i++) {
      const tr = i % 2 === 0;
      const s = newGame(
        { firstName: 'Deniz', lastName: 'Kaya', gender: i % 4 < 2 ? 'female' : 'male', countryId: tr ? 'tr' : 'us', city: tr ? 'İzmir' : 'Denver', seed: 300 + i },
        { entitlements: ALL, settings: { themeId: 'evening', adultContent: true, sound: false, language: tr ? 'tr' : 'en' } },
      );
      const bot = createRng(900 + i);
      const answer = () => {
        for (let g = 0; g < 8 && s.pending; g++) choose(s, bot.pick(s.pending.choices.filter((c) => !c.disabled)).id);
      };
      while (!s.dead && s.year - s.player.birthYear < 95) {
        ageUp(s);
        answer();
        if (i % 3 === 0 && !s.dead) s.player.money = Math.max(s.player.money, 5_000_000);
        for (let k = 0; k < 3 && !s.dead; k++) {
          const open = rows(s).filter((r) => r.ok);
          if (open.length) doActivity(s, bot.pick(open).a.id);
          answer();
          if (!s.dead) for (const x of faults(s)) found.add(x);
        }
      }
      await breathe();
    }
    expect([...found]).toEqual([]);
  });

  it('leaves out what this life is past: campus rows at 45 and 70, work rows in retirement', () => {
    const groups = (s: GameState) => rows(s).map((r) => r.a.group);
    expect(groups(at(20, 'tr', ALL))).toContain('Campus');
    for (const age of [45, 70]) expect(groups(at(age, 'tr', ALL)), String(age)).not.toContain('Campus');
    const s = at(70, 'tr', ALL);
    s.player.retired = true;
    const ids = rows(s).map((r) => r.a.id);
    for (const id of ['work_hard', 'quit', 'retire', 'job_search', 'university']) expect(ids, id).not.toContain(id);
    // enrolling late brings the campus back
    const late = at(45, 'tr', ALL);
    late.player.school = 'university';
    expect(groups(late)).toContain('Campus');
  });
});
