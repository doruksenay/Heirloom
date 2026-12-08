import { describe, expect, it } from 'vitest';
import { choose, doActivity, newGame } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { basePack } from '../src/content/base';
import { loveNightActivities, loveNightEvents } from '../src/content/base/love-nightlife';
import type { Ctx } from '../src/content/types';
import type { GameState, Lang, Profile } from '../src/engine/types';

const profile = (language: Lang): Profile => ({ entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language } });
const txt = (c: Ctx, v: unknown) => (typeof v === 'function' ? (v as (c: Ctx) => string)(c) : String(v ?? ''));

function adult(lang: Lang, partner: boolean, seed = 4): GameState {
  // the same country in both languages, so money compares
  const s = newGame({ firstName: 'Ada', lastName: 'Stone', gender: 'female', countryId: 'uk', city: 'Leeds', seed }, profile(lang));
  s.year = s.player.birthYear + 30;
  s.player.money = 1_000_000;
  const c = makeCtx(s);
  c.h.addRelation(c.h.newPerson({ age: 31, gender: 'female' }), 'friend', 60);
  if (partner) c.h.addRelation(c.h.newPerson({ age: 32, gender: 'male' }), 'partner', 40);
  s.pending = null;
  return s;
}

describe('love and nightlife (content batch 6)', () => {
  it('adds seven Love actions, five nights out and four events', () => {
    expect(loveNightActivities.filter((a) => a.group === 'Love').length).toBe(7);
    expect(loveNightActivities.filter((a) => a.group === 'Mind & Body').length).toBe(5);
    const acts = basePack.activities!.map((a) => a.id);
    for (const a of loveNightActivities) expect(acts).toContain(a.id);
    const evs = basePack.events.map((e) => e.id);
    for (const e of loveNightEvents) expect(evs).toContain(e.id);
  });

  it('every action runs in both languages with the same outcome, single or in love', () => {
    for (const partner of [false, true]) {
      for (const a of loveNightActivities) {
        const out: Record<Lang, string[]> = { en: [], tr: [] };
        for (const lang of ['en', 'tr'] as Lang[]) {
          const s = adult(lang, partner);
          const c = makeCtx(s);
          if (a.available && !a.available(c)) continue;
          doActivity(s, a.id);
          const pend = s.pending as GameState['pending'];
          if (pend) {
            out[lang].push(pend.title, pend.body, ...pend.choices.map((x) => x.label));
            choose(s, pend.choices.find((x) => !x.disabled)!.id);
          }
          out[lang].push(s.player.log[s.player.log.length - 1]?.text ?? '');
          out[lang].push(String(s.player.money), String(s.player.relations.length));
          for (const line of out[lang]) expect(line, `${a.id} ${lang}`).not.toMatch(/undefined|NaN|\{|\}/);
        }
        // the same money and the same people in both languages (rolls do not depend on the language)
        expect(out.tr.slice(-2), a.id).toEqual(out.en.slice(-2));
      }
    }
  });

  it('who can do what: the app is for single people, date night and counselling for couples', () => {
    const single = makeCtx(adult('en', false));
    const couple = makeCtx(adult('en', true));
    const act = (id: string) => loveNightActivities.find((a) => a.id === id)!;
    expect(act('lv_app').available!(single)).toBe(true);
    expect(act('lv_app').available!(couple)).toBe(false);
    expect(act('lv_date_night').available!(single)).toBe(false);
    expect(act('lv_date_night').available!(couple)).toBe(true);
    expect(act('lv_counselling').available!(couple)).toBe(true); // closeness 40
  });

  it('a dating app can start a relationship, and every event has a free way out', () => {
    let together = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const s = adult('en', false, seed);
      s.player.stats.looks = 80;
      doActivity(s, 'lv_app');
      choose(s, 'p0');
      if (s.player.relations.some((r) => r.kind === 'partner')) together++;
    }
    expect(together).toBeGreaterThan(5);
    for (const e of loveNightEvents) {
      const s = adult('en', true);
      s.player.money = 0;
      const c = makeCtx(s);
      e.setup?.(c);
      expect(e.choices!.some((ch) => !ch.requires || ch.requires(c)), e.id).toBe(true);
      expect(txt(c, e.title).length).toBeGreaterThan(3);
    }
  });
});
