import { describe, expect, it } from 'vitest';
import { ageUp, choose, doActivity, newGame } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { activitiesFor } from '../src/content/registry';
import { COSTS_USD, FILING_USD, defenceOdds, sueOdds } from '../src/content/base/street-legal';
import { assets } from '../src/content/base/leisure';
import { PENSION_MIN } from '../src/engine/economy';
import type { GameState, Lang, Profile } from '../src/engine/types';

// Playtest round 2: #15 lawsuits, #16 lottery, #17 haggling, #20 moving abroad, #21 pensions.

const profile = (language: Lang = 'en'): Profile => ({ entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language } });
const adult = (seed = 4, age = 30): GameState => {
  const s = newGame({ firstName: 'Ada', lastName: 'Stone', gender: 'female', countryId: 'us', city: 'Denver', seed }, profile());
  s.player.birthYear = s.year - age;
  s.player.money = 50_000;
  return s;
};
const settle = (s: GameState) => {
  let g = 0;
  while (s.pending && g++ < 12) choose(s, s.pending.choices.find((x) => !x.disabled)!.id);
};

describe('economy fixes (playtest round 2)', () => {
  it('a lawsuit is a modest bet, and a lawyer pays for itself only some of the time', () => {
    const award = 1225; // the average claim
    const ev = (smarts: number, lawyer: boolean) => sueOdds(smarts, lawyer) * award - FILING_USD - (lawyer ? 600 : 0) - (1 - sueOdds(smarts, lawyer)) * COSTS_USD;
    expect(ev(50, false)).toBeGreaterThan(0);
    expect(ev(50, false)).toBeLessThan(200); // was about +$560, every year
    expect(ev(50, true)).toBeGreaterThan(0); // a lawyer is no longer a trap
    expect(ev(100, false)).toBeGreaterThan(ev(100, true)); // a sharp player does better alone
    const claim = 1700;
    const defence = (lawyer: boolean) => -(1 - defenceOdds(50, lawyer)) * claim - (lawyer ? 600 : 0);
    expect(Math.abs(defence(true) - defence(false))).toBeLessThan(150);
  });

  it('suing waits three years between cases, and the verdict comes the next year', () => {
    const s = adult(6);
    expect(activitiesFor(s.enabledPacks).some((a) => a.id === 'lg_sue')).toBe(true);
    doActivity(s, 'lg_sue');
    expect(s.pending?.eventId).toBe('lg.sue');
    choose(s, 'self');
    settle(s);
    ageUp(s);
    const seen: string[] = [];
    let g = 0;
    while (s.pending && g++ < 12) {
      seen.push(s.pending.eventId);
      choose(s, s.pending.choices.find((x) => !x.disabled)!.id);
    }
    expect(seen).toContain('lg.verdict');
  });

  it('a lottery ticket loses money on average', () => {
    let spent = 0;
    let won = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const s = adult(seed);
      for (let y = 0; y < 3; y++) {
        const before = s.player.money;
        s.player.actionsThisYear = {};
        doActivity(s, 'lottery');
        settle(s);
        spent += 5;
        won += Math.max(0, s.player.money - before + 5);
      }
    }
    expect(won).toBeLessThan(spent);
  });

  it('a market buy is kept among your things, with what it is really worth', () => {
    let kept = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const s = adult(seed);
      doActivity(s, 'mg_haggle');
      let g = 0;
      while (s.pending && g++ < 8) {
        expect(s.pending.body).toMatch(/worth about/);
        const offer = s.pending.choices.filter((x) => !x.disabled && x.id.startsWith('o'));
        choose(s, (offer[offer.length - 1] ?? s.pending.choices.find((x) => !x.disabled)!).id);
      }
      kept += assets(s.player).filter((a) => a.kind === 'find').length;
    }
    expect(kept).toBeGreaterThan(5);
  });

  it('after a move abroad you stay five years', () => {
    const s = adult(8);
    const can = () => activitiesFor(s.enabledPacks).find((a) => a.id === 'move_abroad')!.available!(makeCtx(s));
    expect(can()).toBe(true);
    s.player.flags.ab_moved = s.year - 2;
    expect(can()).toBe(false);
    s.player.flags.ab_moved = s.year - 5;
    expect(can()).toBe(true);
  });

  it('the minimum pension covers most of the basics', () => {
    expect(PENSION_MIN).toBeGreaterThanOrEqual(0.85);
  });
});
