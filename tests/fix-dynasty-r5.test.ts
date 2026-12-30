// Playtest round 5, package 3 (dynasty and family): the mantel clock on cards whose effects are already on the books,
// the two mortgage amounts at a hand-over, a claim that dies with the borrower, lines that came back word for word, and
// a hand-over text about a home nobody owns.
import { describe, expect, it } from 'vitest';
import { ageUp, canRewind, choose, continueAsChild, doActivity, estateSettlement, newGame, openEvent, passTorch, rewind } from '../src/engine/game';
import { mortgagePayoff } from '../src/engine/economy';
import { fmtMoney, makeCtx } from '../src/engine/context';
import { familyLoanClaims } from '../src/content/base/family-loan';
import { lendForShop, siblingRepayment } from '../src/content/base/sibling-business';
import { breakdownRows, mortgageNote } from '../src/ui/EstateBreakdown';
import { PACKS, findEvent } from '../src/content/registry';
import { torchWords } from '../src/ui/screens/Family';
import { setUiLang } from '../src/i18n/ui';
import type { GameState, Profile } from '../src/engine/types';

const profile = (language: 'en' | 'tr' = 'tr'): Profile => ({ entitlements: [], settings: { themeId: 'evening', adultContent: false, sound: true, language } });
const start = (age: number, language: 'en' | 'tr' = 'tr', seed = 7): GameState => {
  const s = newGame({ firstName: 'Ada', lastName: 'Kaya', gender: 'female', countryId: 'tr', city: 'İzmir', seed }, profile(language));
  s.lang = language;
  for (const q of Object.values(s.people)) q.birthYear -= age;
  s.player.birthYear -= age;
  s.pending = null;
  return s;
};

/**
 * Every scheduled card the clock may wind away: nothing the card tells has reached the books when it opens (an offer, a
 * question, an errand). Anything else needs `noRewind: true`: a death, a wedding, a diagnosis or a loss that is already
 * booked would stay booked while the log says it never happened. A new scheduled card must be put on one side.
 */
const REWINDABLE = new Set<string>([
  'base.sibling_business', 'base.hh_ask', 'base.pt_offer', 'base.pt_terms', 'base.elder_memoir_done', 'base.job_board', 'base.pet_adopt',
  'base.home_listings', 'base.home_confirm', 'base.home_sell', 'base.retirement', 'base.job_search', 'base.date_match', 'base.proposal',
  'base.baby_name', 'base.nudge_date', 'base.nudge_together', 'base.nudge_kids', 'base.no_heir', 'base.debt_cut', 'base.debt_letter',
  'base.debt_family', 'base.debt_sell', 'base.debt_home', 'base.debt_bankrupt', 'base.mortgage_break', 'base.lavish_cut', 'base.family_name',
  'base.adopt', 'base.ys_act_teacher', 'base.ys_act_classmate', 'base.ys_act_bully', 'base.ys_act_club_a', 'base.ys_act_club_b', 'base.sl_popular',
  'base.sl_crowd', 'base.sl_tryout', 'base.ad_trip', 'base.lz_holiday', 'base.lz_hobby', 'base.lz_shop', 'base.lz_sell', 'base.hlf_antique',
  'base.sb_start', 'base.sb_close', 'base.street_graffiti', 'base.street_fight', 'base.fame_band_name', 'base.car_shop', 'base.car_scrap', 'lg.sue',
  'lg.verdict', 'lg.defence', 'base.fx_after', 'base.fx_pick', 'base.fx_family_story', 'base.job_fx_turn_pro', 'base.job_fx_worlds', 'base.car_pay',
  'base.car_sell_offer', 'base.ab_choose', 'base.ab_go_home', 'base.job_engineer_privacy_review', 'base.sw_interview', 'base.sw_offer',
  'base.sw_project', 'base.sw_found', 'base.sw_startup', 'base.sw_family_story', 'lv.app', 'lv.blind', 'lv.date_night', 'lv.gift',
  'base.gx_archive_find', 'base.home_renovate', 'base.shop_choice', 'base.sb_manage', 'base.sb_old_shop', 'fame.choose_path', 'fame.band_name',
  'fame.award', 'fame.tour', 'fame.lifetime_award', 'boss.found', 'boss.investors', 'boss.sell', 'boss.successor', 'campus.internship',
  'campus.abroad', 'campus.join_club', 'campus.career_fair', 'campus.honorary', 'campus.after_grad', 'tr.sunnet', 'tr.lgs', 'tr.yks', 'tr.askerlik', 'tr.muhtar_announce',
  'tr.muhtar_campaign', 'tr.muhtar_election', 'crime.burglary', 'crime.knockoffs', 'crime.car_theft', 'crime.heist_plan', 'crime.heist_night', 'crime.embezzle',
  'crime.memoir', 'crime.gang_front', 'crime.gang_delivery', 'crime.gang_lookout', 'crime.gang_job', 'crime.crew_leave', 'hl.wakeup', 'hl.treat', 'hl.diet',
]);

