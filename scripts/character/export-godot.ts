/**
 * Character System V2: plays N seeded families with the real game code and writes their Godot character exports
 * (GODOT_EXPORT_SCHEMA, src/engine/character/godot-export.ts) as JSON, for godot/character/ and the 3D prototypes.
 *
 * Run: npx vite-node scripts/character/export-godot.ts [outDir=godot/character/samples] [families=3] [seed=7100]
 *
 * Per family: a TR life played by a seeded bot (Love/Family activities so there are children) to age 38, exported
 * (`<seed>-a-<year>.json`); then aged to 66, the torch passed to the eldest child, and the heir's family exported
 * (`<seed>-b-<year>.json`). Two families together cover every stage (baby .. old). The export itself is pure:
 * same save -> same bytes.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ageUp, choose, continueAsChild, doActivity, newGame, passTorch, playerAge, torchHeirs } from '../../src/engine/game';
import { activitiesFor } from '../../src/content/registry';
import { createRng, type Rng } from '../../src/engine/rng';
import type { GameState, Profile } from '../../src/engine/types';
import { exportForGodot, type GodotFamilyExport } from '../../src/engine/character/godot-export';

const free: Profile = { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true } };

function settle(s: GameState, bot: Rng) {
  let guard = 0;
  while (s.pending && guard++ < 8) {
    const opts = s.pending.choices.filter((c) => !c.disabled);
    if (!opts.length) break;
    choose(s, bot.pick(opts).id);
  }
}

/** Plays until the player is `age` (or dies). Bot: two Love/Family activities a year. */
export function playTo(s: GameState, bot: Rng, age: number) {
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

export function playFamily(seed: number): { first: GodotFamilyExport; second?: GodotFamilyExport } {
  const s = newGame({ firstName: 'Elif', lastName: 'Yıldız', gender: seed % 2 ? 'female' : 'male', countryId: 'tr', city: 'İstanbul', seed }, free);
  s.lang = 'tr';
  const bot = createRng(seed * 7919 + 17);
  playTo(s, bot, 38);
  const first = exportForGodot(s);
  playTo(s, bot, 66);
  if (s.dead) return { first };
  const heirs = torchHeirs(s);
  if (!heirs.length) return { first };
  const eldest = heirs.map((h) => h.person).sort((a, b) => a.birthYear - b.birthYear)[0];
  passTorch(s, eldest.id);
  continueAsChild(s, eldest.id);
  if (s.dead) return { first };
  return { first, second: exportForGodot(s) };
}

const out = process.argv[2] ?? 'godot/character/samples';
const n = Number(process.argv[3] ?? 3);
const seed0 = Number(process.argv[4] ?? 7100);
mkdirSync(out, { recursive: true });
const stages = new Set<string>();
for (let i = 0; i < n; i++) {
  const seed = seed0 + i;
  const { first, second } = playFamily(seed);
  for (const [tag, fam] of [['a', first], ['b', second]] as const) {
    if (!fam) continue;
    const file = join(out, `${seed}-${tag}-${fam.year}.json`);
    writeFileSync(file, JSON.stringify(fam, null, 1) + '\n');
    for (const p of fam.people) stages.add(p.stage);
    console.log(`${file}: ${fam.people.length} people (${fam.people.map((p) => `${p.name.first} ${p.age} ${p.stage}`).join(', ')})`);
  }
}
console.log(`stages: ${[...stages].join(', ')}`);
