/**
 * Character System V2, workstream 4: old-save fixtures for tests/character-v1-guard.test.ts. Each fixture is a real save
 * (the JSON the game writes) made by the V1 code, with no `character` field on anyone, so the V2 code can be checked
 * against saves from before it existed. Written once and committed; re-run only to add a fixture (an existing one must
 * stay as it was: the tests compare V2 behaviour with exactly these bytes).
 *
 * Run: npx vite-node scripts/character/make-fixtures.ts [--force]
 *   without --force an existing fixture file is left alone.
 */
import '../../src/content/registry';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { adopted, COUNTRIES, handOver, playYears, start } from '../../tests/_character-play';
import type { GameState } from '../../src/engine/types';
import { PORTRAIT_IDENTITIES } from '../../src/content/portraits/identities';

const DIR = 'tests/fixtures/character';
const force = process.argv.includes('--force');

export interface FixtureInfo {
  file: string;
  what: string;
  /** Seed for the bot that plays on in the tests. */
  botSeed: number;
}

function strip(s: GameState): GameState {
  const out = JSON.parse(JSON.stringify(s)) as GameState;
  delete (out.player as { character?: unknown }).character;
  for (const p of Object.values(out.people)) delete (p as { character?: unknown }).character;
  return out;
}

const made: FixtureInfo[] = [];
function save(file: string, what: string, s: GameState, botSeed: number, check: (s: GameState) => string | undefined) {
  const bad = check(s);
  if (bad) throw new Error(`${file}: ${bad}`);
  made.push({ file, what, botSeed });
  const path = `${DIR}/${file}`;
  if (existsSync(path) && !force) return console.log(`kept    ${path}`);
  writeFileSync(path, JSON.stringify(strip(s)) + '\n');
  console.log(`written ${path}`);
}

mkdirSync(DIR, { recursive: true });

{
  const s = start(101, COUNTRIES[0], 'female');
  save('fresh-0.json', 'a new Türkiye family at age 0, nothing played', s, 1101, (x) => (x.year === x.player.birthYear ? undefined : 'not at age 0'));
}
{
  const s = start(202, COUNTRIES[1], 'male');
  playYears(s, 202, 40);
  save('life-40.json', 'a US life played 40 years by the bot', s, 1202, (x) => (x.dead ? 'died before 40' : x.year - x.player.birthYear === 40 ? undefined : 'not 40'));
}
{
  const s = start(1, COUNTRIES[1], 'female');
  playYears(s, 1, 120);
  if (!handOver(s, 1)) throw new Error('dynasty: no heir');
  playYears(s, 301, 3);
  save('dynasty-2gen.json', 'a 2-generation dynasty: played to death, continueAsChild, 3 more years', s, 1301, (x) => (x.dynasty.generation >= 2 && !x.dead ? undefined : 'no second generation'));
}
{
  const s = start(1, COUNTRIES[1], 'female');
  playYears(s, 1, 45, { adopt: true });
  save('adopted.json', 'a life with a baby adopted through base.adopt', s, 1401, (x) => (adopted(x).length && x.player.relations.some((r) => r.kind === 'child' && adopted(x).includes(r.personId)) ? undefined : 'no adopted child'));
}
{
  const s = start(74, COUNTRIES[74 % 6], 'male');
  playYears(s, 74, 120);
  if (!handOver(s, 74)) throw new Error('step: no heir');
  save('step-parent.json', 'an heir whose late parent remarried: a step-parent on record (Relation.step)', s, 1501, (x) => (x.player.relations.some((r) => r.step) ? undefined : 'no step-parent'));
}

// the painted pool as it shipped with V1: the guard test checks none of these is ever removed or loses a stage
const idsPath = `${DIR}/identities-v1.json`;
if (!existsSync(idsPath) || force) writeFileSync(idsPath, JSON.stringify(PORTRAIT_IDENTITIES.map((i) => ({ id: i.id, gender: i.gender, skin: i.skin, stages: i.stages })), null, 1) + '\n');

writeFileSync(`${DIR}/index.json`, JSON.stringify(made, null, 2) + '\n');
console.log(`${made.length} fixtures in ${DIR}`);
