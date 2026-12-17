import { describe, expect, it } from 'vitest';
import '../src/content/registry';
import { continueAsChild, heirs, newGame } from '../src/engine/game';
import { ageStage } from '../src/engine/portraits';
import { ageOf } from '../src/engine/context';
import { playYears, FREE } from './packs/_bot';
import {
  GENES,
  GENE_IDS,
  birthParentsOf,
  bodyOf,
  characterOf,
  conditionDna,
  express,
  founderDna,
  heightAt,
  inheritDna,
  keepCharacter,
  lookAt,
  raisedByOf,
  toAppearance,
  visualSeed,
  type CharacterDna,
  type CharacterV2,
} from '../src/engine/character';
import type { GameState, Person } from '../src/engine/types';

const fresh = (seed: number, country = 'us') =>
  newGame({ firstName: 'Ada', lastName: 'Lab', gender: seed % 2 ? 'female' : 'male', countryId: country, city: country === 'tr' ? 'İzmir' : 'Austin', seed }, FREE);

/** Everyone whose V1 face is fixed, plus the player (as the lead wires keepCharacter after keepPortrait). */
function keepAll(s: GameState): void {
  if (s.player.portrait) keepCharacter(s, s.player);
  for (const q of Object.values(s.people)) if (q.portrait && q.id !== s.player.id) keepCharacter(s, q);
}

/** Plays a life year by year with the pack bot, keeping characters after every year, until death or `years`. */
function playKept(s: GameState, seed: number, years: number, kept = true): GameState {
  for (let y = 0; y < years && !s.dead; y++) {
    playYears(s, seed * 7919 + y, 1);
    if (kept && !s.dead) keepAll(s);
  }
  return s;
}

/** Genes conditionDna never moves: always exactly inherited. */
const FREE_GENES = GENE_IDS.filter((g) => !['skin', 'faceShape', 'frame', 'hairColor', 'hairTexture', 'eyeColor', 'freckles'].includes(g));

const everyone = (s: GameState): Person[] => [s.player, ...Object.values(s.people).filter((p) => p.id !== s.player.id)];
const snapshot = (s: GameState) => new Map(everyone(s).filter((p) => p.character).map((p) => [p.id, JSON.stringify(p.character)]));

const share = (a: CharacterDna, b: CharacterDna) => {
  const ea = express(a);
  const eb = express(b);
  const keys = Object.keys(ea) as (keyof typeof ea)[];
  return keys.filter((k) => ea[k] === eb[k]).length / keys.length;
};

