import type { ChoiceDef, Ctx, EventDef, ForSale } from '../types';
import type { Person, Relation } from '../../engine/types';
import { HOME_LTV, MORTGAGE_BREAK_YEARS, SAVINGS_CUSHION, debtInterest, lifestyleOf, homeEquity, lastSurplus, mortgageBreakPayment, onFloor, unsecuredDebt, usableIncome, usableOutside, type DebtInterest } from '../../engine/economy';
import { CREDIT_BLOCK_YEARS, INSOLVENT_INCOME_YEARS, econOf, isInsolvent, reachStage, stageYear, type FamilyHelp } from '../../engine/econ-status';
import { currentTier, furniture as furnitureItem, homeTier, type HomeTier } from '../../engine/home';
import { getCountry } from '../../engine/world';
import { carLoanPayoff, carOf, carOffer, clearCar } from './street-cars';
import { assets } from './leisure';
import { thingsWorth } from './estate';
import { moveTo } from './activities-home';
import { wage } from './util';
import { HOUSEHOLDS } from '../../engine/households';
import { packForSale } from '../registry';
import { claimsForSale } from './claim-sale';
import { earned, peekSw, stakeValue } from './software-state';
import { startupForSale } from './software';
import { partnershipForSale } from './partnership';
import { careerShopForSale } from './career-profiles';
import { bizForSale } from './side-business';

/**
 * Economy V2, P0: the debt cascade (Doruk, 2026-12-15). When a debt grows, the bank and the family answer step by step,
 * and every step is a decision of the player's:
 *   1 the first warning (game.ts watchDebt, a log line with the exact terms),
 *   2 base.debt_cut: a year in the red: cut spending (frugal, or tighten the belt) or carry on,
 *   3 base.debt_letter: the bank's letter: restructure (a plan: interest capped, frozen without work), sell, ask
 *     family, or ignore it,
 *   4 base.debt_family: whom to ask, seeing how each relative is doing and how often they were asked before,
 *   5 base.debt_sell: what to sell, with the price of each thing the player owns (car, things, furniture),
 *   6 base.debt_home: sell the home and rent, or move to a cheaper rented place,
 *   7 base.debt_bankrupt: only when nothing is left to sell and the debt cannot be paid: file (assets sold, unsecured
 *     debt written off, no credit for CREDIT_BLOCK_YEARS years) or keep paying,
 *   8 the fresh start: game.ts says when net worth is positive again, and when credit comes back.
 * debtNudge (game.ts lifeNudge) picks at most one step a year. No step is forced: every event has a "carry on" answer,
 * and the system, not a script, decides whether the debt then grows (interest) or shrinks (pay, cuts, help).
 * RNG: debtNudge draws nothing; the family's answer draws from the event's rng (a choice the player made).
 */

const col = (c: Ctx) => getCountry(c.p.countryId).costOfLiving;
const pct = (c: Ctx, r: number) => (c.lang === 'tr' ? `%${(r * 100).toLocaleString('tr-TR', { maximumFractionDigits: 1 })}` : `${(r * 100).toLocaleString('en-US', { maximumFractionDigits: 1 })}%`);
const working = (c: Ctx) => !!c.p.jobId && c.p.jailYears === 0;
/** The debt's terms as next year's budget will charge them (the same working / floor test as yearBudget). */
// (household income V2: with this year's surplus from the budget record, so the text follows the same collection cap)
// (V2.1 P0: "working" means any usable income, a practice's payout too, not only a wage)
export const debtOf = (c: Ctx): DebtInterest => {
  const earning = working(c) || usableOutside(c.p, c.s.year).outside > 0;
  return debtInterest(c.p, earning, onFloor(c.p, c.age, earning ? 1 : 0), lastSurplus(c.p, c.s.year));
};
/**
 * The household's payment capacity: its usable income this year (economy.ts usableIncome, ONE definition for the whole
 * economy). V2.1 P0 (GPT audit of 9111d14): before, only the wage and the support counted, so a practice or a shop that
 * paid ₺600,000 home a year (companyDistribution) counted as no income at all: insolvency, the bank's letter and
 * personal bankruptcy followed for owners whom the same ₺600,000 as a salary would have kept safe.
 */
export const yearIncome = (c: Ctx): number => usableIncome(c.p, c.s.year).total;

/** The terms of a debt in one sentence, exactly as the yearly budget charges them (rates and next year's interest). */
export function debtTerms(c: Ctx, d: DebtInterest = debtOf(c)): string {
  const parts: [string, string][] = [];
  if (d.secured > 0) parts.push([`${c.h.fmt(d.secured)} is a loan against your home at ${pct(c, d.securedRate)} a year`, `${c.h.fmt(d.secured)} tutarı evine karşı kullandırılan kredi, yıllık faizi ${pct(c, d.securedRate)}`]);
  if (d.unsecured > 0) parts.push([`${c.h.fmt(d.unsecured)} is unsecured at ${pct(c, d.unsecuredRate)} a year`, `${c.h.fmt(d.unsecured)} tutarı teminatsız borç, yıllık faizi ${pct(c, d.unsecuredRate)}`]);
  const free = d.free > 0 ? c.t(`the first ${c.h.fmt(d.free)} is an interest-free overdraft`, `ilk ${c.h.fmt(d.free)} faizsiz ek hesap`) : '';
  // play test 2026-12-15 (item 15): the plan's interest follows what is left after the basics (debtInterest with this
  // year's surplus), not the job: "while you have no work" was said to a working shop owner
  const bySurplus = lastSurplus(c.p, c.s.year) !== undefined;
  if (d.frozen)
    return bySurplus
      ? c.t(
          `Your repayment plan freezes the interest while nothing is left after the basics: nothing is added this year.`,
          `Ödeme planın, temel giderlerden sonra elinde bir şey kalmadıkça faizi donduruyor: bu yıl borca faiz eklenmiyor.`,
        )
      : c.t(
          `Your repayment plan freezes the interest while you have no work: nothing is added this year.`,
          `Ödeme planın, işsiz kaldığın sürece faizi donduruyor: bu yıl borca faiz eklenmiyor.`,
        );
  if (!parts.length) return c.t(`It is a small overdraft: no interest so far.`, `Küçük bir ek hesap borcu: şimdilik faiz işlemiyor.`);
  const en = [free && free.charAt(0).toUpperCase() + free.slice(1), ...parts.map((x) => x[0])].filter(Boolean).join('; ');
  const tr = [free && free.charAt(0).toLocaleUpperCase('tr') + free.slice(1), ...parts.map((x) => x[1])].filter(Boolean).join('; ');
  const plan = d.plan
    ? c.t(' (capped by your repayment plan)', ' (ödeme planınla sınırlandı)')
    : d.floor && d.unsecured > 0
      ? bySurplus
        ? c.t(' (capped by what you can pay after the basics)', ' (temel giderlerden sonra ödeyebildiğinle sınırlı)')
        : c.t(' (capped while you live on benefits)', ' (sosyal destekle geçindiğin sürece sınırlı)')
      : '';
  return c.t(`${en}${plan}. That is about ${c.h.fmt(Math.round(d.interest))} of interest next year.`, `${tr}${plan}. Bu, gelecek yıl yaklaşık ${c.h.fmt(Math.round(d.interest))} faiz demek.`);
}

// ---------------------------------------------------------------- what can be sold

