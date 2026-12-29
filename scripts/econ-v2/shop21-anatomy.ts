/**
 * V2.1 task 4.1: the anatomy of a shop's year, no RNG. One ordinary year (luck 1) of the bakery and the garage at the
 * states the paired test reaches: new, settled without management, settled and well run, and what each suppressing
 * mechanism takes (competition, the name's drift, tax, capacity). TL (game money × 40). Also the two-family
 * partnership's expected yearly margin (engine/partnership.ts).
 *
 * Run: npx vite-node scripts/econ-v2/shop21-anatomy.ts
 */
import '../../src/content/registry';
import { BIZ_KINDS, LOYALTY_MAX, LOYALTY_STEP, capacityIndex, demandIndex, yearPnl, type PriceLevel } from '../../src/engine/business';
import { COMPETITION, crowding, SHOP } from '../../src/content/base/side-business';
import { MARGINS, LABOUR_SHARE, RESERVE } from '../../src/engine/partnership';
import { getCountry } from '../../src/engine/world';

const COL = getCountry('tr').costOfLiving;
const TL = (n: number) => Math.round(n * 40);
const K = (n: number) => `${(TL(n) / 1000).toFixed(0)}K`;

interface St { label: string; rep: number; years: number; market?: number; price?: PriceLevel; hours?: number; lean?: boolean; partner?: boolean; taxRate?: number; cap?: number }
function year(kind: string, tier: number, st: St) {
  const k = BIZ_KINDS[kind];
  const t = k.tiers[tier];
  const market = st.market ?? 1 - COMPETITION * crowding(st.rep, st.years);
  const demand = demandIndex(k, { rep: st.rep, market, luck: 1, price: st.price, years: st.years });
  const capacity = st.cap ?? capacityIndex(t, { hours: st.hours ?? 1, lean: st.lean });
  return { market, ...yearPnl({ tier: t, col: COL, demand, capacity, hours: Math.min(1, st.hours ?? 1), price: st.price, lean: st.lean, partnerWorks: st.partner, taxRate: st.taxRate }) };
}
const eqRep = (presence: number, push = false) => {
  // the name's yearly balance: (repHome − r)·pull + presence (+ the push win, 3·(75 − r)/25 between 50 and 75) = 0
  if (!push) return SHOP.repHome + presence / SHOP.repPull;
  return (SHOP.repHome * SHOP.repPull + presence + (3 * 75) / 25) / (SHOP.repPull + 3 / 25);
};
const states: St[] = [
  { label: 'yeni dükkân (itibar 50, 0. yıl, piyasa 1)', rep: 50, years: 0, market: 1 },
  { label: 'ustanın yeni dükkânı (itibar 55, 0. yıl)', rep: 55, years: 0, market: 1 },
  { label: `yönetimsiz, oturmuş (itibar ${eqRep(SHOP.presence).toFixed(1)}, 8+ yıl, rekabet dengesi)`, rep: eqRep(SHOP.presence), years: 8 },
  { label: `iyi yönetilen (her yıl mesai: itibar ${eqRep(SHOP.presence, true).toFixed(1)}, 8+ yıl, mesai +0,15 saat)`, rep: eqRep(SHOP.presence, true), years: 8, hours: 1.15 },
  { label: '  + kuyruk varken yüksek fiyat', rep: eqRep(SHOP.presence, true), years: 8, hours: 1.15, price: 'high' },
  { label: '  aynı, rekabet olmasa (piyasa 1)', rep: eqRep(SHOP.presence, true), years: 8, hours: 1.15, market: 1 },
  { label: '  aynı, vergi olmasa', rep: eqRep(SHOP.presence, true), years: 8, hours: 1.15, taxRate: 0 },
  { label: '  aynı, itibar tavanı 75 (olaylarla)', rep: 75, years: 8, hours: 1.15 },
  { label: 'personeli kesilmiş, oturmuş (itibar 21 dengesi)', rep: 21, years: 8, lean: true },
  { label: 'ortaklı (çalışan ortak), yeni', rep: 50, years: 0, market: 1, partner: true },
  { label: 'ortaklı (çalışan ortak), iyi yönetilen', rep: eqRep(SHOP.presence, true), years: 8, hours: 1.15, partner: true },
];
for (const [kind, tier, title] of [['bakery', 2, 'Fırın (küçük fırın, tablo boyu)'], ['bakery', 3, 'Fırın, bir boy büyük'], ['repair', 2, 'Tamirhane']] as const) {
  console.log(`\n## ${title}`);
  console.log('| Durum | Piyasa | Talep | Satılan | Ciro | Faaliyet sonucu | Vergi | Yıl sonucu |');
  console.log('|---|---:|---:|---:|---:|---:|---:|---:|');
  for (const st of states) {
    const y = year(kind, tier, st);
    console.log(`| ${st.label} | ${y.market.toFixed(3)} | ${y.demand.toFixed(2)} | ${y.v.toFixed(2)} | ${K(y.revenue)} | ${K(y.operating)} | ${K(y.tax)} | ${K(y.result)} |`);
  }
}
console.log(`\nİtibar dengesi: tam gün sahip ${eqRep(SHOP.presence).toFixed(1)}, her yıl mesai ${eqRep(SHOP.presence, true).toFixed(1)}, büyüme eşiği ${SHOP.growRep.join('/')}; müdavim payı yılda +%${LOYALTY_STEP * 100}, en çok +%${LOYALTY_MAX * 100}; rekabet ${COMPETITION}.`);

// the two-family partnership (engine/partnership.ts): the yearly result as a share of the starting capital
const p = { crisis: 0.06, bad: 0.19, ok: 0.4, good: 0.35 };
const em = p.crisis * MARGINS.crisis + p.bad * MARGINS.bad + p.ok * MARGINS.ok + p.good * MARGINS.good;
console.log(`\nİki aileli ortaklık: beklenen yıllık sonuç sermayenin %${(em * 100).toFixed(1)}'i (beceri 50); yedek %${RESERVE * 100}; emek payı ${LABOUR_SHARE} puan.`);
for (const [mine, theirs] of [[1, 0.4], [1, 0.5], [1, 1], [0.5, 0.5]]) {
  const raw = (100 * mine) / (mine + theirs);
  const share = Math.round(raw - (theirs < mine ? LABOUR_SHARE : 0));
  const ret = (em * (mine + theirs) * share) / 100 / mine;
  console.log(`  oyuncu ${mine} col, arkadaş ${theirs} col → oyuncu payı %${share}, oyuncunun sermayesine yıllık beklenen getiri %${(ret * 100).toFixed(1)}`);
}
