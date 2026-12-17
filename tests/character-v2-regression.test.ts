import { beforeAll, describe, expect, it } from 'vitest';
import '../src/content/registry';
import { readFileSync } from 'node:fs';
import { characterOf, CHARACTER_V2_DATA, express, keepCharacter, lookAt, toAppearance, type CharacterV2, type GeneId, type PartManifest } from '../src/engine/character';
import { PART_SLOTS } from '../src/engine/character/schema';
import { pinParts, resolveParts } from '../src/ui/character/resolve';
import { renderPlan } from '../src/ui/character/render';
import { placeholderManifest } from '../src/ui/character/placeholder';
import { checkGame } from '../src/platform/save-guard';
import type { GameState, Person } from '../src/engine/types';
import { adopted, COUNTRIES, playDynasty, playYears, start, type Step } from './_character-play';

/**
 * Character System V2, workstream 4: regression suite for the V2 data (engine/character) and the 2D builder
 * (ui/character). Until the lead wires keepCharacter into keepPortrait, `v2Keeper` does what that wiring will do:
 * after every step, every person whose V1 face is fixed gets their record kept, `newFace` when the face came in
 * that same step.
 */
const FIX = 'tests/fixtures/character';
const OPTS = { allowPlaceholder: true };
const everyone = (s: GameState): Person[] => [s.player, ...Object.values(s.people).filter((p) => p.id !== s.player.id)];
const ageAt = (s: GameState, p: Person) => (p.deathYear ?? s.year) - p.birthYear;
const withoutCharacter = (s: GameState) => JSON.stringify(s, (k, x) => (k === 'character' ? undefined : x));

/**
 * Whether game.ts keeps V2 records itself (the lead's wiring: keepCharacter inside keepPortrait behind
 * CHARACTER_V2_DATA.on). Then the keeper below only checks; until then it does what the wiring has to do.
 */
function gameKeepsCharacters(): boolean {
  const was = CHARACTER_V2_DATA.on;
  CHARACTER_V2_DATA.on = true;
  try {
    return !!start(1, COUNTRIES[0], 'female').player.character;
  } finally {
    CHARACTER_V2_DATA.on = was;
  }
}
const WIRED = gameKeepsCharacters();

/**
 * Keeps V2 records like the planned wiring, and checks that a stored record never changes afterwards.
 * WIRING REQUIREMENT (found here): the player's record lives on `s.player`; `s.people[player.id]` is a stale copy
 * without it. At a handover continueAsChild copies `portrait` onto that copy but not `character`, so the old player
 * got a NEW record from the heir's point of view (other dna, lineage 'derived-v1'). game.ts must carry
 * `prev.character` to `s.people[prev.id]` exactly like `portrait`; the emulation below does that.
 */
function v2Keeper() {
  const hadFace = new Set<string>();
  const stored = new Map<string, string>();
  const rewritten: string[] = [];
  let last: Person | undefined;
  const step: Step = (s, label) => {
    if (!WIRED && last && last.id !== s.player.id && last.character && s.people[last.id] && !s.people[last.id].character) s.people[last.id].character = last.character;
    last = s.player;
    for (const p of everyone(s)) {
      if (!WIRED && p.portrait !== undefined && !p.character) keepCharacter(s, p, { newFace: !hadFace.has(p.id) });
      if (p.portrait !== undefined) hadFace.add(p.id);
      if (!p.character) continue;
      const now = JSON.stringify({ ...p.character, parts: undefined });
      const was = stored.get(p.id);
      if (was === undefined) stored.set(p.id, now);
      else if (was !== now) rewritten.push(`${label} y${s.year} ${p.id}`);
    }
  };
  return { step, rewritten, stored };
}

interface Family {
  s: GameState;
  events: string[];
  rewritten: string[];
  stored: Map<string, string>;
}
function family(k: number, keep = true, gens = 3): Family {
  const seed = 700 + k;
  const k2 = v2Keeper();
  const events: string[] = [];
  const onStep = keep ? k2.step : undefined;
  const was = CHARACTER_V2_DATA.on;
  CHARACTER_V2_DATA.on = keep;
  try {
    const s = start(seed, COUNTRIES[k % 6], k % 2 ? 'male' : 'female', { onStep });
    playDynasty(s, seed, gens, { onStep, events, adopt: k % 3 === 0 });
    return { s, events, rewritten: k2.rewritten, stored: k2.stored };
  } finally {
    CHARACTER_V2_DATA.on = was;
  }
}

