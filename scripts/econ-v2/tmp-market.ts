import { marketIndex, quality } from '../../src/engine/housing';
for (const city of ['Mersin','İstanbul','Ankara','İzmir','Trabzon']) {
  const row = [];
  for (let y = 2025; y <= 2105; y += 5) row.push(marketIndex('tr', city, y).toFixed(2));
  console.log(city.padEnd(10), row.join(' '));
}
for (const a of [5,20,35,50,65]) console.log(a, quality(a, 80).toFixed(3), quality(a,60).toFixed(3));
