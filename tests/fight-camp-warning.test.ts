import { describe, expect, it } from 'vitest';
import { newGame, openEvent } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { findEvent } from '../src/content/registry';
import { fightTraining } from '../src/content/base/fight-condition';
import { peekFitness } from '../src/content/base/fitness-state';
import { fightOf } from '../src/content/base/fight-state';
import type { GameState, Lang } from '../src/engine/types';

// The fight card warns a tired or injured boxer before camp (Doruk, 2026-12-14): a hard camp is ~4% for a young,
// fresh body and ~28% after one hard session this year, so the warning must not wait until the body is overtrained.

const fighter = (lang: Lang, age = 24): GameState => {
  const s = newGame(
    { firstName: 'Deniz', lastName: 'Kaya', gender: 'male', countryId: 'tr', city: 'Mersin', seed: 7 },
    { entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: false, language: lang } },
  );
  s.year = s.player.birthYear + age;
  s.player.school = null;
  s.player.stats.health = 90;
  s.player.money = 2_000_000;
  makeCtx(s).h.setJob('boxer');
  s.player.jobLevel = 1;
  const f = fightOf(s.player);
  f.disc = 'boxing';
  f.skill = 70;
  f.talent = 90;
  f.next = s.year;
  return s;
};

const cardText = (extraLoad: number, strain = false, lang: Lang = 'tr') => {
  const s = fighter(lang);
  const c = makeCtx(s);
  // the year's club training, as fightOnYear books it
  fightTraining(c, 'gym');
  fightTraining(c, 'gym');
  const fit = peekFitness(s.player)!;
  fit.load += extraLoad;
  if (strain) fit.injury = { kind: 'strain', until: s.year + 1 };
  openEvent(s, findEvent('base.job_fx_card')!.def);
  return s.pending!.body;
};

describe('the fight card warns a tired or injured boxer before camp', () => {
  it('fresh: no warning; tired, overtrained or injured: a warning that names the camp risk', () => {
    expect(cardText(0)).not.toMatch(/yorgun|sakat/);
    expect(cardText(3)).toMatch(/Bu yıl yorgunsun: kondisyon kampı sakatlanma riskini artırır\./);
    expect(cardText(6)).toMatch(/Fazla yüklendin, yorgunsun: kondisyon kampında sakatlanma riskin çok yüksek\./);
    expect(cardText(0, true)).toMatch(/Kampa sakatlıkla giriyorsun: kondisyon kampı seni yeniden sakatlayabilir\./);
    expect(cardText(3, false, 'en')).toMatch(/You are tired this year: a conditioning camp raises your injury risk\./);
  });
});
