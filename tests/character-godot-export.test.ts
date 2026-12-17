// Character System V2, workstream 3: the Godot character export (GODOT_EXPORT_SCHEMA) is a valid, versioned, pure
// function of saved data, covers every stage, and names the same things as godot/character/README.md.
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { activitiesFor } from '../src/content/registry';
import { ageUp, choose, continueAsChild, doActivity, newGame, passTorch, playerAge, torchHeirs } from '../src/engine/game';
import { createRng, type Rng } from '../src/engine/rng';
import type { GameState, Profile } from '../src/engine/types';
import { GODOT_EXPORT_SCHEMA, PART_SLOTS, type CharStage } from '../src/engine/character/schema';
import { GENES } from '../src/engine/character/genes';
import { lookAt } from '../src/engine/character/aging';
import { characterOf, keepCharacter } from '../src/engine/character/keep';
import {
  GODOT_BLEND_SHAPES,
  GODOT_BONES,
  GODOT_FACE_GENES,
  GODOT_HAIR,
  GODOT_IRIS,
  GODOT_MATERIAL_ROLES,
  GODOT_SKIN,
  GODOT_SLOTS,
  REF_HEIGHT_CM,
  exportForGodot,
  godotCharacter,
  godotSchemaVersion,
  optionIsMapped,
  type GodotCharacterExport,
} from '../src/engine/character/godot-export';

const PROFILE: Profile = { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true } };
const STAGES: CharStage[] = ['baby', 'child', 'teen', 'adult', 'middle', 'old'];
const HEX = /^#[0-9A-F]{6}$/;
/** Adult reference chain (godot-export.ts REF_SEGMENTS) in bone order, for the height check. */
const CHAIN: [string, number][] = [['foot_l', 0.04], ['shin_l', 0.235], ['thigh_l', 0.235], ['hips', 0.05], ['spine', 0.1], ['chest', 0.16], ['neck', 0.04], ['head', 0.14]];

function settle(s: GameState, bot: Rng) {
  for (let g = 0; s.pending && g < 8; g++) {
    const opts = s.pending.choices.filter((c) => !c.disabled);
    choose(s, bot.pick(opts.length ? opts : s.pending.choices).id);
  }
}
function playTo(s: GameState, bot: Rng, age: number) {
  while (!s.dead && playerAge(s) < age) {
    const all = activitiesFor(s.enabledPacks);
    const lf = all.filter((a) => a.group === 'Love' || a.group === 'Family');
    for (let i = 0; i < 2 && !s.dead; i++) {
      doActivity(s, bot.pick(lf.length ? lf : all).id);
      settle(s, bot);
    }
    if (s.dead) break;
    ageUp(s);
    settle(s, bot);
  }
}
function family(seed: number, age = 38) {
  const s = newGame({ firstName: 'Elif', lastName: 'Yıldız', gender: seed % 2 ? 'female' : 'male', countryId: 'tr', city: 'İstanbul', seed }, PROFILE);
  const bot = createRng(seed * 7919 + 17);
  playTo(s, bot, age);
  return { s, bot };
}

