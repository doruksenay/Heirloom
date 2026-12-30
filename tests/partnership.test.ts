// A shop two families own together (Doruk, 2026-12-14, roadmap item 2): from the second generation the child of an old
// family friend offers the heir a shop; both sides' capital, share, payouts and debts are kept apart; when one side
// leaves or the shop goes under, the other decides again. engine/partnership.ts, content/base/partnership.ts.
import { afterAll, describe, expect, it } from 'vitest';
import { FAMILY_SHOP_BRIDGE } from '../src/engine/family-memory';
import { cashStatements } from '../src/engine/cash-ledger';
import { checkGame } from '../src/platform/save-guard';
import { findEvent, packInKind, packNetWorth } from '../src/content/registry';
import { choose, openEvent } from '../src/engine/game';
import {
  BUYOUT_YEARS,
  LABOUR_SHARE,
  bookValue,
  buyOut,
  closeShop,
  coverCall,
  partnershipHousehold,
  partnershipWorth,
  partnershipsOnInherit,
  partnershipsOnYear,
  payCall,
  playerShare,
  type Partnership,
} from '../src/engine/partnership';
import type { GameState, Player } from '../src/engine/types';
import { playShop, reload } from '../scripts/partnership-demo';

/**
 * Seeds found with scripts/partnership-demo.ts: PROFIT trades at a profit (the heir is alive 20 years on), LOSS loses its till and
 * the heir sells. Economy V2 debt (2026-12-15): the base economy change (benefits, interest, the debt cascade) moved the
 * founders' lives, so 58 and 79 no longer reach a shop; 10 and 4 are the first seeds that do (/tmp seed scan, 1–70).
 * Economy V2 integration (all areas merged): 10 no longer reaches a shop and 4's founder no longer gets one; 13 is the first
 * seed with an open shop and no capital call after 20 heir years, 6 the first whose heir sells at a loss (scan 1–60).
 * Playtest round 7 fixes moved the lives again: 9 and 17 by the same rule (17: the sale is also paid in full; scan 1–90).
 */
const PROFIT = 186; // 9 before the playtest round 8 fixes moved the lives
const LOSS = 17;

const shop = (s: GameState): Partnership => {
  const pt = s.partnerships?.[0];
  if (!pt) throw new Error('no shop');
  return pt;
};
const ledgerYear = (s: GameState, y: number) => s.player.cashLedger?.find((p) => p.year === y);
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));


// these shop stories were written for the neighbour's offer (#116). With the family-shop bridge on (the game's
// default since Tur 3), a household with an old story offers only through a memory meeting's written terms
// (tests/family-shop-bridge.test.ts), so here the bridge is off and the offers come as they did. Set when the file
// loads: some stories are played while the tests are collected.
FAMILY_SHOP_BRIDGE.on = false;
afterAll(() => {
  FAMILY_SHOP_BRIDGE.on = true;
});

describe('a shop shared with an old family friend', () => {
  const profit = playShop(PROFIT, { offer: 'join', call: 'pay', out: 'buyout' }, 'tr', 20);

  it('the offer comes in the second generation, from the child of a family the founder knew', () => {
    const { s, prompts } = profit;
    const pt = shop(s);
    const hh = partnershipHousehold(s, pt)!;
    expect(s.dynasty.generation).toBe(2);
    expect(hh.kind).toBe('neighbour');
    expect(hh.tie.gen).toBe(1);
    const offer = prompts.find((p) => p.id === 'base.pt_offer')!;
    expect(offer.choices.map((c) => c.split(':')[0])).toEqual(['join', 'minor', 'no']);
    expect(offer.body).toContain(pt.partnerName);
    // the album keeps the decision, tied to the founder's time with that family when there was one
    const join = hh.decisions.find((d) => d.kind === 'ptJoin')!;
    expect(join.gen).toBe(2);
    expect(join.withName).toBe(pt.partnerName);
    // the friend becomes someone the heir knows
    expect(s.player.relations.some((r) => r.personId === pt.partnerId && r.kind === 'friend') || pt.holderId !== s.player.id).toBe(true);
  });

  it('a profitable shop pays out above the reserve by share: the player through the statement, the friend into their household', () => {
    const { s } = profit;
    const pt = shop(s);
    expect(s.dead).toBeFalsy();
    expect(pt.state).toBe('open');
    let paidToPlayer = 0;
    for (const e of pt.book) {
      const paid = e.toPlayer + e.toPartner;
      if (paid) expect(e.toPlayer).toBe(Math.round((paid * e.share) / 100));
      expect(e.inPlayer + e.inPartner).toBeGreaterThanOrEqual(0);
      paidToPlayer += e.toPlayer;
      // the same money, in the family's cash statement under the existing label (no new statement line)
      const ly = ledgerYear(s, e.y);
      if (ly && !ly.partial) expect(ly.credits.companyDistribution ?? 0).toBe(e.toPlayer);
    }
    expect(paidToPlayer).toBeGreaterThan(0);
    expect(pt.book.filter((e) => e.ev === 'call')).toHaveLength(0);
    const rows = cashStatements(s).flatMap((st) => st.rows.map((r) => r.key));
    expect(rows).toContain('companyDistribution');
    expect(rows).not.toContain('other');
  });

  it('a year is turned once: running the yearly step again in the same year moves no money', () => {
    const s = clone(profit.s);
    const money = s.player.money;
    const book = JSON.stringify(s.partnerships);
    const cash = partnershipHousehold(s, shop(s))!.cash;
    expect(partnershipsOnYear(s).filter((n) => n.k === 'year')).toHaveLength(0);
    expect(s.player.money).toBe(money);
    expect(JSON.stringify(s.partnerships)).toBe(book);
    expect(partnershipHousehold(s, shop(s))!.cash).toBe(cash);
  });

  it('saving and loading every year changes nothing (stableSeed only, no RNG of the game)', { timeout: 120_000 }, () => {
    const again = playShop(PROFIT, { offer: 'join', call: 'pay', out: 'buyout' }, 'tr', 20, { reloadEachYear: true });
    expect(again.s.partnerships).toEqual(profit.s.partnerships);
    expect(again.s.player.money).toBe(profit.s.player.money);
  });

  it('the family share is wealth, passes to the heir in kind, and keeps its books', () => {
    const s = clone(profit.s);
    const pt = shop(s);
    const worth = partnershipWorth(s);
    expect(worth).toBe(Math.round((bookValue(pt) * playerShare(pt)) / 100));
    expect(packNetWorth(s)).toBeGreaterThanOrEqual(worth);
    expect(packInKind(s)).toBeGreaterThanOrEqual(worth);
    const prev = s.player;
    const next = { ...clone(prev), id: 'heir-x', firstName: 'Deniz' } as Player;
    partnershipsOnInherit(prev, next, s);
    expect(pt.holderId).toBe('heir-x');
    expect(pt.holderName).toBe('Deniz');
    expect(pt.inheritedFrom).toBe(prev.id);
  });
});

