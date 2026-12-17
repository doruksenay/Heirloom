/**
 * Economy V2.1 · interface (P2, Doruk: "banka kredisi reddinde sebep anlaşılsın"): why a bank says no, in plain words and
 * with the numbers the bank used. Pure readers of the same tests the offers use (activities-home.ts homePurchaseQuote and
 * economy.ts canBorrow for a home, street-cars.ts carLoanQuote for a car, shop-owner.ts bankable for a business loan);
 * nothing here changes a save or draws from the RNG. Each returns [English, Turkish] or undefined when nothing is refused.
 */
import type { Ctx } from '../types';
import { getCountry } from '../../engine/world';
import { salaryFor } from '../../engine/careers';
import { MORTGAGE_MAX_SHARE, NET_PAY, creditIncome, mortgagePayoff, newMortgage } from '../../engine/economy';
import { econOf } from '../../engine/econ-status';
import { currentTier, homeTier, type HomeTier } from '../../engine/home';
import { CAR_LOAN_MAX_SHARE, type CarLoanQuote } from './street-cars';
import { BUY_COST, MIN_DOWN } from './activities-home';
import { pctPoss, pctPossAcc } from '../../i18n/tr-grammar';

type Pair = [string, string];
const pct = (x: number) => Math.round(x * 100);

/** Next year's salary, the way activities-home.ts reads it for a mortgage (seniority raises included). */
const salaryOf = (c: Ctx) => {
  const job = c.h.job();
  return job ? salaryFor(job, c.p.jobLevel, getCountry(c.p.countryId).wageFactor, c.p.jobYears) : 0;
};

/** The income a bank counts, in words: take-home pay and what a business, rent or dividends pay home (economy.ts creditIncome). */
function incomeWords(c: Ctx, take: number, other: number): Pair {
  const f = c.h.fmt;
  if (take > 0 && other > 0) return [`${f(take)} take-home pay and ${f(other)} from your business, rent or investments`, `${f(take)} net maaş ve işletme, kira ya da yatırımdan gelen ${f(other)}`];
  if (take > 0) return [`${f(take)} take-home pay`, `${f(take)} net maaş`];
  if (other > 0) return [`${f(other)} from your business, rent or investments`, `işletme, kira ya da yatırımdan gelen ${f(other)}`];
  return ['no salary and nothing paid home by a business, rent or investments', 'maaş yok; işletme, kira ya da yatırımdan da eve para girmiyor'];
}

const TIERS: HomeTier[] = ['room', 'studio', 'flat', 'farm', 'house', 'villa'];
const TIER_TR: Record<HomeTier, string> = { parents: 'aile evi', room: 'oda', studio: 'stüdyo daire', flat: 'daire', farm: 'köy evi', house: 'bahçeli ev', villa: 'villa' };
const TIER_EN: Record<HomeTier, string> = { parents: 'family home', room: 'room', studio: 'studio', flat: 'flat', farm: 'farmhouse', house: 'house', villa: 'villa' };

/**
 * Why no mortgage is on offer, for the cheapest home the player cannot buy outright (the same order of tests as
 * homePurchaseQuote: retired, bankruptcy on the record, the 20% down payment, the instalment against MORTGAGE_MAX_SHARE of
 * the usable income). Undefined when a mortgage is offered for it, or when every home can be bought outright.
 */
