import { describe, expect, it } from 'vitest';
import { ageUp, choose, doActivity, newGame } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { basePack } from '../src/content/base';
import { streetEchoEvents } from '../src/content/base/street-echo';
import type { Ctx } from '../src/content/types';
import type { GameState, Lang, Profile } from '../src/engine/types';

// Doruk, 2026-12-10: the free street activities felt empty. Every act is now counted, and echo events follow it.

const profile = (language: Lang): Profile => ({ entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language } });
const start = (lang: Lang, age: number, seed = 3): GameState => {
  const s = newGame({ firstName: 'Ada', lastName: 'Stone', gender: 'female', countryId: lang === 'tr' ? 'tr' : 'us', city: lang === 'tr' ? 'Bursa' : 'Denver', seed }, profile(lang));
  s.year = s.player.birthYear + age;
  return s;
};
const txt = (c: Ctx, v: unknown) => (typeof v === 'function' ? (v as (c: Ctx) => string)(c) : String(v ?? ''));
const settle = (s: GameState) => {
  for (let i = 0; i < 6 && s.pending; i++) choose(s, s.pending.choices.find((x) => !x.disabled)!.id);
};

describe('street echoes', () => {
  it('are in the free game and read in both languages', () => {
    const ids = basePack.events.map((e) => e.id);
    for (const e of streetEchoEvents) {
      expect(ids).toContain(e.id);
      const outs: Record<Lang, number> = { en: 0, tr: 0 };
      for (const lang of ['en', 'tr'] as Lang[]) {
        const s = start(lang, e.minAge! + 1);
        s.player.criminalRecord = 1;
        const c = makeCtx(s);
        e.setup?.(c);
        const lines = [txt(c, e.title), txt(c, e.text)];
        for (const ch of e.choices!) {
          lines.push(txt(c, ch.label));
          const c2 = makeCtx(s);
          Object.assign(c2.vars, c.vars);
          lines.push(ch.resolve(c2));
        }
        for (const line of lines) {
          expect(line, `${e.id} ${lang}`).not.toMatch(/undefined|NaN|\{|\}|\[object/);
          expect(line.length, `${e.id} ${lang}`).toBeGreaterThan(2);
        }
        outs[lang] = lines.length;
      }
      expect(outs.en).toBe(outs.tr);
    }
  });

  it('every street activity counts as an act, caught or not, and an act after a promise breaks it', () => {
    const s = start('en', 15, 5);
    for (const id of ['shoplift', 'street_bike', 'street_fare', 'st_dine_dash', 'st_fake_id']) {
      s.pending = null;
      doActivity(s, id);
      settle(s);
    }
    expect(s.player.flags.street_acts).toBe(5);
    expect(s.player.flags.street_last).toBe(s.year);
    expect('street_broke' in s.player.flags).toBe(false);
    const t = start('en', 15, 6);
    t.player.flags.street_promise = t.year;
    doActivity(t, 'street_fare');
    settle(t);
    expect(t.player.flags.street_broke).toBe(t.year);
  });

  it('a teen who keeps stealing hears about it within a few years', () => {
    const echo = new Set(streetEchoEvents.map((e) => e.id));
    let lives = 0;
    let heard = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const s = start('en', 12, seed);
      s.player.school = 'highschool';
      lives++;
      let got = false;
      for (let y = 0; y < 4 && !got && !s.dead; y++) {
        settle(s);
        for (const id of ['shoplift', 'street_bike', 'street_fare']) {
          if (s.pending) settle(s);
          doActivity(s, id);
          settle(s);
        }
        ageUp(s);
        if (s.pending && echo.has(s.pending.eventId)) got = true;
      }
      if (got) heard++;
    }
    expect(heard / lives).toBeGreaterThanOrEqual(0.5);
  });
});