interface Sellable {
  id: 'car' | 'things' | 'shares' | 'furniture';
  value: number;
}
const furnitureValue = (c: Ctx) => {
  const wf = wage(c, 1000) / 1000;
  return Math.round([...c.p.home.furniture, ...(c.p.home.stored ?? [])].reduce((sum, id) => sum + (furnitureItem(id)?.price ?? 0) * wf * 0.4, 0));
};
/** Shares in an employer that can be sold: the vested part (the rest is not the player's yet). The price is base.sw_heir's. */
const sharesValue = (c: Ctx) => Math.round(stakeValue(peekSw(c.p)?.stake, c.s.year) * 0.85);
/** Still working for the grant: only a part has vested, and the rest keeps vesting after a sale. */
const stillVesting = (c: Ctx) => {
  const st = peekSw(c.p)?.stake;
  return !!st && !st.inherited && st.left === undefined && earned(st, c.s.year) < 1;
};
export function sellables(c: Ctx): Sellable[] {
  const out: Sellable[] = [];
  const car = carOf(c.p);
  if (car) {
    const net = carOffer(car) - carLoanPayoff(car);
    if (net > 0) out.push({ id: 'car', value: net });
  }
  const th = thingsWorth(c.p, c.s.year);
  if (th > 0) out.push({ id: 'things', value: th });
  const sh = sharesValue(c);
  if (sh > 0) out.push({ id: 'shares', value: sh });
  const fu = furnitureValue(c);
  if (fu > 0) out.push({ id: 'furniture', value: fu });
  return out;
}
const sellableTotal = (c: Ctx) => sellables(c).reduce((a, x) => a + x.value, 0);
/** The same for the lawyer's gate: shares that vest a little more every year must not put the lawyer off each time. */
const leftToSell = (c: Ctx) => sellableTotal(c) - (stillVesting(c) ? sharesValue(c) : 0);
/**
 * What could be sold besides the car and the things: what the packs hold (let property, land, a fund, a company:
 * playtest round 8), then the player's own small businesses (round 9: they stayed with a bankrupt owner, till and all), then what
 * others owe the player and, last of all, money set aside for the heir (ForSale.last).
 */
function holdingsForSale(c: Ctx): { list: ForSale[]; total: number } {
  const packs = packForSale(c);
  const own = [startupForSale(c), partnershipForSale(c), careerShopForSale(c), bizForSale(c)].filter((x): x is ForSale => !!x);
  const claims = claimsForSale(c);
  const list = [...packs.list.filter((x) => !x.last), ...own, ...claims, ...packs.list.filter((x) => x.last)];
  return { list, total: packs.total + [...own, ...claims].reduce((a, x) => a + x.value, 0) };
}
/** The ones that bring money today. */
const packSellables = (c: Ctx) => holdingsForSale(c).list.filter((x) => x.value > 0);
const storedValue = (c: Ctx) => {
  const wf = wage(c, 1000) / 1000;
  return Math.round((c.p.home.stored ?? []).reduce((sum, id) => sum + (furnitureItem(id)?.price ?? 0) * wf * 0.4, 0));
};
/** Everything a bankruptcy would sell (fileBankruptcy): the holdings and businesses too, not the furniture in use. */
export const bankruptcySale = (c: Ctx) => holdingsForSale(c).total + storedValue(c) + sellables(c).reduce((a, x) => a + (x.id === 'furniture' ? 0 : x.value), 0);

function sellOne(c: Ctx, id: Sellable['id']): number {
  if (id === 'car') {
    const car = carOf(c.p);
    if (!car) return 0;
    const offer = carOffer(car);
    c.h.money(offer, 'assetSale');
    const owed = clearCar(c, true);
    return offer - owed;
  }
  if (id === 'things') {
    const v = thingsWorth(c.p, c.s.year);
    if (c.p.ext) c.p.ext.assets = [];
    c.h.money(v, 'assetSale');
    return v;
  }
  if (id === 'shares') {
    const v = sharesValue(c);
    const sw = peekSw(c.p)!;
    if (stillVesting(c)) sw.stake!.sold = earned(sw.stake!, c.s.year);
    else delete sw.stake;
    c.h.money(v, 'companySale');
    return v;
  }
  const v = furnitureValue(c);
  c.p.home.furniture = [];
  delete c.p.home.stored;
  c.h.money(v, 'assetSale');
  return v;
}

// ---------------------------------------------------------------- family help

export interface Helper {
  rel: Relation;
  person: Person;
  /** comfortable / getting by / struggling (households.ts band, or an estimate). */
  band: 'comfortable' | 'getting_by' | 'struggling';
  /** What they can spare without hurting their own household. */
  spare: number;
  past: FamilyHelp | undefined;
}
/** A relative's household keeps this many years of living costs for its own needs before it helps. */
export const HELPER_KEEP = 1;

/** The household a relative lives in (households.ts), if the living-NPC work follows it. */
function householdOf(c: Ctx, id: string) {
  // with the households' visible parts off, they change nothing in the game (tests/households.test.ts)
  if (!HOUSEHOLDS.visible) return undefined;
  return (c.s.households?.list ?? []).find((h) => !h.archived && (h.anchorId === id || h.memberIds.includes(id)));
}

/** How a relative is doing, from their household's till, or (without one) from their age and work. No RNG. */
export function helperOf(c: Ctx, r: { rel: Relation; person: Person }): Helper {
  const cl = col(c);
  const past = econOf(c.p).help?.[r.person.id];
  const hh = householdOf(c, r.person.id);
  if (hh) {
    // the household's own needs: a year of living costs kept back, more with children at home
    const keep = HELPER_KEEP * cl * (1 + 0.2 * Math.max(0, hh.memberIds.length - 2));
    return { ...r, band: hh.band, spare: Math.max(0, Math.round(hh.cash - keep)), past };
  }
  const age = c.h.ageOf(r.person);
  const est = r.person.estate ?? 0;
  const job = r.person.jobId !== undefined ? !!r.person.jobId : age < 65;
  const spare = Math.round(Math.max(est * 0.5, job ? 1.2 * cl : age >= 65 ? 0.6 * cl : 0.2 * cl));
  return { ...r, band: spare >= 2 * cl ? 'comfortable' : spare >= 0.5 * cl ? 'getting_by' : 'struggling', spare, past };
}

/** Close family who could be asked: parents, brothers and sisters, grown children (25+), not estranged. */
export function askableHelpers(c: Ctx): Helper[] {
  return c.h
    .relatives(['mother', 'father', 'sibling', 'child'])
    .filter((r) => r.rel.closeness >= 25 && c.h.ageOf(r.person) >= 25 && c.h.ageOf(r.person) < 90)
    .map((r) => helperOf(c, r))
    .sort((a, b) => b.spare - a.spare || b.rel.closeness - a.rel.closeness)
    .slice(0, 3);
}

/** Chance that a relative says yes: closeness, minus every earlier ask, minus an unpaid loan, plus a parent's soft spot. */
export function helpWillingness(h: Helper, totalAsks: number): number {
  let w = h.rel.closeness / 100 + (h.rel.kind === 'mother' || h.rel.kind === 'father' ? 0.15 : h.rel.kind === 'child' ? 0.05 : -0.05);
  w -= 0.15 * (h.past?.n ?? 0);
  if ((h.past?.owed ?? 0) > 0) w -= 0.35;
  w -= 0.05 * Math.max(0, totalAsks - 2);
  if (h.band === 'struggling') w -= 0.3;
  return Math.max(0.05, Math.min(0.95, w));
}