// families are played once and shared by the tests below
const FAMILIES: Family[] = [];
const CHARS: { c: CharacterV2; age: number; id: string }[] = [];
beforeAll(() => {
  for (let k = 0; CHARS.length < 2000 && k < 200; k++) {
    const f = family(k);
    FAMILIES.push(f);
    for (const p of everyone(f.s)) if (p.character) CHARS.push({ c: p.character, age: Math.max(0, ageAt(f.s, p)), id: `${k}:${p.id}` });
  }
}, 600_000);

// ------------------------------------------------------------------------------------------------ assets

/** The manifest plus, for every slot, one more part (a copy of its first part) in catalog + 1. */
function withAddedParts(m: PartManifest): PartManifest {
  const next = m.catalog + 1;
  const added = PART_SLOTS.flatMap((slot) => {
    const first = m.parts.find((p) => p.slot === slot);
    return first ? [{ ...first, id: `${slot}.added.p9`, catalog: next }] : [];
  });
  return { ...m, catalog: next, parts: [...m.parts, ...added] };
}

describe('adding a part never changes a face', () => {
  it(`has 2000 characters from real games (V2 kept by ${WIRED ? 'game.ts' : 'the test, game.ts not wired yet'})`, () => {
    expect(CHARS.length).toBeGreaterThanOrEqual(2000);
  });

  for (const [name, before, after] of [
    ['a part per slot with catalog + 1', placeholderManifest(), withAddedParts(placeholderManifest())],
    ['the placeholder catalog 2', placeholderManifest(), placeholderManifest({ withCatalog2: true })],
  ] as const)
    it(`${name}: 0 changed pins and 0 changed render plans, now and at a later age`, () => {
      let changedPins = 0;
      let changedPlans = 0;
      let changedLater = 0;
      let freshUseNew = 0;
      const newIds = new Set(after.parts.filter((p) => p.catalog > before.catalog).map((p) => p.id));
      expect(newIds.size).toBeGreaterThan(0);
      for (const { c: orig, age } of CHARS) {
        const c = structuredClone(orig);
        const at = lookAt(c, age);
        pinParts(c, at, before, OPTS);
        const pins = JSON.stringify(c.parts);
        const plan = JSON.stringify(renderPlan(c, at, before, OPTS));
        if (pinParts(c, at, after, OPTS).length || JSON.stringify(c.parts) !== pins) changedPins++;
        if (JSON.stringify(renderPlan(c, at, after, OPTS)) !== plan) changedPlans++;
        // a stage not seen yet (a teen at 50): the character's ceiling keeps the new part out
        const later = lookAt(c, Math.min(age + 35, 99));
        if (JSON.stringify(resolveParts(c, later, before, OPTS)) !== JSON.stringify(resolveParts(c, later, after, OPTS))) changedLater++;
        // someone never seen before may get the new part
        const fresh = { ...structuredClone(orig), parts: {} };
        if (Object.values(resolveParts(fresh, at, after, OPTS)).some((p) => p && newIds.has(p.part))) freshUseNew++;
      }
      expect({ changedPins, changedPlans, changedLater }).toEqual({ changedPins: 0, changedPlans: 0, changedLater: 0 });
      expect(freshUseNew, 'new parts are reachable for new characters').toBeGreaterThan(0);
    }, 240_000);
});

// ------------------------------------------------------------------------------------------------ old saves

interface FixtureInfo { file: string; botSeed: number }
const FIXTURES = JSON.parse(readFileSync(`${FIX}/index.json`, 'utf8')) as FixtureInfo[];
const load = (file: string): GameState => {
  const c = checkGame(JSON.parse(readFileSync(`${FIX}/${file}`, 'utf8')));
  if (!c.ok) throw new Error(file);
  return c.game;
};

