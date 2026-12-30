// Shop succession (05-DUKKAN, 2026-12-14, pilot/shop-succession): the shared shop's accounts checked line by line,
// capital history kept apart from who owns the shop now, the price of a sold share paid once (to the heir after a
// succession, never twice).
// Engine: src/engine/partnership.ts. Events: src/content/base/partnership.ts. Demo: scripts/partnership-demo.ts.
import { afterAll, describe, expect, it } from 'vitest';
import { FAMILY_SHOP_BRIDGE } from '../src/engine/family-memory';
import { MEMORY_RETURN } from '../src/engine/households';
import { packInKind } from '../src/content/registry';
import {
  BUYOUT_YEARS,
  buyOut,
  RESERVE,
  closeShop,
  coverCall,
  duePartnership,
  partnershipHousehold,
  partnershipWorth,
  partnershipsOnInherit,
  partnershipsOnYear,
  payCall,
  playerShare,
  sellShare,
  type Partnership,
  type PtYear,
} from '../src/engine/partnership';
import type { GameState, Player } from '../src/engine/types';
import { playShop, reload } from '../scripts/partnership-demo';

/** Seeds from scripts/partnership-demo.ts: 9 trades at a profit, 324 loses its till in 2085 (the kanıt samples).
 *  Playtest round 7 moved the lives: 79 no longer reaches a shop; round 8 moved them again. 324 has the same shop numbers, but money in the
 *  bank, so POOR (524) shows paying by share closed for want of money. */
const PROFIT = 9;
const LOSS = 324;
const POOR = 524;

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const shop = (s: GameState): Partnership => {
  const pt = s.partnerships?.[0];
  if (!pt) throw new Error('no shop');
  return pt;
};
const ledgerYear = (s: GameState, y: number) => s.player.cashLedger?.find((p) => p.year === y);

/** open + result + put in + fittings sold + overdraft written off - invested - paid out = closing till. */
function balances(e: PtYear): boolean {
  if (e.open === undefined) return true;
  const sum = e.open + e.result + e.inPlayer + e.inPartner + (e.disposal ?? 0) + (e.writeOff ?? 0) - (e.invest ?? 0) - e.toPlayer - e.toPartner;
  return sum === e.till;
}
const unbalanced = (pt: Partnership) => pt.book.filter((e) => !balances(e)).map((e) => e.y);

// these shop stories were written for the neighbour's offer (#116). With the family-shop bridge on (the game's
// default since Tur 3), a household with an old story offers only through a memory meeting's written terms
// (tests/family-shop-bridge.test.ts), so here the bridge is off and the offers come as they did. Set when the file
// loads: some stories are played while the tests are collected.
FAMILY_SHOP_BRIDGE.on = false;
// Economy V2.1 (family memory): the fixed seeds below (58, 79) reach the shop through the founder's refusal and the
// heir's hand-over card about it; that optional card now comes back by its weight (engine/households.ts MEMORY_RETURN),
// and on seed 79 it does not, so the heir's life (and the offer) goes another way. These stories check the shop's
// books, not how often an old story returns (tests/econ-v21-memory.test.ts), so every story may return here.
MEMORY_RETURN.gate = false;
afterAll(() => {
  FAMILY_SHOP_BRIDGE.on = true;
  MEMORY_RETURN.gate = true;
});