const relWord = (h: Pick<Helper, 'rel' | 'person'>): [string, string] => {
  const k = h.rel.kind;
  const f = h.person.gender === 'female';
  if (k === 'mother') return ['your mother', 'annen'];
  if (k === 'father') return ['your father', 'baban'];
  if (k === 'child') return [f ? 'your daughter' : 'your son', f ? 'kızın' : 'oğlun'];
  return [f ? 'your sister' : 'your brother', f ? 'kız kardeşin' : 'erkek kardeşin'];
};
const BAND: Record<Helper['band'], [string, string]> = {
  comfortable: ['comfortable', 'durumu iyi'],
  getting_by: ['getting by', 'idare ediyor'],
  struggling: ['struggling themselves', 'kendisi de zorda'],
};

/**
 * Asks one relative. Their answer follows their means (a household keeps its own year first), how close they are,
 * how often they were asked and whether an earlier loan is still unpaid. A yes is a gift the first time a parent or a
 * child helps a household in real trouble, otherwise a loan the player repays when there is money again
 * (repayFamily). Money really leaves the helper's household. Asking costs closeness, more each time.
 */
export function askFamily(c: Ctx, h: Helper, unasked = false): string {
  const e = econOf(c.p);
  const book = (e.help ??= {});
  const past = (book[h.person.id] ??= { n: 0, y: c.s.year, name: h.person.firstName });
  const totalAsks = Object.values(book).reduce((a, x) => a + x.n, 0);
  const willing = unasked ? 1 : helpWillingness(h, totalAsks);
  past.n++;
  past.y = c.s.year;
  past.name = h.person.firstName;
  const [en, tr] = relWord(h);
  const n = h.person.firstName;
  const debt = Math.max(0, -c.p.money);
  const cl = col(c);
  const amount = Math.round(Math.min(debt, h.spare * (0.3 + 0.3 * c.rng.next())));
  if (!unasked) c.h.closeness(h.person.id, -2 * past.n);
  if (amount < 0.05 * cl) {
    past.refused = (past.refused ?? 0) + 1;
    return c.t(
      `${n} (${en}) listened, went quiet and then said it plainly: there is nothing to spare in that house either.`,
      `${n} (${tr}) dinledi, bir süre sustu, sonra açıkça söyledi: o evde de ayıracak para yok.`,
    );
  }
  if (!c.rng.chance(willing)) {
    past.refused = (past.refused ?? 0) + 1;
    c.h.closeness(h.person.id, -6);
    c.h.stat('happiness', -3);
    return (past.owed ?? 0) > 0
      ? c.t(`${n} said no: "You still owe me ${c.h.fmt(past.owed!)} from last time."`, `${n} hayır dedi: "Geçen seferden hâlâ ${c.h.fmt(past.owed!)} borcun var."`)
      : past.n > 1
        ? c.t(`${n} said no this time. "Every time, it is the same story. You have to sort this out yourself."`, `${n} bu sefer hayır dedi. "Her seferinde aynı hikâye. Bunu artık kendin çözmelisin."`)
        : c.t(`${n} said no, gently but firmly. Dinner was quiet afterwards.`, `${n} kibarca ama kesin bir dille hayır dedi. Sonraki akşam yemeği sessiz geçti.`);
  }
  const hh = householdOf(c, h.person.id);
  if (hh) hh.cash -= amount;
  const parentOrChild = h.rel.kind !== 'sibling';
  const gift = parentOrChild && past.n === 1 && (h.band === 'comfortable' || unasked);
  // econ v2 (interface): the Bank sheet shows a loan from family apart from a gift
  c.h.money(amount, gift ? 'family' : 'familyHelpLoan');
  if (gift) {
    past.gifts = (past.gifts ?? 0) + 1;
    c.h.closeness(h.person.id, 3);
    return c.t(
      `${n} transferred ${c.h.fmt(amount)}. "It is a gift. Do not mention it again." You will not forget it.`,
      `${n} hesabına ${c.h.fmt(amount)} yatırdı. "Hediye bu, bir daha lafını etme." Sen unutmayacaksın.`,
    );
  }
  past.owed = (past.owed ?? 0) + amount;
  return c.t(
    `${n} lent you ${c.h.fmt(amount)}: "Pay me back when you are on your feet." It will come out of your account once you have savings again.`,
    `${n} sana ${c.h.fmt(amount)} borç verdi: "Toparlanınca geri verirsin." Yeniden birikimin olunca hesabından geri ödenecek.`,
  );
}

/** Repayment of family loans: once there are savings, a part goes back every year (game.ts yearly tick). No RNG. */
export const FAMILY_REPAY_CUSHION = 0.5;
export function repayFamily(c: Ctx): void {
  const book = econOf(c.p).help;
  if (!book) return;
  const cl = col(c);
  for (const [id, h] of Object.entries(book)) {
    if (!h.owed || h.owed <= 0) continue;
    const spare = c.p.money - FAMILY_REPAY_CUSHION * cl;
    if (spare <= 0) return;
    // V2.1 P0-3: the account moves in whole coins (changeCash rounds), so the debt is counted in whole coins too: what
    // leaves the account is what comes off the debt and what the relative's household gets, never more than is owed
    const owed = Math.round(h.owed);
    const pay = Math.min(owed, Math.round(Math.min(owed, spare, Math.max(0.15 * cl, 0.25 * owed))));
    if (pay <= 0 && owed > 0) continue;
    if (pay > 0) c.h.money(-pay, 'familyHelpRepay');
    h.owed = owed - pay;
    const hh = householdOf(c, id);
    if (hh) hh.cash += pay;
    if (h.owed <= 0) {
      delete h.owed;
      c.h.closeness(id, 4);
      c.h.log(c.t(`You paid back the last of what ${h.name ?? ''} lent you. ${h.name ?? ''} pretended not to keep count.`, `${h.name ?? ''} sana borç verdiği paranın sonunu da geri ödedin. ${h.name ?? ''} hiç hesap tutmuyormuş gibi yaptı.`), 'good');
    }
  }
}

// ---------------------------------------------------------------- the cascade: which step this year

/** Debt above this many years of living costs, that has lasted a year, brings the spending question. */
export const CUT_AT = 0.25;
/** The bank writes when unsecured debt passes this many years of living costs, or the household is insolvent. */
export const LETTER_AT = 1;
/** The bank's letter at most this often in an episode, and this many times a life (game.ts DEBT_LETTERS_PER_LIFE). */
export const LETTER_GAP = 4;
/** Selling and moving come back at most every this many years. */
export const SELL_GAP = 3;
/** Bankruptcy: insolvent for this many years running, unsecured debt above this many years of living costs. */
export const BANKRUPT_INSOLVENT_YEARS = 2;
export const BANKRUPT_AT = 1.5;
/** Things left to sell below this share of a year's living costs count as "nothing left". */
export const NOTHING_LEFT = 0.25;
/** At most one bankruptcy in this many years. */
export const BANKRUPT_GAP = 10;

const since = (c: Ctx, stage: number) => {
  const y = stageYear(c.p, stage);
  return y === undefined ? Infinity : c.s.year - y;
};