describe('character dna: genes and expression', () => {
  it('keeps the V1 Appearance values in the genes that map onto it', () => {
    expect([...GENES.faceShape.options].sort()).toEqual(['long', 'oval', 'round', 'square']);
    expect([...GENES.eyeColor.options].sort()).toEqual(['blue', 'brown', 'grey', 'hazel']);
    expect([...GENES.hairColor.options].sort()).toEqual(['black', 'blond', 'brown', 'red']);
    expect([...GENES.hairTexture.options].sort()).toEqual(['coily', 'curly', 'straight', 'wavy']);
    expect(GENES.skin.options.length).toBe(6);
  });
  it('lets brown eyes win over blue, and needs two blue alleles for blue', () => {
    const base = founderDna('x', 'female', 'us');
    const blue = GENES.eyeColor.options.indexOf('blue' as never);
    const brown = GENES.eyeColor.options.indexOf('brown' as never);
    expect(express({ ...base, eyeColor: [brown, blue] }).eyeColor).toBe('brown');
    expect(express({ ...base, eyeColor: [blue, blue] }).eyeColor).toBe('blue');
  });
  it('is deterministic per seed and keeps founders inside the country tone range', () => {
    expect(founderDna('a:p1', 'male', 'tr')).toEqual(founderDna('a:p1', 'male', 'tr'));
    expect(inheritDna('k', founderDna('m', 'female', 'tr'), undefined, 'tr')).toEqual(inheritDna('k', founderDna('m', 'female', 'tr'), undefined, 'tr'));
    const tones = new Set<number>();
    for (let i = 0; i < 400; i++) {
      const d = founderDna('tr' + i, 'female', 'tr');
      for (const a of d.skin) expect(a >= 1 && a <= 3).toBe(true);
      tones.add(express(d).skin);
    }
    expect([...tones].sort()).toEqual([1, 2, 3]);
  });
  it('gives each child allele from the matching parent, or from a founder for an unknown one', () => {
    for (let i = 0; i < 200; i++) {
      const m = founderDna('m' + i, 'female', 'us');
      const f = founderDna('f' + i, 'male', 'us');
      const kid = inheritDna('kid' + i, m, f, 'us');
      const half = inheritDna('half' + i, m, undefined, 'us');
      const ghost = founderDna('half' + i + ':birth1', 'male', 'us');
      for (const g of GENE_IDS) {
        expect(m[g]).toContain(kid[g][0]);
        expect(f[g]).toContain(kid[g][1]);
        expect(m[g]).toContain(half[g][0]);
        expect(ghost[g]).toContain(half[g][1]);
      }
    }
  });
  it('makes siblings differ but resemble each other more than strangers', () => {
    let sib = 0;
    let stranger = 0;
    let identical = 0;
    const N = 300;
    for (let i = 0; i < N; i++) {
      const m = founderDna('m' + i, 'female', 'us');
      const f = founderDna('f' + i, 'male', 'us');
      const a = inheritDna('a' + i, m, f, 'us');
      const b = inheritDna('b' + i, m, f, 'us');
      const other = inheritDna('o' + i, founderDna('om' + i, 'female', 'us'), founderDna('of' + i, 'male', 'us'), 'us');
      sib += share(a, b);
      stranger += share(a, other);
      if (JSON.stringify(a) === JSON.stringify(b)) identical++;
    }
    expect(identical).toBe(0);
    expect(sib / N).toBeGreaterThan(stranger / N + 0.1);
  });
  it('conditions dna to a V1 skin and look with as few allele changes as needed', () => {
    const looks = [
      { face: 'long', build: 'heavy', hairColor: 'red', hairType: 'coily', eyeColor: 'blue', freckles: true, mole: false },
      { face: 'square', build: 'slim', hairColor: 'black', hairType: 'straight', eyeColor: 'brown', freckles: false, mole: true },
    ] as const;
    for (let i = 0; i < 300; i++) {
      const d = founderDna('c' + i, 'male', 'br');
      for (const look of looks)
        for (let skin = 0; skin < 6; skin++) {
          const c = conditionDna(d, { skin, look });
          expect(express(c).skin).toBe(skin);
          expect(toAppearance(express(c), look.mole)).toEqual(look);
        }
      // already matching: nothing changes
      expect(conditionDna(d, { skin: express(d).skin, look: toAppearance(express(d), false) })).toEqual(d);
      // one dominant trait off: at most one allele of that gene moves, nothing else
      const e = express(d);
      const want = { ...toAppearance(e, false), eyeColor: e.eyeColor === 'blue' ? 'brown' : 'blue' } as const;
      const c = conditionDna(d, { look: want });
      const moved = GENE_IDS.flatMap((g) => [0, 1].filter((k) => c[g][k] !== d[g][k]).map((k) => g + k));
      expect(moved.every((x) => x.startsWith('eyeColor'))).toBe(true);
      expect(moved.length).toBeLessThanOrEqual(2);
    }
  });
});

describe('character aging and body', () => {
  it('ages monotonically and uses the portrait stage cut points', () => {
    for (let i = 0; i < 60; i++) {
      for (const gender of ['female', 'male'] as const) {
        const dna = founderDna('age' + i, gender, 'us');
        const s = fresh(i);
        const q = { ...s.player, id: 'age' + i, gender, character: undefined } as Person;
        const c = { ...characterOf(s, q), dna } as CharacterV2;
        let prev = lookAt(c, 0);
        for (let age = 0; age <= 105; age++) {
          const at = lookAt(c, age);
          expect(at.stage).toBe(ageStage(age));
          expect(at.grey).toBeGreaterThanOrEqual(prev.grey);
          expect(at.lines).toBeGreaterThanOrEqual(prev.lines);
          expect(at.hairLoss).toBeGreaterThanOrEqual(prev.hairLoss);
          if (gender === 'female' || age < 14) expect(at.facialHair).toBe('none');
          if (age < 3) expect(at.wardrobe.style).toBe('baby');
          prev = at;
        }
        expect(lookAt(c, 10).grey).toBe(0);
        expect(lookAt(c, 100).grey).toBe(1);
      }
    }
  });
  it('gives plausible heights: newborns about 50 cm, adults by 18 or 20, a slight shrink when old', () => {
    const adults: Record<string, number[]> = { female: [], male: [] };
    for (let i = 0; i < 400; i++)
      for (const gender of ['female', 'male'] as const) {
        const body = bodyOf(founderDna('h' + i, gender, 'us'), gender);
        adults[gender].push(body.adultHeightCm);
        expect(body.adultHeightCm).toBeGreaterThanOrEqual(gender === 'female' ? 150 : 162);
        expect(body.adultHeightCm).toBeLessThanOrEqual(gender === 'female' ? 180 : 194);
        expect(Math.abs(heightAt(body, gender, 0) - 50)).toBeLessThanOrEqual(1);
        const done = gender === 'female' ? 18 : 20;
        for (let a = 0; a < done; a++) expect(heightAt(body, gender, a + 1)).toBeGreaterThan(heightAt(body, gender, a));
        expect(heightAt(body, gender, done)).toBe(body.adultHeightCm);
        expect(heightAt(body, gender, 60)).toBe(body.adultHeightCm);
        const old = heightAt(body, gender, 95);
        expect(old).toBeLessThan(body.adultHeightCm);
        expect(old).toBeGreaterThanOrEqual(body.adultHeightCm - 6);
      }
    const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    expect(mean(adults.female)).toBeGreaterThan(160);
    expect(mean(adults.female)).toBeLessThan(170);
    expect(mean(adults.male) - mean(adults.female)).toBeGreaterThan(8);
  });
});

