// Playtest round 9: #123 (divorced parents live apart, the widow at the grave, what the album calls a family) and #132
// (letters and visits from children, full custody, an adoption without a family at the door).
import { describe, expect, it } from 'vitest';
import { continueAsChild, newGame, openEvent, choose, passTorch } from '../src/engine/game';
import { findEvent } from '../src/content/registry';
import { makeCtx } from '../src/engine/context';
import { FAR_EVERY, activeHouseholds, householdsOnYear, livingMembers, spouseOfParent, type Household } from '../src/engine/households';
import { householdLabel } from '../src/content/base/households';
import { adoptChild } from '../src/content/base/adoption';
import { checkGame } from '../src/platform/save-guard';
import type { GameState, Lang, Person, RelationKind } from '../src/engine/types';

const start = (age: number, lang: Lang = 'tr', seed = 7): GameState => {
  const s = newGame(
    { firstName: 'Deniz', lastName: 'Kaya', gender: 'female', countryId: lang === 'tr' ? 'tr' : 'us', city: lang === 'tr' ? 'İzmir' : 'Denver', seed },
    { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language: lang } },
  );
  for (const q of Object.values(s.people)) q.birthYear -= age;
  s.player.birthYear -= age;
  s.player.school = null;
  s.pending = null;
  return s;
};
const add = (s: GameState, kind: RelationKind, firstName: string, age: number, gender: 'male' | 'female' = 'male'): Person => {
  const c = makeCtx(s);
  const q = c.h.newPerson({ age, gender });
  q.firstName = firstName;
  c.h.addRelation(q, kind, 80);
  return q;
};
const alone = (s: GameState) => (s.player.relations = []);
/** A 66-year-old's family, handed over to Ece: together with Onur, divorced from him, or remarried. */
const heir = (how: 'together' | 'divorced' | 'remarried', lang: Lang = 'tr') => {
  const s = start(66, lang);
  for (const r of s.player.relations) s.people[r.personId].deathYear = s.year - 5;
  const onur = add(s, 'spouse', 'Onur', 60);
  onur.lastName = 'Şahin';
  const ece = add(s, 'child', 'Ece', 30, 'female');
  ece.coParentId = onur.id;
  householdsOnYear(s); // Onur's family is known
  if (how !== 'together') makeCtx(s).h.setKind(onur.id, 'ex');
  const kerem = how === 'remarried' ? add(s, 'spouse', 'Kerem', 58) : undefined;
  s.player.money = 100_000;
  const deniz = s.player.id;
  passTorch(s, ece.id);
  continueAsChild(s, ece.id);
  s.pending = null;
  return { s, deniz, onur: onur.id, kerem: kerem?.id };
};
const homes = (s: GameState) => s.households!.list.filter((h) => h.kind === 'parents' && h.tie.byId === s.player.id);
const names = (s: GameState, h: Household) => livingMembers(s, h).map((q) => q.firstName).sort().join('+');
const labels = (s: GameState, lang: Lang) => homes(s).map((h) => `${names(s, h)}: ${householdLabel(s, h, lang)}`).sort();
const die = (s: GameState, id: string) => (s.people[id].deathYear = s.year);