describe('the kanıt samples, rebuilt and checked', () => {
  const profit = playShop(PROFIT, { offer: 'join', call: 'pay', out: 'buyout' }, 'tr', 20);
  const loss = playShop(LOSS, { offer: 'join', call: 'sell', out: 'buyout' }, 'tr', 35);

  it('sample 1 (profitable, tr): every line of the book balances, payouts are by share and match the cash statement', () => {
    const pt = shop(profit.s);
    expect(unbalanced(pt)).toEqual([]);
    for (const e of pt.book) {
      const paid = e.toPlayer + e.toPartner;
      if (paid) expect(e.toPlayer).toBe(Math.round((paid * e.share) / 100));
      const ly = ledgerYear(profit.s, e.y);
      if (ly && !ly.partial) expect(ly.credits.companyDistribution ?? 0).toBe(e.toPlayer);
    }
    expect(pt.till).toBe(Math.round(pt.base * RESERVE));
  });

  it('sample 2 (loss, tr): −₺198.000 till needs ₺318.000, half is ₺159.000; with ₺0 in the bank paying by share is closed', () => {
    const call = loss.prompts.find((p) => p.id === 'base.pt_call')!;
    expect(call.body).toContain('₺198.000 ekside');
    expect(call.body).toContain('₺318.000');
    expect(call.body).toContain('₺159.000');
    expect(call.choices[0]).toMatch(/^pay:/);
    expect(call.choices.find((c) => c.startsWith('sell'))).toContain('₺112.800');
    // a jobless heir with nothing in the bank
    const poor = playShop(POOR, { offer: 'join', call: 'sell', out: 'buyout' }, 'tr', 35).prompts.find((p) => p.id === 'base.pt_call')!;
    expect(poor.body).toContain('₺270.000');
    expect(poor.body).toContain('₺135.000');
    expect(poor.body).toContain('Bankada: ₺0.');
    expect(poor.choices[0]).toMatch(/^pay\(x\)/);
  });

  it('sample 2: the sale is ₺112.800 paid as 3 × ₺37.600, once a year, recorded payer by payer, and nothing else after it', () => {
    const pt = shop(loss.s);
    const bo = pt.buyout!;
    expect(pt.closedHow).toBe('sold');
    expect(bo.total).toBe(2820);
    expect(bo.instalment).toBe(940);
    expect(bo.remaining).toBe(0);
    const deals = pt.book.flatMap((e) => (e.deals ?? []).map((d) => ({ y: e.y, ...d })));
    expect(deals.map((d) => [d.y, d.payer, d.amt])).toEqual([
      [2087, 'partner', 940],
      [2088, 'partner', 940],
      [2089, 'partner', 940],
    ]);
    expect(deals.every((d) => d.holderId === pt.holderId)).toBe(true);
    // the life log says the same instalments, in ₺
    const lines = loss.s.player.log.filter((l) => /pay bedelinden/.test(l.text));
    expect(lines.map((l) => [l.year, l.text.includes('₺37.600')])).toEqual([
      [2087, true],
      [2088, true],
      [2089, true],
    ]);
    // the album's sale line names the full price
    const hh = partnershipHousehold(loss.s, pt)!;
    expect(hh.decisions.find((d) => d.kind === 'ptSell')!.amt).toBe(bo.total);
    expect(unbalanced(pt)).toEqual([]);
  });

  it('capital history and ownership now are two things: 33% of the capital, 0% of the shop after the sale', () => {
    const pt = shop(loss.s);
    // history: the player's 300.000, the friend's 300.000 plus the 318.000 refill
    expect(pt.playerPut).toBe(7500);
    expect(pt.partnerPut).toBe(7500 + 7950);
    expect(Math.round((100 * pt.playerPut) / (pt.playerPut + pt.partnerPut))).toBe(33);
    // ownership: nothing (the header used to say 33% here)
    expect(playerShare(pt)).toBe(0);
    expect(pt.book.find((e) => e.ev === 'sold')!.share).toBe(0);
    expect(partnershipWorth(loss.s)).toBe(0);
  });

  it('the seller gets no more profit, vote or share: no payouts, no decisions, nothing passes to an heir once paid', () => {
    const s = clone(loss.s);
    const pt = shop(s);
    const after = pt.book.filter((e) => e.y > pt.closedY!);
    expect(after.every((e) => e.toPlayer === 0 && e.inPlayer === 0 && e.result === 0)).toBe(true);
    const money = s.player.money;
    for (let i = 0; i < 5; i++) {
      s.year++;
      expect(partnershipsOnYear(s).filter((n) => n.pt === pt)).toEqual([]);
    }
    expect(s.player.money).toBe(money);
    expect(duePartnership(s)).toBeUndefined();
    const prev = s.player;
    const next = { ...clone(prev), id: 'heir-y', firstName: 'Ece' } as Player;
    partnershipsOnInherit(prev, next, s);
    expect(pt.holderId).toBe(prev.id);
    expect(pt.inheritedFrom).toBeUndefined();
  });
});

