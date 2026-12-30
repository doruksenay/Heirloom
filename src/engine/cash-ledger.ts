import type { ActivityGroup, Category } from '../content/types';
import { bookYearLine, type Budget, type BudgetLines, type YearLineKey } from './economy';
import type { GameState, Lang, Player } from './types';

/** Canonical keys only are saved. Labels follow the current interface language. */
const LABELS = {
  pay: ['Take-home pay', 'Net maaş'], support: ['Benefits, pension and income support', 'Sosyal destek ve emekli aylığı'],
  living: ['Household bills and essentials', 'Faturalar ve temel ihtiyaçlar'], kids: ['Children’s expenses', 'Çocuk giderleri'],
  rent: ['Rent', 'Kira'], homeShare: ['Household contribution', 'Eve katkı payı'], instalment: ['Home loan instalment', 'Konut kredisi taksiti'], upkeep: ['Home upkeep', 'Ev bakımı'],
  care: ['Care and medicine', 'Bakım ve ilaç'], lifestyle: ['Lifestyle spending', 'Yaşam tarzı harcamaları'],
  wealth: ['Spending from savings', 'Birikimden yapılan harcamalar'], interest: ['Interest charged on debt', 'Borca işleyen faiz'],
  plan: ['Repayment plan savings', 'Ödeme planı tasarrufu'], home: ['Housing adjustment', 'Konut gideri farkı'],
  side: ['Business profit or loss', 'İşletme kârı / zararı'], rentIn: ['Rental income', 'Kira geliri'], divIn: ['Dividends', 'Temettü'],
  propCost: ['Investment property upkeep', 'Yatırım mülkü giderleri'], propLoan: ['Investment property loan instalment', 'Yatırım mülkü kredi taksiti'],
  familyLoanIn: ['Family loan repayments received', 'Aileden alınan borç geri ödemesi'], familyLoanOut: ['Loan to family', 'Aileye verilen borç'],
  assetPurchase: ['Asset purchases and down payments', 'Varlık alımları ve peşinatlar'], assetSale: ['Net sale proceeds', 'Net satış geliri'],
  vehicle: ['Car running costs and repairs', 'Araç giderleri ve tamir'],
  investment: ['Investments', 'Yatırımlar'], loan: ['Borrowing and repayment', 'Borçlanma ve geri ödeme'],
  education: ['Education', 'Eğitim'], inheritance: ['Inheritance', 'Miras'],
  // econ v2 (interface): cash handed over with the family (a living parent), apart from an inheritance at a death
  handover: ['Cash handed over with the family', 'Devirde verilen nakit'],
  family: ['Family transfers and gifts', 'Aile içi ödemeler ve hediyeler'],
  // econ v2 (interface): help asked of relatives (debt-cascade.ts askFamily): a loan is not a gift, and paying it back
  familyHelpLoan: ['Borrowed from family', 'Aileden alınan borç'], familyHelpRepay: ['Paid back to family', 'Aileye geri ödenen borç'],
  // a bank writing off part of a debt (restructuring, bankruptcy): not new borrowing
  debtRelief: ['Debt written off by the bank', 'Bankanın sildiği borç'],
  inheritedDebt: ['Debt assumed on family transfer', 'Devirde üstlenilen borç'],
  siblingShare: ['Paid to brothers and sisters for their share', 'Kardeşlere ödenen miras payı'],
  companySale: ['Net company or share sale', 'Net şirket veya hisse satış geliri'],
  companyCapital: ['Capital invested in company', 'Şirkete yatırılan sermaye'],
  companyDistribution: ['Company dividends and withdrawals', 'Şirketten alınan temettü ve nakit'],
  creative: ['Creative work and publishing', 'Sanat ve yayıncılık işlemleri'],
  work: ['Work-related payments', 'İşle ilgili ödemeler'], health: ['Healthcare', 'Sağlık harcamaları'],
  addiction: ['Cost of an addiction', 'Bağımlılık gideri'],
  allowance: ['Pocket money', 'Harçlık'], lemonade: ['Lemonade stand', 'Limonata tezgâhı'], event: ['Life events', 'Hayat olayları'],
  activity: ['Activities', 'Etkinlikler'], business: ['Business transactions', 'İşletme işlemleri'], other: ['Other cash movements', 'Diğer nakit hareketleri'],
} as const;
export type CashCategory = keyof typeof LABELS;
/** Lines that can be money in or money out, labelled by direction: [credit, debit] as [en, tr]. */
const SIGNED: Partial<Record<CashCategory, [[string, string], [string, string]]>> = {
  side: [['Business profit', 'İşletme kârı'], ['Business loss', 'İşletme zararı']],
};
export interface CashPortion { key: CashCategory; amount: number }
export interface CashStatement {
  countryId: string;
  openingKind?: 'heirSavings';
  year: number;
  opening: number;
  closing: number;
  /** Older saves start at their first observed balance, potentially part way through the year. */
  partial: boolean;
  current: boolean;
  rows: (CashPortion & { label: string })[];
}

