// Playtest round 6, package 8: capitals and the family line on the share card (#28), goals that can no longer happen
// (#34), one money symbol for short and long amounts (#36), and the label of the 300 challenge points (#51).
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { CARD_W, drawShareCard, dynastyLine, type Ctx2D } from '../src/ui/shareCard';
import { familyCardData, lifeCardData } from '../src/ui/chronicle';
import { fmtBudget, fmtShort, glueMoney } from '../src/ui/money';
import { newGame } from '../src/engine/game';
import { assignGoals, checkGoals, goalAvailable, goalChapter, goalDef } from '../src/engine/goals';
import { createRng } from '../src/engine/rng';
import { currencySymbol, fmtMoney, fmtMoneyShort } from '../src/engine/context';
import { COUNTRIES } from '../src/engine/world';
import { T, setUiLang } from '../src/i18n/ui';
import type { GameState, LifeRecord, Profile } from '../src/engine/types';

const profile = (language: 'en' | 'tr'): Profile => ({ entitlements: ['pack.care'], settings: { themeId: 'evening', adultContent: false, sound: true, language } });
const start = (age: number, lang: 'en' | 'tr' = 'tr', lastName = 'Tekin'): GameState => {
  const s = newGame({ firstName: 'İpek', lastName, gender: 'female', countryId: 'tr', city: 'İzmir', seed: 7 }, profile(lang));
  s.lang = lang;
  for (const q of Object.values(s.people)) q.birthYear -= age;
  s.player.birthYear -= age;
  s.pending = null;
  return s;
};
afterEach(() => setUiLang('en'));

/** A stand-in canvas that records the text, the big (current) dot and the lines. */
function draw(d: Parameters<typeof drawShareCard>[1]) {
  const texts: { s: string; x: number }[] = [];
  const arcs: { x: number; r: number }[] = [];
  const grad = { addColorStop() {} };
  const g: Record<string, unknown> = {
    measureText: (s: string) => ({ width: s.length * 14 }),
    fillText: (s: string, x: number) => texts.push({ s, x }),
    arc: (x: number, _y: number, r: number) => arcs.push({ x, r }),
    createLinearGradient: () => grad,
    createRadialGradient: () => grad,
  };
  for (const k of ['fillRect', 'beginPath', 'moveTo', 'lineTo', 'closePath', 'fill', 'stroke', 'save', 'restore', 'quadraticCurveTo']) g[k] = () => {};
  drawShareCard(g as unknown as Ctx2D, d);
  return { said: texts.map((t) => t.s), texts, current: arcs.filter((a) => a.r === 17) };
}

const life = (generation: number, name = 'İpek Tekin'): LifeRecord => ({
  personId: `x${generation}`, name, gender: 'female', birthYear: 1950 + generation, deathYear: 2030 + generation, age: 80, city: 'İzmir', career: 'Öğretmen',
  cause: '', generation, children: 1, grandchildren: 0, netWorth: 0, legacy: 10, finalWords: 'Peki.',
});

