import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { continueAsChild, estateSettlement, finishLife, heirCards, newGame, passTorch } from '../src/engine/game';
import { makeCtx } from '../src/engine/context';
import { cashStatements } from '../src/engine/cash-ledger';
import { homeEquity } from '../src/engine/economy';
import { packNetWorth } from '../src/content/registry';
import { breakdownRows } from '../src/ui/EstateBreakdown';
import { buy, priceOf, propOf, propertyTaxOf } from '../src/content/property/holdings';
import type { GameState, Lang, Person } from '../src/engine/types';

// Playtest round 7, #54 (S4-01): the heir card, the log and the table named the cash before the tax on the property.

const family = (lang: Lang, cash: number, trust = 0, kids = 2): { s: GameState; heir: Person } => {
  const s = newGame(
    { firstName: 'Ada', lastName: 'Kaya', gender: 'female', countryId: lang === 'tr' ? 'tr' : 'de', city: lang === 'tr' ? 'Mersin' : 'Berlin', seed: 7 },
    { entitlements: ['pack.property'], settings: { themeId: 'evening', adultContent: false, sound: false, language: lang } },
  );
  s.pending = null;
  s.player.birthYear = s.year - 70;
  s.player.stats.health = 85;
  const c = makeCtx(s);
  const people = Array.from({ length: kids }, (_, i) => {
    const q = c.h.newPerson({ age: 42 - i, gender: 'male', lastName: 'Kaya' });
    q.jobId = 'teacher';
    c.h.addRelation(q, 'child', 80 - i);
    return q;
  });
  s.player.money = 20 * priceOf(s.player, 'flat2');
  for (const id of ['flat2', 'shop', 'summer'] as const) buy(c, id);
  if (trust) propOf(s.player).trust = trust;
  s.player.money = cash;
  return { s, heir: people[0] };
};

const cases: [string, number, number, number][] = [
  ['the cash pays the tax', 30, 0, 1],
  ['two children, the cash pays the tax', 30, 0, 2],
  ['property is sold for the tax', 0.1, 0, 1],
  ['no cash at all, two children', 0, 0, 2],
  ['a debt and property', -0.5, 0, 1],
  ['a family trust on top', 3, 1, 1],
];

describe('an estate with property: the cash shown is the cash in the Bank', () => {
  for (const lang of ['tr', 'en'] as Lang[])
    for (const mode of ['death', 'handover'] as const)
      for (const [name, cashX, trustX, kids] of cases)
        it(`${lang}, ${mode}: ${name}`, () => {
          const unit = priceOf({ countryId: lang === 'tr' ? 'tr' : 'de' }, 'flat');
          const { s, heir } = family(lang, Math.round(cashX * unit), Math.round(trustX * unit), kids);
          const due = propertyTaxOf(s.player);
          expect(due).toBeGreaterThan(0);
          let preview;
          if (mode === 'handover') {
            preview = estateSettlement(s, heir.id);
            passTorch(s, heir.id);
          } else {
            s.player.deathCause = 'old age';
            finishLife(s);
          }
          const card = heirCards(s).find((x) => x.person.id === heir.id)!;
          if (preview) expect(card.settlement).toEqual(preview);
          continueAsChild(s, heir.id);
          const st = s.player.inheritance!;
          // card = Bank = table = statement
          expect(s.player.money).toBe(card.money);
          expect(st.cashShare).toBe(card.settlement.cashShare);
          expect(Math.abs(st.actual! - st.netWorth)).toBeLessThanOrEqual(1);
          expect(Math.round(s.player.money + homeEquity(s.player.home) + packNetWorth(s))).toBe(st.actual);
          const rows = breakdownRows(st);
          expect(rows.filter((r) => r.sum && !r.total).reduce((a, r) => a + r.amount, 0)).toBe(st.netWorth);
          expect(rows.find((r) => r.key === 'propTax')!.amount).toBe(-due);
          const inherited = cashStatements(s)[0].rows.find((r) => r.key === 'inheritance' || r.key === 'handover')?.amount ?? 0;
          expect(inherited).toBe(st.cashShare + st.debt);
          // the books still close
          const sib = st.siblings.reduce((a, x) => a + x.amount, 0);
          const rhs = st.tax + st.packTax + (st.propSaleCost ?? 0) + sib + st.heirPart + (mode === 'handover' ? st.kept : 0);
          expect(Math.abs(st.parentNetWorth + st.writtenOff + st.clawback - rhs)).toBeLessThanOrEqual(st.ways + 1);
          if (cashX <= 0.1) expect(rows.some((r) => r.key === 'propSold' && r.amount > 0)).toBe(true);
          const line = s.player.log.find((l) => /^(You inherited|Sana )/.test(l.text) && /miras kaldı|inherited/.test(l.text));
          if (mode === 'death' && st.cashShare > 0) expect(line!.text).toContain(makeCtx(s).h.fmt(st.cashShare));
        });
});
