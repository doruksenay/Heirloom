import type { Ctx, EventDef } from '../types';
import type { GameState, Person, Player } from '../../engine/types';
import { fmtMoney, makeCtx } from '../../engine/context';
import { getCountry } from '../../engine/world';
import { BASE_JOBS, EDUCATION_RANK, hireableIn, salaryFor, titleFor } from '../../engine/careers';
import { newMortgage } from '../../engine/economy';
import { loanAmounts } from '../../engine/money-story';
import { da, dat, gen, loc, wth } from '../../i18n/tr-grammar';
import { cityName } from '../../engine/places';
import { localizeEn } from '../../i18n/dialect';
import { trHome } from './events-flavour';
import { startStory } from '../../engine/home-story';
import { lendForShop, markShopAsked, shopInstalment } from './sibling-business';

/**
 * Family-loan pilot (Doruk, 2026-12-14). Product question: does a choice made in the first life, lived out by the heir,
 * give the player a concrete reason to carry on with the same family?
 *
 * An optional start next to the normal one: the player is 63, owns a flat with seven years of mortgage left, and a
 * younger brother or sister asks for money to open a repair shop. The loan is the shop loan of the living-NPC work
 * (sibling-business.ts: SiblingBusiness on the borrower, yearly repayments booked as familyLoanIn in the cash ledger).
 * From 65 the player can pass the torch through the Album. At the hand-over (or a death) an open claim
 * passes to the heir with everything else (familyLoanOnInherit), the borrower stays in the heir's family as an aunt or
 * uncle, and one summary (base.fl_heir) says what the heir inherited, which decision it came from and what they can
 * do now: keep the terms or extend them when the loan is open, help out or keep away when it was refused.
 *
 * Nothing here runs or draws a random number unless the family has a pilot record or an inherited shop loan, so the
 * normal game plays exactly as before.
 */

export const FAMILY_LOAN_START_AGE = 63;
/** The heir's age at the start, the borrower's, and the years of mortgage left. */
const HEIR_AGE = 35;
const BORROWER_AGE = 56;
const MORTGAGE_YEARS_LEFT = 7;
/** The age at which the flat was bought, with a mortgage over twenty years. */
const BOUGHT_AT = 50;
/** Savings at the start and the gift an heir can give, in years of the country's cost of living. */
const SAVINGS_COL = 2.2;
const HELP_COL = 0.4;
/** Closeness changes of the heir's two answers (to the aunt or uncle, and to the parent who lent). */
export const HEIR_EFFECTS = {
  collect: { kin: -6, parent: -3 },
  extend: { kin: 10, parent: 4 },
  help: { kin: 15, parent: 3 },
  distance: { kin: -4, parent: 0 },
  thank: { kin: 6, parent: 2 },
} as const;
/** Closeness lost with the brother or sister on a refusal. */
const REFUSE_HURT = -8;

const col = (c: Pick<Ctx, 'p'>) => getCountry(c.p.countryId).costOfLiving;
/** The amount asked: one year of the country's cost of living, as in the sibling-shop request. */
export const familyLoanAmount = (countryId: string) => getCountry(countryId).costOfLiving;

// ---------------------------------------------------------------- the start

/**
 * Turns a newborn family (newGame) into the pilot's starting point: everyone born `FAMILY_LOAN_START_AGE` years
 * earlier, the grandparents gone, a working life, a spouse, an adult child, a younger sibling who needs money and a
 * flat with its mortgage. Called before the goals and the cash ledger are set up. Fixed RNG calls for one seed.
 */
