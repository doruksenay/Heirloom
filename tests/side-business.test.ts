import { describe, expect, it } from 'vitest';
import { choose, doActivity, newGame } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { basePack } from '../src/content/base';
import { SIDE_KINDS, sideActivities, sideBiz, sideEvents, sideOnYear } from '../src/content/base/side-business';
import type { Ctx } from '../src/content/types';
import type { GameState, Lang, Profile } from '../src/engine/types';

const profile = (language: Lang): Profile => ({ entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language } });
const start = (lang: Lang, age = 30, seed = 5): GameState => {
  const s = newGame({ firstName: 'Ada', lastName: 'Stone', gender: 'female', countryId: 'us', city: 'Denver', seed }, profile(lang));
  s.year = s.player.birthYear + age;
  s.player.money = 1_000_000;
  s.player.stats.smarts = 70;
  return s;
};
const txt = (c: Ctx, v: unknown) => (typeof v === 'function' ? (v as (c: Ctx) => string)(c) : String(v ?? ''));
const own = (s: GameState, kind = 'bakery', level = 1) => ((s.player.ext ??= {}).side = { kind, since: s.year - 3, level, rep: 60, last: 5000 });

describe('small business of your own (content batch 8)', () => {
  it('is in the free game', () => {
    const ids = basePack.events.map((e) => e.id);
    for (const e of sideEvents) expect(ids).toContain(e.id);
    const acts = basePack.activities!.map((a) => a.id);
    for (const a of sideActivities) expect(acts).toContain(a.id);
    expect(sideEvents.length).toBeGreaterThanOrEqual(15);
  });

  it('every event reads in both languages, rolls the same in both, and has a free way out', () => {
    for (const e of sideEvents) {
      const outs: Record<Lang, string[]> = { en: [], tr: [] };
      const money: Record<Lang, number[]> = { en: [], tr: [] };
      for (const lang of ['en', 'tr'] as Lang[]) {
        const s = start(lang);
        own(s);
        const c = makeCtx(s);
        e.setup?.(c);
        outs[lang].push(txt(c, e.title), txt(c, e.text));
        for (const ch of e.choices!) {
          if (ch.hidden?.(c)) continue;
          outs[lang].push(txt(c, ch.label));
          const s2 = structuredClone(s);
          const c2 = makeCtx(s2);
          Object.assign(c2.vars, c.vars);
          outs[lang].push(ch.resolve(c2) as string);
          money[lang].push(s2.player.money);
        }
        for (const line of outs[lang]) {
          expect(line, `${e.id} ${lang}`).not.toMatch(/undefined|NaN|\{|\}/);
          expect(line.length, `${e.id} ${lang}`).toBeGreaterThan(3);
        }
        const poor = start(lang);
        own(poor);
        poor.player.money = 0;
        expect(e.choices!.some((ch) => !ch.requires || ch.requires(makeCtx(poor))), `${e.id} free option`).toBe(true);
      }
      expect(outs.en.length).toBe(outs.tr.length);
      expect(money.en, e.id).toEqual(money.tr);
    }
  });

  it('starting one costs money, then it pays every year', () => {
    for (const kind of SIDE_KINDS) {
      const s = start('en', 30, 11);
      s.player.money = 5000;
      s.pending = null;
      doActivity(s, 'sb_start');
      expect((s.pending as GameState['pending'])?.eventId).toBe('base.sb_start');
      choose(s, kind);
      expect(s.player.money).toBeLessThan(5000);
      const b = sideBiz(s.player)!;
      expect(b.kind).toBe(kind);
      const before = s.player.money;
      for (let i = 0; i < 5; i++) sideOnYear(makeCtx(s));
      expect(s.player.money).toBeGreaterThan(before);
      expect(b.last).toBeGreaterThan(0);
    }
  });

  it('a bigger, better-known business earns more', () => {
    const run = (level: number, rep: number) => {
      const s = start('en', 30, 2);
      own(s, 'stall', level).rep = rep;
      const m = s.player.money;
      sideOnYear(makeCtx(s));
      return s.player.money - m;
    };
    expect(run(3, 90)).toBeGreaterThan(run(0, 30) * 3);
  });

  it('the year rolls the same in both languages', () => {
    const r: number[] = [];
    for (const lang of ['en', 'tr'] as Lang[]) {
      const s = start(lang, 40, 8);
      own(s);
      for (let i = 0; i < 6; i++) sideOnYear(makeCtx(s));
      r.push(s.player.money);
    }
    expect(r[0]).toBe(r[1]);
  });

  it('can be sold for money or closed', () => {
    const s = start('en');
    own(s, 'repair', 2);
    s.pending = null;
    doActivity(s, 'sb_close');
    expect((s.pending as GameState['pending'])?.eventId).toBe('base.sb_close');
    const m = s.player.money;
    choose(s, 'sell');
    expect(sideBiz(s.player)).toBeUndefined();
    expect(s.player.money).toBeGreaterThan(m);

    const s2 = start('tr');
    own(s2);
    s2.pending = null;
    doActivity(s2, 'sb_close');
    choose(s2, 'close');
    expect(sideBiz(s2.player)).toBeUndefined();
  });

  it('a child can run a lemonade stand', () => {
    const s = start('en', 9);
    s.player.money = 0;
    s.pending = null;
    doActivity(s, 'sb_lemonade');
    expect(s.player.money).toBeGreaterThan(0);
  });
});