describe('#28 share card', () => {
  it('writes Turkish capitals on a Turkish card and keeps foreign names', () => {
    setUiLang('tr');
    const s = start(30);
    expect(draw(lifeCardData(s, life(10), 'tr')).said).toContain('TEKİN AİLESİ · 10. KUŞAK');
    expect(draw(familyCardData(s, 'tr')).said).toContain('AİLE DEFTERİ');
    expect(draw(lifeCardData(s, life(1, 'ilker tekin'), 'tr')).said).toContain('İT');
    s.dynasty.familyName = 'Smith';
    expect(draw(lifeCardData(s, life(2, 'Ian Smith'), 'tr')).said).toEqual(expect.arrayContaining(['SMITH AİLESİ · 2. KUŞAK', 'IS']));
    setUiLang('en');
    expect(draw(lifeCardData(s, life(2, 'Ian Smith'), 'en')).said).toContain('SMITH FAMILY · GEN 2');
  });

  it('draws the first, the latest and the current generation of a family of any length, inside the card', () => {
    const s = start(30);
    for (const n of [1, 2, 8, 9, 10, 11, 25])
      for (const cur of [n, 1, Math.ceil(n / 2)]) {
        s.dynasty.lives = Array.from({ length: n }, (_, i) => life(i + 1));
        const { texts, current } = draw(lifeCardData(s, life(cur), 'en'));
        const labels = texts.filter((t) => /^\d+$/.test(t.s) && t.s !== '80');
        const said = labels.map((t) => Number(t.s));
        expect(said, `${cur}/${n}`).toEqual(expect.arrayContaining([1, cur, n]));
        expect(said).toEqual([...said].sort((a, b) => a - b));
        if (n <= 9) expect(said).toHaveLength(n);
        expect(current).toHaveLength(1);
        expect(current[0].x).toBe(labels.find((t) => t.s === String(cur))!.x);
        for (const t of labels) expect(t.x > 0 && t.x < CARD_W).toBe(true);
      }
  });

  it('marks what it leaves out, and never hides a single generation behind the mark', () => {
    const line = (n: number, cur: number) => dynastyLine(Array.from({ length: n }, (_, i) => ({ g: i + 1, current: i + 1 === cur }))).map((x) => x?.g ?? '…');
    expect(line(10, 10)).toEqual([1, '…', 4, 5, 6, 7, 8, 9, 10]);
    expect(line(25, 25)).toEqual([1, '…', 19, 20, 21, 22, 23, 24, 25]);
    expect(line(25, 12)).toEqual([1, '…', 12, '…', 20, 21, 22, 23, 24, 25]);
    expect(line(10, 3)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });
});

const ids = (s: GameState) => s.player.goals!.map((g) => g.id);
const killParents = (s: GameState) => {
  for (const r of s.player.relations) if (r.kind === 'mother' || r.kind === 'father') s.people[r.personId].deathYear = s.year;
};

describe('#34 goals that can no longer happen', () => {
  it('swaps "Health at 50" at 51, also for a save that still holds it, and leaves the game rng alone', () => {
    for (const age of [50, 51, 70]) {
      const s = start(age);
      s.player.stats.health = 40;
      s.player.goals = [{ id: 'fit50', done: false }];
      const rng = s.rng;
      checkGoals(s);
      expect(s.rng).toBe(rng);
      expect(ids(s).includes('fit50')).toBe(age === 50);
      expect(s.player.goals).toHaveLength(1);
      if (age > 50) expect(s.player.log[s.player.log.length - 1].text).toContain('50 yaşında sağlığın 70+ olsun artık mümkün değil.');
    }
  });

  it('keeps the goal when it was reached at 50', () => {
    const s = start(50);
    s.player.stats.health = 80;
    s.player.goals = [{ id: 'fit50', done: false }];
    checkGoals(s);
    s.year++;
    checkGoals(s);
    expect(s.player.goals[0]).toMatchObject({ id: 'fit50', done: true });
  });

  it('never gives an orphan a goal about a living parent', () => {
    for (const id of ['care_parent', 'care_recorded']) {
      const s = start(50);
      expect(goalAvailable(goalDef(id)!, s)).toBe(true);
      s.player.goals = [{ id, done: false }];
      checkGoals(s);
      expect(ids(s)).toEqual([id]); // a parent still lives
      killParents(s);
      checkGoals(s);
      expect(ids(s)).not.toContain('care_parent');
      expect(ids(s)).not.toContain('care_recorded');
    }
    for (let seed = 1; seed <= 150; seed++) {
      const s = start(50);
      s.enabledPacks = ['base', 'care'];
      killParents(s);
      s.rng = seed;
      assignGoals(s, createRng(seed));
      s.player.flags = {};
      goalChapter(s);
      expect(ids(s).filter((x) => x.startsWith('care_'))).toEqual([]);
    }
  });

  it('keeps "Look after a parent" once it is done, and "Get married" after 60, when a wedding can still happen', () => {
    const s = start(65);
    s.player.goals = [{ id: 'care_parent', done: true }, { id: 'married', done: false }];
    killParents(s);
    checkGoals(s);
    expect(ids(s)).toEqual(['care_parent', 'married']);
  });
});

describe('#36 one money symbol', () => {
  it('starts short, long and budget amounts with the same symbol in every country', () => {
    for (const { id } of COUNTRIES) {
      const sym = currencySymbol(id);
      for (const n of [5, 4_000, 90_000, 3e6, 4e9])
        for (const text of [fmtMoney(n, id, 'tr'), fmtMoneyShort(n, id, 'tr'), fmtShort(n, id, 'tr'), fmtShort(n, id, 'tr', true), fmtBudget(n, id, 'tr'), fmtShort(n, id, 'en')])
          expect(text.replace(/[\d\s.,].*$/u, ''), `${id} ${text}`).toBe(sym);
    }
    expect(fmtShort(139_000 / 18, 'mx', 'tr')).toBe('MX$139 bin');
    expect(glueMoney('sonuç −MX$139 bin')).toBe('sonuç −\u2060MX$139\u00a0bin');
  });
});

describe('#51 challenge points', () => {
  it('names the 300 points after the money they are for', () => {
    const src = readFileSync('src/ui/screens/Summary.tsx', 'utf8');
    expect(src).toContain("x.climb ? T('over the wealth threshold {n}'");
    setUiLang('tr');
    expect(T('over the wealth threshold {n}', { n: 300 })).toBe('servet eşiğini aşma 300 puan');
  });
});