export function setupFamilyLoan(s: GameState): void {
  const p = s.player;
  const shift = FAMILY_LOAN_START_AGE;
  for (const q of Object.values(s.people)) q.birthYear -= shift;
  p.birthYear -= shift;
  const c = makeCtx(s);
  const { h, rng } = c;
  const country = getCountry(p.countryId);
  for (const r of p.relations) {
    const q = s.people[r.personId];
    if (q && (r.kind === 'mother' || r.kind === 'father')) q.deathYear = s.year - rng.int(2, 12);
  }
  // the founding heirloom came to the player long ago
  for (const item of s.dynasty.heirlooms) if (item.holders && !item.holders.includes(p.firstName)) item.holders.push(p.firstName);
  h.flag('founding_handed');
  p.stats.health = rng.int(72, 88);
  p.stats.happiness = rng.int(58, 74);
  // a working life: a steady job from a short list, on its second or third rung
  p.education = p.stats.smarts >= 50 ? 'university' : 'highschool';
  const pool = ['teacher', 'accountant', 'nurse', 'electrician', 'mechanic', 'chef']
    .map((id) => BASE_JOBS.find((j) => j.id === id)!)
    .filter((j) => j && hireableIn(j, p.countryId, p.gender) && EDUCATION_RANK[j.education] <= EDUCATION_RANK[p.education] && j.minSmarts <= p.stats.smarts);
  const job = pool.length ? rng.pick(pool) : BASE_JOBS.find((j) => j.id === 'retail')!;
  p.jobId = job.id;
  p.jobLevel = Math.min(job.titles.length - 1, 2);
  p.jobYears = 24;
  p.jobTitle = titleFor(job, p.jobLevel, s.lang);
  p.lastSalary = salaryFor(job, p.jobLevel, country.wageFactor, p.jobYears);
  ((p.ext ??= {}).econ ??= {}) as Record<string, unknown>;
  (p.ext.econ as { service?: number }).service = 38;
  // the spouse, married 36 years
  const spouse = h.newPerson({ gender: p.gender === 'female' ? 'male' : 'female', age: shift - 2 });
  h.addRelation(spouse, 'spouse', rng.int(70, 85));
  p.relations[p.relations.length - 1].sinceYear = s.year - 36;
  if (!p.achievements.includes('married')) p.achievements.push('married');
  // the adult child who will carry on
  const heir = h.newPerson({ age: HEIR_AGE, lastName: p.lastName });
  heir.coParentId = spouse.id;
  heir.education = 'university';
  const heirJob = BASE_JOBS.filter((j) => !j.eventOnly && !j.partTime && !j.freelance && j.education === 'university' && j.minSmarts <= heir.stats.smarts && hireableIn(j, p.countryId, heir.gender));
  const hj = heirJob.length ? rng.pick(heirJob) : BASE_JOBS.find((j) => j.id === 'retail')!;
  heir.jobId = hj.id;
  heir.jobTitle = titleFor(hj, Math.min(hj.titles.length - 1, 1), s.lang);
  h.addRelation(heir, 'child', rng.int(75, 90));
  p.relations[p.relations.length - 1].sinceYear = heir.birthYear;
  // the younger brother or sister who lost a factory job
  const sib = h.newPerson({ age: BORROWER_AGE, lastName: p.lastName });
  sib.education = 'highschool';
  sib.jobId = null;
  h.addRelation(sib, 'sibling', rng.int(66, 78));
  p.relations[p.relations.length - 1].sinceYear = sib.birthYear;
  // the flat and the mortgage taken at 50 over twenty years, seven of them still to pay
  const value = Math.round(120000 * (country.costOfLiving / 17000));
  p.home = { name: c.t('Flat', 'Daire'), value, owned: true, furniture: [] };
  (p.ext as Record<string, unknown>).house = { tier: 'flat' };
  const loan = newMortgage(Math.round(value * 0.6), BOUGHT_AT, p.countryId);
  loan.yearsLeft = MORTGAGE_YEARS_LEFT;
  loan.balance = loan.payment * MORTGAGE_YEARS_LEFT;
  p.home.loan = loan;
  startStory(p, p.birthYear + BOUGHT_AT);
  p.money = Math.round(country.costOfLiving * SAVINGS_COL);
  (p.ext as Record<string, unknown>).familyLoanPilot = { borrowerId: sib.id, heirId: heir.id };
  // the story so far replaces the birth lines
  p.log = [];
  const kid = heir.gender === 'female' ? ['daughter', 'kızın'] : ['son', 'oğlun'];
  h.log(
    c.t(
      `You are ${shift} and work as ${/^[aeiou]/i.test(p.jobTitle ?? '') ? 'an' : 'a'} ${(p.jobTitle ?? '').toLowerCase()} in ${p.city}. You have been married to ${spouse.firstName} for 36 years; your ${kid[0]} ${heir.firstName} is ${HEIR_AGE}.`,
      `${shift} yaşındasın, ${loc(cityName(p.city, 'tr'))} ${(p.jobTitle ?? '').toLocaleLowerCase('tr')} olarak çalışıyorsun. ${spouse.firstName} ile 36 yıldır evlisin; ${kid[1]} ${heir.firstName} ${HEIR_AGE} yaşında.`,
    ),
    'big',
  );
  h.log(
    c.t(
      `The flat is yours, with ${MORTGAGE_YEARS_LEFT} years of mortgage left at ${h.fmt(loan.payment)} a year. You have ${h.fmt(p.money)} in the bank.`,
      `Daire senin; konut kredisinin ${MORTGAGE_YEARS_LEFT} yılı kaldı, yıllık taksiti ${h.fmt(loan.payment)}. Bankada ${h.fmt(p.money)} birikimin var.`,
    ),
  );
  h.log(
    c.t(
      `From 65 you can pass the torch to ${heir.firstName} in the Album and carry on as your ${kid[0]}.`,
      `65 yaşından itibaren Albüm sekmesinden bayrağı ${dat(heir.firstName)} devredip ${kid[1]} olarak devam edebilirsin.`,
    ),
  );
}

interface PilotExt {
  borrowerId: string;
  heirId: string;
}
const pilotOf = (p: Player): PilotExt | undefined => (p.ext?.familyLoanPilot as PilotExt | undefined) ?? undefined;

// ---------------------------------------------------------------- words

/** "your little brother" / "erkek kardeşin" for the player's sibling. */
function siblingWord(c: Ctx, q: Person): string {
  const f = q.gender === 'female';
  const younger = q.birthYear > c.p.birthYear;
  return c.t(`your ${younger ? 'little ' : 'big '}${f ? 'sister' : 'brother'}`, younger ? (f ? 'kız kardeşin' : 'erkek kardeşin') : f ? 'ablan' : 'ağabeyin');
}

/** "your aunt" / "halan", "teyzen", "amcan", "dayın" for an heir's aunt or uncle on the given parent's side. */
function auntWord(c: Ctx, q: Person, parentFemale: boolean): string {
  const f = q.gender === 'female';
  return c.t(f ? 'your aunt' : 'your uncle', parentFemale ? (f ? 'teyzen' : 'dayın') : f ? 'halan' : 'amcan');
}

const cap = (x: string) => x.charAt(0).toLocaleUpperCase('tr') + x.slice(1);

// ---------------------------------------------------------------- decision 1: the loan