describe('keeping characters in real games', () => {
  it('draws no game random number: a kept game plays exactly like a plain one', () => {
    const a = playKept(fresh(5), 5, 40, true);
    const b = playKept(fresh(5), 5, 40, false);
    expect(a.rng).toBe(b.rng);
    expect(a.player.log.map((l) => l.text)).toEqual(b.player.log.map((l) => l.text));
    const c = playKept(fresh(5), 5, 40, true);
    expect(snapshot(c)).toEqual(snapshot(a));
    expect(snapshot(a).size).toBeGreaterThan(3);
  });
  it('never changes a stored record', () => {
    const s = playKept(fresh(8), 8, 30);
    const before = snapshot(s);
    for (const q of everyone(s)) if (q.character) {
      const ref = q.character;
      if (q.look) q.look = { ...q.look, hairColor: q.look.hairColor === 'red' ? 'black' : 'red' };
      q.skin = ((q.skin ?? 0) + 2) % 6;
      expect(keepCharacter(s, q)).toBe(ref);
      expect(characterOf(s, q)).toBe(ref);
    }
    s.player.relations = [];
    keepAll(s);
    expect(snapshot(s)).toEqual(before);
  });
  it('expresses exactly the V1 skin and look of everyone kept, and inherits from known parents', () => {
    let checked = 0;
    let inherited = 0;
    for (const seed of [1, 2, 3, 4, 6, 9]) {
      const s = playKept(fresh(seed, seed % 2 ? 'tr' : 'us'), seed, 70);
      for (const q of everyone(s)) {
        const c = q.character;
        if (!c) continue;
        expect(c.visualSeed).toBe(visualSeed(s, q));
        if (q.look) {
          expect(toAppearance(express(c.dna), q.look.mole), q.id).toEqual(q.look);
          checked++;
        }
        if (q.skin !== undefined) expect(express(c.dna).skin, q.id).toBe(q.skin);
        // genes V1 never fits (everything but the Appearance genes and skin) come from the parent on record
        c.lineage.birth.forEach((link, k) => {
          if (link.kind !== 'known') return;
          const p = link.personId === s.player.id ? s.player : s.people[link.personId];
          if (!p?.character) return;
          for (const g of FREE_GENES) expect(p.character.dna[g], `${q.id} ${g}`).toContain(c.dna[g][k]);
          inherited++;
        });
      }
    }
    expect(checked).toBeGreaterThan(20);
    expect(inherited).toBeGreaterThan(0);
  });
  it('says derived-v1 only for a fitted old face, and the inheritance kind for a new face', () => {
    const s = playKept(fresh(31), 31, 25, false);
    const kids = everyone(s).filter((q) => q.portrait && birthParentsOf(s, q).some((b) => b.kind === 'known'));
    expect(kids.length).toBeGreaterThan(0);
    for (const q of kids) {
      const asNew = keepCharacter(s, { ...q, character: undefined }, { newFace: true });
      expect(['inherited', 'half-known']).toContain(asNew.lineage.origin);
      const old = characterOf(s, { ...q, character: undefined });
      expect(old.dna).toEqual(asNew.dna);
      expect(['derived-v1', asNew.lineage.origin]).toContain(old.lineage.origin);
    }
  });
  it('keeps an adopted child off the adoptive parents dna', () => {
    const s = playKept(fresh(12), 12, 32);
    const kid: Person = { id: 'adopt-x', firstName: 'Ece', lastName: s.player.lastName, gender: 'female', birthYear: s.year, stats: { happiness: 80, health: 80, smarts: 50, looks: 50 } };
    s.people[kid.id] = kid;
    const partner = s.player.relations.find((r) => r.kind === 'spouse' || r.kind === 'partner');
    if (partner) kid.coParentId = partner.personId;
    s.player.relations.push({ personId: kid.id, kind: 'child', closeness: 90, sinceYear: s.year });
    // like a biological child, before the agency's flag
    const bio = characterOf(s, kid);
    expect(bio.lineage.birth[0]).not.toEqual({ kind: 'unknown' });
    s.player.flags[`adopted:${kid.id}`] = s.year;
    expect(birthParentsOf(s, kid)).toEqual([{ kind: 'unknown' }, { kind: 'unknown' }]);
    expect(raisedByOf(s, kid).map((r) => [r.personId, r.role])).toContainEqual([s.player.id, 'adoptive']);
    const c = keepCharacter(s, kid);
    expect(c.lineage.origin).toBe('founder');
    expect(c.dna).toEqual(inheritDna(visualSeed(s, kid), undefined, undefined, s.player.countryId));
    expect(c.dna).not.toEqual(bio.dna);
  });
  it('never takes dna from a step-parent', () => {
    const s = playKept(fresh(14), 14, 20);
    const step: Person = { id: 'step-x', firstName: 'Ali', lastName: 'Step', gender: 'male', birthYear: s.year - 40, stats: { happiness: 60, health: 60, smarts: 50, looks: 50 } };
    s.people[step.id] = step;
    s.player.relations.push({ personId: step.id, kind: 'father', closeness: 55, sinceYear: s.year, step: true });
    const me = { ...s.player, character: undefined };
    const c = characterOf(s, me);
    expect(c.lineage.birth.some((b) => b.kind === 'known' && b.personId === step.id)).toBe(false);
    expect(c.lineage.raisedBy).toContainEqual({ personId: step.id, role: 'step' });
  });
  it('leaves every stored character byte-identical across an heir handover', () => {
    let handovers = 0;
    for (const seed of [3, 4, 5, 7, 10, 11]) {
      const s = fresh(seed, seed % 2 ? 'tr' : 'us');
      playKept(s, seed, 120);
      if (!s.dead) continue;
      const kids = heirs(s);
      if (!kids.length) continue;
      // closeLife does not copy `character` onto the finished life yet: the lead adds it; emulated here
      const prev = s.people[s.player.id];
      if (prev && s.player.character) prev.character = s.player.character;
      keepAll(s);
      const before = snapshot(s);
      const heir = kids[0];
      const heirChar = heir.character;
      continueAsChild(s, heir.id);
      expect(s.player.id).toBe(heir.id);
      if (heirChar) expect(JSON.stringify(s.player.character)).toBe(JSON.stringify(heirChar));
      keepAll(s);
      playKept(s, seed + 1000, 10);
      const after = snapshot(s);
      for (const [id, json] of before) expect(after.get(id), id).toBe(json);
      // a step-parent the heir gained at the handover is never one of their birth parents
      for (const r of s.player.relations.filter((x) => x.step))
        expect(s.player.character?.lineage.birth.some((b) => b.kind === 'known' && b.personId === r.personId)).toBe(false);
      handovers++;
    }
    expect(handovers).toBeGreaterThanOrEqual(2);
  });
  it('maps V1 presentation into preferences so glasses and beard agree with the screen', () => {
    const s = playKept(fresh(21), 21, 60);
    for (const q of everyone(s)) {
      const c = q.character;
      if (!c || !q.presentation) continue;
      const at = lookAt(c, ageOf(s, q));
      const pres = q.presentation;
      const glassesOn = !!pres.glasses && ageOf(s, q) >= pres.glasses.from;
      expect(!!at.glasses, q.id).toBe(glassesOn);
      const beardOn = q.gender === 'male' && pres.beardFrom !== undefined && ageOf(s, q) >= pres.beardFrom && ageOf(s, q) >= 14;
      expect(at.facialHair === 'beard', q.id).toBe(beardOn);
      expect(c.marks.some((m) => m.type === 'mole')).toBe(!!q.look?.mole);
    }
  });
});