function checkPerson(p: GodotCharacterExport) {
  expect(p.schema).toBe(GODOT_EXPORT_SCHEMA);
  expect(STAGES).toContain(p.stage);
  expect(p.heightCm).toBeGreaterThan(40);
  expect(p.heightCm).toBeLessThan(215);
  for (const v of [p.build, p.hair.grey, p.hair.loss, p.face.lines]) expect(v >= 0 && v <= 1).toBe(true);
  for (const k of ['skin', 'lips', 'hair', 'hairNatural', 'brows', 'facialHair', 'iris'] as const) expect(p.colors[k]).toMatch(HEX);
  expect(p.colors.skin).toBe(GODOT_SKIN[p.colors.skinTone]);
  for (const k of ['top', 'bottom', 'shoes', 'accent'] as const) expect(p.wardrobe[k]).toMatch(HEX);
  expect(Object.keys(p.blendShapes).sort()).toEqual([...GODOT_BLEND_SHAPES].sort());
  for (const v of Object.values(p.blendShapes)) expect(v >= 0 && v <= 1).toBe(true);
  expect(Object.keys(p.skeleton.bones).sort()).toEqual([...GODOT_BONES].sort());
  for (const v of [...Object.values(p.skeleton.bones), ...Object.values(p.skeleton.segments)]) {
    expect(v).toHaveLength(3);
    for (const x of v) expect(x > 0.3 && x < 3).toBe(true);
  }
  // the chain (renormalised per age) keeps the figure at its height: Σ fraction × length factor = 1
  const sum = CHAIN.reduce((a, [b, f]) => a + f * p.skeleton.segments[b as keyof typeof p.skeleton.segments][1], 0);
  expect(Math.abs(sum - 1)).toBeLessThan(0.01);
  expect(Math.abs(p.skeleton.rootScale - p.heightCm / REF_HEIGHT_CM)).toBeLessThan(0.001);
  for (const [slot, s] of Object.entries(p.slots)) {
    expect(PART_SLOTS).toContain(slot);
    expect(s!.mesh).toBe(GODOT_SLOTS[slot as keyof typeof GODOT_SLOTS].mesh);
  }
  if (p.glasses) expect(p.slots.glasses?.variant).toBe(p.glasses.shape);
  if (p.facialHair !== 'none') expect(p.slots.facialHair?.variant).toBe(p.facialHair);
  JSON.parse(JSON.stringify(p));
}