interface CashYear {
  countryId: string;
  openingKind?: 'heirSavings';
  year: number;
  opening: number;
  closing: number;
  partial?: true;
  credits: Partial<Record<CashCategory, number>>;
  debits: Partial<Record<CashCategory, number>>;
}
export type CashLedger = CashYear[];
const HISTORY = 12;

function append(year: CashYear, key: CashCategory, amount: number): void {
  if (!amount) return;
  const totals = amount > 0 ? year.credits : year.debits;
  totals[key] = (totals[key] ?? 0) + amount;
}

function start(p: Player, year: number, opening: number, partial: boolean): CashYear {
  const periods = (p.cashLedger ??= []);
  const period: CashYear = { year, countryId: p.countryId, opening, closing: opening, credits: {}, debits: {} };
  if (partial) period.partial = true;
  periods.push(period);
  if (periods.length > HISTORY) periods.splice(0, periods.length - HISTORY);
  return period;
}

/** Called at birth and immediately after incrementing the year. */
export function startCashYear(s: GameState): void {
  const periods = s.player.cashLedger;
  const last = periods?.[periods.length - 1];
  if (last?.year === s.year) return;
  start(s.player, s.year, s.player.money, false);
}

// The settlement already changed the personal balance. Record only cash that actually passed,
// leaving property, outstanding mortgages and heirlooms out of both sides of this statement.
export function startHeirCashYear(s: GameState, savings: number, cashShare: number, assumedDebt: number, handover: boolean, siblingShare = 0): void {
  s.player.cashLedger = [];
  const period = start(s.player, s.year, savings, false);
  period.openingKind = 'heirSavings';
  append(period, handover ? 'handover' : 'inheritance', cashShare);
  append(period, 'inheritedDebt', -assumedDebt);
  // econ v2: what the heir paid brothers and sisters from their own savings to keep the home or the business
  append(period, 'siblingShare', -siblingShare);
  period.closing = savings + cashShare - assumedDebt - siblingShare;
  closeCashYear(s);
}

/** Capture unlabelled direct writes by outside content before the year becomes historical. */
export function closeCashYear(s: GameState): void {
  const periods = s.player.cashLedger;
  const last = periods?.[periods.length - 1];
  if (!last || last.year !== s.year) return;
  append(last, 'other', s.player.money - last.closing);
  last.closing = s.player.money;
  last.countryId = s.player.countryId;
}

/** Round components of one cash movement to its actual total, assigning the spare units to the largest remainders. */
function roundedParts(values: number[], target: number): number[] {
  const parts = values.map(Math.floor);
  const units = target - parts.reduce((a, b) => a + b, 0);
  const order = values.map((v, i) => ({ i, remainder: v - parts[i] })).sort((a, b) => b.remainder - a.remainder);
  for (const { i } of order.slice(0, Math.max(0, units))) parts[i]++;
  return parts;
}

export function budgetCashParts(b: Budget, safety: number): CashPortion[] {
  const parts: CashPortion[] = [{ key: 'pay', amount: b.pay }, { key: 'support', amount: b.support + safety }];
  if (b.lines) {
    for (const key of Object.keys(b.lines) as (keyof BudgetLines)[]) parts.push({ key: key === 'rent' && b.parentsHome ? 'homeShare' : key, amount: -b.lines[key] });
  } else parts.push({ key: 'living', amount: -b.cost });
  return parts.filter((r) => r.amount !== 0);
}

