/**
 * Dynasty repetition sim (playtest round 4, "hanedan tekrarı"): plays whole families for N generations and prints,
 * per generation, how much of what the player sees was already seen by an earlier generation of the same family.
 *
 * Run: npx vite-node scripts/dynasty-repeat-sim.ts [dynasties=40] [generations=5] [heir=random|youngest|eldest]
 *
 * The bot follows the round-4 method: Türkiye, random choices, three activities a year (two of them from
 * Love / Family / Pets), two family interactions a year, and the torch passed at 65 when there is an adult heir.
 * At a death the heir is a random living heir (or, with `youngest`, the youngest; with `eldest`, the eldest).
 *
 * Columns
 * - seen%: events opened this generation whose id an earlier generation of the family had opened.
 * - yearly%: the same, for events the year itself opened (random draw, scheduled beats, follow-ons).
 * - draw%: the same, for events picked by the yearly random draw only (the part the repeat policy steers).
 * - activity%: the same, for events an activity opened.
 * - lines%: log lines (names and numbers stripped) that an earlier generation had read word for word.
 * - new/yr: events this family had never opened before, per year played.
 */
import { drawTap, ageUp, choose, continueAsChild, doActivity, heirOptions, newGame, passTorch, torchHeirs, playerAge } from '../src/engine/game';
import { activitiesFor } from '../src/content/registry';
import { createRng, type Rng } from '../src/engine/rng';
import type { GameState, Profile } from '../src/engine/types';
import { logTap } from '../src/engine/context';
import { interact, interactionsFor } from '../src/engine/interactions';

const free: Profile = { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true } };

const N = Number(process.argv[2] ?? 40);
const GENS = Number(process.argv[3] ?? 5);
const HEIR = (process.argv[4] ?? 'random') as 'random' | 'youngest' | 'eldest';

interface Gen {
  years: number;
  startAge: number;
  events: number;
  seen: number;
  yearly: number;
  yearlySeen: number;
  draw: number;
  drawSeen: number;
  act: number;
  actSeen: number;
  lines: number;
  linesSeen: number;
  fresh: number;
}

const norm = (t: string) =>
  t
    .replace(/[0-9][0-9.,]*/g, '#')
    .replace(/\p{Lu}\p{Ll}+/gu, 'X')
    .trim();

function settle(s: GameState, bot: Rng) {
  let guard = 0;
  while (s.pending && guard++ < 8) {
    const opts = s.pending.choices.filter((c) => !c.disabled);
    if (!opts.length) break;
    choose(s, bot.pick(opts).id);
  }
}

function playDynasty(seed: number): Gen[] {
  const s = newGame({ firstName: 'Zeynep', lastName: 'Karaca', gender: seed % 2 ? 'female' : 'male', countryId: 'tr', city: 'İstanbul', seed }, free);
  s.lang = 'tr';
  const bot = createRng(seed * 7919 + 17);
  const familySeen = new Set<string>();
  const familyLines = new Set<string>();
  const gens: Gen[] = [];
  for (let g = 0; g < GENS; g++) {
    const gen: Gen = { years: 0, startAge: playerAge(s), events: 0, seen: 0, yearly: 0, yearlySeen: 0, draw: 0, drawSeen: 0, act: 0, actSeen: 0, lines: 0, linesSeen: 0, fresh: 0 };
    const lifeSeen = new Set<string>();
    const logStart = s.player.log.length;
    // counts what a call opened, from the per-life counters the engine keeps (every opened event is counted there)
    const track = (kind: 'yearly' | 'act', fn: () => void, label = kind as string) => {
      const before = { ...(s.player.eventCount ?? {}) };
      const me = s.player;
      const drawn = new Set<string>();
      drawTap.fn = (id) => drawn.add(id);
      logTap.src = label;
      fn();
      logTap.src = undefined;
      drawTap.fn = undefined;
      if (s.player !== me) return;
      for (const [id, n] of Object.entries(s.player.eventCount ?? {})) {
        const d = n - (before[id] ?? 0);
        for (let i = 0; i < d; i++) {
          gen.events++;
          const old = familySeen.has(id);
          if (old) {
            gen.seen++;
            const key = `${drawn.has(id) ? 'draw' : kind} ${id}`;
            TOP.set(key, (TOP.get(key) ?? 0) + 1);
          }
          else if (!lifeSeen.has(id)) gen.fresh++;
          lifeSeen.add(id);
          if (drawn.has(id)) {
            gen.draw++;
            if (old) gen.drawSeen++;
          }
          if (kind === 'yearly') {
            gen.yearly++;
            if (old) gen.yearlySeen++;
          } else {
            gen.act++;
            if (old) gen.actSeen++;
          }
        }
      }
    };
    const acts = () => activitiesFor(s.enabledPacks);
    for (let y = 0; y < 130 && !s.dead; y++) {
      const loveFamily = acts().filter((a) => a.group === 'Love' || a.group === 'Family' || a.group === 'Pets');
      const all = acts();
      for (let i = 0; i < 3 && !s.dead; i++) {
        const list = i < 2 && loveFamily.length ? loveFamily : all;
        const a = bot.pick(list).id;
        track('act', () => {
          doActivity(s, a);
          settle(s, bot);
        }, `act:${a}`);
      }
      for (let i = 0; i < 2 && !s.dead && !s.pending; i++) {
        const rels = s.player.relations.filter((r) => s.people[r.personId]?.deathYear === undefined);
        if (!rels.length) break;
        const r = bot.pick(rels);
        const opts = interactionsFor(s, r.personId).filter((o) => !o.disabled && o.id !== 'divorce' && o.id !== 'breakup');
        const o = opts.length ? bot.pick(opts).id : '';
        if (o)
          track('act', () => {
            interact(s, r.personId, o);
            settle(s, bot);
          }, `int:${o}`);
      }
      if (s.dead) break;
      if (playerAge(s) >= 65 && torchHeirs(s).length) {
        const hs = torchHeirs(s);
        passTorch(s, pickHeir(s, hs.map((h) => h.person), bot).id);
        break;
      }
      track('yearly', () => {
        ageUp(s);
        settle(s, bot);
      }, 'tick');
      gen.years++;
    }
    for (const e of s.player.log.slice(logStart)) {
      const k = norm(e.text);
      gen.lines++;
      if (familyLines.has(k)) {
        gen.linesSeen++;
        const key = `${SRC.get(e) ?? '-'}\t${k.slice(0, 90)}`;
        TOPL.set(key, (TOPL.get(key) ?? 0) + 1);
      }
    }
    for (const e of s.player.log.slice(logStart)) familyLines.add(norm(e.text));
    for (const id of lifeSeen) familySeen.add(id);
    gens.push(gen);
    if (!s.dead) break;
    const opts = heirOptions(s).map((o) => o.person);
    const heir = s.dead.handedOver && s.dead.heirId ? s.people[s.dead.heirId] : opts.length ? pickHeir(s, opts, bot) : undefined;
    if (!heir) break;
    continueAsChild(s, heir.id);
    if (s.dead) break;
  }
  return gens;
}