const borrower = (c: Ctx): Person | undefined => {
  const id = pilotOf(c.p)?.borrowerId;
  return id ? c.s.people[id] : undefined;
};
const firstAsk = (c: Ctx) => {
  const q = borrower(c);
  return !!q && q.deathYear === undefined && !q.familyLoan && !q.siblingBusiness && c.p.relations.some((r) => r.personId === q.id && r.kind === 'sibling');
};
const heirName = (c: Ctx) => c.s.people[pilotOf(c.p)?.heirId ?? '']?.firstName ?? '';

export const familyLoanAsk: EventDef = {
  id: 'base.fl_ask',
  category: 'family',
  scheduled: true,
  noRewind: true,
  repeat: 'once_per_dynasty',
  when: firstAsk,
  setup: (c) => {
    c.vars.amt = familyLoanAmount(c.p.countryId);
  },
  title: (c) => c.t('A loan for a repair shop', 'Tamir dükkânı için borç'),
  text: (c) => {
    const q = borrower(c);
    if (!q) return '';
    const amt = Number(c.vars.amt) || familyLoanAmount(c.p.countryId);
    const loan = c.p.home.loan;
    const after = c.p.money - amt;
    const word = siblingWord(c, q);
    const housing = loan
      ? c.t(`Your mortgage: ${c.h.fmt(loan.payment)} a year, ${loan.yearsLeft} years left.`, `Konut kredin: yılda ${c.h.fmt(loan.payment)}, ${loan.yearsLeft} yıl kaldı.`)
      : '';
    return [
      c.t(
        `${cap(word)} ${q.firstName} lost the factory job and wants to open a small repair shop. "Could you lend me ${c.h.fmt(amt)}? I'll pay you back in instalments, ${c.h.fmt(Math.ceil(amt / 4))} a year at most."`,
        `${cap(word)} ${q.firstName} fabrikadaki işini kaybetti, küçük bir tamir dükkânı açmak istiyor. “Bana ${c.h.fmt(amt)} borç verir misin? Taksit taksit öderim, yılda en çok ${c.h.fmt(Math.ceil(amt / 4))}.”`,
      ),
      c.t(`In the bank: ${c.h.fmt(c.p.money)}.`, `Bankada: ${c.h.fmt(c.p.money)}.`),
      housing,
      c.t(`If you lend it, ${c.h.fmt(after)} is left.`, `Borç verirsen ${c.h.fmt(after)} kalır.`),
      c.t(`Whatever you decide passes to ${heirName(c)} with the family.`, `Kararın, aileyle birlikte ${dat(heirName(c))} geçecek.`),
    ]
      .filter(Boolean)
      .join(' ');
  },
  choices: [
    {
      id: 'lend',
      label: (c) => c.t(`Lend ${c.h.fmt(familyLoanAmount(c.p.countryId))}`, `${c.h.fmt(familyLoanAmount(c.p.countryId))} borç ver`),
      requires: (c) => firstAsk(c) && c.p.money >= familyLoanAmount(c.p.countryId),
      requiresLabel: 'Not enough money',
      resolve: (c) => {
        const q = borrower(c);
        if (!q || !firstAsk(c)) return '';
        const amt = familyLoanAmount(c.p.countryId);
        lendForShop(c, q, amt);
        c.h.closeness(q.id, 6);
        q.familyLoan = { decision: 'lent', year: c.s.year, byId: c.p.id, byName: c.p.firstName, amount: amt };
        return c.t(
          `You lent ${q.firstName} ${c.h.fmt(amt)}. Half went on tools and the deposit; the rest stayed in the till for the first months.`,
          `${dat(q.firstName)} ${c.h.fmt(amt)} borç verdin. Yarısı aletlere ve depozitoya gitti, kalanı ilk aylar için dükkânın kasasında duruyor.`,
        );
      },
      tone: 'neutral',
    },
    {
      id: 'refuse',
      label: (c) => c.t('Say no: the mortgage comes first', 'Hayır de: önce konut kredisi'),
      resolve: (c) => {
        const q = borrower(c);
        if (!q || !firstAsk(c)) return '';
        markShopAsked(c, q);
        c.h.closeness(q.id, REFUSE_HURT);
        q.familyLoan = { decision: 'refused', year: c.s.year, byId: c.p.id, byName: c.p.firstName, amount: familyLoanAmount(c.p.countryId) };
        return c.t(
          `You told ${q.firstName} the mortgage had to come first. The shop never opened, and something between you went quiet.`,
          `${dat(q.firstName)} önce konut kredisinin geldiğini söyledin. Dükkân açılmadı ve aranızda bir şey sessizleşti.`,
        );
      },
      tone: 'neutral',
    },
  ],
};

// ---------------------------------------------------------------- the hand-over

/** The relative whose shop loan or pilot story the given player is involved in as lender (or heir). */
function storyPeople(s: GameState, lenderId: string): Person[] {
  return Object.values(s.people).filter(
    (q) => q.deathYear === undefined && ((q.siblingBusiness?.lenderId === lenderId && q.siblingBusiness.remaining > 0) || q.familyLoan?.byId === lenderId),
  );
}

/**
 * Base pack onInherit: an open shop loan the old player gave passes to the heir with everything else (the claim is in
 * kind, like the home: familyLoanInKind), and the borrower joins the heir's family as an aunt or uncle so the heir
 * can see them, deal with them and get paid by them. A pilot story without an open loan (refused, or repaid) brings
 * the aunt or uncle along too. Runs once per hand-over: the claim moves, so a second call finds nothing.
 */
