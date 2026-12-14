import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync } from 'node:fs';
import '../src/content/registry';
import { ageUp, choose, newGame } from '../src/engine/game';
import { IDENTITY_BY_ID, PORTRAIT_IDENTITIES, PORTRAIT_STAGES } from '../src/content/portraits/identities';
import { RECENT, portraitSalt, activeResolver, rasterPoolResolver, ageStage, candidates, choosePortrait, keepPortrait, keepPortraits, portraitOf, portraitStage } from '../src/engine/portraits';
import { parentsOf, skinTone } from '../src/engine/skin';
import type { GameState, Lang, Person, Profile } from '../src/engine/types';

const profile = (language: Lang): Profile => ({ entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language } });
const IMG = new URL('../src/ui/portraits/img/', import.meta.url);

function play(seed: number, years: number): GameState {
  const s = newGame({ firstName: 'Deniz', lastName: 'Kaya', gender: 'female', countryId: 'us', city: 'Denver', seed }, profile('en'));
  for (let y = 0; y < years && !s.dead; y++) {
    ageUp(s);
    // the first enabled answer; a disabled one leaves the question open (other suites guard the same way)
    for (let g = 0; s.pending && g < 8; g++) choose(s, (s.pending.choices.find((c) => !c.disabled) ?? s.pending.choices[0]).id);
  }
  return s;
}

describe('portrait pool', () => {
  it('has a file for every stage an identity lists, and no stray files', () => {
    const want = new Set<string>();
    for (const i of PORTRAIT_IDENTITIES) for (const st of i.stages) want.add(`${i.id}-${st}.webp`);
    for (const f of want) expect(existsSync(new URL(f, IMG)), f).toBe(true);
    const have = readdirSync(IMG).filter((f) => f.endsWith('.webp'));
    expect(have.filter((f) => !want.has(f))).toEqual([]);
  });
  it('has at least one identity for every gender and skin tone', () => {
    for (const g of ['female', 'male'] as const) for (let t = 0; t < 6; t++) expect(PORTRAIT_IDENTITIES.some((i) => i.gender === g && i.skin === t), `${g} ${t}`).toBe(true);
  });
  it('tags every identity with physical looks', () => {
    for (const i of PORTRAIT_IDENTITIES) for (const k of ['face', 'build', 'hairColor', 'hairType', 'eyeColor', 'freckles', 'mole'] as const) expect(i.look[k], `${i.id} ${k}`).toBeDefined();
  });
  it('uses unique ids, valid tones and the six stages', () => {
    expect(new Set(PORTRAIT_IDENTITIES.map((i) => i.id)).size).toBe(PORTRAIT_IDENTITIES.length);
    for (const i of PORTRAIT_IDENTITIES) {
      expect(i.skin).toBeGreaterThanOrEqual(0);
      expect(i.skin).toBeLessThanOrEqual(5);
      for (const st of i.stages) expect(PORTRAIT_STAGES).toContain(st);
    }
  });
  it('maps ages onto the six stages like the drawn avatar', () => {
    expect([0, 2, 3, 12, 13, 19, 20, 44, 45, 64, 65, 99].map(ageStage)).toEqual(['baby', 'baby', 'child', 'child', 'teen', 'teen', 'adult', 'adult', 'middle', 'middle', 'old', 'old']);
  });
});