describe('#123 the homes of the parents', () => {
  it('a couple shares one, and one left alone has their own name on it', () => {
    const { s, deniz, onur } = heir('together');
    householdsOnYear(s);
    expect(labels(s, 'tr')).toEqual(['Deniz+Onur: Annenlerin evi']);
    expect(labels(s, 'en')).toEqual(["Deniz+Onur: Your parents' home"]);
    die(s, deniz);
    expect(labels(s, 'tr')).toEqual(['Onur: Babanın evi']);
    expect(labels(s, 'en')).toEqual(["Onur: Your father's home"]);
    expect(spouseOfParent(s, deniz)).toBe(onur);
  });

  it.each(['divorced', 'remarried'] as const)('%s: a home each, the later spouse in theirs', (how) => {
    const { s, deniz, onur, kerem } = heir(how);
    householdsOnYear(s);
    expect(labels(s, 'tr')).toEqual([`Deniz${kerem ? '+Kerem' : ''}: Annenin evi`, 'Onur: Babanın evi']);
    const [hers, his] = [deniz, onur].map((id) => homes(s).find((h) => h.anchorId === id)!);
    expect(hers.spouses).toEqual(kerem ? { [deniz]: kerem, [kerem]: deniz } : {});
    expect(his.spouses).toEqual({});
    expect(activeHouseholds(s).length).toBeLessThanOrEqual(5);
    const n = s.households!.list.length;
    s.year++;
    householdsOnYear(s);
    expect(s.households!.list.length).toBe(n);
    die(s, deniz);
    if (kerem) expect(householdLabel(s, hers, 'tr')).toBe('Üvey babanın evi');
    // an ex who dies later is no reason to put them under one roof again
    die(s, onur);
    s.year += FAR_EVERY;
    householdsOnYear(s);
    expect(hers.memberIds).not.toContain(onur);
    expect(his.archived).toBe(true);
  });

  it('an older save with both under one roof: the label is right at once, the next year parts them and the till', () => {
    for (const dead of [false, true]) {
      const { s, deniz, onur, kerem } = heir('remarried');
      householdsOnYear(s);
      // as the versions before kept it
      const [hers, his] = [deniz, onur].map((id) => homes(s).find((h) => h.anchorId === id)!);
      s.households!.list.splice(s.households!.list.indexOf(his), 1);
      Object.assign(hers, { memberIds: [deniz, onur], spouses: { [deniz]: onur, [onur]: deniz }, cash: 90_001 });
      if (dead) for (const id of [deniz, kerem!]) die(s, id);
      const old = checkGame(JSON.parse(JSON.stringify(s)));
      if (!old.ok) throw new Error('save refused');
      const g = old.game;
      expect(householdLabel(g, homes(g)[0], 'tr')).toBe(dead ? 'Babanın evi' : 'Annenin evi');
      householdsOnYear(g); // the same year: homes are put right, no yearly money moves
      expect(labels(g, 'tr')).toEqual(dead ? ['Onur: Babanın evi'] : ['Deniz+Kerem: Annenin evi', 'Onur: Babanın evi']);
      expect(homes(g).reduce((n, h) => n + h.cash, 0)).toBe(90_001);
      for (const h of homes(g)) expect(h.memberIds).toContain(h.headId);
      const once = JSON.stringify(g.households);
      householdsOnYear(g);
      expect(JSON.stringify(g.households)).toBe(once);
    }
  });

  it('the family of an ex and of a parent', () => {
    const s = start(40);
    const onur = add(s, 'spouse', 'Onur', 41);
    householdsOnYear(s);
    const his = s.households!.list.find((h) => h.anchorId === onur.id)!;
    expect(householdLabel(s, his, 'tr')).toBe('Eşinin ailesi');
    makeCtx(s).h.setKind(onur.id, 'ex');
    expect(householdLabel(s, his, 'tr')).toBe('Eski eşinin ailesi');
    expect(householdLabel(s, his, 'en')).toBe("Your ex's family");
    const h = heir('divorced');
    const fam = h.s.households!.list.find((x) => x.kind === 'inlaws' && x.anchorId === h.onur)!;
    expect(householdLabel(h.s, fam, 'tr')).toBe('Babanın ailesi');
    expect(householdLabel(h.s, fam, 'en')).toBe("Your father's family");
  });

  it('at the grave stands the one they were with', () => {
    const card = (how: 'together' | 'divorced' | 'remarried', who: 'deniz' | 'onur') => {
      const h = heir(how);
      die(h.s, h[who]);
      ((h.s.player.ext ??= {}).engine ??= {} as never);
      (h.s.player.ext.engine as { loss?: string }).loss = h[who];
      expect(openEvent(h.s, findEvent('base.grief_parent_adult')!.def)).toBe(true);
      return h.s.pending!.body;
    };
    expect(card('together', 'deniz')).toMatch(/sonra baban mezarın başında/);
    expect(card('remarried', 'deniz')).toMatch(/Kerem mezarın başında/);
    expect(card('divorced', 'deniz')).not.toMatch(/mezarın başında/);
    expect(card('remarried', 'onur')).not.toMatch(/mezarın başında/);
  });
});

