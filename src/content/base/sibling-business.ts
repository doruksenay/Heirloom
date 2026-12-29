import type { Ctx, EventDef } from '../types';
import type { Person, SiblingBusiness } from '../../engine/types';
import { stableSeed } from '../../engine/rng';
import { getCountry } from '../../engine/world';
import { dat, gen } from '../../i18n/tr-grammar';

const principal = (c: Ctx) => getCountry(c.p.countryId).costOfLiving;
const asked = (q: Person) => 'sibling_shop_asked:' + q.id;
const siblings = (c: Ctx) => c.h.relatives('sibling').filter(({ person, rel }) =>
  !rel.step && person.id !== c.p.id && !(person.coParentId && c.p.coParentId && person.coParentId !== c.p.coParentId));
/**
 * Everyone who owes the player a shop loan: their brothers and sisters, then an aunt or uncle whose loan the player
 * took over from a parent (family-loan pilot). With no inherited loan this is exactly `siblings`.
 */
const borrowers = (c: Ctx) => [...siblings(c), ...c.h.relatives('aunt').filter(({ person }) => person.siblingBusiness?.lenderId === c.p.id)];
const target = (c: Ctx) => borrowers(c).find(({ person }) => person.id === c.vars.pid)?.person;
const activeLife = (c: Ctx) => !c.s.daily && !c.s.dead && c.p.jailYears === 0;

/** A financial habit tied to the same identity across years, language changes and save/reload. */
export const siblingDisposition = (q: Person): SiblingBusiness['disposition'] =>
  stableSeed(q.id + ':' + q.birthYear + ':repayment') % 3 === 0 ? 'evasive' : 'steadfast';

function needsCapital(c: Ctx, q: Person): boolean {
  const age = c.h.ageOf(q);
  // heirOwnSavings includes earned savings and capital gifts; the gifted flat is included there only if liquidated.
  const assets = c.h.ownSavings(q) + (c.p.home.owned ? 0 : q.invest?.home ?? 0) + (q.estate ?? 0);
  return age >= 20 && age <= 65 && !q.siblingBusiness && !c.h.has(asked(q)) &&
    assets < 2 * principal(c) && assets * 4 <= c.p.money && !c.h.has('abroad:' + q.id);
}

function applicant(c: Ctx): Person | undefined {
  if (!activeLife(c) || c.age < 20 || c.p.money < 5 * principal(c)) return;
  if (c.s.year - (c.p.flags.sibling_shop_offer ?? -Infinity) < 6) return;
  const relatives = siblings(c);
  if (relatives.some(({ person }) => person.siblingBusiness?.lenderId === c.p.id && person.siblingBusiness.remaining > 0)) return;
  return relatives.find(({ person }) => needsCapital(c, person))?.person;
}

function canLend(c: Ctx): boolean {
  const q = target(c);
  return !!q && applicant(c)?.id === q.id && c.vars.amt === principal(c);
}

function markAsked(c: Ctx, q: Person): void {
  c.h.flag(asked(q));
  c.h.flag('sibling_shop_offer');
}

export const siblingBusinessRequest: EventDef = {
  id: 'base.sibling_business', category: 'family', scheduled: true,
  when: (c) => !!applicant(c),
  setup: (c) => { c.vars.pid = applicant(c)?.id ?? ''; c.vars.amt = principal(c); },
  title: (c) => c.t('A loan for a repair shop', 'Tamir dükkânı için borç'),
  text: (c) => {
    const q = target(c);
    if (!q) return '';
    const amount = c.h.fmt(principal(c));
    return c.t(
      'Your sibling ' + q.firstName + ' brings you the lease for a small repair shop. “My savings won’t cover the tools and the first few months. Could you lend me ' + amount + '? I’ll pay you back in instalments.”',
      'Kardeşin ' + q.firstName + ' küçük bir tamir dükkânının kira sözleşmesini getiriyor. “Birikimim aletlere ve ilk birkaç aya yetmiyor. Bana ' + amount + ' borç verir misin? Taksit taksit öderim.”',
    );
  },
  choices: [{
    id: 'lend', label: (c) => c.t('Lend ' + c.h.fmt(principal(c)), c.h.fmt(principal(c)) + ' borç ver'),
    requires: canLend,
    resolve: (c) => {
      const q = target(c);
      if (!q || !canLend(c)) return c.t('The loan did not go ahead.', 'Borç verilmedi.');
      const amount = principal(c);
      lendForShop(c, q, amount);
      c.h.closeness(q.id, 5);
      return c.t('You lent ' + q.firstName + ' ' + c.h.fmt(amount) + '. Half paid for tools and the deposit. The rest stayed in the till for the first months.',
        dat(q.firstName) + ' ' + c.h.fmt(amount) + ' borç verdin. Yarısıyla aletler ve depozito ödendi. Kalanı ilk aylar için dükkânın kasasında duruyor.');
    },
  }, {
    id: 'refuse', label: (c) => c.t('Turn down the loan', 'Borç veremeyeceğini söyle'),
    resolve: (c) => {
      const q = target(c);
      if (!q || c.h.has(asked(q)) || q.siblingBusiness) return '';
      markAsked(c, q);
      c.h.closeness(q.id, -2);
      return c.t(q.firstName + ' folded the lease and took it home.', q.firstName + ' sözleşmeyi katlayıp eve götürdü.');
    },
  }],
};

