// Playtest round 9: #120 (leaving the crew is said, and only by choices that mean it), #131 (the driver's job gone wrong),
// #115 (a divorce that comes with a conviction).
import { describe, expect, it } from 'vitest';
import { eventsFor, findEvent } from '../src/content/registry';
import { crimePack } from '../src/content/crime';
import { crimeState } from '../src/content/crime/state';
import { convict } from '../src/content/base/street-law';
import { divorceQuote, divorceTerms } from '../src/content/base/relationships';
import { makeCtx } from '../src/engine/context';
import { choose, newGame, openEvent } from '../src/engine/game';
import type { GameState, Lang, RelationKind } from '../src/engine/types';

const start = (lang: Lang = 'tr', seed = 3): GameState => {
  const s = newGame(
    { firstName: 'Ada', lastName: 'Kaya', gender: 'female', countryId: lang === 'tr' ? 'tr' : 'us', city: lang === 'tr' ? 'Mersin' : 'Denver', seed },
    { entitlements: ['pack.crime_world'], settings: { themeId: 'evening', adultContent: true, sound: false, language: lang } },
  );
  s.pending = null;
  for (const q of Object.values(s.people)) q.birthYear -= 35;
  s.player.birthYear -= 35;
  s.player.school = null;
  s.player.education = 'highschool';
  s.player.money = 500_000;
  return s;
};
const member = (s: GameState) => {
  s.player.flags.gang = s.year - 3;
  Object.assign(crimeState(s.player), { crew: { since: s.year - 3, turn: 1, done: 1, earned: 10, skips: 0 }, scores: 2, lastCrimeYear: s.year - 7, coldCase: { crime: 'burglary', year: s.year - 2 } });
};
const OUT = { tr: /çetede değilsin/, en: /out of the crew/ };
const when = (s: GameState, id: string) => eventsFor(s.enabledPacks).find((e) => e.id === id)!.when!(makeCtx(s));

describe.each(['tr', 'en'] as Lang[])('#120 leaving the crew (%s)', (lang) => {
  it('every choice that ends the membership says so and closes the book; nobody else reads it', () => {
    const left = new Set<string>();
    for (const e of crimePack.events)
      for (const ch of e.choices ?? [])
        for (const isMember of [true, false])
          for (const seed of [1, 99, 4242]) {
            const s = start(lang);
            if (isMember) member(s);
            else Object.assign(crimeState(s.player), { scores: 2, coldCase: { crime: 'burglary', year: s.year - 2 } });
            if (e.inJail === 'only') s.player.jailYears = 3;
            let line: unknown;
            try {
              if (!openEvent(s, findEvent(e.id)!.def) || !s.pending!.choices.some((c) => c.id === ch.id && !c.disabled)) continue;
              s.rng = seed * 7919;
              const n = s.player.log.length;
              choose(s, ch.id);
              line = s.player.log.slice(n).map((l) => l.text).join(' ');
            } catch {
              continue; // a card that needs a story of its own (a planned heist, a dead parent)
            }
            const at = `${e.id}:${ch.id}`;
            const out = isMember && !('gang' in s.player.flags);
            if (out) {
              left.add(at);
              expect(line, at).toMatch(OUT[lang]);
              expect(crimeState(s.player).crew, at).toBeUndefined();
            } else if (e.id !== 'crime.crew_leave') expect(line, at).not.toMatch(OUT[lang]);
          }
    for (const at of ['crime.a_boss_debt:run', 'crime.a_loyalty_test:police', 'crime.a_loyalty_test:out', 'crime.a_snitch_rumour:talk', 'crime.a_clean_job:take', 'crime.a_plea_deal:names', 'crime.a_crew_inside:board', 'crime.crew_leave:pay', 'crime.crew_leave:walk']) expect([...left]).toContain(at);
    for (const at of ['crime.a_rival_crew:leave', 'crime.a_crew_inside:distance']) expect([...left]).not.toContain(at);
  });

  it('a member has no old crew yet', () => {
    const s = start(lang);
    member(s);
    s.player.criminalRecord = 1;
    for (const id of ['crime.old_crew', 'crime.b_bakery_crew']) expect(when(s, id), id).toBe(false);
    delete s.player.flags.gang;
    for (const id of ['crime.old_crew', 'crime.b_bakery_crew']) expect(when(s, id), id).toBe(true);
  });

  it('#131: a driver who is caught reads what happened before the sentence', () => {
    for (let seed = 1; seed < 60; seed++) {
      const s = start(lang);
      member(s);
      openEvent(s, findEvent('crime.gang_job')!.def);
      s.rng = seed * 7919;
      choose(s, 'drive');
      if (!s.player.jailYears) continue;
      expect(s.player.log.slice(-1)[0].text).toMatch(lang === 'tr' ? /polis arabası.*mahkûm oldun/ : /police car.*convicted/);
      return;
    }
    throw new Error('never caught');
  });
});

