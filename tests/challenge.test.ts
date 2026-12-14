import { describe, expect, it } from 'vitest';
import { ageUp, choose, continueAsChild, doActivity, heirs, newGame } from '../src/engine/game';
import { createRng } from '../src/engine/rng';
import { activitiesFor } from '../src/content/registry';
import { BASE_JOBS, titleFor } from '../src/engine/careers';
import { CHALLENGE_GENERATIONS, challengeGen, challengeTotal, recordChallenge, scoreLife } from '../src/engine/challenge';
import type { GameState, Lang, LifeRecord, Profile } from '../src/engine/types';

const profile = (language: Lang = 'en'): Profile => ({ entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language } });
const start = (challenge: boolean, seed = 21, lang: Lang = 'en') =>
  newGame({ firstName: 'Ada', lastName: 'Stone', gender: 'female', countryId: 'uk', city: 'Leeds', seed, challenge }, profile(lang));

/** Plays one life to the end with a random bot. */
function live(s: GameState, bot: ReturnType<typeof createRng>) {
  const answer = () => {
    let g = 0;
    while (s.pending && g++ < 6) {
      const opts = s.pending.choices.filter((x) => !x.disabled);
      choose(s, bot.pick(opts.length ? opts : s.pending.choices).id);
    }
  };
  for (let y = 0; y < 120 && !s.dead; y++) {
    const acts = activitiesFor(s.enabledPacks);
    for (let k = 0; k < 2 && !s.dead && !s.pending; k++) {
      doActivity(s, bot.pick(acts).id);
      answer();
    }
    if (s.dead) break;
    ageUp(s);
    answer();
  }
}

describe('Dynasty Challenge (content batch 7)', () => {
  it('starts a family with nothing: no heirloom, no money, parents in low-paid jobs', () => {
    const s = start(true);
    expect(s.challenge).toEqual({ kind: 'rags', from: 0, lives: [] });
    expect(s.dynasty.heirlooms).toEqual([]);
    expect(s.player.money).toBe(0);
    // both parents hold jobs from the bottom of the pay scale (well under the median job)
    const pay = [...BASE_JOBS].map((j) => j.baseSalary).sort((a, b) => a - b);
    const median = pay[Math.floor(pay.length / 2)];
    const parents = s.player.relations.filter((r) => r.kind === 'mother' || r.kind === 'father').map((r) => s.people[r.personId].jobTitle);
    for (const t of parents) {
      const job = BASE_JOBS.find((j) => titleFor(j, 0, 'en') === t)!;
      expect(job.baseSalary, t).toBeLessThan(median);
    }
    expect(s.player.log.some((e) => /ten generations/.test(e.text))).toBe(true);
    // a normal game is untouched
    const n = start(false);
    expect(n.challenge).toBeUndefined();
    expect(n.dynasty.heirlooms.length).toBe(1);
  });

  it('scores a life by years, money in US dollars, family and achievements', () => {
    const rec = (netWorth: number, age = 80, children = 2, grandchildren = 3) => ({ netWorth, age, children, grandchildren }) as LifeRecord;
    const uk = scoreLife(rec(100_000), 1, 2, 1);
    expect(uk).toBe(800 + 100 + 160 + 120 + 300 + 50);
    // the same wealth in a country with a different wage factor scores the same
    expect(scoreLife(rec(100_000 * 0.35), 0.35, 2, 1)).toBe(uk);
    // money is capped, climbing out of poverty pays a bonus
    expect(scoreLife(rec(10_000_000), 1, 0, 0) - scoreLife(rec(2_000_000), 1, 0, 0)).toBe(0);
    expect(scoreLife(rec(260_000), 1, 0, 0) - scoreLife(rec(240_000), 1, 0, 0)).toBe(300 + 20);
  });

  it('counts every life of the run, closes after ten, and the profile keeps the best', () => {
    let best = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const s = start(true, 100 + seed);
      const bot = createRng(seed * 13 + 1);
      for (let gen = 1; gen <= CHALLENGE_GENERATIONS + 1; gen++) {
        expect(challengeGen(s)).toBe(Math.min(gen, CHALLENGE_GENERATIONS + 1));
        live(s, bot);
        expect(s.dead).toBeTruthy();
        expect(s.challenge!.lives.length).toBe(Math.min(gen, CHALLENGE_GENERATIONS));
        const next = heirs(s);
        if (!next.length || s.challenge!.done) break;
        continueAsChild(s, next[0].id);
      }
      const m = s.challenge!;
      expect(m.lives.every((l) => l.score > 0)).toBe(true);
      expect(challengeTotal(m)).toBe(m.lives.reduce((a, l) => a + l.score, 0));
      if (m.lives.length === CHALLENGE_GENERATIONS) expect(m.done).toBe(true);
      best = Math.max(best, challengeTotal(m));
    }
    let p = profile();
    p = recordChallenge(p, 5000);
    p = recordChallenge(p, best);
    expect(p.challenge).toEqual({ best: Math.max(5000, best), runs: 2 });
  }, 300_000);

  it('plays the same in English and Turkish', () => {
    const run = (lang: Lang) => {
      const s = start(true, 77, lang);
      live(s, createRng(5));
      return [s.challenge!.lives.map((l) => l.score).join(','), s.player.money].join('|');
    };
    expect(run('tr')).toBe(run('en'));
  }, 120_000);
});
