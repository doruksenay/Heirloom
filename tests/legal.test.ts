import { describe, expect, it } from 'vitest';
import { ageUp, choose, doActivity, newGame } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { createRng } from '../src/engine/rng';
import { activitiesFor } from '../src/content/registry';
import { basePack } from '../src/content/base';
import { legalActivities, legalEvents } from '../src/content/base/street-legal';
import type { Ctx } from '../src/content/types';
import type { GameState, Lang, Profile } from '../src/engine/types';

const profile = (language: Lang): Profile => ({ entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language } });
const start = (lang: Lang, age = 40, seed = 3): GameState => {
  const s = newGame({ firstName: 'Ada', lastName: 'Stone', gender: 'female', countryId: lang === 'tr' ? 'tr' : 'us', city: lang === 'tr' ? 'Bursa' : 'Denver', seed }, profile(lang));
  s.year = s.player.birthYear + age;
  s.player.money = 1_000_000;
  return s;
};
const txt = (c: Ctx, v: unknown) => (typeof v === 'function' ? (v as (c: Ctx) => string)(c) : String(v ?? ''));

describe('law in everyday life and light crime (content batch 4)', () => {
  it('adds twenty-odd law events and six activities to the free game', () => {
    expect(legalEvents.length).toBeGreaterThanOrEqual(22);
    expect(legalActivities.length).toBe(6);
    const ids = basePack.events.map((e) => e.id);
    for (const e of legalEvents) expect(ids).toContain(e.id);
    const acts = basePack.activities!.map((a) => a.id);
    for (const a of legalActivities) expect(acts).toContain(a.id);
  });

  it('every event reads in both languages, rolls the same in both, and has a free way out', () => {
    for (const e of legalEvents) {
      const outs: Record<Lang, string[]> = { en: [], tr: [] };
      for (const lang of ['en', 'tr'] as Lang[]) {
        const s = start(lang);
        const c = makeCtx(s);
        // a pending case for the verdict events
        (s.player.ext ??= {}).legal = { suit: { k: 'deposit', usd: 900, year: s.year - 1, lawyer: false }, claim: { k: 'slip', usd: 2000, year: s.year - 1, lawyer: true } };
        e.setup?.(c);
        outs[lang].push(txt(c, e.title), txt(c, e.text));
        for (const ch of e.choices!) {
          outs[lang].push(txt(c, ch.label));
          const c2 = makeCtx(s);
          Object.assign(c2.vars, c.vars);
          outs[lang].push(ch.resolve(c2));
        }
        for (const line of outs[lang]) {
          expect(line, `${e.id} ${lang}`).not.toMatch(/undefined|NaN|\{|\}/);
          expect(line.length, `${e.id} ${lang}`).toBeGreaterThan(3);
        }
        const poor = start(lang);
        poor.player.money = 0;
        expect(e.choices!.some((ch) => !ch.requires || ch.requires(makeCtx(poor))), `${e.id} free option`).toBe(true);
      }
      expect(outs.en.length).toBe(outs.tr.length);
    }
  });

  it('a lawsuit you file is decided the next year', () => {
    const s = start('en', 35, 9);
    const pend = () => s.pending as GameState['pending'];
    s.pending = null;
    doActivity(s, 'lg_sue');
    expect(pend()?.eventId).toBe('lg.sue');
    const before = s.player.money;
    choose(s, 'self');
    expect((s.player.ext?.legal as { suit?: unknown }).suit).toBeTruthy();
    ageUp(s);
    // the verdict all but wins the year's draw (a scheduled life-stage moment can still come first)
    const trail: string[] = [pend()?.eventId ?? '-'];
    let seen = pend()?.eventId === 'lg.verdict';
    for (let i = 0; i < 3 && !seen; i++) {
      while (pend()) choose(s, pend()!.choices.find((x) => !x.disabled)!.id);
      ageUp(s);
      trail.push(pend()?.eventId ?? '-');
      seen = pend()?.eventId === 'lg.verdict';
    }
    expect(seen, trail.join(' ')).toBe(true);
    choose(s, 'hear');
    expect((s.player.ext?.legal as { suit?: unknown }).suit).toBeUndefined();
    expect(s.player.money).not.toBe(before);
  });

  it('law moments turn up in played lives', () => {
    const lg = new Set(legalEvents.map((e) => e.id));
    const fired = new Set<string>();
    let n = 0;
    for (let i = 0; i < 30; i++) {
      const lang: Lang = i % 2 ? 'tr' : 'en';
      const s = newGame({ firstName: 'Ada', lastName: 'Stone', gender: i % 2 ? 'male' : 'female', countryId: lang === 'tr' ? 'tr' : 'us', city: lang === 'tr' ? 'İzmir' : 'Denver', seed: 900 + i }, profile(lang));
      const bot = createRng(i * 17 + 1);
      const answer = () => {
        let g = 0;
        while (s.pending && g++ < 6) {
          if (lg.has(s.pending.eventId)) (n++, fired.add(s.pending.eventId));
          const opts = s.pending.choices.filter((x) => !x.disabled);
          choose(s, bot.pick(opts.length ? opts : s.pending.choices).id);
        }
      };
      for (let y = 0; y < 110 && !s.dead; y++) {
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
    expect(n / 30).toBeGreaterThan(1);
    expect(fired.size).toBeGreaterThanOrEqual(12);
  }, 120_000);
});
