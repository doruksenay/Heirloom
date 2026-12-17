import { describe, expect, it } from 'vitest';
import '../src/content/registry';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { IDENTITY_BY_ID, PORTRAIT_IDENTITIES, PORTRAIT_STAGES } from '../src/content/portraits/identities';
import { portraitOf } from '../src/engine/portraits';
import { checkGame } from '../src/platform/save-guard';
import type { GameState, Person } from '../src/engine/types';
import { adopted, COUNTRIES, inCircle, onPickers, playDynasty, playYears, start, who, type Step } from './_character-play';

/**
 * Character System V2, workstream 4: the V1 guard. Whatever V2 adds (engine/character, ui/character), the painted
 * pool, the faces stored in old saves, the faces players have already seen and the story (the game's RNG) stay as
 * they were. Fixtures: scripts/character/make-fixtures.ts.
 */
const FIX = 'tests/fixtures/character';
const IMG = 'src/ui/portraits/img';
const V1_KEYS = ['portrait', 'look', 'skin', 'presentation'] as const;

interface FixtureInfo { file: string; what: string; botSeed: number }
const FIXTURES = JSON.parse(readFileSync(`${FIX}/index.json`, 'utf8')) as FixtureInfo[];

/** Opens a fixture the way storage.ts opens a save: JSON text -> parse -> checkGame. */
function load(file: string): GameState {
  const c = checkGame(JSON.parse(readFileSync(`${FIX}/${file}`, 'utf8')));
  if (!c.ok) throw new Error(`${file}: ${c.problems.join(', ')}`);
  return c.game;
}
const everyone = (s: GameState): Person[] => [s.player, ...Object.values(s.people).filter((p) => p.id !== s.player.id)];
const v1Of = (p: Person) => JSON.stringify(V1_KEYS.map((k) => p[k] ?? null));

// ------------------------------------------------------------------------------------------------ the painted pool

describe('V1 painted pool is never shrunk', () => {
  const v1 = JSON.parse(readFileSync(`${FIX}/identities-v1.json`, 'utf8')) as { id: string; gender: string; skin: number; stages: string[] }[];

  it('has at least the 60 identities and 360 stage images V1 shipped, ids unique, all 6 stages each', () => {
    expect(PORTRAIT_IDENTITIES.length).toBeGreaterThanOrEqual(60);
    expect(v1.length).toBe(60);
    const ids = PORTRAIT_IDENTITIES.map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const i of PORTRAIT_IDENTITIES) expect([...i.stages].sort(), i.id).toEqual([...PORTRAIT_STAGES].sort());
    const files = new Set(readdirSync(IMG).filter((f) => f.endsWith('.webp')));
    expect(files.size).toBeGreaterThanOrEqual(360);
    for (const i of PORTRAIT_IDENTITIES) for (const st of PORTRAIT_STAGES) expect(files.has(`${i.id}-${st}.webp`), `${i.id}-${st}`).toBe(true);
  });

  it('keeps every V1 identity with the same gender, tone and stages', () => {
    for (const o of v1) {
      const now = IDENTITY_BY_ID[o.id];
      expect(now, o.id).toBeDefined();
      expect({ gender: now.gender, skin: now.skin, stages: now.stages }, o.id).toEqual({ gender: o.gender, skin: o.skin, stages: o.stages });
    }
  });
});

// ------------------------------------------------------------------------------------------------ old saves