describe('when a side cannot or will not go on', () => {
  it('a loss empties the till, the heir sells the share to the friend at a loss, paid over three years', () => {
    const { s, prompts } = playShop(LOSS, { offer: 'join', call: 'sell', out: 'buyout' }, 'tr', 35);
    const pt = shop(s);
    const call = prompts.find((p) => p.id === 'base.pt_call')!;
    expect(call.choices.map((c) => c.split(':')[0].replace('(x)', ''))).toEqual(['pay', 'cover', 'sell', 'close']);
    expect(pt.state).toBe('closed');
    expect(pt.closedHow).toBe('sold');
    const bo = pt.buyout!;
    expect(bo.payer).toBe('partner');
    expect(bo.total).toBeLessThan(pt.playerPut);
    expect(bo.instalment).toBe(Math.ceil(bo.total / BUYOUT_YEARS));
    expect(bo.remaining).toBe(0);
    // the friend refilled the till alone: their capital grew, the player's did not
    expect(pt.partnerPut).toBeGreaterThan(pt.playerPut);
    const hh = partnershipHousehold(s, pt)!;
    expect(hh.decisions.map((d) => d.kind)).toEqual(expect.arrayContaining(['ptJoin', 'ptSell']));
  });

  it('a capital call: both put in by share, or the player covers it alone and the friend is diluted', () => {
    const base = clone(playShop(PROFIT, { offer: 'join', call: 'pay', out: 'buyout' }, 'tr', 20).s);
    const s1 = clone(base);
    const p1 = shop(s1);
    const hh1 = partnershipHousehold(s1, p1)!;
    hh1.cash = 1e6;
    p1.till = -1500;
    p1.due = { kind: 'call', y: s1.year, need: Math.round(p1.base * 0.2) + 1500 };
    const share = playerShare(p1);
    const [m1, put1, theirs1] = [s1.player.money, p1.playerPut, p1.partnerPut];
    payCall(s1, p1);
    const mine = Math.round((Math.round(p1.base * 0.2) + 1500) * share / 100);
    expect(s1.player.money).toBe(m1 - mine);
    expect(p1.playerPut - put1).toBe(mine);
    expect(p1.partnerPut - theirs1).toBe(Math.round(p1.base * 0.2) + 1500 - mine);
    expect(playerShare(p1)).toBe(share);
    expect(p1.due).toBeUndefined();

    const s2 = clone(base);
    const p2 = shop(s2);
    p2.till = -1500;
    p2.due = { kind: 'call', y: s2.year, need: 4500 };
    const before = playerShare(p2);
    const theirs = p2.partnerPut;
    s2.player.money += 10_000;
    coverCall(s2, p2);
    expect(p2.partnerPut).toBe(theirs);
    expect(playerShare(p2)).toBeGreaterThan(before);
    expect(ledgerYear(s2, s2.year)!.debits.companyCapital).toBeLessThanOrEqual(-4500);
  });

  it('closing: the fittings sell for half and nobody loses more than they put in (no bank loan, no personal debt)', () => {
    const s = clone(playShop(PROFIT, { offer: 'join' }, 'tr', 20).s);
    const pt = shop(s);
    pt.till = -1e6;
    pt.due = { kind: 'call', y: s.year, need: 1e6 };
    const money = s.player.money;
    const { mine, theirs } = closeShop(s, pt);
    expect(mine).toBe(0);
    expect(theirs).toBe(0);
    expect(s.player.money).toBe(money);
    expect(pt.state).toBe('closed');
  });

  it('the friend leaves: the heir buys their share at book value less a fifth, in three instalments, and owns it alone', () => {
    const s = clone(playShop(PROFIT, { offer: 'join' }, 'tr', 20).s);
    const pt = shop(s);
    const hh = partnershipHousehold(s, pt)!;
    pt.due = { kind: 'out', y: s.year, why: 'wants' };
    s.player.money += 1e5;
    const price = Math.round((bookValue(pt) * (100 - playerShare(pt)) * 0.8) / 100);
    const cash0 = hh.cash;
    expect(buyOut(s, pt)).toBe(price);
    expect(pt.solo).toBe(true);
    expect(playerShare(pt)).toBe(100);
    expect(hh.cash - cash0).toBe(Math.ceil(price / BUYOUT_YEARS));
    // the rest comes in the next two years, once a year
    for (let i = 0; i < 3; i++) {
      s.year++;
      partnershipsOnYear(s);
    }
    expect(pt.buyout!.remaining).toBe(0);
    expect(hh.cash - cash0).toBeGreaterThanOrEqual(price);
  });

  it('labour share: the friend with less capital who runs the shop gets ten points more', () => {
    expect(playerShare({ playerPut: 15_000, partnerPut: 15_000 })).toBe(50);
    expect(playerShare({ playerPut: 15_000, partnerPut: 6_000 })).toBe(Math.round((100 * 15) / 21) - LABOUR_SHARE);
    expect(playerShare({ playerPut: 7_500, partnerPut: 15_000 })).toBe(33);
    expect(playerShare({ playerPut: 7_500, partnerPut: 0 })).toBe(100);
  });

  it('putting in more never lowers the share: 10.200 each, the player covers 4.500 alone (was 50% -> 49%)', () => {
    expect(playerShare({ playerPut: 14_700, partnerPut: 10_200 })).toBe(50);
    for (const partnerPut of [6_000, 10_200, 14_250]) {
      let last = 0;
      for (let playerPut = 0; playerPut <= 60_000; playerPut += 150) {
        const now = playerShare({ playerPut, partnerPut });
        expect(now, `${playerPut} / ${partnerPut}`).toBeGreaterThanOrEqual(last);
        last = now;
      }
    }
  });

  it('the card says the share stays when it does, and grew when it did', () => {
    const base = clone(playShop(PROFIT, { offer: 'join', call: 'pay', out: 'buyout' }, 'tr', 20).s);
    for (const [put, text] of [[10_200, /Payın %50 olarak kaldı/], [7_500, /Payın %50 iken %5[1-9] oldu/]] as const) {
      const s = clone(base);
      const pt = shop(s);
      pt.playerPut = pt.partnerPut = put;
      pt.till = -1500;
      pt.due = { kind: 'call', y: s.year, need: 4500 };
      s.player.money = 1e6;
      expect(openEvent(s, findEvent('base.pt_call')!.def)).toBe(true);
      choose(s, 'cover');
      expect(s.player.log.map((l) => l.text).join('\n') + JSON.stringify(s.pending ?? '')).toMatch(text);
    }
  });
});

