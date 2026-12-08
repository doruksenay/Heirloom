import { describe, expect, it } from 'vitest';
import { ageUp, choose, doActivity, newGame } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { basePack } from '../src/content/base';
import { CROWD_IDS, popularity, schoolLife, schoolLifeActivities, schoolLifeEvents } from '../src/content/base/school-life';
import type { Ctx } from '../src/content/types';
import type { GameState, Lang, Profile } from '../src/engine/types';

const pend = (s: GameState) => s.pending as GameState['pending'];
const profile = (language: Lang): Profile => ({ entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language } });
const start = (lang: Lang, age = 14, seed = 5, country = 'us'): GameState => {
  const s = newGame({ firstName: 'Ada', lastName: 'Stone', gender: 'female', countryId: country, city: country === 'tr' ? 'Bursa' : 'Denver', seed }, profile(lang));
  for (let i = 0; i < age; i++) {
    while (pend(s)) choose(s, pend(s)!.choices.find((x) => !x.disabled)!.id);
    ageUp(s);
  }
  while (pend(s)) choose(s, pend(s)!.choices.find((x) => !x.disabled)!.id);
  s.player.money = 100_000;
  return s;
};
const txt = (c: Ctx, v: unknown) => (typeof v === 'function' ? (v as (c: Ctx) => string)(c) : String(v ?? ''));

describe('school life (content batch 10)', () => {
  it('is in the free game', () => {
    const ids = basePack.events.map((e) => e.id);
    for (const e of schoolLifeEvents) expect(ids).toContain(e.id);
    const acts = basePack.activities!.map((a) => a.id);
    for (const a of schoolLifeActivities) expect(acts).toContain(a.id);
    expect(schoolLifeEvents.length).toBeGreaterThanOrEqual(15);
  });

  it('every event reads in both languages, rolls the same in both, and has a free way out', () => {
    for (const e of schoolLifeEvents) {
      const outs: Record<Lang, string[]> = { en: [], tr: [] };
      const states: Record<Lang, string[]> = { en: [], tr: [] };
      for (const lang of ['en', 'tr'] as Lang[]) {
        const s = start(lang);
        (s.player.ext ??= {}).schoolLife = { pop: 60, crowd: 'rebels', team: 'handball' };
        const c = makeCtx(s);
        e.setup?.(c);
        outs[lang].push(txt(c, e.title), txt(c, e.text));
        for (const ch of e.choices!) {
          if (ch.hidden?.(c)) continue;
          outs[lang].push(txt(c, ch.label));
          const s2 = structuredClone(s);
          const c2 = makeCtx(s2);
          outs[lang].push(ch.resolve(c2));
          states[lang].push(JSON.stringify([s2.player.money, s2.player.stats, s2.player.ext?.schoolLife, (s2.player.ext?.young as { grades?: number })?.grades]));
        }
        for (const line of outs[lang]) {
          expect(line, `${e.id} ${lang}`).not.toMatch(/undefined|NaN|\{|\}|\[object/);
          expect(line.length, `${e.id} ${lang}`).toBeGreaterThan(1);
        }
        const poor = start(lang);
        poor.player.money = 0;
        expect(e.choices!.some((ch) => !ch.requires || ch.requires(makeCtx(poor))), `${e.id} free option`).toBe(true);
      }
      expect(outs.en.length, e.id).toBe(outs.tr.length);
      expect(states.en, e.id).toEqual(states.tr);
    }
  });

  it('crowds, teams and popularity work through the activities', () => {
    const s = start('en', 13, 21);
    expect(s.player.school).toBeTruthy();
    s.pending = null;
    doActivity(s, 'sl_crowd');
    expect(pend(s)?.eventId).toBe('base.sl_crowd');
    choose(s, 'c0');
    s.pending = null;
    doActivity(s, 'sl_tryout');
    expect(pend(s)?.eventId).toBe('base.sl_tryout');
    choose(s, 't0');
    s.pending = null;
    doActivity(s, 'sl_popular');
    choose(s, 'help');
    const st = schoolLife(s.player)!;
    expect(st.pop).toBeGreaterThan(0);
    expect(CROWD_IDS.includes(st.crowd ?? 'brainy')).toBe(true);
  });

  it('popularity drifts back toward the middle, and the team ends with school', () => {
    const s = start('en', 14, 3);
    (s.player.ext ??= {}).schoolLife = { pop: 95, team: 'athletics' };
    while (pend(s)) choose(s, pend(s)!.choices.find((x) => !x.disabled)!.id);
    ageUp(s);
    expect(popularity(makeCtx(s))).toBeLessThan(95);
    for (let i = 0; i < 6; i++) {
      while (pend(s)) choose(s, pend(s)!.choices.find((x) => !x.disabled)!.id);
      ageUp(s);
    }
    if (!s.player.school || s.player.school === 'university') expect(schoolLife(s.player)?.team).toBeUndefined();
  });
});
