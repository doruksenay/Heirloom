import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import '../src/content/registry';
import { ageUp, choose, newGame } from '../src/engine/game';
import { IDENTITY_BY_ID } from '../src/content/portraits/identities';
import { keepPortrait, keepPortraits } from '../src/engine/portraits';
import { OUTFIT_COUNT, derivePresentation, inheritLook, portraitDress, portraitProps, presentationOf } from '../src/engine/looks';
import type { Appearance, GameState, Lang, Person, Profile } from '../src/engine/types';

const profile = (language: Lang): Profile => ({ entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language } });
const DIR = new URL('../src/ui/portraits/', import.meta.url);

function play(seed: number, years: number): GameState {
  const s = newGame({ firstName: 'Deniz', lastName: 'Kaya', gender: 'female', countryId: 'us', city: 'Denver', seed }, profile('en'));
  for (let y = 0; y < years && !s.dead; y++) {
    ageUp(s);
    for (let g = 0; s.pending && g < 8; g++) choose(s, (s.pending.choices.find((c) => !c.disabled) ?? s.pending.choices[0]).id);
  }
  return s;
}

const BLOND: Appearance = { face: 'long', build: 'slim', hairColor: 'blond', hairType: 'straight', eyeColor: 'blue', freckles: true, mole: false };

/** The player with a partner and `n` new children by them, none of whom has a face yet. */
function family(n: number, look: Appearance, other: Appearance): { s: GameState; kids: Person[] } {
  const s = play(3, 30);
  s.player.look = { ...look };
  const partner: Person = { ...s.player, id: 'partner-x', gender: s.player.gender === 'female' ? 'male' : 'female', portrait: undefined, look: { ...other }, presentation: undefined, relations: [] } as Person;
  s.people[partner.id] = partner;
  const kids: Person[] = [];
  for (let i = 0; i < n; i++) {
    const kid: Person = { ...partner, id: `kid-${i}`, birthYear: s.year - 5, coParentId: partner.id, portrait: undefined, look: undefined, presentation: undefined, skin: s.player.skin } as Person;
    s.people[kid.id] = kid;
    s.player.relations.push({ personId: kid.id, kind: 'child' } as GameState['player']['relations'][0]);
    kids.push(kid);
  }
  return { s, kids };
}

describe('portrait engine data', () => {
  it('has a region mask and face anchors for every pool image', () => {
    const anchors = JSON.parse(readFileSync(new URL('anchors.json', DIR), 'utf8')) as Record<string, Record<string, [number, number]>>;
    for (const f of readdirSync(new URL('img/', DIR)).filter((x) => x.endsWith('.webp'))) {
      const key = f.slice(0, -5);
      expect(existsSync(new URL(`masks/${f}`, DIR)), `mask ${key} (run scripts/portraits/layers.py)`).toBe(true);
      expect(anchors[key], `anchors ${key} (run scripts/portraits/layers.py)`).toBeDefined();
      for (const k of ['eyeR', 'eyeL', 'eyeRo', 'eyeRi', 'eyeLi', 'eyeLo', 'templeR', 'templeL']) {
        const [x, y] = anchors[key][k];
        expect(x > 0 && x < 1 && y > 0 && y < 1, `${key} ${k}`).toBe(true);
      }
      // the person's right eye is on the image's left
      expect(anchors[key].eyeR[0]).toBeLessThan(anchors[key].eyeL[0]);
    }
  });
  it('has facial hair layers only for images that exist', () => {
    for (const f of readdirSync(new URL('layers/', DIR)).filter((x) => x.endsWith('.webp'))) {
      const base = f.replace(/\.beard\.webp$/, '.webp');
      expect(existsSync(new URL(`img/${base}`, DIR)), f).toBe(true);
      const id = base.replace(/-(baby|child|teen|adult|middle|old)\.webp$/, '');
      expect(IDENTITY_BY_ID[id]?.gender, f).toBe('male');
    }
  });
});

