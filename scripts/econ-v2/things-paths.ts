/**
 * Economy V2 "things" (2026-12-15): what one owned thing of each kind is worth over 300 years, on the old formula
 * (legacyValue: drift compounding, collections capped at 3×) and on the category model (assetValue after capThings),
 * in Turkey and the US. 200 pieces per kind (seeds 1..200), bought in 2026 at the list price; P10/median/P90/max of the
 * multiple of the price paid, and the TL / $ value of the median. Also the gold index path and an old 280-year
 * necklace (885M TL on the old formula) converging.
 *
 * Run: npx vite-node scripts/econ-v2/things-paths.ts [out-dir]
 */
import { writeFileSync } from 'node:fs';
import '../../src/engine/game'; // load the content registry first (import order)
import { ASSETS, ASSET_KINDS, assetValue, capThings, goldIndex, artIndex, legacyValue, THING_CATEGORY, type Asset, type AssetKind } from '../../src/content/base/leisure';
import { getCountry } from '../../src/engine/world';
import type { Player } from '../../src/engine/types';

const OUT = process.argv[2] ?? '/mnt/project-files/ekonomi-v2-2026-12-15/esya/';
const START = 2026;
const YEARS = [0, 1, 5, 10, 20, 30, 50, 100, 150, 200, 250, 300];
const N = 200;
const q = (xs: number[], p: number) => {
  const s = xs.slice().sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(p * s.length))];
};
/** Game money → local currency (TL, $) for the tables: game money × currency rate. */
const local = (country: string, x: number) => x * getCountry(country).currency.rate;
const fmt = (x: number) => (x >= 1e9 ? `${(x / 1e9).toFixed(1)} mr` : x >= 1e6 ? `${(x / 1e6).toFixed(2)} mn` : x >= 1e3 ? `${(x / 1e3).toFixed(1)} bin` : x.toFixed(0));

function piece(kind: AssetKind, country: string, seed: number): Asset {
  return { kind, price: Math.round(ASSETS[kind].usd * getCountry(country).wageFactor), year: START, seed };
}
function meet(a: Asset, year: number): Asset {
  const p = { ext: { assets: [a] } } as unknown as Player;
  capThings(p, year);
  return a;
}

const csv: string[] = ['country,kind,category,model,year,p10,median,p90,max,median_local'];
const md: string[] = ['# Eşya değer yolları (300 yıl, 200 parça/tür, 2026 alım, liste fiyatı)', '', 'Değer = alış fiyatının katı (P10–P90 parantezde). Eski = f32bb5c formülü; yeni = kategori modeli. Para sütunları yerel para (oyun parası × kur: TR 40, US 1).', ''];
for (const country of ['tr', 'us']) {
  const cur = country === 'tr' ? 'TL' : '$';
  md.push(`## ${country.toUpperCase()}`, '', '| tür | kategori | model | ' + YEARS.map((y) => `${y}. yıl`).join(' | ') + ' | 300. yıl medyan (' + cur + ') | en yüksek kat (0–300) |', '|' + ' --- |'.repeat(YEARS.length + 5));
  for (const kind of ASSET_KINDS) {
    for (const model of ['eski', 'yeni'] as const) {
      const pieces = Array.from({ length: N }, (_, i) => (model === 'yeni' ? meet(piece(kind, country, i + 1), START) : piece(kind, country, i + 1)));
      if (model === 'eski') for (const a of pieces) if (THING_CATEGORY[kind] === 'standard') meet(a, START); // #122 cap is already on
      const value = (a: Asset, y: number) => (model === 'yeni' ? assetValue(a, y) : legacyValue(a, y));
      let maxMult = 0;
      for (const a of pieces) for (let t = 0; t <= 300; t++) maxMult = Math.max(maxMult, value(a, START + t) / a.price);
      const cells = YEARS.map((t) => {
        const m = pieces.map((a) => value(a, START + t) / a.price);
        csv.push([country, kind, THING_CATEGORY[kind], model, t, q(m, 0.1).toFixed(3), q(m, 0.5).toFixed(3), q(m, 0.9).toFixed(3), Math.max(...m).toFixed(3), Math.round(local(country, q(m, 0.5) * pieces[0].price))].join(','));
        return `${q(m, 0.5).toFixed(2)} (${q(m, 0.1).toFixed(2)}–${q(m, 0.9).toFixed(2)})`;
      });
      const med300 = q(pieces.map((a) => value(a, START + 300)), 0.5);
      md.push(`| ${kind} | ${THING_CATEGORY[kind]} | ${model} | ${cells.join(' | ')} | ${fmt(local(country, med300))} | ${maxMult >= 1e6 ? maxMult.toExponential(2) : maxMult.toFixed(2)} |`);
    }
  }
  md.push('');
}

// the gold index and the art index
md.push('## Altın ve sanat endeksi (tüm ülkeler aynı)', '', '| yıl | altın | sanat |', '| --- | --- | --- |');
const gold: number[] = [];
for (let y = START; y <= START + 300; y++) gold.push(goldIndex(y));
for (const t of [0, 10, 25, 50, 75, 100, 150, 200, 250, 300]) md.push(`| ${START + t} | ${goldIndex(START + t).toFixed(3)} | ${artIndex(START + t).toFixed(3)} |`);
md.push('', `300 yılda altın endeksi en düşük ${Math.min(...gold).toFixed(3)}, en yüksek ${Math.max(...gold).toFixed(3)} (sınır ×0,5–×2).`, '');

// an old save: a gold necklace bought for 45K TL 252 years ago (≈ 885M TL on the old formula, the before-sim's case)
const old: Asset = { kind: 'gold', price: 1_125, year: START - 252, seed: 4242 }; // 1,125 game money = 45K TL
const v0 = legacyValue(old, START);
meet(old, START);
md.push('## Eski kayıt: 252 yıllık altın kolye (45 bin TL alış)', '', `Eski formülle bugün: ${fmt(local('tr', v0))} TL. Yeni model onu bugünkü değerinden karşılıyor ve aradaki fark her yıl %20 eriyor (fark altın endeksiyle oynamıyor).`, '', '| yıl | değer (TL) | bir önceki yıla göre |', '| --- | --- | --- |');
let prev = v0;
for (const t of [0, 1, 2, 3, 5, 10, 15, 20, 30, 50]) {
  const v = assetValue(old, START + t);
  md.push(`| +${t} | ${fmt(local('tr', v))} | ${t === 0 ? '' : `${((v / (t === 0 ? prev : assetValue(old, START + t - 1)) - 1) * 100).toFixed(1)}%`} |`);
  prev = v;
}
writeFileSync(`${OUT}things-paths.csv`, csv.join('\n') + '\n');
writeFileSync(`${OUT}things-paths.md`, md.join('\n') + '\n');
console.log(md.join('\n'));