describe('old save -> derived V2 record that shows the V1 face', () => {
  for (const f of FIXTURES)
    it(`${f.file}: every kept record expresses the stored skin and look; V1 untouched; records stay over 5 years`, () => {
      const s = load(f.file);
      const v1 = withoutCharacter(s);
      const rng = s.rng;
      let derived = 0;
      let n = 0;
      for (const p of everyone(s)) {
        if (p.portrait === undefined) continue;
        // parents are kept on the way to their children, so some already have a record
        const had = !!p.character;
        const read = JSON.stringify(characterOf(s, p));
        if (!had) expect(p.character, 'characterOf stores nothing').toBeUndefined();
        const c = keepCharacter(s, p);
        expect(JSON.stringify(c), `${p.id}: characterOf = keepCharacter`).toBe(read);
        n++;
        if (c.lineage.origin === 'derived-v1') derived++;
        const e = express(c.dna);
        if (p.skin !== undefined) expect(e.skin, `${p.id} skin`).toBe(p.skin);
        if (p.look) expect(toAppearance(e, c.marks.some((m) => m.type === 'mole')), `${p.id} look`).toEqual(p.look);
        expect(lookAt(c, Math.max(0, ageAt(s, p))).expressed.skin).toBe(e.skin);
      }
      expect(n).toBeGreaterThan(0);
      if (f.file !== 'fresh-0.json') expect(derived, 'some records had to be fitted to their V1 face').toBeGreaterThan(0);
      expect(s.rng, 'keeping draws no random number').toBe(rng);
      expect(withoutCharacter(s), 'V1 fields untouched').toBe(v1);
      // play on with V2 kept: records never change, V1 faces as without V2
      const before = new Map(everyone(s).filter((p) => p.character).map((p) => [p.id, JSON.stringify(p.character)]));
      const plain = load(f.file);
      const k2 = v2Keeper();
      const was = CHARACTER_V2_DATA.on;
      CHARACTER_V2_DATA.on = true;
      try {
        playYears(s, f.botSeed, 5, { onStep: k2.step });
      } finally {
        CHARACTER_V2_DATA.on = was;
      }
      playYears(plain, f.botSeed, 5);
      expect(k2.rewritten).toEqual([]);
      for (const [id, c] of before) {
        const p = id === s.player.id ? s.player : s.people[id];
        if (p) expect(JSON.stringify(p.character), id).toBe(c);
      }
      expect(withoutCharacter(s) === withoutCharacter(plain), 'same save as V1 without V2').toBe(true);
    }, 60_000);
});

// ------------------------------------------------------------------------------------------------ determinism, handover

describe('determinism and handovers', () => {
  it('two runs of the same families give byte-identical records', () => {
    for (let k = 0; k < 3; k++) {
      const a = family(k);
      const b = family(k);
      expect(JSON.stringify(everyone(b.s).map((p) => p.character ?? null)) === JSON.stringify(everyone(a.s).map((p) => p.character ?? null))).toBe(true);
      expect(JSON.stringify(everyone(a.s).map((p) => p.character ?? null))).toBe(JSON.stringify(everyone(FAMILIES[k].s).map((p) => p.character ?? null)));
    }
  }, 120_000);

  it('V2 on changes nothing else in the save, the events or the RNG (full save, faces included)', () => {
    for (let k = 0; k < 3; k++) {
      const off = family(k, false);
      const on = family(k, true);
      expect(on.events.join(' ')).toBe(off.events.join(' '));
      expect(on.s.rng).toBe(off.s.rng);
      expect(withoutCharacter(on.s) === withoutCharacter(off.s), `family ${k}`).toBe(true);
    }
  }, 240_000);

  it('no stored record ever changes: heir handovers (continueAsChild, passTorch) leave every record identical', () => {
    const handovers = FAMILIES.filter((f) => f.s.dynasty.generation >= 2).length;
    expect(handovers).toBeGreaterThanOrEqual(10);
    for (const f of FAMILIES) {
      expect(f.rewritten).toEqual([]);
      for (const p of everyone(f.s)) if (p.character) expect(JSON.stringify({ ...p.character, parts: undefined })).toBe(f.stored.get(p.id));
    }
  });
});

// ------------------------------------------------------------------------------------------------ lineage

/** Genes keepCharacter never fits to a V1 face: always exactly one allele from each birth parent. */
const EXACT: GeneId[] = ['jaw', 'eyeShape', 'brow', 'nose', 'mouth', 'ears', 'height', 'greyOnset', 'hairLoss', 'lines'];

