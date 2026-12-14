/**
 * Line repetition inside one life (friend feedback, 2026-12-10: "the same text every few taps"). Plays lives with
 * every pack on, in Turkish and English, the way a player taps: up to five activities a year (one or two favourites
 * repeated, the rest at random), two interactions with people, then Age up. For each source (activity, interaction,
 * event) it reports how often a life read the exact same line again (names and numbers stripped) and how many
 * different lines the source showed.
 *
 * Run: npx vite-node scripts/line-repeat-scan.ts [lives=200] [top=40]
 */
import { ageUp, choose, doActivity, newGame, playerAge } from '../src/engine/game';
import { activitiesFor } from '../src/content/registry';
import { createRng } from '../src/engine/rng';
import type { Profile } from '../src/engine/types';
import { logTap, makeCtx } from '../src/engine/context';
import { interact, interactionsFor } from '../src/engine/interactions';

const N = Number(process.argv[2] ?? 200);
const TOP = Number(process.argv[3] ?? 40);
const norm = (t: string) => t.replace(/[0-9][0-9.,]*/g, '#').replace(/\p{Lu}\p{Ll}+/gu, 'X').trim();

interface Src {
  shown: number;
  repeats: number;
  distinct: Set<string>;
  sample: string;
}
const SRC = new Map<string, Src>();
/** DETAIL=int:hug prints the lines of one source that were read again most often. */
const DETAIL = process.env.DETAIL;
const detail = new Map<string, number>();

for (let i = 0; i < N; i++) {
  const lang = i % 2 ? 'tr' : 'en';
  const seed = 5000 + i;
  const profile = { entitlements: ['bundle.all'], settings: { themeId: 'evening', adultContent: false, sound: true, language: lang } } as Profile;
  const s = newGame(
    lang === 'tr'
      ? { firstName: 'Zeynep', lastName: 'Karaca', gender: seed % 2 ? 'female' : 'male', countryId: 'tr', city: 'İstanbul', seed }
      : { firstName: 'Ada', lastName: 'Moore', gender: seed % 2 ? 'female' : 'male', countryId: 'us', city: 'Boston', seed },
    profile,
  );
  s.lang = lang;
  const bot = createRng(seed * 31 + 7);
  const life = new Map<string, Set<string>>();
  let src = 'tick';
  const record = (text: string, from: string) => {
    if (from === 'tick') return;
    const k = from.replace(/^ev:/, '');
    const n = norm(text);
    const e = SRC.get(k) ?? { shown: 0, repeats: 0, distinct: new Set(), sample: text.slice(0, 120) };
    const l = life.get(k) ?? new Set();
    e.shown++;
    if (l.has(n)) {
      e.repeats++;
      if (k === DETAIL || DETAIL === "*") { const t = (DETAIL === "*" ? k + " | " : "") + text.slice(0, 110); detail.set(t, (detail.get(t) ?? 0) + 1); }
    }
    l.add(n);
    e.distinct.add(n);
    life.set(k, l);
    SRC.set(k, e);
  };
  logTap.fn = (_s, e) => record(e.text, src);
  const settle = () => {
    let g = 0;
    let last: unknown = null;
    while (s.pending && g++ < 8 && s.pending !== last) {
      last = s.pending;
      const opts = s.pending.choices.filter((c) => !c.disabled);
      if (!opts.length) break;
      src = `ev:${s.pending.eventId}`;
      choose(s, bot.pick(opts).id);
    }
  };
  const favs: string[] = [];
  for (let y = 0; y < 110 && !s.dead; y++) {
    const c = makeCtx(s);
    const acts = activitiesFor(s.enabledPacks).filter((a) => c.age >= a.minAge && (a.maxAge === undefined || c.age <= a.maxAge) && (!a.available || a.available(c)));
    if (!acts.length) {
      ageUp(s);
      settle();
      continue;
    }
    // a player has favourites: keep two activities for a decade, swap them as life moves on
    if (y % 10 === 0 || favs.some((f) => !acts.find((a) => a.id === f))) {
      favs.length = 0;
      favs.push(bot.pick(acts).id, bot.pick(acts).id);
    }
    for (let k = 0; k < 5 && !s.dead; k++) {
      const id = k < 2 ? favs[k] : bot.pick(acts).id;
      src = `act:${id}`;
      doActivity(s, id);
      settle();
    }
    for (let k = 0; k < 2 && !s.dead && !s.pending; k++) {
      const rels = s.player.relations.filter((r) => s.people[r.personId]?.deathYear === undefined);
      if (!rels.length) break;
      const r = bot.pick(rels);
      const opts = interactionsFor(s, r.personId).filter((o) => !o.disabled && o.id !== 'divorce' && o.id !== 'breakup');
      if (!opts.length) continue;
      const o = bot.pick(opts).id;
      src = `int:${o}`;
      interact(s, r.personId, o);
      settle();
    }
    if (s.dead || playerAge(s) > 100) break;
    src = 'tick';
    ageUp(s);
    src = 'tick';
    settle();
  }
  logTap.fn = undefined;
}
const rows = [...SRC].filter(([, e]) => e.shown >= 20).sort((a, b) => b[1].repeats - a[1].repeats);
console.log(`${N} lives; sources by lines read again in the same life`);
console.log('repeats\tshown\trepeat%\tdistinct\tsource\tsample');
for (const [k, e] of rows.slice(0, TOP)) console.log(`${e.repeats}\t${e.shown}\t${Math.round((100 * e.repeats) / e.shown)}%\t${e.distinct.size}\t${k}\t${e.sample}`);
if (DETAIL) {
  console.log(`\nmost repeated lines of ${DETAIL}:`);
  for (const [t, n] of [...detail].sort((a, b) => b[1] - a[1]).slice(0, Number(process.env.DETAIL_N ?? 25))) console.log(`${n}\t${t}`);
}
