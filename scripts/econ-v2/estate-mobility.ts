/**
 * Econ v2 (inheritance): family wealth mobility over generations. Plays small dynasties with ordinary bots and records,
 * for every life, the net worth at its end and right after the heir took over, as years of the country's living costs.
 * Uses only APIs that exist on main too, so the same file runs on main (before) and on this branch (after):
 *
 *   npx vite-node scripts/econ-v2/estate-mobility.ts [dynasties=40] [generations=6] [out.json]
 *   SHARD=i/n plays every n-th seed only; `merge out.json a.json b.json` prints the tables of the parts.
 *
 * Bots: a job when out of work, a doctor when ill, one random activity a year; a third of the families also run a small
 * business (base game), and two in three look for a home to buy every three years from 28 (a mortgage when the listings
 * offer one). Lifestyle is drawn per life (frugal 25%, normal 50%, lavish 25%) from the bot's own stream, and
 * the heir is a random child; an adult heir is handed the family at 65+ half of the time, otherwise the life runs to
 * its death. TR and US alternate.
 *
 * Wealth class by net worth in years of living costs (costOfLiving): debt < 0, poor 0–2, middle 2–8, well-off 8–25,
 * rich 25+.
 */
import { writeFileSync, readFileSync } from 'node:fs';
import { ageUp, choose, continueAsChild, doActivity, heirOptions, newGame, passTorch, playerAge, setLifestyle, torchHeirs } from '../../src/engine/game';
import { activitiesFor, packNetWorth } from '../../src/content/registry';
import { createRng } from '../../src/engine/rng';
import type { GameState } from '../../src/engine/types';
import { getCountry } from '../../src/engine/world';
import { homeEquity, type Lifestyle } from '../../src/engine/economy';

export interface GenRow {
  seed: number;
  gen: number;
  country: string;
  style: Lifestyle;
  biz: boolean;
  handover: boolean;
  /** Net worth at the end of the life, in years of living costs. */
  end: number;
  /** The heir's net worth right after the settlement (years of living costs); null for the last life. */
  start: number | null;
  /** The family owned a home at the end of the life / the heir owns one after the settlement. */
  homeEnd: boolean;
  homeAfter: boolean | null;
  ways: number;
  /** Debt at the end of the life (years of living costs, positive). */
  debt: number;
}

const CLASSES = ['debt', 'poor', 'middle', 'well-off', 'rich'] as const;
export const classOf = (y: number) => (y < 0 ? 0 : y < 2 ? 1 : y < 8 ? 2 : y < 25 ? 3 : 4);

/** Home-buying families take a mortgage or a home to buy when the listings offer one (base.home_listings). */
function homePick(s: GameState, ids: string[]): string | undefined {
  const ev = s.pending?.eventId;
  if (ev === 'base.home_listings') {
    if (ids.includes('loan')) return 'loan';
    const buy = ids.find((id) => /^l\d$/.test(id) && s.pending?.vars[`m${id.slice(1)}`] === 'buy');
    return buy ?? (ids.includes('stay') ? 'stay' : undefined);
  }
  if (ev === 'base.home_confirm') return ids.find((id) => id !== 'back');
  return undefined;
}

function play(seed: number, gens: number): GenRow[] {
  const country = seed % 2 ? 'tr' : 'us';
  const s: GameState = newGame(
    { firstName: 'Ada', lastName: 'Deniz', gender: seed % 3 ? 'female' : 'male', countryId: country, city: country === 'tr' ? 'Mersin' : 'Austin', seed },
    { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true } },
  );
  const bot = createRng(seed * 104729 + 17);
  const biz = seed % 3 === 0;
  const rows: GenRow[] = [];
  const col = getCountry(country).costOfLiving;
  const settle = () => {
    let n = 0;
    while (s.pending && n++ < 8 && !s.dead) {
      const opts = s.pending.choices.filter((c) => !c.disabled);
      if (!opts.length) break;
      choose(s, homePick(s, opts.map((o) => o.id)) ?? bot.pick(opts).id);
    }
  };
  const run = (id: string) => {
    if (s.dead || s.pending) return;
    if (!activitiesFor(s.enabledPacks).some((a) => a.id === id)) return;
    doActivity(s, id);
    settle();
  };
  for (let g = 1; g <= gens; g++) {
    const roll = bot.next();
    const style: Lifestyle = roll < 0.25 ? 'frugal' : roll < 0.75 ? 'normal' : 'lavish';
    setLifestyle(s, style);
    const handTry = bot.next() < 0.5;
    for (let y = 0; y < 130 && !s.dead; y++) {
      const age = playerAge(s);
      if (!s.player.jobId && age >= 18 && !s.player.retired) run('job_search');
      if (biz && age >= 18) {
        run('sb_start');
        run('sb_grow');
      }
      // two families in three look for a home to buy every few years from 28 until they own one
      if (seed % 3 !== 1 && age >= 28 && age < 60 && !s.player.home.owned && age % 3 === 0) run('home_search');
      if (s.player.stats.health < 40) run('doctor');
      const acts = activitiesFor(s.enabledPacks).filter((a) => !a.id.startsWith('sb_') && !a.id.startsWith('boss_'));
      if (acts.length && !s.pending && !s.dead) run(bot.pick(acts).id);
      if (s.dead) break;
      if (handTry && g < gens && age >= 65 && torchHeirs(s).length) {
        passTorch(s, bot.pick(torchHeirs(s)).person.id);
        break;
      }
      ageUp(s);
      settle();
    }
    if (!s.dead) break;
    const row: GenRow = {
      seed, gen: g, country, style, biz,
      handover: !!s.dead.handedOver,
      end: s.dead.netWorth / col,
      start: null,
      homeEnd: s.player.home.owned,
      homeAfter: null,
      ways: 0,
      debt: Math.max(0, -s.player.money) / col,
    };
    rows.push(row);
    if (g === gens) break;
    const opts = heirOptions(s).map((o) => o.person);
    row.ways = opts.length;
    const heir = s.dead.handedOver && s.dead.heirId ? s.people[s.dead.heirId] : opts.length ? bot.pick(opts) : undefined;
    if (!heir) break;
    continueAsChild(s, heir.id);
    if (s.dead) break;
    row.start = (s.player.money + homeEquity(s.player.home) + packNetWorth(s)) / col;
    row.homeAfter = s.player.home.owned;
  }
  return rows;
}

