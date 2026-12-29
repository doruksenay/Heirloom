/**
 * Housing V2 dynasty check (2026-12-15): Turkish career families for G generations, home owners vs renters, same seeds.
 * Runs on main and on the housing branch alike (uses only APIs that exist on both), so before/after is one command.
 *
 * Run: npx vite-node scripts/econ-v2/housing-dynasty.ts [dynasties per policy=12] [generations=10] [out.json]
 * Env: STYLES=normal,lavish (default normal).
 *
 * Policies: owner = buys a flat as soon as the bank or the savings allow (from 25), never sells; renter = never buys
 * (an inherited home is kept). Everyone looks for a job, sees a doctor when health < 40 and does one random activity
 * a year (no home search or sale), answers events at random, passes the torch at 65 when there is an adult heir.
 * Numbers in Turkish lira (game money × the TRY rate).
 */
import { writeFileSync } from 'node:fs';
import { ageUp, choose, continueAsChild, doActivity, heirOptions, newGame, passTorch, playerAge, setLifestyle, torchHeirs } from '../../src/engine/game';
import { activitiesFor } from '../../src/content/registry';
import { createRng, type Rng } from '../../src/engine/rng';
import type { GameState, Profile } from '../../src/engine/types';
import { getCountry } from '../../src/engine/world';
import { homeEquity, type Lifestyle } from '../../src/engine/economy';
import { makeCtx } from '../../src/engine/context';
import { homePurchaseQuote, moveTo } from '../../src/content/base/activities-home';

type Policy = 'owner' | 'renter';
const free: Profile = { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true } };
const N = Number(process.argv[2] ?? 12);
const GENS = Number(process.argv[3] ?? 10);
const OUT = process.argv[4];
const STYLES = (process.env.STYLES ?? 'normal').split(',') as Lifestyle[];
const TL = getCountry('tr').currency.rate;

interface Row {
  policy: Policy;
  style: Lifestyle;
  seed: number;
  gen: number;
  worth: number;
  cash: number;
  home: number;
  owner: boolean;
  debt: boolean;
  homeValue: number;
  condition?: number;
  buildingAge?: number;
  renewed?: number;
}

function play(seed: number, policy: Policy, style: Lifestyle): Row[] {
  const s: GameState = newGame({ firstName: 'Ada', lastName: 'Deniz', gender: seed % 2 ? 'female' : 'male', countryId: 'tr', city: 'Mersin', seed }, free);
  const bot: Rng = createRng(seed * 7919 + (policy === 'owner' ? 1 : 2));
  const rows: Row[] = [];
  const settle = () => {
    let n = 0;
    while (s.pending && n++ < 8 && !s.dead) {
      const opts = s.pending.choices.filter((c) => !c.disabled);
      if (!opts.length) break;
      choose(s, bot.pick(opts).id);
    }
  };
  const run = (id: string) => {
    if (s.dead || s.pending) return;
    if (!activitiesFor(s.enabledPacks).some((a) => a.id === id)) return;
    doActivity(s, id);
    settle();
  };
  for (let g = 1; g <= GENS; g++) {
    setLifestyle(s, style);
    for (let y = 0; y < 130 && !s.dead; y++) {
      const age = playerAge(s);
      if (!s.player.jobId && age >= 18 && !s.player.retired) run('job_search');
      if (policy === 'owner' && age >= 25 && !s.player.home.owned && !s.pending) {
        const c = makeCtx(s);
        if (homePurchaseQuote(c, 'flat')) moveTo(c, 'flat', 'buy');
      }
      if (s.player.stats.health < 40) run('doctor');
      const acts = activitiesFor(s.enabledPacks).filter((a) => !a.id.startsWith('sb_') && !a.id.startsWith('home_search') && a.id !== 'home_sell');
      if (acts.length && !s.pending && !s.dead) run(bot.pick(acts).id);
      if (s.dead) break;
      if (g < GENS && age >= 65 && torchHeirs(s).length) {
        passTorch(s, bot.pick(torchHeirs(s)).person.id);
        break;
      }
      ageUp(s);
      settle();
    }
    if (!s.dead) break;
    const home = s.player.home as GameState['player']['home'] & { condition?: number; builtYear?: number; renewedYear?: number };
    rows.push({
      policy, style, seed, gen: g,
      worth: Math.round(s.dead.netWorth * TL),
      cash: Math.round(s.player.money * TL),
      home: Math.round(homeEquity(home) * TL),
      owner: home.owned,
      debt: s.dead.netWorth < 0,
      homeValue: Math.round((home.owned ? home.value : 0) * TL),
      condition: home.condition,
      buildingAge: home.builtYear !== undefined ? s.year - home.builtYear : undefined,
      renewed: home.renewedYear,
    });
    if (g === GENS) break;
    const opts = heirOptions(s).map((o) => o.person);
    const heir = s.dead.handedOver && s.dead.heirId ? s.people[s.dead.heirId] : opts.length ? bot.pick(opts) : undefined;
    if (!heir) break;
    continueAsChild(s, heir.id);
    if (s.dead) break;
  }
  return rows;
}

const pct = (xs: number[], q: number) => {
  if (!xs.length) return 0;
  const a = [...xs].sort((x, y) => x - y);
  return a[Math.min(a.length - 1, Math.floor(q * a.length))];
};
const m = (n: number) => (Math.abs(n) >= 1e6 ? `${(n / 1e6).toFixed(2)} mn` : `${Math.round(n / 1000)} bin`);

const rows: Row[] = [];
for (const style of STYLES)
  for (const policy of ['owner', 'renter'] as Policy[])
    for (let i = 0; i < N; i++) rows.push(...play(9000 + i, policy, style));
if (OUT) writeFileSync(OUT, JSON.stringify(rows));

console.log('| politika · tarz · nesil | n | net servet medyan [P10 / P90 / max] | ev değeri medyan (sahipler) | ev sahibi | borçlu ölüm |');
console.log('|---|---|---|---|---|---|');
for (const style of STYLES)
  for (const policy of ['owner', 'renter'] as Policy[])
    for (const gen of [1, 2, 3, 5, 10]) {
      const rs = rows.filter((r) => r.policy === policy && r.style === style && r.gen === gen);
      if (!rs.length) continue;
      const w = rs.map((r) => r.worth);
      const hv = rs.filter((r) => r.owner).map((r) => r.homeValue);
      console.log(`| ${policy} · ${style} · ${String(gen).padStart(2, '0')} | ${rs.length} | ${m(pct(w, 0.5))} [${m(pct(w, 0.1))} / ${m(pct(w, 0.9))} / ${m(Math.max(...w))}] | ${hv.length ? m(pct(hv, 0.5)) : '-'} | ${Math.round((100 * rs.filter((r) => r.owner).length) / rs.length)}% | ${Math.round((100 * rs.filter((r) => r.debt).length) / rs.length)}% |`);
    }