// play test 2026-12-15 (item 5): what a business pays the household (wage and payout from its till, a Boss company's
// dividends) is a yearly income too; the budget sheet and its "yearly gap" did not see it
const YEAR_EXTRAS = new Set<YearLineKey>(['home', 'side', 'rentIn', 'divIn', 'propCost', 'propLoan', 'familyLoanIn', 'familyLoanOut', 'companyDistribution']);

/** One authoritative write to cash. Also supply the older annual-budget breakdown for its existing readers. */
export function changeCash(s: GameState, delta: number, source: CashCategory | CashPortion[], p = s.player): void {
  const before = p.money;
  const after = Math.round(before + delta);
  const actual = after - before;
  p.money = after;
  if (!actual && (!Array.isArray(source) || !source.length)) return;
  const periods = p.cashLedger;
  const last = periods?.[periods.length - 1];
  const period = last?.year === s.year ? last : start(p, s.year, before, true);
  append(period, 'other', before - period.closing);
  if (Array.isArray(source)) {
    const amounts = roundedParts(source.map((r) => r.amount), actual);
    source.forEach((r, i) => append(period, r.key, amounts[i]));
    append(period, 'other', actual - amounts.reduce((a, b) => a + b, 0));
  } else {
    append(period, source, actual);
    if (YEAR_EXTRAS.has(source as YearLineKey)) bookYearLine(p, s.year, source as YearLineKey, actual);
  }
  period.closing = after;
}

export function contentCashCategory(id: string, fallback: CashCategory): CashCategory {
  if (id.includes('lemonade')) return 'lemonade';
  if (id.includes('pocket_money') || id.includes('allowance')) return 'allowance';
  if (id === 'base.stock_tip') return 'investment';
  if (id === 'base.inheritance_far') return 'inheritance';
  if (id === 'doctor') return 'health';
  return fallback;
}

const EVENT_CASH: Partial<Record<Category, CashCategory>> = { family: 'family', work: 'work', health: 'health', school: 'education', business: 'business', fame: 'creative' };
const ACTIVITY_CASH: Partial<Record<ActivityGroup, CashCategory>> = { Family: 'family', Career: 'work', School: 'education', Campus: 'education', Business: 'business', Fame: 'creative' };
export function eventCashCategory(id: string, category: Category): CashCategory {
  return contentCashCategory(id, EVENT_CASH[category] ?? 'event');
}
export function activityCashCategory(id: string, group: ActivityGroup): CashCategory {
  return contentCashCategory(id, ACTIVITY_CASH[group] ?? 'activity');
}

/** Latest first. Reads never start a ledger or mutate a save, including if a pack just wrote cash directly. */
export function cashStatements(s: GameState): CashStatement[] {
  return (s.player.cashLedger ?? []).slice().reverse().map((period) => {
    const liveYear = period.year === s.year;
    const closing = liveYear ? s.player.money : period.closing;
    const diff = closing - period.closing;
    const rows: CashStatement['rows'] = [];
    const lang: Lang = s.lang ?? 'en';
    for (const key of Object.keys(LABELS) as CashCategory[]) {
      const label = LABELS[key][lang === 'tr' ? 1 : 0];
      const unlabelled = key === 'other' ? diff : 0;
      for (const amount of [(period.credits[key] ?? 0) + Math.max(0, unlabelled), (period.debits[key] ?? 0) + Math.min(0, unlabelled)]) {
        // econ v2 (interface): a line that can go either way says which way it went ("Business profit" / "Business loss")
        const signed = SIGNED[key]?.[amount > 0 ? 0 : 1];
        if (amount) rows.push({ key, label: signed ? signed[lang === 'tr' ? 1 : 0] : label, amount });
      }
    }
    return { ...(period.openingKind && { openingKind: period.openingKind }), countryId: liveYear ? s.player.countryId : period.countryId, year: period.year, opening: period.opening, closing, partial: !!period.partial, current: liveYear && !s.dead, rows };
  });
}

/** Whole units of the selected display currency. Displayed rows add up to the displayed balance change. */
export function cashDisplayAmounts(statement: CashStatement, rate: number): CashStatement {
  const opening = Math.round(statement.opening * rate);
  const closing = Math.round(statement.closing * rate);
  const amounts = roundedParts(statement.rows.map((r) => r.amount * rate), closing - opening);
  return { ...statement, opening, closing, rows: statement.rows.map((r, i) => ({ ...r, amount: amounts[i] })) };
}
