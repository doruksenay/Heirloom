/**
 * Shopkeeping round 2: real saves for the five browser play-throughs (built with the engine, checked by save-guard).
 * Each file is { profile, game } like scripts/econ-v2/estate-shots.cjs expects (localStorage heirloom.profile.v1 /
 * heirloom.save.v1 / heirloom.mode.v1 = "life").
 *
 * usage: npx vite-node scripts/econ-v2/shop2-demo.ts <out-dir> [tr|en]
 *
 *  1-maas-sahip      Head baker (38, Mersin, ₺2.000.000 savings) with the fork card open: stay / open / buy / partner.
 *  2-zarar-kasadan   Bakery owner after a bad year (half the customers): the loss came out of the ₺600.000 till, ₺60.000
 *                    left, nothing taken from the family account; the year-end card is in the log.
 *  3-aile-kredisi    The same bad year with a ₺200.000 till: ₺340.000 gap card open; the parents' household can lend.
 *  4-tasfiye-is      Bills overdue two year-ends: the creditors liquidated the shop; the rest is household debt; the
 *                    baker is back on a wage-earning track (job board / fork later), the history keeps the shop.
 *  5-ortak-miras     A 50/50 shared bakery with a loan, owner 70 with an adult daughter: the hand-over (heir pick) screen;
 *                    the heir's line shows till, share, business debt, instalments left and the heir's own savings.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { ageUp, choose, doActivity, finishLife, newGame } from '../../src/engine/game';
import { makeCtx } from '../../src/engine/context';
import { SHOP_SIM, sideBiz, sideOnYear, type SideExt } from '../../src/content/base/side-business';
import { checkGame } from '../../src/platform/save-guard';
import type { GameState, Lang, Profile } from '../../src/engine/types';

const dir = process.argv[2] ?? '/tmp/shop2-demo';
const lang = (process.argv[3] ?? 'tr') as Lang;
mkdirSync(dir, { recursive: true });
const profile: Profile = { entitlements: [], settings: { themeId: 'evening', language: lang, adultContent: false, sound: false, analytics: false }, introSeen: true, playtestNoticeSeen: true, tips: ['continue'] };

function life(seed: number, age: number): GameState {
  const s = newGame({ firstName: 'Ali', lastName: 'Kaya', gender: 'male', countryId: 'tr', city: 'Mersin', seed }, profile);
  s.lang = lang;
  s.player.birthYear = s.year - age;
  s.player.school = null;
  s.player.education = 'highschool';
  s.player.stats = { ...s.player.stats, health: 90, smarts: 60, happiness: 70 };
  s.pending = null;
  return s;
}
function headBaker(seed: number, age = 38): GameState {
  const s = life(seed, age);
  makeCtx(s).h.setJob('baker');
  s.player.jobLevel = 3;
  s.player.jobYears = 8;
  (s.player.ext as Record<string, unknown>).levelYear = s.year - 4;
  s.player.money = 50_000; // ₺2.000.000
  return s;
}
/** The owner of the table's bakery (tier 2, rep 50, market 1), opened at the fork a year ago. */
function owner(seed: number, till: number): GameState {
  const s = headBaker(seed);
  doActivity(s, 'career_own_shop');
  choose(s, 'open');
  const b = sideBiz(s.player)!;
  Object.assign(b, { rep: 50, market: 1, cash: till, since: s.year } satisfies Partial<SideExt>);
  return s;
}
/** One year of books with a forced luck (0.5 = half the customers), the rest of the year as the game plays it. */
function badYear(s: GameState): void {
  SHOP_SIM.luck = () => 0.5;
  try {
    sideOnYear(makeCtx(s));
  } finally {
    SHOP_SIM.luck = undefined;
  }
}
function save(name: string, s: GameState): void {
  const g = JSON.parse(JSON.stringify(s));
  const r = checkGame(g);
  if (!r.ok) throw new Error(`${name}: save-guard refused the save: ${JSON.stringify(r)}`);
  writeFileSync(`${dir}/${name}-${lang}.json`, JSON.stringify({ profile, game: g }));
  const b = sideBiz(s.player);
  const fam = s.pending?.choices.find((c) => c.id === 'family_loan');
  console.log(name, 'pending', s.pending?.eventId ?? '-', fam ? `family_loan ${fam.disabled ? 'off' : 'on'}` : '', 'money ₺', Math.round(s.player.money * 40), b ? `till ₺${Math.round((b.cash ?? 0) * 40)} gap ₺${Math.round(((b.payables ?? 0) + (b.overdue ?? 0)) * 40)} state ${b.year?.state ?? '-'} share ${b.share ?? 1}` : 'no business', s.dead ? 'DEAD (heir pick)' : '');
}

// 1 · the fork
{
  const s = headBaker(101);
  doActivity(s, 'career_own_shop');
  save('1-maas-sahip', s);
}
// 2 · a loss the reserve carries: ₺600.000 till → ₺60.000
{
  const s = owner(102, 15_000);
  badYear(s);
  save('2-zarar-kasadan', s);
}
// 3 · the gap and the family's loan: ₺200.000 till → ₺340.000 gap
{
  const s = owner(103, 5_000);
  ageUp(s); // builds the household circle around the player; the year's books are played by the game
  for (let i = 0; i < 6 && s.pending; i++) choose(s, s.pending.choices.find((c) => c.id === 'wait' || c.id === 'stay' || !c.disabled)!.id);
  const b = sideBiz(s.player)!;
  Object.assign(b, { cash: 5_000, rep: 50, market: 1, since: s.year });
  delete b.payables;
  delete b.overdue;
  delete b.year;
  const hh = s.households?.list[0];
  if (hh) {
    hh.cash = 20 * 7500;
    hh.kind = 'parents';
  }
  s.player.money = 2_000; // ₺80.000: the savings cannot fill the hole
  badYear(s);
  doActivity(s, 'sb_gap');
  save('3-aile-kredisi', s);
}
// 4 · liquidation, then back to work
{
  const s = owner(104, 0);
  s.player.money = 1_000;
  badYear(s); // gap
  s.year++;
  SHOP_SIM.luck = () => 0.6;
  sideOnYear(makeCtx(s)); // overdue
  s.year++;
  sideOnYear(makeCtx(s)); // the creditors close it
  SHOP_SIM.luck = undefined;
  s.pending = null;
  save('4-tasfiye-is', s);
}
// 5 · a shared bakery passes to the heir
{
  const s = owner(105, 12_000);
  s.player.birthYear = s.year - 70;
  const b = sideBiz(s.player)!;
  Object.assign(b, { share: 0.5, partner: { name: 'Hasan Yıldız', put: 20_000, works: true }, since: s.year - 15, rep: 64, loan: { left: 6_000, pay: 1_500, rate: 0.08 } } satisfies Partial<SideExt>);
  const c = makeCtx(s);
  const kid = c.h.newPerson({ age: 40, gender: 'female', lastName: 'Kaya' });
  kid.money = 30_000;
  c.h.addRelation(kid, 'child', 85);
  s.player.deathCause = 'old age';
  finishLife(s);
  save('5-ortak-miras', s);
}
