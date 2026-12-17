import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve as resolvePath } from 'node:path';
import { CHARACTER_SCHEMA, PART_SLOTS, type CharacterAt, type CharacterV2, type CharStage, type PartManifest, type PartSlot } from '../src/engine/character/schema';
import { GENES } from '../src/engine/character/genes';
import { founderDna } from '../src/engine/character/dna';
import { agingOf, lookAt } from '../src/engine/character/aging';
import { bodyOf } from '../src/engine/character/body';
import { loadManifest, validateManifest, CHAR_STAGES } from '../src/ui/character/manifest';
import { candidates, pinParts, resolveParts, slotActive } from '../src/ui/character/resolve';
import { renderPlan, TINT, mix } from '../src/ui/character/render';
import { placeholderManifest, placeholderSvg, PH_HAIR_STYLES } from '../src/ui/character/placeholder';

const AGES = [0, 1, 3, 8, 13, 17, 25, 40, 55, 70, 85];
const STYLES = ['hair.long.straight', 'hair.bob', 'hair.bun', 'hair.short.crop', 'hair.medium.swept', 'hair.short.curly'];
const PH = { allowPlaceholder: true };
const M1 = loadManifest(placeholderManifest());
const M2 = loadManifest(placeholderManifest({ withCatalog2: true }));

/** A generated person (no game state): WS1 dna/aging/body with varied preferences, all from the index. */
function person(i: number): CharacterV2 {
  const seed = `test-salt:p${i}`;
  const gender = i % 2 ? 'male' : 'female';
  const dna = founderDna(seed, gender, ['tr', 'us', 'jp', 'br'][i % 4]);
  return {
    schema: CHARACTER_SCHEMA,
    visualSeed: seed,
    gender,
    dna,
    lineage: { birth: [{ kind: 'unknown' }, { kind: 'unknown' }], origin: 'founder' },
    aging: agingOf(dna, gender, seed),
    body: { ...bodyOf(dna, gender), ...(i % 5 === 0 ? { fitness: (i % 7) / 6 } : {}) },
    marks: i % 3 === 0 ? [{ type: 'mole', at: 'cheekL', from: 0 }] : [],
    preferences: {
      hairStyle: [{ value: 'hair.baby', from: 0 }, { value: 'hair.child.bob', from: 3 }, { value: STYLES[i % STYLES.length], from: 13 }],
      glasses: i % 4 === 0 ? [{ value: { shape: i % 8 ? 'round' : 'rect', frame: 'gold' }, from: 30 }] : [],
      facialHair: gender === 'male' && i % 3 ? [{ value: (['stubble', 'moustache', 'beard'] as const)[i % 3], from: 20 }] : [],
      headwear: i % 11 === 0 ? [{ value: 'headscarf', from: 40 }] : i % 13 === 0 ? [{ value: 'cap', from: 17 }] : [],
    },
    wardrobe: { style: (['casual', 'smart', 'work', 'sport', 'traditional'] as const)[i % 5], palette: i % 10 },
    parts: {},
  };
}
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));
const shuffled = (m: PartManifest): PartManifest => ({ ...m, parts: [...m.parts].reverse() });

describe('part manifest', () => {
  it('placeholder manifests are valid', () => {
    expect(validateManifest(placeholderManifest())).toEqual([]);
    expect(validateManifest(placeholderManifest({ withCatalog2: true }))).toEqual([]);
  });
  it('rejects bad manifests with every problem listed', () => {
    const m = placeholderManifest();
    const bad = { ...m, schema: 'x', parts: [...m.parts, { ...m.parts[0] }, { ...m.parts[1], id: 'new.one', catalog: 5 }] };
    const errs = validateManifest(bad);
    expect(errs.some((e) => e.includes('schema'))).toBe(true);
    expect(errs.some((e) => e.includes('duplicate id'))).toBe(true);
    expect(errs.some((e) => e.includes('above the manifest catalog'))).toBe(true);
    expect(() => loadManifest(bad)).toThrow();
  });
  it('every placeholder file draws', () => {
    for (const p of M2.parts) for (const s of p.stages) {
      const f = p.files![s]!;
      expect(placeholderSvg(f)).toMatch(/^<svg/);
      if ((p.tint?.length ?? 0) > 1) for (const ch of p.tint!) expect(placeholderSvg(f.replace('.svg', `.${ch}.svg`))).toMatch(/^<svg/);
    }
  });
});

