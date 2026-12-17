/**
 * Economy V2.1, the re-check of the fixed screens on 0fe3aab (real UI, oynanis-tekrar) found three small things:
 *  1 a "+" sign at the end of a line and its amount on the next ("olağan yıl +" / "₺248.800"): glueMoney now keeps "+" on
 *    its amount like "−";
 *  2 after a personal bankruptcy the shop fork offered bank-financed options and shut them with "Not enough money": no
 *    bank lends during the ban, so the price comes from savings and the shut option says the ban is the reason;
 *  3 the flu-shot event, which reaches anyone (miners, the retired, the jobless), said "the whole office".
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { choose, doActivity, newGame } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { getCountry } from '../src/engine/world';
import { econOf } from '../src/engine/econ-status';
import { forkCost, ownerFork } from '../src/content/base/shop-owner';
import { glueMoney } from '../src/ui/money';
import { TR } from '../src/i18n/ui';
import { houseState } from '../src/engine/home';
import type { GameState, Lang } from '../src/engine/types';

const COL = getCountry('tr').costOfLiving;
const profile = (language: Lang) => ({ entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language } });
function baker(seed = 11, money = 50_000, lang: Lang = 'tr'): GameState {
  const s = newGame({ firstName: 'Ali', lastName: 'Kaya', gender: 'male', countryId: 'tr', city: 'Mersin', seed }, profile(lang));
  s.player.birthYear = s.year - 38;
  s.player.school = null;
  s.player.education = 'primary';
  s.player.stats = { ...s.player.stats, health: 95, smarts: 60, happiness: 70 };
  s.player.home = { name: 'Flat', value: 0, owned: false, furniture: [] };
  houseState(s.player).tier = 'flat';
  s.pending = null;
  makeCtx(s).h.setJob('baker');
  s.player.jobLevel = 3;
  s.player.jobYears = 8;
  (s.player.ext as Record<string, unknown>).levelYear = s.year - 4;
  s.player.money = money;
  return s;
}

describe('fix3 item 1: "+" stays on its amount', () => {
  it('joins "+" and "₺248.800" like "−"', () => {
    expect(glueMoney('olağan yıl +₺248.800')).toContain('+\u2060₺248.800');
    expect(glueMoney('sana −₺900.240')).toContain('−\u2060₺900.240');
    // a plus that is not a sign of money is left alone
    expect(glueMoney('3 + 4')).toBe('3 + 4');
  });
});

describe('fix3 item 2: the shop fork during a credit ban', () => {
  it('no bank loan in the price while the ban lasts; the shut option names the ban', () => {
    const s = baker(31, 0.2 * COL);
    const c = makeCtx(s);
    const f = ownerFork(c)!;
    expect(f).toBeDefined();
    const free = forkCost(c, f.own, f.job.id, 'open');
    expect(free.loan).toBeGreaterThan(0);
    econOf(s.player).creditUntil = s.year + 3;
    const banned = forkCost(makeCtx(s), f.own, f.job.id, 'open');
    expect(banned.loan).toBe(0);
    expect(banned.down).toBe(banned.total);
    expect(banned.ok).toBe(s.player.money >= banned.total);
    doActivity(s, 'career_own_shop');
    expect(s.pending?.eventId).toBe('base.shop_choice');
    const open = s.pending!.choices.find((x) => x.id === 'open')!;
    expect(open.disabled).toBe(true);
    expect(open.badge).toBe('No bank loans yet');
    expect(TR['No bank loans yet']).toBe('Kredi yasağı sürüyor');
  });
  it('without a ban a short purse still reads "Not enough money"; after the ban the loan is back', () => {
    const s = baker(32, 0);
    s.player.money = -COL;
    doActivity(s, 'career_own_shop');
    const open = s.pending!.choices.find((x) => x.id === 'open')!;
    expect(open.disabled).toBe(true);
    expect(open.badge).toBe('Not enough money');
    const r = baker(33, 3 * COL);
    econOf(r.player).creditUntil = r.year;
    const f = ownerFork(makeCtx(r))!;
    expect(forkCost(makeCtx(r), f.own, f.job.id, 'open').loan).toBeGreaterThan(0);
    doActivity(r, 'career_own_shop');
    choose(r, 'open');
    expect(r.pending?.eventId).not.toBe('base.shop_choice');
  });
});

describe('fix3 item 3: the flu shot does not assume an office', () => {
  it('no "office" in its outcomes, TR or EN', () => {
    const src = readFileSync('src/content/base/events-w-body.ts', 'utf8');
    const block = src.slice(src.indexOf("ev('flu_shot'"), src.indexOf("ev('fitness_tracker'"));
    expect(block.length).toBeGreaterThan(200);
    expect(block).not.toMatch(/office|ofis/i);
  });
});