export function familyLoanOnInherit(prev: Player, next: Player, s: GameState): string | undefined {
  const people = storyPeople(s, prev.id);
  if (!people.length) return undefined;
  const prevF = prev.gender === 'female';
  const prevRels = new Map(prev.relations.map((r) => [r.personId, r]));
  for (const q of people) {
    const b = q.siblingBusiness;
    if (b && b.lenderId === prev.id && b.remaining > 0) {
      b.lenderId = next.id;
      b.inheritedFrom = prev.id;
      b.inheritedYear = s.year;
    }
    if (q.familyLoan) {
      q.familyLoan.heirId = next.id;
      q.familyLoan.heirYear = s.year;
    }
    if (q.id !== next.id && !next.relations.some((r) => r.personId === q.id)) {
      const was = prevRels.get(q.id)?.closeness ?? 50;
      next.relations.push({ personId: q.id, kind: 'aunt', closeness: Math.max(0, Math.min(100, Math.round(was * 0.8))), sinceYear: next.birthYear, side: prevF ? 'mother' : 'father' });
    }
  }
  return undefined;
}

/** The open claim of the current player against relatives (outstanding principal). Counts as wealth, in kind. */
export function familyLoanClaims(s: GameState): number {
  let sum = 0;
  for (const q of Object.values(s.people)) {
    const b = q.siblingBusiness;
    if (b && b.lenderId === s.player.id && b.remaining > 0 && q.deathYear === undefined) sum += b.remaining;
  }
  return sum;
}

/** Whom the heir summary is about: a relative whose matter this player took over this year and has not answered. */
function heirTarget(s: GameState): Person | undefined {
  const me = s.player.id;
  return Object.values(s.people).find(
    (q) =>
      q.deathYear === undefined &&
      // the bank holds a sold claim: nothing to take over
      q.siblingBusiness?.soldY === undefined &&
      s.player.relations.some((r) => r.personId === q.id) &&
      ((q.familyLoan?.heirId === me && !q.familyLoan.heirChoice) || (!q.familyLoan && q.siblingBusiness?.lenderId === me && q.siblingBusiness.inheritedYear === s.year && q.siblingBusiness.remaining > 0)),
  );
}

/** Base pack afterInherit: the summary opens straight after the hand-over when there is a matter to take over. */
export const familyLoanAfterInherit = (s: GameState): string | null => (heirTarget(s) ? familyLoanHeir.id : null);

type HeirState = 'open' | 'refused' | 'closed';
const heirState = (q: Person | undefined): HeirState | undefined => {
  if (!q) return undefined;
  if (q.siblingBusiness && q.siblingBusiness.remaining > 0) return 'open';
  return q.familyLoan?.decision === 'refused' ? 'refused' : 'closed';
};
const heirPerson = (c: Ctx) => (c.vars.pid ? c.s.people[String(c.vars.pid)] : undefined);
/** The parent (or grandparent) who made the first decision, when they are on record. */
const decider = (c: Ctx, q: Person) => {
  const id = q.familyLoan?.byId ?? q.siblingBusiness?.inheritedFrom;
  return id ? c.s.people[id] : undefined;
};
const kinOf = (c: Ctx, q: Person) => {
  const d = decider(c, q);
  return auntWord(c, q, d ? d.gender === 'female' : c.p.relations.find((r) => r.personId === q.id)?.side === 'mother');
};
const parentWord = (c: Ctx, d: Person | undefined) => {
  if (!d) return c.t('the family', 'aile');
  const rel = c.p.relations.find((r) => r.personId === d.id);
  const f = d.gender === 'female';
  if (rel?.kind === 'grandparent') return c.t(f ? 'your grandmother' : 'your grandfather', f ? (rel.side === 'mother' ? 'anneannen' : 'babaannen') : 'deden');
  return c.t(f ? 'your mother' : 'your father', f ? 'annen' : 'baban');
};

function inheritedLine(c: Ctx, q: Person): string {
  const p = c.p;
  const parts: string[] = [c.t(`${c.h.fmt(p.money)} in the bank`, `bankada ${c.h.fmt(p.money)}`)];
  if (p.home.owned) {
    const owed = p.home.loan ? loanAmounts(p.home.loan, c.h.fmt) : ['', ''];
    parts.push(
      p.home.loan
        ? c.t(`the family flat with its mortgage (${owed[0]}; ${c.h.fmt(p.home.loan.payment)} a year, ${p.home.loan.yearsLeft} years)`, `kredili aile dairesi (${owed[1]}; yılda ${c.h.fmt(p.home.loan.payment)}, ${p.home.loan.yearsLeft} yıl)`)
        : c.t('the family flat, paid off', 'borcu bitmiş aile dairesi'),
    );
  }
  const b = q.siblingBusiness;
  if (b && b.remaining > 0)
    parts.push(c.t(`a claim of ${c.h.fmt(b.remaining)} on ${kinOf(c, q)} ${q.firstName}'s shop`, `${kinOf(c, q)} ${gen(q.firstName)} dükkânından ${c.h.fmt(b.remaining)} alacak`));
  const last = parts.pop()!;
  const list = parts.length ? c.t(`${parts.join(', ')} and ${last}`, `${parts.join(', ')} ve ${last}`) : last;
  return c.t(`Now in your hands: ${list}.`, `Şimdi elinde: ${list}.`);
}