/** Whether the household cannot meet its debts this year (econ-status isInsolvent, with this year's numbers). */
export function insolventNow(c: Ctx): boolean {
  if (c.p.money >= 0) return false;
  const d = debtOf(c);
  const income = yearIncome(c);
  return isInsolvent(d.unsecured, d.interest, income, col(c));
}

/**
 * This year's cascade step (game.ts lifeNudge), or null. `letters` and `letterOk` come from the engine's event
 * counters (the bank letter keeps its per-life cap). No RNG.
 */
export function debtNudge(c: Ctx, letterOk: boolean): string | null {
  const { p } = c;
  if (c.age < 23 || p.money >= 0 || p.jailYears > 0) return null;
  const e = econOf(p);
  const cl = col(c);
  const debt = -p.money;
  const d = debtOf(c);
  const insolvent = (e.insolvent ?? 0) > 0 || insolventNow(c);
  const episode = e.debtSince === undefined ? 0 : c.s.year - e.debtSince;
  const stage = e.stage ?? 0;
  // household income V2 (Doruk 12:52 item 1): support never pays a home loan's principal, so a borrower out of work
  // is offered a payment break first (interest only, the loan runs longer), once a loan
  if (mortgageBreakDue(c)) return 'base.mortgage_break';
  // 7: bankruptcy, only with no car or things worth selling, no home, holdings that would not cover the debt, and a debt
  // the income cannot carry
  if (
    stage >= 3 && (e.insolvent ?? 0) >= BANKRUPT_INSOLVENT_YEARS && d.unsecured > BANKRUPT_AT * cl && !p.home.owned &&
    leftToSell(c) < NOTHING_LEFT * cl && bankruptcySale(c) < debt && (e.bankruptY === undefined || c.s.year - e.bankruptY >= BANKRUPT_GAP) && since(c, 7) >= 2
  )
    return 'base.debt_bankrupt';
  // 6: the home: an owner whose loan against the home the household cannot carry, or a renter above a flat in trouble
  const tier = currentTier(p);
  const pricey = !p.home.owned && tier !== 'parents' && (homeTier(tier)?.rent ?? 0) > 0;
  if (stage >= 3 && since(c, 6) >= SELL_GAP) {
    if (p.home.owned && (insolvent || d.secured > 0.5 * HOME_LTV * homeEquity(p.home))) return 'base.debt_home';
    if (pricey && insolvent) return 'base.debt_home';
  }
  // 3: the bank's letter
  if (letterOk && since(c, 3) >= LETTER_GAP && (d.unsecured > LETTER_AT * cl || insolvent)) return 'base.debt_letter';
  // 5: things to sell, once the bank has written
  if (stage >= 3 && since(c, 5) >= SELL_GAP && debt > 0.5 * cl && sellableTotal(c) + packSellables(c).reduce((a, x) => a + x.value, 0) >= 0.05 * cl) return 'base.debt_sell';
  // 4: family, once the bank has written
  if (stage >= 3 && since(c, 4) >= SELL_GAP && debt > 0.5 * cl && askableHelpers(c).length) return 'base.debt_family';
  // 2: a year in the red: the spending question, once an episode
  if (stage < 2 && episode >= 1 && debt > CUT_AT * cl) return 'base.debt_cut';
  return null;
}

// ---------------------------------------------------------------- the events

const owes = (c: Ctx) => c.h.fmt(Math.max(0, -c.p.money));

const CUT: EventDef = {
  id: 'base.debt_cut',
  category: 'money',
  scheduled: true,
  when: (c) => c.p.money < 0,
  title: (c) => c.t('A year in the red', 'Bir yıldır eksidesin'),
  text: (c) =>
    c.t(
      `The account has been below zero for a year and you owe ${owes(c)}. ${debtTerms(c)} The bank's app suggests "reviewing your spending".`,
      `Hesabın bir yıldır eksi ve ${owes(c)} borçlusun. ${debtTerms(c)} Bankanın uygulaması "harcamalarını gözden geçirmeni" öneriyor.`,
    ),
  setup: (c) => reachStage(c.p, 2, c.s.year),
  choices: [
    {
      // V2.1 task 8: a lavish household can also come down one step
      id: 'normal',
      label: (c) => c.t('Give up the lavish lifestyle', 'Gösterişli yaşamdan vazgeç'),
      hidden: (c) => lifestyleOf(c.p) !== 'lavish',
      resolve: (c) => {
        ((c.p.ext ??= {}).engine ??= {} as Record<string, unknown>);
        (c.p.ext.engine as { lifestyle?: string }).lifestyle = 'normal';
        c.h.stat('happiness', -2);
        return c.t(
          'Back to a normal budget: the restaurant twice a month, not twice a week. You can change it again on the Bank sheet.',
          'Normal bütçeye döndün: restoran haftada iki değil, ayda iki. Banka ekranından istediğin zaman değiştirebilirsin.',
        );
      },
    },
    {
      id: 'frugal',
      label: (c) => c.t('Switch to a frugal budget', 'Tutumlu bütçeye geç'),
      badge: 'Saves more',
      resolve: (c) => {
        ((c.p.ext ??= {}).engine ??= {} as Record<string, unknown>);
        (c.p.ext.engine as { lifestyle?: string }).lifestyle = 'frugal';
        c.h.stat('happiness', -2);
        return c.t(
          'Frugal it is: own-brand everything, the bus instead of taxis. You can change it again on the Bank sheet.',
          'Artık tutumlusun: her şeyin ucuzu, taksi yerine otobüs. Banka ekranından istediğin zaman değiştirebilirsin.',
        );
      },
    },
    {
      id: 'belt',
      label: (c) => c.t('Tighten the belt until the debt is gone', 'Borç bitene kadar kemerleri sık'),
      resolve: (c) => {
        c.h.flag('debt_belt');
        c.h.stat('happiness', -3);
        return c.t(
          'No holidays and no takeaways until the account is back above zero: your living costs drop by a tenth while you owe.',
          'Hesap artıya dönene kadar tatil yok, paket servis yok: borç sürdükçe yaşam giderlerin onda bir azalıyor.',
        );
      },
    },
    {
      id: 'carry',
      label: (c) => c.t('Carry on as before', 'Böyle devam et'),
      resolve: (c) =>
        c.t('You closed the app. The interest did not close with it.', 'Uygulamayı kapattın. Faiz kapanmadı.'),
    },
  ],
};