describe('#4: the mantel clock is not offered on what has already happened', () => {
  const withClock = (s: GameState) => {
    s.dynasty.heirlooms = [{ ...s.dynasty.heirlooms[0], defId: 'clock', name: 'Masa saati' }];
    s.player.rewinds = 0;
    return s;
  };

  it('a parent’s death: no clock on the grief card, and the undo is not spent', () => {
    const s = withClock(start(40));
    const mother = s.people[s.player.relations.find((r) => r.kind === 'mother')!.personId];
    mother.birthYear = s.year - 130;
    mother.stats.health = 1;
    for (let y = 0; y < 30 && mother.deathYear === undefined; y++) {
      s.pending = null;
      s.player.stats.health = 90;
      ageUp(s);
    }
    expect(mother.deathYear).toBeDefined();
    expect(s.pending?.eventId).toBe('base.grief_parent_adult');
    expect(canRewind(s)).toBe(false);
    const log = s.player.log.length;
    rewind(s);
    expect(s.pending?.eventId).toBe('base.grief_parent_adult');
    expect(s.player.rewinds).toBe(0);
    expect(s.player.log.length).toBe(log);
  });

  it('an ordinary decision still has the clock', () => {
    const s = withClock(start(30));
    openEvent(s, findEvent('base.home_sell')!.def);
    expect(canRewind(s)).toBe(true);
  });

  it('every scheduled card is either safe to wind away or says noRewind', () => {
    const cards = PACKS.flatMap((p) => p.events ?? []).filter((e) => e.scheduled && e.choices?.length);
    expect(cards.filter((e) => !e.noRewind && !REWINDABLE.has(e.id)).map((e) => e.id)).toEqual([]);
    expect(cards.filter((e) => e.noRewind && REWINDABLE.has(e.id)).map((e) => e.id)).toEqual([]);
    expect([...REWINDABLE].filter((id) => !findEvent(id))).toEqual([]);
  });

  it('the cards outside the schedule that report a loss or a diagnosis have no clock either', () => {
    for (const id of ['base.grief_parent', 'base.elder_old_friend', 'hl.diagnosis', 'boss.crisis']) expect(findEvent(id)!.def.noRewind, id).toBe(true);
  });
});

describe('#9: the mortgage at a hand-over is the same two amounts everywhere', () => {
  for (const lang of ['tr', 'en'] as const)
    it(`preview, heir card and heir log (${lang})`, () => {
      const s = newGame({ firstName: 'Ada', lastName: 'Kaya', gender: 'female', countryId: 'tr', city: 'İzmir', seed: 7, scenario: 'family_loan' }, profile(lang));
      choose(s, 'lend');
      s.player.birthYear -= 3; // 66: the torch can be passed
      const loan = { ...s.player.home.loan! };
      const fmt = (n: number) => fmtMoney(n, 'tr', lang);
      const [today, all] = [fmt(mortgagePayoff(loan)), fmt(loan.balance)];
      expect(today).not.toBe(all);
      const words = lang === 'tr' ? `bugün kapatma ${today}, taksitlerle toplam ${all}` : `${today} to clear today, ${all} in yearly payments`;
      const heir = s.player.relations.find((r) => r.kind === 'child')!.personId;
      const st = estateSettlement(s, heir)!;
      expect(breakdownRows(st, mortgageNote(st, loan, 'tr', lang)).find((r) => r.key === 'debtMortgage')!.label).toContain(words);
      passTorch(s, heir);
      continueAsChild(s, heir);
      expect(s.pending!.eventId).toBe('base.fl_heir');
      expect(s.pending!.body).toContain(words);
      expect(s.player.log.some((l) => l.text.includes(words))).toBe(true);
      const own = s.player.inheritance!;
      expect(mortgageNote(own, s.player.home.loan, 'tr', lang)).toBe(words);
    });
});