describe('old saves (no `character` field) keep every stored face', () => {
  it('has the five fixtures and none carries V2 data', () => {
    expect(FIXTURES.map((f) => f.file).sort()).toEqual(['adopted.json', 'dynasty-2gen.json', 'fresh-0.json', 'life-40.json', 'step-parent.json']);
    for (const f of FIXTURES) expect(readFileSync(`${FIX}/${f.file}`, 'utf8').includes('"character"'), f.file).toBe(false);
  });

  it('the fixtures are what they claim to be', () => {
    const s = (f: string) => load(f);
    expect(s('fresh-0.json').year).toBe(s('fresh-0.json').player.birthYear);
    expect(s('dynasty-2gen.json').dynasty.generation).toBeGreaterThanOrEqual(2);
    expect(adopted(s('adopted.json')).length).toBeGreaterThan(0);
    expect(s('step-parent.json').player.relations.some((r) => r.step)).toBe(true);
  });

  for (const f of FIXTURES)
    it(`${f.file}: ${f.what}; portrait/look/skin/presentation unchanged after load and 5 more years`, () => {
      const s = load(f.file);
      const before = new Map(everyone(s).filter((p) => p.portrait).map((p) => [p.id, v1Of(p)]));
      expect(before.size).toBeGreaterThanOrEqual(3);
      // on load, the face shown is the stored one
      for (const p of everyone(s)) if (p.portrait) expect(portraitOf(s, p), p.id).toBe(p.portrait);
      playYears(s, f.botSeed, 5);
      // like the real save: write, read back, check
      const again = checkGame(JSON.parse(JSON.stringify(s)));
      expect(again.ok).toBe(true);
      const after = (again as { game: GameState }).game;
      for (const [id, v] of before) {
        const p = id === after.player.id ? after.player : after.people[id];
        if (!p) continue; // left the save
        expect(v1Of(p), id).toBe(v);
        expect(portraitOf(after, p), id).toBe(p.portrait);
      }
    }, 60_000);
});

// ------------------------------------------------------------------------------------------------ the face shown

/**
 * Watches every face on screen after every step; a face, once shown or stored, must never change. Faces first shown
 * in the player's records (the family screen) are `changes`; faces first shown only on a picker (heir cards at a
 * death, torch heirs, grandchildren) and changed later are `pickerChanges` (known V1 bug 2, below).
 */
function faceWatch() {
  const shown = new Map<string, { face: string | undefined; picker: boolean }>();
  const stored = new Map<string, string>();
  const changes: string[] = [];
  const pickerChanges: string[] = [];
  const seenKinds = new Set<string>();
  const step: Step = (s, label) => {
    const circle = new Set(inCircle(s));
    for (const id of [...circle, ...onPickers(s)]) {
      const face = portraitOf(s, who(s, id));
      const was = shown.get(id);
      if (!was) shown.set(id, { face, picker: !circle.has(id) });
      else if (was.face !== face) {
        (was.picker ? pickerChanges : changes).push(`${label} y${s.year} ${id}: shown ${was.face} -> ${face}`);
        shown.set(id, { face, picker: was.picker });
      }
    }
    for (const p of everyone(s)) {
      if (!p.portrait) continue;
      const was = stored.get(p.id);
      if (was === undefined) stored.set(p.id, p.portrait);
      else if (was !== p.portrait) {
        changes.push(`${label} y${s.year} ${p.id}: stored ${was} -> ${p.portrait}`);
        stored.set(p.id, p.portrait);
      }
    }
    for (const r of s.player.relations) seenKinds.add(r.step ? 'step' : r.kind);
    seenKinds.add(label.split(':')[0]);
    if (adopted(s).length) seenKinds.add('adopted');
  };
  return { step, changes, pickerChanges, shown, seenKinds };
}

const DYNASTIES = COUNTRIES.flatMap((country, c) => (['female', 'male'] as const).map((gender, g) => ({ country, gender, seed: 40 + c * 2 + g })));
const results = new Map<number, ReturnType<typeof faceWatch> & { gens: number }>();
function dynasty(d: (typeof DYNASTIES)[number]) {
  let r = results.get(d.seed);
  // a family whose first life ends without an heir is replaced by the next seed (+100), up to 5 times
  for (let seed = d.seed; !r && seed < d.seed + 500; seed += 100) {
    const w = faceWatch();
    const s = start(seed, d.country, d.gender, { onStep: w.step });
    const gens = playDynasty(s, seed, 3, { onStep: w.step, adopt: seed % 3 === 0 });
    if (gens >= 2 || seed + 100 >= d.seed + 500) results.set(d.seed, (r = { ...w, gens }));
  }
  if (!r) throw new Error('unreachable');
  return r;
}

