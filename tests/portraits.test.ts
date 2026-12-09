import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync } from 'node:fs';
import '../src/content/registry';
import { ageUp, choose, newGame } from '../src/engine/game';
import { PORTRAIT_IDENTITIES, PORTRAIT_STAGES } from '../src/content/portraits/identities';
import { ageStage, candidates, choosePortrait, keepPortraits, portraitOf, portraitStage } from '../src/engine/portraits';
import { skinTone } from '../src/engine/skin';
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
  it('only offers the same gender and the exact skin tone', () => {
    for (const g of ['female', 'male'] as const)
      for (let t = 0; t < 6; t++) for (const i of candidates('x' + t, g, t)) expect([i.gender, i.skin]).toEqual([g, t]);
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
      const fits = candidates(p.id, p.gender, skinTone(s, p));
      const sharers = rel.filter((q) => q !== p && q.portrait === p.portrait).length + (s.player.portrait === p.portrait ? 1 : 0);
      // a repeat is only allowed when every fitting identity is already used nearby
      if (sharers) expect(fits.every((i) => rel.some((q) => q.portrait === i.id) || s.player.portrait === i.id)).toBe(true);
    }
  });
  it('falls back to the drawn avatar when no identity fits', () => {
    const s = play(5, 1);
    const ghost: Person = { ...s.player, id: 'ghost', skin: 2, portrait: undefined };
    expect(choosePortrait(s, ghost, [])).toBeUndefined();
    const q: Person = { ...s.player, id: 'q', portrait: 'not-an-identity' };
    expect(portraitStage(s, q)?.identity).toBe(choosePortrait(s, q));
  });
});