describe('#10: a claim that dies with the borrower says so', () => {
  for (const lang of ['tr', 'en'] as const)
    for (const kind of ['sibling', 'aunt'] as const)
      it(`one closing line with the amount, and no money moves (${kind}, ${lang})`, () => {
        const s = start(45, lang);
        const c = makeCtx(s);
        const q = c.h.newPerson({ age: 100, gender: 'female', lastName: 'Kaya' });
        q.firstName = 'Ada';
        c.h.addRelation(q, kind, 60);
        s.player.money = 1_000_000;
        lendForShop(c, q, 5_625);
        q.siblingBusiness!.disposition = 'evasive'; // never pays, so the amount stands
        q.stats.health = 1;
        for (let y = 0; y < 30 && q.deathYear === undefined; y++) {
          s.pending = null;
          s.player.stats.health = 90;
          ageUp(s);
        }
        expect(q.deathYear).toBeDefined();
        const lines = () => s.player.log.filter((l) => l.text.includes(lang === 'tr' ? 'Borç ölümüyle kapandı' : 'The debt closed with the death'));
        expect(lines()).toHaveLength(1);
        expect(lines()[0].text).toContain(fmtMoney(5_625, 'tr', lang));
        expect(familyLoanClaims(s)).toBe(0);
        expect(s.player.cashLedger?.find((x) => x.year === s.year)?.credits.familyLoanIn ?? 0).toBe(0);
        const before = lines().length;
        s.pending = null;
        ageUp(s);
        expect(lines()).toHaveLength(before);
      });
});