describe('the face shown never changes', () => {
  for (const d of DYNASTIES)
    it(`${d.country.id} ${d.gender}: up to 3 generations (siblings, partners, children, adoption, grandchildren, torch and heir handovers)`, () => {
      const r = dynasty(d);
      expect(r.changes).toEqual([]);
      expect(r.gens).toBeGreaterThanOrEqual(2);
      expect(r.shown.size).toBeGreaterThan(8);
    }, 120_000);

  it('the runs above together cover every family case', () => {
    const kinds = new Set<string>();
    let multi = 0;
    for (const d of DYNASTIES) {
      const r = dynasty(d);
      for (const x of r.seenKinds) kinds.add(x);
      if (r.gens >= 3) multi++;
    }
    for (const need of ['sibling', 'child', 'mother', 'father', 'grandparent', 'adopted', 'continueAsChild', 'passTorch'])
      expect(kinds.has(need), `${need} (seen: ${[...kinds].join(' ')})`).toBe(true);
    expect(kinds.has('partner') || kinds.has('spouse')).toBe(true);
    expect(multi, 'dynasties reaching a 3rd generation').toBeGreaterThanOrEqual(6);
  }, 240_000);

  /**
   * KNOWN V1 BUG 2 (found by this suite, 17 Dec 2026): a person first seen only on a picker (an heir card on the
   * Summary screen, a torch heir or grandchild on the Family screen) is not kept, so continueAsChild, which keeps the
   * family first (skin, looks, faces of others), can give them another face: in these 12 dynasties 7 people, among
   * them the heir who becomes the player (seed 49: heir card hasan-001, player murat-001). Fix belongs in game.ts
   * (keep heirs' and grandchildren's faces when the picker can show them). When it is fixed this test fails: drop `.fails`.
   */
  it('V1 BUG 2 (fixed): faces first shown on heir / torch / grandchild pickers never change', () => {
    const all = DYNASTIES.flatMap((d) => dynasty(d).pickerChanges.map((c) => `seed ${d.seed} ${c}`));
    expect(all).toEqual([]);
  }, 240_000);
});

// ------------------------------------------------------------------------------------------------ RNG flow

const FACE = new Set(['portrait', 'portraitRecent', 'look', 'presentation', 'skin', 'character']);
/** The save without anything that only draws faces (scripts/character/baseline-faceless.ts), plus `character`. */
export const faceless = (s: GameState) => JSON.stringify(s, (k, x) => (FACE.has(k) ? undefined : x));

/** Workstream 1's module, when it has landed (loaded by a computed path so this file runs without it). */
async function v2(): Promise<Record<string, any> | undefined> {
  const path = '../src/engine/character/' + 'index';
  try {
    return await import(/* @vite-ignore */ path);
  } catch {
    return undefined;
  }
}

function family(seed: number, k: number, onStep?: Step) {
  const events: string[] = [];
  const s = start(seed, COUNTRIES[k % 6], k % 2 ? 'male' : 'female', { onStep });
  playDynasty(s, seed, 2, { onStep, events, adopt: k % 2 === 0 });
  return { json: faceless(s), events: events.join(' ') };
}

describe('V2 data never moves the story (RNG flow guard)', () => {
  it('a dynasty with V2 data on and kept after every step is byte-identical to V1 without faces', async () => {
    const mod = await v2();
    if (!mod?.keepCharacter) {
      console.warn('[character-v1-guard] engine/character/index.ts (keepCharacter) not there yet: RNG guard skipped');
      return;
    }
    const keepAll: Step = (s) => {
      for (const p of everyone(s)) mod.keepCharacter(s, p);
    };
    const flag = mod.CHARACTER_V2_DATA as { on: boolean } | undefined;
    const was = flag?.on;
    for (let k = 0; k < 4; k++) {
      const seed = 900 + k;
      if (flag) flag.on = false;
      const off = family(seed, k);
      if (flag) flag.on = true;
      let on;
      try {
        on = family(seed, k, keepAll);
      } finally {
        if (flag) flag.on = was ?? false;
      }
      expect(on.events, `seed ${seed} events`).toBe(off.events);
      expect(on.json === off.json, `seed ${seed} save`).toBe(true);
    }
  }, 240_000);
});

describe('fixture images', () => {
  it('every face stored in a fixture has its stage images', () => {
    for (const f of FIXTURES)
      for (const p of everyone(load(f.file)))
        if (p.portrait) for (const st of PORTRAIT_STAGES) expect(existsSync(`${IMG}/${p.portrait}-${st}.webp`), `${f.file} ${p.id}`).toBe(true);
  });
});
