/**
 * V2.1 task 6: the yearly economics of one Turkish flat, owner-occupied and let, from the engine's own functions
 * (controlled calculation, no simulation). The market index is held at 1 so the building's own ageing shows.
 *
 * npx vite-node scripts/econ-v2/house-econ-table.ts
 */
import { getCountry } from '../../src/engine/world';
import { annuity, mortgageRate, OWNER_DISCOUNT } from '../../src/engine/economy';
import { BUILDING_SHARE, MAINTENANCE_AGE, MAINTENANCE_BASE, MAINTENANCE_MAX, PROPERTY_TAX, TYPICAL_AGE, TYPICAL_CONDITION, conditionCeiling, listPrice, quality } from '../../src/engine/housing';

const TL = getCountry('tr').currency.rate;
const col = getCountry('tr').costOfLiving;
const price = listPrice('tr', 'flat');
const k = (x: number) => `${Math.round((x * TL) / 1000).toLocaleString('tr-TR')} bin`;
const pct = (x: number) => `%${(x * 100).toFixed(2).replace('.', ',')}`;

console.log(`Daire liste fiyatı: ${k(price)} TL; yıllık yaşam gideri ${k(col)} TL; konut kredisi faizi ${pct(mortgageRate('tr'))}\n`);
console.log('| | önce (V2) | sonra (V2.1) |');
console.log('|---|---|---|');
const single = (1 - OWNER_DISCOUNT) * col;
const couple = (1 - OWNER_DISCOUNT) * 0.7 * col;
console.log(`| tek kişi: ödenmeyen kira / yıl | ${k(single)} (${pct(single / price)}) | ${k(single)} (${pct(single / price)}) |`);
console.log(`| çift: ödenmeyen kira / yıl | ${k(couple)} (${pct(couple / price)}) | ${k(single)} (${pct(single / price)}) |`);
console.log(`| çift + 2 çocuk | ${k(couple * 1.44)} | ${k(single * 1.44)} |`);

console.log('\n| sahiplik yılı | bina yaşı | değer (piyasa 1,0) | vergi | bakım | toplam gider | gider / değer |');
console.log('|---|---|---|---|---|---|---|');
for (const y of [0, 5, 10, 20, 30, 40]) {
  const age = TYPICAL_AGE + y;
  const cond = Math.min(TYPICAL_CONDITION, conditionCeiling(age));
  const v = price * quality(age, cond);
  const tax = PROPERTY_TAX * v;
  const m = price * BUILDING_SHARE * Math.min(MAINTENANCE_MAX, MAINTENANCE_BASE + MAINTENANCE_AGE * age);
  console.log(`| ${y} | ${age} | ${k(v)} | ${k(tax)} | ${k(m)} | ${k(tax + m)} | ${pct((tax + m) / v)} |`);
}

console.log('\n| kredi (%80, 20 yıl) | yıllık taksit | 1. yıl faiz | 1. yıl anapara | 20 yılda toplam faiz |');
console.log('|---|---|---|---|---|');
const L = 0.8 * price;
const pay = annuity(L, mortgageRate('tr'), 20);
console.log(`| ${k(L)} | ${k(pay)} | ${k(L * mortgageRate('tr'))} | ${k(pay - L * mortgageRate('tr'))} | ${k(pay * 20 - L)} |`);
