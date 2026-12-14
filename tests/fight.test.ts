import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { ageUp, choose, doActivity, newGame, openEvent } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { basePack } from '../src/content/base';
import { findEvent } from '../src/content/registry';
import { BASE_JOBS } from '../src/engine/careers';
import { carryFamilyStory } from '../src/engine/dynasty';
import { fightActivities, fightEvents, fightPanel, fightSchedule } from '../src/content/base/fight';
import { fightOf, peekFight, FIGHT_JOB, CHAMP, RANKED } from '../src/content/base/fight-state';
import type { Ctx } from '../src/content/types';
import type { GameState, Lang, Profile } from '../src/engine/types';

const profile = (language: Lang): Profile => ({ entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language } });
const start = (lang: Lang = 'en', age = 20, seed = 7): GameState => {
  const s = newGame({ firstName: 'Deniz', lastName: 'Kaya', gender: 'male', countryId: 'tr', city: 'Mersin', seed }, profile(lang));
  s.year = s.player.birthYear + age;
  s.player.school = null;
  s.player.jobId = null;
  s.player.stats.health = 90;
  return s;
};
const txt = (c: Ctx, v: unknown) => (typeof v === 'function' ? (v as (c: Ctx) => string)(c) : String(v ?? ''));
/** A fighter on a rung, with skill and a fight due this year. */
const fighter = (lang: Lang = 'en', level = 1, seed = 7): GameState => {
  const s = start(lang, 26, seed);
  const c = makeCtx(s);
  c.h.setJob('boxer');
  s.player.jobLevel = level;
  const f = fightOf(s.player);
  f.disc = 'boxing';
  f.skill = 70;
  f.talent = 90;
  f.next = s.year;
  if (level === RANKED) f.rank = 2;
  return s;
};
/** Plays the open fight, always following the corner. */
const fightIt = (s: GameState) => {
  let guard = 0;
  while (s.pending && guard++ < 10) {
    const tip = peekFight(s.player)?.bout?.tip;
    const open = s.pending.choices.filter((x) => !x.disabled);
    const pick = s.pending.eventId === 'base.job_fx_card' ? open.find((x) => x.id === 'fight')! : open.find((x) => x.id === tip) ?? open[0];
    choose(s, pick.id);
  }
};