describe('portrait identity manager', () => {
  it('offers the same gender and the exact skin tone, or with a spread the next tones too', () => {
    for (const g of ['female', 'male'] as const)
      for (let t = 0; t < 6; t++) {
        for (const i of candidates('x' + t, g, t)) expect([i.gender, i.skin]).toEqual([g, t]);
        for (const i of candidates('x' + t, g, t, undefined, '', 1)) expect(i.gender === g && Math.abs(i.skin - t) <= 1).toBe(true);
      }
  });
  it('is deterministic and needs no RNG', () => {
    const a = play(11, 30);
    const b = play(11, 30);
    const ids = (s: GameState) => s.player.relations.map((r) => portraitOf(s, s.people[r.personId]) ?? '-');
    expect(ids(a)).toEqual(ids(b));
    expect(a.rng).toEqual(b.rng);
  });
  it('stores faces once and never moves a stored one', () => {
    const s = play(7, 25);
    const all = [s.player as Person, ...s.player.relations.map((r) => s.people[r.personId])];
    for (const p of all) {
      const fits = candidates(p.id, p.gender, skinTone(s, p)).length > 0;
      expect(p.portrait !== undefined, p.firstName).toBe(fits);
    }
    const fixed = all.map((p) => p.portrait);
    // a stored face survives even when the pool would now choose differently
    const someone = all.find((p) => p.portrait);
    if (someone) {
      someone.portrait = PORTRAIT_IDENTITIES.find((i) => i.id !== someone.portrait)!.id;
      keepPortraits(s);
      expect(portraitOf(s, someone)).toBe(someone.portrait);
      someone.portrait = fixed[all.indexOf(someone)];
    }
    ageUp(s);
    expect(all.map((p) => p.portrait)).toEqual(fixed);
  });
  it('keeps close family apart while another identity fits', () => {
    const s = play(3, 40);
    const rel = s.player.relations.map((r) => s.people[r.personId]).filter((p) => p.portrait);
    for (const p of rel) {
      const fits = candidates(p.id, p.gender, skinTone(s, p), undefined, '', 1);
      const sharers = rel.filter((q) => q !== p && q.portrait === p.portrait).length + (s.player.portrait === p.portrait ? 1 : 0);
      // a repeat is only allowed when every fitting identity is already used nearby
      if (sharers) expect(fits.every((i) => rel.some((q) => q.portrait === i.id) || s.player.portrait === i.id)).toBe(true);
    }
  });
  it('prefers faces nobody alive wears, and frees the faces of the dead', () => {
    const s = play(5, 1);
    const tone = skinTone(s, s.player);
    const pool = candidates('x', 'female', tone);
    if (pool.length < 2) return; // needs a second identity in this cell
    const mk = (id: string, portrait?: string, deathYear?: number): Person => ({ ...s.player, id, gender: 'female', skin: tone, portrait, look: undefined, deathYear });
    s.player.relations = [];
    s.player.portrait = undefined;
    s.portraitRecent = [];
    // every fitting face but the last is worn by a living stranger: the last one wins
    pool.slice(0, -1).forEach((i, n) => (s.people['w' + n] = mk('w' + n, i.id)));
    expect(choosePortrait(s, mk('new'))).toBe(pool[pool.length - 1].id);
    // once those strangers are dead their faces are free again, so the hash order decides
    pool.slice(0, -1).forEach((_, n) => (s.people['w' + n].deathYear = s.year));
    expect(choosePortrait(s, mk('new'))).toBe(candidates('new', 'female', tone, undefined, portraitSalt(s))[0].id);
  });
  it('gives a big family of one tone different faces, borrowing the next tone before any repeat', () => {
    const s = play(5, 1);
    const tone = 2;
    s.player = { ...s.player, gender: 'female', skin: tone, portrait: undefined, look: undefined, relations: [] };
    s.people[s.player.id] = s.player;
    s.portraitRecent = [];
    keepPortrait(s, s.player);
    const daughters: Person[] = [];
    for (let k = 0; k < 6; k++) {
      const d: Person = { ...s.player, id: 'd' + k, portrait: undefined, look: undefined, presentation: undefined, skin: tone, childIds: [] };
      s.people[d.id] = d;
      s.player.relations.push({ personId: d.id, kind: "child" } as GameState["player"]["relations"][number]);
      keepPortrait(s, d);
      daughters.push(d);
    }
    const faces = daughters.map((d) => d.portrait);
    expect(new Set(faces).size).toBe(6);
    expect(faces).not.toContain(s.player.portrait);
    // the exact tone first, then the neighbours; the stored tone follows the face
    for (const d of daughters) expect(d.skin).toBe(IDENTITY_BY_ID[d.portrait!].skin);
    for (const d of daughters) expect(Math.abs(d.skin! - tone)).toBeLessThanOrEqual(1);
    expect(daughters.filter((d) => d.skin === tone).length).toBe(candidates('x', 'female', tone).length - 1);
  });
  it('keeps brothers and sisters apart even before they are in the player\'s records', () => {
    const s = play(5, 1);
    const tone = 1;
    s.portraitRecent = [];
    const mom: Person = { ...s.player, id: 'm', gender: 'female', skin: tone, portrait: undefined, look: undefined, presentation: undefined, childIds: [] };
    s.people.m = mom;
    const kids: Person[] = [];
    for (let k = 0; k < 4; k++) {
      const c: Person = { ...mom, id: 'g' + k, childIds: [] };
      s.people[c.id] = c;
      mom.childIds!.push(c.id);
      keepPortrait(s, c);
      kids.push(c);
    }
    expect(new Set(kids.map((c) => c.portrait)).size).toBe(4);
  });
  it('fixes the skin tone together with the face', () => {
    const s = play(9, 20);
    for (const p of [s.player as Person, ...s.player.relations.map((r) => s.people[r.personId])])
      if (p.portrait && p.skin !== undefined && IDENTITY_BY_ID[p.portrait]) expect(p.skin, p.firstName).toBe(IDENTITY_BY_ID[p.portrait].skin);
  });
  it('remembers recent choices and spreads new faces over the pool', () => {
    const s = play(5, 1);
    s.player.relations = [];
    s.portraitRecent = [];
    const tone = 2;
    const n = candidates('x', 'male', tone).length;
    const got: string[] = [];
    for (let k = 0; k < n; k++) {
      const p: Person = { ...s.player, id: 'r' + k, gender: 'male', skin: tone, portrait: undefined, look: undefined };
      s.people[p.id] = p;
      keepPortrait(s, p);
      got.push(p.portrait!);
    }
    expect(new Set(got).size).toBe(n);
    expect(s.portraitRecent!.length).toBeLessThanOrEqual(RECENT);
  });
  it('keeps a dead parent out of the faces of the family, but lets a friend reuse it', () => {
    const s = play(5, 1);
    const tone = skinTone(s, s.player);
    const pool = candidates('x', 'male', tone);
    if (pool.length < 2) return;
    const dad: Person = { ...s.player, id: 'dad', gender: 'male', skin: tone, portrait: pool[0].id, look: undefined, deathYear: s.year - 1 };
    s.people.dad = dad;
    s.player.relations = [{ personId: 'dad', kind: 'father', closeness: 50, sinceYear: s.year }];
    s.portraitRecent = [];
    for (let k = 0; k < 20; k++) {
      const bro: Person = { ...s.player, id: 'b' + k, gender: 'male', skin: tone, portrait: undefined, look: undefined };
      s.people[bro.id] = bro;
      s.player.relations.push({ personId: bro.id, kind: 'sibling', closeness: 50, sinceYear: s.year });
      expect(choosePortrait(s, bro)).not.toBe(dad.portrait);
      s.player.relations.pop();
      s.player.relations.push({ personId: bro.id, kind: 'friend', closeness: 50, sinceYear: s.year });
      if (choosePortrait(s, bro) === dad.portrait) return; // a friend may wear it
      s.player.relations.pop();
    }
    throw new Error('no friend ever reused the dead father\'s face');
  });
  it('goes through one resolver, the painted pool in 1.0', () => {
    expect(activeResolver()).toBe(rasterPoolResolver);
    expect(activeResolver().kind).toBe('raster-pool');
  });
  it('stores lasting looks with the first face, and a stored look steers a new face', () => {
    const s = play(9, 20);
    // someone the game knows no parents for takes the looks of their first face; a child takes after the parents
    // (engine/looks.ts), so their looks may differ from the face's
    for (const p of [s.player as Person, ...s.player.relations.map((r) => s.people[r.personId])]) {
      if (!p.portrait) continue;
      expect(p.look, p.firstName).toBeDefined();
      if (!parentsOf(s, p).some((x) => x.look)) expect(p.look, p.firstName).toEqual(PORTRAIT_IDENTITIES.find((i) => i.id === p.portrait)!.look);
    }
    s.player.relations = [];
    s.portraitRecent = [];
    const tone = 2;
    for (const want of candidates('x', 'male', tone)) {
      const q: Person = { ...s.player, id: 'look-' + want.id, gender: 'male', skin: tone, portrait: undefined, look: { ...want.look } };
      const got = PORTRAIT_IDENTITIES.find((i) => i.id === choosePortrait(s, q))!;
      expect(got.look).toEqual(want.look);
    }
  });
  it('gives different first families different faces from game to game', () => {
    const faces = new Set<string>();
    for (let seed = 1; seed <= 8; seed++) {
      const s = play(seed, 1);
      faces.add([s.player, ...s.player.relations.map((r) => s.people[r.personId])].map((p) => p.portrait ?? '-').join(','));
    }
    expect(faces.size).toBeGreaterThan(1);
  });
  it('falls back to the drawn avatar when no identity fits', () => {
    const s = play(5, 1);
    const ghost: Person = { ...s.player, id: 'ghost', skin: 2, portrait: undefined };
    expect(choosePortrait(s, ghost, [])).toBeUndefined();
    const q: Person = { ...s.player, id: 'q', portrait: 'not-an-identity' };
    expect(portraitStage(s, q)?.identity).toBe(choosePortrait(s, q));
  });
});
