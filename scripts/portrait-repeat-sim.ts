/**
 * Portrait repetition sim (portrait review, 9 Dec 2026): plays TR dynasties for several generations and measures,
 * every year, how often faces repeat inside the player's living family.
 *
 * Run: npx vite-node scripts/portrait-repeat-sim.ts [dynasties=40] [generations=4]
 *
 * Bot: random choices, three activities a year (two from Love / Family / Pets), two family interactions a year,
 * torch passed at 65 to a random heir, or a random heir at death.
 *
 * Per year, for the living family (player, parents, grandparents, siblings, children, spouse/partner):
 * - pair%: years with at least one pair of living relatives sharing a face.
 * - pairs/yr: shared-face pairs per year (a face worn three times counts 3 pairs).
 * - player%: years where a living relative wears the player's own face.
 * - sib%: years where two siblings, or two children, share a face.
 * - tone%: family members whose face is not their own stored skin tone (of those with a stored tone).
 * - name%: years where two living relatives (or one and the player) share a first name.
 */
import { ageUp, choose, continueAsChild, doActivity, heirOptions, newGame, passTorch, torchHeirs, playerAge } from '../src/engine/game';
import { activitiesFor } from '../src/content/registry';
import { createRng, type Rng } from '../src/engine/rng';
import type { GameState, Person, Profile, Relation } from '../src/engine/types';
import { interact, interactionsFor } from '../src/engine/interactions';
import { IDENTITY_BY_ID } from '../src/content/portraits/identities';

const free: Profile = { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true } };
const N = Number(process.argv[2] ?? 40);
const GENS = Number(process.argv[3] ?? 4);
const CLOSE: ReadonlySet<Relation['kind']> = new Set(['mother', 'father', 'grandparent', 'sibling', 'child', 'spouse', 'partner']);

const tot = { years: 0, pairYears: 0, pairs: 0, playerYears: 0, sibYears: 0, toneOff: 0, toneAll: 0, nameYears: 0, people: 0 };

function settle(s: GameState, bot: Rng) {
  let guard = 0;
  while (s.pending && guard++ < 8) {
    const opts = s.pending.choices.filter((c) => !c.disabled);
    if (!opts.length) break;
    choose(s, bot.pick(opts).id);
  }
}

function measure(s: GameState) {
  const fam: { p: Person; kind: Relation['kind'] | 'self' }[] = [{ p: s.player, kind: 'self' }];
  for (const r of s.player.relations) {
    const p = s.people[r.personId];
    if (p && p.deathYear === undefined && CLOSE.has(r.kind) && !r.step) fam.push({ p, kind: r.kind });
  }
  tot.years++;
  tot.people += fam.length;
  const by = new Map<string, typeof fam>();
  for (const f of fam) if (f.p.portrait) by.set(f.p.portrait, [...(by.get(f.p.portrait) ?? []), f]);
  let pairs = 0;
  let sib = false;
  for (const g of by.values()) {
    pairs += (g.length * (g.length - 1)) / 2;
    if (g.filter((f) => f.kind === 'sibling').length > 1 || g.filter((f) => f.kind === 'child').length > 1) sib = true;
  }
  if (pairs) tot.pairYears++;
  tot.pairs += pairs;
  if (sib) tot.sibYears++;
  if ((by.get(s.player.portrait ?? '')?.length ?? 0) > 1) tot.playerYears++;
  for (const f of fam) {
    if (f.p.skin === undefined || !f.p.portrait || !IDENTITY_BY_ID[f.p.portrait]) continue;
    tot.toneAll++;
    if (IDENTITY_BY_ID[f.p.portrait].skin !== f.p.skin) tot.toneOff++;
  }
  const names = fam.map((f) => f.p.firstName);
  if (new Set(names).size < names.length) tot.nameYears++;
}

function playDynasty(seed: number) {
  const s = newGame({ firstName: 'Zeynep', lastName: 'Karaca', gender: seed % 2 ? 'female' : 'male', countryId: 'tr', city: 'İstanbul', seed }, free);
  s.lang = 'tr';
  const bot = createRng(seed * 7919 + 17);
  for (let g = 0; g < GENS; g++) {
    for (let y = 0; y < 130 && !s.dead; y++) {
      const all = activitiesFor(s.enabledPacks);
      const lf = all.filter((a) => a.group === 'Love' || a.group === 'Family' || a.group === 'Pets');
      for (let i = 0; i < 3 && !s.dead; i++) {
        doActivity(s, bot.pick(i < 2 && lf.length ? lf : all).id);
        settle(s, bot);
      }
      for (let i = 0; i < 2 && !s.dead && !s.pending; i++) {
        const rels = s.player.relations.filter((r) => s.people[r.personId]?.deathYear === undefined);
        if (!rels.length) break;
        const r = bot.pick(rels);
        const opts = interactionsFor(s, r.personId).filter((o) => !o.disabled && o.id !== 'divorce' && o.id !== 'breakup');
        if (opts.length) {
          interact(s, r.personId, bot.pick(opts).id);
          settle(s, bot);
        }
      }
      if (s.dead) break;
      if (playerAge(s) >= 65 && torchHeirs(s).length) {
        passTorch(s, bot.pick(torchHeirs(s)).person.id);
        break;
      }
      ageUp(s);
      settle(s, bot);
      if (!s.dead) measure(s);
    }
    if (!s.dead) break;
    const opts = heirOptions(s).map((o) => o.person);
    const heir = s.dead.handedOver && s.dead.heirId ? s.people[s.dead.heirId] : opts.length ? bot.pick(opts) : undefined;
    if (!heir) break;
    continueAsChild(s, heir.id);
    if (s.dead) break;
  }
}

for (let i = 0; i < N; i++) playDynasty(9000 + i);
const pc = (a: number, b: number) => (b ? `${((100 * a) / b).toFixed(1)}%` : '-');
console.log(`${N} TR dynasties × ${GENS} generations, ${tot.years} player-years, ${(tot.people / tot.years).toFixed(1)} living family on average`);
console.log(`pair% ${pc(tot.pairYears, tot.years)} | pairs/yr ${(tot.pairs / tot.years).toFixed(2)} | player% ${pc(tot.playerYears, tot.years)} | sib% ${pc(tot.sibYears, tot.years)} | tone% ${pc(tot.toneOff, tot.toneAll)} | name% ${pc(tot.nameYears, tot.years)}`);