describe('#11: what comes back every few years is not said in the same words', () => {
  /** Neighbours in the list differ, and `n` different texts were seen. */
  const turnsOver = (seen: string[], n: number) => {
    for (let i = 1; i < seen.length; i++) expect(seen[i], seen.join('\n')).not.toBe(seen[i - 1]);
    expect(new Set(seen).size, seen.join('\n')).toBeGreaterThanOrEqual(n);
  };
  /** Runs `act` and checks that it drew nothing from the game's RNG. */
  const still = (s: GameState, act: () => void) => {
    const rng = s.rng;
    act();
    expect(s.rng).toBe(rng);
  };

  for (const lang of ['tr', 'en'] as const) {
    it(`the unpaid shop loan: card, answer and the memory of the last talk (${lang})`, () => {
      const s = start(40, lang);
      const c = makeCtx(s);
      const q = c.h.newPerson({ age: 38, gender: 'female', lastName: 'Kaya' });
      q.firstName = 'Ada';
      c.h.addRelation(q, 'sibling', 40);
      s.player.money = 1_000_000;
      lendForShop(c, q, 6_000);
      const b = q.siblingBusiness!;
      Object.assign(b, { disposition: 'evasive', state: 'failed', cash: 0, lastOutcome: 'short' });
      const [bodies, titles, answers]: string[][] = [[], [], []];
      const pick = ['confront', 'confront', 'wait', 'wait', 'confront'];
      for (let i = 0; i < pick.length; i++) {
        s.year = b.reviewAfter;
        still(s, () => {
          expect(openEvent(s, siblingRepayment)).toBe(true);
          bodies.push(s.pending!.body);
          titles.push(s.pending!.title);
          choose(s, pick[i]);
        });
        const last = s.player.log[s.player.log.length - 1].text;
        answers.push(last);
        expect(bodies[i]).toContain(fmtMoney(6_000, 'tr', lang));
      }
      turnsOver(bodies, 5);
      turnsOver(titles, 4);
      turnsOver(answers, 5);
      // the fourth card remembers the time given at the third
      expect(bodies[3]).toMatch(lang === 'tr' ? /üç yıl|anlaşmıştınız/ : /three years|agreed/);
    });

    it(`the wake-up call (${lang})`, () => {
      const s = start(50, lang);
      const [bodies, titles]: string[][] = [[], []];
      for (let i = 0; i < 4; i++) {
        still(s, () => {
          openEvent(s, findEvent('hl.wakeup')!.def);
          bodies.push(s.pending!.body);
          titles.push(s.pending!.title);
          choose(s, 'ignore');
        });
      }
      turnsOver(bodies, 4);
      turnsOver(titles, 4);
    });

    it(`a household asking for help for the same reason (${lang})`, () => {
      const s = start(40, lang);
      for (let i = 0; i < 6 && !s.households?.list.some((h) => h.kind === 'neighbour'); i++) {
        s.pending = null;
        ageUp(s);
      }
      s.pending = null;
      const hh = s.households!.list.find((h) => !h.archived && !h.far)!;
      expect(hh).toBeTruthy();
      const seen: string[] = [];
      for (let i = 0; i < 4; i++) {
        hh.need = s.year;
        delete hh.askedY;
        delete s.households!.askedY;
        hh.log = [{ y: s.year, k: 'jobless' }]; // the same reason each time
        still(s, () => expect(openEvent(s, findEvent('base.hh_ask')!.def)).toBe(true));
        expect(s.pending!.vars.why).toBe('jobless');
        seen.push(s.pending!.body.split(/["“]/)[1].split(/(?<=[.!?]) (Bize|Could)/)[0]);
        s.pending = null;
      }
      turnsOver(seen, 4);
    });

    it(`the parents who cover an overdraft year after year (${lang})`, () => {
      const s = start(18, lang);
      const seen: string[] = [];
      for (let i = 0; i < 4; i++) {
        s.pending = null;
        s.player.money = -50;
        s.player.school = null;
        s.player.jobId = null;
        const from = s.player.log.length;
        ageUp(s);
        const line = s.player.log.slice(from).find((l) => /overdraft|short and paid|you owed the bank|eksi bakiye|açığını|bankaya olan/.test(l.text));
        if (line) seen.push(line.text.replace(/[₺\d.,]+/g, '#'));
      }
      expect(seen.length).toBeGreaterThanOrEqual(3);
      turnsOver(seen, 3);
    });

    it(`an injured fight camp (${lang})`, () => {
      const seen: string[] = [];
      const s = start(25, lang);
      s.player.jobId = 'boxer';
      for (let i = 0; i < 60 && seen.length < 4; i++) {
        s.year++;
        s.player.birthYear++;
        s.player.actionsThisYear = {};
        s.player.stats.health = 90;
        s.pending = null;
        const from = s.player.log.length;
        doActivity(s, 'fx_camp');
        const line = s.player.log[from]?.text ?? '';
        if (/sakat|hurt|ice packs/.test(line)) seen.push(line);
      }
      expect(seen.length).toBe(4);
      turnsOver(seen, 4);
    });
  }
});

describe('#16: the hand-over names a home only when there is one to hand over', () => {
  it.each([
    ['tr', /\bEv,|\bev\b/i],
    ['en', /\bhome\b/i],
  ] as const)('owned and rented (%s)', (lang, home) => {
    const s = newGame({ firstName: 'Ada', lastName: 'Kaya', gender: 'female', countryId: 'tr', city: 'İzmir', seed: 7, scenario: 'family_loan' }, profile(lang));
    s.pending = null;
    s.player.birthYear -= 3;
    const heir = s.people[s.player.relations.find((r) => r.kind === 'child')!.personId];
    setUiLang(lang);
    try {
      expect(torchWords(s, heir)).toMatch(home);
      s.player.home = { name: "Your parents' home", value: 0, owned: false, furniture: [] };
      expect(torchWords(s, heir)).not.toMatch(home);
      expect(torchWords(s, heir)).toMatch(lang === 'tr' ? /Yadigârlar ve birikiminin yarısı/ : /gets the heirlooms and half/);
    } finally {
      setUiLang('en');
    }
  });
});

describe('#23: a diagnosis that passed before it had a name', () => {
  it.each(['tr', 'en'] as const)('the body does not repeat the title (%s)', (lang) => {
    const s = start(40, lang);
    openEvent(s, findEvent('hl.diagnosis')!.def);
    const { title, body } = s.pending!;
    expect(title).toBe(lang === 'tr' ? 'Tahliller geldi.' : 'The tests came back.');
    expect(body).not.toContain(title);
    expect(body.length).toBeGreaterThan(10);
  });
});