describe('saves', () => {
  it('a save with no shops loads as before; a damaged shop entry is dropped, not the family', () => {
    const s = clone(playShop(PROFIT, { offer: 'join' }, 'tr', 20).s);
    const none = clone(s);
    delete none.partnerships;
    expect(checkGame(none).ok).toBe(true);
    const bad = clone(s) as any;
    bad.partnerships.push({ id: 'pt9', broken: true });
    const res = checkGame(bad) as any;
    expect(res.ok).toBe(true);
    expect(res.repaired).toContain('partnerships');
    expect(res.game.partnerships).toHaveLength(1);
    expect(reload(s).partnerships).toEqual(s.partnerships);
  });

  it('English: the offer and the shop lines read without Turkish', () => {
    for (const seed of [3, 9, 10, 17, 25, 30, 33]) {
      const { s, prompts } = playShop(seed, { offer: 'join' }, 'en', 20);
      const offer = prompts.find((p) => p.id === 'base.pt_offer');
      if (!offer) continue;
      expect(offer.body).not.toMatch(/[ğüşıöçĞÜŞİÖÇ₺]/);
      const lines = s.player.log.filter((l) => /shop|bakery|café|repair/i.test(l.text)).map((l) => l.text);
      for (const l of lines) expect(l).not.toMatch(/[ğşıĞŞİ]/);
      return;
    }
    throw new Error('no English family got the offer');
  });
});
