import type { Lang } from '../engine/types';
import { MINUS, currencySymbol, fmtMoney, fmtMoneyShort } from '../engine/context';
import { getCountry } from '../engine/world';

const trNum = (v: number, digits: number) => new Intl.NumberFormat('tr-TR', { maximumFractionDigits: digits }).format(v);

/**
 * Short money for tiles and pills. English keeps the engine's compact form (£957K, $1.5M);
 * Turkish reads the way people say it: "₺908 bin", "₺1,5 milyon", "₺2,3 milyar".
 */
export function fmtShort(n: number, countryId = 'us', lang: Lang = 'en', tile = false): string {
  if (lang !== 'tr') return fmtMoneyShort(n, countryId, lang);
  const v = n * getCountry(countryId).currency.rate;
  const a = Math.abs(v);
  if (a < 10_000) return fmtMoneyShort(n, countryId, lang);
  const sign = v < 0 ? MINUS : '';
  const sym = currencySymbol(countryId);
  // play test 2026-12-15 (item 12): a Life-screen tile has room for "₺2,3 mn", not for "₺2,3 milyon"
  const [mn, mr] = tile ? ['mn', 'mlr'] : ['milyon', 'milyar'];
  if (Math.round(a / 1e3) < 1000) return `${sign}${sym}${trNum(Math.round(a / 1e3), 0)} bin`;
  if (a < 1e9) return `${sign}${sym}${trNum(a / 1e6, a < 1e7 ? 1 : 0)} ${mn}`;
  return `${sign}${sym}${trNum(a / 1e9, a < 1e10 ? 1 : 0)} ${mr}`;
}

/**
 * The amount (game money) that fmtShort shows for `n`: rounded at the precision of the short form ("₺682 bin" is
 * 682,000 lira). Used by the Bank sheet so lines, subtotals and the total add up as the player reads them. No RNG.
 */
export function shownMoney(n: number, countryId = 'us', lang: Lang = 'en'): number {
  const rate = getCountry(countryId).currency.rate;
  const v = Math.abs(n * rate);
  // Turkish: "₺512 bin", "₺1,5 milyon", "₺23 milyon"; other languages: compact with three significant digits ("$12.3K")
  const step =
    v < 10_000 ? 1 : lang !== 'tr' ? Math.pow(10, Math.floor(Math.log10(v)) - 2) : Math.round(v / 1e3) < 1000 ? 1e3 : v < 1e7 ? 1e5 : v < 1e9 ? 1e6 : v < 1e10 ? 1e8 : 1e9;
  return (Math.sign(n) * Math.round(v / step) * step) / rate;
}

/**
 * Play test round 5 (item 6): the yearly budget shows its amounts to the thousand up to a billion ("₺1.079 bin",
 * "$1,079K"). At fmtShort's precision above a million (steps of ₺100 bin) gross ₺1,1 milyon − net ₺809 bin read
 * ₺291 bin of tax instead of ₺270 bin. The amount (game money) and its text always go together, so the rows add up.
 */
const inThousands = (n: number, countryId: string) => {
  const v = Math.abs(n * getCountry(countryId).currency.rate);
  return Math.round(v / 1e3) >= 1000 && v < 1e9;
};
/**
 * Playtest round 9 (129): in Turkish the steps of "bin" suit lira; €16.005 shown as "€16 bin" left the budget's total
 * €176 off the year's cash. Foreign money is shown to the unit (below a billion), so the rows add up and are exact.
 */
const toTheUnit = (n: number, countryId: string, lang: Lang) => {
  const { code, rate } = getCountry(countryId).currency;
  return lang === 'tr' && code !== 'TRY' && Math.abs(n * rate) < 1e9;
};
export const budgetMoney = (n: number, countryId = 'us', lang: Lang = 'en'): number => {
  const rate = getCountry(countryId).currency.rate;
  if (toTheUnit(n, countryId, lang)) return Math.round(n * rate) / rate;
  return inThousands(n, countryId) ? (Math.round((n * rate) / 1e3) * 1e3) / rate : shownMoney(n, countryId, lang);
};
export const fmtBudget = (n: number, countryId = 'us', lang: Lang = 'en'): string =>
  toTheUnit(n, countryId, lang) ? fmtMoney(n, countryId, lang) : inThousands(n, countryId) ? `${fmtMoney(n / 1e3, countryId, lang)}${lang === 'tr' ? ' bin' : 'K'}` : fmtShort(n, countryId, lang);

/**
 * V2.1 (P2): an amount in a sentence never breaks over two lines on a small phone ("sonuç −" at the end of one line and
 * "₺540.000" on the next). A word joiner keeps the sign on its amount and a no-break space keeps "₺540 bin", "₺1,6 milyon"
 * together. Display only: the saved text is not changed.
 */
export function glueMoney(text: string): string {
  if (!text) return text;
  return text
    .replace(/([\u2212+-])(?=(?:MX|R)?[₺$€£¥])/g, '$1\u2060')
    .replace(/([₺$€£¥][\d.,]+) (bin|milyon|milyar|mn|mlr)(?![\p{L}])/gu, '$1\u00a0$2');
}
