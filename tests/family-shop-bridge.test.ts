// Family memory → shop offer bridge (Tur 3, task 04, branch pilot/family-shop-bridge). "Ask for the terms in writing"
// at a memory meeting (base.hh_memory) opens the shop's real offer (base.pt_terms): the family side gives the context,
// the shop module (engine/partnership.ts) moves every coin, and only signing opens the shop. One offer id
// (ptOfferId) for the neighbour's offer and the written terms: an offer is answered once.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ageUp, choose, openEvent } from '../src/engine/game';
import { cashStatements } from '../src/engine/cash-ledger';
import { checkGame } from '../src/platform/save-guard';
import { findEvent } from '../src/content/registry';
import { fmtMoney } from '../src/engine/context';
import { MEMORY_RETURN } from '../src/engine/households';
import { GEN_WEIGHTS, MEETING_MIX, familyMemory, memoryMeeting, memoryRoot, rootIndex } from '../src/engine/family-memory';
import { FAMILY_SHOP_BRIDGE, TERMS_YEARS, bridgedOffer } from '../src/engine/family-shop-bridge';
import { offerAnswered, offerPreview, openPartnership, partnerOffer, partnershipsOf, ptOfferId } from '../src/engine/partnership';
import { decisionLine } from '../src/content/base/households';
import { albumMemoryLine } from '../src/content/base/family-memory';
import type { Household } from '../src/engine/households';
import type { GameState } from '../src/engine/types';
import { playBridge } from '../scripts/family-shop-bridge-demo';

const MEET = 'base.hh_memory';
const TERMS = 'base.pt_terms';
const clone = (s: GameState): GameState => JSON.parse(JSON.stringify(s));
const rows = (s: GameState, key: string) => cashStatements(s).flatMap((st) => st.rows.filter((r) => r.key === key).map((r) => ({ y: st.year, amount: r.amount })));
const sum = (s: GameState, key: string) => rows(s, key).reduce((a, r) => a + r.amount, 0);

// one play per story, cloned for each test (the play is the slow part)
const cache = new Map<string, GameState>();
function at(seed: number, first: 'refuse' | 'lend' | 'gift', lang: 'tr' | 'en', stopAt: string): { s: GameState; hh: Household } {
  const key = `${seed}:${first}:${lang}:${stopAt}`;
  if (!cache.has(key)) {
    const r = playBridge(seed, first, 'terms', 'join', lang, true, { stopAt });
    expect(r.s.pending?.eventId).toBe(stopAt);
    cache.set(key, r.s);
  }
  const s = clone(cache.get(key)!);
  const hh = s.households!.list.find((h) => h.id === s.pending!.vars.hh)!;
  return { s, hh };
}
/** TR seed 42 (54 before economy v2 careers shifted the stream) / EN seed 48: only the founder's answers differ (refuse, lend or gift); the heir meets the child in 2097. */
const atTerms = (first: 'refuse' | 'gift' | 'lend' = 'refuse', lang: 'tr' | 'en' = 'tr', seed = lang === 'tr' ? 42 : 48) => at(seed, first, lang, TERMS);
const atMeet = (first: 'refuse' | 'gift' | 'lend' = 'refuse', lang: 'tr' | 'en' = 'tr', seed = lang === 'tr' ? 42 : 48) => at(seed, first, lang, MEET);

const MIX = { ...MEETING_MIX };
beforeAll(() => {
  FAMILY_SHOP_BRIDGE.on = true;
  // Economy V2.1: whether a story comes back at all is tests/econ-v21-memory.test.ts; here every story may return
  MEMORY_RETURN.gate = false;
  // the written terms come from the business kind of meeting; the mix has its own tests (family-meet.test.ts)
  Object.assign(MEETING_MIX, { none: 0, business: 100, reminder: 0, social: 0, career: 0, romance: 0, feud: 0 });
});
afterAll(() => {
  MEMORY_RETURN.gate = true;
  FAMILY_SHOP_BRIDGE.on = true;
  Object.assign(MEETING_MIX, MIX);
});

