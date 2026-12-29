/**
 * Combat sports sim (free base pack): plays whole lives of bots that train at a fight gym from childhood and take
 * every fight, and prints how far careers go (amateur, pro, ranked, champion, undisputed), what they earn, the damage
 * they carry and how they end, against the plain 'career' bot of scripts/balance-sim.ts.
 * Run: npx vite-node scripts/fight-sim.ts [lives] [--log]
 *
 * Bots
 * - smart: follows the corner's advice in every round (the corner is right three times in four).
 * - plan (boxer pilot): pays for a camp built for the opponent when it can, then follows the corner.
 * - press (boxer pilot): the usual camp, and presses forward in every round whatever the opponent.
 * - random: picks a random tactic each round.
 * - career: a normal job and nothing else (the yardstick).
 */
import { ageUp, choose, doActivity, newGame } from '../src/engine/game';
import { createRng, type Rng } from '../src/engine/rng';
import type { GameState, Profile } from '../src/engine/types';
import { getCountry } from '../src/engine/world';
import { peekFight } from '../src/content/base/fight-state';

const free: Profile = { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true } };
type Bot = 'smart' | 'plan' | 'press' | 'random' | 'career';
/** Set when the life got a title fight (boxer pilot metric). */
let titleShot = false;

interface Out {
  title: boolean;
  fighter: boolean;
  peak: number;
  champ: boolean;
  w: number;
  l: number;
  retireAge: number;
  worthUsd: number;
  earnedUsd: number;
  debt: boolean;
  head: number;
  age: number;
  banned: boolean;
  why: string;
}

function settle(s: GameState, bot: Rng, kind: Bot) {
  let guard = 0;
  while (s.pending && guard++ < 12) {
    const opts = s.pending.choices.filter((c) => !c.disabled);
    if (!opts.length) break;
    const ev = s.pending.eventId;
    const st = peekFight(s.player);
    let pick = bot.pick(opts);
    const want = (id: string) => opts.find((o) => o.id === id);
    if (kind !== 'career') {
      if (ev === 'base.job_fx_card' && st?.bout?.kind === 'title') titleShot = true;
      if (ev === 'base.job_fx_round') pick = (kind === 'smart' || kind === 'plan' ? want(st?.bout?.tip ?? '') : kind === 'press' ? want('press') : undefined) ?? (kind === 'random' ? bot.pick(opts) : opts[0]);
      else if (ev === 'base.job_fx_card') pick = (kind === 'plan' ? want('spar') : undefined) ?? want('fight') ?? pick;
      else if (ev === 'base.job_fx_go_am') pick = want('go') ?? pick;
      else if (ev === 'base.job_fx_turn_pro') pick = want('pro') ?? pick;
      else if (ev === 'base.fx_pick' || ev === 'base.fx_spotted') pick = opts[s.player.birthYear % 3] ?? pick;
      else if (ev === 'base.job_fx_fix') pick = want('refuse') ?? pick;
      else if (ev === 'base.job_fx_doctor') pick = want('rest') ?? pick;
    }
    choose(s, pick.id);
  }
}

