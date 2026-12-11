/**
 * Experience repetition scan (Doruk + GPT, 2026-12-11): text repetition is mostly solved (line-repeat-scan.ts), so this
 * measures whether the player LIVES the same thing again, within a life and across the lives of one family.
 *
 * Run: npx vite-node scripts/experience-repeat-scan.ts [dynasties=20] [generations=5]
 *   PERSONAS=random,routine,family,career,explorer,dynasty   which bots to run (default: all; dynasty plays 2× generations)
 *   OUT=file.json      write the summary numbers (for a before/after comparison)
 *   BEFORE=file.json   print each number next to the one in that file
 *   DETAIL=n           also list the n most repeated decision families and routine sources (generation 2+)
 *   SOURCES=act:gym,…  also print, per persona, taps and the share that opened a decision for these sources
 *
 * Seeds are fixed (9000 + i), so two runs on two branches compare the same families.
 *
 * What a "tap" is: one activity or one interaction the bot chose. A tap either opens a decision (an event with
 * choices) or is ROUTINE: a line and a stat nudge. Routine taps are measured on their own, because repeating a hug
 * is fine (GPT review: not every touch should become a decision screen) and would otherwise drag the decision
 * numbers down.
 *
 * What a "decision" is: every event with two or more open choices the player had to answer, opened by a tap or by
 * the year itself. Each decision is counted at three depths:
 * - id:      the same event id (the same content);
 * - family:  the same KIND of dilemma (DECISION_FAMILIES below; a friend, a brother and a cousin asking for a loan
 *            are one family "loan"), so a new event id alone is not counted as something new;
 * - outcome: the same family, the same choice and the same outcome shape (which stats/money/closeness moved, and
 *            which way), i.e. the same mechanical result.
 *
 * Columns (decisions are all decisions; "gen2+" = seen by an earlier generation of the same family):
 * - yrs: median years played per life; taps/yr; dec/tap: share of taps that opened a decision; dec/yr.
 * - reach: median distinct decision families per life (how many different kinds of decision a life can reach).
 * - routine%: share of taps that were routine; rtn rep: routine taps that repeated source + outcome shape in the life.
 * - life id/fam: decisions whose id / family the same life had already answered.
 * - gen id/fam/out: decisions an earlier generation of the family had answered (id / family / outcome).
 * - last fam: the gen fam% of the last generation only (the 5th by default).
 * - new fam/life: decision families this family had never met, per life (generation 2+).
 * - wrapper%: decisions with a new event id but a family the family already knew (a new coat on an old dilemma).
 * - progress: decisions per life from progress-gated events (PROGRESS below: hobby rungs, lemonade summers, gym
 *   milestones): a choice that only opens once the player has done something enough.
 *
 * Not measured: "context novelty" (the same family met in a new family history or relationship) needs the event's
 * target, which the pending event does not keep; wrapper% shows its flip side.
 * The bots choose at random among open choices; real players are not a lower or upper bound of these numbers.
 */
import { ageUp, choose, continueAsChild, doActivity, heirOptions, newGame, passTorch, torchHeirs, playerAge } from '../src/engine/game';
import { activitiesFor } from '../src/content/registry';
import { createRng, type Rng } from '../src/engine/rng';
import type { GameState, Profile } from '../src/engine/types';
import { interact, interactionsFor } from '../src/engine/interactions';
import { readFileSync, writeFileSync } from 'node:fs';
import { GX_DECISION_FAMILY } from '../src/content/base/gen-exclusive';

const free: Profile = { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true } };
const N = Number(process.argv[2] ?? 20);
const GENS = Number(process.argv[3] ?? 5);
const ALL = ['random', 'routine', 'family', 'career', 'explorer', 'dynasty'] as const;
type Persona = (typeof ALL)[number];
const PERSONAS = (process.env.PERSONAS ? process.env.PERSONAS.split(',') : [...ALL]) as Persona[];