/** Pays out the loan and opens the shop's books (the request above and the family-loan pilot's first decision). */
export function lendForShop(c: Ctx, q: Person, amount: number): void {
  c.h.money(-amount, 'familyLoanOut');
  q.siblingBusiness = { lenderId: c.p.id, principal: amount, remaining: amount, cash: Math.floor(amount / 2),
    disposition: siblingDisposition(q), state: 'trading', startedYear: c.s.year, lastYear: c.s.year, reviewAfter: c.s.year + 2 };
  markAsked(c, q);
}

/** Marks the request as answered without a loan, so the yearly request never asks the same relative again. */
export const markShopAsked = markAsked;

/** The most the borrower pays in one year. */
export const shopInstalment = (b: SiblingBusiness) => b.instalment ?? Math.ceil(b.principal / 4);

function availableCash(b: SiblingBusiness): number {
  return Math.max(0, b.cash - (b.state === 'failed' ? 0 : Math.round(b.principal * 0.2)));
}

/** All payments come from the borrower, are capped by principal still owed, and are booked once per year. */
function collect(c: Ctx, b: SiblingBusiness): number {
  if (b.lastPaymentYear === c.s.year) return 0;
  const amount = Math.min(b.remaining, b.fromWages ? Infinity : availableCash(b), shopInstalment(b));
  if (amount <= 0) return 0;
  b.cash = Math.max(0, b.cash - amount);
  b.remaining -= amount;
  b.lastPaymentYear = c.s.year;
  b.lastOutcome = 'paid';
  c.h.money(amount, 'familyLoanIn');
  return amount;
}

function receipt(c: Ctx, q: Person, paid: number): string {
  const b = q.siblingBusiness!;
  const name = q.firstName, a = c.h.fmt(paid);
  if (b.remaining === 0) return c.t(name + ' paid the last ' + a + ' of the shop loan.', name + ' dükkân borcunun son ' + a + ' tutarındaki taksidini ödedi.');
  return c.t(name + ' repaid ' + a + '. Still owed: ' + c.h.fmt(b.remaining) + '.', name + ' sana ' + a + ' ödedi. Kalan borç ' + c.h.fmt(b.remaining) + '.');
}

export function siblingBusinessOnYear(c: Ctx): void {
  if (c.s.daily || c.s.dead) return;
  for (const { person: q } of borrowers(c)) {
    const b = q.siblingBusiness;
    if (!b || b.lenderId !== c.p.id || b.lastYear >= c.s.year || b.remaining === 0) continue;
    b.lastYear = c.s.year;
    if (b.state !== 'failed') {
      const demand = stableSeed(q.id + ':' + q.birthYear + ':shop:' + c.s.year) % 100;
      const margin = demand < 30 ? -0.45 : demand < 70 ? 0.20 : 0.45;
      b.cash = Math.max(0, b.cash + Math.round(b.principal * margin));
      if (b.cash === 0) {
        b.state = 'failed';
        c.h.log(c.t(q.firstName + ' closed the repair shop. The money for the last rent is gone. The outstanding loan is ' + c.h.fmt(b.remaining) + '.',
          q.firstName + ' tamir dükkânını kapattı. Son kira da ödenince kasada para kalmadı. Sana hâlâ ' + c.h.fmt(b.remaining) + ' borçlu.'), 'bad');
      } else if (b.state === 'trading' && demand >= 70) {
        b.state = 'growing';
        c.h.log(c.t(q.firstName + ' added a second workbench to keep up with orders.', q.firstName + ' siparişlere yetişmek için dükkâna ikinci bir tezgâh koydu.'), 'good');
      }
    } else if (q.jobId && b.cash < b.remaining) {
      // After closure only someone actually in work can put new earnings aside against this loan.
      b.cash += Math.min(b.remaining - b.cash, Math.round(b.principal * 0.08));
    }
    if ((b.pauseUntil ?? 0) > c.s.year) continue;
    if (!b.fromWages && !availableCash(b)) { b.lastOutcome = 'short'; continue; }
    if (b.disposition === 'evasive') {
      if (b.lastOutcome !== 'refused') c.h.log(c.t(q.firstName + ' had enough for an instalment but told you the money was staying put.',
        q.firstName + ' taksiti karşılayacak parası olduğu halde “O para bende kalacak” dedi.'), 'bad');
      b.lastOutcome = 'refused';
      continue;
    }
    const paid = collect(c, b);
    if (paid) c.h.log(receipt(c, q, paid), 'good');
  }
}