describe('a share price owed passes to the heir once', () => {
  /** The loss family at the sale: one instalment paid, two still owed. */
  function midSale() {
    // 18 heir years end in 2087, after the first of the three instalments (2087–2089)
    const s = clone(playShop(LOSS, { offer: 'join', call: 'sell', out: 'buyout' }, 'tr', 18).s);
    const pt = shop(s);
    expect(pt.buyout!.remaining).toBeGreaterThan(0);
    partnershipHousehold(s, pt)!.cash = 1e7;
    return { s, pt };
  }

  it('the claim is wealth in kind, moves to the heir, is paid to the heir, and the total stays the price', () => {
    const { s, pt } = midSale();
    const bo = pt.buyout!;
    const paidBefore = bo.total - bo.remaining;
    expect(partnershipWorth(s)).toBe(bo.remaining);
    expect(packInKind(s)).toBeGreaterThanOrEqual(bo.remaining);
    const prev = s.player;
    const next = { ...clone(prev), id: 'heir-z', firstName: 'Ece', money: 0 } as Player;
    partnershipsOnInherit(prev, next, s);
    // a second hand-over from the same player moves nothing again
    partnershipsOnInherit(prev, { ...next, id: 'heir-w' } as Player, s);
    expect(pt.holderId).toBe('heir-z');
    s.player = next;
    let got = 0;
    for (let i = 0; i < BUYOUT_YEARS + 2; i++) {
      s.year++;
      const m = s.player.money;
      partnershipsOnYear(s);
      got += s.player.money - m;
    }
    expect(got).toBe(bo.total - paidBefore);
    expect(bo.remaining).toBe(0);
    const deals = pt.book.flatMap((e) => e.deals ?? []);
    expect(deals.reduce((a, d) => a + d.amt, 0)).toBe(bo.total);
    expect(deals.filter((d) => d.holderId === 'heir-z').reduce((a, d) => a + d.amt, 0)).toBe(got);
  });

  it('the last instalment closes the rounding: 1.000 in three is 334 + 334 + 332, never 1.002', () => {
    const { s, pt } = midSale();
    pt.buyout = { payer: 'partner', y: s.year, total: 1000, remaining: 1000, instalment: Math.ceil(1000 / BUYOUT_YEARS) };
    const paid: number[] = [];
    for (let i = 0; i < 5; i++) {
      s.year++;
      const m = s.player.money;
      partnershipsOnYear(s);
      if (s.player.money !== m) paid.push(s.player.money - m);
    }
    expect(paid).toEqual([334, 334, 332]);
    expect(pt.buyout.remaining).toBe(0);
  });

  it('an instalment is paid once a year, even if the year is turned again or the save reloaded', () => {
    const { s, pt } = midSale();
    s.year++;
    partnershipsOnYear(s);
    const r = pt.buyout!.remaining;
    const m = s.player.money;
    partnershipsOnYear(s);
    const again = reload(s);
    partnershipsOnYear(again);
    expect(pt.buyout!.remaining).toBe(r);
    expect(s.player.money).toBe(m);
    expect(shop(again).buyout!.remaining).toBe(r);
    expect(again.player.money).toBe(m);
  });
});

