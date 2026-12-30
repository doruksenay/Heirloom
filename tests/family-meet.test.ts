// Not every meeting about an old story is a business offer (Doruk, 2026-12-14, decisions 1, 4 and 5): a reminder, a
// social invitation, a career chance, a romantic meeting or an old feud (base.hh_meet), by trial weights
// (MEETING_MIX); the family's story gives the first impression, the personal tie grows on its own; an ordinary story
// weighs less every generation. engine/family-memory.ts, content/base/family-meet.ts.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { choose } from '../src/engine/game';
import { checkGame } from '../src/platform/save-guard';
import { MEETING_MIX, MEMORY_KINDS, familyMemory, firstImpression, memoryMeeting, meetingKind, romanceFits, type MeetingKind } from '../src/engine/family-memory';
import { albumMemoryLine } from '../src/content/base/family-memory';
import { decisionLine } from '../src/content/base/households';
import { PARTNERSHIPS } from '../src/engine/partnership';
import type { GameState } from '../src/engine/types';
import { MEMORY_RETURN, type Household } from '../src/engine/households';
import { playMemory } from '../scripts/family-memory-demo';
import { measure } from '../scripts/family-meet-mix';

const MIX = { ...MEETING_MIX };
const only = (k: MeetingKind) => Object.assign(MEETING_MIX, { none: 0, business: 0, reminder: 0, social: 0, career: 0, romance: 0, feud: 0, [k]: 100 });
afterAll(() => {
  Object.assign(MEETING_MIX, MIX);
  PARTNERSHIPS.offers = true;
  MEMORY_RETURN.gate = true;
});
// Economy V2.1: each kind's words and answers are checked with every story free to come back; whether and how often a
// story comes back (weight roll, cooldowns, one a life) is tests/econ-v21-memory.test.ts
beforeAll(() => {
  MEMORY_RETURN.gate = false;
});

const cache = new Map<string, GameState>();
/** TR seed 4 (moved again by round 8; 54 before the playtest round 7 fixes: the founder could no longer lend there) / EN seed 48: the heir meets the child of the family the founder answered (`first`), with one kind forced. */
function atMeet(kind: MeetingKind, first: 'refuse' | 'lend' = 'refuse', lang: 'tr' | 'en' = 'tr') {
  const key = `${kind}:${first}:${lang}`;
  if (!cache.has(key)) {
    only(kind);
    PARTNERSHIPS.offers = false;
    try {
      const r = playMemory(lang === 'tr' ? 4 : 48, first, first, 'talk', lang, { stopAt: 'base.hh_meet' });
      cache.set(key, r.s);
    } finally {
      Object.assign(MEETING_MIX, MIX);
      PARTNERSHIPS.offers = true;
    }
  }
  const s: GameState = JSON.parse(JSON.stringify(cache.get(key)!));
  expect(s.pending?.eventId).toBe('base.hh_meet');
  const hh = s.households!.list.find((h) => h.id === s.pending!.vars.hh) as Household;
  return { s, hh };
}

/** Answers with `choice` under the same forced kind (the event re-reads the kind it was opened with). */
function answer(s: GameState, choice: string) {
  choose(s, choice);
}