/**
 * A borrower who dies takes the debt along: the claim is worth nothing from that day (familyLoanClaims counts the living
 * only), so the log says so once, under the news of the death. No money moves (playtest round 5, #10).
 */
export function claimClosedByDeath(c: Ctx, q: Person): void {
  const b = q.siblingBusiness;
  if (!b || b.lenderId !== c.p.id || b.remaining <= 0) return;
  const owed = c.h.fmt(b.remaining);
  c.h.log(c.t(q.firstName + ' still owed you ' + owed + ' for the shop. The debt closed with the death; that money is not coming back.',
    gen(q.firstName) + ' sana hâlâ ' + owed + ' dükkân borcu vardı. Borç ölümüyle kapandı; o para artık geri gelmeyecek.'), 'bad');
}

function reviewable(c: Ctx, q: Person): boolean {
  const b = q.siblingBusiness;
  return activeLife(c) && !!b && b.lenderId === c.p.id && b.remaining > 0 && c.s.year >= b.reviewAfter &&
    (b.lastOutcome === 'short' || b.lastOutcome === 'refused');
}
const reviewTarget = (c: Ctx) => borrowers(c).find(({ person }) => reviewable(c, person))?.person;

export const siblingRepayment: EventDef = {
  id: 'base.sibling_repayment', category: 'family', scheduled: true, noRewind: true,
  when: (c) => !!reviewTarget(c),
  setup: (c) => { c.vars.pid = reviewTarget(c)?.id ?? ''; },
  title: (c) => c.t('The unpaid shop loan', 'Ödenmeyen dükkân borcu'),
  text: (c) => {
    const q = target(c), b = q?.siblingBusiness;
    if (!q || !b) return '';
    const situation = b.state === 'failed' ? c.t('The shop has closed.', 'Dükkân kapandı.')
      : b.lastOutcome === 'refused' ? c.t('The shop is taking orders, but no instalment came.', 'Dükkân sipariş alıyor ama taksit gelmedi.')
      : c.t('The takings have barely covered the rent.', 'Hasılat kirayı ancak karşıladı.');
    return c.t(q.firstName + ' still owes you ' + c.h.fmt(b.remaining) + '. ', gen(q.firstName) + ' sana hâlâ ' + c.h.fmt(b.remaining) + ' borcu var. ') + situation;
  },
  choices: [{
    id: 'confront', label: (c) => c.t('Ask for the overdue instalment', 'Geciken taksiti iste'),
    resolve: (c) => {
      const q = target(c);
      if (!q || !reviewable(c, q)) return '';
      const b = q.siblingBusiness!;
      b.reviewAfter = c.s.year + 3;
      const willing = b.disposition === 'steadfast' || borrowers(c).some(({ person, rel }) => person.id === q.id && rel.closeness >= 65);
      c.h.closeness(q.id, -5);
      if (willing) {
        const paid = collect(c, b);
        if (paid) return receipt(c, q, paid);
      }
      return availableCash(b) ? c.t(q.firstName + ' refused to pay. The whole unpaid balance is still on your books.',
        q.firstName + ' parayı vermeyi reddetti. Kalan alacağın olduğu gibi duruyor.')
        : c.t(q.firstName + ' showed you the empty accounts. The debt is still owed.',
          q.firstName + ' sana hesapları gösterdi. Taksiti karşılayacak para yok. Borç duruyor.');
    },
  }, {
    id: 'wait', label: (c) => c.t('Give them three years', 'Üç yıl süre ver'),
    resolve: (c) => {
      const q = target(c);
      if (!q || !reviewable(c, q)) return '';
      const b = q.siblingBusiness!;
      b.pauseUntil = b.reviewAfter = c.s.year + 3;
      c.h.closeness(q.id, 2);
      return c.t('You and ' + q.firstName + ' agreed to revisit the ' + c.h.fmt(b.remaining) + ' in ' + b.reviewAfter + '.',
        q.firstName + ' ile ' + c.h.fmt(b.remaining) + ' tutarındaki borcu ' + b.reviewAfter + ' yılında yeniden konuşmak üzere anlaştınız.');
    },
  }],
};

/** Existing milestones get the first slot. An overdue conversation waits for a free year. */
export function siblingBusinessSchedule(c: Ctx, current: string | null): string | null {
  if (current || !activeLife(c)) return current;
  if (reviewTarget(c)) return siblingRepayment.id;
  const q = applicant(c);
  if (q && c.s.year % 4 === stableSeed(q.id + ':' + q.birthYear + ':ask') % 4) return siblingBusinessRequest.id;
  return null;
}