describe('Godot character export', () => {
  it('is a valid, versioned family export', () => {
    const { s } = family(7102);
    const ex = exportForGodot(s);
    expect(ex.schema).toBe(GODOT_EXPORT_SCHEMA);
    expect(godotSchemaVersion(ex.schema)).toEqual({ major: 1, minor: 0 });
    expect(godotSchemaVersion('heirloom.character/1.0')).toBeNull();
    expect(ex.playerId).toBe(s.player.id);
    expect(ex.people[0].id).toBe(s.player.id);
    expect(ex.people.length).toBeGreaterThan(2);
    for (const p of ex.people) checkPerson(p);
  });

  it('is pure: same save, same bytes; the state and its RNG are untouched', () => {
    const { s } = family(7101);
    const before = JSON.stringify(s);
    const a = JSON.stringify(exportForGodot(s));
    const b = JSON.stringify(exportForGodot(s));
    expect(a).toBe(b);
    expect(JSON.stringify(s)).toBe(before);
    // the same seed played again gives the same export
    expect(JSON.stringify(exportForGodot(family(7101).s))).toBe(a);
  });

  it('gives one person the same values in two exports', () => {
    const { s } = family(7102);
    const all = exportForGodot(s);
    for (const p of all.people) {
      const alone = exportForGodot(s, [p.id]);
      expect(alone.people).toHaveLength(1);
      expect(alone.people[0]).toEqual(p);
    }
    expect(exportForGodot(s, ['nobody']).people).toHaveLength(0);
  });

  it('keeps the heir the same across the heir handover', () => {
    const { s, bot } = family(7102, 66);
    expect(s.dead).toBeFalsy();
    const heirs = torchHeirs(s);
    expect(heirs.length).toBeGreaterThan(0);
    const heir = heirs.map((h) => h.person).sort((a, b) => a.birthYear - b.birthYear)[0];
    const others = exportForGodot(s).people.map((p) => p.id);
    // characters are kept in the save (keepCharacter, as the game does when a face is first fixed); the export reads
    // the kept record, so the handover's new point of view cannot change anyone's dna or lineage
    for (const id of others) keepCharacter(s, id === s.player.id ? s.player : s.people[id]);
    const before = exportForGodot(s, others);
    passTorch(s, heir.id);
    continueAsChild(s, heir.id);
    settle(s, bot);
    expect(s.player.id).toBe(heir.id);
    const after = exportForGodot(s, others);
    // same year, same people: everything a renderer reads is unchanged (alive can only change by a death)
    const strip = (p: GodotCharacterExport) => ({ ...p, alive: true });
    const byId = new Map(after.people.map((p) => [p.id, p]));
    for (const p of before.people) {
      const q = byId.get(p.id);
      if (!q) continue;
      expect(strip(q)).toEqual(strip(p));
    }
    expect(byId.get(heir.id)).toBeDefined();
  });

  it('covers every stage with stage-true proportions', () => {
    const { s } = family(7100, 20);
    const c = characterOf(s, s.player);
    const meta = { id: s.player.id, firstName: s.player.firstName, lastName: s.player.lastName, born: s.player.birthYear, alive: true };
    const seen = new Set<CharStage>();
    const headRatio = (p: GodotCharacterExport) => 0.14 * p.skeleton.segments.head[1];
    let lastH = 0;
    const by: Partial<Record<CharStage, GodotCharacterExport>> = {};
    for (let age = 0; age <= 95; age++) {
      const p = godotCharacter(meta, c, lookAt(c, age));
      checkPerson(p);
      seen.add(p.stage);
      by[p.stage] ??= p;
      if (age <= 18) expect(p.heightCm).toBeGreaterThanOrEqual(lastH);
      lastH = p.heightCm;
      // pure in the age: asking twice gives the same
      expect(godotCharacter(meta, c, lookAt(c, age))).toEqual(p);
    }
    expect([...seen].sort()).toEqual([...STAGES].sort());
    expect(headRatio(by.baby!)).toBeGreaterThan(headRatio(by.child!));
    expect(headRatio(by.child!)).toBeGreaterThan(headRatio(by.adult!));
    expect(by.baby!.skeleton.hipsHeight).toBeLessThan(by.adult!.skeleton.hipsHeight);
    expect(by.baby!.blendShapes.age_baby).toBeGreaterThan(0.7);
    expect(by.adult!.blendShapes.age_baby).toBe(0);
    expect(by.old!.blendShapes.age_lines).toBeGreaterThanOrEqual(by.adult!.blendShapes.age_lines);
  });

  it('maps every gene option and colour name', () => {
    for (const g of GODOT_FACE_GENES) for (const o of GENES[g].options) expect(optionIsMapped(g, String(o)), `${g}.${o}`).toBe(true);
    for (const o of GENES.hairColor.options) expect(GODOT_HAIR[String(o)], `hair ${o}`).toMatch(HEX);
    for (const o of ['black', 'brown', 'blond', 'red', 'auburn']) expect(GODOT_HAIR[o], `dye ${o}`).toMatch(HEX);
    for (const o of GENES.eyeColor.options) expect(GODOT_IRIS[String(o)], `iris ${o}`).toMatch(HEX);
    // the 3D skin tones are the 2D Avatar's
    const avatar = readFileSync('src/ui/Avatar.tsx', 'utf8').match(/const SKIN = \[([^\]]+)\]/)![1];
    expect(avatar.match(/#[0-9A-Fa-f]{6}/g)).toEqual([...GODOT_SKIN]);
  });

  it('README names every slot, bone, blend shape and material role; samples are current', () => {
    const readme = readFileSync('godot/character/README.md', 'utf8');
    for (const slot of PART_SLOTS) expect(readme, slot).toContain(`| \`${slot}\``);
    for (const n of [...GODOT_BONES, ...GODOT_BLEND_SHAPES, ...GODOT_MATERIAL_ROLES]) expect(readme, n).toContain(`\`${n}\``);
    const dir = 'godot/character/samples';
    const files = readdirSync(dir).filter((f) => f.endsWith('.json'));
    expect(files.length).toBeGreaterThan(1);
    const stages = new Set<string>();
    for (const f of files) {
      const fam = JSON.parse(readFileSync(join(dir, f), 'utf8'));
      expect(fam.schema).toBe(GODOT_EXPORT_SCHEMA);
      for (const p of fam.people) {
        checkPerson(p);
        stages.add(p.stage);
      }
    }
    expect([...stages].sort()).toEqual([...STAGES].sort());
  });
});