const LETTER: EventDef = {
  // opened by the engine when unsecured debt passes about a year of living costs, or the household cannot pay
  id: 'base.debt_letter',
  category: 'money',
  scheduled: true,
  title: (c) => c.t('A letter from the bank, in red ink', 'Bankadan kırmızı mürekkepli bir mektup'),
  text: (c) => {
    const d = debtOf(c);
    const terms = debtTerms(c, d);
    return c.t(
      `You owe ${owes(c)}. ${terms} The letter uses the word "final" twice.`,
      `Toplam borcun ${owes(c)}. ${terms} Mektupta "son ihtar" lafı iki kez geçiyor.`,
    );
  },
  setup: (c) => reachStage(c.p, 3, c.s.year),
  choices: [
    {
      // the first time: the bank restructures and writes off part of it; later, a plain repayment plan
      id: 'plan',
      label: (c) => (c.h.has('restructured') ? c.t('Agree a repayment plan', 'Ödeme planı yap') : c.t('Restructure the debt', 'Borcu yapılandır')),
      resolve: (c) => {
        c.h.flag('debt_plan');
        c.h.stat('happiness', -4);
        // econ v2 (interface): the plan's rate as debtInterest charges it (no fixed term: the 'ten years' was never applied)
        const rate = pct(c, Math.min(debtOf(c).securedRate, debtOf(c).unsecuredRate));
        if (!c.h.has('restructured')) {
          c.h.flag('restructured');
          const cut = Math.round(unsecuredDebt(c.p) * RESTRUCTURE_WRITE_OFF);
          if (cut > 0) c.h.money(cut, 'debtRelief');
          return c.t(
            // play test 2026-12-15 (item 15): the plan's interest is collected from what is left after the basics
            // (economy.ts debtInterest), not switched off by being out of work
            `The bank restructured the debt: ${cut > 0 ? `${c.h.fmt(cut)} written off, ` : ''}the rest now costs ${rate} a year, never more than half of what is left after the basics, and nothing in a year when nothing is left. Living costs drop by a tenth while you owe. You signed eleven pages and felt lighter.`,
            `Banka borcunu yapılandırdı: ${cut > 0 ? `${c.h.fmt(cut)} silindi, ` : ''}kalanına artık yıllık ${rate} faiz işliyor; faiz, temel giderlerden sonra elinde kalanın yarısını hiç geçmeyecek, bir şey kalmayan yıl hiç işlemeyecek. Borç sürdükçe yaşam giderlerin onda bir azalıyor. On bir sayfa imzaladın ve hafifledin.`,
          );
        }
        return c.t(
          `A repayment plan at ${rate} a year, frozen in any year when nothing is left after the basics. Fewer takeaways, no holidays and a spreadsheet stuck to the fridge.`,
          `Yıllık ${rate} faizli bir ödeme planı; temel giderlerden sonra bir şey kalmayan yıllarda faiz donuyor. Daha az paket servis, sıfır tatil ve buzdolabına yapışık bir tablo.`,
        );
      },
    },
    {
      id: 'sell',
      label: (c) => (c.p.home.owned ? c.t('Sell something, or the house', 'Bir şeyler ya da evi sat') : c.t('Sell something', 'Bir şeyler sat')),
      badge: 'Big change',
      requires: (c) => c.p.home.owned || sellables(c).length > 0 || packSellables(c).length > 0,
      requiresLabel: 'Nothing to sell',
      resolve: () => '',
      next: (c) => (sellables(c).length || packSellables(c).length ? 'base.debt_sell' : 'base.debt_home'),
      tone: 'big',
    },
    {
      id: 'family',
      label: (c) => c.t('Ask family for help', 'Aileden yardım iste'),
      requires: (c) => askableHelpers(c).length > 0,
      requiresLabel: 'Nobody to ask',
      resolve: () => '',
      next: () => 'base.debt_family',
    },
    {
      id: 'ignore',
      label: (c) => c.t('Put it in a drawer', 'Çekmeceye kaldır'),
      resolve: (c) => {
        c.h.stat('happiness', -3);
        c.h.stat('health', -2);
        return c.t(
          `Out of sight. Not out of mind: you dreamt about the red ink. The interest keeps running at the rates in the letter.`,
          `Gözden ırak ama gönülden değil: rüyanda kırmızı mürekkep gördün. Faiz, mektuptaki oranlarla işlemeye devam ediyor.`,
        );
      },
    },
  ],
};
/** The first restructuring writes off this share of the unsecured debt (before: 30% of it). */
export const RESTRUCTURE_WRITE_OFF = 0.15;

const askChoice = (i: number): ChoiceDef => ({
  id: `ask${i}`,
  hidden: (c) => !askableHelpers(c)[i],
  label: (c) => {
    const h = askableHelpers(c)[i];
    if (!h) return '-';
    const [en, tr] = relWord(h);
    const [ben, btr] = BAND[h.band];
    const asked = h.past?.n ? c.t(`, asked ${h.past.n}× before`, `, daha önce ${h.past.n} kez istedin`) : '';
    const owed = h.past?.owed ? c.t(`, you owe ${c.h.fmt(h.past.owed)}`, `, ${c.h.fmt(h.past.owed)} borcun var`) : '';
    return c.t(`Ask ${h.person.firstName} (${en}: ${ben}${asked}${owed})`, `${h.person.firstName} ile konuş (${tr}: ${btr}${asked}${owed})`);
  },
  resolve: (c) => {
    const h = askableHelpers(c)[i];
    return h ? askFamily(c, h) : c.t('Nobody was there to ask.', 'Soracak kimse yoktu.');
  },
});

const FAMILY: EventDef = {
  id: 'base.debt_family',
  category: 'money',
  scheduled: true,
  when: (c) => c.p.money < 0 && askableHelpers(c).length > 0,
  title: (c) => c.t('Whom do you ask?', 'Kimden yardım isteyeceksin?'),
  text: (c) =>
    c.t(
      `You owe ${owes(c)}. Family can help, but every family has its own bills, and every ask is remembered.`,
      `${owes(c)} borcun var. Aile yardım edebilir ama her evin kendi faturaları var ve her istek hatırlanır.`,
    ),
  setup: (c) => reachStage(c.p, 4, c.s.year),
  choices: [
    askChoice(0),
    askChoice(1),
    askChoice(2),
    {
      id: 'none',
      label: (c) => c.t('Do not ask anyone', 'Kimseden isteme'),
      resolve: (c) => {
        c.h.stat('happiness', -1);
        return c.t('You kept it to yourself. Pride is cheap until it is not.', 'Kimseye bir şey demedin. Gurur, pahalıya patlayana kadar ucuzdur.');
      },
    },
  ],
};

const SELL_LABEL: Record<Sellable['id'], [string, string]> = {
  car: ['Sell the car', 'Arabayı sat'],
  things: ['Sell your things (collections, valuables)', 'Eşyalarını sat (koleksiyonlar, değerli eşyalar)'],
  shares: ['Sell your company shares', 'Şirket payını sat'],
  furniture: ['Sell the furniture', 'Mobilyaları sat'],
};
const sellChoice = (id: Sellable['id']): ChoiceDef => ({
  id,
  hidden: (c) => !sellables(c).some((x) => x.id === id),
  label: (c) => {
    const v = sellables(c).find((x) => x.id === id)?.value ?? 0;
    return c.t(`${SELL_LABEL[id][0]} (about ${c.h.fmt(v)})`, `${SELL_LABEL[id][1]} (yaklaşık ${c.h.fmt(v)})`);
  },
  resolve: (c) => {
    const got = sellOne(c, id);
    c.h.stat('happiness', id === 'furniture' ? -4 : -3);
    const what = id === 'car' ? c.t('the car', 'arabayı') : id === 'things' ? c.t('your things', 'eşyalarını') : id === 'shares' ? c.t('your shares', 'şirket payını') : c.t('the furniture', 'mobilyaları');
    return soldLine(c, what, got);
  },
});
const soldLine = (c: Ctx, what: string, got: number, closes = false) => {
  const left = c.p.money < 0 ? c.t(` You still owe ${owes(c)}.`, ` Hâlâ ${owes(c)} borcun var.`) : c.t(' The account is back above zero.', ' Hesabın yeniden artıda.');
  if (closes) return c.t(`You closed ${what} and got ${c.h.fmt(got)} back.${left}`, `${cap1(what)} kapattın; ${c.h.fmt(got)} geri geldi.${left}`);
  return c.t(`You sold ${what} for ${c.h.fmt(got)}.${left}`, `${cap1(what)} ${c.h.fmt(got)} karşılığında sattın.${left}`);
};
/** The i-th holding that could be sold (a let flat, land, a fund, a company, a small business). */
const packSellChoice = (i: number): ChoiceDef => ({
  id: `hold${i}`,
  hidden: (c) => !packSellables(c)[i],
  label: (c) => {
    const x = packSellables(c)[i];
    if (x?.closes) return c.t(`Close ${x.what[0]} and take the money back (${c.h.fmt(x.value)})`, `${cap1(x.what[1])} kapat, parayı geri al (${c.h.fmt(x.value)})`);
    return x ? c.t(`Sell ${x.what[0]} (about ${c.h.fmt(x.value)})`, `${cap1(x.what[1])} sat (yaklaşık ${c.h.fmt(x.value)})`) : '-';
  },
  resolve: (c) => {
    const x = packSellables(c)[i];
    if (!x) return '';
    const got = x.sell(c);
    c.h.stat('happiness', -3);
    return soldLine(c, c.t(...x.what), got, x.closes);
  },
});
const cap1 = (s: string) => (s ? s.charAt(0).toLocaleUpperCase('tr') + s.slice(1) : s);