function originLine(c: Ctx, q: Person): string {
  const d = decider(c, q);
  const who = parentWord(c, d);
  const name = d?.firstName ?? q.familyLoan?.byName ?? '';
  const year = q.familyLoan?.year ?? q.siblingBusiness?.startedYear ?? c.s.year;
  const b = q.siblingBusiness;
  if (b) {
    const paid = b.principal - b.remaining;
    const shop = b.state === 'failed' ? c.t('The shop has closed.', 'Dükkân kapandı.') : b.state === 'growing' ? c.t('The shop is growing.', 'Dükkân büyüyor.') : c.t('The shop is open.', 'Dükkân açık.');
    const paidLine =
      b.remaining === 0
        ? c.t(`It has been repaid in full.`, `Borcun tamamı ödendi.`)
        : paid > 0
          ? c.t(`${c.h.fmt(paid)} has come back so far.`, `Şimdiye kadar ${c.h.fmt(paid)} geri döndü.`)
          : c.t('Nothing has come back yet.', 'Henüz hiçbir şey geri dönmedi.');
    return c.t(
      `It goes back to ${year}, when ${who} ${name} lent ${q.firstName} ${c.h.fmt(b.principal)} for a repair shop. ${paidLine} ${shop}`,
      `Bu, ${who} ${gen(name)} ${year} yılında ${dat(q.firstName)} tamir dükkânı için ${c.h.fmt(b.principal)} borç vermesinden doğdu. ${paidLine} ${shop}`,
    );
  }
  return c.t(
    `In ${year}, ${who} ${name} turned down ${q.firstName}'s request for a shop loan. The shop never opened, and the two have kept their distance since.`,
    `${year} yılında ${who} ${name}, ${gen(q.firstName)} dükkân için istediği borcu vermedi. Dükkân hiç açılmadı ve o günden beri aralarında bir mesafe var.`,
  );
}

function optionsLine(c: Ctx, q: Person): string {
  const st = heirState(q);
  const b = q.siblingBusiness;
  if (st === 'open' && b) {
    const now = shopInstalment(b);
    const ext = Math.ceil(b.principal / 8);
    // the shop has closed: what comes back now is a little put aside from a wage, if any (T5-11)
    if (b.state === 'failed')
      return c.t(
        `Your call: keep the terms (the shop is closed, so only what ${q.firstName} can put aside comes back, some years nothing, and ${q.firstName} feels pressed) or extend them (${c.h.fmt(ext)} every year from ${q.firstName}'s wages, slower but sure, and goodwill in the family).`,
        `Karar senin: şartları koru (dükkân kapandığı için yalnız ${gen(q.firstName)} kenara koyabildiği gelir, bazı yıl hiç gelmez, ${da(q.firstName)} sıkışır) ya da vadeyi uzat (her yıl ${gen(q.firstName)} maaşından ${c.h.fmt(ext)}; yavaş ama düzenli, aile içinde de gönül kazanırsın).`,
      );
    return c.t(
      `Your call: keep the terms (up to ${c.h.fmt(now)} a year when the shop can pay, nothing in a bad year, and ${q.firstName} feels pressed) or extend them (${c.h.fmt(ext)} every year from ${q.firstName}'s wages, slower but sure, and goodwill in the family).`,
      `Karar senin: şartları koru (dükkân kazandıkça yılda en çok ${c.h.fmt(now)}, kötü yılda hiç gelmez, ${da(q.firstName)} sıkışır) ya da vadeyi uzat (her yıl ${gen(q.firstName)} maaşından ${c.h.fmt(ext)}; yavaş ama düzenli, aile içinde de gönül kazanırsın).`,
    );
  }
  if (st === 'refused')
    return c.t(
      `Your call: help ${q.firstName} with ${c.h.fmt(Math.round(col(c) * HELP_COL))} as a gift, or keep your distance and your money.`,
      `Karar senin: ${dat(q.firstName)} ${c.h.fmt(Math.round(col(c) * HELP_COL))} hediye ederek destek ol ya da mesafeni ve paranı koru.`,
    );
  return c.t(`The account is settled. How do you want to keep it with ${q.firstName}?`, `Hesap kapandı. ${wth(q.firstName)} aranı nasıl tutmak istersin?`);
}

const heirIs = (st: HeirState) => (c: Ctx) => heirState(heirPerson(c)) !== st;

function applyHeir(c: Ctx, q: Person, choice: keyof typeof HEIR_EFFECTS, gift?: number): void {
  const e = HEIR_EFFECTS[choice];
  const start = { remaining: q.siblingBusiness?.remaining ?? 0, ...(gift ? { gift } : {}) };
  c.h.closeness(q.id, e.kin);
  const d = decider(c, q);
  if (d && e.parent) c.h.closeness(d.id, e.parent);
  if (q.familyLoan) {
    q.familyLoan.heirChoice = choice;
    q.familyLoan.heirStart = start;
  } else
    q.familyLoan = {
      decision: 'lent',
      year: q.siblingBusiness?.startedYear ?? c.s.year,
      byId: q.siblingBusiness?.inheritedFrom ?? '',
      byName: d?.firstName ?? '',
      amount: q.siblingBusiness?.principal,
      heirId: c.p.id,
      heirYear: c.s.year,
      heirChoice: choice,
      heirStart: start,
    };
}

