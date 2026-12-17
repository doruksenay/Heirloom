/**
 * Character System V2, bug repro (GPT independent test, 17 Dec 2026): in 3000 Türkiye starts the player's portrait
 * identity changed between age 0 and age 1 in 2055 games. Shows the face the UI draws at age 0 (portraitOf, as Avatar
 * does, without keeping it), plays one year, and compares with the stored face at age 1. Also for parents and siblings.
 *
 * Run: npx vite-node scripts/character/repro-first-year.ts [n=3000] [mode=ui|keep]
 *   ui   = what the game does (no keep before the first screen)
 *   keep = keepPortraits(s) right after newGame (GPT's workaround), for comparison
 */
import '../../src/content/registry';
import { ageUp, choose, newGame } from '../../src/engine/game';
import { keepPortraits, portraitOf } from '../../src/engine/portraits';
import { getCountry } from '../../src/engine/world';
import type { Profile } from '../../src/engine/types';

const N = Number(process.argv[2] ?? 3000);
const MODE = process.argv[3] ?? 'ui';
const profile: Profile = { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language: 'tr' } };
const cities = getCountry('tr').cities;
let player = 0, family = 0, famTotal = 0, anyChanged = 0;
for (let i = 0; i < N; i++) {
  const s = newGame({ firstName: 'Deniz', lastName: 'Kaya', gender: i % 2 ? 'male' : 'female', countryId: 'tr', city: cities[i % cities.length], seed: 1000 + i }, profile);
  if (MODE === 'keep') keepPortraits(s);
  const ids = [s.player.id, ...s.player.relations.map((r) => r.personId)];
  const shown = new Map(ids.map((id) => [id, portraitOf(s, id === s.player.id ? s.player : s.people[id])]));
  ageUp(s);
  for (let g = 0; s.pending && g < 8; g++) choose(s, (s.pending.choices.find((c) => !c.disabled) ?? s.pending.choices[0]).id);
  let changed = false;
  for (const id of ids) {
    const q = id === s.player.id ? s.player : s.people[id];
    const now = portraitOf(s, q);
    if (id === s.player.id) { if (now !== shown.get(id)) { player++; changed = true; } }
    else { famTotal++; if (now !== shown.get(id)) { family++; changed = true; } }
  }
  if (changed) anyChanged++;
}
console.log(`mode=${MODE} starts=${N} player face changed 0->1: ${player} (${((100 * player) / N).toFixed(1)}%); family faces changed: ${family}/${famTotal}; games with any change: ${anyChanged}`);