const pct = (xs: number[], q: number) => {
  if (!xs.length) return 0;
  const a = [...xs].sort((x, y) => x - y);
  return a[Math.min(a.length - 1, Math.floor(q * a.length))];
};
const share = (n: number, d: number) => (d ? `${Math.round((100 * n) / d)}%` : '–');

export function report(rows: GenRow[]): string {
  const out: string[] = [];
  const byFam = new Map<number, GenRow[]>();
  for (const r of rows) byFam.set(r.seed, [...(byFam.get(r.seed) ?? []), r]);
  // transition matrix: parent's class at the end of their life -> the heir's class at the end of theirs
  const m = CLASSES.map(() => CLASSES.map(() => 0));
  let richKids = 0, richFell = 0, poorKids = 0, poorClimbed = 0, homesHeld = 0, homesSold = 0, startedInDebt = 0, debtRecovered = 0, heirs = 0;
  const backToTop: number[] = [];
  for (const fam of byFam.values()) {
    fam.sort((a, b) => a.gen - b.gen);
    for (let i = 0; i + 1 < fam.length; i++) {
      const a = classOf(fam[i].end), b = classOf(fam[i + 1].end);
      m[a][b]++;
      if (a === 4) { richKids++; if (b < 4) richFell++; }
      if (a <= 1) { poorKids++; if (b >= 2) poorClimbed++; }
      if (fam[i].start !== null && fam[i].start! < 0) { startedInDebt++; if (fam[i + 1].end > 0) debtRecovered++; }
    }
    for (const r of fam) {
      if (r.start !== null) heirs++;
      if (r.homeEnd && r.homeAfter !== null) {
        homesHeld++;
        if (!r.homeAfter) homesSold++;
      }
    }
    // a family that fell from its best class and was back there within three generations
    for (let i = 0; i < fam.length; i++) {
      const top = classOf(fam[i].end);
      const fell = fam.slice(i + 1).findIndex((r) => classOf(r.end) < top);
      if (fell < 0) continue;
      const j = i + 1 + fell;
      const back = fam.slice(j + 1, j + 4).some((r) => classOf(r.end) >= top);
      backToTop.push(back ? 1 : 0);
      break;
    }
  }
  out.push(`lives ${rows.length}, families ${byFam.size}, settlements ${heirs}`);
  out.push('transition (parent end -> heir end), rows = parent class:');
  out.push(`            ${CLASSES.map((c) => c.padStart(9)).join('')}   n`);
  m.forEach((row, i) => {
    const n = row.reduce((a, b) => a + b, 0);
    out.push(`${CLASSES[i].padEnd(12)}${row.map((x) => share(x, n).padStart(9)).join('')}   ${n}`);
  });
  out.push(`rich parent -> heir ends below rich: ${share(richFell, richKids)} (${richFell}/${richKids})`);
  out.push(`poor or indebted parent -> heir ends middle or better: ${share(poorClimbed, poorKids)} (${poorClimbed}/${poorKids})`);
  out.push(`family home not kept by the heir: ${share(homesSold, homesHeld)} (${homesSold}/${homesHeld})`);
  out.push(`heir started in net debt: ${share(startedInDebt, heirs)}; of them ended their life with positive net worth: ${share(debtRecovered, startedInDebt)}`);
  out.push(`family fell from its best class and was back there within 3 generations: ${share(backToTop.filter(Boolean).length, backToTop.length)} (${backToTop.length} families fell)`);
  const ends = rows.map((r) => r.end);
  out.push(`net worth at end of life (years of living costs): p10 ${pct(ends, 0.1).toFixed(1)}, median ${pct(ends, 0.5).toFixed(1)}, p90 ${pct(ends, 0.9).toFixed(1)}, p99 ${pct(ends, 0.99).toFixed(1)}`);
  for (const g of [1, 2, 3, 4, 5, 6]) {
    const xs = rows.filter((r) => r.gen === g).map((r) => r.end);
    if (xs.length) out.push(`  gen ${g}: n ${xs.length}, median ${pct(xs, 0.5).toFixed(1)}, p90 ${pct(xs, 0.9).toFixed(1)}, in debt ${share(xs.filter((x) => x < 0).length, xs.length)}`);
  }
  return out.join('\n');
}

const [mode, ...rest] = process.argv.slice(2);
if (mode === 'merge') {
  const rows = rest.slice(1).flatMap((f) => JSON.parse(readFileSync(f, 'utf8')) as GenRow[]);
  writeFileSync(rest[0], JSON.stringify(rows));
  console.log(report(rows));
} else {
  const N = Number(mode ?? 40);
  const gens = Number(rest[0] ?? 6);
  const [si, sn] = (process.env.SHARD ?? '0/1').split('/').map(Number);
  const rows: GenRow[] = [];
  const t0 = Date.now();
  for (let seed = 1; seed <= N; seed++) {
    if ((seed - 1) % sn !== si) continue;
    rows.push(...play(seed, gens));
  }
  if (rest[1]) writeFileSync(rest[1], JSON.stringify(rows));
  console.log(report(rows));
  console.log(`(${((Date.now() - t0) / 1000).toFixed(0)} s)`);
}
