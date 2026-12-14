// Fight camp injury risk by body state (Doruk, 2026-12-14): a young, fresh boxer gets hurt in a hard camp ~4% of the
// time (was a flat 12% before the boxer + fitness pilots); a tired or injured one must be clearly riskier.
// Plays the real camp code (fx_camp activity, the conditioning-camp prep on a fight card) many times per state and
// counts injuries. Local only (no CI): npx vite-node scripts/fight-camp-risk.ts [runs]
import { choose, doActivity, newGame, openEvent } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { findEvent } from '../src/content/registry';
import { fightTraining } from '../src/content/base/fight-condition';
import { conditioning, injuryRisk, peekFitness } from '../src/content/base/fitness-state';
import { fightOf, peekFight } from '../src/content/base/fight-state';
import type { GameState } from '../src/engine/types';

const RUNS = Number(process.argv[2] ?? 4000);

type Body = 'fresh' | 'tired' | 'overloaded' | 'strained' | 'strainedTired';
const BODY: Record<Body, string> = {
  fresh: 'Dinç (normal yıl: kulüpte 2 seans)',
  tired: 'Yorgun (bu yıl +1 sert antrenman)',
  overloaded: 'Aşırı yüklenmiş (+2 sert antrenman)',
  strained: 'Sakat (zorlanma iyileşmedi)',
  strainedTired: 'Sakat + yorgun',
};

function boxer(age: number, body: Body, seed: number): GameState {
  const s = newGame(
    { firstName: 'Deniz', lastName: 'Kaya', gender: 'male', countryId: 'tr', city: 'Mersin', seed },
    { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language: 'tr' } },
  );
  s.pending = null;
  s.year = s.player.birthYear + age;
  s.player.school = null;
  s.player.jailYears = 0;
  s.player.stats.health = 85;
  s.player.money = 5_000_000;
  const c = makeCtx(s);
  c.h.setJob('boxer');
  s.player.jobLevel = 1;
  const f = fightOf(s.player);
  f.disc = 'boxing';
  f.skill = 60;
  f.talent = 80;
  f.next = s.year;
  // the year's club training, as fightOnYear books it (no rng)
  fightTraining(c, 'gym');
  fightTraining(c, 'gym');
  const fit = peekFitness(s.player)!;
  fit.load += body === 'tired' || body === 'strainedTired' ? 3 : body === 'overloaded' ? 6 : 0;
  if (body === 'strained' || body === 'strainedTired') fit.injury = { kind: 'strain', until: s.year + 1 };
  return s;
}

/** Runs one camp on a fresh copy; true if the camp ended in a (new) injury. */
function camp(kind: 'fx_camp' | 'cardio' | 'spar' | 'std' | 'abroad', age: number, body: Body, seed: number): boolean {
  const s = boxer(age, body, seed);
  s.rng = (seed * 2654435761) >>> 0;
  const before = JSON.stringify(peekFitness(s.player)?.injury ?? null);
  const health = s.player.stats.health;
  if (kind === 'fx_camp') doActivity(s, 'fx_camp');
  else if (kind === 'abroad') {
    openEvent(s, findEvent('base.job_fx_camp_abroad')!.def);
    choose(s, 'go');
  } else {
    openEvent(s, findEvent('base.job_fx_card')!.def);
    peekFight(s.player)!.bout && choose(s, kind);
  }
  const after = peekFitness(s.player)?.injury ?? null;
  // a new or renewed injury record, or (for a strained body) a tear / a longer lay-off
  return JSON.stringify(after) !== before || s.player.stats.health < health - 1;
}

const ages = [24, 38, 52];
const bodies = Object.keys(BODY) as Body[];
const kinds = [
  ['fx_camp', 'Sert hazırlık kampı'],
  ['cardio', 'Kondisyon kampı'],
  ['spar', 'Rakibe özel kamp'],
  ['std', 'Her zamanki kamp'],
  ['abroad', 'Yurt dışı seçkin kamp'],
] as const;

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
console.log(`Kamp sakatlık oranı, ${RUNS} kamp/hücre (gerçek kamp kodu). Önce = main a41303b (pilotlardan önce): sert kamp her durumda sabit %12, kondisyon kampı yoktu.`);
for (const age of ages) {
  console.log(`\nYaş ${age}`);
  console.log(['Durum', 'formül riski', ...kinds.map((k) => k[1])].join(' | '));
  for (const body of bodies) {
    const risk = injuryRisk(boxer(age, body, 1).player, boxer(age, body, 1).year);
    const k = conditioning(boxer(age, body, 1).player, boxer(age, body, 1).year);
    const cells = kinds.map(([kind]) => {
      let n = 0;
      for (let i = 0; i < RUNS; i++) if (camp(kind, age, body, 1000 + i)) n++;
      return pct(n / RUNS);
    });
    console.log([`${BODY[body]} [yük ${k.fatigue}]`, pct(risk), ...cells].join(' | '));
  }
}