describe('family memory → shop offer bridge', () => {
  it('"ask for the terms in writing" opens the real offer; nothing is signed and no money moves until the player signs', { timeout: 120_000 }, () => {
    const { s, hh } = atMeet();
    const money = s.player.money;
    choose(s, 'terms');
    // the written terms open at once, from the same choice
    expect(s.pending?.eventId).toBe(TERMS);
    expect(s.player.money).toBe(money);
    expect(partnershipsOf(s)).toEqual([]);
    expect(sum(s, 'companyCapital')).toBe(0);
    const kid = String(s.pending!.vars.kid);
    const p = offerPreview(s, hh, s.households!.people[kid] ?? s.people[kid]!, bridgedOffer(s)!.trade);
    const body = s.pending!.body;
    expect(body).toContain('Henüz hiçbir şey imzalanmadı');
    for (const x of [p.theirs, p.join.mine, p.minor.mine, p.reserve]) expect(body).toContain(fmtMoney(x, s.player.countryId, 'tr'));
    expect(body).toContain(`%${p.join.share}`);
    expect(s.pending!.choices.map((c) => c.id)).toEqual(['join', 'minor', 'no']);
    // signing: the shop module opens the shop with the same offer id and moves the money once
    choose(s, 'join');
    const pts = partnershipsOf(s);
    expect(pts).toHaveLength(1);
    const pt = pts[0];
    expect(pt.offerId).toBe(p.offerId);
    expect(pt.offerId).toBe(ptOfferId(s, hh, kid));
    expect(pt.trade).toBe(p.trade);
    expect(pt.playerPut).toBe(p.join.mine);
    expect(pt.partnerPut).toBe(p.theirs);
    expect(s.player.money).toBe(money - p.join.mine);
    expect(sum(s, 'companyCapital')).toBe(-p.join.mine);
    // the join is chained to the meeting, and through it to the old story (the album reads it from the root)
    const j = hh.decisions[hh.decisions.length - 1];
    expect(j.kind).toBe('ptJoin');
    expect(hh.decisions[j.from!].kind).toBe('terms');
    expect(rootIndex(hh, hh.decisions.length - 1)).toBe(familyMemory(s, hh).source!.index);
    expect(bridgedOffer(s)).toBeUndefined();
  });

  it('the same seed, only the founder\'s answer differs: refusal and help both lead to an offer, read with a different memory', { timeout: 180_000 }, () => {
    const ref = atTerms('refuse');
    const gift = atTerms('gift');
    const lent = atTerms('lend');
    for (const x of [gift, lent]) {
      expect(x.hh.id).toBe(ref.hh.id);
      expect(x.s.pending!.vars.kid).toBe(ref.s.pending!.vars.kid);
      expect(x.s.year).toBe(ref.s.year);
      expect(x.s.pending!.body).toContain('Ailelerin taşıdığı: minnet');
    }
    expect(ref.s.pending!.body).toContain('Ailelerin taşıdığı: eski bir kırgınlık');
    // EN seed 48: refused vs lent
    const enRef = atTerms('refuse', 'en');
    const enLent = atTerms('lend', 'en');
    expect(enRef.s.pending!.body).toContain('What your families carry: an old hurt');
    expect(enLent.s.pending!.body).toMatch(/What your families carry: gratitude/);
    // a default: the parent's debt stays the parent's; the child may still come under their own name
    const { s, hh } = atMeet('refuse');
    const root = hh.decisions[familyMemory(s, hh).source!.index];
    root.kind = 'lent';
    hh.claim = { lenderId: s.player.id, y: root.y, principal: root.amt!, remaining: root.amt!, instalment: Math.ceil(root.amt! / 8), paidTotal: 0, state: 'open', inheritedFrom: root.byId };
    expect(familyMemory(s, hh)).toMatchObject({ outcome: 'default', inherited: 'unpaid' });
    s.pending = null;
    expect(openEvent(s, findEvent(MEET)!.def)).toBe(true);
    const claim = JSON.stringify(hh.claim);
    choose(s, 'terms');
    const after = s.pending as GameState['pending'];
    expect(after?.eventId).toBe(TERMS);
    expect(after!.body).toContain('Ailelerin taşıdığı: ödenmemiş bir borç');
    // nothing about the old debt is collected or netted by the offer
    expect(JSON.stringify(hh.claim)).toBe(claim);
  });

  it('turning the terms down, or stepping back at the meeting, moves no money and answers the offer once', { timeout: 120_000 }, () => {
    const { s, hh } = atTerms();
    const money = s.player.money;
    choose(s, 'no');
    expect(s.player.money).toBe(money);
    expect(partnershipsOf(s)).toEqual([]);
    expect(sum(s, 'companyCapital')).toBe(0);
    expect(hh.decisions.filter((d) => d.kind === 'ptNo')).toHaveLength(1);
    expect(offerAnswered(s, hh, String(hh.decisions[hh.decisions.length - 1].withId))).toBe(true);
    expect(bridgedOffer(s)).toBeUndefined();
    // the neighbour's own offer does not come back with the same person in this life
    expect(partnerOffer(s)).toBeUndefined();
    const m = atMeet();
    const m0 = m.s.player.money;
    choose(m.s, 'pass');
    expect(m.s.pending).toBeNull();
    expect(m.s.player.money).toBe(m0);
    expect(bridgedOffer(m.s)).toBeUndefined();
  });

  it('a second tap, a stale card and the neighbour\'s offer about the same person: one shop, money once', { timeout: 120_000 }, () => {
    const { s, hh } = atTerms();
    const card = clone(s).pending!;
    const money = s.player.money;
    choose(s, 'join');
    const put = partnershipsOf(s)[0].playerPut;
    choose(s, 'join'); // nothing pending any more
    // the same card again (a stale screen, a restored pending): the offer is no longer live
    s.pending = card;
    choose(s, 'join');
    s.pending = card;
    choose(s, 'minor');
    expect(partnershipsOf(s)).toHaveLength(1);
    expect(s.player.money).toBe(money - put);
    // the neighbour's offer event about the same person, opened through the shop module with the same id
    const kid = s.people[String(card.vars.kid)] ?? s.households!.people[String(card.vars.kid)]!;
    const again = openPartnership(s, hh, kid, false, ptOfferId(s, hh, kid));
    expect(again).toBe(partnershipsOf(s)[0]);
    expect(partnershipsOf(s)).toHaveLength(1);
    expect(s.player.money).toBe(money - put);
    expect(sum(s, 'companyCapital')).toBe(-put);
    expect(hh.decisions.filter((d) => d.kind === 'ptJoin')).toHaveLength(1);
    // and the other way: the neighbour's offer answered first (here, a no) closes the written terms
    const b = atTerms();
    const k2 = b.s.households!.people[String(b.s.pending!.vars.kid)] ?? b.s.people[String(b.s.pending!.vars.kid)]!;
    const m2 = b.s.player.money;
    openPartnership(b.s, b.hh, k2, true, ptOfferId(b.s, b.hh, k2));
    const afterOne = b.s.player.money;
    expect(afterOne).toBeLessThan(m2);
    choose(b.s, 'join');
    expect(partnershipsOf(b.s)).toHaveLength(1);
    expect(b.s.player.money).toBe(afterOne);
  });

  it('one person, one offer: no meeting with a household the shop already knows, no neighbour\'s offer from a story household', { timeout: 120_000 }, () => {
    // Tur 3 integration finding (seeds 58/61/73/79): the neighbour's shop offer, then years later a meeting with the
    // same person about the older story. A household with any shop record gets no meeting, bridge on or off.
    for (const on of [true, false]) {
      FAMILY_SHOP_BRIDGE.on = on;
      try {
        const { s, hh } = atMeet();
        s.pending = null;
        expect(memoryMeeting(s)?.hh.id).toBe(hh.id);
        const kid = hh.decisions.find((d) => d.kind === 'terms') ?? { withId: memoryMeeting(s)!.kid.id, withName: memoryMeeting(s)!.kid.firstName };
        hh.decisions.push({ y: s.year - 3, gen: s.dynasty.generation, byId: s.player.id, byName: s.player.firstName, kind: 'ptNo', withId: kid.withId, withName: kid.withName });
        expect(memoryMeeting(s)?.hh.id).not.toBe(hh.id);
      } finally {
        FAMILY_SHOP_BRIDGE.on = true;
      }
    }
    // with the bridge on, the neighbour's offer never comes from a household with an old story: it comes through the
    // meeting's written terms. Every household that can offer at the meeting's year is checked.
    const { s } = atMeet();
    s.pending = null;
    const o = partnerOffer(s);
    if (o) expect(memoryRoot(s, o.hh)).toBeUndefined();
    FAMILY_SHOP_BRIDGE.on = false;
    try {
      const off = partnerOffer(s);
      if (off && memoryRoot(s, off.hh) !== undefined) expect(o?.hh.id).not.toBe(off.hh.id);
    } finally {
      FAMILY_SHOP_BRIDGE.on = true;
    }
  });

  it('the person dies before signing: the offer lapses, nothing moves', { timeout: 120_000 }, () => {
    const { s, hh } = atTerms();
    const kid = String(s.pending!.vars.kid);
    hh.gone[kid] = s.year;
    const money = s.player.money;
    choose(s, 'join');
    expect(partnershipsOf(s)).toEqual([]);
    expect(s.player.money).toBe(money);
    expect(bridgedOffer(s)).toBeUndefined();
  });

  it('two families with one surname: the offer and the shop belong to the household by id', { timeout: 120_000 }, () => {
    const { s, hh } = atTerms();
    const other = s.households!.list.find((h) => h.id !== hh.id)!;
    other.name = hh.name;
    const before = JSON.stringify(other);
    choose(s, 'join');
    const pt = partnershipsOf(s)[0];
    expect(pt.hhId).toBe(hh.id);
    expect(pt.offerId!.startsWith(`${hh.id}:`)).toBe(true);
    expect(JSON.stringify(other)).toBe(before);
  });

  it('a missing or damaged old record: no offer, the meeting stays a conversation', { timeout: 120_000 }, () => {
    const { s, hh } = atTerms();
    expect(familyMemory(s, hh).source).toBeDefined();
    // an older save without the year on the old decisions
    for (const d of hh.decisions) if (d.kind === 'refused' || d.kind === 'lent' || d.kind === 'gift') delete (d as { y?: number }).y;
    expect(familyMemory(s, hh).source).toBeUndefined();
    expect(bridgedOffer(s)).toBeUndefined();
    const money = s.player.money;
    choose(s, 'join');
    expect(partnershipsOf(s)).toEqual([]);
    expect(s.player.money).toBe(money);
  });

  it('reload: the written terms survive a save, sign once, and the shop loads with its offer id', { timeout: 120_000 }, () => {
    const { s } = atTerms();
    const id = bridgedOffer(s)!.id;
    const r1 = checkGame(clone(s));
    expect(r1.ok).toBe(true);
    if (!r1.ok) return;
    const g = r1.game;
    expect(g.pending?.eventId).toBe(TERMS);
    expect(bridgedOffer(g)!.id).toBe(id);
    choose(g, 'join');
    const r2 = checkGame(clone(g));
    expect(r2.ok).toBe(true);
    if (!r2.ok) return;
    expect(r2.repaired).not.toContain('partnerships');
    expect(partnershipsOf(r2.game)[0].offerId).toBe(id);
    expect(bridgedOffer(r2.game)).toBeUndefined();
    // a card dropped on load (an update removed it) comes back by the schedule, once, within TERMS_YEARS
    const { s: t } = atTerms();
    t.pending = null;
    let seen = 0;
    for (let i = 0; i < TERMS_YEARS + 3 && !t.dead; i++) {
      ageUp(t);
      const p = t.pending as GameState['pending'];
      if (p?.eventId === TERMS) {
        seen++;
        choose(t, 'no');
      } else if (p) choose(t, p.choices.find((c) => !c.disabled)!.id);
    }
    expect(seen).toBe(1);
    expect(partnershipsOf(t)).toEqual([]);
  });

  it('bridge off: the meeting stays the conversation it was and no offer opens', { timeout: 120_000 }, () => {
    const { s } = atMeet();
    FAMILY_SHOP_BRIDGE.on = false;
    try {
      choose(s, 'terms');
      expect(s.pending).toBeNull();
      expect(s.player.log[s.player.log.length - 1].text).toContain('bir taslak getirecek; henüz hiçbir şey imzalanmadı');
      expect(bridgedOffer(s)).toBeUndefined();
      expect(partnershipsOf(s)).toEqual([]);
    } finally {
      FAMILY_SHOP_BRIDGE.on = true;
    }
  });

  it('TR and EN: names, amounts and dates agree between the card, the album and the bank', { timeout: 180_000 }, () => {
    for (const lang of ['tr', 'en'] as const) {
      const { s, hh } = atTerms('refuse', lang);
      const y = s.year;
      choose(s, 'join');
      const pt = partnershipsOf(s)[0];
      const amt = fmtMoney(pt.playerPut, s.player.countryId, lang);
      const log = s.player.log[s.player.log.length - 1].text;
      expect(log).toContain(amt);
      expect(log).toContain(pt.partnerName);
      const d = hh.decisions[hh.decisions.length - 1];
      expect(d.y).toBe(y);
      expect(pt.since).toBe(y);
      const line = decisionLine(s, hh, d, lang)!;
      expect(line).toContain(amt);
      expect(line).toContain(pt.partnerName);
      expect(rows(s, 'companyCapital')).toEqual([{ y, amount: -pt.playerPut }]);
      // the album still tells the old story whole
      expect(albumMemoryLine(s, hh, lang)).toBeTruthy();
    }
  });

  it('generations: an ordinary story weighs 100/60/30/10/0, an important one never fades, the album keeps both', { timeout: 120_000 }, () => {
    const effect = (ago: number) => {
      const { s, hh } = atMeet();
      const root = hh.decisions[familyMemory(s, hh).source!.index];
      root.gen = s.dynasty.generation - ago;
      const m = familyMemory(s, hh);
      expect(m.weight).toBe(GEN_WEIGHTS[Math.min(ago, 4)]);
      s.pending = null;
      if (!openEvent(s, findEvent(MEET)!.def) || (s.pending as GameState['pending'])?.vars.hh !== hh.id) return { s, hh, d: undefined };
      const b = hh.bond;
      choose(s, 'talk');
      return { s, hh, d: hh.bond - b };
    };
    // talking over an old hurt: 20 at full weight
    expect(effect(1).d).toBe(Math.round(20 * 0.6));
    const g2 = effect(2);
    expect(g2.d).toBe(Math.round(20 * 0.3));
    expect(effect(3).d).toBe(Math.round(20 * 0.1));
    // four generations back: no meeting at all, the album still tells it
    const g4 = effect(4);
    expect(g4.d).toBeUndefined();
    expect(albumMemoryLine(g4.s, g4.hh, 'tr')).toContain('eski bir kırgınlık');
    // an unpaid debt is family history: full weight however old
    const { s, hh } = atMeet();
    const root = hh.decisions[familyMemory(s, hh).source!.index];
    root.gen = s.dynasty.generation - 4;
    root.kind = 'lent';
    hh.claim = { lenderId: s.player.id, y: root.y, principal: root.amt!, remaining: root.amt!, instalment: 1, paidTotal: 0, state: 'open' };
    expect(familyMemory(s, hh)).toMatchObject({ important: true, weight: 1 });
  });

});