describe('#132 small lines', () => {
  const jailed = (kind: RelationKind, age: number, lang: Lang, more?: (s: GameState) => void) => {
    const s = start(40, lang);
    alone(s);
    s.player.jailYears = 3;
    const q = add(s, kind, 'Ece', age, 'female');
    more?.(s);
    return { s, q };
  };
  const body = (s: GameState, id: string) => (openEvent(s, findEvent(id)!.def), s.pending!.body);

  it('a letter reads as a sentence, and a small child draws', () => {
    const grown = body(jailed('child', 25, 'tr').s, 'base.jail_letters');
    expect(grown).toMatch(/^Kızın mektubunda komşulardan/);
    for (const lang of ['tr', 'en'] as Lang[]) {
      expect(body(jailed('child', 8, lang).s, 'base.jail_letters')).toMatch(lang === 'tr' ? /çizmiş/ : /drew/);
      expect(body(jailed('child', 14, lang).s, 'base.jail_letters')).not.toMatch(/çizmiş|drew/);
    }
  });

  it('a child comes on visiting day with somebody grown, without the laundry', () => {
    for (const lang of ['tr', 'en'] as Lang[]) {
      expect(body(jailed('child', 13, lang).s, 'base.jail_visit')).toMatch(lang === 'tr' ? /bir büyükle birlikte/ : /with a grown-up/);
      const { s, q } = jailed('child', 13, lang);
      const onur = add(s, 'ex', 'Onur', 41);
      q.coParentId = onur.id;
      const text = body(s, 'base.jail_visit');
      expect(text).toMatch(lang === 'tr' ? /Onur.la birlikte gelmiş/ : /came with Onur/);
      expect(text).not.toMatch(/çamaşır|börek|laundry|cake/);
      expect(body(jailed('sibling', 30, lang).s, 'base.jail_visit')).toMatch(/çamaşır|laundry/);
    }
  });

  it('full custody won: no request to share that child\'s bills', () => {
    const support = findEvent('base.ad_child_support')!.def;
    const seen = new Set<boolean>();
    for (let seed = 1; seed < 30; seed++) {
      const s = start(38);
      const onur = add(s, 'ex', 'Onur', 39);
      const ece = add(s, 'child', 'Ece', 9, 'female');
      ece.coParentId = onur.id;
      expect(support.when!(makeCtx(s))).toBe(true);
      openEvent(s, findEvent('base.ad_custody')!.def);
      s.rng = seed * 7919;
      choose(s, 'fight');
      const won = s.player.log.some((l) => /Kazandın/.test(l.text));
      seen.add(won);
      expect(support.when!(makeCtx(s))).toBe(!won);
      if (!won) continue;
      const mert = add(s, 'child', 'Mert', 6);
      mert.coParentId = onur.id;
      for (let i = 0; i < 5; i++) {
        s.pending = null;
        openEvent(s, support);
        expect(s.pending!.title).toContain('Mert');
      }
    }
    expect(seen.size).toBe(2);
  });

  it('nobody waits at the door of someone without a family; the draws are the same', () => {
    const run = (family: boolean, seed: number, year: number) => {
      const s = start(35);
      if (!family) alone(s);
      s.player.money = 1e6;
      s.year += year;
      s.player.birthYear += year;
      s.rng = seed * 7919;
      const line = adoptChild(makeCtx(s), false);
      return { line, rng: s.rng };
    };
    let atDoor = 0;
    for (let y = 0; y < 4; y++)
      for (let seed = 1; seed <= 6; seed++) {
        const [a, b] = [run(true, seed, y), run(false, seed, y)];
        if (/aile kapıda/.test(a.line)) atDoor++;
        expect(b.line).not.toMatch(/aile kapıda/);
        expect(a.rng).toBe(b.rng);
      }
    expect(atDoor).toBeGreaterThan(0);
  });
});