describe('meetings of many kinds', () => {
  it('the trial weights on real play: the mix says which kind, the story\'s weight says whether; every kind but romance meets', { timeout: 400_000 }, () => {
    // Economy V2.1 (2026-12-17): the "none 50" share of the mix is gone; whether a story comes back is now its weight
    // (the parents' story 60%, GEN_WEIGHTS) and the cooldowns (engine/households.ts MEMORY_RETURN), measured over ten
    // generations in scripts/econ-v2/memory-freq.ts. Here, on the same 30 seeds per language: no 'none' roll, the
    // stories that could meet do meet in part only, and the meetings are of several kinds, not mostly business
    MEMORY_RETURN.gate = true;
    try {
      const r = measure(30, ['tr', 'en']);
      const rolled = Object.entries(r.rolls).filter(([k]) => k.startsWith('fit:'));
      const total = rolled.reduce((a, [, v]) => a + v, 0);
      expect(total).toBeGreaterThan(20);
      expect(r.rolls['fit:none'] ?? 0).toBe(0);
      const all = Object.values(r.fired).reduce((a, x) => a + x, 0);
      expect(all / total).toBeGreaterThan(0.2);
      expect(all / total).toBeLessThan(0.9);
      const fired = Object.keys(r.fired).filter((k) => r.fired[k] > 0);
      expect(fired.length).toBeGreaterThanOrEqual(3);
      // not every meeting is a business offer
      expect((r.fired.business ?? 0) / all).toBeLessThan(0.6);
    } finally {
      MEMORY_RETURN.gate = false;
    }
  });

  for (const [kind, choices] of [
    ['reminder', ['talk', 'brief']],
    ['social', ['go', 'no']],
    ['feud', ['amends', 'firm', 'ignore']],
  ] as [MeetingKind, string[]][])
    it(`${kind}: only its own answers, no money, one decision in the book, and the album says it (TR and EN)`, { timeout: 120_000 }, () => {
      for (const lang of ['tr', 'en'] as const) {
        const first = kind === 'reminder' || kind === 'social' ? 'lend' : 'refuse';
        const { s } = atMeet(kind, first, lang);
        expect(s.pending!.vars.mk).toBe(kind);
        expect(s.pending!.choices.map((c) => c.id)).toEqual(choices);
        for (const ch of choices) {
          const t: GameState = JSON.parse(JSON.stringify(s));
          const h = t.households!.list.find((x) => x.id === t.pending!.vars.hh)!;
          const money = t.player.money;
          const n = h.decisions.length;
          answer(t, ch);
          expect(t.player.money).toBe(money);
          expect(h.decisions).toHaveLength(n + 1);
          const d = h.decisions[n];
          expect(d.kind).toBe('meet');
          expect(d.opt?.startsWith(`${kind}:`)).toBe(true);
          expect(decisionLine(t, h, d, lang)).toContain(d.withName!);
          expect(albumMemoryLine(t, h, lang)).toContain(String(d.y));
          // met once per story per generation
          expect(memoryMeeting(t)?.hh.id).not.toBe(h.id);
        }
      }
    });

  it('a feud needs a hard memory: a grateful family gets a reminder instead; no job, no career chance', { timeout: 120_000 }, () => {
    const { s, hh } = atMeet('reminder', 'lend');
    const m = familyMemory(s, hh);
    expect(m.inherited).toBe('grateful');
    const kid = s.households!.people[String(s.pending!.vars.kid)] ?? s.people[String(s.pending!.vars.kid)]!;
    only('feud');
    try {
      expect(meetingKind(s, hh, m, kid)).toBe('reminder');
      only('career');
      s.player.jobId = null;
      expect(meetingKind(s, hh, m, kid)).toBe('social');
      only('romance');
      if (!romanceFits(s, hh, kid)) expect(meetingKind(s, hh, m, kid)).toBe('social');
    } finally {
      Object.assign(MEETING_MIX, MIX);
    }
  });

  it('the roll is stable: a reload gives the same kind of meeting', { timeout: 120_000 }, () => {
    const { s } = atMeet('social', 'lend');
    const r = checkGame(JSON.parse(JSON.stringify(s)));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const a = memoryMeeting(s);
    const b = memoryMeeting(r.game);
    expect(b?.kind).toBe(a?.kind);
    expect(b?.hh.id).toBe(a?.hh.id);
  });

  it('first impression from the family\'s story, then the personal tie on its own (decision 4)', { timeout: 120_000 }, () => {
    const ref = atMeet('social', 'refuse');
    const lent = atMeet('social', 'lend');
    const imp = (x: { s: GameState; hh: Household }) => {
      const kid = String(x.s.pending!.vars.kid);
      const had = x.s.player.relations.find((r) => r.personId === kid);
      const m = familyMemory(x.s, x.hh, kid);
      answer(x.s, 'go');
      const rel = x.s.player.relations.find((r) => r.personId === kid)!;
      return { had, rel, m };
    };
    const a = imp(ref);
    const b = imp(lent);
    if (!a.had) expect(a.rel.closeness).toBe(Math.min(95, firstImpression(a.m) + 11));
    if (!b.had) expect(b.rel.closeness).toBe(Math.min(95, firstImpression(b.m) + 11));
    // a grateful family's child starts warmer than a hurt one's (the same meeting, the same answer)
    if (!a.had && !b.had) expect(b.rel.closeness).toBeGreaterThan(a.rel.closeness);
    // the family's bond (reputation) and the personal closeness are two numbers
    expect(MEMORY_KINDS).toContain('meet');
  });
});