export const familyLoanHeir: EventDef = {
  id: 'base.fl_heir',
  category: 'family',
  scheduled: true,
  noRewind: true,
  repeat: 'contextual',
  when: (c) => !!heirTarget(c.s),
  setup: (c) => {
    c.vars.pid = heirTarget(c.s)?.id ?? '';
  },
  title: (c) => c.t('What you inherited', 'Devraldıkların'),
  text: (c) => {
    const q = heirPerson(c);
    if (!q) return '';
    return [inheritedLine(c, q), originLine(c, q), optionsLine(c, q)].join(' ');
  },
  choices: [
    {
      id: 'collect',
      label: (c) => c.t('Keep the terms', 'Şartları koru'),
      hidden: heirIs('open'),
      resolve: (c) => {
        const q = heirPerson(c);
        const b = q?.siblingBusiness;
        if (!q || !b || b.remaining <= 0 || q.familyLoan?.heirChoice) return '';
        applyHeir(c, q, 'collect');
        if (b.state === 'failed')
          return c.t(
            `You told ${q.firstName} the terms stay as they were: ${c.h.fmt(b.remaining)} is still owed, shop or no shop. ${q.firstName} nodded, without a smile.`,
            `${dat(q.firstName)} şartların aynı kaldığını söyledin: dükkân kapansa da ${c.h.fmt(b.remaining)} borç duruyor. ${q.firstName} başını salladı, gülümsemedi.`,
          );
        return c.t(
          `You told ${q.firstName} the terms stay as they were: up to ${c.h.fmt(shopInstalment(b))} a year until the ${c.h.fmt(b.remaining)} is paid. ${q.firstName} nodded, without a smile.`,
          `${dat(q.firstName)} şartların aynı kaldığını söyledin: ${c.h.fmt(b.remaining)} bitene kadar yılda en çok ${c.h.fmt(shopInstalment(b))}. ${q.firstName} başını salladı, gülümsemedi.`,
        );
      },
    },
    {
      id: 'extend',
      label: (c) => c.t('Extend the term', 'Vadeyi uzat'),
      hidden: heirIs('open'),
      resolve: (c) => {
        const q = heirPerson(c);
        const b = q?.siblingBusiness;
        if (!q || !b || b.remaining <= 0 || q.familyLoan?.heirChoice) return '';
        b.instalment = Math.ceil(b.principal / 8);
        // renegotiated terms the borrower can afford: paid every year from wages, never refused, no overdue talk
        b.disposition = 'steadfast';
        b.fromWages = true;
        delete b.pauseUntil;
        b.reviewAfter = c.s.year + 2;
        applyHeir(c, q, 'extend');
        return c.t(
          `You halved the instalments: ${c.h.fmt(b.instalment)} a year for the ${c.h.fmt(b.remaining)} still owed. ${q.firstName} hugged you at the door.`,
          `Taksitleri yarıya indirdin: kalan ${c.h.fmt(b.remaining)} için yılda ${c.h.fmt(b.instalment)}. ${q.firstName} kapıda sana sarıldı.`,
        );
      },
      tone: 'good',
    },
    {
      id: 'help',
      label: (c) => c.t(`Give ${c.h.fmt(Math.round(col(c) * HELP_COL))}`, `${c.h.fmt(Math.round(col(c) * HELP_COL))} destek ol`),
      hidden: heirIs('refused'),
      requires: (c) => c.p.money >= Math.round(col(c) * HELP_COL),
      requiresLabel: 'Not enough money',
      resolve: (c) => {
        const q = heirPerson(c);
        if (!q || q.familyLoan?.heirChoice) return '';
        const gift = Math.round(col(c) * HELP_COL);
        c.h.money(-gift, 'family');
        applyHeir(c, q, 'help', gift);
        return c.t(
          `You gave ${q.firstName} ${c.h.fmt(gift)}, no strings. "Your ${decider(c, q)?.gender === 'female' ? 'mother' : 'father'} would not," ${q.firstName} said, and then: "Thank you."`,
          `${dat(q.firstName)} karşılıksız ${c.h.fmt(gift)} verdin. “${decider(c, q)?.gender === 'female' ? 'Annen' : 'Baban'} vermezdi,” dedi ${q.firstName}, sonra ekledi: “Sağ ol.”`,
        );
      },
      tone: 'good',
    },
    {
      id: 'distance',
      label: (c) => c.t('Keep your distance', 'Mesafeni koru'),
      hidden: (c) => heirState(heirPerson(c)) === 'open',
      resolve: (c) => {
        const q = heirPerson(c);
        if (!q || q.familyLoan?.heirChoice) return '';
        applyHeir(c, q, 'distance');
        return c.t(`You left things with ${q.firstName} as they were. The family met at holidays, politely.`, `${wth(q.firstName)} aranı olduğu gibi bıraktın. ${trHome(c) ? 'Bayramlarda' : 'Özel günlerde'} görüşüldü, kibarca.`);
      },
    },
    {
      id: 'thank',
      label: (c) => c.t('Invite them to dinner', 'Yemeğe davet et'),
      hidden: heirIs('closed'),
      resolve: (c) => {
        const q = heirPerson(c);
        if (!q || q.familyLoan?.heirChoice) return '';
        applyHeir(c, q, 'thank');
        return c.t(`${q.firstName} came to dinner and told the story of the shop from the start.`, `${q.firstName} yemeğe geldi ve dükkânın hikâyesini en baştan anlattı.`);
      },
      tone: 'good',
    },
  ],
};

// ---------------------------------------------------------------- the heir's first year, and the family story