describe('combat sports career (free base pack)', () => {
  it('is in the free game: three disciplines, a trainer ladder, events and activities', () => {
    for (const id of [...Object.values(FIGHT_JOB), 'fight_coach']) {
      const j = BASE_JOBS.find((x) => x.id === id)!;
      expect(j, id).toBeDefined();
      expect(j.eventOnly).toBe(true);
      expect(j.titlesTr!.length).toBe(j.titles.length);
    }
    const ids = basePack.events.map((e) => e.id);
    for (const e of fightEvents) expect(ids).toContain(e.id);
    const acts = basePack.activities!.map((a) => a.id);
    for (const a of fightActivities) expect(acts).toContain(a.id);
    expect(new Set(fightEvents.map((e) => e.id)).size).toBe(fightEvents.length);
    // no real organisation in the text
    const all = readFileSync('src/content/base/fight.ts', 'utf8') + readFileSync('src/content/base/fight-state.ts', 'utf8');
    expect(all).not.toMatch(/\bUFC\b|\bWBC\b|\bWBA\b|\bIBF\b|\bWBO\b|Bellator|K-1|Glory\b|Olympic/i);
  });

  it('the first gym visit asks for a discipline; a talent shows the way to the amateur circuit', () => {
    const s = start('en', 14);
    s.player.stats.health = 90;
    doActivity(s, 'fx_gym');
    expect(s.pending?.eventId).toBe('base.fx_pick');
    choose(s, 'kickboxing');
    const f = peekFight(s.player)!;
    expect(f.disc).toBe('kickboxing');
    expect(f.talent).toBeGreaterThanOrEqual(62);
    // a few years later, at 17 with real skill, the gym opens the invitation
    s.year = s.player.birthYear + 17;
    f.skill = 40;
    f.talent = 90;
    s.player.actionsThisYear = {};
    doActivity(s, 'fx_gym');
    expect(s.pending?.eventId).toBe('base.fx_go_am');
    choose(s, 'go');
    expect(s.player.jobId).toBe('kickboxer');
    expect(s.player.jobLevel).toBe(0);
    expect(s.player.flags.fight_fam).toBeDefined();
    expect(s.player.flags.fight_fam_kickboxing).toBeDefined();
  });

  it('schedules the main fight when it is due, plays three rounds and records the result', () => {
    const s = fighter();
    const c = makeCtx(s);
    expect(fightSchedule(c, null)).toBe('base.job_fx_card');
    expect(fightSchedule(c, 'base.retirement')).toBe('base.retirement'); // never takes another moment's slot
    openEvent(s, findEvent('base.job_fx_card')!.def);
    expect(s.pending?.choices.map((x) => x.id)).toContain('fight');
    const before = s.player.money;
    fightIt(s);
    const f = peekFight(s.player)!;
    expect(f.bout).toBeUndefined();
    expect(f.w + f.l + f.d).toBe(1);
    expect(s.player.money).toBeGreaterThan(before); // a purse even in defeat
    expect(f.next).toBeGreaterThan(s.year);
  });

  it('rounds read the opponent and the corner in both languages, with the same rolls', () => {
    const lines: Record<Lang, string[]> = { en: [], tr: [] };
    const recs: Record<Lang, string> = { en: '', tr: '' };
    for (const lang of ['en', 'tr'] as Lang[]) {
      const s = fighter(lang, 1, 11);
      openEvent(s, findEvent('base.job_fx_card')!.def);
      lines[lang].push(s.pending!.title, s.pending!.body);
      choose(s, 'fight');
      if (s.pending) lines[lang].push(s.pending.title, s.pending.body, ...s.pending.choices.map((x) => x.label));
      fightIt(s);
      recs[lang] = JSON.stringify(peekFight(s.player));
      lines[lang].push(...s.player.log.slice(-2).map((e) => e.text));
    }
    expect(recs.tr).toBe(recs.en);
    for (const l of lines.tr) expect(l, l).not.toMatch(/\b(the|you|and|your)\b/);
    expect(lines.tr.join(' ')).toMatch(/Raunt|raunt|Maç|maç/);
  });

  it('a title win makes a champion and puts the belt in the family heirlooms once', () => {
    let won = false;
    for (let seed = 1; seed < 40 && !won; seed++) {
      const s = fighter('en', RANKED, seed);
      fightOf(s.player).skill = 99;
      fightOf(s.player).talent = 99;
      openEvent(s, findEvent('base.job_fx_card')!.def);
      expect(s.pending!.title).toMatch(/Title shot/);
      fightIt(s);
      if (s.player.jobLevel === CHAMP) {
        won = true;
        const belts = s.dynasty.heirlooms.filter((h) => /belt/.test(h.name));
        expect(belts.length).toBe(1);
        expect(belts[0].defId).toBe('trophy');
        expect(s.player.flags.fx_champ).toBeDefined();
        expect(fightPanel(s)?.rows.some((r) => /defences/.test(r.label))).toBe(true);
      }
    }
    expect(won).toBe(true);
  });

  it('hard work and the yearly roll never promote a fighter: rungs come from fights', () => {
    const s = fighter('en', 1);
    const c = makeCtx(s);
    expect(c.h.promote()).toBe(false);
    expect(s.player.jobLevel).toBe(1);
  });

  it('the family remembers: fight_fam flags go to the heir, who can find the old gloves', () => {
    const s = fighter('en', CHAMP);
    const c = makeCtx(s);
    c.h.flag('fight_fam');
    c.h.flag('fight_fam_boxing');
    c.h.flag('fight_fam_champ');
    const heir = start('en', 10, 3).player;
    carryFamilyStory(s.player, heir, [], 10, s.year);
    expect(heir.flags.fight_fam).toBeDefined();
    expect(heir.flags.fight_fam_champ).toBeDefined();
    const s2 = start('en', 11, 3);
    s2.player.flags = { ...heir.flags };
    s2.player.flags.fight_fam = s2.year - 20;
    s2.player.school = 'primary';
    const g = findEvent('base.fx_gloves')!.def;
    expect(g.when!(makeCtx(s2))).toBe(true);
    openEvent(s2, g);
    choose(s2, 'train');
    expect(peekFight(s2.player)!.disc).toBe('boxing');
  });

  it('retirement opens life after the gloves: trainer or a gym of your own', () => {
    const s = fighter('en', CHAMP);
    s.player.money = 10_000_000;
    s.player.flags.fx_champ = s.year - 2;
    doActivity(s, 'fx_retire');
    expect(s.player.jobId).toBeNull();
    expect(peekFight(s.player)!.retired).toBe(s.year);
    s.year++;
    const c = makeCtx(s);
    expect(fightSchedule(c, null)).toBe('base.fx_after');
    openEvent(s, findEvent('base.fx_after')!.def);
    choose(s, 'gym');
    expect(s.player.jobId).toBe('fight_coach');
    expect(makeCtx(s).h.jobTitle()).toBe('Fight Gym Owner');
  });

  it('every event and choice reads in both languages and rolls the same in both', () => {
    const states = (lang: Lang) => {
      const s = fighter(lang, RANKED, 4);
      const f = fightOf(s.player);
      f.rival = { nick: 1, sur: 2, beat: 1 };
      f.fans = 50_000;
      f.head = 7;
      f.amW = 6;
      f.national = true;
      s.player.money = 5_000_000;
      s.player.flags.fight_fam = s.year - 30;
      s.player.flags.fight_fam_champ = s.year - 30;
      s.player.flags.fight_fam_boxing = s.year - 30;
      // boxer pilot: a fighter of an earlier generation with a belt and a night to tell
      s.player.ext = { ...(s.player.ext ?? {}), fightLegacy: [{ name: 'Ali', disc: 'boxing', peak: 3, record: '20-2', titles: 1, belt: lang === 'tr' ? 'Meridyen Boks Konseyi kemeri' : 'Meridian Boxing Council belt', night: { year: s.year - 30, kind: 'title', nick: 6, sur: 9, style: 1, out: 'koW', comeback: true, score: 5 }, year: s.year - 20 }] };
      return s;
    };
    for (const e of fightEvents) {
      if (e.id === 'base.job_fx_round') continue; // played through in the tests above
      for (const ch of e.choices ?? [{ id: '_apply' } as never]) {
        const out: Record<Lang, string[]> = { en: [], tr: [] };
        const money: Record<Lang, number> = { en: 0, tr: 0 };
        for (const lang of ['en', 'tr'] as Lang[]) {
          const s = states(lang);
          const c = makeCtx(s);
          if (e.id === 'base.job_fx_card' || e.id === 'base.fx_kid_wants') continue;
          e.setup?.(c);
          out[lang].push(txt(c, e.title), txt(c, e.text));
          if (ch.id === '_apply') out[lang].push(String(e.apply?.(c) ?? ''));
          else {
            if (ch.hidden?.(c)) continue;
            out[lang].push(txt(c, ch.label), ch.resolve(c));
          }
          money[lang] = s.player.money;
        }
        expect(money.tr, `${e.id}/${ch.id}`).toBe(money.en);
        for (const l of out.tr) expect(l, `${e.id}/${ch.id}: ${l}`).not.toMatch(/\b(the|you|and|your|with)\b/);
        for (const l of out.en) expect(l, `${e.id}/${ch.id}`).not.toMatch(/undefined|NaN/);
      }
    }
    for (const a of fightActivities) {
      for (const lang of ['en', 'tr'] as Lang[]) {
        const s = a.id === 'fx_class' ? start(lang, 40) : a.id === 'fx_gym' || a.id === 'fx_tournament' ? start(lang, 15) : fighter(lang, 1);
        if (a.id === 'fx_class') makeCtx(s).h.setJob('fight_coach');
        if (a.id === 'fx_gym' || a.id === 'fx_tournament') Object.assign(fightOf(s.player), { disc: 'mma', skill: 25, talent: 80 });
        const c = makeCtx(s);
        expect(a.available!(c), `${a.id} ${lang}`).toBe(true);
        const r = a.run(c);
        const line = typeof r === 'string' ? r : r.event;
        expect(line).not.toMatch(/undefined|NaN/);
        if (lang === 'tr' && typeof r === 'string') expect(line, line).not.toMatch(/\b(the|you|and|your)\b/);
      }
    }
  });

  it('a whole fighter life stays sane: no NaN money, the career ends by 41', () => {
    for (const seed of [2, 5, 9]) {
      const s = fighter('tr', 1, seed);
      for (let y = 0; y < 30 && !s.dead; y++) {
        s.player.actionsThisYear = {};
        doActivity(s, 'fx_camp');
        fightIt(s);
        ageUp(s);
        fightIt(s);
        while (s.pending) choose(s, s.pending.choices.find((x) => !x.disabled)!.id);
      }
      expect(Number.isFinite(s.player.money)).toBe(true);
      if (!s.dead) expect(Object.values(FIGHT_JOB)).not.toContain(s.player.jobId);
    }
  });
});