/**
 * Kinds of dilemma, by event id. First match wins; an event that matches nothing is its own family unless its
 * choice ids match a CHOICE_FAMILIES entry. Keep the families semantic: what the player weighs, not who asks.
 */
const DECISION_FAMILIES: [RegExp, string][] = [
  [/loan|lend|borrow|money_ask|ask_money|debt_help/, 'loan'],
  [/anniversary|vow|honeymoon/, 'anniversary'],
  [/diagnosis|checkup|check_up|treat|illness|sick|hospital|surgery/, 'health-care'],
  [/grief|funeral|mourn|_death|passed/, 'grief'],
  [/nudge_kids|baby_name|baby|pregnan|nudge_together|nudge_date|_kid_plan/, 'family-planning'],
  [/date_night|date_match|\.date|lv\.app|blind|flirt|proposal|propose|wedding/, 'romance'],
  [/gift/, 'gift'],
  [/job_board|job_search|job_offer|promotion|career_|kpss|interview|quit/, 'career-move'],
  [/ab_choose|ab_go_home|ab_first|abroad|move_home|listing|(^|[._])rent|house|flat/, 'home-move'],
  [/pet_adopt|adopt/, 'adopt'],
  [/sue|court|lawyer|verdict|lg\./, 'legal'],
  [/shoplift|pickpocket|graffiti|street_|(^|[._])st_|crime|steal|fight/, 'street-risk'],
  [/haggle|shop|lz_sell|antique|buy/, 'buy-sell'],
  [/trip|holiday|getaway|ad_trip/, 'trip'],
  [/lz_(chess_cup|marathon|exhibition|band|cook_off|giant_veg|story_prize|big_fish|dance_comp)|contest|tournament|competition|pg_.*compete/, 'compete'],
  [/teach|mentor|pg_.*help/, 'teach'],
  [/lemonade|sb_|business|biz/, 'small-business'],
  [/heirloom|hl_restore|hlf_/, 'heirloom'],
  [/school|exam|cheat|(^|[._])uni|campus/, 'school'],
  [/retire/, 'retirement'],
  [/(^|[._])will|estate|inherit/, 'estate'],
  [/ec_|echo/, 'family-echo'],
];
const CHOICE_FAMILIES: [RegExp, string][] = [
  [/^(lend|give|refuse|pay|decline)(,|$)/, 'loan'],
  [/^go,no$/, 'compete'],
];
function familyOf(id: string, choices: string[]): string {
  // generation-exclusive decisions carry their own family (content/base/gen-exclusive)
  if (GX_DECISION_FAMILY[id]) return GX_DECISION_FAMILY[id];
  const bare = id.replace(/^[a-z]+\./, '');
  for (const [re, f] of DECISION_FAMILIES) if (re.test(bare) || re.test(id)) return f;
  const sig = [...choices].sort().join(',');
  for (const [re, f] of CHOICE_FAMILIES) if (re.test(sig)) return f;
  return `other:${bare}`;
}
/** Events that only open once the player has done something enough (hobby rungs, lemonade summers, gym milestones). */
const PROGRESS = /^base\.(lz_(chess_cup|marathon|exhibition|band|cook_off|giant_veg|story_prize|big_fish|dance_comp|teach_hobby)|pg_)/;

const K = ['happiness', 'health', 'smarts', 'looks'] as const;
type Snap = { st: number[]; money: number; rel: number; flags: number; log: number };
const snap = (s: GameState): Snap => ({
  st: K.map((k) => s.player.stats[k]),
  money: s.player.money,
  rel: s.player.relations.reduce((t, r) => t + r.closeness, 0),
  flags: Object.keys(s.player.flags).length,
  log: s.player.log.length,
});
const sg = (x: number, e = 0) => (x > e ? '+' : x < -e ? '-' : '0');
const shapeOf = (a: Snap, b: Snap) => {
  const ds = b.st.map((v, i) => v - a.st[i]);
  const mag = ds.reduce((t, d) => t + Math.abs(d), 0);
  return ds.map((d) => sg(d)).join('') + sg(b.money - a.money, Math.abs(a.money) * 0.001 + 1) + sg(b.rel - a.rel) + (b.flags > a.flags ? 'F' : '') + (mag === 0 ? 0 : mag <= 3 ? 1 : mag <= 8 ? 2 : 3);
};

