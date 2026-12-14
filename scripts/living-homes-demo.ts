// Living homes pilot: builds real saves (real engine, real choices) for the three home states and the heir's view.
// Usage: npx vite-node scripts/living-homes-demo.ts <outDir> [tr|en] [seed]
// Writes rented.json, first-home.json, improved.json, heir.json and sold.json (GameState saves) plus a text summary.
import { mkdirSync, writeFileSync } from 'node:fs';
import { ageUp, buyFurniture, choose, continueAsChild, doActivity, finishLife, newGame } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { moveTo } from '../src/content/base/activities-home';
import { homeStoryView } from '../src/content/base/home-living';
import { addPet } from '../src/engine/pets';
import type { GameState, Lang } from '../src/engine/types';

const [out = 'living-homes', lang = 'tr', seedArg = '11'] = process.argv.slice(2);
const seed = Number(seedArg);
mkdirSync(out, { recursive: true });

function start(): GameState {
  const s = newGame(
    { firstName: 'Ayşe', lastName: 'Yılmaz', gender: 'female', countryId: 'tr', city: 'İzmir', seed },
    { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language: lang as Lang } },
  );
  s.player.birthYear = s.year - 34;
  s.player.money = 150_000;
  return s;
}
const save = (name: string, s: GameState) => {
  writeFileSync(`${out}/${name}.json`, JSON.stringify(s));
  const v = homeStoryView(s.player, s.lang);
  return `${name}: ${s.player.firstName}, ${s.year} · ${v.state}\n  ${v.lines.join('\n  ')}\n  bank ${Math.round(s.player.money)} · home value ${s.player.home.value}`;
};
const report: string[] = [];

// 1. rented: a young renter with a modest set of furniture
const s = start();
moveTo(makeCtx(s), 'flat', 'rent');
for (const id of ['sofa_basic', 'lamp_paper', 'art_print', 'rug_wool', 'plant_cactus']) buyFurniture(s, id);
report.push(save('rented', s));

// 2. the first family home: bought, same furniture, a cat and the family clock
moveTo(makeCtx(s), 'flat', 'buy');
addPet(s.player, { kind: 'cat', name: 'Pamuk', year: s.year - 2, lifespan: 16 });
for (const id of ['sofa_velvet', 'rug_kilim', 'lamp_brass', 'art_botanical', 'shelf_books', 'plant_tulips']) buyFurniture(s, id);
report.push(save('first-home', s));

// 3. done up: the renovation decision, sage walls
const before = s.player.money;
doActivity(s, 'home_renovate');
choose(s, 'sage');
report.push(save('improved', s) + `\n  renovation paid once: ${before - s.player.money}`);

// 4. the heir moves into the same house
const c = makeCtx(s);
const heir = c.h.newPerson({ age: 38, gender: 'male', lastName: 'Yılmaz' });
heir.firstName = 'Mehmet';
c.h.addRelation(heir, 'child', 80);
ageUp(s); // the pieces are noted at the turn of the year
while (s.pending) choose(s, s.pending.choices.find((x) => !x.disabled)!.id);
s.player.deathCause = 'old age';
finishLife(s);
continueAsChild(s, heir.id);
report.push(save('heir', s) + '\n  log: ' + s.player.log.slice(-8).map((l) => l.text).join(' | '));

// 5. sold: the heir sells and rents
moveTo(makeCtx(s), 'flat', 'rent');
report.push(save('sold', s));

writeFileSync(`${out}/summary.txt`, report.join('\n\n') + '\n');
console.log(report.join('\n\n'));