describe('decisions, shares and limits', () => {
  const base = playShop(PROFIT, { offer: 'join', call: 'pay', out: 'buyout' }, 'tr', 20).s;

  it('a minority share (34%) is paid by share, and the books still balance', () => {
    const { s } = playShop(PROFIT, { offer: 'minor', call: 'pay', out: 'buyout' }, 'tr', 20);
    const pt = shop(s);
    expect(playerShare(pt)).toBe(34);
    const paying = pt.book.filter((e) => e.toPlayer + e.toPartner > 0);
    expect(paying.length).toBeGreaterThan(0);
    for (const e of paying) expect(e.toPlayer).toBe(Math.round(((e.toPlayer + e.toPartner) * 34) / 100));
    expect(unbalanced(pt)).toEqual([]);
  });

  it('a capital call never takes the player’s money by itself: the shop waits, the money moves only on a decision', () => {
    const s = clone(base);
    const pt = shop(s);
    pt.till = -1500;
    pt.due = { kind: 'call', y: s.year, need: Math.round(pt.base * RESERVE) + 1500 };
    const money = s.player.money;
    for (let i = 0; i < 3; i++) {
      s.year++;
      partnershipsOnYear(s);
    }
    expect(s.player.money).toBe(money);
    expect(pt.till).toBe(-1500);
    // one-sided refill: only on the player's own choice, and the line balances
    s.player.money += 1e5;
    coverCall(s, pt);
    expect(pt.till).toBe(Math.round(pt.base * RESERVE));
    expect(unbalanced(pt)).toEqual([]);
  });

  it('paying by share, selling and closing each keep the line balanced, the overdraft included', () => {
    const mk = () => {
      const s = clone(base);
      const pt = shop(s);
      partnershipHousehold(s, pt)!.cash = 1e7;
      s.player.money += 1e5;
      s.year++;
      partnershipsOnYear(s);
      pt.till -= 9000;
      pt.due = { kind: 'call', y: s.year, need: Math.round(pt.base * RESERVE) - pt.till };
      pt.book[pt.book.length - 1].till = pt.till;
      pt.book[pt.book.length - 1].result -= 9000;
      return { s, pt };
    };
    const a = mk();
    payCall(a.s, a.pt);
    expect(unbalanced(a.pt)).toEqual([]);
    const b = mk();
    sellShare(b.s, b.pt);
    expect(unbalanced(b.pt)).toEqual([]);
    expect(playerShare(b.pt)).toBe(0);
    const c = mk();
    const [till, fittings] = [c.pt.till, c.pt.fittings];
    const { mine, theirs } = closeShop(c.s, c.pt);
    expect(unbalanced(c.pt)).toEqual([]);
    expect(mine + theirs).toBe(Math.max(0, Math.round(fittings / 2) + till));
    // a deeper overdraft than the fittings cover is written off, not charged to anyone
    const d = mk();
    d.pt.till -= 1e6;
    d.pt.book[d.pt.book.length - 1].till = d.pt.till;
    d.pt.book[d.pt.book.length - 1].result -= 1e6;
    const money = d.s.player.money;
    expect(closeShop(d.s, d.pt)).toEqual({ mine: 0, theirs: 0 });
    expect(d.s.player.money).toBe(money);
    expect(d.pt.book[d.pt.book.length - 1].writeOff).toBeGreaterThan(0);
    expect(unbalanced(d.pt)).toEqual([]);
  });

  it('buying the friend out leaves both capital histories as they were and records who paid whom', () => {
    const s = clone(base);
    const pt = shop(s);
    const [mine, theirs] = [pt.playerPut, pt.partnerPut];
    pt.due = { kind: 'out', y: s.year, why: 'wants' };
    s.player.money += 1e5;
    buyOut(s, pt);
    expect([pt.playerPut, pt.partnerPut]).toEqual([mine, theirs]);
    expect(playerShare(pt)).toBe(100);
    const e = pt.book[pt.book.length - 1];
    expect(e.inPlayer).toBe(0);
    expect(e.deals).toEqual([{ payer: 'player', amt: pt.buyout!.instalment, holderId: s.player.id }]);
    expect(unbalanced(pt)).toEqual([]);
  });

  it('the friend dies: their grown child takes over; with nobody left, the friend’s side leaves', () => {
    const s1 = clone(base);
    const pt1 = shop(s1);
    const hh1 = partnershipHousehold(s1, pt1)!;
    const kill = (s: GameState, id: string) => {
      const q = s.people[id] ?? s.households!.people[id];
      q.deathYear = s.year;
    };
    kill(s1, pt1.partnerId);
    s1.year++;
    const news = partnershipsOnYear(s1);
    const grown = news.find((n) => n.k === 'successor');
    if (grown) {
      expect(pt1.partnerId).not.toBe(base.partnerships![0].partnerId);
      expect(unbalanced(pt1)).toEqual([]);
    } else expect(pt1.due).toEqual({ kind: 'out', y: s1.year, why: 'gone' });

    const s2 = clone(base);
    const pt2 = shop(s2);
    for (const id of partnershipHousehold(s2, pt2)!.memberIds) if (id !== s2.player.id) kill(s2, id);
    s2.year++;
    partnershipsOnYear(s2);
    expect(pt2.due).toEqual({ kind: 'out', y: s2.year, why: 'gone' });
    void hh1;
  });
});