interface Life {
  gen: number;
  years: number;
  taps: number;
  routine: number;
  routineRep: number;
  tapDec: number;
  dec: number;
  lifeId: number;
  lifeFam: number;
  genId: number;
  genFam: number;
  genOut: number;
  wrapper: number;
  newFam: number;
  reach: number;
  progress: number;
}

const famTop = new Map<string, number>();
const WATCH = new Set((process.env.SOURCES ?? '').split(',').filter(Boolean));
const watch = new Map<string, { taps: number; dec: number }>();
const rtnTop = new Map<string, number>();

function play(persona: Persona, seed: number, gens: number): Life[] {
  const s = newGame({ firstName: 'Zeynep', lastName: 'Karaca', gender: seed % 2 ? 'female' : 'male', countryId: 'tr', city: 'İstanbul', seed }, free);
  s.lang = 'tr';
  const bot = createRng(seed * 7919 + 17);
  const fam = { id: new Set<string>(), fam: new Set<string>(), out: new Set<string>(), act: new Set<string>() };
  const lives: Life[] = [];
  for (let g = 0; g < gens; g++) {
    const L: Life = { gen: g, years: 0, taps: 0, routine: 0, routineRep: 0, tapDec: 0, dec: 0, lifeId: 0, lifeFam: 0, genId: 0, genFam: 0, genOut: 0, wrapper: 0, newFam: 0, reach: 0, progress: 0 };
    const life = { id: new Set<string>(), fam: new Set<string>(), out: new Set<string>(), rtn: new Set<string>(), act: new Set<string>(), int: new Set<string>() };
    const favs: string[] = [];
    const favInts: string[] = [];
    // answers every open event, recording each as a decision; returns how many decisions it answered
    const settle = () => {
      let n = 0;
      for (let guard = 0; s.pending && guard < 8; guard++) {
        const open = s.pending.choices.filter((c) => !c.disabled);
        if (!open.length) break;
        const id = s.pending.eventId;
        const pick = bot.pick(open).id;
        const me = s.player;
        const a = snap(s);
        choose(s, pick);
        if (open.length < 2 || s.player !== me) continue;
        n++;
        const f = familyOf(id, open.map((c) => c.id));
        const out = `${f}#${pick}#${shapeOf(a, snap(s))}`;
        L.dec++;
        if (PROGRESS.test(id)) L.progress++;
        if (life.id.has(id)) L.lifeId++;
        if (life.fam.has(f)) L.lifeFam++;
        if (g > 0) {
          if (fam.id.has(id)) L.genId++;
          if (fam.fam.has(f)) {
            L.genFam++;
            famTop.set(`${persona}\t${f}`, (famTop.get(`${persona}\t${f}`) ?? 0) + 1);
            if (!fam.id.has(id)) L.wrapper++;
          } else if (!life.fam.has(f)) L.newFam++;
          if (fam.out.has(out)) L.genOut++;
        }
        life.id.add(id);
        life.fam.add(f);
        life.out.add(out);
      }
      return n;
    };
    const tap = (src: string, fn: () => void) => {
      const me = s.player;
      const a = snap(s);
      fn();
      const d = settle();
      if (s.player !== me) return;
      const b = snap(s);
      if (!d && b.log === a.log) return; // refused (limit, money): nothing happened
      L.taps++;
      if (WATCH.has(src)) {
        const w = watch.get(`${persona}\t${src}`) ?? { taps: 0, dec: 0 };
        w.taps++;
        if (d) w.dec++;
        watch.set(`${persona}\t${src}`, w);
      }
      if (d) {
        L.tapDec++;
        return;
      }
      L.routine++;
      const k = `${src}#${shapeOf(a, b)}`;
      if (life.rtn.has(k)) {
        L.routineRep++;
        if (g > 0) rtnTop.set(`${persona}\t${src}`, (rtnTop.get(`${persona}\t${src}`) ?? 0) + 1);
      }
      life.rtn.add(k);
    };
    const pickAct = (i: number): string | undefined => {
      const all = activitiesFor(s.enabledPacks);
      const lf = all.filter((a) => a.group === 'Love' || a.group === 'Family' || a.group === 'Pets');
      const work = all.filter((a) => a.group === 'Career' || a.group === 'Business' || a.group === 'Money' || a.group === 'Mind & Body' || a.group === 'Campus' || a.group === 'School');
      if (persona === 'family') return bot.pick(lf.length ? lf : all).id;
      if (persona === 'career') return bot.pick(work.length && i < 2 ? work : all).id;
      if (persona === 'explorer') {
        const fresh = all.filter((a) => !fam.act.has(a.id) && !life.act.has(a.id));
        const lifeFresh = all.filter((a) => !life.act.has(a.id));
        return bot.pick(fresh.length ? fresh : lifeFresh.length ? lifeFresh : all).id;
      }
      if (persona === 'routine') {
        // three favourites for the life; a new one only when a favourite is out of reach (age, money)
        const ids = new Set(all.map((a) => a.id));
        const usable = favs.filter((f) => ids.has(f));
        if (usable.length > i) return usable[i];
        const extra = bot.pick(all).id;
        if (favs.length < 6 && !favs.includes(extra)) favs.push(extra);
        return extra;
      }
      return bot.pick(i < 2 && lf.length ? lf : all).id; // random and dynasty: the dynasty-repeat-sim mix
    };
    const intsPerYear = persona === 'family' ? 3 : persona === 'career' ? 1 : 2;
    for (let y = 0; y < 130 && !s.dead; y++) {
      for (let i = 0; i < 3 && !s.dead; i++) {
        const a = pickAct(i);
        if (!a) continue;
        life.act.add(a);
        fam.act.add(a);
        tap(`act:${a}`, () => doActivity(s, a));
      }
      for (let i = 0; i < intsPerYear && !s.dead && !s.pending; i++) {
        const rels = s.player.relations.filter((r) => s.people[r.personId]?.deathYear === undefined);
        if (!rels.length) break;
        const r = persona === 'routine' ? rels[0] : bot.pick(rels);
        const opts = interactionsFor(s, r.personId).filter((o) => !o.disabled && o.id !== 'divorce' && o.id !== 'breakup');
        if (!opts.length) continue;
        let o = bot.pick(opts).id;
        if (persona === 'routine') {
          const fav = favInts.find((f) => opts.some((x) => x.id === f));
          if (fav) o = fav;
          else if (favInts.length < 2) favInts.push(o);
        } else if (persona === 'explorer') {
          const fresh = opts.filter((x) => !life.int.has(x.id));
          if (fresh.length) o = bot.pick(fresh).id;
        }
        life.int.add(o);
        tap(`int:${o}`, () => interact(s, r.personId, o));
      }
      if (s.dead) break;
      if (playerAge(s) >= 65 && torchHeirs(s).length) {
        passTorch(s, bot.pick(torchHeirs(s)).person.id);
        break;
      }
      ageUp(s);
      settle();
      L.years++;
    }
    L.reach = life.fam.size;
    for (const k of life.id) fam.id.add(k);
    for (const k of life.fam) fam.fam.add(k);
    for (const k of life.out) fam.out.add(k);
    lives.push(L);
    if (!s.dead) break;
    const opts = heirOptions(s).map((o) => o.person);
    const heir = s.dead.handedOver && s.dead.heirId ? s.people[s.dead.heirId] : opts.length ? bot.pick(opts) : undefined;
    if (!heir) break;
    continueAsChild(s, heir.id);
    if (s.dead) break;
  }
  return lives;
}