describe('#115 a conviction that ends a marriage', () => {
  const couple = (kind: RelationKind, lang: Lang, kids = 1) => {
    const s = start(lang);
    const c = makeCtx(s);
    const q = c.h.newPerson({ age: 36, gender: 'male' });
    q.firstName = 'Onur';
    c.h.addRelation(q, kind, 80);
    for (let i = 0; i < kids; i++) {
      const k = c.h.newPerson({ age: 8 + i });
      k.firstName = ['Ece', 'Mert'][i];
      k.coParentId = q.id;
      c.h.addRelation(k, 'child', 80);
    }
    s.player.home = { ...s.player.home, owned: true, value: 60000, furniture: ['sofa_linen'] };
    return { s, q };
  };
  /** The first seed at which the partner leaves (or stays). */
  const sentence = (kind: RelationKind, lang: Lang, leaves: boolean, kids = 1) => {
    for (let seed = 1; seed < 60; seed++) {
      const { s, q } = couple(kind, lang, kids);
      s.rng = seed * 7919;
      const line = convict(makeCtx(s), 4, 'burglary', 'Ev soygunu');
      if ((s.player.relations.find((r) => r.personId === q.id)!.kind === 'ex') === leaves) return { s, q, line };
    }
    throw new Error('no such seed');
  };

  it.each(['tr', 'en'] as Lang[])('same split as any other divorce, and the children stay with the ex (%s)', (lang) => {
    const { s, line } = sentence('spouse', lang, true);
    const other = couple('spouse', lang);
    const quote = divorceQuote(other.s.player);
    divorceTerms(makeCtx(other.s), other.q.id);
    expect(quote.half).toBeGreaterThan(0);
    expect(s.player.money).toBe(other.s.player.money);
    const fmt = makeCtx(s).h.fmt;
    for (const n of [quote.half, quote.buyout]) expect(line).toContain(fmt(n));
    expect(line).toMatch(lang === 'tr' ? /boşanma davası açtı\. .*Sen içerideyken Ece Onur.la kalacak/ : /filed for divorce\. .*Ece lives with Onur while you are inside/);
    expect(line).not.toMatch(/hafta içi|in the week|Evde sen kaldın|\s\s/);
    expect(sentence('spouse', lang, true, 2).line).toMatch(lang === 'tr' ? /çocuklar Onur.la kalacak/ : /kids live with Onur/);
  });

  it('a partner takes nothing, and the draws are the same as before', () => {
    const p = sentence('partner', 'tr', true);
    expect(p.s.player.money).toBe(500_000);
    expect(p.line).not.toMatch(/Avukatlar|içerideyken/);
    for (let seed = 1; seed < 60; seed++) {
      const a = couple('spouse', 'tr').s;
      const b = couple('partner', 'tr').s;
      a.rng = b.rng = seed * 7919;
      convict(makeCtx(a), 4, 'burglary', 'Ev soygunu');
      convict(makeCtx(b), 4, 'burglary', 'Ev soygunu');
      expect(a.rng).toBe(b.rng);
    }
  });
});