const SELL: EventDef = {
  id: 'base.debt_sell',
  category: 'money',
  scheduled: true,
  when: (c) => c.p.money < 0 && (sellables(c).length > 0 || packSellables(c).length > 0),
  title: (c) => c.t('What could go?', 'Ne satılabilir?'),
  text: (c) => c.t(`You owe ${owes(c)}. A dealer named a price for each thing you own.`, `${owes(c)} borcun var. Bir alım satımcı sahip olduğun her şeye bir fiyat biçti.`),
  setup: (c) => reachStage(c.p, 5, c.s.year),
  choices: [
    sellChoice('car'),
    sellChoice('things'),
    sellChoice('shares'),
    // the most liquid first; with more than five, the rest come up once these are gone
    ...[0, 1, 2, 3, 4].map(packSellChoice),
    sellChoice('furniture'),
    {
      id: 'keep',
      label: (c) => c.t('Keep everything for now', 'Şimdilik hepsi kalsın'),
      resolve: (c) => c.t('You kept everything. The debt kept growing alongside it.', 'Hiçbir şeyi satmadın. Borç da yanında büyümeye devam etti.'),
    },
  ],
};

/** The cheapest home a household can move to from here (renting). */
const CHEAPER: HomeTier[] = ['flat', 'studio', 'room'];
const homeChoice = (to: HomeTier, owner: boolean): ChoiceDef => ({
  id: owner ? `sell_${to}` : `rent_${to}`,
  hidden: (c) => (owner ? !c.p.home.owned : c.p.home.owned || currentTier(c.p) === to || CHEAPER.indexOf(to) <= CHEAPER.indexOf(currentTier(c.p) as HomeTier)),
  label: (c) => {
    const freed = Math.max(0, Math.round(c.p.home.value * 0.95) - (c.p.home.owned ? c.p.home.value - homeEquity(c.p.home) : 0));
    const word = to === 'flat' ? c.t('a flat', 'bir daire') : to === 'studio' ? c.t('a studio', 'bir stüdyo daire') : c.t('a room', 'bir oda');
    return owner
      ? c.t(`Sell the home (about ${c.h.fmt(freed)} after the loan) and rent ${word}`, `Evi sat (krediden sonra yaklaşık ${c.h.fmt(freed)}) ve ${word} kirala`)
      : c.t(`Move to ${word}`, `${cap1(word)} kirala, oraya taşın`);
  },
  resolve: (c) => {
    reachStage(c.p, 6, c.s.year);
    c.h.stat('happiness', -6);
    const line = moveTo(c, to, 'rent');
    const left = c.p.money < 0 ? c.t(` You still owe ${owes(c)}.`, ` Hâlâ ${owes(c)} borcun var.`) : c.t(' The debt is paid.', ' Borç kapandı.');
    return `${line}${left}`;
  },
  tone: 'big',
});

const HOME: EventDef = {
  id: 'base.debt_home',
  category: 'money',
  scheduled: true,
  when: (c) => c.p.money < 0,
  title: (c) => (c.p.home.owned ? c.t('The bank wants to talk about the house', 'Banka evi konuşmak istiyor') : c.t('The rent is too much', 'Kira ağır geliyor')),
  text: (c) =>
    c.p.home.owned
      ? c.t(
          `You owe ${owes(c)} and the household cannot keep up. ${debtTerms(c)} Selling clears the loan against the home; staying means the interest keeps running.`,
          `${owes(c)} borcun var ve hane bu yükü taşıyamıyor. ${debtTerms(c)} Evi satarsan eve karşı kullandığın kredi kapanır; kalırsan faiz işlemeye devam eder.`,
        )
      : c.t(`You owe ${owes(c)}, and the rent of this place is more than your income can carry.`, `${owes(c)} borcun var ve bu evin kirası gelirinin taşıyabileceğinden fazla.`),
  setup: (c) => reachStage(c.p, 6, c.s.year),
  choices: [
    homeChoice('flat', true),
    homeChoice('studio', true),
    homeChoice('flat', false),
    homeChoice('studio', false),
    homeChoice('room', false),
    {
      id: 'stay',
      label: (c) => c.t('Stay and keep paying', 'Kal ve ödemeye devam et'),
      resolve: (c) => {
        c.h.stat('happiness', -2);
        return c.t('You stayed. Every bill now gets opened at the kitchen table, slowly.', 'Kaldın. Artık her fatura mutfak masasında, yavaş yavaş açılıyor.');
      },
    },
  ],
};

/**
 * Bankruptcy: what is left is sold, the unsecured debt is written off, and no bank lends for CREDIT_BLOCK_YEARS years
 * (no mortgage, no car loan, no property loan). Money owed to family is not a bank debt and stays; money the
 * family owes the player is an asset and goes to the bank. So do a family trust and the vested part of an employer's
 * shares; the unvested part is not the player's yet, so it stays with the job. The furniture
 * in use stays too. Playtest rounds 8 and 9: what the packs hold (let property, land, a fund, a company) and the small
 * businesses (holdingsForSale) are sold as well. Should the sales pay the whole debt, there is no
 * bankruptcy: nothing more is sold, nothing is written off and credit stays open (`written` is 0).
 */