const med = (xs: number[]) => {
  const a = [...xs].sort((x, y) => x - y);
  return a.length ? a[Math.floor(a.length / 2)] : 0;
};
const pct = (a: number, b: number) => (b ? Math.round((1000 * a) / b) / 10 : 0);
const r1 = (x: number) => Math.round(x * 10) / 10;
const sum = (ls: Life[], f: (l: Life) => number) => ls.reduce((t, l) => t + f(l), 0);

type Row = Record<string, number>;
const rows: Record<string, Row> = {};
for (const p of PERSONAS) {
  const gens = p === 'dynasty' ? GENS * 2 : GENS;
  const all: Life[] = [];
  for (let i = 0; i < N; i++) all.push(...play(p, 9000 + i, gens));
  const later = all.filter((l) => l.gen > 0);
  const lastGen = Math.max(...all.map((l) => l.gen));
  const last = all.filter((l) => l.gen === lastGen);
  const years = sum(all, (l) => l.years);
  rows[p] = {
    lives: all.length,
    yrs: med(all.map((l) => l.years)),
    'taps/yr': r1(sum(all, (l) => l.taps) / years),
    'dec/tap%': pct(sum(all, (l) => l.tapDec), sum(all, (l) => l.taps)),
    'dec/yr': r1(sum(all, (l) => l.dec) / years),
    reach: med(all.map((l) => l.reach)),
    'routine%': pct(sum(all, (l) => l.routine), sum(all, (l) => l.taps)),
    'rtn rep%': pct(sum(all, (l) => l.routineRep), sum(all, (l) => l.routine)),
    'life id%': pct(sum(all, (l) => l.lifeId), sum(all, (l) => l.dec)),
    'life fam%': pct(sum(all, (l) => l.lifeFam), sum(all, (l) => l.dec)),
    'gen id%': pct(sum(later, (l) => l.genId), sum(later, (l) => l.dec)),
    'gen fam%': pct(sum(later, (l) => l.genFam), sum(later, (l) => l.dec)),
    'gen out%': pct(sum(later, (l) => l.genOut), sum(later, (l) => l.dec)),
    [`last fam%`]: pct(sum(last, (l) => l.genFam), sum(last, (l) => l.dec)),
    'new fam/life': r1(sum(later, (l) => l.newFam) / Math.max(1, later.length)),
    'wrapper%': pct(sum(later, (l) => l.wrapper), sum(later, (l) => l.dec)),
    'progress/life': r1(sum(all, (l) => l.progress) / Math.max(1, all.length)),
  };
}