describe('family resemblance', () => {
  it('is deterministic per person', () => {
    expect(inheritLook('a', 1, [BLOND])).toEqual(inheritLook('a', 1, [BLOND]));
  });
  it('children of two blond parents are nearly all blond, and siblings still differ', () => {
    const kids = Array.from({ length: 200 }, (_, i) => inheritLook('k' + i, 1, [BLOND, BLOND]));
    expect(kids.filter((k) => k.hairColor === 'blond').length).toBeGreaterThan(170);
    expect(new Set(kids.map((k) => `${k.face}${k.build}${k.eyeColor}${k.freckles}${k.mole}`)).size).toBeGreaterThan(10);
  });
  it('a child of the player takes after both parents before getting a face', () => {
    const red: Appearance = { ...BLOND, hairColor: 'red', freckles: false };
    const { s, kids } = family(60, BLOND, red);
    for (const k of kids) keepPortrait(s, k);
    const hair = kids.map((k) => k.look!.hairColor);
    expect(hair.filter((h) => h === 'blond' || h === 'red').length).toBeGreaterThan(50);
    expect(hair.filter((h) => h === 'blond').length).toBeGreaterThan(10);
    expect(hair.filter((h) => h === 'red').length).toBeGreaterThan(10);
    // the face follows the looks where the pool allows: a stored look outranks spreading faces
    for (const k of kids) expect(k.portrait).toBeDefined();
  });
  it('draws the inherited hair colour over a face painted with another', () => {
    const { s, kids } = family(40, BLOND, BLOND);
    for (const k of kids) keepPortrait(s, k);
    const recoloured = kids.filter((k) => IDENTITY_BY_ID[k.portrait!].look.hairColor !== k.look!.hairColor);
    for (const k of recoloured) expect(portraitDress(s, k, k.portrait)?.hair).toBe(k.look!.hairColor);
    for (const k of kids.filter((x) => !recoloured.includes(x))) expect(portraitDress(s, k, k.portrait)?.hair).toBeUndefined();
  });
  it('keeps the parents first, so a new player takes after them', () => {
    let matched = 0;
    let known = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const s = play(seed, 1);
      keepPortraits(s);
      const parents = s.player.relations.filter((r) => r.kind === 'mother' || r.kind === 'father').map((r) => s.people[r.personId]?.look?.hairColor);
      if (!parents.length || parents.some((h) => !h)) continue;
      known++;
      if (parents.includes(s.player.look!.hairColor)) matched++;
    }
    expect(known).toBeGreaterThan(6);
    expect(matched / known).toBeGreaterThan(0.7);
  });
});

describe('presentation layers', () => {
  it('are stored with the face and never move afterwards', () => {
    const s = play(4, 25);
    keepPortraits(s);
    const p = s.player;
    expect(p.presentation).toBeDefined();
    const before = JSON.stringify(p.presentation);
    p.stats.looks = p.stats.looks > 50 ? 5 : 95;
    keepPortrait(s, p);
    expect(JSON.stringify(p.presentation)).toBe(before);
  });
  it('never follow the looks stat', () => {
    const s = play(6, 30);
    const p = s.player;
    const a = JSON.stringify(portraitProps(s, p));
    p.stats.looks = p.stats.looks > 50 ? 1 : 99;
    expect(JSON.stringify(portraitProps(s, p))).toBe(a);
  });
  it('an older save keeps its face and gets layers without losing anything', () => {
    const s = play(7, 20);
    keepPortraits(s);
    const p = s.player;
    const face = p.portrait;
    delete p.presentation;
    keepPortrait(s, p);
    expect(p.portrait).toBe(face);
    expect(p.presentation).toEqual(derivePresentation(s, p));
  });
  it('follow age: glasses from their age on, no outfit on babies, grey hair stays grey', () => {
    const s = play(8, 1);
    const p = s.player;
    const id = Object.values(IDENTITY_BY_ID).find((i) => i.gender === p.gender)!.id;
    const other: Appearance['hairColor'] = IDENTITY_BY_ID[id].look.hairColor === 'red' ? 'black' : 'red';
    p.look = { ...IDENTITY_BY_ID[id].look, hairColor: other };
    p.presentation = { outfit: 3, glasses: { shape: 'round', frame: 'black', from: 40 } };
    const at = (age: number) => {
      p.birthYear = s.year - age;
      return portraitDress(s, p, id);
    };
    expect(at(1)?.outfit).toBeUndefined();
    expect(at(30)?.outfit).toBe(3);
    expect(at(30)?.glasses).toBeUndefined();
    expect(at(41)?.glasses).toEqual({ shape: 'round', frame: 'black' });
    expect(at(30)?.hair).toBe(other);
    expect(at(50)?.hairAmount).toBeLessThan(1);
    expect(at(70)?.hair).toBeUndefined();
  });
  it('spread over the outfit palette and give glasses to a minority', () => {
    const s = play(9, 1);
    const ps = Array.from({ length: 400 }, (_, i) => presentationOf(s, { ...s.player, id: 'p' + i, presentation: undefined } as Person));
    expect(new Set(ps.map((p) => p.outfit)).size).toBe(OUTFIT_COUNT);
    const g = ps.filter((p) => p.glasses).length / ps.length;
    expect(g).toBeGreaterThan(0.2);
    expect(g).toBeLessThan(0.5);
  });
});

describe('same face in the family', () => {
  it('dresses a newcomer apart from a close relative who wears the same face', () => {
    const s = play(5, 30);
    keepPortraits(s);
    const p = s.player;
    for (let i = 0; i < 12; i++) {
      const twin: Person = { ...p, id: 'twin-' + i, portrait: p.portrait, look: p.look, presentation: undefined, relations: [] } as Person;
      s.people[twin.id] = twin;
      s.player.relations.push({ personId: twin.id, kind: 'sibling' } as GameState['player']['relations'][0]);
      keepPortrait(s, twin);
      const a = presentationOf(s, p);
      const b = twin.presentation!;
      const gap = Math.min(Math.abs(a.outfit - b.outfit), OUTFIT_COUNT - Math.abs(a.outfit - b.outfit));
      expect(gap).toBeGreaterThanOrEqual(3);
      expect(!!a.glasses).not.toBe(!!b.glasses);
      s.player.relations.pop();
      delete s.people[twin.id];
    }
  });
});