export function mortgageRefusal(c: Ctx, priceOf: (t: HomeTier) => number): Pair | undefined {
  const p = c.p;
  if (c.age < 18 || p.jailYears > 0) return undefined;
  const sale = p.home.owned ? Math.round(p.home.value * 0.95) - mortgagePayoff(p.home.loan) : 0;
  const funds = p.money + sale;
  const now = p.home.owned ? currentTier(p) : undefined;
  // V2.1 housing: the buying costs (BUY_COST) are paid with the down payment, as in activities-home homePurchaseQuote
  const fee = (t: HomeTier) => Math.round(priceOf(t) * BUY_COST);
  const tier = TIERS.filter((t) => t !== now && homeTier(t)?.price && priceOf(t) + fee(t) > funds).sort((a, b) => priceOf(a) - priceOf(b))[0];
  if (!tier) return undefined;
  const price = priceOf(tier);
  const spare = funds - fee(tier);
  const f = c.h.fmt;
  const [en, tr] = [TIER_EN[tier], TIER_TR[tier]];
  if (p.retired) return [`No bank gives a new home loan after retirement, so the ${en} (${f(price)}) is out of reach without the full price.`, `Emekliye yeni konut kredisi verilmiyor; ${tr} (${f(price)}) ancak peşin alınabilir.`];
  if ('credit_blocked' in p.flags) {
    const until = econOf(p).creditUntil;
    return until
      ? [`No bank lends while the bankruptcy is on your record (until ${until}).`, `İflas kaydın silinene kadar (${until}) hiçbir banka kredi vermiyor.`]
      : ['No bank lends while the bankruptcy is on your record.', 'İflas kaydın silinene kadar hiçbir banka kredi vermiyor.'];
  }
  if (spare < price * MIN_DOWN)
    return [
      `A mortgage needs a fifth of the price down, plus ${f(fee(tier))} buying costs: ${f(Math.ceil(price * MIN_DOWN) + fee(tier))} for the cheapest ${en} (${f(price)}); you have ${f(Math.max(0, funds))}.`,
      `Konut kredisi için fiyatın beşte biri peşin ve ${f(fee(tier))} alım masrafı gerekiyor: en ucuz ${tr} (${f(price)}) için ${f(Math.ceil(price * MIN_DOWN) + fee(tier))}; sende ${f(Math.max(0, funds))} var.`,
    ];
  const salary = salaryOf(c);
  const other = creditIncome(p, c.s.year);
  const take = Math.round(salary * NET_PAY);
  const income = take + other;
  const pay = newMortgage(price - spare, c.age, p.countryId).payment;
  if (pay <= MORTGAGE_MAX_SHARE * income) return undefined;
  const [inEn, inTr] = incomeWords(c, take, other);
  return income > 0
    ? [
        `No mortgage: for the cheapest ${en} (${f(price)}) the instalment would be ${f(pay)} a year, and a bank lets it take at most ${pct(MORTGAGE_MAX_SHARE)}% of the income it counts (${inEn}: ${f(Math.round(MORTGAGE_MAX_SHARE * income))}).`,
        `Konut kredisi yok: en ucuz ${tr} (${f(price)}) için taksit yılda ${f(pay)} olurdu; banka taksitin, saydığı gelirin en fazla ${pctPoss(pct(MORTGAGE_MAX_SHARE))} olmasına izin veriyor (${inTr}: ${f(Math.round(MORTGAGE_MAX_SHARE * income))}).`,
      ]
    : [
        `No mortgage: a bank counts no income to pay the instalment (${inEn}). Benefits do not count for a loan.`,
        `Konut kredisi yok: bankanın taksit için sayabileceği bir gelir yok (${inTr}). Sosyal destek krediye sayılmıyor.`,
      ];
}

/** Why the car loan is refused (carLoanQuote's tests, in the same order). Undefined when it is offered. */
export function carLoanRefusal(c: Ctx, q: CarLoanQuote, salary: number): Pair | undefined {
  if (q.ok) return undefined;
  const f = c.h.fmt;
  if ('credit_blocked' in c.p.flags) return ['The bank will not lend while the bankruptcy is on your record.', 'İflas kaydın silinene kadar banka kredi vermiyor.'];
  if (c.p.money < q.down) return [`The loan needs ${f(q.down)} down; you have ${f(Math.max(0, c.p.money))}.`, `Kredi için ${f(q.down)} peşinat gerekiyor; sende ${f(Math.max(0, c.p.money))} var.`];
  const take = Math.round(salary * NET_PAY);
  const other = creditIncome(c.p, c.s.year);
  const [inEn, inTr] = incomeWords(c, take, other);
  if (take + other <= 0) return [`The bank counts no income to pay it (${inEn}).`, `Bankanın taksit için sayabileceği bir gelir yok (${inTr}).`];
  return [
    `The bank will not lend: ${f(q.payment)} a year is more than ${pct(CAR_LOAN_MAX_SHARE)}% of the income it counts (${inEn}: ${f(Math.round(CAR_LOAN_MAX_SHARE * (take + other)))}).`,
    `Banka kredi vermiyor: yılda ${f(q.payment)} taksit, saydığı gelirin ${pctPossAcc(pct(CAR_LOAN_MAX_SHARE))} aşıyor (${inTr}: ${f(Math.round(CAR_LOAN_MAX_SHARE * (take + other)))}).`,
  ];
}