/**
 * Base pack onYear (after the shop's own year): the first year-end after the heir's answer writes what that answer
 * led to, once (heirOutcome). From then on the family story card can be made; it reads only this record and the
 * people, so a reloaded save makes the same card. No random numbers.
 */
export function familyLoanOnYear(c: Ctx): void {
  const me = c.p.id;
  for (const q of Object.values(c.s.people)) {
    const st = q.familyLoan;
    if (!st || q.siblingBusiness?.soldY !== undefined || st.heirId !== me || !st.heirChoice || st.heirOutcome || st.heirYear === undefined || c.s.year <= st.heirYear) continue;
    const b = q.siblingBusiness;
    const start = st.heirStart?.remaining ?? b?.remaining ?? 0;
    const remaining = b?.remaining ?? 0;
    st.heirOutcome = {
      year: c.s.year,
      paid: Math.max(0, start - remaining),
      remaining,
      closed: st.decision === 'lent' && remaining === 0,
      ...(b ? { shop: b.state } : {}),
      closeness: c.p.relations.find((r) => r.personId === q.id)?.closeness ?? 0,
    };
    c.h.log(
      c.t(`A year since you took over the matter with ${q.firstName}. Your family story card is ready to share.`, `${wth(q.firstName)} ilgili kararının üzerinden bir yıl geçti. Aile hikâyesi kartın paylaşılmaya hazır.`),
      'good',
    );
  }
}

/** Which of the pilot's endings a story shows (analytics and the card's tag). */
export type FamilyStoryOutcome = 'lent_collect' | 'lent_extend' | 'repaid' | 'refused_help' | 'refused_distance';

export interface FamilyStory {
  outcome: FamilyStoryOutcome;
  familyName: string;
  /** The generation that decided first and the heir's. */
  generation: { first: number; heir: number };
  deciderId?: string;
  heirId: string;
  kinId: string;
  /** First names, for the portrait labels. */
  names: { decider: string; heir: string; kin: string };
  /** The relation word of the aunt or uncle to the heir ("Teyze", "Uncle"). */
  kinWord: string;
  /** The two sentences: the first generation's decision, and what the heir lived. */
  first: string;
  heir: string;
  /** The ending in two or three words ("Vade uzatıldı"). */
  tag: string;
  /** Short facts under the story: money back and still owed, closeness. */
  facts: string[];
  year: number;
}

/** The relative whose story this player can tell, once the heir's first year is written. */
export function familyStoryPerson(s: GameState): Person | undefined {
  return Object.values(s.people).find((q) => q.familyLoan?.heirId === s.player.id && !!q.familyLoan.heirOutcome && q.siblingBusiness?.soldY === undefined);
}

/**
 * The family story card's words, from the game itself: the first generation's answer to the shop loan (lent or not)
 * and the heir's first year after their own answer (kept the terms, extended them, paid off, helped, kept away). In
 * the save's language. Null until the heir's first year is over.
 */
