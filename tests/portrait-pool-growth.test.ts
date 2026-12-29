import { describe, expect, it } from 'vitest';
import '../src/content/registry';
import { ageUp, choose, newGame } from '../src/engine/game';
import { portraitOf } from '../src/engine/portraits';
import { PORTRAIT_IDENTITIES, IDENTITY_BY_ID } from '../src/content/portraits/identities';
import type { GameState, Profile } from '../src/engine/types';
import { existsSync } from 'node:fs';
import PAINTED from '../src/ui/portraits/painted.json';

/**
 * Growing the pool (36 → 60, Dec 2026) must not move a face anyone already saw: a save made with the old pool keeps
 * every stored identity, and the new identities are actually chosen for newcomers.
 */
const ORIGINAL_36 = new Set(['ayla', 'kofi', 'elin', 'mei', 'lucia', 'ana', 'amara', 'jonas', 'can', 'mateo', 'emre', 'thiago', 'murat', 'zeynep', 'giulia', 'burak', 'arjun', 'hasan', 'leyla', 'hana', 'kenji', 'omar', 'priya', 'carmen', 'ingrid', 'maeve', 'oskar', 'pavel', 'aisha', 'nadia', 'ravi', 'luis', 'nia', 'grace', 'tunde', 'samuel'].map((n) => `${n}-001`));
const profile: Profile = { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language: 'tr' } };

function play(seed: number, country: 'tr' | 'us', years: number): GameState {
  const s = newGame({ firstName: 'Deniz', lastName: 'Kaya', gender: seed % 2 ? 'female' : 'male', countryId: country, city: country === 'tr' ? 'İzmir' : 'Denver', seed }, profile);
  for (let y = 0; y < years && !s.dead; y++) {
    ageUp(s);
    for (let g = 0; s.pending && g < 8; g++) choose(s, (s.pending.choices.find((c) => !c.disabled) ?? s.pending.choices[0]).id);
  }
  return s;
}

function withOldPool<T>(fn: () => T): T {
  const removed = PORTRAIT_IDENTITIES.filter((i) => !ORIGINAL_36.has(i.id));
  for (const r of removed) { PORTRAIT_IDENTITIES.splice(PORTRAIT_IDENTITIES.indexOf(r), 1); delete IDENTITY_BY_ID[r.id]; }
  try { return fn(); } finally {
    for (const r of removed) { PORTRAIT_IDENTITIES.push(r); IDENTITY_BY_ID[r.id] = r; }
  }
}

describe('portrait pool growth', () => {
  it('keeps every stored face of a save made with the 36-identity pool', () => {
    for (const [seed, c] of [[3, 'tr'], [8, 'us'], [21, 'tr']] as const) {
      const s = withOldPool(() => play(seed, c, 40));
      const saved = JSON.parse(JSON.stringify(s)) as GameState;
      const before = Object.values(saved.people).filter((p) => p.portrait).map((p) => [p.id, p.portrait] as const);
      expect(before.length).toBeGreaterThanOrEqual(4);
      for (const [id, face] of before) expect(portraitOf(saved, saved.people[id])).toBe(face);
      // play on with the grown pool: stored faces still do not move
      for (let y = 0; y < 5 && !saved.dead; y++) { ageUp(saved); for (let g = 0; saved.pending && g < 8; g++) choose(saved, (saved.pending.choices.find((x) => !x.disabled) ?? saved.pending.choices[0]).id); }
      for (const [id, face] of before) if (saved.people[id]) expect(saved.people[id].portrait).toBe(face);
    }
  });

  it('gives new identities to newcomers in Turkish and US lives', () => {
    const used = new Set<string>();
    for (let seed = 1; seed <= 24; seed++) {
      const s = play(seed, seed % 2 ? 'tr' : 'us', 45);
      for (const p of Object.values(s.people)) { const f = portraitOf(s, p); if (f && !ORIGINAL_36.has(f)) used.add(f); }
    }
    const added = PORTRAIT_IDENTITIES.filter((i) => !ORIGINAL_36.has(i.id)).length;
    expect(used.size).toBeGreaterThanOrEqual(Math.ceil(added * 0.75));
  });
});

describe('faces outside the stored set', () => {
  it('only people who left the player\'s circle can show another face after the pool grows', () => {
    for (const [seed, c] of [[3, 'tr'], [8, 'us'], [21, 'tr'], [30, 'tr']] as const) {
      const s = withOldPool(() => play(seed, c, 40));
      const old = withOldPool(() => Object.values(s.people).map((p) => [p, portraitOf(s, p)] as const));
      const circle = new Set(s.player.relations.map((r) => r.personId));
      for (const [p, f] of old) {
        if (circle.has(p.id)) expect(p.portrait, `${p.id} in the circle has a stored face`).toBeTruthy();
        if (circle.has(p.id) || p.portrait) expect(portraitOf(s, p)).toBe(f);
      }
    }
  });
});

describe('covered hair', () => {
  it('every headscarf or wrap image is listed so the hair dye never paints the scarf', () => {
    for (const key of PAINTED.covered) expect(existsSync(`src/ui/portraits/img/${key}.webp`), key).toBe(true);
    for (const id of PORTRAIT_IDENTITIES.filter((i) => /headscarf|headwrap/.test(i.traits.hair)).map((i) => i.id))
      expect(PAINTED.covered.some((k) => k.startsWith(id + '-')), id).toBe(true);
  });
});