const before: Record<string, Row> | undefined = process.env.BEFORE ? JSON.parse(readFileSync(process.env.BEFORE, 'utf8')).rows : undefined;
const cols = Object.keys(rows[PERSONAS[0]]);
console.log(`${N} TR dynasties × ${GENS} generations (dynasty bot: ${GENS * 2}), seeds 9000…${9000 + N - 1}${before ? `; (before) from ${process.env.BEFORE}` : ''}`);
console.log(['persona', ...cols].join(' | '));
for (const p of PERSONAS) console.log([p, ...cols.map((c) => (before?.[p] ? `${rows[p][c]} (${before[p][c]})` : String(rows[p][c])))].join(' | '));
if (process.env.OUT) writeFileSync(process.env.OUT, JSON.stringify({ n: N, gens: GENS, rows }, null, 2));
if (WATCH.size) {
  console.log('\npersona\tsource\ttaps\tdecision%');
  for (const [k, w] of [...watch].sort()) console.log(`${k}\t${w.taps}\t${pct(w.dec, w.taps)}`);
}
if (process.env.DETAIL) {
  const n = Number(process.env.DETAIL);
  console.log('\nmost repeated decision families (generation 2+):');
  for (const [k, v] of [...famTop].sort((a, b) => b[1] - a[1]).slice(0, n)) console.log(`${v}\t${k}`);
  console.log('\nmost repeated routine taps (generation 2+, same source + outcome in one life):');
  for (const [k, v] of [...rtnTop].sort((a, b) => b[1] - a[1]).slice(0, n)) console.log(`${v}\t${k}`);
}
