import { describe, expect, it } from 'vitest';
import { ageUp, choose, doActivity, newGame } from '../src/engine/game';
import { basePack } from '../src/content/base';
import { minigameActivities, minigameEvents, QUIZ_LINES, QUIZ_ROUNDS } from '../src/content/base/minigames';
import type { GameState, Lang, Profile } from '../src/engine/types';

const profile = (language: Lang): Profile => ({ entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language } });
const pend = (s: GameState) => s.pending as GameState['pending'];
const grow = (lang: Lang, age: number, seed = 5): GameState => {
  const s = newGame({ firstName: 'Ada', lastName: 'Stone', gender: 'female', countryId: 'us', city: 'Denver', seed }, profile(lang));
  for (let i = 0; i < age; i++) {
    while (pend(s)) choose(s, pend(s)!.choices.find((x) => !x.disabled)!.id);
    ageUp(s);
  }
  while (pend(s)) choose(s, pend(s)!.choices.find((x) => !x.disabled)!.id);
  s.player.actionsThisYear = {};
  return s;
};

describe('mini-games (content batch 11)', () => {
  it('is in the free game', () => {
    const ids = basePack.events.map((e) => e.id);
    for (const e of minigameEvents) expect(ids).toContain(e.id);
    const acts = basePack.activities!.map((a) => a.id);
    for (const a of minigameActivities) expect(acts).toContain(a.id);
  });

  it('the quick quiz plays three rounds, logs once, and the right answers score', () => {
    for (const age of [8, 11, 15]) {
      const s = grow('en', age, 3 + age);
      const logBefore = s.player.log.length;
      doActivity(s, 'mg_quiz');
      for (let r = 1; r <= QUIZ_ROUNDS; r++) {
        const p = pend(s)!;
        expect(p.eventId).toBe('base.mg_quiz');
        expect(p.title).toContain(`${r} of ${QUIZ_ROUNDS}`);
        expect(new Set(p.choices.map((x) => x.label)).size).toBe(3);
        const right = p.choices.find((x) => x.label === String(p.vars.ans))!;
        expect(right, p.body).toBeDefined();
        choose(s, right.id);
      }
      expect(pend(s)?.eventId).not.toBe('base.mg_quiz');
      const lines = s.player.log.slice(logBefore).map((l) => l.text);
      // the result lines turn through a pool per score: exactly one result logged, and it is a full-score line
      const all = QUIZ_LINES.flat().map(([en]) => en);
      expect(lines.filter((t) => all.some((x) => t.includes(x)))).toHaveLength(1);
      expect(QUIZ_LINES[QUIZ_ROUNDS].some(([en]) => lines.join(' ').includes(en))).toBe(true);
      expect(s.player.ext?.mini).toBeUndefined();
    }
  });

  it('the quick quiz plays the same in both languages', () => {
    const runs = (['en', 'tr'] as Lang[]).map((lang) => {
      const s = grow(lang, 12, 9);
      doActivity(s, 'mg_quiz');
      const qs: string[] = [];
      while (pend(s)?.eventId === 'base.mg_quiz') {
        qs.push(pend(s)!.body + pend(s)!.choices.map((x) => x.label).join(','));
        choose(s, 'o1');
      }
      return { qs, rng: s.rng, stats: s.player.stats };
    });
    expect(runs[1]).toEqual(runs[0]);
  });

  it('haggling ends in a deal or a walk-out, the same in both languages, and never on credit', () => {
    let deals = 0;
    for (let seed = 1; seed <= 24; seed++) {
      const runs = (['en', 'tr'] as Lang[]).map((lang) => {
        const s = grow(lang, 30, seed);
        s.player.money = 50_000;
        doActivity(s, 'mg_haggle');
        const texts: string[] = [];
        let rounds = 0;
        while (pend(s)?.eventId === 'base.mg_haggle') {
          const p = pend(s)!;
          texts.push(p.title, p.body, ...p.choices.map((x) => x.label));
          choose(s, seed % 3 === 0 ? 'o2' : seed % 3 === 1 ? 'o0' : rounds > 1 ? 'walk' : 'o1');
          rounds++;
          expect(rounds).toBeLessThan(10);
        }
        texts.push(s.player.log[s.player.log.length - 1].text);
        return { money: s.player.money, texts, mini: s.player.ext?.mini };
      });
      expect(runs[1].money, `seed ${seed}`).toBe(runs[0].money);
      expect(runs[0].mini).toBeUndefined();
      for (const r of runs) for (const t of r.texts) expect(t).not.toMatch(/undefined|NaN|\[object/);
      if (runs[0].money !== 50_000) deals++;
      expect(runs[0].money).toBeGreaterThan(0);
    }
    expect(deals).toBeGreaterThan(3);
  });
});
