/**
 * V2.1 task 6: a let flat (Property pack 'flat2', the Home pack's flat price) bought outright, before and after, over
 * 10/20/30 years, for purchase years spread over the market cycle (controlled calculation with the pack's own yearly
 * step; the "before" rule is the V2 formula: rent 4.25% of the value, upkeep 1.2% of the value, value +1% a year up
 * to twice the price, no vacancy). Turkish lira, Mersin.
 *
 * npx vite-node scripts/econ-v2/house-invest-table.ts
 */
import { newGame } from '../../src/engine/game';
import { makeCtx } from '../../src/engine/context';
import { getCountry } from '../../src/engine/world';
import { propertyPack } from '../../src/content/property';
import { buy, priceOf, propOf } from '../../src/content/property/holdings';
import { marketIndex } from '../../src/engine/housing';

const TL = getCountry('tr').currency.rate;
const m = (x: number) => (x * TL / 1e6).toFixed(2).replace('.', ',');
const rows: string[] = [];
const stats: Record<number, { newCash: number[]; newVal: number[]; oldCash: number[]; oldVal: number[] }> = {};
for (let y0 = 2040; y0 < 2064; y0 += 2) {
  const s = newGame({ firstName: 'Ada', lastName: 'Deniz', gender: 'female', countryId: 'tr', city: 'Mersin', seed: 7 }, { entitlements: ['pack.property'], settings: { themeId: 'evening', adultContent: false, sound: true } });
  s.year = y0;
  s.player.birthYear = y0 - 35;
  const price = priceOf(s.player, 'flat2');
  s.player.money = price * 3;
  buy(makeCtx(s), 'flat2');
  s.player.jobId = null;
  let cash = 0;
  let oldV = price;
  let oldCash = 0;
  for (let t = 1; t <= 30; t++) {
    s.year++;
    const before = s.player.money;
    propertyPack.onYear!(makeCtx(s));
    cash += s.player.money - before;
    oldCash += oldV * 0.0425 - oldV * 0.012;
    oldV = Math.min(2 * price, oldV * 1.01);
    if (t === 10 || t === 20 || t === 30) {
      const st = (stats[t] ??= { newCash: [], newVal: [], oldCash: [], oldVal: [] });
      st.newCash.push(cash / price);
      st.newVal.push(propOf(s.player).v.flat2! / price);
      st.oldCash.push(oldCash / price);
      st.oldVal.push(oldV / price);
    }
  }
  rows.push(`| ${y0} | ${marketIndex('tr', 'Mersin', y0).toFixed(2)} | ${m(price)} | ${m(cash)} | ${m(propOf(s.player).v.flat2!)} | ${m(oldCash)} | ${m(oldV)} |`);
}
console.log('| alış yılı | piyasa endeksi | fiyat | 30 yıl net kira (sonra) | 30. yıl değer (sonra) | 30 yıl net kira (önce) | 30. yıl değer (önce) |');
console.log('|---|---|---|---|---|---|---|');
for (const r of rows) console.log(r);
const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
console.log('\n| yıl | net kira / fiyat (önce) | değer / fiyat (önce) | yıllık toplam getiri (önce) | net kira / fiyat (sonra) | değer / fiyat (sonra) | yıllık toplam getiri (sonra) |');
console.log('|---|---|---|---|---|---|---|');
for (const t of [10, 20, 30]) {
  const st = stats[t];
  const ann = (c: number, v: number) => (Math.pow(c + v, 1 / t) - 1) * 100;
  console.log(`| ${t} | ${avg(st.oldCash).toFixed(2)} | ${avg(st.oldVal).toFixed(2)} | %${ann(avg(st.oldCash), avg(st.oldVal)).toFixed(1)} | ${avg(st.newCash).toFixed(2)} | ${avg(st.newVal).toFixed(2)} | %${ann(avg(st.newCash), avg(st.newVal)).toFixed(1)} |`);
}