export function fileBankruptcy(c: Ctx): { sold: number; written: number } {
  let sold = 0;
  const sell = (last: boolean) => {
    for (let i = 0; i < 20 && c.p.money < 0; i++) {
      const next = holdingsForSale(c).list[0];
      if (!next || !!next.last !== last) break;
      sold += next.sell(c);
      if (next.note) c.h.log(c.t(...next.note), 'bad');
    }
  };
  sell(false);
  if (c.p.money < 0 && sharesValue(c) > 0) sold += sellOne(c, 'shares');
  sell(true);
  if (sold > 0 && c.p.money >= 0) return { sold, written: 0 };
  if (carOf(c.p)) sold += sellOne(c, 'car');
  if (assets(c.p).length) sold += sellOne(c, 'things');
  if (c.p.home.stored?.length) {
    const v = storedValue(c);
    delete c.p.home.stored;
    c.h.money(v, 'assetSale');
    sold += v;
  }
  const written = Math.max(0, -c.p.money);
  if (sold > 0 && !written) return { sold, written };
  if (written > 0) c.h.money(written, 'debtRelief');
  const e = econOf(c.p);
  e.bankrupt = (e.bankrupt ?? 0) + 1;
  e.bankruptY = c.s.year;
  e.creditUntil = c.s.year + CREDIT_BLOCK_YEARS;
  reachStage(c.p, 7, c.s.year);
  c.h.flag('credit_blocked');
  c.h.unflag('debt_plan');
  c.h.unflag('debt_belt');
  c.h.stat('happiness', -12);
  return { sold, written };
}

/**
 * Why the lawyer comes, in the terms of the rule that brought the card (econ-status isInsolvent): no income, interest
 * above half the income, or a debt beyond INSOLVENT_INCOME_YEARS years of income. Play test V2.1 (item 2): the card said
 * "the income does not even cover the interest" to a foreman with ₺507,200 net pay and ₺39,960 interest.
 */
export function bankruptWhy(c: Ctx): [string, string] {
  const income = yearIncome(c);
  const d = debtOf(c);
  const debt = Math.max(d.unsecured, 0);
  // playtest round 8 (T3-08): never "nothing left" to the owner of a flat, land, a fund, a company or a shop
  const sale = bankruptcySale(c);
  const [en, tr] =
    (holdingsForSale(c).list.length > 0 || sharesValue(c) > 0) && sale > 0
      ? [`what you could still sell (about ${c.h.fmt(sale)}) would not cover it`, `satabileceklerin (yaklaşık ${c.h.fmt(sale)}) borcu kapatmaya yetmiyor`]
      : ['there is nothing left to sell', 'satacak bir şey kalmadı'];
  if (income < 0.1 * col(c)) return [`${en}, and there is no income to pay it from`, `${tr} ve borcu ödeyecek bir gelirin yok`];
  if (d.interest > 0.5 * income)
    return [
      `${en}, and the interest alone (${c.h.fmt(d.interest)} a year) takes more than half of your income`,
      `${tr} ve yalnız faizi (yılda ${c.h.fmt(d.interest)}) gelirinin yarısından fazlasını götürüyor`,
    ];
  const times = Math.floor(debt / income);
  if (times >= INSOLVENT_INCOME_YEARS)
    return [
      `more than ${times} times your yearly income of ${c.h.fmt(income)}, and ${en}`,
      `bu, yılda ${c.h.fmt(income)} olan gelirinin ${times} katından fazla ve ${tr}`,
    ];
  return [`${en}, and for years the income has not kept up with the debt`, `${tr} ve gelirin yıllardır borca yetişemiyor`];
}

/** The holdings would pay the whole debt (a card opened before round 8, or values that moved): sell, no bankruptcy. */
const saleCovers = (c: Ctx) => c.p.money < 0 && bankruptcySale(c) >= -c.p.money;

const BANKRUPT: EventDef = {
  id: 'base.debt_bankrupt',
  category: 'money',
  scheduled: true,
  when: (c) => c.p.money < 0,
  title: (c) => c.t('A lawyer mentions bankruptcy', 'Bir avukat iflası anıyor'),
  text: (c) =>
    saleCovers(c)
      ? c.t(
          `You owe ${owes(c)}. A lawyer goes through your papers: what you could sell would bring about ${c.h.fmt(bankruptcySale(c))}, enough to pay it all. No bankruptcy is needed.`,
          `${owes(c)} borcun var. Bir avukat evraklarına bakıyor: satabileceklerin yaklaşık ${c.h.fmt(bankruptcySale(c))} eder ve borcun tamamını kapatır. İflasa gerek yok.`,
        )
      : c.t(
          `You owe ${owes(c)}, ${bankruptWhy(c)[0]}. A lawyer explains the way out: what you still own is sold, the bank debt is written off, and no bank will lend to you for ${CREDIT_BLOCK_YEARS} years.`,
          `${owes(c)} borcun var; ${bankruptWhy(c)[1]}. Bir avukat çıkış yolunu anlatıyor: elinde kalan ne varsa satılır, banka borcu silinir ve ${CREDIT_BLOCK_YEARS} yıl boyunca hiçbir banka sana kredi vermez.`,
        ),
  setup: (c) => reachStage(c.p, 7, c.s.year),
  choices: [
    {
      id: 'file',
      label: (c) => (saleCovers(c) ? c.t('Sell what it takes and pay the debt', 'Gerektiği kadarını sat, borcu kapat') : c.t('File for bankruptcy', 'İflas başvurusu yap')),
      badge: 'Big change',
      resolve: (c) => {
        const { sold, written } = fileBankruptcy(c);
        if (sold > 0 && !written) {
          c.h.stat('happiness', -4);
          return c.t(`The sales brought ${c.h.fmt(sold)} and paid the whole debt. No bankruptcy, no black mark at the bank.`, `Satışlardan ${c.h.fmt(sold)} geldi ve borcun tamamı kapandı. İflas yok, bankadaki sicilin de temiz.`);
        }
        return c.t(
          `You filed for bankruptcy. ${sold > 0 ? `What was left went for ${c.h.fmt(sold)}; ` : ''}${c.h.fmt(written)} of debt was written off. No credit until ${c.s.year + CREDIT_BLOCK_YEARS}. The silence afterwards was strange, and then, slowly, a relief.`,
          `İflas başvurusu yaptın. ${sold > 0 ? `Elde kalanlar ${c.h.fmt(sold)} karşılığında satıldı; ` : ''}${c.h.fmt(written)} borç silindi. ${c.s.year + CREDIT_BLOCK_YEARS} yılına kadar kredi yok. Ardından gelen sessizlik tuhaftı, sonra yavaş yavaş bir rahatlamaya dönüştü.`,
        );
      },
      tone: 'big',
    },
    {
      id: 'keep',
      label: (c) => c.t('Keep paying, however long it takes', 'Ne kadar sürerse sürsün ödemeye devam et'),
      resolve: (c) => {
        c.h.stat('happiness', -2);
        return c.t('You told the lawyer you would pay it all. Nobody in the room quite believed it, including you.', 'Avukata hepsini ödeyeceğini söyledin. Odadaki kimse buna tam inanmadı; sen de.');
      },
    },
  ],
};

/** A borrower out of work (23–64, no wage), in debt, with a home loan at a real rate and no break on it yet. */
export function mortgageBreakDue(c: Ctx): boolean {
  const { p } = c;
  const loan = p.home.owned ? p.home.loan : undefined;
  return !!loan && !!loan.rate && !loan.breakUsed && !p.jobId && !p.retired && c.age >= 23 && c.age < 65 && p.money < 0 && loan.yearsLeft > 0;
}

/**
 * Household income V2: the bank's offer to a borrower out of work. Support covers the basics, never the home loan; so
 * the bank offers interest-only instalments for up to MORTGAGE_BREAK_YEARS years (ending with the first wage), the
 * remaining instalments moving on by as many years. No RNG.
 */