export function familyStory(s: GameState): FamilyStory | null {
  const q = familyStoryPerson(s);
  const st = q?.familyLoan;
  const o = st?.heirOutcome;
  if (!q || !st || !o || !st.heirChoice || st.heirYear === undefined) return null;
  const p = s.player;
  // third person on a card for strangers: names, never "annen" (Ctx.t would turn a parent's name into a kin word)
  const tt = (en: string, tr: string) => (s.lang === 'tr' ? tr : localizeEn(en, p.countryId));
  const money = (n: number) => fmtMoney(n, p.countryId, s.lang);
  const d = s.people[st.byId];
  const by = d?.firstName ?? st.byName;
  const heir = p.firstName;
  const kin = q.firstName;
  const f = q.gender === 'female';
  const older = !!d && q.birthYear < d.birthYear;
  const sib = older ? (f ? ['older sister', 'ablası'] : ['older brother', 'ağabeyi']) : f ? ['sister', 'kız kardeşi'] : ['brother', 'kardeşi'];
  const amount = st.amount ?? q.siblingBusiness?.principal ?? familyLoanAmount(p.countryId);
  const first =
    st.decision === 'lent'
      ? tt(`In ${st.year}, ${by} lent their ${sib[0]} ${kin} ${money(amount)} to open a repair shop.`, `${st.year} yılında ${by}, ${sib[1]} ${dat(kin)} tamir dükkânı açması için ${money(amount)} borç verdi.`)
      : tt(`In ${st.year}, ${by} would not lend ${kin} ${money(amount)} for a repair shop: the mortgage came first.`, `${st.year} yılında ${by}, ${sib[1]} ${dat(kin)} dükkân için ${money(amount)} borç vermedi: önce konut kredisi geldi.`);
  // the story as it stands today (a later share tells the later truth); a save reloaded tells the same one
  const b = q.siblingBusiness;
  const closeness = p.relations.find((r) => r.personId === q.id)?.closeness ?? o.closeness;
  const start = st.heirStart?.remaining ?? 0;
  const remaining = b?.remaining ?? 0;
  const paid = Math.max(0, start - remaining);
  const warm = closeness >= 65;
  const cold = closeness < 45;
  const since = st.heirYear;
  const ch = st.heirChoice;
  let outcome: FamilyStoryOutcome;
  let line: string;
  let tag: string;
  if (st.decision === 'refused') {
    const gift = st.heirStart?.gift ?? 0;
    if (ch === 'help') {
      outcome = 'refused_help';
      tag = tt('Not lent · helped later', 'Borç verilmedi · sonra destek');
      line = warm
        ? tt(`${heir} gave ${money(gift)} anyway, and ${kin} is back at the family table.`, `${heir} yine de ${money(gift)} destek oldu ve ${kin} yeniden aile sofrasında.`)
        : tt(`${heir} gave ${money(gift)} anyway, and the door between them opened a crack.`, `${heir} yine de ${money(gift)} destek oldu; aradaki kapı biraz aralandı.`);
    } else {
      outcome = 'refused_distance';
      tag = tt('Not lent', 'Borç verilmedi');
      line = tt(`${heir} kept their distance too: ${kin} and the family meet only at holidays.`, `${da(heir)} mesafesini korudu: ${kin} ile aile yalnızca ${trHome({ p, s }) ? 'bayramlarda' : 'özel günlerde'} görüşüyor.`);
    }
  } else if (remaining === 0) {
    outcome = 'repaid';
    tag = tt('Repaid in full', 'Borç kapandı');
    const last = b?.lastPaymentYear ?? o.year;
    line =
      start === 0
        ? tt(`The shop paid it all back before ${heir} took over, and ${kin} still tells the story at family dinners.`, `Dükkân borcun tamamını ${heir} devralmadan ödedi; ${kin} bu hikâyeyi hâlâ aile yemeklerinde anlatıyor.`)
        : ch === 'extend'
          ? tt(`${heir} extended the term, and in ${last} the last instalment came in: the debt is closed. The heir collected ${money(paid)}.`, `${heir} vadeyi uzattı ve ${last} yılında son taksit geldi: borç kapandı. Varis ${money(paid)} tahsil etti.`)
          : tt(`${heir} kept the terms, and in ${last} the last instalment came in: the debt is closed. The heir collected ${money(paid)}.`, `${heir} şartları korudu ve ${last} yılında son taksit geldi: borç kapandı. Varis ${money(paid)} tahsil etti.`);
  } else if (ch === 'extend') {
    outcome = 'lent_extend';
    tag = tt('Term extended', 'Vade uzatıldı');
    line = tt(
      `${heir} extended the term and ${warm ? 'family ties grew stronger' : 'the family breathes easier'}. Since ${since} the heir has collected ${money(paid)} from ${kin}'s wages; ${money(remaining)} is still to go.`,
      `${heir} vadeyi uzattı ve aile ${warm ? 'bağları güçlendi' : 'rahat bir nefes aldı'}. Varis ${since} yılından beri ${gen(kin)} maaşından ${money(paid)} tahsil etti, ${money(remaining)} kaldı.`,
    );
  } else {
    outcome = 'lent_collect';
    tag = tt('Terms kept', 'Şartlar korundu');
    line =
      paid > 0
        ? tt(
            `${heir} kept the terms${cold ? `, but ${kin} no longer smiles at family dinners` : ''}. Since ${since} the heir has collected ${money(paid)}; ${money(remaining)} is still owed.`,
            `${heir} şartları korudu${cold ? `; ama ${kin} artık aile yemeklerinde gülümsemiyor` : ''}. Varis ${since} yılından beri ${money(paid)} tahsil etti, ${money(remaining)} hâlâ alacak.`,
          )
        : tt(
            `${heir} kept the terms, but ${b?.state === 'failed' ? 'the shop had closed' : 'the shop could not pay'}: since ${since} the heir has collected nothing, and ${money(remaining)} is still owed.`,
            `${heir} şartları korudu ama ${b?.state === 'failed' ? 'dükkân kapanmıştı' : 'dükkân ödeyemedi'}: varis ${since} yılından beri hiçbir şey tahsil edemedi, ${money(remaining)} hâlâ alacak.`,
          );
  }
  const facts: string[] = [];
  // what the heir really collected (repayments since the hand-over), never a family total (Doruk, 2026-12-14)
  if (st.decision === 'lent')
    facts.push(
      remaining > 0
        ? paid === 0
          ? tt(`The heir has collected nothing · still owed: ${money(remaining)}`, `Varis hiçbir şey tahsil edemedi · kalan: ${money(remaining)}`)
          : tt(`The heir collected ${money(paid)} · still owed: ${money(remaining)}`, `Varis ${money(paid)} tahsil etti · kalan: ${money(remaining)}`)
        : start === 0
          ? tt('Repaid before the heir took over', 'Borç varis devralmadan kapandı')
          : tt(`The heir collected ${money(paid)} · nothing owed`, `Varis ${money(paid)} tahsil etti · borç kalmadı`),
    );
  else if (st.heirStart?.gift) facts.push(tt(`Given in ${since}: ${money(st.heirStart.gift)}`, `${since} yılında verilen destek: ${money(st.heirStart.gift)}`));
  facts.push(tt(`Closeness with ${kin}: ${closeness}/100`, `${kin} ile yakınlık: ${closeness}/100`));
  const fromMother = d ? d.gender === 'female' : p.relations.find((r) => r.personId === q.id)?.side === 'mother';
  const kinWord = s.lang === 'tr' ? (fromMother ? (f ? 'Teyze' : 'Dayı') : f ? 'Hala' : 'Amca') : f ? 'Aunt' : 'Uncle';
  return {
    outcome,
    familyName: s.dynasty.familyName,
    generation: { first: Math.max(1, s.dynasty.generation - 1), heir: s.dynasty.generation },
    deciderId: d?.id,
    heirId: p.id,
    kinId: q.id,
    names: { decider: by, heir, kin },
    kinWord,
    first,
    heir: line,
    tag,
    facts,
    year: s.year,
  };
}