function playLife(seed: number, kind: Bot, log = false): Out {
  const country = seed % 2 ? 'tr' : 'us';
  const s = newGame({ firstName: 'Ada', lastName: 'Deniz', gender: seed % 3 ? 'female' : 'male', countryId: country, city: country === 'tr' ? 'Mersin' : 'Austin', seed }, free);
  if (log) s.lang = 'tr';
  const bot = createRng(seed * 7919 + kind.length);
  const wf = getCountry(s.player.countryId).wageFactor;
  titleShot = false;
  const out: Out = { title: false, fighter: false, peak: -1, champ: false, w: 0, l: 0, retireAge: 0, worthUsd: 0, earnedUsd: 0, debt: false, head: 0, age: 0, banned: false, why: '' };
  const run = (id: string) => {
    if (s.dead || s.pending) return;
    doActivity(s, id);
    settle(s, bot, kind);
  };
  for (let y = 0; y < 130 && !s.dead; y++) {
    const age = s.year - s.player.birthYear;
    const st = peekFight(s.player);
    if (kind !== 'career') {
      if (!st?.retired) {
        run('fx_gym');
        run('fx_tournament');
        run('fx_camp');
        if (age >= 18) run('fx_hype');
      }
      if (age >= 18 && !s.player.jobId && (st?.retired !== undefined || age > 30)) run('job_search');
    } else if (age >= 18 && !s.player.jobId) run('job_search');
    if (age >= 18) run('work_hard');
    if (s.dead) break;
    ageUp(s);
    settle(s, bot, kind);
    const f = peekFight(s.player);
    if (f && ['boxer', 'kickboxer', 'mma_fighter'].includes(s.player.jobId ?? '')) {
      out.fighter = true;
      out.peak = Math.max(out.peak, s.player.jobLevel);
    }
    if (f?.retired !== undefined && !out.retireAge) out.retireAge = f.retired - s.player.birthYear;
  }
  const f = peekFight(s.player);
  out.title = titleShot;
  out.champ = s.player.flags.fx_champ !== undefined;
  out.w = f?.w ?? 0;
  out.l = f?.l ?? 0;
  out.head = f?.head ?? 0;
  out.earnedUsd = (f?.earned ?? 0) / wf;
  out.worthUsd = s.player.money / wf;
  out.debt = s.player.money < 0;
  out.age = s.year - s.player.birthYear;
  out.banned = s.player.flags.fx_banned !== undefined;
  out.why = f?.why ?? (out.fighter ? 'still' : '');
  if (log) for (const e of s.player.log) console.log(`${e.age ?? ''} ${e.text}`);
  return out;
}

const n = Number(process.argv[2] ?? 200);
const showLog = process.argv.includes('--log');
if (showLog) {
  playLife(n, 'smart', true);
  process.exit(0);
}
const med = (xs: number[]) => {
  const a = [...xs].sort((x, y) => x - y);
  return a.length ? Math.round(a[Math.floor(a.length / 2)]) : 0;
};
const pct = (k: number, of: number) => `${of ? Math.round((k / of) * 100) : 0}%`;
for (const kind of ['smart', 'plan', 'press', 'random', 'career'] as Bot[]) {
  const outs = Array.from({ length: n }, (_, i) => playLife(i + 1, kind));
  const fighters = outs.filter((o) => o.fighter);
  const at = (l: number) => fighters.filter((o) => o.peak >= l).length;
  console.log(
    `${kind.padEnd(7)} lives ${n}: fighter ${pct(fighters.length, n)} | of fighters pro ${pct(at(1), fighters.length)} ranked ${pct(at(2), fighters.length)} title shot ${pct(fighters.filter((o) => o.title).length, fighters.length)} champ ${pct(at(3), fighters.length)} undisputed ${pct(at(4), fighters.length)} banned ${pct(fighters.filter((o) => o.banned).length, fighters.length)}`,
  );
  console.log(
    `        retire why ${JSON.stringify(fighters.reduce((m, o) => ({ ...m, [o.why]: (m[o.why] ?? 0) + 1 }), {} as Record<string, number>))}\n        median: worth at death $${med(outs.map((o) => o.worthUsd))} (fighters $${med(fighters.map((o) => o.worthUsd))}, champs $${med(fighters.filter((o) => o.champ).map((o) => o.worthUsd))}) purses $${med(fighters.map((o) => o.earnedUsd))} record ${med(fighters.map((o) => o.w))}-${med(fighters.map((o) => o.l))} retire ${med(fighters.map((o) => o.retireAge))} head ${med(fighters.map((o) => o.head))} age ${med(outs.map((o) => o.age))} | die in debt ${pct(outs.filter((o) => o.debt).length, n)} (fighters ${pct(fighters.filter((o) => o.debt).length, fighters.length)})`,
  );
}