function pickHeir<T extends { birthYear: number }>(_s: GameState, list: T[], bot: Rng): T {
  if (HEIR === 'youngest') return [...list].sort((a, b) => b.birthYear - a.birthYear)[0];
  if (HEIR === 'eldest') return [...list].sort((a, b) => a.birthYear - b.birthYear)[0];
  return bot.pick(list);
}

const TOP = new Map<string, number>();
const TOPL = new Map<string, number>();
const SRC = new WeakMap<object, string>();
logTap.fn = (_s, e, src) => {
  if (src) SRC.set(e, src);
};
const byGen: Gen[][] = Array.from({ length: GENS }, () => []);
for (let i = 0; i < N; i++) playDynasty(9000 + i).forEach((g, k) => byGen[k].push(g));
const med = (xs: number[]) => {
  const a = [...xs].sort((x, y) => x - y);
  return a.length ? a[Math.floor(a.length / 2)] : 0;
};
const pc = (a: number, b: number) => (b ? `${Math.round((100 * a) / b)}%` : '-');
const sum = (gs: Gen[], f: (g: Gen) => number) => gs.reduce((t, g) => t + f(g), 0);
console.log(`${N} TR dynasties × ${GENS} generations, heir = ${HEIR}`);
console.log('gen | lives | years (med) | start age (med) | seen% | yearly% | draw% | activity% | lines% | new/yr');
byGen.forEach((gs, k) => {
  if (!gs.length) return;
  console.log(
    [
      k + 1,
      gs.length,
      med(gs.map((g) => g.years)),
      med(gs.map((g) => g.startAge)),
      k ? pc(sum(gs, (g) => g.seen), sum(gs, (g) => g.events)) : '-',
      k ? pc(sum(gs, (g) => g.yearlySeen), sum(gs, (g) => g.yearly)) : '-',
      k ? pc(sum(gs, (g) => g.drawSeen), sum(gs, (g) => g.draw)) : '-',
      k ? pc(sum(gs, (g) => g.actSeen), sum(gs, (g) => g.act)) : '-',
      k ? pc(sum(gs, (g) => g.linesSeen), sum(gs, (g) => g.lines)) : '-',
      (sum(gs, (g) => g.fresh) / Math.max(1, sum(gs, (g) => g.years))).toFixed(2),
    ].join(' | '),
  );
});
if (process.env.TOP) {
  console.log('most repeated (generation 2+):');
  for (const [k, n] of [...TOP].sort((a, b) => b[1] - a[1]).slice(0, Number(process.env.TOP))) console.log(`${n}\t${k}`);
}
if (process.env.LINES) {
  console.log('most repeated log lines (generation 2+):');
  for (const [k, n] of [...TOPL].sort((a, b) => b[1] - a[1]).slice(0, Number(process.env.LINES))) console.log(`${n}\t${k}`);
}