const BREAK: EventDef = {
  id: 'base.mortgage_break',
  category: 'money',
  scheduled: true,
  // Economy V2.1 (education branch, smallest hook): the loan can be gone between the yearly tick that schedules this and
  // the moment it opens; the text read `loan.payment` of undefined and threw (tests/fix-abroad.test.ts, seed shift)
  when: (c) => !!(c.p.home.owned && c.p.home.loan),
  title: (c) => c.t('The bank offers a break on the home loan', 'Banka konut kredisine ara vermeyi öneriyor'),
  text: (c) => {
    const loan = c.p.home.loan!;
    return c.t(
      `No wage is coming in, and support covers the basics, not the home loan: this year's instalment of ${c.h.fmt(loan.payment)} is coming out of an overdraft. The bank offers a break: for up to ${MORTGAGE_BREAK_YEARS} years, while you are out of work, you pay only the interest, ${c.h.fmt(mortgageBreakPayment(loan))} a year. The loan runs as many years longer.`,
      `Maaş girmiyor; sosyal destek temel giderleri karşılıyor, konut kredisini değil: bu yılın ${c.h.fmt(loan.payment)} taksiti ek hesaptan ödeniyor. Banka ara vermeyi öneriyor: işsiz kaldığın sürece en çok ${MORTGAGE_BREAK_YEARS} yıl yalnızca faizi ödersin, yılda ${c.h.fmt(mortgageBreakPayment(loan))}. Kredi o kadar yıl uzar.`,
    );
  },
  setup: (c) => reachStage(c.p, 3, c.s.year),
  choices: [
    {
      id: 'break',
      label: (c) => c.t('Take the break', 'Ara ver'),
      resolve: (c) => {
        const loan = c.p.home.loan;
        if (loan) {
          loan.breakLeft = MORTGAGE_BREAK_YEARS;
          loan.breakUsed = true;
        }
        return c.t(
          `Interest only until you work again, for ${MORTGAGE_BREAK_YEARS} years at most. The last instalment moves further away, but the overdraft stops growing as fast.`,
          `Yeniden işe girene kadar, en çok ${MORTGAGE_BREAK_YEARS} yıl yalnızca faiz. Son taksit uzaklaşıyor ama ek hesap eskisi kadar hızlı büyümüyor.`,
        );
      },
    },
    {
      id: 'keep',
      label: (c) => c.t('Keep paying in full', 'Tam ödemeye devam et'),
      resolve: (c) => {
        const loan = c.p.home.loan;
        if (loan) loan.breakUsed = true;
        return c.t(
          'You keep paying in full, from the overdraft for now. The overdraft is charged interest like any other debt.',
          'Taksiti tam ödemeye devam ediyorsun, şimdilik ek hesaptan. Ek hesap da her borç gibi faize tabi.',
        );
      },
    },
  ],
};

// ---------------------------------------------------------------- living beyond the means (V2.1 task 8)

/** This year's budget record (game.ts engineExt(p).budget), read loosely: debt-cascade does not import game.ts. */
const yearMoney = (c: Ctx): { year: number; saved: number; lifestyle?: number } | undefined => {
  const b = (c.p.ext?.engine as { budget?: { year: number; saved: number; lifestyle?: number } } | undefined)?.budget;
  return b && b.year === c.s.year ? b : undefined;
};

/**
 * V2.1 task 8 (Doruk 2026-12-17 §8): a lavish household no longer cuts back by itself (economy.ts LAVISH_STANDARD); the
 * cut is the player's decision. The question comes when a lavish year cost more than came in and the savings are below
 * a year of living costs (or gone). game.ts lifeNudge spaces it (every 4 years at most, 3 times a life). No RNG.
 */
export function lavishCutDue(c: Ctx): boolean {
  if (c.age < 23 || c.p.jailYears > 0 || lifestyleOf(c.p) !== 'lavish') return false;
  const b = yearMoney(c);
  return !!b && b.saved < 0 && c.p.money < SAVINGS_CUSHION * col(c);
}

const LAVISH_CUT: EventDef = {
  id: 'base.lavish_cut',
  category: 'money',
  scheduled: true,
  when: (c) => lifestyleOf(c.p) === 'lavish',
  title: (c) => c.t('Living beyond your means', 'Gelirinin üstünde yaşıyorsun'),
  text: (c) => {
    const b = yearMoney(c);
    const over = c.h.fmt(Math.max(0, -(b?.saved ?? 0)));
    const style = c.h.fmt(Math.round(b?.lifestyle ?? 0));
    const where =
      c.p.money >= 0
        ? c.t(`${c.h.fmt(c.p.money)} of savings is left.`, `Geriye ${c.h.fmt(c.p.money)} birikim kaldı.`)
        : c.t(`The savings are gone and you owe ${owes(c)}. ${debtTerms(c)}`, `Birikim bitti, ${owes(c)} borçlusun. ${debtTerms(c)}`);
    return c.t(
      `This year you spent ${over} more than came in; the lavish lifestyle alone cost ${style}. ${where} A lavish life does not shrink with the income: until you change it, the difference comes out of savings, then out of the bank.`,
      `Bu yıl kazandığından ${over} fazla harcadın; yalnız gösterişli yaşam ${style} tuttu. ${where} Gösterişli yaşam gelirle birlikte küçülmez: sen değiştirene kadar fark önce birikimden, sonra bankadan çıkar.`,
    );
  },
  choices: [
    {
      id: 'normal',
      label: (c) => c.t('Cut back to a normal lifestyle', 'Normal yaşam tarzına dön'),
      resolve: (c) => {
        ((c.p.ext ??= {}).engine ??= {} as Record<string, unknown>);
        (c.p.ext.engine as { lifestyle?: string }).lifestyle = 'normal';
        c.h.stat('happiness', -2);
        return c.t(
          'Fewer dinners out, the old phone for another year. It stung for a month. You can change it again on the Bank sheet.',
          'Daha az dışarıda yemek, bir yıl daha eski telefon. Bir ay kadar acıttı. Banka ekranından istediğin zaman yeniden değiştirebilirsin.',
        );
      },
    },
    {
      id: 'frugal',
      label: (c) => c.t('Go frugal until you are back on your feet', 'Toparlanana kadar tutumlu yaşa'),
      resolve: (c) => {
        ((c.p.ext ??= {}).engine ??= {} as Record<string, unknown>);
        (c.p.ext.engine as { lifestyle?: string }).lifestyle = 'frugal';
        c.h.stat('happiness', -4);
        return c.t(
          'The car went back, the subscriptions went, and the market replaced the restaurant. You can change it again on the Bank sheet.',
          'Araba gitti, abonelikler gitti, restoranın yerini pazar aldı. Banka ekranından istediğin zaman yeniden değiştirebilirsin.',
        );
      },
    },
    {
      id: 'keep',
      label: (c) => c.t('Keep living well', 'Böyle yaşamaya devam et'),
      badge: 'Risky',
      resolve: (c) =>
        c.p.money >= 0
          ? c.t('You booked the holiday anyway. The savings will have to stretch.', 'Tatili yine de ayırttın. Birikim yetmek zorunda.')
          : c.t('You booked the holiday anyway. The bank will add its share on top.', 'Tatili yine de ayırttın. Banka da üstüne kendi payını ekleyecek.'),
    },
  ],
};

export const debtEvents: EventDef[] = [CUT, LETTER, FAMILY, SELL, HOME, BANKRUPT, BREAK, LAVISH_CUT];