describe('lineage invariants', () => {
  const all = () => FAMILIES.flatMap((f) => everyone(f.s).filter((p) => p.character).map((p) => ({ f, p, c: p.character! })));
  const byId = (f: Family, id: string) => (id === f.s.player.id ? f.s.player : f.s.people[id]);

  it('known birth parents exist, are older than the child and are never the same person twice', () => {
    let known = 0;
    for (const { f, p, c } of all()) {
      const ids = c.lineage.birth.filter((b) => b.kind === 'known').map((b) => (b as { personId: string }).personId);
      expect(new Set(ids).size, p.id).toBe(ids.length);
      for (const id of ids) {
        known++;
        const parent = byId(f, id);
        expect(parent, `${p.id} parent ${id}`).toBeDefined();
        expect(parent.birthYear, `${p.id} parent ${id}`).toBeLessThan(p.birthYear);
      }
      const n = ids.length;
      expect(c.lineage.origin === 'derived-v1' || c.lineage.origin === (n === 2 ? 'inherited' : n === 1 ? 'half-known' : 'founder'), `${p.id} origin ${c.lineage.origin} with ${n} known`).toBe(true);
    }
    expect(known).toBeGreaterThan(500);
  });

  it('a child takes exactly one allele of every unfitted gene from each known birth parent', () => {
    let checked = 0;
    for (const { f, p, c } of all())
      c.lineage.birth.forEach((b, side) => {
        if (b.kind !== 'known') return;
        const parent = byId(f, b.personId);
        if (!parent?.character) return;
        for (const g of EXACT) expect(parent.character.dna[g], `${p.id} ${g} from ${parent.id}`).toContain(c.dna[g][side]);
        checked++;
      });
    expect(checked).toBeGreaterThan(300);
  });

  it('adopted children: birth parents unknown, raised by the adopters', () => {
    let n = 0;
    for (const f of FAMILIES)
      for (const id of [...adopted(f.s), ...Object.values(f.s.people).flatMap((q) => Object.keys((q as { flags?: Record<string, number> }).flags ?? {}).filter((x) => x.startsWith('adopted:')).map((x) => x.slice(8)))]) {
        const q = f.s.people[id];
        if (!q?.character) continue;
        n++;
        expect(q.character.lineage.birth.every((b) => b.kind === 'unknown'), id).toBe(true);
        expect(q.character.lineage.raisedBy?.some((r) => r.role === 'adoptive'), id).toBe(true);
      }
    expect(n).toBeGreaterThan(0);
  });

  it('step-parents never become birth parents', () => {
    for (const f of FAMILIES) {
      const steps = new Set(f.s.player.relations.filter((r) => r.step).map((r) => r.personId));
      for (const p of everyone(f.s)) for (const b of p.character?.lineage.birth ?? []) if (b.kind === 'known') expect(steps.has(b.personId), `${p.id} <- step ${b.personId}`).toBe(false);
    }
  });

  it('partners and spouses (nobody\'s child in the save) have unknown birth parents', () => {
    let n = 0;
    for (const f of FAMILIES) {
      const s = f.s;
      for (const r of s.player.relations) {
        if (r.kind !== 'partner' && r.kind !== 'spouse') continue;
        const p = s.people[r.personId];
        if (!p?.character || Object.values(s.people).some((x) => x.childIds?.includes(p.id))) continue;
        n++;
        expect(p.character.lineage.birth, p.id).toEqual([{ kind: 'unknown' }, { kind: 'unknown' }]);
      }
    }
    expect(n).toBeGreaterThan(5);
  });

  it('brothers and sisters born in the family share their birth parents; grandchildren descend from their parent', () => {
    let sibs = 0;
    let grand = 0;
    for (const f of FAMILIES) {
      const s = f.s;
      for (const parent of everyone(s)) {
        const kids = (parent.childIds ?? []).map((id) => s.people[id]).filter((k) => k?.character && !k.character.lineage.birth.every((b) => b.kind === 'unknown'));
        for (const k of kids) {
          const ids = k.character!.lineage.birth.flatMap((b) => (b.kind === 'known' ? [b.personId] : []));
          expect(ids, `${k.id} child of ${parent.id}`).toContain(parent.id);
          if (parent.character?.lineage.birth.some((b) => b.kind === 'known')) grand++;
        }
        for (let i = 1; i < kids.length; i++) {
          const a = kids[0].character!.lineage.birth.find((b) => b.kind === 'known' && b.personId === parent.id);
          const b = kids[i].character!.lineage.birth.find((x) => x.kind === 'known' && x.personId === parent.id);
          expect(!!a && !!b).toBe(true);
          sibs++;
        }
      }
    }
    expect(sibs).toBeGreaterThan(20);
    expect(grand, 'children of children').toBeGreaterThan(5);
  });
});
