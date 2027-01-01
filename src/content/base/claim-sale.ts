import type { Ctx, ForSale } from '../types';
import type { Person } from '../../engine/types';
import { sellClaim } from '../../engine/households';
import { partnershipHousehold, partnershipsOf } from '../../engine/partnership';
import { abl } from '../../i18n/tr-grammar';

/**
 * Money owed to the player, sold to the bank when the player cannot pay their own debt (debt-cascade.ts): a shop loan to
 * a relative, a loan to another household, and the instalments for a shop share sold to the partner's family. The bank
 * pays CLAIM_RATE of what is still owed (it takes the risk and the waiting); from then on the relative owes the bank,
 * so the player gets no more instalments and the claim leaves their wealth. No RNG.
 */
export const CLAIM_RATE = 0.6;
/** Who holds a sibling's shop loan after the sale: no person has this id. */
export const BANK_ID = 'bank';
/** A relative whose debt went to the bank minds it. */
const SOLD_HURT = -5;

function claim(owedEn: string, fromTr: string, remaining: number, close: (c: Ctx) => void): ForSale {
  const value = Math.round(remaining * CLAIM_RATE);
  return {
    what: [`what ${owedEn} owes you (the bank takes it over)`, `${fromTr} alacağını (banka devralır)`],
    value,
    last: true,
    note: [`The bank took over what ${owedEn} owed you. The instalments go there now.`, `${fromTr} alacağını banka devraldı. Taksitler artık oraya ödeniyor.`],
    sell: (c) => {
      close(c);
      c.h.money(value, 'assetSale');
      return value;
    },
  };
}

/** Every open claim of the player, the ones on other families first and the ones on relatives after them. */
export function claimsForSale(c: Ctx): ForSale[] {
  const { s } = c;
  const me = c.p.id;
  const out: ForSale[] = [];
  for (const pt of partnershipsOf(s)) {
    const bo = pt.buyout;
    if (pt.holderId !== me || !bo || bo.payer !== 'partner' || bo.remaining <= 0) continue;
    const name = partnershipHousehold(s, pt)?.name;
    out.push(claim(name ? `the ${name} family` : pt.partnerName, name ? `${name} ailesinden` : abl(pt.partnerName), bo.remaining, () => void (bo.remaining = 0)));
  }
  for (const hh of s.households?.list ?? []) {
    const cl = hh.claim;
    if (cl?.state !== 'open' || cl.lenderId !== me || cl.remaining <= 0 || hh.archived) continue;
    out.push(claim(`the ${hh.name} family`, `${hh.name} ailesinden`, cl.remaining, (x) => sellClaim(x.s, hh)));
  }
  for (const q of Object.values(s.people) as Person[]) {
    const b = q.siblingBusiness;
    if (!b || b.lenderId !== me || b.remaining <= 0 || q.deathYear !== undefined) continue;
    out.push(
      claim(q.firstName, abl(q.firstName), b.remaining, (x) => {
        b.lenderId = BANK_ID;
        b.soldY = x.s.year;
        x.h.closeness(q.id, SOLD_HURT);
      }),
    );
  }
  return out;
}