describe('resolver', () => {
  it('is deterministic and independent of manifest order', () => {
    for (let i = 0; i < 200; i++) {
      const c = person(i);
      for (const age of AGES) {
        const at = lookAt(c, age);
        const a = resolveParts(c, at, M1, PH);
        expect(resolveParts(clone(c), at, M1, PH)).toEqual(a);
        expect(resolveParts(c, at, shuffled(M1), PH)).toEqual(a);
      }
    }
  });

  it('placeholders are excluded by default', () => {
    const c = person(1);
    const r = resolveParts(c, lookAt(c, 30), M1);
    expect(Object.values(r).every((p) => p === undefined)).toBe(true);
    pinParts(c, lookAt(c, 30), M1);
    expect(c.parts).toEqual({});
  });

  it('pins once and never re-chooses', () => {
    for (let i = 0; i < 200; i++) {
      const c = person(i);
      const before = AGES.map((a) => resolveParts(c, lookAt(c, a), M1, PH));
      for (const a of AGES) pinParts(c, lookAt(c, a), M1, PH);
      const pins = clone(c.parts);
      expect(Object.keys(pins).length).toBeGreaterThan(5);
      // pinning wrote what an unpinned resolve showed
      expect(AGES.map((a) => resolveParts(c, lookAt(c, a), M1, PH))).toEqual(before);
      // a second pass writes nothing, also with a newer manifest
      for (const a of AGES) expect(pinParts(c, lookAt(c, a), M2, PH)).toEqual([]);
      expect(c.parts).toEqual(pins);
      // every pin records the same catalog (the ceiling)
      expect(new Set(Object.values(c.parts).map((p) => p!.catalog))).toEqual(new Set([1]));
    }
  });

  it('pin keys: lifelong for all-stage parts, per stage otherwise, qualified by changing values', () => {
    const c = person(3);
    for (const a of AGES) pinParts(c, lookAt(c, a), M1, PH);
    const keys = Object.keys(c.parts);
    expect(keys).toContain('eyes');
    expect(keys).toContain('head');
    expect(keys.some((k) => k.startsWith('hairFront@adult#'))).toBe(true);
    expect(keys.some((k) => /^outfit#/.test(k) || /^outfit@/.test(k))).toBe(true);
    expect(keys.some((k) => k.startsWith('body#'))).toBe(true);
  });

  it('catalog ceiling: a new part changes no existing face and no new choice for 1000 existing characters', () => {
    let reachable = 0;
    for (let i = 0; i < 1000; i++) {
      // existing character, fully seen: every stage pinned
      const seen = person(i);
      for (const a of AGES) pinParts(seen, lookAt(seen, a), M1, PH);
      // existing character only seen as a baby: later stages are NEW resolutions after the new parts arrived
      const young = person(i);
      pinParts(young, lookAt(young, 0), M1, PH);
      for (const a of AGES) {
        expect(resolveParts(seen, lookAt(seen, a), M2, PH)).toEqual(resolveParts(seen, lookAt(seen, a), M1, PH));
        expect(resolveParts(young, lookAt(young, a), M2, PH)).toEqual(resolveParts(young, lookAt(young, a), M1, PH));
        expect(renderPlan(young, lookAt(young, a), M2, PH)).toEqual(renderPlan(young, lookAt(young, a), M1, PH));
      }
      const youngPins = clone(young.parts);
      for (const a of AGES) pinParts(young, lookAt(young, a), M2, PH);
      expect(Object.values(young.parts).every((p) => !p!.part.endsWith('.p2'))).toBe(true);
      expect(Object.entries(youngPins).every(([k, v]) => JSON.stringify(young.parts[k]) === JSON.stringify(v))).toBe(true);
      // a NEW character (no pins) can get the new parts
      const fresh = person(i);
      if (AGES.some((a) => Object.values(resolveParts(fresh, lookAt(fresh, a), M2, PH)).some((p) => p?.part.endsWith('.p2')))) reachable++;
    }
    expect(reachable).toBeGreaterThan(50);
  });

  it('a retired part still resolves for old pins but is never chosen anew', () => {
    const c = person(2);
    pinParts(c, lookAt(c, 30), M1, PH);
    const eyes = c.parts.eyes!.part;
    const retired = loadManifest({ ...placeholderManifest(), parts: placeholderManifest().parts.map((p) => (p.id === eyes ? { ...p, status: 'retired' as const } : p)) });
    expect(resolveParts(c, lookAt(c, 30), retired, PH).eyes?.part).toBe(eyes);
    expect(resolveParts(c, lookAt(c, 70), retired, PH).eyes?.part).toBe(eyes);
    for (let i = 0; i < 300; i++) {
      const n = person(i);
      expect(resolveParts(n, lookAt(n, 30), retired, PH).eyes?.part).not.toBe(eyes);
    }
  });
});

describe('render plan', () => {
  it('draws in PART_SLOTS order with aging applied', () => {
    let lossSeen = false;
    let linesSeen = false;
    for (let i = 0; i < 100; i++) {
      const c = person(i);
      for (const age of AGES) {
        const at = lookAt(c, age);
        const plan = renderPlan(c, at, M1, PH);
        const idx = plan.ops.map((o) => PART_SLOTS.indexOf(o.slot));
        expect(idx).toEqual([...idx].sort((a, b) => a - b));
        for (const op of plan.ops) {
          if (op.kind !== 'layer') continue;
          if (op.slot === 'lines') {
            expect(op.alpha).toBeCloseTo(at.lines);
            linesSeen = true;
          }
          const hair = op.tints.find((t) => t.channel === 'hair');
          if (hair) expect(hair.color).toBe(mix(TINT.hair[at.hairColorShown], '#d8d8d8', at.grey));
          if (op.slot === 'hairFront' && at.hairLoss > 0) {
            expect(op.erase).toBeDefined();
            lossSeen = true;
          }
          if (op.slot === 'eyes') expect(op.tints.map((t) => t.mask)).toEqual([op.file.replace('.svg', '.skin.svg'), op.file.replace('.svg', '.iris.svg')]);
        }
        expect(plan.ops.filter((o) => o.kind === 'mark').length).toBe(at.marks.length);
      }
    }
    expect(lossSeen && linesSeen).toBe(true);
  });
});

describe('placeholder coverage', () => {
  const base = lookAt(person(0), 30);
  const at = (stage: CharStage, gender: 'female' | 'male', over: Partial<CharacterAt> = {}, expressed: Partial<CharacterAt['expressed']> = {}): CharacterAt => ({
    ...base,
    stage,
    gender,
    age: { baby: 1, child: 8, teen: 16, adult: 30, middle: 55, old: 75 }[stage],
    wardrobe: { style: stage === 'baby' ? 'baby' : 'casual', palette: 0 },
    ...over,
    expressed: { ...base.expressed, ...expressed },
  });
  const covered = (slot: PartSlot, a: CharacterAt) => !slotActive(slot, a) || candidates(slot, a, M1, 1, PH).length > 0;

  it('every slot, stage, gender and expressed gene option has a part', () => {
    for (const stage of CHAR_STAGES)
      for (const gender of ['female', 'male'] as const) {
        const genes: [keyof CharacterAt['expressed'], readonly (string | number)[]][] = (['faceShape', 'jaw', 'eyeShape', 'eyeColor', 'brow', 'nose', 'mouth', 'ears', 'hairColor', 'hairTexture', 'skin'] as const).map((g) => [g, GENES[g].options]);
        for (const [g, options] of genes)
          for (const o of options) {
            const a = at(stage, gender, {}, { [g]: o, freckles: true });
            for (const slot of PART_SLOTS) expect(covered(slot, a), `${slot} ${stage} ${gender} ${g}=${o}`).toBe(true);
          }
        for (const f of GENES.faceShape.options) for (const j of GENES.jaw.options) expect(covered('head', at(stage, gender, {}, { faceShape: f as string, jaw: j as string }))).toBe(true);
        for (const build of [0, 0.5, 1]) expect(covered('body', at(stage, gender, { build }))).toBe(true);
        for (const style of [undefined, ...Object.keys(PH_HAIR_STYLES), ...STYLES]) for (const tex of GENES.hairTexture.options) for (const slot of ['hairBack', 'hairFront'] as const) expect(covered(slot, at(stage, gender, style ? { hairStyle: style } : {}, { hairTexture: tex as string })), `${slot} ${stage} ${style} ${tex}`).toBe(true);
        for (const shape of ['round', 'rect'] as const) expect(covered('glasses', at(stage, gender, { glasses: { shape, frame: 'black' } }))).toBe(true);
        for (const h of ['headscarf', 'cap', 'wrap'] as const) expect(covered('headwear', at(stage, gender, { headwear: h }))).toBe(true);
        if (stage !== 'baby' && stage !== 'child') for (const f of ['stubble', 'moustache', 'beard'] as const) expect(covered('facialHair', at(stage, gender, { facialHair: f }))).toBe(true);
        if (stage !== 'baby') for (const style of ['casual', 'smart', 'work', 'sport', 'traditional'] as const) expect(covered('outfit', at(stage, gender, { wardrobe: { style, palette: 1 } }))).toBe(true);
        expect(covered('lines', at(stage, gender, { lines: 0.5 }))).toBe(true);
      }
  });

  it('real looks over a lifetime fill every active slot', () => {
    for (let i = 0; i < 300; i++) {
      const c = person(i);
      for (const age of AGES) {
        const a = lookAt(c, age);
        const r = resolveParts(c, a, M1, PH);
        for (const slot of PART_SLOTS) if (slotActive(slot, a)) expect(r[slot], `${slot} age ${age} p${i}`).toBeDefined();
      }
    }
  });
});

describe('dev-only builder stays out of the game', () => {
  /** Every module the app entry (index.html → src/main.tsx) reaches through static and dynamic relative imports. */
  function appGraph(): Set<string> {
    const root = resolvePath(__dirname, '..');
    const entry = /<script[^>]+src="\/([^"]+)"/.exec(readFileSync(join(root, 'index.html'), 'utf8'))![1];
    const seen = new Set<string>();
    const file = (base: string): string | undefined => {
      for (const c of [base, `${base}.ts`, `${base}.tsx`, `${base}.js`, join(base, 'index.ts'), join(base, 'index.tsx')]) if (existsSync(c) && statSync(c).isFile()) return c;
      return undefined;
    };
    const walk = (f: string) => {
      const rel = relative(root, f);
      if (seen.has(rel)) return;
      seen.add(rel);
      if (!/\.(tsx?|js)$/.test(f)) return;
      const src = readFileSync(f, 'utf8');
      for (const m of src.matchAll(/(?:from\s*|import\s*\(?\s*)['"](\.{1,2}\/[^'"?]+)/g)) {
        const next = file(resolvePath(dirname(f), m[1]));
        if (next) walk(next);
      }
      for (const m of src.matchAll(/import\.meta\.glob\(\s*['"]([^'"]+)/g)) seen.add(relative(root, resolvePath(dirname(f), m[1])));
    };
    walk(join(root, entry));
    return seen;
  }
  it('the app never imports the V2 builder, its placeholders or the lab (no visual switch yet)', () => {
    const graph = [...appGraph()];
    expect(graph.length).toBeGreaterThan(100);
    expect(graph).toContain('src/ui/Avatar.tsx'); // the walker does reach the portrait code
    expect(graph.filter((m) => m.startsWith('src/ui/character') || m.startsWith('charlab'))).toEqual([]);
  });
  it('vite builds only the root index.html (no extra inputs that could pick up charlab)', () => {
    const cfg = readFileSync(resolvePath(__dirname, '../vite.config.ts'), 'utf8');
    expect(cfg).not.toMatch(/charlab|rollupOptions\s*:\s*\{[^}]*input/);
  });
});
