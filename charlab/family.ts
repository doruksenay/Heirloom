// Character lab data (DEV ONLY, never in a build: only the root index.html is a build entry). A real game: newGame,
// a bot life to death, the heir handover (which records a step-parent when the old player had remarried), then the
// heir's own life with the adoption agency. Characters come from keepCharacter on that save (WS1, engine/character).
import '../src/content/registry';
import { adopted, COUNTRIES, handOver, playYears, start } from '../tests/_character-play';
import { ageOf } from '../src/engine/context';
import { keepCharacter } from '../src/engine/character/keep';
import type { GameState, Person } from '../src/engine/types';
import type { CharacterV2 } from '../src/engine/character/schema';

export interface LabPerson {
  id: string;
  name: string;
  age: number;
  dead: boolean;
  /** Tree row: 0 founders (+ step), 1 children, 2 grandchildren. */
  gen: 0 | 1 | 2;
  role: 'founder' | 'step' | 'player' | 'sibling' | 'child' | 'adopted';
  character: CharacterV2;
}

export interface LabFamily {
  seed: number;
  people: LabPerson[];
  /** What the search did not find (shown in the lab). */
  missing: string[];
}

const PREFERRED = [197, 62, 171, 29];

function play(seed: number): GameState | null {
  const s = start(seed, COUNTRIES[seed % 6], seed % 2 ? 'male' : 'female');
  playYears(s, seed, 120);
  if (!handOver(s, seed)) return null;
  playYears(s, seed + 1, 40, { adopt: true });
  return s;
}

function score(s: GameState): { ok: boolean; missing: string[] } {
  const rel = s.player.relations;
  const ad = adopted(s);
  const missing: string[] = [];
  if (!rel.some((r) => r.step)) missing.push('step parent');
  if (!ad.length) missing.push('adopted child');
  if (!rel.some((r) => r.kind === 'child' && !ad.includes(r.personId))) missing.push('birth child (grandchild of the founders)');
  return { ok: !missing.length, missing };
}

/** Finds a seed whose real family has a step parent, an adopted child and a birth child (bounded search). */
export function labFamily(): LabFamily {
  let best: { s: GameState; seed: number; missing: string[] } | null = null;
  const seeds = [...PREFERRED, ...Array.from({ length: 80 }, (_, i) => i + 1)];
  for (const seed of seeds) {
    const s = play(seed);
    if (!s) continue;
    const sc = score(s);
    if (!best || sc.missing.length < best.missing.length) best = { s, seed, missing: sc.missing };
    if (sc.ok) break;
  }
  if (!best) throw new Error('charlab: no playable family found');
  const { s, seed, missing } = best;
  const p = s.player;
  const ad = adopted(s);
  const who = (id: string): Person | undefined => (id === p.id ? p : s.people[id]);
  const out: LabPerson[] = [];
  const add = (q: Person | undefined, gen: LabPerson['gen'], role: LabPerson['role']) => {
    if (!q || out.some((x) => x.id === q.id)) return;
    out.push({ id: q.id, name: `${q.firstName} ${q.lastName}`, age: ageOf(s, q), dead: q.deathYear !== undefined, gen, role, character: keepCharacter(s, q) });
  };
  // founders first, so keepCharacter stores parents before children (it would anyway, this keeps the order readable)
  for (const r of p.relations) if ((r.kind === 'mother' || r.kind === 'father') && !r.step) add(who(r.personId), 0, 'founder');
  for (const r of p.relations) if ((r.kind === 'mother' || r.kind === 'father') && r.step) add(who(r.personId), 0, 'step');
  add(p, 1, 'player');
  for (const r of p.relations) if (r.kind === 'sibling') add(who(r.personId), 1, 'sibling');
  for (const r of p.relations) if (r.kind === 'child') add(who(r.personId), 2, ad.includes(r.personId) ? 'adopted' : 'child');
  return { seed, people: out, missing };
}
